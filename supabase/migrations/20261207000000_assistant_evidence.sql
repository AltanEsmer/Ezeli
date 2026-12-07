-- Reuse the indexed archive search. Only short excerpts from visible matches are returned.
create function public.assistant_evidence(p_terms text[])
returns table (memory_key text, kind text, excerpt_id uuid, author text, quote text)
language sql stable security invoker set search_path = '' as $$
  with terms as (
    select distinct private.fold(left(t, 12)) as word
    from unnest(p_terms[1:6]) t
    where t ~ '^[[:alnum:]]{3,12}$'
  ), hits as (
    select term.word, hit.value->>'key' as key, (hit.value->>'id')::uuid as memory_id,
      (hit.value->'match'->>'id')::uuid as excerpt_id, hit.value->'match'->>'kind' as kind
    from terms term
    cross join lateral public.search_memories_with_matches(term.word, p_limit => 8) hit(value)
    where hit.value->'match'->>'id' is not null
  ), top_memories as (
    select key, count(distinct word) as matches
    from hits group by key
    order by matches desc, key
    limit 3
  ), excerpts as (
    select h.key, h.memory_id, h.excerpt_id, h.kind, min(h.word) as word, t.matches,
      row_number() over (partition by h.key order by count(*) desc, h.excerpt_id, h.kind) as position
    from hits h join top_memories t on t.key = h.key
    group by h.key, h.memory_id, h.excerpt_id, h.kind, t.matches
  )
  select e.key, e.kind, e.excerpt_id, p.display_name,
    substr(body.text, greatest(1, strpos(private.fold(body.text), e.word) - 100), 360)
  from excerpts e
  left join public.messages m on e.kind = 'message' and m.id = e.excerpt_id and m.memory_id = e.memory_id
  left join public.comments c on e.kind = 'comment' and c.id = e.excerpt_id and c.memory_id = e.memory_id
  join public.people p on p.id = coalesce(m.person_id, c.person_id)
  cross join lateral (select coalesce(m.text, c.body) as text) body
  where e.position <= 2 and btrim(body.text) <> ''
  order by e.matches desc, e.key, e.position
$$;

revoke all on function public.assistant_evidence(text[]) from public, anon, authenticated;
grant execute on function public.assistant_evidence(text[]) to authenticated;
