import { supabase } from './supabase';

function ensureClient() {
  if (!supabase) throw new Error('Supabase n’est pas configuré. Copiez .env.example vers .env.local et renseignez vos clés.');
}
function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

async function invokeEdgeFunction(name, body) {
  ensureClient();
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data;
  let message = error.message || 'Une erreur est survenue.';
  const response = error.context;
  if (response && typeof response.clone === 'function') {
    try {
      const payload = await response.clone().json();
      if (typeof payload?.error === 'string' && payload.error.trim()) message = payload.error;
    } catch { /* Keep the SDK error when the response body is not JSON. */ }
  }
  throw new Error(message);
}

export async function getCurrentEvent() {
  ensureClient();
  const { data, error } = await supabase.from('events')
    .select('id, title, title_ar, description, description_ar, status, starts_at, created_at')
    .in('status', ['draft', 'live', 'closed'])
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

// The participant dashboard must load the event linked to the signed-in participant,
// not the globally newest event (which could belong to another event/session).
export async function getParticipantCurrentEvent(userId) {
  ensureClient();
  if (!userId) return null;

  const [participationResult, roleAssignmentResult] = await Promise.all([
    supabase.from('event_participants')
      .select('event_id, joined_at')
      .eq('profile_id', userId)
      .eq('status', 'registered')
      .order('joined_at', { ascending: false }),
    supabase.from('participant_roles')
      .select('event_id, assigned_at')
      .eq('participant_id', userId)
      .order('assigned_at', { ascending: false }),
  ]);
  if (participationResult.error) throw participationResult.error;
  if (roleAssignmentResult.error) throw roleAssignmentResult.error;

  const orderedEventIds = [...new Set([
    ...(roleAssignmentResult.data ?? []).map((row) => row.event_id),
    ...(participationResult.data ?? []).map((row) => row.event_id),
  ].filter(Boolean))];
  if (!orderedEventIds.length) return null;

  const { data, error } = await supabase.from('events')
    .select('id, title, title_ar, description, description_ar, status, starts_at, created_at')
    .in('id', orderedEventIds)
    .in('status', ['draft', 'live', 'closed']);
  if (error) throw error;

  const eventById = new Map((data ?? []).map((event) => [event.id, event]));
  // Prefer the event for which this participant already has a role assignment.
  for (const eventId of orderedEventIds) {
    const event = eventById.get(eventId);
    if (event) return event;
  }
  return null;
}

export async function getAdminOverview(eventId) {
  ensureClient();
  const [participants, clues, missions, votes, roles, missionDefinitions, invitations, feedback, contactMessages, automationSettings, automationSteps, eventSettings] = await Promise.all([
    supabase.from('event_participants').select('profile_id, status, profiles(id, full_name)').eq('event_id', eventId).eq('status', 'registered'),
    supabase.from('clues').select('id, title, title_ar, content, content_ar, is_published, created_at').eq('event_id', eventId).order('created_at', { ascending: false }),
    supabase.from('participant_missions').select('id, status').eq('event_id', eventId),
    supabase.from('votes').select('id', { count: 'exact', head: true }).eq('event_id', eventId),
    supabase.from('roles').select('id, name, name_ar, description, description_ar').eq('event_id', eventId).in('name', ['Mafia', 'Citoyen', 'Docteur', 'Enquêteur']).order('name'),
    supabase.from('missions').select('id, title, title_ar, description, description_ar, is_active, roles(name, name_ar)').eq('event_id', eventId).order('created_at', { ascending: false }),
    supabase.from('invitations').select('id', { count: 'exact', head: true }).eq('event_id', eventId),
    supabase.from('event_feedback').select('rating').eq('event_id', eventId),
    supabase.from('contact_messages').select('id, full_name, email, message, status, created_at').order('created_at', { ascending: false }).limit(10),
    supabase.from('event_automation_settings').select('*').eq('event_id', eventId).maybeSingle(),
    supabase.from('event_automation_steps').select('id, action_type, execute_at, payload, status, attempts, last_error, processed_at').eq('event_id', eventId).order('execute_at'),
    supabase.from('event_settings').select('voting_open, results_published').eq('event_id', eventId).maybeSingle(),
  ]);
  [participants, clues, missions, votes, roles, missionDefinitions, invitations, feedback, contactMessages, automationSettings, automationSteps, eventSettings].forEach((result) => { if (result.error) throw result.error; });
  return {
    participants: participants.data ?? [],
    clues: clues.data ?? [],
    missions: missions.data ?? [],
    voteCount: votes.count ?? 0,
    roles: roles.data ?? [],
    missionDefinitions: missionDefinitions.data ?? [],
    invitationCount: invitations.count ?? 0,
    feedbackRatings: (feedback.data ?? []).map((row) => row.rating),
    contactMessages: contactMessages.data ?? [],
    automationSettings: automationSettings.data ?? null,
    automationSteps: automationSteps.data ?? [],
    eventSettings: eventSettings.data ?? { voting_open: false, results_published: false },
  };
}

export async function createMission(eventId, title, description, roleId = null, titleAr = '', descriptionAr = '') {
  ensureClient();
  return unwrap(await supabase.from('missions').insert({ event_id: eventId, title, description, title_ar: titleAr || null, description_ar: descriptionAr || null, secret_for_role_id: roleId }).select().single());
}
export async function createClue(eventId, title, content, titleAr = '', contentAr = '') {
  ensureClient();
  return unwrap(await supabase.from('clues').insert({ event_id: eventId, title, content, title_ar: titleAr || null, content_ar: contentAr || null }).select().single());
}
export async function updateClue(clueId, changes) {
  ensureClient();
  return unwrap(await supabase.from('clues').update(changes).eq('id', clueId).select().single());
}
export async function deleteClue(clueId) {
  ensureClient();
  return unwrap(await supabase.from('clues').delete().eq('id', clueId));
}
export async function setEventStatus(eventId, status) {
  ensureClient();
  return unwrap(await supabase.rpc('set_event_status', { p_event_id: eventId, p_status: status }));
}
export async function setVoting(eventId, open) {
  ensureClient();
  return unwrap(await supabase.rpc('set_voting_open', { p_event_id: eventId, p_open: open }));
}
export async function getVoteResults(eventId) {
  ensureClient();
  return unwrap(await supabase.rpc('get_vote_results', { p_event_id: eventId }));
}
export async function getEventReveal(eventId) {
  ensureClient();
  return unwrap(await supabase.rpc('get_event_reveal', { p_event_id: eventId }));
}
export async function publishResults(eventId) {
  ensureClient();
  return unwrap(await supabase.rpc('publish_results', { p_event_id: eventId }));
}

export async function getEventGroups(eventId) {
  ensureClient();
  const { data: groups, error: groupsError } = await supabase
    .from('game_groups')
    .select('id, group_number, group_code, status, created_at')
    .eq('event_id', eventId)
    .order('group_number');

  if (groupsError) {
    // A fresh deployment may not have received the additive group migration yet.
    if (['42P01', '42703', 'PGRST200', 'PGRST205', 'PGRST204'].includes(groupsError.code)) {
      return { available: false, groups: [] };
    }
    throw groupsError;
  }

  const [playersResult, assignmentsResult] = await Promise.all([
    supabase.from('event_participants')
      .select('profile_id, player_code, group_id, profiles(full_name)')
      .eq('event_id', eventId)
      .eq('status', 'registered')
      .not('group_id', 'is', null)
      .order('player_code'),
    supabase.from('participant_roles')
      .select('participant_id, group_id, roles(role_code, name, name_ar)')
      .eq('event_id', eventId)
      .not('group_id', 'is', null),
  ]);
  if (playersResult.error) throw playersResult.error;
  if (assignmentsResult.error) throw assignmentsResult.error;

  const roleByPlayer = new Map((assignmentsResult.data ?? []).map((assignment) => [
    assignment.participant_id,
    { code: assignment.roles?.role_code || null, name: assignment.roles?.name || null, nameAr: assignment.roles?.name_ar || null },
  ]));

  return {
    available: true,
    groups: (groups ?? []).map((group) => ({
      ...group,
      players: (playersResult.data ?? [])
        .filter((player) => player.group_id === group.id)
        .map((player) => {
          const role = roleByPlayer.get(player.profile_id);
          return {
            profileId: player.profile_id,
            playerCode: player.player_code,
            fullName: player.profiles?.full_name || 'Participant',
            roleName: role?.name || null,
            roleNameAr: role?.nameAr || null,
            roleCode: role?.code || null,
          };
        }),
    })),
  };
}

export async function generateEventGroups(eventId) {
  ensureClient();
  return unwrap(await supabase.rpc('generate_event_groups', { p_event_id: eventId }));
}

export async function getParticipantData(eventId, userId) {
  ensureClient();
  const [roleAssignmentResult, missionResult, clueResult, memoryResult, settingsResult, notificationResult, feedbackResult] = await Promise.all([
    supabase.from('participant_roles').select('role_id').eq('event_id', eventId).eq('participant_id', userId).maybeSingle(),
    supabase.from('participant_missions').select('id, status, missions(title, title_ar, description, description_ar, secret_for_role_id)').eq('event_id', eventId).eq('participant_id', userId).order('assigned_at'),
    supabase.from('clues').select('id, title, title_ar, content, content_ar, published_at').eq('event_id', eventId).eq('is_published', true).order('published_at', { ascending: false }),
    supabase.from('memories').select('id, caption, storage_path, created_at').eq('event_id', eventId).eq('participant_id', userId).order('created_at', { ascending: false }),
    supabase.from('event_settings').select('voting_open, results_published').eq('event_id', eventId).maybeSingle(),
    supabase.from('notifications').select('id, title, title_ar, body, body_ar, read_at, created_at').eq('event_id', eventId).eq('recipient_id', userId).order('created_at', { ascending: false }).limit(10),
    supabase.from('event_feedback').select('id, rating, comment').eq('event_id', eventId).eq('participant_id', userId).maybeSingle(),
  ]);
  [roleAssignmentResult, missionResult, clueResult, memoryResult, settingsResult, notificationResult, feedbackResult].forEach((result) => { if (result.error) throw result.error; });

  let role = null;
  const roleId = roleAssignmentResult.data?.role_id;
  let group = null;
  let groupSystemAvailable = false;
  try {
    const groupResult = await supabase.from('event_participants')
      .select('player_code, group_id, game_groups(group_code, group_number)')
      .eq('event_id', eventId)
      .eq('profile_id', userId)
      .maybeSingle();
    if (!groupResult.error) {
      groupSystemAvailable = true;
      if (groupResult.data?.group_id) {
        group = {
          playerCode: groupResult.data.player_code,
          groupCode: groupResult.data.game_groups?.group_code || null,
          groupNumber: groupResult.data.game_groups?.group_number || null,
        };
      }
    }
  } catch { /* The official group migration may not be installed yet. */ }
  const groupAssignmentPending = groupSystemAvailable && !group?.groupCode;
  if (roleId && !groupAssignmentPending) {
    const roleResult = await supabase
      .from('roles')
      .select(groupSystemAvailable
        ? 'id, role_code, name, name_ar, description, description_ar'
        : 'id, name, name_ar, description, description_ar')
      .eq('id', roleId)
      .eq('event_id', eventId)
      .maybeSingle();
    if (roleResult.error) throw roleResult.error;
    role = roleResult.data ?? null;
  }

  return {
    role,
    missions: (missionResult.data ?? []).filter((item) => {
      if (groupAssignmentPending && item.missions?.secret_for_role_id) return false;
      return !item.missions?.secret_for_role_id || item.missions.secret_for_role_id === roleId;
    }),
    clues: clueResult.data ?? [],
    memories: memoryResult.data ?? [],
    settings: settingsResult.data ?? { voting_open: false, results_published: false },
    notifications: notificationResult.data ?? [],
    feedback: feedbackResult.data ?? null,
    group,
    groupAssignmentPending,
  };
}
export async function updateMissionStatus(missionAssignmentId, status) {
  ensureClient();
  return unwrap(await supabase.from('participant_missions').update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null }).eq('id', missionAssignmentId).select().single());
}
export async function removeParticipant(eventId, participantId) {
  ensureClient();
  return unwrap(await supabase.from('event_participants').update({ status: 'withdrawn' }).eq('event_id', eventId).eq('profile_id', participantId).select().single());
}
export async function submitFeedback(eventId, participantId, rating, comment) {
  ensureClient();
  return unwrap(await supabase.from('event_feedback').upsert({ event_id: eventId, participant_id: participantId, rating, comment }, { onConflict: 'event_id,participant_id' }).select().single());
}
export async function castVote(eventId, targetId) {
  ensureClient();
  return unwrap(await supabase.rpc('cast_vote', { p_event_id: eventId, p_target_id: targetId }));
}
export async function getEventParticipants(eventId) {
  ensureClient();
  return unwrap(await supabase.rpc('get_vote_candidates', { p_event_id: eventId }));
}
export async function uploadMemory(eventId, userId, file, caption, consent) {
  ensureClient();
  if (!consent) throw new Error('Le consentement au stockage de cette photo est nécessaire.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${userId}/${eventId}/${crypto.randomUUID()}-${safeName}`;
  const upload = await supabase.storage.from('memories').upload(path, file, { upsert: false, contentType: file.type });
  if (upload.error) throw upload.error;
  const record = await supabase.from('memories').insert({ event_id: eventId, participant_id: userId, storage_path: path, caption, consent_to_store: consent }).select().single();
  if (record.error) {
    await supabase.storage.from('memories').remove([path]);
    throw record.error;
  }
  return record.data;
}
export async function getMemoryUrl(path) {
  ensureClient();
  const { data, error } = await supabase.storage.from('memories').createSignedUrl(path, 60 * 15);
  if (error) throw error;
  return data.signedUrl;
}
export async function createInvitation(eventId, email, locale = 'fr') {
  return invokeEdgeFunction('create-invitation', { eventId, email, locale });
}
export async function redeemInvitation(token, locale = 'fr') {
  return invokeEdgeFunction('redeem-invitation', { token, locale });
}

export async function createSharedEventAccess(eventId, locale = 'fr') {
  return invokeEdgeFunction('create-event-access', { eventId, locale });
}

export async function redeemSharedEventAccess(token, locale = 'fr') {
  return invokeEdgeFunction('redeem-event-access', { token, locale });
}

export async function scheduleEventAutomation(eventId, timezone, steps) {
  ensureClient();
  return unwrap(await supabase.rpc('schedule_event_automation', { p_event_id: eventId, p_timezone: timezone, p_steps: steps }));
}

export async function setAutomationPaused(eventId, paused) {
  ensureClient();
  return unwrap(await supabase.rpc('set_event_automation_paused', { p_event_id: eventId, p_paused: paused }));
}

export async function retryFailedAutomationStep(eventId) {
  ensureClient();
  return unwrap(await supabase.rpc('retry_failed_event_automation_step', { p_event_id: eventId }));
}

export async function resetEventGroupProgress(eventId, groupId) {
  ensureClient();
  return unwrap(await supabase.rpc('reset_event_group_progress', { p_event_id: eventId, p_group_id: groupId }));
}

export async function restartEventAutomation(eventId, newStartAt) {
  ensureClient();
  return unwrap(await supabase.rpc('restart_event_automation', { p_event_id: eventId, p_new_start_at: newStartAt }));
}

export async function submitContactMessage(fullName, email, message) {
  ensureClient();
  return unwrap(await supabase.from('contact_messages').insert({ full_name: fullName, email, message }).select('id').single());
}
