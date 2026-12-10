-- Fix participant role visibility in the Participant Dashboard and Photobooth.
-- The old policy used an unqualified `id` inside EXISTS. Because both `roles` and
-- `participant_roles` have an `id` column, PostgreSQL could resolve it to the
-- inner participant_roles.id, hiding a role even when it was assigned correctly.

drop policy if exists "roles_select_admin_or_assigned" on public.roles;

create policy "roles_select_admin_or_assigned" on public.roles
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1
    from public.participant_roles pr
    where pr.role_id = public.roles.id
      and pr.event_id = public.roles.event_id
      and pr.participant_id = auth.uid()
  )
);
