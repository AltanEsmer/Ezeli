create function private.related_memories(p_memory_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', key, 'at', at, 'chat_name', chat_name, 'place', place, 'timezone', timezone, 'reason', 'same_chat'
  ) order by gap, key), '[]'::jsonb)
  from (
    select o.key, o.at, c.name as chat_name, o.place, c.timezone,
      abs(extract(epoch from o.at - m.at)) as gap
    from public.memories m
    join public.memories o on o.chat_id = m.chat_id and o.id <> m.id
    join public.chats c on c.id = o.chat_id
    where m.id = p_memory_id
      and c.app in ('whatsapp', 'discord')
      and o.at between m.at - interval '24 hours' and m.at + interval '24 hours'
      and exists (select 1 from public.photos p where p.memory_id = m.id)
      and exists (select 1 from public.photos p where p.memory_id = o.id)
    order by gap, o.key
    limit 3
  ) ranked
$$;
revoke all on function private.related_memories(uuid) from public;
grant execute on function private.related_memories(uuid) to authenticated, service_role;

create or replace function public.memory_detail(p_key text) returns jsonb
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
      order by (o.at at time zone oc.timezone) desc, o.key desc limit 1
    ),
    'after', (
      select o.key from public.memories o join public.chats oc on oc.id = o.chat_id
      where ((o.at at time zone oc.timezone), o.key) > ((m.at at time zone c.timezone), m.key)
        and exists (select 1 from public.photos p where p.memory_id = o.id)
      order by (o.at at time zone oc.timezone), o.key limit 1
    )
  )
  from public.memories m
  join public.chats c on c.id = m.chat_id
  where m.key = p_key
    and exists (select 1 from public.photos p where p.memory_id = m.id)
$$;
