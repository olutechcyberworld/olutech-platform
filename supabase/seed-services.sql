-- Starter services for the public Services page. Data only, no schema change.
-- Run once in the SQL editor of the project named "embedded and iot platform".
-- Safe to run twice: existing slugs are left untouched, so edits you make
-- later in the dashboard are never overwritten.
--
-- No prices are set on purpose. A service with no price shows
-- "The price depends on the scope" on the site. To add one, set
-- starting_price_minor in minor units (kobo): 5000000 means NGN 50,000.

insert into public.services (slug, name, summary, delivery_days, sort_order)
values
  ('hardware-firmware-build',
   'Hardware and firmware builds',
   'ESP32 and other microcontroller projects, from sensors and actuators to displays, connectivity and the firmware that ties them together.',
   null, 10),
  ('iot-edge-ai',
   'IoT and edge AI',
   'Devices that report to dashboards and the cloud, and systems that make decisions on the device itself.',
   null, 20),
  ('project-documentation',
   'Project documentation',
   'Technical documentation for your project, including report chapters on design, implementation and results where your institution requires them.',
   null, 30),
  ('diagrams-system-design',
   'Diagrams and system design',
   'Block diagrams, circuit and architecture drawings and flowcharts that show how the system fits together.',
   null, 40)
on conflict (slug) do nothing;
