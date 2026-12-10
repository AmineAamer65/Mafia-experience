-- Mafia Experience: full event automation + French/Arabic content support.
-- Apply AFTER 202612060001_initial_schema.sql and 202612070001_qr_invitation_auto_roles.sql.
-- The scheduled engine runs inside Postgres through Supabase Cron; it does not depend on a browser staying open.

-- -----------------------------------------------------------------------------
-- 1) Optional Arabic content fields. French remains the fallback language.
-- -----------------------------------------------------------------------------
alter table public.events add column if not exists title_ar text;
alter table public.events add column if not exists description_ar text;
alter table public.roles add column if not exists name_ar text;
alter table public.roles add column if not exists description_ar text;
alter table public.missions add column if not exists title_ar text;
alter table public.missions add column if not exists description_ar text;
alter table public.clues add column if not exists title_ar text;
alter table public.clues add column if not exists content_ar text;
alter table public.notifications add column if not exists title_ar text;
alter table public.notifications add column if not exists body_ar text;


-- Add Arabic labels for the five role names already used by the live application.
update public.events
set title_ar = coalesce(title_ar, 'مافيا إكسبيرينس — إصدار 2030')
where title ilike 'Mafia Experience%';
update public.roles set name_ar = coalesce(name_ar, case name
  when 'Enquêteur' then 'المحقق'
  when 'Mafia' then 'المافيا'
  when 'Journaliste' then 'الصحفي'
  when 'Témoin' then 'الشاهد'
  when 'Informateur' then 'المخبر'
  else null end)
where name in ('Enquêteur', 'Mafia', 'Journaliste', 'Témoin', 'Informateur');
update public.roles set description_ar = coalesce(description_ar, case name
  when 'Enquêteur' then 'يحلل الأدلة ويبحث عن الحقيقة.'
  when 'Mafia' then 'يحافظ على هويته السرية ويحاول تجنب الشبهات.'
  when 'Journaliste' then 'يجمع المعلومات ويتحقق من الأخبار.'
  when 'Témoin' then 'يحتفظ بمعلومة مهمة تساعد في التحقيق.'
  when 'Informateur' then 'ينقل معلومات سرية وفق قواعد اللعبة.'
  else null end)
where name in ('Enquêteur', 'Mafia', 'Journaliste', 'Témoin', 'Informateur');

create or replace function public.fill_notification_arabic()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.title_ar is null then
    new.title_ar := case new.title
      when 'Identité secrète attribuée' then 'تم تعيين الهوية السرية'
      when 'Nouvelle mission secrète' then 'مهمة سرية جديدة'
      when 'Nouvel indice disponible' then 'دليل جديد متاح'
      when 'Le jeu a commencé' then 'بدأت اللعبة'
      when 'L’événement est clôturé' then 'تم إنهاء الحدث'
      when 'Résultats publiés' then 'تم نشر النتائج'
      else new.title end;
  end if;
  if new.body_ar is null then
    new.body_ar := case new.body
      when 'Ton invitation est validée. Découvre ton personnage dans ton espace personnel.' then 'تم التحقق من دعوتك. اكتشف شخصيتك في مساحتك الشخصية.'
      when 'Les résultats finaux de l’enquête sont disponibles.' then 'أصبحت النتائج النهائية للتحقيق متاحة.'
      when 'L’enquête est maintenant ouverte.' then 'بدأ التحقيق الآن.'
      when 'Merci d’avoir participé à Mafia Experience.' then 'شكراً لمشاركتك في مافيا إكسبيرينس.'
      else new.body end;
  end if;
  return new;
end;
$$;
drop trigger if exists fill_notification_arabic_before_write on public.notifications;
create trigger fill_notification_arabic_before_write
before insert or update on public.notifications
for each row execute procedure public.fill_notification_arabic();

