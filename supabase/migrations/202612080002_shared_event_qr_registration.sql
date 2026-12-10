-- Shared public QR registration for Mafia Experience.
-- Apply after the existing schema, QR-role, bilingual automation and role-visibility migrations.
-- One QR token can be used by up to 30 unique registered participants.

create table if not exists public.event_access_codes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  max_participants integer not null default 30 check (max_participants between 1 and 30),
  expires_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create unique index if not exists event_access_codes_one_active_per_event
  on public.event_access_codes(event_id) where is_active = true;
create index if not exists event_access_codes_event_id_idx
  on public.event_access_codes(event_id);

alter table public.event_access_codes enable row level security;
revoke all on table public.event_access_codes from public, anon, authenticated;
grant all on table public.event_access_codes to service_role;
-- No browser policies: only the trusted Edge Functions use service_role for this table.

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
  if not exists (select 1 from public.profiles p where p.id = p_created_by and p.app_role = 'admin') then
    raise exception 'Accès administrateur requis.';
  end if;
  if not exists (select 1 from public.roles r where r.event_id = p_event_id) then
    raise exception 'Créez les personnages de l’événement avant de générer le QR commun.';
  end if;

  -- Recreating the QR invalidates the previous shared link. The Admin UI warns before this action.
  update public.event_access_codes
  set is_active = false
  where event_id = p_event_id and is_active = true;

  insert into public.event_access_codes(event_id, token_hash, max_participants, expires_at, created_by)
  values (p_event_id, lower(p_token_hash), 30, p_expires_at, p_created_by)
  returning id into v_id;

  return query select v_id, p_expires_at, 30;
end;
$$;

revoke all on function public.create_shared_event_access_atomic(uuid, text, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.create_shared_event_access_atomic(uuid, text, uuid, timestamptz) to service_role;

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

  -- Serialize every redemption for this event so the 30-place cap and role balance are atomic.
  select e.status into v_event_status
  from public.events e
  where e.id = v_code.event_id
  for update;
  if not found then raise exception 'Événement introuvable.'; end if;
  if v_event_status = 'closed' then raise exception 'Cet événement est clôturé.'; end if;

  select ep.status into v_existing_status
  from public.event_participants ep
  where ep.event_id = v_code.event_id and ep.profile_id = p_user_id;

  if v_existing_status = 'registered' then
    v_already := true;
    select pr.role_id into v_role_id
    from public.participant_roles pr
    where pr.event_id = v_code.event_id and pr.participant_id = p_user_id;
  end if;

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = v_code.event_id and ep.status = 'registered';

  if not v_already and v_count >= v_code.max_participants then
    raise exception 'Les 30 places de cet événement sont déjà prises.';
  end if;

  if not exists (select 1 from public.roles r where r.event_id = v_code.event_id) then
    raise exception 'Les personnages ne sont pas encore configurés. Contactez l’organisateur.';
  end if;

  if not v_already then
    insert into public.event_participants(event_id, profile_id, status)
    values (v_code.event_id, p_user_id, 'registered')
    on conflict (event_id, profile_id)
    do update set status = 'registered';
  end if;

  -- Preserve an existing role; otherwise assign randomly among the least-used roles.
  if v_role_id is null then
    select r.id into v_role_id
    from public.roles r
    left join public.participant_roles pr
      on pr.event_id = r.event_id and pr.role_id = r.id
    left join public.event_participants ep
      on ep.event_id = pr.event_id
      and ep.profile_id = pr.participant_id
      and ep.status = 'registered'
    where r.event_id = v_code.event_id
    group by r.id
    order by count(ep.profile_id) asc, random()
    limit 1;

    if v_role_id is null then raise exception 'Aucun personnage disponible.'; end if;

    insert into public.participant_roles(event_id, participant_id, role_id)
    values (v_code.event_id, p_user_id, v_role_id)
    on conflict (event_id, participant_id) do nothing;

    select pr.role_id into v_role_id
    from public.participant_roles pr
    where pr.event_id = v_code.event_id and pr.participant_id = p_user_id;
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

  insert into public.notifications(event_id, recipient_id, title, body)
  values (
    v_code.event_id,
    p_user_id,
    'Identité secrète attribuée',
    'Inscription confirmée. Découvre ton personnage et tes missions dans ton espace personnel.'
  );

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = v_code.event_id and ep.status = 'registered';

  return query select v_code.event_id, v_role_name, v_already, v_count, v_code.max_participants;
end;
$$;

revoke all on function public.redeem_shared_event_access_atomic(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_shared_event_access_atomic(text, uuid) to service_role;
