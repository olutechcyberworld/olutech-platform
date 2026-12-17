-- OPTIONAL sample portfolio entry, so you can see the portfolio pages before
-- the admin editor exists. Run in the SQL editor of the project named
-- "embedded and iot platform". Delete it before launch (last lines below).
--
-- After running, upload any small image (JPEG, PNG or WebP, under 3 MiB) in the
-- Supabase dashboard: Storage, bucket portfolio-public, to EXACTLY these paths
-- (create the folder by typing the path when you upload):
--     11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222221.webp
--     11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.webp
-- The first is the hero photo, the second a diagram. If your file is a PNG or
-- JPEG, change the extension in BOTH the upload and the two public_path values.
-- Pages are cached for up to an hour, so a new entry may take that long to show.
--
-- The sample is your own work, so no client consent is involved.

insert into public.projects
  (id, slug, title, problem_summary, outcome_summary, tags, consent_basis, is_published)
values
  ('11111111-1111-4111-8111-111111111111',
   'sample-sensor-node',
   'Sample project: low-power sensor node',
   'A remote sensor had to report readings for months on a small battery.',
   'The node sleeps between readings, wakes to measure and send, and reports on a dashboard. This entry is a sample used to check the layout.',
   array['ESP32', 'IoT', 'low power'],
   'own_work',
   true)
on conflict (slug) do nothing;

insert into public.project_media (id, project_id, kind, public_path, caption, alt_text, sort_order)
values
  ('22222222-2222-4222-8222-222222222221', '11111111-1111-4111-8111-111111111111',
   'image', '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222221.webp',
   null, 'Sample hero photo', 1),
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111',
   'diagram', '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.webp',
   'Simplified block diagram', 'Sample block diagram', 2)
on conflict (id) do nothing;

-- To remove the sample later (run by hand; the media rows go with the project):
--   delete from public.projects where id = '11111111-1111-4111-8111-111111111111';
--   Then delete the folder 11111111-1111-4111-8111-111111111111 in the portfolio-public bucket.
