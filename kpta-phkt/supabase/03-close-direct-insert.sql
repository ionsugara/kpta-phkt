-- Tahap 2: jalankan setelah kode baru (yang memakai submit_application) sudah live.
-- Setelah ini pendaftar hanya bisa masuk lewat fungsi yang divalidasi dan dibatasi per IP.

drop policy if exists "Public can submit applications" on public.applicants;
revoke insert on public.applicants from anon;
