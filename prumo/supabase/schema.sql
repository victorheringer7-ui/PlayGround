-- Execute uma vez no SQL Editor do Supabase.
create table if not exists public.vaults (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null check (pg_column_size(payload) < 8 * 1024 * 1024),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.vaults enable row level security;
alter table public.vaults force row level security;

drop policy if exists "dono le" on public.vaults;
drop policy if exists "dono cria" on public.vaults;
drop policy if exists "dono altera" on public.vaults;
create policy "dono le" on public.vaults for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono cria" on public.vaults for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dono altera" on public.vaults for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.vaults from anon, authenticated;
grant select, insert, update on public.vaults to authenticated;

-- Exclui a própria conta e, por cascata, o cofre.
create or replace function public.delete_me() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
