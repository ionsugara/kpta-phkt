-- Jalankan sekali di Supabase Dashboard > SQL Editor.
begin;

-- TRUNCATE melewati RLS; role publik tidak boleh punya ini.
revoke truncate, references, trigger
  on public.applicants, public.divisions, public.site_settings, public.admin_users
  from anon, authenticated;

-- Izin tabel (baris mana yang boleh diakses tetap diatur oleh RLS).
grant select on public.site_settings, public.divisions to anon, authenticated;
grant insert, update on public.site_settings, public.divisions to authenticated;
grant insert on public.applicants to anon, authenticated;
grant select, update, delete on public.applicants to authenticated;
grant select on public.admin_users to authenticated;

-- Publik hanya boleh mengirim pendaftaran baru dengan status awal & format kode yang benar.
alter policy "Public can submit applications" on public.applicants
  with check (
    status = 'Menunggu Verifikasi'
    and reg_code ~ '^KPTA-PHKT-[0-9]{4}-[A-Z0-9]+$'
  );

-- Cek status publik: cari berdasarkan nomor registrasi, tanpa NIK/telepon/alamat/email.
create or replace function public.track_applicant(p_reg_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'regCode', a.reg_code,
    'status', a.status,
    'updatedAt', a.updated_at,
    'adminNote', a.applicant_data->>'adminNote',
    'personal', jsonb_build_object(
      'fullName', a.applicant_data#>>'{personal,fullName}',
      'nim', a.applicant_data#>>'{personal,nim}',
      'university', a.applicant_data#>>'{personal,university}'),
    'program', jsonb_build_object(
      'type', a.applicant_data#>>'{program,type}',
      'division1', a.applicant_data#>>'{program,division1}',
      'locationPref', a.applicant_data#>>'{program,locationPref}',
      'startDate', a.applicant_data#>>'{program,startDate}',
      'endDate', a.applicant_data#>>'{program,endDate}')
  )
  from public.applicants a
  where a.reg_code = p_reg_code;
$$;

revoke all on function public.track_applicant(text) from public;
grant execute on function public.track_applicant(text) to anon, authenticated;

commit;
