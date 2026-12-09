-- The person scope on the timeline strip (issue 122).
--
-- A scope is everyone (no person given) or one person (`p_person`, the person's lasting id, as
-- `timeline_page` takes it). A person is "in" a memory when they sent a photo or a message in it:
-- the same predicate `timeline_page(p_person)` uses, written the same way. Everything below reads
-- the `timeline` view with the reader's rights, as before: nothing hidden is counted, a visitor may
-- not call these, and a person whose session has ended reads nothing. A person who is not there (or
-- may not be seen) has no memories.

-- The counts of a stretch, in a scope. `total` is the memories of the scope (the stretch's or not),
-- and `first` and `last` and their numbers are in the order of the scope. The old signature is
-- replaced, not overloaded, so a call always means one function.
drop function public.timeline_strip(timestamp, timestamp, integer);
create function public.timeline_strip(p_from timestamp default null, p_to timestamp default null, p_slices integer default 96, p_person text default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_person uuid := (select pe.id from public.people pe where pe.slug = p_person);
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
  if p_person is not null and v_person is null then
    return jsonb_build_object('total', 0);
  end if;
  select count(*) into v_total from public.timeline t
    where (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person));
  if v_total = 0 then
    return jsonb_build_object('total', 0);
  end if;
  select t.key, t.local_at into v_first from public.timeline t
    where (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
    order by t.local_at, t.key limit 1;
  select t.key, t.local_at into v_last from public.timeline t
    where (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
    order by t.local_at desc, t.key desc limit 1;
  v_from := coalesce(p_from, v_first.local_at);
  v_to := greatest(coalesce(p_to, v_last.local_at + interval '1 second'), v_from + interval '1 second');
  select count(*) into v_count from public.timeline t
    where t.local_at >= v_from and t.local_at < v_to
      and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person));
  select t.key, t.local_at into v_inner_first from public.timeline t
    where t.local_at >= v_from and t.local_at < v_to
      and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
    order by t.local_at, t.key limit 1;
  select t.key, t.local_at into v_inner_last from public.timeline t
    where t.local_at >= v_from and t.local_at < v_to
      and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
    order by t.local_at desc, t.key desc limit 1;
  select count(*) into v_first_at from public.timeline t
    where (t.local_at, t.key) <= (v_inner_first.local_at, v_inner_first.key)
      and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person));
  select count(*) into v_last_at from public.timeline t
    where (t.local_at, t.key) <= (v_inner_last.local_at, v_inner_last.key)
      and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person));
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
          and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
        group by 1
      ) y
    ),
    'months', (
      select coalesce(jsonb_object_agg(y.month, y.n), '{}'::jsonb)
      from (
        select to_char(t.local_at, 'YYYY-MM') as month, count(*)::integer as n
        from public.timeline t
        where t.local_at >= v_from and t.local_at < v_to
          and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
        group by 1
      ) y
    ),
    'counts', (
      select array_agg(coalesce(c.n, 0) order by s.i)
      from generate_series(0, v_slices - 1) s(i)
      left join (
        select floor(extract(epoch from t.local_at - v_from) * v_slices / extract(epoch from v_to - v_from))::integer as i, count(*)::integer as n
        from public.timeline t
        where t.local_at >= v_from and t.local_at < v_to
          and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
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
        and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
    )
  ) end;
end;
$$;
revoke all on function public.timeline_strip(timestamp, timestamp, integer, text) from public, anon, authenticated;
grant execute on function public.timeline_strip(timestamp, timestamp, integer, text) to authenticated;