-- -----------------------------------------------------------------------------
-- 2) One-time automation plan and its scheduled steps.
-- -----------------------------------------------------------------------------
create table if not exists public.event_automation_settings (
  event_id uuid primary key references public.events(id) on delete cascade,
  automation_enabled boolean not null default false,
  automation_paused boolean not null default false,
  paused_at timestamptz,
  timezone text not null default 'Africa/Casablanca',
  last_tick_at timestamptz,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.event_automation_steps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  action_type text not null check (action_type in (
    'start_event', 'publish_clue', 'open_voting', 'close_voting', 'publish_results', 'close_event'
  )),
  execute_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed', 'cancelled')),
  attempts integer not null default 0,
  last_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_automation_steps_due
  on public.event_automation_steps(status, execute_at)
  where status = 'pending';
create index if not exists idx_event_automation_steps_event
  on public.event_automation_steps(event_id, execute_at);

alter table public.event_automation_settings enable row level security;
alter table public.event_automation_steps enable row level security;
drop policy if exists "automation_settings_admin_select" on public.event_automation_settings;
create policy "automation_settings_admin_select" on public.event_automation_settings
  for select to authenticated using (public.is_admin());
drop policy if exists "automation_steps_admin_select" on public.event_automation_steps;
create policy "automation_steps_admin_select" on public.event_automation_steps
  for select to authenticated using (public.is_admin());

-- Enforce the configuration lock at the database layer as well as in the UI.
-- Cron runs under the database owner with no end-user JWT, so it may publish a
-- scheduled clue; authenticated dashboard users cannot change the scenario.
create or replace function public.reject_scheduled_content_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
begin
  if tg_op = 'DELETE' then
    v_event_id := old.event_id;
  else
    v_event_id := new.event_id;
  end if;

  if auth.uid() is not null and exists (
    select 1 from public.event_automation_settings a where a.event_id = v_event_id
  ) then
    raise exception 'The event configuration is locked after scheduling';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists lock_scheduled_roles on public.roles;
create trigger lock_scheduled_roles before insert or update or delete on public.roles
for each row execute procedure public.reject_scheduled_content_changes();
drop trigger if exists lock_scheduled_missions on public.missions;
create trigger lock_scheduled_missions before insert or update or delete on public.missions
for each row execute procedure public.reject_scheduled_content_changes();
drop trigger if exists lock_scheduled_clues on public.clues;
create trigger lock_scheduled_clues before insert or update or delete on public.clues
for each row execute procedure public.reject_scheduled_content_changes();

-- -----------------------------------------------------------------------------
-- 3) System role assignment: fills only missing roles and preserves existing ones.
-- This is used by the scheduled engine, not by a browser user.
-- -----------------------------------------------------------------------------
create or replace function public.assign_missing_event_roles(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_participant record;
  v_role_id uuid;
  v_role_name text;
  v_assigned integer := 0;
begin
  if not exists (select 1 from public.events e where e.id = p_event_id) then
    raise exception 'Event not found';
  end if;
  if not exists (select 1 from public.roles r where r.event_id = p_event_id) then
    raise exception 'No roles are configured for this event';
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

    if v_role_id is not null then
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

      select r.name into v_role_name from public.roles r where r.id = v_role_id and r.event_id = p_event_id;
      insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
      values (p_event_id, v_participant.profile_id,
        'Identité secrète attribuée', coalesce(v_role_name, 'Ton rôle est prêt. Découvre-le dans ton espace personnel.'),
        'تم تعيين الهوية السرية', 'تم تعيين دورك السري. اكتشفه في مساحتك الشخصية.');

      v_assigned := v_assigned + 1;
    end if;
  end loop;

  return v_assigned;
end;
$$;
revoke all on function public.assign_missing_event_roles(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4) Admin RPC: create/replace a one-time automation plan.
-- p_steps example: [{"action":"start_event","execute_at":"...","payload":{}}, ...]
-- -----------------------------------------------------------------------------
create or replace function public.schedule_event_automation(
  p_event_id uuid,
  p_timezone text,
  p_steps jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_step jsonb;
  v_action text;
  v_execute_at timestamptz;
  v_start_at timestamptz;
  v_open_at timestamptz;
  v_close_vote_at timestamptz;
  v_results_at timestamptz;
  v_event_close_at timestamptz;
  v_count integer := 0;
  v_status text;
  v_start_count integer;
  v_open_count integer;
  v_close_vote_count integer;
  v_results_count integer;
  v_event_close_count integer;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if coalesce(jsonb_typeof(p_steps), '') <> 'array' then
    raise exception 'The automation plan must be a JSON array';
  end if;
  if jsonb_array_length(p_steps) < 5 then
    raise exception 'The automation plan is incomplete';
  end if;
  if coalesce(trim(p_timezone), '') = '' or not exists (select 1 from pg_timezone_names z where z.name = p_timezone) then
    raise exception 'Timezone is required and must be a valid IANA timezone';
  end if;

  -- Every player-facing item must have French and Arabic content before the
  -- automatic scenario is locked and scheduled.
  if exists (
    select 1 from public.roles r
    where r.event_id = p_event_id
      and (coalesce(trim(r.name_ar), '') = '' or coalesce(trim(r.description_ar), '') = '')
  ) then
    raise exception 'Every role must have an Arabic name and description before scheduling';
  end if;
  if exists (
    select 1 from public.missions m
    where m.event_id = p_event_id and m.is_active = true
      and (coalesce(trim(m.title_ar), '') = '' or coalesce(trim(m.description_ar), '') = '')
  ) then
    raise exception 'Every active mission must have an Arabic title and description before scheduling';
  end if;
  if exists (
    select 1 from public.clues c
    where c.event_id = p_event_id
      and (coalesce(trim(c.title_ar), '') = '' or coalesce(trim(c.content_ar), '') = '')
  ) then
    raise exception 'Every clue must have an Arabic title and content before scheduling';
  end if;

  select e.status into v_status from public.events e where e.id = p_event_id for update;
  if not found then raise exception 'Event not found'; end if;
  if v_status <> 'draft' then raise exception 'Automation can only be scheduled before the event starts'; end if;

  for v_step in select value from jsonb_array_elements(p_steps)
  loop
    v_action := v_step->>'action';
    if v_action is null or v_action not in ('start_event', 'publish_clue', 'open_voting', 'close_voting', 'publish_results', 'close_event') then
      raise exception 'Unsupported automation action: %', coalesce(v_action, 'null');
    end if;
    begin
      v_execute_at := (v_step->>'execute_at')::timestamptz;
    exception when others then
      raise exception 'Every automation step needs a valid execute_at timestamp';
    end;
    if v_execute_at <= now() + interval '20 seconds' then
      raise exception 'All scheduled steps must be at least 20 seconds in the future';
    end if;
    if v_action = 'publish_clue' then
      if not exists (
        select 1 from public.clues c
        where c.id = (v_step->'payload'->>'clue_id')::uuid
          and c.event_id = p_event_id
      ) then raise exception 'A scheduled clue does not belong to this event'; end if;
    end if;
  end loop;

  select count(*) into v_start_count from jsonb_array_elements(p_steps) x where x->>'action' = 'start_event';
  select count(*) into v_open_count from jsonb_array_elements(p_steps) x where x->>'action' = 'open_voting';
  select count(*) into v_close_vote_count from jsonb_array_elements(p_steps) x where x->>'action' = 'close_voting';
  select count(*) into v_results_count from jsonb_array_elements(p_steps) x where x->>'action' = 'publish_results';
  select count(*) into v_event_close_count from jsonb_array_elements(p_steps) x where x->>'action' = 'close_event';
  if v_start_count <> 1 or v_open_count <> 1 or v_close_vote_count <> 1 or v_results_count <> 1 or v_event_close_count <> 1 then
    raise exception 'The plan must contain exactly one start, open vote, close vote, publish results and close event step';
  end if;

  select min((x->>'execute_at')::timestamptz) into v_start_at
  from jsonb_array_elements(p_steps) x where x->>'action' = 'start_event';
  select min((x->>'execute_at')::timestamptz) into v_open_at
  from jsonb_array_elements(p_steps) x where x->>'action' = 'open_voting';
  select min((x->>'execute_at')::timestamptz) into v_close_vote_at
  from jsonb_array_elements(p_steps) x where x->>'action' = 'close_voting';
  select min((x->>'execute_at')::timestamptz) into v_results_at
  from jsonb_array_elements(p_steps) x where x->>'action' = 'publish_results';
  select min((x->>'execute_at')::timestamptz) into v_event_close_at
  from jsonb_array_elements(p_steps) x where x->>'action' = 'close_event';

  if v_start_at is null or v_open_at is null or v_close_vote_at is null or v_results_at is null or v_event_close_at is null then
    raise exception 'The plan must include start, open vote, close vote, publish results and close event steps';
  end if;
  if not (v_start_at < v_open_at and v_open_at < v_close_vote_at and v_close_vote_at <= v_results_at and v_results_at < v_event_close_at) then
    raise exception 'The scheduled order must be: start, open vote, close vote, publish results, close event';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_steps) x
    where x->>'action' = 'publish_clue'
      and ((x->>'execute_at')::timestamptz <= v_start_at or (x->>'execute_at')::timestamptz >= v_open_at)
  ) then
    raise exception 'Every clue must be scheduled after the event starts and before voting opens';
  end if;

  update public.event_automation_steps
  set status = 'cancelled', last_error = 'Replaced by a new automation plan'
  where event_id = p_event_id and status in ('pending', 'failed');

  insert into public.event_automation_settings(event_id, automation_enabled, automation_paused, timezone, updated_by, updated_at)
  values (p_event_id, true, false, p_timezone, auth.uid(), now())
  on conflict (event_id) do update
    set automation_enabled = true,
        automation_paused = false,
        paused_at = null,
        timezone = excluded.timezone,
        updated_by = excluded.updated_by,
        updated_at = now();

  for v_step in select value from jsonb_array_elements(p_steps)
  loop
    insert into public.event_automation_steps(event_id, action_type, execute_at, payload)
    values (
      p_event_id,
      v_step->>'action',
      (v_step->>'execute_at')::timestamptz,
      coalesce(v_step->'payload', '{}'::jsonb)
    );
    v_count := v_count + 1;
  end loop;

  update public.events set starts_at = v_start_at where id = p_event_id;
  return v_count;
