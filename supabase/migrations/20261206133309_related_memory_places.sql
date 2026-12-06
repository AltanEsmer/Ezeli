create or replace function private.related_memories(p_memory_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with origin as (
    select m.id, m.chat_id, m.at,
      nullif(lower(regexp_replace(m.place, '^[[:space:]]+|[[:space:]]+$', '', 'g')), '') as place_name
    from public.memories m
    where m.id = p_memory_id
      and exists (select 1 from public.photos p where p.memory_id = m.id)
  ), matches as (
    select o.id, 1 as priority
    from origin m
    join public.memories o on lower(regexp_replace(o.place, '^[[:space:]]+|[[:space:]]+$', '', 'g')) = m.place_name
    union all
    select o.id, 3 as priority
    from origin m
    join public.chats c on c.id = m.chat_id and c.app in ('whatsapp', 'discord')
    join public.memories o on o.chat_id = m.chat_id
      and o.at between m.at - interval '24 hours' and m.at + interval '24 hours'
  ), strongest as (
    select id, min(priority) as priority from matches group by id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', key, 'at', at, 'chat_name', chat_name, 'place', place, 'timezone', timezone,
    'reason', case priority when 1 then 'same_place' else 'same_chat' end
  ) order by priority, gap, key), '[]'::jsonb)
  from (
    select o.key, o.at, c.name as chat_name, o.place, c.timezone, s.priority,
      abs(extract(epoch from o.at - m.at)) as gap
    from origin m
    join strongest s on s.id <> m.id
    join public.memories o on o.id = s.id
    join public.chats c on c.id = o.chat_id
    where exists (select 1 from public.photos p where p.memory_id = o.id)
    order by s.priority, gap, o.key
    limit 3
  ) ranked
$$;
