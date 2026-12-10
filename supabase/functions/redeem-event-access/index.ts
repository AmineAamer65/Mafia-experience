import { createClient } from 'npm:@supabase/supabase-js@2';

const getDefaultKey = (jsonEnvName: string, legacyEnvName: string) => {
  const rawJson = Deno.env.get(jsonEnvName);
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed?.default === 'string') return parsed.default;
    } catch { /* use the legacy environment variable */ }
  }
  return Deno.env.get(legacyEnvName) ?? '';
};
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, accept-language',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
});
const json = (body: Record<string, unknown>, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
const sha256Hex = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};
const messages: Record<string, string> = {
  'QR commun invalide.': 'Ce QR commun est invalide.',
  'QR commun invalide ou désactivé.': 'Ce QR commun est invalide ou a été désactivé.',
  'Ce QR commun a expiré.': 'Ce QR commun a expiré. Contacte l’organisateur.',
  'Cet événement est clôturé.': 'Cet événement est clôturé.',
  'Les 20 places de cet événement sont déjà prises.': 'Les 20 places de cet événement sont déjà prises.',
  'Créez les personnages de l’événement avant de générer le QR commun.': 'Les personnages du jeu ne sont pas encore configurés.',
};

Deno.serve(async (request) => {
  const headers = cors(request.headers.get('origin'));
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405, headers);

  let locale = request.headers.get('accept-language')?.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const publishableKey = getDefaultKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
    const secretKey = getDefaultKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !publishableKey || !secretKey) throw new Error('Configuration serveur Supabase incomplète.');

    const accessToken = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!accessToken) return json({ error: 'Connecte-toi ou crée ton compte pour rejoindre cet événement.' }, 401, headers);

    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !authData.user) return json({ error: 'Session invalide. Reconnecte-toi.' }, 401, headers);

    const payload = await request.json();
    if (payload?.locale === 'ar') locale = 'ar';
    const token = typeof payload?.token === 'string' ? payload.token.trim() : '';
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return json({ error: 'QR commun invalide.' }, 400, headers);

    const adminClient = createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await adminClient.rpc('redeem_shared_event_access_atomic', {
      p_token_hash: await sha256Hex(token),
      p_user_id: authData.user.id,
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.event_id || !result?.role_name) throw new Error('L’inscription n’a pas pu être finalisée. Contacte l’organisateur.');

    return json({
      success: true,
      eventId: result.event_id,
      alreadyRegistered: Boolean(result.already_registered),
      participantCount: result.participant_count,
      maxParticipants: result.max_participants,
      message: result.already_registered
        ? 'Ton compte est déjà inscrit. Ton inscription et ta place sont conservées.'
        : 'Inscription confirmée. Ton rôle définitif sera révélé après la création des cinq groupes.',
    }, 200, headers);
  } catch (error) {
    console.error('redeem-event-access failed:', error);
    const message = error instanceof Error ? error.message : '';
    const frenchMessage = messages[message] ?? (message || 'Impossible de rejoindre cet événement.');
    const arabicMessage = ({
      'QR commun invalide.': 'رمز QR الموحد غير صالح.',
      'QR commun invalide ou désactivé.': 'رمز QR الموحد غير صالح أو تم تعطيله.',
      'Ce QR commun a expiré.': 'انتهت صلاحية رمز QR الموحد.',
      'Cet événement est clôturé.': 'تم إغلاق هذا الحدث.',
      'Les 20 places de cet événement sont déjà prises.': 'تم حجز جميع المقاعد العشرين لهذا الحدث.',
      'Les groupes ont déjà été générés. Les inscriptions sont fermées.': 'تم إنشاء المجموعات بالفعل. التسجيل مغلق.',
      'Les personnages ne sont pas encore configurés. Contactez l’organisateur.': 'لم يتم إعداد شخصيات اللعبة بعد. تواصل مع المنظم.',
      'Les quatre rôles officiels sont introuvables.': 'لم يتم العثور على الأدوار الرسمية الأربعة. يرجى التواصل مع المنظم.',
    } as Record<string, string>)[message] ?? 'تعذر الانضمام إلى هذا الحدث. تحقق من الرمز وحاول مرة أخرى.';
    return json({ error: locale === 'ar' ? arabicMessage : frenchMessage }, 400, headers);
  }
});
