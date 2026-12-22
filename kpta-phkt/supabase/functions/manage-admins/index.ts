import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...cors, 'Content-Type': 'application/json' } });

const fail = (error: string) => json({ ok: false, error });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('method');

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return fail('unauthorized');

  const { data: me } = await admin
    .from('admin_users')
    .select('role')
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (!me || me.role !== 'super') return fail('forbidden');

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail('bad_request');
  }

  if (body.action === 'list') {
    const { data, error } = await admin
      .from('admin_users')
      .select('user_id, email, role')
      .order('role', { ascending: false })
      .order('email');
    if (error) return fail('db');
    return json({ ok: true, admins: data });
  }

  if (body.action === 'create') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!EMAIL_RE.test(email) || email.length > 150) return fail('invalid_email');
    if (password.length < 8 || password.length > 72) return fail('weak_password');

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true
    });
    if (createError || !created.user) {
      return fail(/already|registered|exists/i.test(createError?.message || '') ? 'email_exists' : 'create_failed');
    }

    const { error: insertError } = await admin
      .from('admin_users')
      .insert({ user_id: created.user.id, email, role: 'admin' });
    if (insertError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return fail('db');
    }
    return json({ ok: true });
  }

  const target = String(body.user_id || '');
  if (!/^[0-9a-f-]{36}$/i.test(target)) return fail('bad_request');

  const { data: row } = await admin
    .from('admin_users')
    .select('role')
    .eq('user_id', target)
    .maybeSingle();
  if (!row) return fail('not_found');
  if (row.role === 'super' || target === auth.user.id) return fail('protected');

  if (body.action === 'set_password') {
    const password = String(body.password || '');
    if (password.length < 8 || password.length > 72) return fail('weak_password');
    const { error } = await admin.auth.admin.updateUserById(target, { password });
    return error ? fail('update_failed') : json({ ok: true });
  }

  if (body.action === 'remove') {
    const { error } = await admin.from('admin_users').delete().eq('user_id', target);
    if (error) return fail('db');
    await admin.auth.admin.deleteUser(target);
    return json({ ok: true });
  }

  return fail('bad_request');
});
