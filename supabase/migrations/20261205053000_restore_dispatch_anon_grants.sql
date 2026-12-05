-- LH-12: restore shared dispatch board access for the publishable (anon) key.
-- Production phones were failing loadBoard with:
--   42501 permission denied for table households / visits / change_log
-- Staff dispatch uses the Vite publishable key as anon (no login). Portal
-- migrations never intentionally revoked these; re-assert grants + RLS.

grant select, insert, update, delete on public.households to anon;
grant select, insert, update, delete on public.visits to anon;
grant select, insert, update, delete on public.change_log to anon;

drop policy if exists "anon all households" on public.households;
create policy "anon all households"
  on public.households for all to anon
  using (true) with check (true);

drop policy if exists "anon all visits" on public.visits;
create policy "anon all visits"
  on public.visits for all to anon
  using (true) with check (true);

drop policy if exists "anon all change_log" on public.change_log;
create policy "anon all change_log"
  on public.change_log for all to anon
  using (true) with check (true);

-- Belt-and-suspenders: anonymous auth sessions use role authenticated.
-- Keep the same open board for staff phones if a session JWT is present.
grant select, insert, update, delete on public.households to authenticated;
grant select, insert, update, delete on public.visits to authenticated;
grant select, insert, update, delete on public.change_log to authenticated;

drop policy if exists "authenticated all households" on public.households;
create policy "authenticated all households"
  on public.households for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated all visits" on public.visits;
create policy "authenticated all visits"
  on public.visits for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated all change_log" on public.change_log;
create policy "authenticated all change_log"
  on public.change_log for all to authenticated
  using (true) with check (true);
