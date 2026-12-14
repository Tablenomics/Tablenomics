-- Tablenomics database setup for Supabase.
-- Run once in Supabase: SQL Editor > New query > paste this file > Run.
--
-- What is stored: spending, receipts (with photos), stores, savings, goals and each client's plan.
-- What is NOT stored: household members, health focus, allergies, health numbers, food standards.
-- Those stay on the client's device; the app never sends them.
--
-- Each signed-in client can read and change only their own rows. You (the coach) work from the
-- Supabase dashboard, which can see everything. The plan (tier), Snapshot findings and start date
-- are yours to set: clients can't change those columns.

-- ---------- Households: one row per client ----------
create table if not exists public.households (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,       -- what the app syncs (spending, stores, savings...)
  tier        text check (tier in ('snapshot','app','appyr','coached')),  -- set by you
  snapshot    jsonb,                                    -- set by you: {"date":"2027-01-08","opps":640,"target":55,"notes":"..."}
  since       date,                                     -- set by you: when billing started
  coach_notes text,                                     -- private to you; the app doesn't read it
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
alter table public.households enable row level security;

drop policy if exists "households: read own" on public.households;
drop policy if exists "households: add own" on public.households;
drop policy if exists "households: change own" on public.households;
create policy "households: read own"   on public.households for select to authenticated using (user_id = (select auth.uid()));
create policy "households: add own"    on public.households for insert to authenticated with check (user_id = (select auth.uid()));
create policy "households: change own" on public.households for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.households from anon, authenticated;
grant select (user_id, data, tier, snapshot, since, updated_at) on public.households to authenticated;
grant insert (user_id, data, updated_at) on public.households to authenticated;
grant update (user_id, data, updated_at) on public.households to authenticated;  -- user_id is listed because the app saves with an upsert; the policy still pins it to the signed-in client

-- ---------- Receipts: one row per receipt a client saves ----------
create table if not exists public.receipts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ledger_id    text not null,                 -- matches the purchase in the app
  store        text,
  total        numeric(10,2),
  purchased_on date,
  photo_path   text,                          -- file in the private "receipts" storage bucket
  status       text not null default 'waiting' check (status in ('waiting','checked')),
  found        numeric(10,2) not null default 0,   -- price errors and missed deals you found, in dollars
  coach_note   text,                          -- shown to the client
  checked_at   timestamptz,
  created_at   timestamptz not null default now(),
  unique (user_id, ledger_id)
);
alter table public.receipts enable row level security;

drop policy if exists "receipts: read own" on public.receipts;
drop policy if exists "receipts: add own" on public.receipts;
drop policy if exists "receipts: delete own" on public.receipts;
create policy "receipts: read own"   on public.receipts for select to authenticated using (user_id = (select auth.uid()));
create policy "receipts: add own"    on public.receipts for insert to authenticated with check (user_id = (select auth.uid()));
create policy "receipts: delete own" on public.receipts for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.receipts from anon, authenticated;
grant select, delete on public.receipts to authenticated;
grant insert (ledger_id, store, total, purchased_on, photo_path) on public.receipts to authenticated;

-- When you mark a receipt checked, record the time automatically.
create or replace function public.receipts_checked_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'checked' and old.status is distinct from 'checked' and new.checked_at is null then
    new.checked_at := now();
  end if;
  return new;
end $$;
drop trigger if exists receipts_checked_at on public.receipts;
create trigger receipts_checked_at before update on public.receipts
  for each row execute function public.receipts_checked_at();

-- ---------- Receipt photos: private bucket, one folder per client ----------
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false)
  on conflict (id) do nothing;

drop policy if exists "receipt photos: read own" on storage.objects;
drop policy if exists "receipt photos: add own" on storage.objects;
drop policy if exists "receipt photos: replace own" on storage.objects;
drop policy if exists "receipt photos: delete own" on storage.objects;
create policy "receipt photos: read own" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipt photos: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipt photos: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "receipt photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- "Delete my data" in the app ----------
-- Deletes the client's sign-in; their household row and receipts go with it.
-- (The app removes their receipt photos first.)
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
