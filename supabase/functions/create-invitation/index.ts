import { createClient } from 'npm:@supabase/supabase-js@2';

const getDefaultKey = (jsonEnvName: string, legacyEnvName: string) => {
  const rawJson = Deno.env.get(jsonEnvName);
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed?.default === 'string') return parsed.default;
    } catch {
      // Fall through to the legacy environment variable for older projects.
    }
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
  new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });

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

const arabicError = (message: string) => ({
  'Configuration serveur Supabase incomplète.': 'إعدادات خادم Supabase غير مكتملة.',
  'Connexion requise.': 'يلزم تسجيل الدخول.',
  'Session invalide. Reconnectez-vous.': 'الجلسة غير صالحة. يرجى تسجيل الدخول من جديد.',
  'Accès administrateur requis.': 'يلزم توفر صلاحيات المشرف.',
  'Événement introuvable.': 'لم يتم العثور على الحدث.',
  'Impossible d’inviter un participant dans un événement clôturé.': 'لا يمكن دعوة مشارك إلى حدث مغلق.',
  'Créez les personnages de l’événement avant de générer des QR Codes.': 'أنشئ شخصيات الحدث قبل إنشاء رموز QR.',
  'URL de l’application introuvable. Ouvrez le Dashboard depuis le site Mafia Experience.': 'تعذر تحديد عنوان التطبيق. افتح لوحة التحكم من موقع مافيا إكسبيرينس.',
}[message] ?? 'حدث خطأ أثناء إنشاء الدعوة. تحقق من الإعدادات وحاول مرة أخرى.');

Deno.serve(async (request) => {
  const headers = cors(request.headers.get('origin'));
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405, headers);

  let locale = request.headers.get('accept-language')?.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const tr = (fr: string, ar: string) => locale === 'ar' ? ar : fr;
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const publishableKey = getDefaultKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
    const secretKey = getDefaultKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !publishableKey || !secretKey) {
      throw new Error('Configuration serveur Supabase incomplète.');
    }

    const authorization = request.headers.get('Authorization') ?? '';
    const accessToken = authorization.replace(/^Bearer\s+/i, '');
    if (!accessToken) return json({ error: 'Connexion requise.' }, 401, headers);

    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !authData.user) return json({ error: 'Session invalide. Reconnectez-vous.' }, 401, headers);

    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('app_role')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.app_role !== 'admin') return json({ error: 'Accès administrateur requis.' }, 403, headers);

    const payload = await request.json();
    if (payload?.locale === 'ar') locale = 'ar';
    const eventId = typeof payload?.eventId === 'string' ? payload.eventId : '';
    const email = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
    if (!eventId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: tr('Indiquez un événement et une adresse e-mail valides.', 'أدخل حدثاً وعنوان بريد إلكتروني صالحاً.') }, 400, headers);
    }

    const { data: event, error: eventError } = await adminClient
      .from('events')
      .select('id, title, status')
      .eq('id', eventId)
      .maybeSingle();
    if (eventError) throw eventError;
    if (!event) return json({ error: tr('Événement introuvable.', 'لم يتم العثور على الحدث.') }, 404, headers);
    if (event.status === 'closed') return json({ error: tr('Impossible d’inviter un participant dans un événement clôturé.', 'لا يمكن دعوة مشارك إلى حدث مغلق.') }, 409, headers);

    const { count: roleCount, error: rolesError } = await adminClient
      .from('roles')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', eventId);
    if (rolesError) throw rolesError;
    if (!roleCount) return json({ error: tr('Créez les personnages de l’événement avant de générer des QR Codes.', 'أنشئ شخصيات الحدث قبل إنشاء رموز QR.') }, 409, headers);

    const origin = request.headers.get('origin') ?? Deno.env.get('APP_URL') ?? '';
    let appOrigin: string;
    try {
      const parsedOrigin = new URL(origin);
      if (!['http:', 'https:'].includes(parsedOrigin.protocol)) throw new Error('Invalid protocol');
      appOrigin = parsedOrigin.origin;
    } catch {
      return json({ error: tr('URL de l’application introuvable. Ouvrez le Dashboard depuis le site Mafia Experience.', 'تعذر تحديد عنوان التطبيق. افتح لوحة التحكم من موقع مافيا إكسبيرينس.') }, 400, headers);
    }

    const rawToken = randomToken();
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: invitation, error: insertError } = await adminClient
      .from('invitations')
      .insert({
        event_id: eventId,
        email,
        token_hash: tokenHash,
        expires_at: expiresAt,
        created_by: authData.user.id,
      })
      .select('id, expires_at')
      .single();
    if (insertError) throw insertError;

    return json({
      invitationId: invitation.id,
      email,
      expiresAt: invitation.expires_at,
      inviteUrl: `${appOrigin}/invite/${rawToken}`,
      message: tr('Invitation créée. Le rôle sera attribué automatiquement lors de sa validation.', 'تم إنشاء الدعوة. سيتم تعيين الدور تلقائياً عند التحقق منها.'),
    }, 201, headers);
  } catch (error) {
    console.error('create-invitation failed:', error);
    const message = error instanceof Error ? error.message : '';
    return json({ error: locale === 'ar' ? arabicError(message) : (message || 'Erreur lors de la création de l’invitation.') }, 400, headers);
  }
});
