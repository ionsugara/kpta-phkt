-- Berkas hanya sah kalau sudah lolos pemeriksaan isi oleh Edge Function verify-upload

create table if not exists private.verified_files (
  path text primary key,
  verified_at timestamptz not null default now()
);

create or replace function public.upload_token_valid(p_token uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.upload_tokens t
    where t.token = p_token and t.created_at > now() - interval '1 hour'
  );
$$;

create or replace function public.mark_file_verified(p_path text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.verified_files (path) values (p_path) on conflict do nothing;
$$;

revoke execute on function public.upload_token_valid(uuid) from public, anon, authenticated;
revoke execute on function public.mark_file_verified(text) from public, anon, authenticated;
grant execute on function public.upload_token_valid(uuid) to service_role;
grant execute on function public.mark_file_verified(text) to service_role;

-- submit_application menolak berkas yang belum diverifikasi
do $patch$
declare
  v_def text := pg_get_functiondef('public.submit_application(jsonb)'::regprocedure);
  v_new text;
  v_anchor text := E'    if v_size is null then return private.reject(''documents''); end if;\n';
begin
  if position('verified_files' in v_def) > 0 then
    return;
  end if;
  v_new := replace(
    v_def,
    v_anchor,
    v_anchor || E'    if not exists (select 1 from private.verified_files vf where vf.path = v_path) then\n      return private.reject(''documents'');\n    end if;\n'
  );
  if v_new = v_def then
    raise exception 'patch submit_application gagal';
  end if;
  execute v_new;
end
$patch$;