end;
$$;
grant execute on function public.schedule_event_automation(uuid, text, jsonb) to authenticated;

create or replace function public.set_event_automation_paused(p_event_id uuid, p_paused boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_paused_at timestamptz;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  select a.paused_at into v_paused_at
  from public.event_automation_settings a
  where a.event_id = p_event_id and a.automation_enabled = true
  for update;
  if not found then raise exception 'No active automation plan exists for this event'; end if;

  if p_paused = true then
    update public.event_automation_settings
    set automation_paused = true, paused_at = coalesce(paused_at, now()), updated_by = auth.uid(), updated_at = now()
    where event_id = p_event_id;
  else
    if v_paused_at is not null then
      update public.event_automation_steps
      set execute_at = execute_at + (now() - v_paused_at)
      where event_id = p_event_id and status = 'pending';
    end if;
    update public.event_automation_settings
    set automation_paused = false, paused_at = null, updated_by = auth.uid(), updated_at = now()
    where event_id = p_event_id;
  end if;
end;
$$;
grant execute on function public.set_event_automation_paused(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 5) Scheduler worker. Supabase Cron calls this once per minute, independently
-- of the frontend. Each step is idempotent and is retried up to 3 times.
-- -----------------------------------------------------------------------------
create or replace function public.process_event_automation()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_step public.event_automation_steps%rowtype;
  v_done integer := 0;
  v_clue_id uuid;
begin
  update public.event_automation_settings
  set last_tick_at = now()
  where automation_enabled = true;

  for v_step in
    select s.*
    from public.event_automation_steps s
    join public.event_automation_settings a on a.event_id = s.event_id
    where s.status = 'pending'
      and s.execute_at <= now()
      and s.attempts < 3
      and a.automation_enabled = true
      and a.automation_paused = false
      and not exists (
        select 1 from public.event_automation_steps earlier
        where earlier.event_id = s.event_id
          and earlier.status not in ('completed', 'cancelled')
          and (earlier.execute_at < s.execute_at or (earlier.execute_at = s.execute_at and earlier.created_at < s.created_at))
      )
    order by s.execute_at, s.created_at
    limit 30
    for update of s skip locked
  loop
    begin
      case v_step.action_type
        when 'start_event' then
          perform public.assign_missing_event_roles(v_step.event_id);
          update public.events set status = 'live' where id = v_step.event_id and status = 'draft';
          if not found and not exists (select 1 from public.events e where e.id = v_step.event_id and e.status = 'live') then
            raise exception 'Event cannot be started from its current status';
          end if;
        when 'publish_clue' then
          v_clue_id := (v_step.payload->>'clue_id')::uuid;
          update public.clues
          set is_published = true, published_at = coalesce(published_at, now())
          where id = v_clue_id and event_id = v_step.event_id;
          if not found and not exists (select 1 from public.clues c where c.id = v_clue_id and c.event_id = v_step.event_id and c.is_published = true) then
            raise exception 'Scheduled clue not found';
          end if;
        when 'open_voting' then
          if not exists (select 1 from public.events e where e.id = v_step.event_id and e.status = 'live') then
            raise exception 'Event must be live before opening voting';
          end if;
          update public.event_settings set voting_open = true, results_published = false, updated_at = now()
          where event_id = v_step.event_id;
          insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
          select v_step.event_id, ep.profile_id, 'Le vote est ouvert', 'Vous pouvez maintenant voter pour le participant que vous soupçonnez.',
            'تم فتح التصويت', 'يمكنك الآن التصويت للمشارك الذي تشتبه به.'
          from public.event_participants ep where ep.event_id = v_step.event_id and ep.status = 'registered';
        when 'close_voting' then
          update public.event_settings set voting_open = false, updated_at = now()
          where event_id = v_step.event_id;
          insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
          select v_step.event_id, ep.profile_id, 'Le vote est fermé', 'La période de vote est terminée. La révélation arrive bientôt.',
            'تم إغلاق التصويت', 'انتهت فترة التصويت. سيتم الكشف عن النتائج قريباً.'
          from public.event_participants ep where ep.event_id = v_step.event_id and ep.status = 'registered';
        when 'publish_results' then
          update public.event_settings set results_published = true, voting_open = false, updated_at = now()
          where event_id = v_step.event_id;
          insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
          select v_step.event_id, ep.profile_id,
            'Résultats publiés', 'Les résultats finaux de l’enquête sont disponibles.',
            'تم نشر النتائج', 'أصبحت النتائج النهائية للتحقيق متاحة.'
          from public.event_participants ep
          where ep.event_id = v_step.event_id and ep.status = 'registered';
        when 'close_event' then
          update public.event_settings set voting_open = false, updated_at = now()
          where event_id = v_step.event_id;
          update public.events set status = 'closed' where id = v_step.event_id and status <> 'closed';
          update public.event_automation_settings set automation_enabled = false, automation_paused = false, paused_at = null, updated_at = now() where event_id = v_step.event_id;
      end case;

      update public.event_automation_steps
      set status = 'completed', processed_at = now(), attempts = attempts + 1, last_error = null
      where id = v_step.id;
      update public.event_automation_settings set last_tick_at = now() where event_id = v_step.event_id;
      v_done := v_done + 1;
    exception when others then
      update public.event_automation_steps
      set attempts = attempts + 1,
          last_error = left(sqlerrm, 1000),
          status = case when attempts + 1 >= 3 then 'failed' else 'pending' end,
          execute_at = case when attempts + 1 >= 3 then execute_at else now() + interval '1 minute' end
      where id = v_step.id;
    end;
  end loop;

  return v_done;
end;
$$;
revoke all on function public.process_event_automation() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6) Final reveal. Role identities are visible to event members only after the
-- automated result-publication step has marked the event as revealed.
-- -----------------------------------------------------------------------------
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
begin
  if not public.is_admin() and not public.is_event_member(p_event_id) then
    raise exception 'You are not registered for this event';
  end if;
  if not exists (
    select 1 from public.event_settings es
    where es.event_id = p_event_id and es.results_published = true
  ) then
    raise exception 'The final reveal has not been published';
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
  where ep.event_id = p_event_id and ep.status = 'registered'
  group by ep.profile_id, p.full_name, r.name, r.name_ar
  order by count(v.id) desc, p.full_name;
