-- Mafia Experience — official 20-player / 5-group game configuration.
-- Additive migration: preserves legacy roles and assignments; does not drop user data.
-- Apply only after the existing schema, bilingual, role-visibility and shared-QR migrations.

begin;

-- -----------------------------------------------------------------------------
-- 1) Enforce a 20-player maximum, independent of the registration entry point.
-- -----------------------------------------------------------------------------
alter table public.event_access_codes
  alter column max_participants set default 20;

update public.event_access_codes
set max_participants = 20
where max_participants > 20;

alter table public.event_access_codes
  drop constraint if exists event_access_codes_max_participants_check;

alter table public.event_access_codes
  add constraint event_access_codes_max_participants_check
  check (max_participants between 1 and 20);

create or replace function public.enforce_event_participant_capacity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_needs_capacity_check boolean := false;
begin
  if new.status = 'registered' then
    if tg_op = 'INSERT' then
      v_needs_capacity_check := true;
    else
      v_needs_capacity_check := old.status is distinct from 'registered';
    end if;
  end if;

  if v_needs_capacity_check then
    -- Serialize registrations for one event to prevent concurrent overbooking.
    perform 1 from public.events e where e.id = new.event_id for update;
    select count(*)::integer into v_count
    from public.event_participants ep
    where ep.event_id = new.event_id
      and ep.status = 'registered'
      and ep.profile_id <> new.profile_id;

    if v_count >= 20 then
      raise exception 'Les 20 places de cet événement sont déjà prises.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_event_participant_capacity on public.event_participants;
create trigger enforce_event_participant_capacity
before insert or update of status on public.event_participants
for each row execute function public.enforce_event_participant_capacity();

-- Keep the active shared-QR record at the official limit.
update public.event_access_codes
set max_participants = least(max_participants, 20);

create or replace function public.create_shared_event_access_atomic(
  p_event_id uuid,
  p_token_hash text,
  p_created_by uuid,
  p_expires_at timestamptz
)
returns table (access_code_id uuid, expires_at timestamptz, max_participants integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text;
  v_id uuid;
  v_role_count integer;
begin
  if p_event_id is null or p_created_by is null or p_expires_at is null
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Paramètres du QR commun invalides.';
  end if;

  select e.status into v_status
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then raise exception 'Événement introuvable.'; end if;
  if v_status = 'closed' then raise exception 'Cet événement est clôturé.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_created_by and p.app_role = 'admin'
  ) then raise exception 'Accès administrateur requis.'; end if;
  select count(distinct r.name)::integer into v_role_count
  from public.roles r
  where r.event_id = p_event_id
    and r.name in ('Mafia', 'Citoyen', 'Docteur', 'Enquêteur');
  if v_role_count <> 4 then
    raise exception 'Les quatre rôles officiels doivent être configurés avant de générer le QR commun.';
  end if;

  update public.event_access_codes
  set is_active = false
  where event_id = p_event_id and is_active = true;

  insert into public.event_access_codes(event_id, token_hash, max_participants, expires_at, created_by)
  values (p_event_id, lower(p_token_hash), 20, p_expires_at, p_created_by)
  returning id into v_id;

  return query select v_id, p_expires_at, 20;
end;
$$;

revoke all on function public.create_shared_event_access_atomic(uuid, text, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.create_shared_event_access_atomic(uuid, text, uuid, timestamptz)
  to service_role;

-- -----------------------------------------------------------------------------
-- 2) Official roles. Old role rows are intentionally retained for history.
-- -----------------------------------------------------------------------------
alter table public.roles add column if not exists role_code text;

update public.roles
set role_code = case name
  when 'Mafia' then 'ROLE-MAFIA'
  when 'Citoyen' then 'ROLE-CITIZEN'
  when 'Docteur' then 'ROLE-DOCTOR'
  when 'Enquêteur' then 'ROLE-INVESTIGATOR'
  else role_code
end
where name in ('Mafia', 'Citoyen', 'Docteur', 'Enquêteur');

create unique index if not exists roles_event_role_code_uidx
  on public.roles(event_id, role_code)
  where role_code is not null;

