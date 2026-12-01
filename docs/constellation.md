# Memory Constellation

Signed-in friends enter at `/`. The existing newest-first timeline is at `/memories`, and memory addresses still begin with `/m/`.

An owner with Supabase dashboard access selects one group photo for everyone. In the private SQL editor, list the photos of that Memory in the order Ezeli displays them. Replace the placeholder with the part after `/m/` in the Memory address.

```sql
select m.id as memory, p.message_id as item, p.at, pe.display_name
from public.memories m
join public.photos p on p.memory_id = m.id
join public.people pe on pe.id = p.person_id
where m.key = '<memory address key>'
order by p.at, p.seq;
```

In Supabase Vault, create or update the secret named `ezeli_constellation`. Use the selected row's UUIDs in this JSON object.

```json
{"featured": {"memory": "<memory UUID>", "item": "<photo message UUID>"}}
```

Keep these references in Vault. A Memory's address can change if its first photo is hidden. The saved Memory UUID stays with the Memory and Ezeli resolves its current address. If the selected photo is hidden, unavailable or missing, the home keeps the direct link to the timeline.

`public/constellation-sky.webp` is the synthetic sky artwork from the approved prototype. The featured photo comes from the signed-in archive.
