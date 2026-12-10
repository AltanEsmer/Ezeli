-- The timeline strip (issue 119).
--
-- Two read-only functions, both on the `timeline` view, so they count exactly what the stage steps
-- through: memories with a photo, by the chat's clock time (`local_at`), ties broken by the lasting
-- key. Hidden things are already gone from the tables, so nothing hidden is counted. They run with
-- the reader's rights: a visitor may not call them, and a person whose session has ended reads
-- nothing (`total` is 0 and nothing else is returned).

-- How many memories fall in each of `p_slices` equal slices of a stretch of time, with the ends of
-- the archive. With no stretch given it is the whole archive, from the first memory to a second past
-- the last one. `years` is how many fall in each calendar year of the stretch. A slice holds its
-- start and not its end, so a memory is in one slice only.
create function public.timeline_strip(p_from timestamp default null, p_to timestamp default null, p_slices integer default 96)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_first record;
  v_last record;
  v_total integer;
  v_from timestamp;
  v_to timestamp;
  v_slices integer := least(greatest(p_slices, 1), 400);
begin
  select count(*) into v_total from public.timeline;
  if v_total = 0 then
    return jsonb_build_object('total', 0);
  end if;
  select t.key, t.local_at into v_first from public.timeline t order by t.local_at, t.key limit 1;
  select t.key, t.local_at into v_last from public.timeline t order by t.local_at desc, t.key desc limit 1;
  v_from := coalesce(p_from, v_first.local_at);
  v_to := greatest(coalesce(p_to, v_last.local_at + interval '1 second'), v_from + interval '1 second');
  return jsonb_build_object(
    'total', v_total,
    'first', jsonb_build_object('key', v_first.key, 'at', v_first.local_at),
    'last', jsonb_build_object('key', v_last.key, 'at', v_last.local_at),
    'from', v_from,
    'to', v_to,
    'years', (
      select coalesce(jsonb_object_agg(y.year, y.n), '{}'::jsonb)
      from (
        select to_char(t.local_at, 'YYYY') as year, count(*)::integer as n
        from public.timeline t
        where t.local_at >= v_from and t.local_at < v_to
        group by 1
      ) y
    ),
    'counts', (
      select array_agg(coalesce(c.n, 0) order by s.i)
      from generate_series(0, v_slices - 1) s(i)
      left join (
        select floor(extract(epoch from t.local_at - v_from) / extract(epoch from v_to - v_from) * v_slices)::integer as i, count(*)::integer as n
        from public.timeline t
        where t.local_at >= v_from and t.local_at < v_to
        group by 1
      ) c on c.i = s.i
    )
  );
end;
$$;
revoke all on function public.timeline_strip(timestamp, timestamp, integer) from public, anon, authenticated;
grant execute on function public.timeline_strip(timestamp, timestamp, integer) to authenticated;

-- One memory's place in the order the arrows step through: its key, its clock time and its number
-- ("212 of 1,480"; ties are counted in key order). Given a key it is that memory; given only a
-- moment (`p_at`) it is the memory nearest to it, the earlier one when both are as near. Null when
-- there is none.
create function public.timeline_place(p_key text default null, p_at timestamp default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_found record;
  v_before record;
  v_after record;
begin
  if p_key is not null then
    select t.key, t.local_at into v_found from public.timeline t where t.key = p_key;
  elsif p_at is not null then
    select t.key, t.local_at into v_before from public.timeline t where t.local_at <= p_at order by t.local_at desc, t.key desc limit 1;
    select t.key, t.local_at into v_after from public.timeline t where t.local_at > p_at order by t.local_at, t.key limit 1;
    if v_before.key is null or (v_after.key is not null and v_after.local_at - p_at < p_at - v_before.local_at) then
      v_found := v_after;
    else
      v_found := v_before;
    end if;
  else
    return null;
  end if;
  if v_found.key is null then
    return null;
  end if;
  return jsonb_build_object(
    'key', v_found.key,
    'at', v_found.local_at,
    'position', (select count(*) from public.timeline t where (t.local_at, t.key) <= (v_found.local_at, v_found.key))
  );
end;
$$;
revoke all on function public.timeline_place(text, timestamp) from public, anon, authenticated;
grant execute on function public.timeline_place(text, timestamp) to authenticated;
