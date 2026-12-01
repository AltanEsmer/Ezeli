-- Read only this owner's curated references, and only for a live friend session.
create or replace function private.constellation_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when pg_catalog.pg_input_is_valid(s.decrypted_secret, 'jsonb')
    then s.decrypted_secret::jsonb end
  from vault.decrypted_secrets s
  where s.name = 'ezeli_constellation' and (select private.current_person_id()) is not null
$$;
revoke all on function private.constellation_config() from public, anon, authenticated;
grant execute on function private.constellation_config() to authenticated;

-- The caller's archive and photo policies still apply. The private config is never returned.
create or replace function public.constellation_home() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('featured', (
    select jsonb_build_object(
      'memory', m.key, 'item', p.message_id, 'at', m.at, 'timezone', c.timezone,
      'chat', c.name, 'by', pe.display_name, 'path', p.view_path
    )
    from (select private.constellation_config() -> 'featured' as ref) config
    join public.memories m on m.id = case
      when pg_catalog.pg_input_is_valid(config.ref ->> 'memory', 'uuid')
      then (config.ref ->> 'memory')::uuid end
    join public.chats c on c.id = m.chat_id
    join public.photos p on p.memory_id = m.id and p.message_id = case
      when pg_catalog.pg_input_is_valid(config.ref ->> 'item', 'uuid')
      then (config.ref ->> 'item')::uuid end
    join public.people pe on pe.id = p.person_id
  ))
  where (select private.current_person_id()) is not null
$$;
revoke all on function public.constellation_home() from public, anon, authenticated;
grant execute on function public.constellation_home() to authenticated;
