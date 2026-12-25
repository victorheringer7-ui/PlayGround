-- Execute uma vez no SQL Editor do Supabase. Pode ser executado de novo depois de atualizações: não apaga dados.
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

-- ============================================================
-- Finanças compartilhadas: grupos com membros e um cofre cifrado por grupo.
-- O servidor nunca vê a chave do grupo: ela fica dentro do cofre pessoal (cifrado) de cada membro.
-- As regras abaixo (RLS) garantem que só membros leem e gravam o cofre do grupo.
-- ============================================================
create table if not exists public.groups (
  id uuid primary key,
  created_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'membro' check (role in ('dono', 'membro')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);
create table if not exists public.group_vaults (
  group_id uuid primary key references public.groups (id) on delete cascade,
  payload jsonb not null check (pg_column_size(payload) < 8 * 1024 * 1024),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);
-- Convite de uso único: guarda só o resumo (hash) do código e a chave do grupo cifrada com o código.
create table if not exists public.group_invites (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  group_id uuid not null references public.groups (id) on delete cascade,
  sealed jsonb not null check (pg_column_size(sealed) < 4096),
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table public.groups enable row level security;        alter table public.groups force row level security;
alter table public.group_members enable row level security; alter table public.group_members force row level security;
alter table public.group_vaults enable row level security;  alter table public.group_vaults force row level security;
alter table public.group_invites enable row level security; alter table public.group_invites force row level security;

create or replace function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = g and m.user_id = (select auth.uid()));
$$;

drop policy if exists "membro ve o grupo" on public.groups;
drop policy if exists "membro ve os membros" on public.group_members;
drop policy if exists "membro le o cofre" on public.group_vaults;
drop policy if exists "membro grava o cofre" on public.group_vaults;
drop policy if exists "membro convida" on public.group_invites;
drop policy if exists "autor apaga convite" on public.group_invites;
create policy "membro ve o grupo" on public.groups for select to authenticated using (public.is_member(id));
create policy "membro ve os membros" on public.group_members for select to authenticated using (public.is_member(group_id));
create policy "membro le o cofre" on public.group_vaults for select to authenticated using (public.is_member(group_id));
create policy "membro grava o cofre" on public.group_vaults for update to authenticated using (public.is_member(group_id)) with check (public.is_member(group_id));
create policy "membro convida" on public.group_invites for insert to authenticated with check (created_by = (select auth.uid()) and public.is_member(group_id));
create policy "autor apaga convite" on public.group_invites for delete to authenticated using (created_by = (select auth.uid()));

revoke all on public.groups, public.group_members, public.group_vaults, public.group_invites from anon, authenticated;
grant select on public.groups, public.group_members to authenticated;
grant select, update on public.group_vaults to authenticated;
grant insert, delete on public.group_invites to authenticated;

-- Cria o grupo, a pessoa como dona e o cofre (já cifrado no aparelho).
create or replace function public.create_group(p_id uuid, p_payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Entre de novo para criar o grupo.'; end if;
  if (select count(*) from public.group_members where user_id = (select auth.uid())) >= 20 then raise exception 'Limite de 20 grupos por pessoa.'; end if;
  insert into public.groups (id) values (p_id);
  insert into public.group_members (group_id, user_id, role) values (p_id, (select auth.uid()), 'dono');
  insert into public.group_vaults (group_id, payload) values (p_id, p_payload);
end $$;

-- Usa o convite (uma vez só) e põe a pessoa no grupo. Devolve a chave cifrada, que só abre com o código.
create or replace function public.accept_invite(p_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.group_invites;
begin
  if (select auth.uid()) is null then raise exception 'Entre de novo para usar o convite.'; end if;
  delete from public.group_invites where code_hash = p_hash and expires_at > now() returning * into i;
  if i.code_hash is null then raise exception 'Convite inválido, já usado ou vencido. Peça outro.'; end if;
  if (select count(*) from public.group_members where group_id = i.group_id) >= 10 then raise exception 'Este grupo já tem 10 pessoas.'; end if;
  insert into public.group_members (group_id, user_id) values (i.group_id, (select auth.uid())) on conflict do nothing;
  return jsonb_build_object('group_id', i.group_id, 'sealed', i.sealed);
end $$;

-- Lista quem está no grupo (só para membros).
create or replace function public.group_people(p_group uuid)
returns table (user_id uuid, email text, role text, me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(p_group) then raise exception 'Você não participa deste grupo.'; end if;
  return query select m.user_id, u.email::text, m.role, m.user_id = (select auth.uid())
    from public.group_members m join auth.users u on u.id = m.user_id
    where m.group_id = p_group order by m.joined_at;
end $$;

-- Sai do grupo. Se a pessoa era a dona, quem entrou primeiro assume; o grupo vazio é apagado.
create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare era_dono boolean;
begin
  delete from public.group_members where group_id = p_group and user_id = (select auth.uid()) returning role = 'dono' into era_dono;
  if not exists (select 1 from public.group_members where group_id = p_group) then delete from public.groups where id = p_group;
  elsif era_dono and not exists (select 1 from public.group_members where group_id = p_group and role = 'dono') then
    update public.group_members set role = 'dono'
      where group_id = p_group and user_id = (select user_id from public.group_members where group_id = p_group order by joined_at limit 1);
  end if;
end $$;

-- A dona do grupo tira outra pessoa.
create or replace function public.remove_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = (select auth.uid()) and role = 'dono') then raise exception 'Só quem é dono do grupo pode tirar alguém.'; end if;
  if p_user = (select auth.uid()) then raise exception 'Para sair, use Sair do grupo.'; end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  delete from public.group_invites where group_id = p_group and created_by = p_user;
end $$;

-- Exclui a própria conta: sai dos grupos (passando a posse adiante) e apaga o cofre por cascata.
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  for g in select group_id from public.group_members where user_id = (select auth.uid()) loop perform public.leave_group(g); end loop;
  delete from auth.users where id = (select auth.uid());
end $$;

revoke all on function public.is_member(uuid), public.create_group(uuid, jsonb), public.accept_invite(text), public.group_people(uuid), public.leave_group(uuid), public.remove_member(uuid, uuid), public.delete_me() from public, anon;
grant execute on function public.is_member(uuid), public.create_group(uuid, jsonb), public.accept_invite(text), public.group_people(uuid), public.leave_group(uuid), public.remove_member(uuid, uuid), public.delete_me() to authenticated;
