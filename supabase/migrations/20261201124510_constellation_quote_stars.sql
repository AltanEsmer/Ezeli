-- Read authored lines from the live archive, alongside curated photos.
create or replace function public.constellation_home() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with config as (
    select private.constellation_config() as saved
  ), choices as (
    select 0::bigint as position, 'photo' as kind, saved -> 'featured' as ref from config
    union all
    select ordinal, star ->> 'kind', star from config
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(saved -> 'stars') = 'array' then saved -> 'stars' else '[]'::jsonb end
    ) with ordinality as entry(star, ordinal)
  ), refs as (
    select position, kind,
      case when pg_catalog.pg_input_is_valid(ref ->> 'memory', 'uuid')
        then (ref ->> 'memory')::uuid end as memory_id,
      case when pg_catalog.pg_input_is_valid(ref ->> 'item', 'uuid')
        then (ref ->> 'item')::uuid end as item_id
    from choices
  ), previews as (
    select r.position, r.kind, r.memory_id, r.item_id, jsonb_build_object(
      'kind', r.kind, 'memory', m.key, 'item', p.message_id, 'at', m.at,
      'date', p.at, 'timezone', c.timezone, 'chat', c.name, 'by', pe.display_name, 'path', p.view_path
    ) as preview
    from refs r
    join public.memories m on m.id = r.memory_id
    join public.chats c on c.id = m.chat_id
    join public.photos p on p.memory_id = r.memory_id and p.message_id = r.item_id
    join public.people pe on pe.id = p.person_id
    where r.kind = 'photo'
    union all
    select r.position, r.kind, r.memory_id, r.item_id, jsonb_build_object(
      'kind', r.kind, 'memory', m.key, 'item', g.id, 'at', m.at,
      'date', g.at, 'timezone', c.timezone, 'chat', c.name, 'by', pe.display_name, 'text', g.text
    ) as preview
    from refs r
    join public.memories m on m.id = r.memory_id
    join public.chats c on c.id = m.chat_id
    join public.messages g on g.memory_id = r.memory_id and g.id = r.item_id
    join public.people pe on pe.id = g.person_id
    where r.kind = 'quote' and g.text ~ '[^[:space:]]'
      and exists (select 1 from public.photos p where p.memory_id = m.id)
  ), unique_stars as (
    select distinct on (kind, memory_id, item_id) position, preview from previews
    where position > 0 order by kind, memory_id, item_id, position
  ), stars as (
    select position, preview from unique_stars order by position limit 4
  )
  select jsonb_build_object(
    'featured', (select preview from previews where position = 0),
    'stars', coalesce((select jsonb_agg(preview order by position) from stars), '[]'::jsonb)
  )
  where (select private.current_person_id()) is not null
$$;
