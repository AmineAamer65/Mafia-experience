-- Mafia Experience / Supabase PostgreSQL initial schema
-- Apply with: supabase db push OR SQL Editor in Supabase.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Participant',
  app_role text not null default 'participant' check (app_role in ('admin', 'participant')),
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  status text not null default 'draft' check (status in ('draft', 'live', 'closed')),
  starts_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.event_participants (
  event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'registered' check (status in ('invited', 'registered', 'withdrawn')),
  joined_at timestamptz not null default now(),
  primary key (event_id, profile_id)
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  unique (event_id, name),
  unique (id, event_id)
);

create table if not exists public.participant_roles (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null,
  assigned_at timestamptz not null default now(),
  unique (event_id, participant_id),
  foreign key (role_id, event_id) references public.roles(id, event_id) on delete cascade
);

create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  secret_for_role_id uuid,
  title text not null,
  description text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, event_id),
  foreign key (secret_for_role_id, event_id) references public.roles(id, event_id) on delete cascade
);

create table if not exists public.participant_missions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  mission_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  assigned_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (mission_id, participant_id),
  foreign key (mission_id, event_id) references public.missions(id, event_id) on delete cascade deferrable initially immediate
);

create table if not exists public.clues (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null,
  content text not null,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  published_at timestamptz
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, voter_id),
  check (voter_id <> target_id),
  foreign key (event_id, voter_id) references public.event_participants(event_id, profile_id) on delete cascade,
  foreign key (event_id, target_id) references public.event_participants(event_id, profile_id) on delete cascade
);

create table if not exists public.event_settings (
  event_id uuid primary key references public.events(id) on delete cascade,
  voting_open boolean not null default false,
  results_published boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  email text,
  token_hash text not null unique,
  expires_at timestamptz not null,
  redeemed_by uuid references public.profiles(id),
  redeemed_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null,
  caption text,
  consent_to_store boolean not null default false,
  consent_to_share boolean not null default false,
  created_at timestamptz not null default now(),
  unique (storage_path),
  foreign key (event_id, participant_id) references public.event_participants(event_id, profile_id) on delete cascade
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  message text not null check (char_length(message) between 10 and 4000),
  status text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.event_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (event_id, participant_id),
  foreign key (event_id, participant_id) references public.event_participants(event_id, profile_id) on delete cascade
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_participants_profile on public.event_participants(profile_id);
create index if not exists idx_participant_roles_participant on public.participant_roles(participant_id, event_id);
create index if not exists idx_participant_missions_participant on public.participant_missions(participant_id, event_id);
create index if not exists idx_clues_event_published on public.clues(event_id, is_published);
create index if not exists idx_votes_event on public.votes(event_id);
create index if not exists idx_memories_participant on public.memories(participant_id, event_id);
create index if not exists idx_event_feedback_event on public.event_feedback(event_id);

-- Every new Auth user receives a participant profile. Admin status is assigned manually by an existing project owner.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, app_role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'Participant'), 'participant')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.create_event_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.event_settings(event_id) values (new.id) on conflict (event_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_event_created on public.events;
create trigger on_event_created after insert on public.events
for each row execute procedure public.create_event_settings();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and app_role = 'admin');
$$;

create or replace function public.is_event_member(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.event_participants where event_id = p_event_id and profile_id = auth.uid() and status = 'registered');
$$;

