-- One curated question. The lasting message key follows the line if an import moves it.
create table private.quote_question (
  singleton boolean primary key default true check (singleton),
  play uuid not null default gen_random_uuid(),
  message_key text not null,
  choices uuid[] not null
);

alter table private.quote_question enable row level security;
create policy "people with a live session read the question"
  on private.quote_question for select to authenticated
  using ((select private.current_person_id()) is not null);

revoke all on private.quote_question from public, anon, authenticated;
grant select on private.quote_question to authenticated;
grant select, insert, update on private.quote_question to service_role;

create function public.configure_quote(p_message_key text, p_names text[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  choices uuid[];
  author uuid;
begin
  select array_agg(p.id order by n.position) into choices
  from unnest(p_names) with ordinality n(name, position)
  join public.people p on p.display_name = n.name;

  if cardinality(p_names) is distinct from 3 or
     (select count(distinct id) from unnest(choices) c(id)) <> 3 then
    raise exception 'Choose three distinct People by display name.';
  end if;

  select m.person_id into author
  from public.messages m
  where m.key = p_message_key and m.text ~ '[^[:space:]]'
    and exists (select 1 from public.photos p where p.memory_id = m.memory_id);

  if author is null then
    raise exception 'Choose an original line with text in a visible Memory.';
  end if;
  if not (author = any(choices)) then
    raise exception 'Include the author among the three choices.';
  end if;

  insert into private.quote_question (message_key, choices)
  values (p_message_key, choices)
  on conflict (singleton) do update
  set play = excluded.play, message_key = excluded.message_key, choices = excluded.choices;
end
$$;

revoke all on function public.configure_quote(text, text[]) from public, anon, authenticated;
grant execute on function public.configure_quote(text, text[]) to service_role;

-- The source and names are read with the friend's existing archive permissions.
create function public.quote_question() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('question', (
    select jsonb_build_object(
      'play', q.play, 'id', m.id, 'quote', m.text, 'memory', mem.key, 'author', m.person_id, 'choices', names.choices
    )
    from private.quote_question q
    join public.messages m on m.key = q.message_key
    join public.memories mem on mem.id = m.memory_id
    cross join lateral (
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by n.position) choices
      from unnest(q.choices) with ordinality n(id, position)
      join public.people p on p.id = n.id
      having count(*) = 3
    ) names
    where m.text ~ '[^[:space:]]'
      and m.person_id = any(q.choices)
      and exists (select 1 from public.photos p where p.memory_id = mem.id)
  ))
  where (select private.current_person_id()) is not null
$$;

revoke all on function public.quote_question() from public, anon;
grant execute on function public.quote_question() to authenticated;