end;
$$;
revoke all on function public.get_event_reveal(uuid) from public, anon;
grant execute on function public.get_event_reveal(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 7) Bilingual notification triggers for scheduled events and content.
-- -----------------------------------------------------------------------------
create or replace function public.notify_event_participants_on_clue_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_published = true and (tg_op = 'INSERT' or old.is_published is distinct from true) then
    insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
    select new.event_id, ep.profile_id,
      'Nouvel indice disponible', new.title,
      'دليل جديد متاح', coalesce(new.content_ar, new.title_ar, new.content, new.title)
    from public.event_participants ep
    where ep.event_id = new.event_id and ep.status = 'registered';
  end if;
  return new;
end;
$$;

drop trigger if exists on_clue_published on public.clues;
create trigger on_clue_published after insert or update of is_published on public.clues
for each row execute procedure public.notify_event_participants_on_clue_publish();

create or replace function public.notify_participant_on_mission_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_title_ar text;
begin
  select m.title, m.title_ar into v_title, v_title_ar
  from public.missions m where m.id = new.mission_id;
  insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
  values (
    new.event_id, new.participant_id,
    'Nouvelle mission secrète', coalesce(v_title, 'Une mission vous a été attribuée'),
    'مهمة سرية جديدة', coalesce(v_title_ar, v_title, 'تم تعيين مهمة جديدة لك')
  );
  return new;
