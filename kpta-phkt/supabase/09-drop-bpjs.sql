-- Berkas BPJS/asuransi tidak lagi diwajibkan: submit_application hanya meminta 4 dokumen.
do $$
declare
  v_def text := pg_get_functiondef('public.submit_application(jsonb)'::regprocedure);
  v_new text;
begin
  v_new := replace(v_def, ', ''ktmKtp'', ''bpjs'']', ', ''ktmKtp'']');
  if v_new = v_def then
    raise exception 'pola dokumen tidak ditemukan';
  end if;
  execute v_new;
end
$$;
