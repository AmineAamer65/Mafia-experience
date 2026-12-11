-- Mafia Experience: allow admins to edit clues and missions ONLY while the
-- event is in draft or the active automation has been explicitly emergency-paused.
-- The event is always locked after closure. Cron/service-role changes remain allowed.
-- Apply after 202612110001_game_recovery_controls.sql.

create or replace function public.reject_scheduled_content_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_recovery_scope text;
  v_event_status text;
  v_paused_for_recovery boolean := false;
  v_has_automation boolean := false;
begin
  if tg_op = 'DELETE' then
    v_event_id := old.event_id;
  else
    v_event_id := new.event_id;
  end if;

  -- Internal SECURITY DEFINER recovery operations may reset scheduled clue flags.
  v_recovery_scope := current_setting('mafia.recovery_operation', true);
  if auth.uid() is not null and coalesce(v_recovery_scope, 'off') <> 'on' then
    select e.status into v_event_status
    from public.events e
    where e.id = v_event_id;

    if not found then
      raise exception 'Event not found';
    end if;

    if v_event_status = 'closed' then
      raise exception 'The event is closed; its scenario content cannot be changed';
    end if;

    select exists (
      select 1
      from public.event_automation_settings a
      where a.event_id = v_event_id
    ) into v_has_automation;

    select exists (
      select 1
      from public.event_automation_settings a
      where a.event_id = v_event_id
        and a.automation_enabled = true
        and a.automation_paused = true
    ) into v_paused_for_recovery;

    -- Draft events without a schedule remain editable. Once scheduled, edits are
    -- allowed only while the active automation is explicitly paused by the admin.
    if v_has_automation and not v_paused_for_recovery then
      raise exception 'Pause the event automation before editing clues or missions';
    end if;

    if v_event_status <> 'draft' and not v_paused_for_recovery then
      raise exception 'Pause the event automation before editing clues or missions';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
