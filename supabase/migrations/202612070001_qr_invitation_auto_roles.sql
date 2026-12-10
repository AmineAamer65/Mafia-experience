-- Mafia Experience: one-time QR invitations with automatic, balanced role assignment.
-- Apply this migration AFTER 202612060001_initial_schema.sql.

-- Redeem an invitation after the Edge Function has authenticated the user.
-- Only the service_role may execute this function. The raw QR token is never stored.
create or replace function public.redeem_invitation_atomic(
  p_token_hash text,
  p_user_id uuid,
  p_user_email text
)
returns table (
  event_id uuid,
  role_name text,
  already_redeemed boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invitations%rowtype;
  v_event_status text;
  v_role_id uuid;
  v_role_name text;
begin
  if p_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invitation invalide';
  end if;

  select i.* into v_inv
  from public.invitations i
  where i.token_hash = lower(p_token_hash)
  for update;

  if not found then
    raise exception 'Invitation introuvable ou invalide';
  end if;

  -- A browser refresh or repeated redirect by the same user is safe and idempotent.
  if v_inv.redeemed_by is not null then
    if v_inv.redeemed_by <> p_user_id then
      raise exception 'Cette invitation a déjà été utilisée';
    end if;

    select r.name into v_role_name
    from public.participant_roles pr
    join public.roles r on r.id = pr.role_id and r.event_id = pr.event_id
    where pr.event_id = v_inv.event_id
      and pr.participant_id = p_user_id;

    if v_role_name is null then
      raise exception 'Le rôle de cette invitation est indisponible. Contactez l’organisateur.';
    end if;

    return query select v_inv.event_id, v_role_name, true;
    return;
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'Cette invitation a expiré. Contactez l’organisateur.';
  end if;

  if v_inv.email is not null
     and lower(trim(v_inv.email)) <> lower(trim(coalesce(p_user_email, ''))) then
    raise exception 'Cette invitation est réservée à une autre adresse e-mail';
  end if;

  -- Serialize role balancing per event so simultaneous scans do not all get the same least-used role.
  select e.status into v_event_status
  from public.events e
  where e.id = v_inv.event_id
  for update;

  if not found then
    raise exception 'Événement introuvable';
  end if;
  if v_event_status = 'closed' then
    raise exception 'Cet événement est clôturé';
  end if;

  if not exists (select 1 from public.roles r where r.event_id = v_inv.event_id) then
    raise exception 'Les personnages ne sont pas encore configurés. Contactez l’organisateur.';
  end if;

  insert into public.event_participants(event_id, profile_id, status)
  values (v_inv.event_id, p_user_id, 'registered')
  on conflict (event_id, profile_id)
  do update set status = 'registered';

  -- Preserve an existing assignment, otherwise choose randomly among the least-used roles.
  select pr.role_id into v_role_id
  from public.participant_roles pr
  where pr.event_id = v_inv.event_id
    and pr.participant_id = p_user_id;

  if v_role_id is null then
    select r.id into v_role_id
    from public.roles r
    left join public.participant_roles pr
      on pr.event_id = r.event_id and pr.role_id = r.id
    left join public.event_participants active_ep
      on active_ep.event_id = pr.event_id
      and active_ep.profile_id = pr.participant_id
      and active_ep.status = 'registered'
    where r.event_id = v_inv.event_id
    group by r.id
    order by count(active_ep.profile_id) asc, random()
    limit 1;

    if v_role_id is null then
      raise exception 'Aucun personnage disponible';
    end if;

    insert into public.participant_roles(event_id, participant_id, role_id)
    values (v_inv.event_id, p_user_id, v_role_id)
    on conflict (event_id, participant_id) do nothing;
  end if;

  select r.name into v_role_name
  from public.roles r
  where r.id = v_role_id and r.event_id = v_inv.event_id;

  -- Assign all active missions matching this participant's role, plus missions open to everyone.
  insert into public.participant_missions(event_id, participant_id, mission_id)
  select v_inv.event_id, p_user_id, m.id
  from public.missions m
  where m.event_id = v_inv.event_id
    and m.is_active = true
    and (m.secret_for_role_id is null or m.secret_for_role_id = v_role_id)
  on conflict (mission_id, participant_id) do nothing;

  update public.invitations
  set redeemed_by = p_user_id,
      redeemed_at = now()
  where id = v_inv.id and redeemed_by is null;

  insert into public.notifications(event_id, recipient_id, title, body)
  values (v_inv.event_id, p_user_id, 'Identité secrète attribuée', 'Ton invitation est validée. Découvre ton personnage dans ton espace personnel.');

  return query select v_inv.event_id, v_role_name, false;
end;
$$;

revoke all on function public.redeem_invitation_atomic(text, uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_invitation_atomic(text, uuid, text) to service_role;

-- Auto-assign missions created after participants have already redeemed their QR invitations.
create or replace function public.assign_new_mission_to_role_holders()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.participant_missions(event_id, participant_id, mission_id)
  select pr.event_id, pr.participant_id, new.id
  from public.participant_roles pr
  join public.event_participants ep
    on ep.event_id = pr.event_id
    and ep.profile_id = pr.participant_id
    and ep.status = 'registered'
  where pr.event_id = new.event_id
    and (new.secret_for_role_id is null or pr.role_id = new.secret_for_role_id)
  on conflict (mission_id, participant_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_mission_created_assign_to_existing_players on public.missions;
create trigger on_mission_created_assign_to_existing_players
after insert on public.missions
for each row execute procedure public.assign_new_mission_to_role_holders();

-- Keep the admin fallback action safe: fill only participants who do not yet have a role.
-- Existing role assignments are never deleted or changed by this function.
create or replace function public.assign_roles_randomly(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_participant record;
  v_role_id uuid;
  v_assigned_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  perform 1
  from public.events e
  where e.id = p_event_id and e.status = 'draft'
  for update;

  if not found then
    raise exception 'Les rôles manquants peuvent être attribués uniquement avant le début de l’événement';
  end if;

  if not exists (select 1 from public.roles r where r.event_id = p_event_id) then
    raise exception 'Ajoutez au moins un personnage avant l’attribution';
  end if;

  for v_participant in
    select ep.profile_id
    from public.event_participants ep
    where ep.event_id = p_event_id
      and ep.status = 'registered'
      and not exists (
        select 1 from public.participant_roles pr
        where pr.event_id = ep.event_id and pr.participant_id = ep.profile_id
      )
    order by random()
  loop
    select r.id into v_role_id
    from public.roles r
    left join public.participant_roles pr
      on pr.event_id = r.event_id and pr.role_id = r.id
    left join public.event_participants active_ep
      on active_ep.event_id = pr.event_id
      and active_ep.profile_id = pr.participant_id
      and active_ep.status = 'registered'
    where r.event_id = p_event_id
    group by r.id
    order by count(active_ep.profile_id) asc, random()
    limit 1;

    insert into public.participant_roles(event_id, participant_id, role_id)
    values (p_event_id, v_participant.profile_id, v_role_id)
    on conflict (event_id, participant_id) do nothing;

    insert into public.participant_missions(event_id, participant_id, mission_id)
    select p_event_id, v_participant.profile_id, m.id
    from public.missions m
    where m.event_id = p_event_id
      and m.is_active = true
      and (m.secret_for_role_id is null or m.secret_for_role_id = v_role_id)
    on conflict (mission_id, participant_id) do nothing;

    v_assigned_count := v_assigned_count + 1;
  end loop;

  return v_assigned_count;
end;
$$;

grant execute on function public.assign_roles_randomly(uuid) to authenticated;
