-- Storage API memakai INSERT ... RETURNING, jadi anon harus bisa "melihat" baris
-- yang baru dibuat di transaksi yang sama. Baris lama tidak terlihat oleh anon.
create policy "berkas anon returning" on storage.objects
  for select to anon
  using (bucket_id = 'berkas' and created_at = now());
