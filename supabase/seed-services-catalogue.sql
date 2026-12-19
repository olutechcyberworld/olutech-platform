-- Digital Lab service catalogue. Data only, no schema change.
-- Run once in the SQL editor of the project named "embedded and iot platform".
-- Safe to run twice: existing slugs are left untouched, so edits you make later
-- in the dashboard are never overwritten.
--
-- What it does
--   1. Adds the ten services of the Embedded Systems and IoT Service Catalogue.
--      The Services page groups them into four blocks by slug (see
--      lib/site/catalogue.ts), so the slugs below must not be renamed.
--   2. Switches off the four starter services from seed-services.sql, if they
--      exist. They are replaced by the catalogue. Requests that already point
--      at them keep their link (the row stays, only is_active changes).
--
-- No prices are set on purpose. A service with no price shows "The price
-- depends on the scope". To add one, set starting_price_minor in minor units
-- (kobo): 5000000 means NGN 50,000. delivery_days is left empty because the
-- catalogue says turnaround is quoted per milestone.

insert into public.services (slug, name, summary, description, delivery_days, sort_order)
values
  ('custom-microcontroller-firmware',
   'Custom microcontroller firmware',
   'Writing, structuring and optimising code for ESP32, ESP8266, Arduino and STM32 boards, using PlatformIO or the Arduino IDE.',
   'We need the target board model, the functions it must perform and any pinout constraints.',
   null, 10),
  ('sensor-integration-bus-configuration',
   'Sensor integration and bus configuration',
   'Setting up I2C, SPI and UART sensors, including power-monitoring modules (INA219, INA3221), AC and DC voltage and current sensing (ZMPT101B, ACS712), environmental sensors and displays.',
   'We need the exact list of sensor modules and the sampling and output format you want.',
   null, 20),
  ('iot-cloud-dashboard-setup',
   'IoT cloud and dashboard setup',
   'Connecting ESP32 and ESP8266 devices over Wi-Fi to MQTT, Blynk, ThingSpeak, Firebase or a custom web dashboard, for live monitoring and alerts.',
   'We need your preferred cloud platform and what should be logged or trigger an alert.',
   null, 30),
  ('circuit-schematics-pinout-diagrams',
   'Circuit schematics and pinout diagrams',
   'Clean wiring diagrams, block diagrams and system flowcharts, drawn in Draw.io, Fritzing or KiCad and ready to use in your project report or documentation.',
   'Delivered as high-resolution PNG, SVG or PDF files.',
   null, 40),
  ('bom-component-sourcing-guides',
   'Bill of materials and component sourcing guides',
   'Exact components that are available in Nigeria, with voltage and current ratings, a power budget and safer alternatives.',
   'Tailored to your project budget and to what the local market stocks.',
   null, 50),
  ('simulation-proof-of-concept',
   'Simulation and proof-of-concept modelling',
   'Testing logic and circuit behaviour in Proteus, Tinkercad or Wokwi before you buy hardware.',
   'Delivered with the simulation project files and verification screenshots or notes.',
   null, 60),
  ('guided-fault-isolation',
   'Guided fault isolation',
   'Live troubleshooting by WhatsApp or video call to find wiring errors, I2C address conflicts, floating pins, power supply drops and faulty modules, using a multimeter.',
   'Have your hardware powered down at the start and a digital multimeter ready.',
   null, 70),
  ('code-debugging-refactoring',
   'Code debugging and refactoring',
   'Fixing compiler errors, memory leaks, sensor calibration problems and unstable Wi-Fi or MQTT reconnect loops in code you already have.',
   'We need your current source code, the error logs and a photo or list of your wiring.',
   null, 80),
  ('prototyping-breadboard-perfboard-pcb',
   'Breadboard, perfboard and PCB prototyping',
   'Assembling, soldering and bench-testing working hardware prototypes for engineering projects, including academic ones, and for small business pilots.',
   'Hardware and component costs are quoted separately. Delivery is by courier or arranged pickup.',
   null, 90),
  ('project-walkthrough-support',
   'Project walkthrough and presentation support',
   'Concise technical documentation, wiring explanations and a walkthrough, so you understand your system and can explain it with confidence, including preparation for a viva or review if your institution asks for one.',
   'Delivered as a written technical guide or as a live remote walkthrough session.',
   null, 100)
on conflict (slug) do nothing;

update public.services
   set is_active = false
 where slug in ('hardware-firmware-build', 'iot-edge-ai',
                'project-documentation', 'diagrams-system-design')
   and is_active;

-- After running, the public Services page picks the change up within an hour
-- (it is cached for an hour), or at the next deployment.
