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
const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
};
const sha256Hex = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

Deno.serve(async (request) => {
  let locale = request.headers.get('accept-language')?.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const headers = cors(request.headers.get('origin'));
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405, headers);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const publishableKey = getDefaultKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
    const secretKey = getDefaultKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !publishableKey || !secretKey) throw new Error('Configuration serveur Supabase incomplète.');

    const accessToken = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!accessToken) return json({ error: 'Connexion administrateur requise.' }, 401, headers);

    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !authData.user) return json({ error: 'Session invalide. Reconnectez-vous.' }, 401, headers);

    const adminClient = createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: profile, error: profileError } = await adminClient
      .from('profiles').select('app_role').eq('id', authData.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (profile?.app_role !== 'admin') return json({ error: 'Accès administrateur requis.' }, 403, headers);

    const payload = await request.json();
    if (payload?.locale === 'ar') locale = 'ar';
    const eventId = typeof payload?.eventId === 'string' ? payload.eventId : '';
    if (!eventId) return json({ error: 'Événement invalide.' }, 400, headers);

    const origin = request.headers.get('origin') ?? Deno.env.get('APP_URL') ?? '';
    let appOrigin: string;
    try {
      const parsed = new URL(origin);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Invalid protocol');
      appOrigin = parsed.origin;
    } catch {
      return json({ error: 'URL du site introuvable. Ouvre le Dashboard depuis le domaine du site, pas depuis localhost.' }, 400, headers);
    }

    const rawToken = randomToken();
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await adminClient.rpc('create_shared_event_access_atomic', {
      p_event_id: eventId,
      p_token_hash: tokenHash,
      p_created_by: authData.user.id,
      p_expires_at: expiresAt,
    });
    if (error) throw error;
    const record = Array.isArray(data) ? data[0] : data;
    if (!record?.access_code_id) throw new Error('Le QR commun n’a pas pu être créé.');

    return json({
      accessCodeId: record.access_code_id,
      expiresAt: record.expires_at,
      maxParticipants: record.max_participants ?? 20,
      joinUrl: `${appOrigin}/join/${rawToken}`,
      message: 'QR commun créé. Les participants peuvent créer leur compte et rejoindre l’événement jusqu’à 20 inscriptions.',
    }, 201, headers);
  } catch (error) {
    console.error('create-event-access failed:', error);
    const message = error instanceof Error ? error.message : 'Erreur lors de la création du QR commun.';
    const arabic = ({
      'Accès administrateur requis.': 'يلزم توفر صلاحيات المشرف.',
      'Événement introuvable.': 'لم يتم العثور على الحدث.',
      'Cet événement est clôturé.': 'تم إغلاق هذا الحدث.',
      'Créez les personnages de l’événement avant de générer le QR commun.': 'أنشئ شخصيات الحدث قبل إنشاء رمز QR الموحد.',
      'Les quatre rôles officiels doivent être configurés avant de générer le QR commun.': 'يجب إعداد الأدوار الرسمية الأربعة قبل إنشاء رمز QR الموحد.',
      'Paramètres du QR commun invalides.': 'إعدادات رمز QR الموحد غير صالحة.',
    } as Record<string, string>)[message] ?? 'تعذر إنشاء رمز QR الموحد. تحقق من الإعدادات وحاول مرة أخرى.';
    return json({ error: locale === 'ar' ? arabic : message }, 400, headers);
  }
});
