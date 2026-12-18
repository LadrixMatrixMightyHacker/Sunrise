-- Méso : schéma de synchronisation. À exécuter une fois dans Supabase > SQL Editor.
--
-- Une seule table générique : chaque ligne est un exercice, une séance, une série…
-- (« kind ») et son contenu est en JSON. Ajouter un sport ou un champ dans l'application
-- ne demande donc aucune migration. Chaque utilisateur ne voit que ses propres lignes.

create sequence if not exists public.records_rev;

create table if not exists public.records (
  user_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text   not null,
  id         text   not null,
  data       jsonb  not null,
  updated_at bigint not null,            -- horodatage de l'appareil, en ms
  deleted    boolean not null default false,
  rev        bigint not null default 0,  -- numéro de version du serveur, fixé par le déclencheur
  primary key (user_id, kind, id)
);

create unique index if not exists records_pull on public.records (user_id, rev);

-- La version la plus récente gagne : une écriture plus ancienne est ignorée sans erreur.
create or replace function public.records_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return null;
  end if;
  new.rev := nextval('public.records_rev');
  return new;
end $$;

revoke execute on function public.records_guard() from public, anon, authenticated;

drop trigger if exists records_guard on public.records;
create trigger records_guard before insert or update on public.records
  for each row execute function public.records_guard();

alter table public.records enable row level security;

drop policy if exists "lire ses lignes" on public.records;
create policy "lire ses lignes" on public.records
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "ajouter ses lignes" on public.records;
create policy "ajouter ses lignes" on public.records
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "modifier ses lignes" on public.records;
create policy "modifier ses lignes" on public.records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update on public.records to authenticated;