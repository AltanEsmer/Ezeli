-- Looking closer on the timeline strip (issue 120).
--
-- `timeline_strip` also says what the stretch holds: how many memories, its first and last memory,
-- how many fall in each month and, when there are 80 or fewer, the memories themselves (one dot each).
-- `timeline_place` can look for the nearest memory inside a stretch only. Same rules as before: both
-- read the `timeline` view with the reader's rights, so nothing hidden is counted or returned, a
-- visitor may not call them, and a person whose session has ended reads nothing.

-- `first` and `last` are now the ends of the stretch (with no stretch given it is the whole archive,
-- as before), each with its number in the order the arrows step through. `total` is always the whole archive. `memories` is left out when the stretch holds more
-- than 80, so a month of thousands never sends thousands of rows. Each memory carries its clock time,
-- the storage path of its first small photo, its one line and its place when it has one.
create or replace function public.timeline_strip(p_from timestamp default null, p_to timestamp default null, p_slices integer default 96)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_first record;
  v_last record;
  v_inner_first record;
  v_inner_last record;
  v_total integer;
  v_count integer;
  v_first_at integer;
  v_last_at integer;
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
  select count(*) into v_count from public.timeline t where t.local_at >= v_from and t.local_at < v_to;
  select t.key, t.local_at into v_inner_first from public.timeline t where t.local_at >= v_from and t.local_at < v_to order by t.local_at, t.key limit 1;
  select t.key, t.local_at into v_inner_last from public.timeline t where t.local_at >= v_from and t.local_at < v_to order by t.local_at desc, t.key desc limit 1;
  select count(*) into v_first_at from public.timeline t where (t.local_at, t.key) <= (v_inner_first.local_at, v_inner_first.key);
  select count(*) into v_last_at from public.timeline t where (t.local_at, t.key) <= (v_inner_last.local_at, v_inner_last.key);
  return jsonb_build_object(
    'total', v_total,
    'count', v_count,
    'first', case when v_inner_first.key is null then null else jsonb_build_object('key', v_inner_first.key, 'at', v_inner_first.local_at, 'position', v_first_at) end,
    'last', case when v_inner_last.key is null then null else jsonb_build_object('key', v_inner_last.key, 'at', v_inner_last.local_at, 'position', v_last_at) end,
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
    'months', (
      select coalesce(jsonb_object_agg(y.month, y.n), '{}'::jsonb)
      from (
        select to_char(t.local_at, 'YYYY-MM') as month, count(*)::integer as n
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
  ) || case when v_count > 80 then '{}'::jsonb else jsonb_build_object(
    'memories', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'key', t.key,
        'at', t.local_at,
        'photo', t.photos -> 0 ->> 'thumb',
        'line', t.line,
        'place', nullif(btrim(m.place), '')
      ) order by t.local_at, t.key), '[]'::jsonb)
      from public.timeline t
      join public.memories m on m.id = t.id
      where t.local_at >= v_from and t.local_at < v_to
    )
  ) end;
end;
$$;
revoke all on function public.timeline_strip(timestamp, timestamp, integer) from public, anon, authenticated;
grant execute on function public.timeline_strip(timestamp, timestamp, integer) to authenticated;

-- The same as before, with a stretch (`p_from` up to but not including `p_to`) that limits the search
-- for the memory nearest a moment (`p_at`): a press near the end of a year never lands in another
-- year. A key is still looked up on its own, wherever it is.
drop function public.timeline_place(text, timestamp);
create function public.timeline_place(p_key text default null, p_at timestamp default null, p_from timestamp default null, p_to timestamp default null)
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
    select t.key, t.local_at into v_before from public.timeline t
      where t.local_at <= p_at and (p_from is null or t.local_at >= p_from) and (p_to is null or t.local_at < p_to)
      order by t.local_at desc, t.key desc limit 1;
    select t.key, t.local_at into v_after from public.timeline t
      where t.local_at > p_at and (p_from is null or t.local_at >= p_from) and (p_to is null or t.local_at < p_to)
      order by t.local_at, t.key limit 1;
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
revoke all on function public.timeline_place(text, timestamp, timestamp, timestamp) from public, anon, authenticated;
grant execute on function public.timeline_place(text, timestamp, timestamp, timestamp) to authenticated;
