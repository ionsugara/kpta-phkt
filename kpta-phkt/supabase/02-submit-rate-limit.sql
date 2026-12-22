-- Tahap 1: pendaftaran & cek status lewat fungsi database dengan rate limit per IP.
-- Aman dijalankan kapan saja, tidak mengubah jalur lama.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.rate_limits (
  id bigint generated always as identity primary key,
  bucket text not null,
  ip text not null,
  hit_at timestamptz not null default now()
);

create index if not exists rate_limits_ip_idx on private.rate_limits (bucket, ip, hit_at desc);
create index if not exists rate_limits_bucket_idx on private.rate_limits (bucket, hit_at desc);

-- IP diambil dari header Cloudflare milik Supabase; header lain bisa dipalsukan klien.
create or replace function private.client_ip()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(btrim((nullif(current_setting('request.headers', true), '')::jsonb) ->> 'cf-connecting-ip'), ''),
    'unknown'
  );
$$;

create or replace function private.rate_limit_hit(
  p_bucket text,
  p_ip_max int,
  p_ip_window interval,
  p_global_max int,
  p_global_window interval
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_ip text := private.client_ip();
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || v_ip, 0));

  if random() < 0.02 then
    delete from private.rate_limits where hit_at < now() - interval '2 days';
  end if;

  select count(*) into v_count from private.rate_limits
  where bucket = p_bucket and ip = v_ip and hit_at > now() - p_ip_window;
  if v_count >= p_ip_max then
    return false;
  end if;

  select count(*) into v_count from private.rate_limits
  where bucket = p_bucket and hit_at > now() - p_global_window;
  if v_count >= p_global_max then
    return false;
  end if;

  insert into private.rate_limits (bucket, ip) values (p_bucket, v_ip);
  return true;
end;
$$;

create or replace function private.clean(p jsonb, k text, p_min int, p_max int)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when length(t) between p_min and p_max then t end
  from (select btrim(p ->> k) as t) s;
$$;

