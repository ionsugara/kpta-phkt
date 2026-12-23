import { createClient } from 'npm:@supabase/supabase-js@2';
import { scanFile } from './scan.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...cors, 'Content-Type': 'application/json' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const NAMES: Record<string, string> = {
  suratPengantar: 'Surat Pengantar',
  proposal: 'Proposal',
  cvTranskrip: 'CV & Transkrip',
  ktmKtp: 'KTM & KTP',
  bpjs: 'BPJS'
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' });

  let token = '';
  let action = '';
  let wanted = '';
  try {
    const body = await req.json();
    token = String(body.token || '').toLowerCase();
    action = String(body.action || '');
    wanted = String(body.name || '');
  } catch {
    return json({ ok: false, error: 'bad_request' });
  }
  if (!UUID.test(token)) return json({ ok: false, error: 'bad_request' });

  const { data: valid } = await admin.rpc('upload_token_valid', { p_token: token });
  if (!valid) return json({ ok: false, error: 'token' });

  if (action === 'sign') {
    if (!/^(suratPengantar|proposal|cvTranskrip|ktmKtp|bpjs)\.(pdf|jpg|png)$/.test(wanted)) {
      return json({ ok: false, error: 'bad_request' });
    }
    const { data, error } = await admin.storage.from('berkas').createSignedUploadUrl(`${token}/${wanted}`);
    if (error || !data) return json({ ok: false, error: 'sign' });
    return json({ ok: true, path: data.path, uploadToken: data.token });
  }

  const { data: files, error: listError } = await admin.storage.from('berkas').list(token, { limit: 10 });
  if (listError || !files || files.length === 0) return json({ ok: false, error: 'empty' });

  for (const f of files) {
    const dot = f.name.lastIndexOf('.');
    const key = f.name.slice(0, dot);
    const ext = f.name.slice(dot + 1);
    const path = `${token}/${f.name}`;

    const { data: blob, error } = await admin.storage.from('berkas').download(path);
    const result = error || !blob
      ? ({ ok: false, reason: 'berkas tidak terbaca' } as const)
      : await scanFile(ext, new Uint8Array(await blob.arrayBuffer()));

    if (!result.ok) {
      await admin.storage.from('berkas').remove(files.map((x) => `${token}/${x.name}`));
      return json({ ok: false, error: 'rejected', file: NAMES[key] || key, reason: result.reason });
    }
    await admin.rpc('mark_file_verified', { p_path: path });
  }
  return json({ ok: true });
});
