# Memory Constellation

Signed-in friends enter at `/`. The existing newest-first timeline is at `/memories`, and memory addresses still begin with `/m/`.

An owner with Supabase dashboard access selects a group photo and up to four photo or quote stars for everyone. In the private SQL editor, list the photos of that Memory in the order Ezeli displays them. Replace the placeholder with the part after `/m/` in the Memory address.

```sql
select m.id as memory, p.message_id as item, p.at, pe.display_name
from public.memories m
join public.photos p on p.memory_id = m.id
join public.people pe on pe.id = p.person_id
where m.key = '<memory address key>'
order by p.at, p.seq;
```

To choose a quote, list the authored lines of its Memory in the same private editor. The text is displayed for selection. Save only the two UUIDs in Vault.

```sql
select m.id as memory, g.id as item, g.at, pe.display_name, g.text
from public.memories m
join public.messages g on g.memory_id = m.id
join public.people pe on pe.id = g.person_id
where m.key = '<memory address key>' and g.text ~ '[^[:space:]]'
order by g.at, g.seq;
```

In Supabase Vault, create or update the secret named `ezeli_constellation`. Use the selected row's UUIDs in this JSON object.

```json
{
  "featured": {"memory": "<memory UUID>", "item": "<photo message UUID>"},
  "stars": [
    {"kind": "photo", "memory": "<memory UUID>", "item": "<photo message UUID>"},
    {"kind": "quote", "memory": "<memory UUID>", "item": "<authored message UUID>"}
  ]
}
```

Keep these references in Vault. A Memory's address can change if its first photo is hidden. The saved Memory UUID stays with the Memory and Ezeli resolves its current address. Ezeli displays distinct, available stars in the saved order. If the featured photo is unavailable, the first available photo star becomes the cover. A photo and its authored caption can be two distinct stars. Quotes use the stored chat text and lead to that line in the Memory. The timeline link is available with or without a cover.

`public/constellation-sky.webp` is the synthetic sky artwork from the approved prototype. The featured photo comes from the signed-in archive.