create or replace function public.ensure_official_mafia_roles(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.roles(event_id, role_code, name, description, name_ar, description_ar)
  values
    (p_event_id, 'ROLE-MAFIA', 'Mafia', 'Préserve son identité secrète et cherche à éliminer les citoyens.', 'المافيا', 'تحافظ على هويتها السرية وتحاول إقصاء المواطنين.'),
    (p_event_id, 'ROLE-CITIZEN', 'Citoyen', 'Observe les comportements et aide à identifier la Mafia.', 'مواطن', 'يراقب التصرفات ويساعد على كشف المافيا.'),
    (p_event_id, 'ROLE-DOCTOR', 'Docteur', 'Protège secrètement un joueur pendant chaque nuit.', 'طبيب', 'يحمي لاعباً واحداً سراً خلال كل ليلة.'),
    (p_event_id, 'ROLE-INVESTIGATOR', 'Enquêteur', 'Vérifie secrètement un joueur pour découvrir la Mafia.', 'محقق', 'يتحقق سراً من هوية لاعب لاكتشاف المافيا.')
  on conflict (event_id, name) do nothing;
end;
$$;
revoke all on function public.ensure_official_mafia_roles(uuid) from public, anon, authenticated;

-- Seed existing events without deleting or rewriting legacy role rows.
do $$
declare
  v_event record;
begin
  for v_event in select id from public.events loop
    perform public.ensure_official_mafia_roles(v_event.id);
  end loop;
end;
$$;

create or replace function public.seed_official_mafia_roles_after_event_create()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.ensure_official_mafia_roles(new.id);
  return new;
end;
$$;

drop trigger if exists seed_official_mafia_roles_after_event_create on public.events;
create trigger seed_official_mafia_roles_after_event_create
after insert on public.events
for each row execute function public.seed_official_mafia_roles_after_event_create();
revoke all on function public.seed_official_mafia_roles_after_event_create() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3) Group and player identifiers. Legacy participant/role rows are retained.
-- -----------------------------------------------------------------------------
create table if not exists public.game_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  group_number smallint not null check (group_number between 1 and 5),
  group_code text not null,
  status text not null default 'ready' check (status in ('ready', 'live', 'closed')),
  created_at timestamptz not null default now(),
  unique (event_id, group_number),
  unique (event_id, group_code),
  unique (event_id, id)
);

create or replace function public.sync_game_group_status_with_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    update public.game_groups
    set status = case new.status
      when 'live' then 'live'
      when 'closed' then 'closed'
      else 'ready'
    end
    where event_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_game_group_status_with_event on public.events;
create trigger sync_game_group_status_with_event
after update of status on public.events
for each row execute function public.sync_game_group_status_with_event();
revoke all on function public.sync_game_group_status_with_event() from public, anon, authenticated;

alter table public.event_participants
  add column if not exists group_id uuid,
  add column if not exists player_code text;

alter table public.participant_roles
  add column if not exists group_id uuid,
  add column if not exists assignment_code uuid default gen_random_uuid();

alter table public.votes
  add column if not exists group_id uuid;

-- Add foreign keys only if they do not already exist.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'event_participants_group_id_fkey') then
    alter table public.event_participants
      add constraint event_participants_group_id_fkey
      foreign key (group_id) references public.game_groups(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'participant_roles_group_id_fkey') then
    alter table public.participant_roles
      add constraint participant_roles_group_id_fkey
      foreign key (group_id) references public.game_groups(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'votes_group_id_fkey') then
    alter table public.votes
      add constraint votes_group_id_fkey
      foreign key (group_id) references public.game_groups(id) on delete set null;
  end if;
end;
$$;

create unique index if not exists event_participants_event_player_code_uidx
  on public.event_participants(event_id, player_code)
  where player_code is not null;
create unique index if not exists participant_roles_group_role_uidx
  on public.participant_roles(group_id, role_id)
  where group_id is not null;
create unique index if not exists participant_roles_assignment_code_uidx
  on public.participant_roles(assignment_code)
  where assignment_code is not null;
create index if not exists game_groups_event_idx
  on public.game_groups(event_id, group_number);
create index if not exists votes_event_group_idx
  on public.votes(event_id, group_id);

-- Store prior assignments before the new group generator replaces a participant's
-- current role. This is an append-only history table; the old role rows remain.
create table if not exists public.participant_role_assignment_history (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  participant_id uuid not null,
  previous_role_id uuid,
  previous_assigned_at timestamptz,
  archived_at timestamptz not null default now()
);

alter table public.game_groups enable row level security;
alter table public.participant_role_assignment_history enable row level security;