end;
$$;
drop trigger if exists on_mission_assigned on public.participant_missions;
create trigger on_mission_assigned after insert on public.participant_missions
for each row execute procedure public.notify_participant_on_mission_assignment();

create or replace function public.notify_event_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_body text;
  v_title_ar text;
  v_body_ar text;
begin
  if new.status is distinct from old.status then
    v_title := case new.status when 'live' then 'Le jeu a commencé' when 'closed' then 'L’événement est clôturé' else 'Mise à jour de l’événement' end;
    v_body := case new.status when 'live' then 'L’enquête est maintenant ouverte.' when 'closed' then 'Merci d’avoir participé à Mafia Experience.' else 'Le statut de l’événement a changé.' end;
    v_title_ar := case new.status when 'live' then 'بدأت اللعبة' when 'closed' then 'تم إنهاء الحدث' else 'تم تحديث الحدث' end;
    v_body_ar := case new.status when 'live' then 'بدأ التحقيق الآن.' when 'closed' then 'شكراً لمشاركتك في مافيا إكسبيرينس.' else 'تم تغيير حالة الحدث.' end;
    insert into public.notifications(event_id, recipient_id, title, body, title_ar, body_ar)
    select new.id, ep.profile_id, v_title, v_body, v_title_ar, v_body_ar
    from public.event_participants ep where ep.event_id = new.id and ep.status = 'registered';
  end if;
  return new;
end;
$$;
drop trigger if exists on_event_status_changed on public.events;
create trigger on_event_status_changed after update of status on public.events
for each row execute procedure public.notify_event_status_change();

-- -----------------------------------------------------------------------------
-- 8) Enable Supabase Cron worker every minute.
-- Supabase documents pg_cron as the Postgres scheduler; SQL jobs continue while
-- the browser is closed. The job is replaced idempotently by name.
-- -----------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

grant select on public.event_automation_settings, public.event_automation_steps to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.event_automation_settings; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.event_automation_steps; exception when duplicate_object then null; end;
  end if;
end;
$$;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'mafia-event-automation-every-minute' limit 1;
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'mafia-event-automation-every-minute',
    '* * * * *',
    'select public.process_event_automation();'
  );
end;
$$;
