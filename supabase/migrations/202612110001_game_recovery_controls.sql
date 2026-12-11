-- Mafia Experience: safe recovery controls for a scheduled/live game.
-- Apply after 202612100003_official_groups_and_capacity_20.sql.
-- Recovery never deletes participant accounts, group membership, or role assignments.

-- Audit trail for administrative recovery operations.
create table if not exists public.event_recovery_log (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  group_id uuid references public.game_groups(id) on delete set null,
  action_type text not null check (action_type in (
    'retry_failed_step', 'reset_group_round', 'restart_entire_game'
  )),
  performed_by uuid references public.profiles(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.event_recovery_log enable row level security;
drop policy if exists event_recovery_log_admin_select on public.event_recovery_log;
create policy event_recovery_log_admin_select
  on public.event_recovery_log for select to authenticated
  using (public.is_admin());
grant select on public.event_recovery_log to authenticated;

-- Allow only the SECURITY DEFINER recovery RPC to reset the publication flag of
-- scheduled clues. The actual clue content remains locked after scheduling.
create or replace function public.reject_scheduled_content_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_recovery_scope text;
begin
  if tg_op = 'DELETE' then
    v_event_id := old.event_id;
  else
    v_event_id := new.event_id;
  end if;

  v_recovery_scope := current_setting('mafia.recovery_operation', true);
  if auth.uid() is not null
     and coalesce(v_recovery_scope, 'off') <> 'on'
     and exists (
       select 1 from public.event_automation_settings a
       where a.event_id = v_event_id
     ) then
    raise exception 'The event configuration is locked after scheduling';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- Retry the earliest failed automation step. The plan must be paused first.
-- Later pending steps are shifted by the same delay to preserve their order.
create or replace function public.retry_failed_event_automation_step(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_paused boolean;
  v_step public.event_automation_steps%rowtype;
  v_retry_at timestamptz;
  v_shift interval;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;

  perform 1 from public.events e where e.id = p_event_id for update;
  if not found then raise exception 'Event not found'; end if;

  select a.automation_paused
    into v_paused
  from public.event_automation_settings a
  where a.event_id = p_event_id
    and a.automation_enabled = true
  for update;
  if not found then raise exception 'No active automation plan exists for this event'; end if;
  if not v_paused then raise exception 'Pause the automation before retrying a failed step'; end if;

  select s.* into v_step
  from public.event_automation_steps s
  where s.event_id = p_event_id and s.status = 'failed'
  order by s.execute_at, s.created_at
  limit 1
  for update;
  if not found then raise exception 'No failed automation step needs to be retried'; end if;

  v_retry_at := now() + interval '15 seconds';
  v_shift := v_retry_at - v_step.execute_at;

  update public.event_automation_steps
  set execute_at = execute_at + v_shift
  where event_id = p_event_id
    and status = 'pending'
    and execute_at >= v_step.execute_at;

  update public.event_automation_steps
  set status = 'pending',
      execute_at = v_retry_at,
      attempts = 0,
      last_error = null,
      processed_at = null
  where id = v_step.id;

  -- Start a fresh pause window so resuming does not add the entire earlier
  -- pause duration a second time to the newly shifted schedule.
  update public.event_automation_settings
  set paused_at = now(), updated_at = now(), updated_by = auth.uid()
  where event_id = p_event_id;

  insert into public.event_recovery_log(event_id, action_type, performed_by, details)
  values (p_event_id, 'retry_failed_step', auth.uid(), jsonb_build_object(
    'step_id', v_step.id,
    'action_type', v_step.action_type,
    'retry_at', v_retry_at,
    'schedule_shift_seconds', extract(epoch from v_shift)
  ));

  return jsonb_build_object(
    'step_id', v_step.id,
    'action_type', v_step.action_type,
    'retry_at', v_retry_at,
    'shift_seconds', extract(epoch from v_shift)
  );
end;
$$;
revoke all on function public.retry_failed_event_automation_step(uuid) from public, anon;
grant execute on function public.retry_failed_event_automation_step(uuid) to authenticated;

-- Recover one group without changing the other four groups, player identities,
-- role assignments, clues, or the event-wide schedule. The game must be paused.
create or replace function public.reset_event_group_progress(
  p_event_id uuid,
  p_group_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_status text;
  v_paused boolean;
  v_results_published boolean;
  v_group_code text;
  v_member_count integer;
  v_votes_deleted integer := 0;
  v_missions_reset integer := 0;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;

  select e.status into v_event_status
  from public.events e
  where e.id = p_event_id
  for update;
  if not found then raise exception 'Event not found'; end if;
  if v_event_status <> 'live' then
    raise exception 'A single group can only be reset while the event is live';
  end if;

  select a.automation_paused into v_paused
  from public.event_automation_settings a
  where a.event_id = p_event_id and a.automation_enabled = true
  for update;
  if not found or not v_paused then
    raise exception 'Pause the event automation before resetting a group';
  end if;

  select es.results_published into v_results_published
  from public.event_settings es
  where es.event_id = p_event_id;
  if coalesce(v_results_published, false) then
    raise exception 'The final reveal is already published. Use the full game restart instead';
  end if;

  select g.group_code into v_group_code
  from public.game_groups g
  where g.event_id = p_event_id and g.id = p_group_id
  for update;
  if not found then raise exception 'Group not found for this event'; end if;

  select count(distinct ep.profile_id)::integer into v_member_count
  from public.event_participants ep
  where ep.event_id = p_event_id
    and ep.group_id = p_group_id
    and ep.status = 'registered';
  if v_member_count <> 4 then raise exception 'This group does not contain exactly four registered players'; end if;
  if (
    select count(distinct pr.role_id)
    from public.participant_roles pr
    join public.event_participants ep
      on ep.event_id = pr.event_id and ep.profile_id = pr.participant_id
    join public.roles r on r.id = pr.role_id and r.event_id = pr.event_id
    where pr.event_id = p_event_id
      and pr.group_id = p_group_id
      and ep.status = 'registered'
      and r.role_code in ('ROLE-MAFIA', 'ROLE-CITIZEN', 'ROLE-DOCTOR', 'ROLE-INVESTIGATOR')
  ) <> 4 then
    raise exception 'The group does not have the four official role assignments';
  end if;

  -- Clear only this group's votes, including any legacy rows whose group_id is null.
  delete from public.votes v
  where v.event_id = p_event_id
    and (
      v.group_id = p_group_id
      or exists (
        select 1 from public.event_participants ep
        where ep.event_id = p_event_id and ep.group_id = p_group_id
          and ep.profile_id = v.voter_id and ep.status = 'registered'
      )
      or exists (
        select 1 from public.event_participants ep
        where ep.event_id = p_event_id and ep.group_id = p_group_id
          and ep.profile_id = v.target_id and ep.status = 'registered'
      )
    );
  get diagnostics v_votes_deleted = row_count;

  update public.participant_missions pm
  set status = 'pending', completed_at = null
  where pm.event_id = p_event_id
    and exists (
      select 1 from public.event_participants ep
      where ep.event_id = p_event_id
        and ep.group_id = p_group_id
        and ep.profile_id = pm.participant_id
        and ep.status = 'registered'
    );
  get diagnostics v_missions_reset = row_count;

  insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
  select p_event_id, ep.profile_id,
    'Votre groupe reprend son enquête',
    'La progression des votes et des missions de votre groupe a été réinitialisée par l’organisateur. Votre rôle et votre groupe restent identiques.',
    'تستأنف مجموعتكم التحقيق',
    'أعاد المنظم ضبط تقدم التصويت والمهام في مجموعتكم. سيبقى دورك ومجموعتك كما هما.'
  from public.event_participants ep
  where ep.event_id = p_event_id and ep.group_id = p_group_id and ep.status = 'registered';

  insert into public.event_recovery_log(event_id, group_id, action_type, performed_by, details)
  values (p_event_id, p_group_id, 'reset_group_round', auth.uid(), jsonb_build_object(
    'group_code', v_group_code,
    'votes_deleted', v_votes_deleted,
    'missions_reset', v_missions_reset
  ));

  return jsonb_build_object(
    'group_code', v_group_code,
    'votes_deleted', v_votes_deleted,
    'missions_reset', v_missions_reset
  );
end;
$$;
revoke all on function public.reset_event_group_progress(uuid, uuid) from public, anon;
grant execute on function public.reset_event_group_progress(uuid, uuid) to authenticated;

-- Restart the complete game while keeping the 20 accounts, five groups,
-- participant-to-group membership, and all four role assignments unchanged.
-- The old timeline is shifted to a new future start time and every scheduled
-- step is reset to pending. Cancelled historical plans remain cancelled.
create or replace function public.restart_event_automation(
  p_event_id uuid,
  p_new_start_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_status text;
  v_automation_enabled boolean;
  v_automation_paused boolean;
  v_old_start_at timestamptz;
  v_delta interval;
  v_start_count integer;
  v_open_count integer;
  v_close_vote_count integer;
  v_results_count integer;
  v_event_close_count integer;
  v_step_count integer := 0;
  v_votes_deleted integer := 0;
  v_missions_reset integer := 0;
  v_clues_reset integer := 0;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_new_start_at is null or p_new_start_at <= now() + interval '1 minute' then
    raise exception 'Choose a new start time at least one minute in the future';
  end if;

  select e.status into v_event_status
  from public.events e where e.id = p_event_id for update;
  if not found then raise exception 'Event not found'; end if;

  select a.automation_enabled, a.automation_paused
    into v_automation_enabled, v_automation_paused
  from public.event_automation_settings a
  where a.event_id = p_event_id
  for update;
  if not found then raise exception 'No scheduled automation plan exists for this event'; end if;
  if v_automation_enabled and not v_automation_paused then
    raise exception 'Pause the event automation before restarting the game';
  end if;

  select
    count(*) filter (where s.action_type = 'start_event'),
    min(s.execute_at) filter (where s.action_type = 'start_event'),
    count(*) filter (where s.action_type = 'open_voting'),
    count(*) filter (where s.action_type = 'close_voting'),
    count(*) filter (where s.action_type = 'publish_results'),
    count(*) filter (where s.action_type = 'close_event'),
    count(*)
  into v_start_count, v_old_start_at, v_open_count, v_close_vote_count,
       v_results_count, v_event_close_count, v_step_count
  from public.event_automation_steps s
  where s.event_id = p_event_id and s.status <> 'cancelled';

  if v_start_count <> 1 or v_open_count <> 1 or v_close_vote_count <> 1
     or v_results_count <> 1 or v_event_close_count <> 1 or v_old_start_at is null then
    raise exception 'The existing timeline is incomplete or contains duplicate main steps';
  end if;

  if (select count(*) from public.event_participants ep
      where ep.event_id = p_event_id and ep.status = 'registered') <> 20 then
    raise exception 'The event must still have exactly 20 registered participants';
  end if;
  if (select count(*) from public.game_groups g where g.event_id = p_event_id) <> 5 then
    raise exception 'The five groups are missing; the complete game cannot be restarted safely';
  end if;
  if exists (
    select g.id
    from public.game_groups g
    left join public.event_participants ep
      on ep.event_id = g.event_id and ep.group_id = g.id and ep.status = 'registered'
    left join public.participant_roles pr
      on pr.event_id = g.event_id and pr.group_id = g.id
    left join public.roles r
      on r.id = pr.role_id and r.event_id = pr.event_id
     and r.role_code in ('ROLE-MAFIA', 'ROLE-CITIZEN', 'ROLE-DOCTOR', 'ROLE-INVESTIGATOR')
    where g.event_id = p_event_id
    group by g.id
    having count(distinct ep.profile_id) <> 4
       or count(distinct r.id) <> 4
  ) then
    raise exception 'At least one group does not contain four players with four distinct roles';
  end if;

  v_delta := p_new_start_at - v_old_start_at;
  if exists (
    select 1 from public.event_automation_steps s
    where s.event_id = p_event_id and s.status <> 'cancelled'
      and s.execute_at + v_delta <= now() + interval '20 seconds'
  ) then
    raise exception 'The new start time would place a scenario step too close to the present';
  end if;

  -- Mark this transaction as an internal recovery so the scheduled-content
  -- trigger permits only the publication flags to be reset below.
  perform set_config('mafia.recovery_operation', 'on', true);
  update public.clues c
  set is_published = false, published_at = null
  where c.event_id = p_event_id
    and c.id in (
      select (s.payload->>'clue_id')::uuid
      from public.event_automation_steps s
      where s.event_id = p_event_id
        and s.status <> 'cancelled'
        and s.action_type = 'publish_clue'
        and coalesce(s.payload->>'clue_id', '') <> ''
    );
  get diagnostics v_clues_reset = row_count;
  perform set_config('mafia.recovery_operation', 'off', true);

  delete from public.votes where event_id = p_event_id;
  get diagnostics v_votes_deleted = row_count;

  update public.participant_missions
  set status = 'pending', completed_at = null
  where event_id = p_event_id;
  get diagnostics v_missions_reset = row_count;

  update public.event_settings
  set voting_open = false, results_published = false, updated_at = now()
  where event_id = p_event_id;

  update public.events
  set status = 'draft', starts_at = p_new_start_at
  where id = p_event_id;

  -- Keep group membership and role assignments, but put group status back to ready.
  update public.game_groups set status = 'ready' where event_id = p_event_id;

  update public.event_automation_steps
  set execute_at = execute_at + v_delta,
      status = 'pending',
      attempts = 0,
      last_error = null,
      processed_at = null
  where event_id = p_event_id and status <> 'cancelled';

  update public.event_automation_settings
  set automation_enabled = true,
      automation_paused = false,
      paused_at = null,
      last_tick_at = null,
      updated_by = auth.uid(),
      updated_at = now()
  where event_id = p_event_id;

  insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
  select p_event_id, ep.profile_id,
    'La partie va recommencer',
    'L’organisateur a relancé Mafia Experience. Vos comptes, votre groupe et votre rôle restent identiques. La nouvelle partie commencera à l’heure annoncée.',
    'ستبدأ اللعبة من جديد',
    'أعاد المنظم تشغيل Mafia Experience. سيبقى حسابك ومجموعتك ودورك كما هي. ستبدأ الجولة الجديدة في الموعد المحدد.'
  from public.event_participants ep
  where ep.event_id = p_event_id and ep.status = 'registered';

  insert into public.event_recovery_log(event_id, action_type, performed_by, details)
  values (p_event_id, 'restart_entire_game', auth.uid(), jsonb_build_object(
    'old_start_at', v_old_start_at,
    'new_start_at', p_new_start_at,
    'steps_reset', v_step_count,
    'votes_deleted', v_votes_deleted,
    'missions_reset', v_missions_reset,
    'scheduled_clues_unpublished', v_clues_reset,
    'schedule_shift_seconds', extract(epoch from v_delta)
  ));

  return jsonb_build_object(
    'new_start_at', p_new_start_at,
    'steps_reset', v_step_count,
    'votes_deleted', v_votes_deleted,
    'missions_reset', v_missions_reset,
    'scheduled_clues_unpublished', v_clues_reset
  );
end;
$$;
revoke all on function public.restart_event_automation(uuid, timestamptz) from public, anon;
grant execute on function public.restart_event_automation(uuid, timestamptz) to authenticated;

notify pgrst, 'reload schema';