drop policy if exists game_groups_select_admin_or_member on public.game_groups;
create policy game_groups_select_admin_or_member on public.game_groups
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.event_participants ep
    where ep.event_id = game_groups.event_id
      and ep.group_id = game_groups.id
      and ep.profile_id = auth.uid()
      and ep.status = 'registered'
  )
);

drop policy if exists game_groups_admin_manage on public.game_groups;
create policy game_groups_admin_manage on public.game_groups
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists participant_role_history_admin_select on public.participant_role_assignment_history;
create policy participant_role_history_admin_select on public.participant_role_assignment_history
for select to authenticated using (public.is_admin());

grant select on public.game_groups to authenticated;
grant select on public.participant_role_assignment_history to authenticated;

-- -----------------------------------------------------------------------------
-- 4) Create five groups and assign exactly one copy of each official role.
--    The operation is atomic and can be run only once per event.
-- -----------------------------------------------------------------------------
create or replace function public.generate_event_groups(p_event_id uuid)
returns table(group_id uuid, group_code text, player_count integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_status text;
  v_count integer;
  v_group record;
  v_role_count integer;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;

  select e.status into v_event_status
  from public.events e where e.id = p_event_id for update;
  if not found then raise exception 'Événement introuvable.'; end if;
  if v_event_status <> 'draft' then
    raise exception 'Les groupes peuvent être générés uniquement avant le démarrage de l’événement.';
  end if;
  if exists (select 1 from public.game_groups g where g.event_id = p_event_id) then
    raise exception 'Les groupes de cet événement existent déjà. Ils ne seront pas remplacés automatiquement.';
  end if;

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = p_event_id and ep.status = 'registered';
  if v_count <> 20 then
    raise exception 'Il faut exactement 20 participants inscrits pour générer les cinq groupes.';
  end if;

  perform public.ensure_official_mafia_roles(p_event_id);
  select count(*)::integer into v_role_count
  from public.roles r
  where r.event_id = p_event_id
    and r.role_code in ('ROLE-MAFIA', 'ROLE-CITIZEN', 'ROLE-DOCTOR', 'ROLE-INVESTIGATOR');
  if v_role_count <> 4 then raise exception 'Les quatre rôles officiels sont introuvables.'; end if;

  -- Archive pre-existing role assignments before changing current assignments.
  insert into public.participant_role_assignment_history(
    event_id, participant_id, previous_role_id, previous_assigned_at
  )
  select pr.event_id, pr.participant_id, pr.role_id, pr.assigned_at
  from public.participant_roles pr
  join public.event_participants ep
    on ep.event_id = pr.event_id and ep.profile_id = pr.participant_id
  where pr.event_id = p_event_id and ep.status = 'registered';

  for v_group in
    select series.group_number as n
    from generate_series(1, 5) as series(group_number)
  loop
    insert into public.game_groups(event_id, group_number, group_code)
    values (p_event_id, v_group.n, 'GRP-' || lpad(v_group.n::text, 3, '0'));
  end loop;

  with numbered_players as (
    select ep.profile_id,
           row_number() over (order by random())::integer as rn
    from public.event_participants ep
    where ep.event_id = p_event_id and ep.status = 'registered'
  ), group_mapping as (
    select np.profile_id,
           g.id as group_id,
           'PLY-' || lpad(np.rn::text, 3, '0') as player_code
    from numbered_players np
    join public.game_groups g
      on g.event_id = p_event_id
     and g.group_number = ((np.rn - 1) / 4) + 1
  )
  update public.event_participants ep
  set group_id = gm.group_id,
      player_code = gm.player_code
  from group_mapping gm
  where ep.event_id = p_event_id and ep.profile_id = gm.profile_id;

  -- Assign one random ordering of the four roles to the four members of each group.
  for v_group in
    select g.id, g.group_number
    from public.game_groups g
    where g.event_id = p_event_id
    order by g.group_number
  loop
    with members as (
      select ep.profile_id,
             row_number() over (order by random())::integer as rn
      from public.event_participants ep
      where ep.event_id = p_event_id
        and ep.group_id = v_group.id
        and ep.status = 'registered'
    ), official_roles as (
      select r.id,
             row_number() over (order by random())::integer as rn
      from public.roles r
      where r.event_id = p_event_id
        and r.role_code in ('ROLE-MAFIA', 'ROLE-CITIZEN', 'ROLE-DOCTOR', 'ROLE-INVESTIGATOR')
    )
    insert into public.participant_roles(
      event_id, participant_id, role_id, group_id, assignment_code, assigned_at
    )
    select p_event_id, m.profile_id, r.id, v_group.id, gen_random_uuid(), now()
    from members m
    join official_roles r on r.rn = m.rn
    on conflict (event_id, participant_id) do update
      set role_id = excluded.role_id,
          group_id = excluded.group_id,
          assignment_code = excluded.assignment_code,
          assigned_at = excluded.assigned_at;
  end loop;

  if exists (
    select 1
    from public.game_groups g
    left join public.event_participants ep
      on ep.event_id = g.event_id and ep.group_id = g.id and ep.status = 'registered'
    left join public.participant_roles pr
      on pr.event_id = g.event_id and pr.group_id = g.id
    where g.event_id = p_event_id
    group by g.id
    having count(distinct ep.profile_id) <> 4
       or count(distinct pr.role_id) <> 4
  ) then
    raise exception 'La répartition générée ne respecte pas quatre joueurs et quatre rôles uniques par groupe.';
  end if;

  -- Group generation is only allowed while the event is still in draft.
  -- Remove provisional per-player mission assignments for this event, then
  -- rebuild them from each participant's definitive role. Mission definitions
  -- in public.missions are never deleted. Other events are never touched.
  delete from public.participant_missions pm
  where pm.event_id = p_event_id
    and exists (
      select 1
      from public.event_participants ep
      where ep.event_id = p_event_id
        and ep.profile_id = pm.participant_id
        and ep.status = 'registered'
    );

  -- Reassign open and role-specific missions according to the final role.
  insert into public.participant_missions(event_id, participant_id, mission_id)
  select pr.event_id, pr.participant_id, m.id
  from public.participant_roles pr
  join public.missions m
    on m.event_id = pr.event_id
   and m.is_active = true
   and (m.secret_for_role_id is null or m.secret_for_role_id = pr.role_id)
  where pr.event_id = p_event_id and pr.group_id is not null
  on conflict (mission_id, participant_id) do nothing;

  return query
  select g.id, g.group_code,
         (select count(*)::integer from public.event_participants ep where ep.group_id = g.id and ep.status = 'registered')
  from public.game_groups g
  where g.event_id = p_event_id
  order by g.group_number;
end;
$$;

revoke all on function public.generate_event_groups(uuid) from public, anon;
grant execute on function public.generate_event_groups(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5) Group-isolated voting. Existing rows are retained with group_id = NULL.
-- -----------------------------------------------------------------------------
create or replace function public.get_vote_candidates(p_event_id uuid)
returns table(profile_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
begin
  if not public.is_admin() and not public.is_event_member(p_event_id) then
    raise exception 'You are not registered for this event';
  end if;
  if not public.is_admin() then
    select ep.group_id into v_group_id
    from public.event_participants ep
    where ep.event_id = p_event_id
      and ep.profile_id = auth.uid()
      and ep.status = 'registered';
    if v_group_id is null then raise exception 'Les groupes ne sont pas encore générés.'; end if;
  end if;
  return query
  select ep.profile_id, p.full_name
  from public.event_participants ep
  join public.profiles p on p.id = ep.profile_id
  where ep.event_id = p_event_id
    and ep.status = 'registered'
    and (public.is_admin() or ep.group_id = v_group_id)
  order by p.full_name;
end;
$$;

create or replace function public.cast_vote(p_event_id uuid, p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
  v_target_group_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_event_member(p_event_id) then raise exception 'You are not registered for this event'; end if;
  if not exists (select 1 from public.event_settings where event_id = p_event_id and voting_open = true) then
    raise exception 'Voting is currently closed';
  end if;
  if p_target_id = auth.uid() then raise exception 'You cannot vote for yourself'; end if;

  select ep.group_id into v_group_id
  from public.event_participants ep
  where ep.event_id = p_event_id and ep.profile_id = auth.uid() and ep.status = 'registered';
  select ep.group_id into v_target_group_id
  from public.event_participants ep
  where ep.event_id = p_event_id and ep.profile_id = p_target_id and ep.status = 'registered';

  if v_group_id is null or v_target_group_id is null then
    raise exception 'Les groupes doivent être générés avant le vote.';
  end if;
  if v_group_id <> v_target_group_id then
    raise exception 'Tu peux voter uniquement pour un participant de ton groupe.';
  end if;

  insert into public.votes(event_id, group_id, voter_id, target_id)
  values (p_event_id, v_group_id, auth.uid(), p_target_id);
exception when unique_violation then
  raise exception 'You have already voted for this event';
end;
$$;

create or replace function public.get_vote_results(p_event_id uuid)
returns table(target_id uuid, target_name text, vote_count bigint)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
begin
  if not public.is_admin() and not public.is_event_member(p_event_id) then
    raise exception 'You are not registered for this event';
  end if;
  if not public.is_admin() and not exists (
    select 1 from public.event_settings where event_id = p_event_id and results_published = true
  ) then raise exception 'Results are not published'; end if;
  if not public.is_admin() then
    select ep.group_id into v_group_id
    from public.event_participants ep
    where ep.event_id = p_event_id and ep.profile_id = auth.uid() and ep.status = 'registered';
  end if;
  return query
  select v.target_id, p.full_name, count(*)::bigint
  from public.votes v
  join public.profiles p on p.id = v.target_id
  where v.event_id = p_event_id
    and (public.is_admin() or v.group_id = v_group_id)
  group by v.target_id, p.full_name
  order by count(*) desc, p.full_name;
end;
$$;

create or replace function public.get_event_reveal(p_event_id uuid)
returns table (
  profile_id uuid,
  full_name text,
  role_name text,
  role_name_ar text,
  vote_count bigint,
  is_mafia boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
begin
  if not public.is_admin() and not public.is_event_member(p_event_id) then
    raise exception 'You are not registered for this event';
  end if;
  if not exists (
    select 1 from public.event_settings es
    where es.event_id = p_event_id and es.results_published = true
  ) then raise exception 'The final reveal has not been published'; end if;
  if not public.is_admin() then
    select ep.group_id into v_group_id
    from public.event_participants ep
    where ep.event_id = p_event_id and ep.profile_id = auth.uid() and ep.status = 'registered';
  end if;
  return query
  select ep.profile_id,
         p.full_name,
         r.name,
         r.name_ar,
         count(v.id)::bigint as vote_count,
         coalesce(lower(r.name) = 'mafia', false) as is_mafia
  from public.event_participants ep
  join public.profiles p on p.id = ep.profile_id
  left join public.participant_roles pr
    on pr.event_id = ep.event_id and pr.participant_id = ep.profile_id
  left join public.roles r
    on r.id = pr.role_id and r.event_id = pr.event_id
  left join public.votes v
    on v.event_id = ep.event_id and v.target_id = ep.profile_id
   and (public.is_admin() or v.group_id = v_group_id)
  where ep.event_id = p_event_id
    and ep.status = 'registered'
    and (public.is_admin() or ep.group_id = v_group_id)
  group by ep.profile_id, p.full_name, r.name, r.name_ar
  order by count(v.id) desc, p.full_name;
end;
$$;

revoke all on function public.get_vote_candidates(uuid) from public, anon;
revoke all on function public.cast_vote(uuid, uuid) from public, anon;
revoke all on function public.get_vote_results(uuid) from public, anon;
revoke all on function public.get_event_reveal(uuid) from public, anon;
grant execute on function public.get_vote_candidates(uuid) to authenticated;
grant execute on function public.cast_vote(uuid, uuid) to authenticated;
grant execute on function public.get_vote_results(uuid) to authenticated;
grant execute on function public.get_event_reveal(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6) Shared QR redemption: only official roles are used for new registrations.
--    Group generation later enforces one of each role in every group.
-- -----------------------------------------------------------------------------
create or replace function public.redeem_shared_event_access_atomic(
  p_token_hash text,
  p_user_id uuid
)
returns table (
  event_id uuid,
  role_name text,
  already_registered boolean,
  participant_count integer,
  max_participants integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code public.event_access_codes%rowtype;
  v_event_status text;
  v_existing_status text;
  v_existing_group_id uuid;
  v_role_id uuid;
  v_role_name text;
  v_count integer;
  v_already boolean := false;
begin
  if p_user_id is null then raise exception 'Connexion requise.'; end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'QR commun invalide.';
  end if;

  select c.* into v_code
  from public.event_access_codes c
  where c.token_hash = lower(p_token_hash)
  for update;
  if not found or not v_code.is_active then raise exception 'QR commun invalide ou désactivé.'; end if;
  if v_code.expires_at <= now() then raise exception 'Ce QR commun a expiré.'; end if;

  select e.status into v_event_status
  from public.events e
  where e.id = v_code.event_id
  for update;
  if not found then raise exception 'Événement introuvable.'; end if;
  if v_event_status = 'closed' then raise exception 'Cet événement est clôturé.'; end if;

  perform public.ensure_official_mafia_roles(v_code.event_id);

  select ep.status, ep.group_id into v_existing_status, v_existing_group_id
  from public.event_participants ep
  where ep.event_id = v_code.event_id and ep.profile_id = p_user_id;
  if v_existing_status = 'registered' then v_already := true; end if;

  if not v_already
     and exists (select 1 from public.game_groups g where g.event_id = v_code.event_id)
     and v_existing_group_id is null then
    raise exception 'Les groupes ont déjà été générés. Les inscriptions sont fermées.';
  end if;

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = v_code.event_id and ep.status = 'registered';
  if not v_already and v_count >= least(v_code.max_participants, 20) then
    raise exception 'Les 20 places de cet événement sont déjà prises.';
  end if;

  if not v_already then
    insert into public.event_participants(event_id, profile_id, status)
    values (v_code.event_id, p_user_id, 'registered')
    on conflict (event_id, profile_id)
    do update set status = 'registered';
  end if;

  select pr.role_id into v_role_id
  from public.participant_roles pr
  join public.roles r on r.id = pr.role_id and r.event_id = pr.event_id
  where pr.event_id = v_code.event_id
    and pr.participant_id = p_user_id
    and r.role_code in ('ROLE-MAFIA', 'ROLE-CITIZEN', 'ROLE-DOCTOR', 'ROLE-INVESTIGATOR');
  -- A legacy role assignment is not reused for the new official game.
  -- It remains in the roles table; the current assignment is switched to an official role.

  if v_role_id is null then
    -- If this participant had a legacy role, preserve that assignment before
    -- replacing it with a role from the official four-role set.
    insert into public.participant_role_assignment_history(
      event_id, participant_id, previous_role_id, previous_assigned_at
    )
    select pr.event_id, pr.participant_id, pr.role_id, pr.assigned_at
    from public.participant_roles pr
    where pr.event_id = v_code.event_id
      and pr.participant_id = p_user_id;

    select r.id into v_role_id
    from public.roles r
    left join public.participant_roles pr
      on pr.event_id = r.event_id and pr.role_id = r.id
    left join public.event_participants active_ep
      on active_ep.event_id = pr.event_id
      and active_ep.profile_id = pr.participant_id
      and active_ep.status = 'registered'
    where r.event_id = v_code.event_id
      and r.role_code in ('ROLE-MAFIA', 'ROLE-CITIZEN', 'ROLE-DOCTOR', 'ROLE-INVESTIGATOR')
    group by r.id
    order by count(active_ep.profile_id) asc, random()
    limit 1;
    if v_role_id is null then raise exception 'Les quatre rôles officiels sont introuvables.'; end if;

    insert into public.participant_roles(event_id, participant_id, role_id)
    values (v_code.event_id, p_user_id, v_role_id)
    on conflict (event_id, participant_id) do update
      set role_id = excluded.role_id,
          group_id = null,
          assignment_code = gen_random_uuid(),
          assigned_at = now();
  end if;

  select r.name into v_role_name
  from public.roles r
  where r.id = v_role_id and r.event_id = v_code.event_id;
  if v_role_name is null then raise exception 'Le personnage attribué est indisponible.'; end if;

  insert into public.participant_missions(event_id, participant_id, mission_id)
  select v_code.event_id, p_user_id, m.id
  from public.missions m
  where m.event_id = v_code.event_id
    and m.is_active = true
    and (m.secret_for_role_id is null or m.secret_for_role_id = v_role_id)
  on conflict (mission_id, participant_id) do nothing;

  insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
  values (
    v_code.event_id, p_user_id,
    'Inscription confirmée',
    'Ta place est réservée. Ton rôle définitif sera révélé après la création des cinq groupes.',
    'تم تأكيد التسجيل',
    'تم حجز مقعدك. سيتم الكشف عن دورك النهائي بعد إنشاء المجموعات الخمس.'
  );

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = v_code.event_id and ep.status = 'registered';

  return query select v_code.event_id, v_role_name, v_already, v_count, least(v_code.max_participants, 20);
end;
$$;

revoke all on function public.redeem_shared_event_access_atomic(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_shared_event_access_atomic(text, uuid) to service_role;

notify pgrst, 'reload schema';

commit;