-- Admin-only event control.
create or replace function public.set_event_status(p_event_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_status not in ('draft', 'live', 'closed') then raise exception 'Invalid event status'; end if;
  update public.events set status = p_status where id = p_event_id;
  if not found then raise exception 'Event not found'; end if;
  if p_status = 'closed' then
    update public.event_settings set voting_open = false, updated_at = now() where event_id = p_event_id;
  end if;
end;
$$;

create or replace function public.set_voting_open(p_event_id uuid, p_open boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_open and not exists (select 1 from public.events where id = p_event_id and status = 'live') then
    raise exception 'Start the event before opening the vote';
  end if;
  update public.event_settings set voting_open = p_open, updated_at = now() where event_id = p_event_id;
  if not found then raise exception 'Event settings not found'; end if;
end;
$$;

create or replace function public.publish_results(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  update public.event_settings set results_published = true, voting_open = false, updated_at = now() where event_id = p_event_id;
  if not found then raise exception 'Event settings not found'; end if;
  insert into public.notifications(event_id, recipient_id, title, body)
  select p_event_id, ep.profile_id, 'Résultats publiés', 'Les résultats finaux de l’enquête sont disponibles.'
  from public.event_participants ep where ep.event_id = p_event_id and ep.status = 'registered';
end;
$$;

-- Random assignment is performed on the server; role identities are never accepted from the browser.
create or replace function public.assign_roles_randomly(p_event_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  assigned_count integer;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if not exists (select 1 from public.events where id = p_event_id and status = 'draft') then
    raise exception 'Roles can only be assigned before the event starts';
  end if;
  if not exists (select 1 from public.roles where event_id = p_event_id) then
    raise exception 'Add at least one role before assignment';
  end if;
  delete from public.participant_missions where event_id = p_event_id;
  delete from public.participant_roles where event_id = p_event_id;

  with members as (
    select profile_id, row_number() over (order by random()) as rn
    from public.event_participants
    where event_id = p_event_id and status = 'registered'
  ), role_pool as (
    select id, row_number() over (order by random()) as rn, count(*) over () as total
    from public.roles where event_id = p_event_id
  )
  insert into public.participant_roles(event_id, participant_id, role_id)
  select p_event_id, members.profile_id, role_pool.id
  from members
  join role_pool on role_pool.rn = ((members.rn - 1) % role_pool.total) + 1;

  get diagnostics assigned_count = row_count;

  insert into public.participant_missions(event_id, participant_id, mission_id)
  select p_event_id, pr.participant_id, m.id
  from public.participant_roles pr
  join public.missions m on m.event_id = pr.event_id and m.is_active = true
  where pr.event_id = p_event_id
    and (m.secret_for_role_id is null or m.secret_for_role_id = pr.role_id)
  on conflict (mission_id, participant_id) do nothing;

  return assigned_count;
end;
$$;

create or replace function public.get_vote_candidates(p_event_id uuid)
returns table(profile_id uuid, full_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() and not public.is_event_member(p_event_id) then
    raise exception 'You are not registered for this event';
  end if;
  return query
  select ep.profile_id, p.full_name
  from public.event_participants ep
  join public.profiles p on p.id = ep.profile_id
  where ep.event_id = p_event_id and ep.status = 'registered'
  order by p.full_name;
end;
$$;

create or replace function public.cast_vote(p_event_id uuid, p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_event_member(p_event_id) then raise exception 'You are not registered for this event'; end if;
  if not exists (select 1 from public.event_settings where event_id = p_event_id and voting_open = true) then
    raise exception 'Voting is currently closed';
  end if;
  if p_target_id = auth.uid() then raise exception 'You cannot vote for yourself'; end if;
  if not exists (select 1 from public.event_participants where event_id = p_event_id and profile_id = p_target_id and status = 'registered') then
    raise exception 'Invalid participant';
  end if;
  insert into public.votes(event_id, voter_id, target_id) values (p_event_id, auth.uid(), p_target_id);
exception when unique_violation then
  raise exception 'You have already voted for this event';
end;
$$;

create or replace function public.get_vote_results(p_event_id uuid)
returns table(target_id uuid, target_name text, vote_count bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() and not public.is_event_member(p_event_id) then
    raise exception 'You are not registered for this event';
  end if;
  if not public.is_admin() and not exists (
    select 1 from public.event_settings where event_id = p_event_id and results_published = true
  ) then raise exception 'Results are not published'; end if;
  return query
  select v.target_id, p.full_name, count(*)::bigint
  from public.votes v join public.profiles p on p.id = v.target_id
  where v.event_id = p_event_id
  group by v.target_id, p.full_name
  order by count(*) desc, p.full_name;
end;
$$;

-- Notifications keep the participant interface informed about meaningful game changes.
create or replace function public.notify_event_participants_on_clue_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_published = true and (tg_op = 'INSERT' or old.is_published is distinct from true) then
    insert into public.notifications(event_id, recipient_id, title, body)
    select new.event_id, ep.profile_id, 'Nouvel indice disponible', new.title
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
declare mission_title text;
begin
  select title into mission_title from public.missions where id = new.mission_id;
  insert into public.notifications(event_id, recipient_id, title, body)
  values (new.event_id, new.participant_id, 'Nouvelle mission secrète', coalesce(mission_title, 'Une mission vous a été attribuée'));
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
  notification_title text;
  notification_body text;
begin
  if new.status is distinct from old.status then
    notification_title := case new.status when 'live' then 'Le jeu a commencé' when 'closed' then 'L’événement est clôturé' else 'Mise à jour de l’événement' end;
    notification_body := case new.status when 'live' then 'L’enquête est maintenant ouverte.' when 'closed' then 'Merci d’avoir participé à Mafia Experience.' else 'Le statut de l’événement a changé.' end;
    insert into public.notifications(event_id, recipient_id, title, body)
    select new.id, ep.profile_id, notification_title, notification_body
    from public.event_participants ep where ep.event_id = new.id and ep.status = 'registered';
  end if;
  return new;
end;
$$;
drop trigger if exists on_event_status_changed on public.events;
create trigger on_event_status_changed after update of status on public.events
for each row execute procedure public.notify_event_status_change();

-- RLS
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_participants enable row level security;
alter table public.roles enable row level security;
alter table public.participant_roles enable row level security;
alter table public.missions enable row level security;
alter table public.participant_missions enable row level security;
alter table public.clues enable row level security;
alter table public.votes enable row level security;
alter table public.event_settings enable row level security;
alter table public.invitations enable row level security;
alter table public.memories enable row level security;
alter table public.notifications enable row level security;
alter table public.event_feedback enable row level security;
alter table public.contact_messages enable row level security;

create policy "profiles_select_self_or_admin" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own_name" on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "events_select_admin_or_member" on public.events for select to authenticated
using (public.is_admin() or public.is_event_member(id));
create policy "events_admin_insert" on public.events for insert to authenticated
with check (public.is_admin() and created_by = auth.uid());
create policy "events_admin_update" on public.events for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy "events_admin_delete" on public.events for delete to authenticated using (public.is_admin());

create policy "event_participants_select_self_or_admin" on public.event_participants for select to authenticated
using (profile_id = auth.uid() or public.is_admin());
create policy "event_participants_admin_manage" on public.event_participants for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "roles_select_admin_or_assigned" on public.roles for select to authenticated
using (public.is_admin() or exists (
  select 1
  from public.participant_roles pr
  where pr.role_id = public.roles.id
    and pr.event_id = public.roles.event_id
    and pr.participant_id = auth.uid()
));
create policy "roles_admin_manage" on public.roles for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "participant_roles_select_self_or_admin" on public.participant_roles for select to authenticated
using (participant_id = auth.uid() or public.is_admin());
create policy "participant_roles_admin_manage" on public.participant_roles for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "missions_select_assigned_or_admin" on public.missions for select to authenticated
using (public.is_admin() or exists (select 1 from public.participant_missions pm where pm.mission_id = id and pm.participant_id = auth.uid()));
create policy "missions_admin_manage" on public.missions for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "participant_missions_select_self_or_admin" on public.participant_missions for select to authenticated
using (participant_id = auth.uid() or public.is_admin());
create policy "participant_missions_update_self_or_admin" on public.participant_missions for update to authenticated
using (participant_id = auth.uid() or public.is_admin())
with check (participant_id = auth.uid() or public.is_admin());
revoke update on public.participant_missions from authenticated;
grant update (status, completed_at) on public.participant_missions to authenticated;
create policy "participant_missions_admin_insert_delete" on public.participant_missions for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "clues_select_published_or_admin" on public.clues for select to authenticated
using (public.is_admin() or (is_published = true and public.is_event_member(event_id)));
create policy "clues_admin_manage" on public.clues for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "votes_admin_select" on public.votes for select to authenticated using (public.is_admin());
create policy "votes_admin_delete" on public.votes for delete to authenticated using (public.is_admin());

create policy "event_settings_select_member_or_admin" on public.event_settings for select to authenticated
using (public.is_admin() or public.is_event_member(event_id));
create policy "event_settings_admin_manage" on public.event_settings for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "invitations_admin_manage" on public.invitations for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "memories_select_owner_or_admin" on public.memories for select to authenticated
using (participant_id = auth.uid() or public.is_admin());
create policy "memories_insert_owner" on public.memories for insert to authenticated
with check (participant_id = auth.uid() and public.is_event_member(event_id) and consent_to_store = true);
create policy "memories_delete_owner_or_admin" on public.memories for delete to authenticated
using (participant_id = auth.uid() or public.is_admin());

create policy "contact_messages_public_insert" on public.contact_messages for insert to anon, authenticated
with check (char_length(full_name) between 2 and 120 and char_length(email) <= 254 and char_length(message) between 10 and 4000);
create policy "contact_messages_admin_select" on public.contact_messages for select to authenticated
using (public.is_admin());
create policy "contact_messages_admin_update" on public.contact_messages for update to authenticated
using (public.is_admin()) with check (public.is_admin());
grant insert on public.contact_messages to anon, authenticated;
grant select, update on public.contact_messages to authenticated;

create policy "event_feedback_select_owner_or_admin" on public.event_feedback for select to authenticated
using (participant_id = auth.uid() or public.is_admin());
create policy "event_feedback_insert_owner" on public.event_feedback for insert to authenticated
with check (participant_id = auth.uid() and public.is_event_member(event_id));
create policy "event_feedback_update_owner" on public.event_feedback for update to authenticated
using (participant_id = auth.uid()) with check (participant_id = auth.uid());

create policy "notifications_select_recipient_or_admin" on public.notifications for select to authenticated
using (recipient_id = auth.uid() or public.is_admin());
create policy "notifications_update_recipient" on public.notifications for update to authenticated
using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "notifications_admin_insert" on public.notifications for insert to authenticated
with check (public.is_admin());

-- Storage bucket: private photo memories. Photos are never publicly readable by default.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('memories', 'memories', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "memory_files_select_owner_or_admin" on storage.objects for select to authenticated
using (bucket_id = 'memories' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "memory_files_insert_owner" on storage.objects for insert to authenticated
with check (bucket_id = 'memories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "memory_files_delete_owner_or_admin" on storage.objects for delete to authenticated
using (bucket_id = 'memories' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Realtime: add the tables needed for live event updates.
do $$ begin
  alter publication supabase_realtime add table public.clues;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.event_settings;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.participant_missions;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.event_participants;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; when undefined_object then null; end $$;

grant execute on function public.set_event_status(uuid, text) to authenticated;
grant execute on function public.set_voting_open(uuid, boolean) to authenticated;
grant execute on function public.publish_results(uuid) to authenticated;
grant execute on function public.assign_roles_randomly(uuid) to authenticated;
grant execute on function public.cast_vote(uuid, uuid) to authenticated;
grant execute on function public.get_vote_candidates(uuid) to authenticated;
grant execute on function public.get_vote_results(uuid) to authenticated;
