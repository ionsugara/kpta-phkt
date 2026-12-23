-- Penyimpanan berkas pendaftar (bucket privat, hanya admin yang bisa membaca)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('berkas', 'berkas', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'];

create table if not exists private.upload_tokens (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create or replace function public.reserve_upload()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  if not private.rate_limit_hit('upload', 10, interval '1 hour', 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if random() < 0.02 then
    delete from private.upload_tokens where created_at < now() - interval '2 days';
  end if;
  insert into private.upload_tokens default values returning token into v_token;
  return jsonb_build_object('ok', true, 'token', v_token);
end;
$$;

create or replace function public.can_upload_berkas(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(suratPengantar|proposal|cvTranskrip|ktmKtp|bpjs)\.(pdf|jpg|png)$'
    then exists (
           select 1 from private.upload_tokens t
           where t.token = split_part(p_name, '/', 1)::uuid
             and t.created_at > now() - interval '1 hour'
         )
         and not exists (
           select 1 from storage.objects o where o.bucket_id = 'berkas' and o.name = p_name
         )
    else false
  end;
$$;

revoke execute on function public.reserve_upload() from public;
revoke execute on function public.can_upload_berkas(text) from public;
grant execute on function public.reserve_upload() to anon, authenticated;
grant execute on function public.can_upload_berkas(text) to anon, authenticated;

drop policy if exists "berkas anon upload" on storage.objects;
create policy "berkas anon upload" on storage.objects
  for insert to anon
  with check (bucket_id = 'berkas' and public.can_upload_berkas(name));

drop policy if exists "berkas admin read" on storage.objects;
create policy "berkas admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'berkas' and public.is_kpta_admin());

drop policy if exists "berkas admin delete" on storage.objects;
create policy "berkas admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'berkas' and public.is_kpta_admin());

-- submit_application: berkas harus sudah terunggah dengan token yang valid
do $patch$
declare
  v_def text := pg_get_functiondef('public.submit_application(jsonb)'::regprocedure);
  v_new text;
  v_old_loop text := $old$    v_doc_name := private.clean(v_doc, 'name', 1, 200);
    if v_doc_name is null or jsonb_typeof(v_doc -> 'size') is distinct from 'number' then
      return private.reject('documents');
    end if;
    if (v_doc ->> 'size')::numeric not between 0 and 5242880 then return private.reject('documents'); end if;
    v_docs_out := v_docs_out || jsonb_build_object(
      v_key,
      jsonb_build_object(
        'name', v_doc_name,
        'size', round((v_doc ->> 'size')::numeric)::bigint,
        'type', left(coalesce(v_doc ->> 'type', ''), 100)
      )
    );$old$;
  v_new_loop text := $new$    v_doc_name := private.clean(v_doc, 'name', 1, 200);
    v_path := coalesce(v_doc ->> 'path', '');
    if v_doc_name is null or v_token is null
       or v_path !~ ('^' || v_token || '/' || v_key || '\.(pdf|jpg|png)$') then
      return private.reject('documents');
    end if;
    v_size := null;
    select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into v_size, v_mime
    from storage.objects o where o.bucket_id = 'berkas' and o.name = v_path;
    if v_size is null then return private.reject('documents'); end if;
    v_docs_out := v_docs_out || jsonb_build_object(
      v_key,
      jsonb_build_object('name', v_doc_name, 'size', v_size, 'type', coalesce(v_mime, ''), 'path', v_path)
    );$new$;
begin
  if position('v_token' in v_def) > 0 then
    return;
  end if;
  v_new := replace(v_def, v_old_loop, v_new_loop);
  v_new := replace(v_new, E'  v_try int := 0;\n', E'  v_try int := 0;\n  v_token text;\n  v_path text;\n  v_size bigint;\n  v_mime text;\n');
  v_new := replace(
    v_new,
    E'  v_name := private.clean(v_pers, ''fullName'', 1, 120);',
    E'  v_token := lower(coalesce(p_data ->> ''uploadToken'', ''''));\n  if v_token !~ ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' then v_token := null; end if;\n\n  v_name := private.clean(v_pers, ''fullName'', 1, 120);'
  );
  if v_new = v_def or position('v_token' in v_new) = 0 or position('storage.objects' in v_new) = 0 then
    raise exception 'patch submit_application gagal';
  end if;
  execute v_new;
end
$patch$;
