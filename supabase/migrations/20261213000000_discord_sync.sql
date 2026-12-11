-- Only status crosses the browser boundary. Channel, people file and tokens live with the owner runner.
create table public.discord_sync_state (
  singleton boolean primary key default true check (singleton),
  status text not null default 'idle' check (status in ('idle','queued','running','done','failed')),
  changed_at timestamptz not null default now(),
  runner_seen_at timestamptz
);
alter table public.discord_sync_state enable row level security;
revoke all on public.discord_sync_state from public, anon, authenticated;
grant select, update on public.discord_sync_state to service_role;
insert into public.discord_sync_state default values;

create function public.discord_sync(p_start boolean default false) returns text
language plpgsql security definer set search_path = ''
as $$
declare result text;
begin
  if not exists (select 1 from public.people
                  where id = (select private.current_person_id()) and is_owner)
  then raise exception 'Owner access required' using errcode = '42501'; end if;

  if p_start then
    update public.discord_sync_state set status = 'queued', changed_at = now()
      where singleton and status in ('idle','done','failed')
        and runner_seen_at > now() - interval '1 minute';
  end if;
  select case when status in ('queued','running') then
           case when runner_seen_at > now() - interval '1 minute' then status else 'interrupted' end
         when runner_seen_at > now() - interval '1 minute' then status
         else 'offline' end
    into result from public.discord_sync_state where singleton;
  return result;
end;
$$;
revoke all on function public.discord_sync(boolean) from public, anon, authenticated;
grant execute on function public.discord_sync(boolean) to authenticated;
