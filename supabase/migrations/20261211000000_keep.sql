-- Keep (issue 123): a friend's private mark on a memory, and the Kept scope.
--
-- A keep is a person and a memory, once per pair, with the time. Nobody but the person reads it, and
-- nothing counts it for anyone else. The Kept scope is the scope value '_kept' (`p_person` of the
-- strip, place, detail and page functions): the caller's own keeps. A person's lasting id is a
-- lowercase slug of letters, digits and hyphens that starts with a letter or digit (cli/import/people.ts),
-- so a value that starts with an underscore can never be one.

create table public.keeps (
  id uuid primary key default gen_random_uuid(),
  -- `restrict`, like comments: a regroup moves keeps to the memory that now holds the first photo of
  -- the old one (followsMemory, cli/import/regroup.ts); hiding removes them with the memory.
  memory_id uuid not null references public.memories (id) on delete restrict,
  -- Always the caller: the column is not in the insert right, so this default is the only way in.
  person_id uuid not null default private.current_person_id() references public.people (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (person_id, memory_id)
);
create index keeps_memory on public.keeps (memory_id);

alter table public.keeps enable row level security;
revoke all on public.keeps from anon, authenticated;
grant select, delete on public.keeps to authenticated;
grant insert (memory_id) on public.keeps to authenticated;

-- Every rule asks private.current_person_id(): a person whose session has ended can do nothing.
create policy "a person reads their own keeps" on public.keeps
  for select to authenticated
  using (person_id = (select private.current_person_id()) and exists (select 1 from public.memories m where m.id = keeps.memory_id));
create policy "a person keeps a memory for themselves" on public.keeps
  for insert to authenticated
  with check (person_id = (select private.current_person_id()) and exists (select 1 from public.memories m where m.id = keeps.memory_id));
create policy "a person removes their own keep" on public.keeps
  for delete to authenticated
  using (person_id = (select private.current_person_id()));

-- The memories of a scope: one person's (a lasting id: the memories they sent a photo or a message in)
-- or the caller's own keeps ('_kept'). Nothing for a person who is not there. Not called for everyone.
create function private.scope_memories(p_person text) returns setof uuid
language sql stable security invoker set search_path = '' as $$
  select k.memory_id from public.keeps k where p_person = '_kept' and k.person_id = (select private.current_person_id())
  union
  select g.memory_id from public.messages g where p_person <> '_kept' and g.person_id = (select pe.id from public.people pe where pe.slug = p_person)
  union
  select p.memory_id from public.photos p where p_person <> '_kept' and p.person_id = (select pe.id from public.people pe where pe.slug = p_person)
$$;
revoke all on function private.scope_memories(text) from public, anon, authenticated;
grant execute on function private.scope_memories(text) to authenticated;

-- The timeline's pages, in the Kept scope too.
create or replace function public.timeline_page(p_newer boolean, p_at timestamp, p_key text, p_limit integer, p_inclusive boolean default false, p_person text default null)
returns setof public.timeline
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if p_newer then
    return query
      select t.* from public.timeline t
      where (p_at is null
         or (t.local_at, t.key) > (p_at, p_key)
         or (p_inclusive and (t.local_at, t.key) = (p_at, p_key)))
        and (p_person is null or t.id in (select private.scope_memories(p_person)))
      order by t.local_at, t.key
      limit least(greatest(p_limit, 1), 100);
  else
    return query
      select t.* from public.timeline t
      where (p_at is null
         or (t.local_at, t.key) < (p_at, p_key)
         or (p_inclusive and (t.local_at, t.key) = (p_at, p_key)))
        and (p_person is null or t.id in (select private.scope_memories(p_person)))
      order by t.local_at desc, t.key desc
      limit least(greatest(p_limit, 1), 100);
  end if;
end;
$$;
revoke all on function public.timeline_page(boolean, timestamp, text, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.timeline_page(boolean, timestamp, text, integer, boolean, text) to authenticated;

-- The strip in the Kept scope too. Each dot says whether the caller kept the memory (`kept`); a stretch
-- of more than 80 memories has no dots, and says instead when the caller's kept memories of the scope
-- in it are (`marks`, local times). Up to 500 are listed; beyond that every
-- second, third or further one of them, so no more than 500 and evenly spread.
create or replace function public.timeline_strip(p_from timestamp default null, p_to timestamp default null, p_slices integer default 96, p_person text default null)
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
  v_me uuid := (select private.current_person_id());
begin
  select count(*) into v_total from public.timeline t
    where (p_person is null or t.id in (select private.scope_memories(p_person)));
  if v_total = 0 then
    return jsonb_build_object('total', 0);
  end if;
  select t.key, t.local_at into v_first from public.timeline t
    where (p_person is null or t.id in (select private.scope_memories(p_person)))
    order by t.local_at, t.key limit 1;
  select t.key, t.local_at into v_last from public.timeline t
    where (p_person is null or t.id in (select private.scope_memories(p_person)))
    order by t.local_at desc, t.key desc limit 1;
  v_from := coalesce(p_from, v_first.local_at);
  v_to := greatest(coalesce(p_to, v_last.local_at + interval '1 second'), v_from + interval '1 second');
  select count(*) into v_count from public.timeline t
    where t.local_at >= v_from and t.local_at < v_to
      and (p_person is null or t.id in (select private.scope_memories(p_person)));
  select t.key, t.local_at into v_inner_first from public.timeline t
    where t.local_at >= v_from and t.local_at < v_to
      and (p_person is null or t.id in (select private.scope_memories(p_person)))
    order by t.local_at, t.key limit 1;
  select t.key, t.local_at into v_inner_last from public.timeline t
    where t.local_at >= v_from and t.local_at < v_to
      and (p_person is null or t.id in (select private.scope_memories(p_person)))
    order by t.local_at desc, t.key desc limit 1;
  select count(*) into v_first_at from public.timeline t
    where (t.local_at, t.key) <= (v_inner_first.local_at, v_inner_first.key)
      and (p_person is null or t.id in (select private.scope_memories(p_person)));
  select count(*) into v_last_at from public.timeline t
    where (t.local_at, t.key) <= (v_inner_last.local_at, v_inner_last.key)
      and (p_person is null or t.id in (select private.scope_memories(p_person)));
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
          and (p_person is null or t.id in (select private.scope_memories(p_person)))
        group by 1
      ) y
    ),
    'months', (
      select coalesce(jsonb_object_agg(y.month, y.n), '{}'::jsonb)
      from (
        select to_char(t.local_at, 'YYYY-MM') as month, count(*)::integer as n
        from public.timeline t
        where t.local_at >= v_from and t.local_at < v_to
          and (p_person is null or t.id in (select private.scope_memories(p_person)))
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
          and (p_person is null or t.id in (select private.scope_memories(p_person)))
        group by 1
      ) c on c.i = s.i
    )
  ) || case when v_count > 80 then jsonb_build_object(
    'marks', (
      select coalesce(jsonb_agg(x.local_at order by x.local_at), '[]'::jsonb)
      from (
        select t.local_at, row_number() over (order by t.local_at, t.key) as n, count(*) over () as total
        from public.timeline t
        where t.local_at >= v_from and t.local_at < v_to
          and (p_person is null or t.id in (select private.scope_memories(p_person)))
          and exists (select 1 from public.keeps k where k.memory_id = t.id and k.person_id = v_me)
      ) x
      where x.total <= 500 or x.n % ((x.total + 499) / 500) = 0
    )
  ) else jsonb_build_object(
    'memories', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'key', t.key,
        'at', t.local_at,
        'photo', t.photos -> 0 ->> 'thumb',
        'line', t.line,
        'place', nullif(btrim(m.place), ''),
        'kept', exists (select 1 from public.keeps k where k.memory_id = t.id and k.person_id = v_me)
      ) order by t.local_at, t.key), '[]'::jsonb)
      from public.timeline t
      join public.memories m on m.id = t.id
      where t.local_at >= v_from and t.local_at < v_to
        and (p_person is null or t.id in (select private.scope_memories(p_person)))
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
create or replace function public.timeline_place(p_key text default null, p_at timestamp default null, p_from timestamp default null, p_to timestamp default null, p_person text default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_own record;
  v_found record;
  v_before record;
  v_after record;
begin
  if p_key is not null then
    select t.id, t.key, t.local_at into v_own from public.timeline t where t.key = p_key;
    if v_own.key is null then
      return null;
    end if;
    select t.key, t.local_at into v_found from public.timeline t
      where t.key = p_key
        and (p_person is null or t.id in (select private.scope_memories(p_person)));
    if v_found.key is null then
      select t.key, t.local_at into v_found from public.timeline t
        where (t.local_at, t.key) < (v_own.local_at, v_own.key)
          and t.id in (select private.scope_memories(p_person))
        order by t.local_at desc, t.key desc limit 1;
    end if;
    if v_found.key is null then
      select t.key, t.local_at into v_found from public.timeline t
        where t.id in (select private.scope_memories(p_person))
        order by t.local_at, t.key limit 1;
    end if;
  elsif p_at is not null then
    select t.key, t.local_at into v_before from public.timeline t
      where t.local_at <= p_at and (p_from is null or t.local_at >= p_from) and (p_to is null or t.local_at < p_to)
        and (p_person is null or t.id in (select private.scope_memories(p_person)))
      order by t.local_at desc, t.key desc limit 1;
    select t.key, t.local_at into v_after from public.timeline t
      where t.local_at > p_at and (p_from is null or t.local_at >= p_from) and (p_to is null or t.local_at < p_to)
        and (p_person is null or t.id in (select private.scope_memories(p_person)))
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
        and (p_person is null or t.id in (select private.scope_memories(p_person)))
    )
  );
end;
$$;
revoke all on function public.timeline_place(text, timestamp, timestamp, timestamp, text) from public, anon, authenticated;
grant execute on function public.timeline_place(text, timestamp, timestamp, timestamp, text) to authenticated;

-- The memory on the stage: the same as before, with a scope for its older and newer neighbours
-- (`before` and `after`): the nearest memories the person is in. The memory itself is returned
-- whether the person is in it or not.
create or replace function public.memory_detail(p_key text, p_person text default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'at', m.at,
    'chat_name', c.name,
    'place', m.place,
    'timezone', c.timezone,
    'related', private.related_memories(m.id),
    'kept', exists (select 1 from public.keeps k where k.memory_id = m.id and k.person_id = (select private.current_person_id())),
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
        and (p_person is null or o.id in (select private.scope_memories(p_person)))
      order by (o.at at time zone oc.timezone) desc, o.key desc limit 1
    ),
    'after', (
      select o.key from public.memories o join public.chats oc on oc.id = o.chat_id
      where ((o.at at time zone oc.timezone), o.key) > ((m.at at time zone c.timezone), m.key)
        and exists (select 1 from public.photos p where p.memory_id = o.id)
        and (p_person is null or o.id in (select private.scope_memories(p_person)))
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