-- One memory's place in a scope. Given a key it is that memory, with its number in the scope; when the
-- memory is not in the scope it is the nearest older memory that is, or the oldest of the scope when
-- there is none (so a friend who picks a person while looking at a memory the person is not in is sent
-- on). Given only a moment it is the memory of the scope nearest to it. Null when there is none, or the
-- key is not a memory.
drop function public.timeline_place(text, timestamp, timestamp, timestamp);
create function public.timeline_place(p_key text default null, p_at timestamp default null, p_from timestamp default null, p_to timestamp default null, p_person text default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_person uuid := (select pe.id from public.people pe where pe.slug = p_person);
  v_own record;
  v_found record;
  v_before record;
  v_after record;
begin
  if p_person is not null and v_person is null then
    return null;
  end if;
  if p_key is not null then
    select t.id, t.key, t.local_at into v_own from public.timeline t where t.key = p_key;
    if v_own.key is null then
      return null;
    end if;
    select t.key, t.local_at into v_found from public.timeline t
      where t.key = p_key
        and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person));
    if v_found.key is null then
      select t.key, t.local_at into v_found from public.timeline t
        where (t.local_at, t.key) < (v_own.local_at, v_own.key)
          and t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person)
        order by t.local_at desc, t.key desc limit 1;
    end if;
    if v_found.key is null then
      select t.key, t.local_at into v_found from public.timeline t
        where t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person)
        order by t.local_at, t.key limit 1;
    end if;
  elsif p_at is not null then
    select t.key, t.local_at into v_before from public.timeline t
      where t.local_at <= p_at and (p_from is null or t.local_at >= p_from) and (p_to is null or t.local_at < p_to)
        and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
      order by t.local_at desc, t.key desc limit 1;
    select t.key, t.local_at into v_after from public.timeline t
      where t.local_at > p_at and (p_from is null or t.local_at >= p_from) and (p_to is null or t.local_at < p_to)
        and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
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
    'position', (
      select count(*) from public.timeline t
      where (t.local_at, t.key) <= (v_found.local_at, v_found.key)
        and (v_person is null or t.id in (select g.memory_id from public.messages g where g.person_id = v_person union select p.memory_id from public.photos p where p.person_id = v_person))
    )
  );
end;
$$;
revoke all on function public.timeline_place(text, timestamp, timestamp, timestamp, text) from public, anon, authenticated;
grant execute on function public.timeline_place(text, timestamp, timestamp, timestamp, text) to authenticated;

-- The memory on the stage: the same as before, with a scope for its older and newer neighbours
-- (`before` and `after`): the nearest memories the person is in. The memory itself is returned
-- whether the person is in it or not.
drop function public.memory_detail(text);
create function public.memory_detail(p_key text, p_person text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'at', m.at,
    'chat_name', c.name,
    'place', m.place,
    'timezone', c.timezone,
    'related', private.related_memories(m.id),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'message', p.message_id, 'view', p.view_path, 'thumb', p.thumb_path,
        'width', p.width, 'height', p.height, 'by', pe.display_name, 'by_id', pe.slug
      ) order by p.at, p.seq), '[]'::jsonb)
      from public.photos p join public.people pe on pe.id = p.person_id
      where p.memory_id = m.id
    ),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'by', pe.display_name, 'by_id', pe.slug, 'at', g.at, 'text', g.text, 'kind', g.media_kind, 'clip', g.clip_path
      ) order by g.at, g.seq), '[]'::jsonb)
      from public.messages g join public.people pe on pe.id = g.person_id
      where g.memory_id = m.id
    ),
    'before', (
      select o.key from public.memories o join public.chats oc on oc.id = o.chat_id
      where ((o.at at time zone oc.timezone), o.key) < ((m.at at time zone c.timezone), m.key)
        and exists (select 1 from public.photos p where p.memory_id = o.id)
        and (p_person is null or o.id in (
          select g.memory_id from public.messages g where g.person_id = (select pe.id from public.people pe where pe.slug = p_person)
          union select p.memory_id from public.photos p where p.person_id = (select pe.id from public.people pe where pe.slug = p_person)))
      order by (o.at at time zone oc.timezone) desc, o.key desc limit 1
    ),
    'after', (
      select o.key from public.memories o join public.chats oc on oc.id = o.chat_id
      where ((o.at at time zone oc.timezone), o.key) > ((m.at at time zone c.timezone), m.key)
        and exists (select 1 from public.photos p where p.memory_id = o.id)
        and (p_person is null or o.id in (
          select g.memory_id from public.messages g where g.person_id = (select pe.id from public.people pe where pe.slug = p_person)
          union select p.memory_id from public.photos p where p.person_id = (select pe.id from public.people pe where pe.slug = p_person)))
      order by (o.at at time zone oc.timezone), o.key limit 1
    )
  )
  from public.memories m
  join public.chats c on c.id = m.chat_id
  where m.key = p_key
    and exists (select 1 from public.photos p where p.memory_id = m.id)
$$;
revoke all on function public.memory_detail(text, text) from public, anon, authenticated;
grant execute on function public.memory_detail(text, text) to authenticated;
