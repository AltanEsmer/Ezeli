alter table private.quote_question drop column singleton;
alter table private.quote_question
  add column position integer primary key default 1 check (position between 1 and 3),
  add unique (message_key);
grant delete on private.quote_question to service_role;

create function private.quote_choices(p_message_key text, p_names text[]) returns uuid[]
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

  return choices;
end
$$;
revoke all on function private.quote_choices(text, text[]) from public;
grant execute on function private.quote_choices(text, text[]) to service_role;

create function public.configure_quotes(p_questions jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if jsonb_array_length(p_questions) is distinct from 1 and jsonb_array_length(p_questions) is distinct from 3 then
    raise exception 'Choose one or three original lines.';
  end if;

  -- Replace the whole game in one transaction, serializing concurrent owner updates.
  lock table private.quote_question in share row exclusive mode;
  delete from private.quote_question where position between 1 and 3;
  insert into private.quote_question (position, message_key, choices)
  select slot, question->>'key', private.quote_choices(question->>'key', array(select jsonb_array_elements_text(question->'names')))
  from jsonb_array_elements(p_questions) with ordinality as entries(question, slot);
end
$$;
revoke all on function public.configure_quotes(jsonb) from public, anon, authenticated;
grant execute on function public.configure_quotes(jsonb) to service_role;

create or replace function public.configure_quote(p_message_key text, p_names text[]) returns void
language sql security invoker set search_path = '' as $$
  select public.configure_quotes(jsonb_build_array(jsonb_build_object('key', p_message_key, 'names', p_names)))
$$;

create function public.quote_questions() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('questions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'play', q.play, 'id', m.id, 'quote', m.text, 'memory', mem.key, 'author', m.person_id, 'choices', names.choices
    ) order by q.position)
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
  ), '[]'::jsonb))
  where (select private.current_person_id()) is not null
$$;
revoke all on function public.quote_questions() from public, anon;
grant execute on function public.quote_questions() to authenticated;

create or replace function public.quote_question() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('question', response->'questions'->0)
  from public.quote_questions() as response
  where response is not null
$$;
