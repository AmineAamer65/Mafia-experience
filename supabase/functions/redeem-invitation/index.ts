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

const sha256Hex = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const arabicError = (message: string) => ({
  'Authentication required': 'يلزم تسجيل الدخول.',
  'Invitation invalide': 'الدعوة غير صالحة.',
  'Invitation introuvable ou invalide': 'لم يتم العثور على الدعوة أو أنها غير صالحة.',
  'Cette invitation a déjà été utilisée': 'تم استخدام هذه الدعوة من قبل.',
  'Le rôle de cette invitation est indisponible. Contactez l’organisateur.': 'الدور المرتبط بهذه الدعوة غير متاح. يرجى التواصل مع المنظم.',
  'Cette invitation a expiré. Contactez l’organisateur.': 'انتهت صلاحية هذه الدعوة. يرجى التواصل مع المنظم.',
  'Cette invitation est réservée à une autre adresse e-mail': 'هذه الدعوة مخصصة لعنوان بريد إلكتروني آخر.',
  'Événement introuvable': 'لم يتم العثور على الحدث.',
  'Cet événement est clôturé': 'هذا الحدث مغلق.',
  'Les personnages ne sont pas encore configurés. Contactez l’organisateur.': 'لم يتم إعداد شخصيات اللعبة بعد. يرجى التواصل مع المنظم.',
  'Aucun personnage disponible': 'لا توجد شخصية متاحة حالياً.',
  'L’invitation n’a pas pu être activée. Contactez l’organisateur.': 'تعذر تفعيل الدعوة. يرجى التواصل مع المنظم.',
}[message] ?? 'تعذر التحقق من الدعوة. تحقق من الحساب وحاول مرة أخرى.');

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
    if (!accessToken) return json({ error: tr('Connectez-vous avec l’adresse e-mail invitée pour activer ce QR Code.', 'سجّل الدخول بالبريد الإلكتروني المدعو لتفعيل رمز QR هذا.') }, 401, headers);

    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !authData.user || !authData.user.email) {
      return json({ error: tr('Session invalide. Connectez-vous puis rescannez le QR Code.', 'الجلسة غير صالحة. سجّل الدخول ثم امسح رمز QR من جديد.') }, 401, headers);
    }

    const payload = await request.json();
    if (payload?.locale === 'ar') locale = 'ar';
    const token = typeof payload?.token === 'string' ? payload.token.trim() : '';
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
      return json({ error: tr('QR Code invalide ou incomplet.', 'رمز QR غير صالح أو غير مكتمل.') }, 400, headers);
    }

    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const tokenHash = await sha256Hex(token);
    const { data, error } = await adminClient.rpc('redeem_invitation_atomic', {
      p_token_hash: tokenHash,
      p_user_id: authData.user.id,
      p_user_email: authData.user.email,
    });

    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    if (!result?.event_id || !result?.role_name) {
      throw new Error('L’invitation n’a pas pu être activée. Contactez l’organisateur.');
    }

    return json({
      success: true,
      eventId: result.event_id,
      alreadyRedeemed: Boolean(result.already_redeemed),
      message: tr('Invitation validée. Ton personnage secret et tes missions sont disponibles dans ton espace personnel.', 'تم التحقق من الدعوة. شخصيتك السرية ومهامك متاحة في مساحتك الشخصية.'),
    }, 200, headers);
  } catch (error) {
    console.error('redeem-invitation failed:', error);
    const message = error instanceof Error ? error.message : '';
    return json({ error: locale === 'ar' ? arabicError(message) : (message || 'Impossible de valider cette invitation.') }, 400, headers);
  }
});