create or replace function private.reject(p_field text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('ok', false, 'error', 'invalid', 'field', p_field);
$$;

create or replace function public.submit_application(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pers jsonb;
  v_prog jsonb;
  v_docs jsonb;
  v_name text;
  v_nim text;
  v_nik text;
  v_email text;
  v_phone text;
  v_univ text;
  v_fac text;
  v_degree text;
  v_sem text;
  v_gpa_txt text;
  v_gpa numeric;
  v_addr text;
  v_type text;
  v_mode text;
  v_div1 text;
  v_div2 text;
  v_loc text;
  v_start_txt text;
  v_end_txt text;
  v_start date;
  v_end date;
  v_topic text;
  v_members jsonb := '[]'::jsonb;
  v_member jsonb;
  v_m_name text;
  v_m_nim text;
  v_m_major text;
  v_docs_out jsonb := '{}'::jsonb;
  v_doc jsonb;
  v_key text;
  v_doc_name text;
  v_open boolean;
  v_divs jsonb;
  v_code text;
  v_created timestamptz;
  v_try int := 0;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 20000 then
    return private.reject('payload');
  end if;

  if not private.rate_limit_hit('submit', 10, interval '1 hour', 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  select coalesce((settings ->> 'isOpen')::boolean, false) into v_open
  from public.site_settings where id = 1;
  if not coalesce(v_open, false) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;

  v_pers := p_data -> 'personal';
  v_prog := p_data -> 'program';
  v_docs := p_data -> 'documents';
  if jsonb_typeof(v_pers) is distinct from 'object' then return private.reject('personal'); end if;
  if jsonb_typeof(v_prog) is distinct from 'object' then return private.reject('program'); end if;
  if jsonb_typeof(v_docs) is distinct from 'object' then return private.reject('documents'); end if;

  v_name := private.clean(v_pers, 'fullName', 1, 120);
  if v_name is null then return private.reject('fullName'); end if;

  v_nim := private.clean(v_pers, 'nim', 1, 30);
  if v_nim is null then return private.reject('nim'); end if;

  v_nik := private.clean(v_pers, 'nik', 16, 16);
  if v_nik is null or v_nik !~ '^[0-9]{16}$' then return private.reject('nik'); end if;

  v_email := private.clean(v_pers, 'email', 5, 150);
  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return private.reject('email'); end if;

  v_phone := private.clean(v_pers, 'phone', 10, 25);
  if v_phone is null or length(regexp_replace(v_phone, '\D', '', 'g')) not between 10 and 16 then
    return private.reject('phone');
  end if;

  v_univ := private.clean(v_pers, 'university', 1, 150);
  if v_univ is null then return private.reject('university'); end if;

  v_fac := private.clean(v_pers, 'faculty', 1, 150);
  if v_fac is null then return private.reject('faculty'); end if;

  v_degree := private.clean(v_pers, 'degree', 2, 2);
  if v_degree is null or v_degree not in ('D3', 'D4', 'S1') then return private.reject('degree'); end if;

  v_sem := private.clean(v_pers, 'semester', 1, 1);
  if v_sem is null or v_sem not in ('4', '5', '6', '7', '8') then return private.reject('semester'); end if;

  v_gpa_txt := private.clean(v_pers, 'gpa', 1, 5);
  if v_gpa_txt is null or v_gpa_txt !~ '^[0-4](\.[0-9]{1,2})?$' then return private.reject('gpa'); end if;
  v_gpa := v_gpa_txt::numeric;
  if v_gpa > 4 then return private.reject('gpa'); end if;

  v_addr := private.clean(v_pers, 'address', 1, 300);
  if v_addr is null then return private.reject('address'); end if;

  v_type := private.clean(v_prog, 'type', 1, 40);
  if v_type is null or v_type not in ('Kerja Praktik (KP)', 'Tugas Akhir (TA)') then
    return private.reject('programType');
  end if;

  v_mode := private.clean(v_prog, 'mode', 1, 20);
  if v_mode is null or v_mode not in ('Individu', 'Kelompok') then return private.reject('mode'); end if;

  select coalesce(data, '[]'::jsonb) into v_divs from public.divisions where id = 1;
  v_divs := coalesce(v_divs, '[]'::jsonb);

  v_div1 := private.clean(v_prog, 'division1', 1, 150);
  if v_div1 is null or not exists (
    select 1 from jsonb_array_elements(v_divs) e
    where e ->> 'name' = v_div1
      and coalesce((e ->> 'quota')::int, 0) - coalesce((e ->> 'filled')::int, 0) > 0
  ) then
    return private.reject('division1');
  end if;

  v_div2 := coalesce(btrim(v_prog ->> 'division2'), '');
  if v_div2 in ('', '-') then
    v_div2 := '-';
  elsif not exists (select 1 from jsonb_array_elements(v_divs) e where e ->> 'name' = v_div2) then
    return private.reject('division2');
  end if;

  v_loc := private.clean(v_prog, 'locationPref', 1, 100);
  if v_loc is null then return private.reject('locationPref'); end if;

  v_start_txt := private.clean(v_prog, 'startDate', 10, 10);
  v_end_txt := private.clean(v_prog, 'endDate', 10, 10);
  if v_start_txt is null or v_start_txt !~ '^\d{4}-\d{2}-\d{2}$' then return private.reject('startDate'); end if;
  if v_end_txt is null or v_end_txt !~ '^\d{4}-\d{2}-\d{2}$' then return private.reject('endDate'); end if;
  begin
    v_start := v_start_txt::date;
    v_end := v_end_txt::date;
  exception when others then
    return private.reject('startDate');
  end;
  if v_start < current_date - 30 or v_start > current_date + 730 then return private.reject('startDate'); end if;
  if v_end <= v_start or v_end - v_start > 400 then return private.reject('endDate'); end if;

  v_topic := private.clean(v_prog, 'topic', 10, 500);
  if v_topic is null then return private.reject('topic'); end if;

  if v_mode = 'Kelompok' and jsonb_typeof(v_prog -> 'members') = 'array' then
    if jsonb_array_length(v_prog -> 'members') > 2 then return private.reject('members'); end if;
    for v_member in select value from jsonb_array_elements(v_prog -> 'members') loop
      v_m_name := private.clean(v_member, 'name', 1, 100);
      v_m_nim := coalesce(btrim(v_member ->> 'nim'), '');
      v_m_major := coalesce(btrim(v_member ->> 'major'), '');
      if v_m_name is null or length(v_m_nim) > 30 or length(v_m_major) > 100 then
        return private.reject('members');
      end if;
      v_members := v_members || jsonb_build_array(
        jsonb_build_object('name', v_m_name, 'nim', v_m_nim, 'major', v_m_major)
      );
    end loop;
  end if;

  foreach v_key in array array['suratPengantar', 'proposal', 'cvTranskrip', 'ktmKtp', 'bpjs'] loop
    v_doc := v_docs -> v_key;
    if jsonb_typeof(v_doc) is distinct from 'object' then return private.reject('documents'); end if;
    v_doc_name := private.clean(v_doc, 'name', 1, 200);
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
    );
  end loop;

  loop
    v_try := v_try + 1;
    v_code := 'KPTA-PHKT-' || to_char(now(), 'YYYY') || '-'
      || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    begin
      insert into public.applicants (reg_code, applicant_data)
      values (
        v_code,
        jsonb_build_object(
          'adminNote', 'Pengajuan diterima oleh sistem. Menunggu antrean verifikasi administrasi Tim Human Capital PHKT.',
          'personal', jsonb_build_object(
            'fullName', v_name, 'nim', v_nim, 'nik', v_nik, 'email', v_email, 'phone', v_phone,
            'university', v_univ, 'faculty', v_fac, 'degree', v_degree, 'semester', v_sem,
            'gpa', to_char(v_gpa, 'FM0.00'), 'address', v_addr
          ),
          'program', jsonb_build_object(
            'type', v_type, 'mode', v_mode, 'division1', v_div1, 'division2', v_div2,
            'locationPref', v_loc, 'startDate', v_start, 'endDate', v_end,
            'topic', v_topic, 'members', v_members
          ),
          'documents', v_docs_out
        )
      )
      returning created_at into v_created;
      exit;
    exception when unique_violation then
      if v_try >= 5 then raise; end if;
    end;
  end loop;

  return jsonb_build_object('ok', true, 'regCode', v_code, 'createdAt', v_created);
end;
$$;

create or replace function public.track_applicant(p_reg_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if length(coalesce(p_reg_code, '')) not between 8 and 40 then
    return null;
  end if;

  if not private.rate_limit_hit('track', 30, interval '10 minutes', 600, interval '10 minutes') then
    raise exception 'rate_limited';
  end if;

  select jsonb_build_object(
    'regCode', a.reg_code,
    'status', a.status,
    'updatedAt', a.updated_at,
    'adminNote', a.applicant_data ->> 'adminNote',
    'personal', jsonb_build_object(
      'fullName', a.applicant_data #>> '{personal,fullName}',
      'nim', a.applicant_data #>> '{personal,nim}',
      'university', a.applicant_data #>> '{personal,university}'
    ),
    'program', jsonb_build_object(
      'type', a.applicant_data #>> '{program,type}',
      'division1', a.applicant_data #>> '{program,division1}',
      'locationPref', a.applicant_data #>> '{program,locationPref}',
      'startDate', a.applicant_data #>> '{program,startDate}',
      'endDate', a.applicant_data #>> '{program,endDate}'
    )
  )
  into v_result
  from public.applicants a
  where a.reg_code = upper(btrim(p_reg_code));

  return v_result;
end;
$$;

revoke all on function public.submit_application(jsonb) from public, anon, authenticated;
revoke all on function public.track_applicant(text) from public, anon, authenticated;
grant execute on function public.submit_application(jsonb) to anon, authenticated;
grant execute on function public.track_applicant(text) to anon, authenticated;

-- fungsi pengecek admin cukup dipanggil oleh user yang sudah login
revoke execute on function public.is_kpta_admin() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_kpta_admin() to authenticated;
grant execute on function public.is_admin() to authenticated;
