/**
 * The Digital Lab service catalogue, as approved in the Embedded Systems and IoT
 * Service Catalogue. It has two jobs:
 *   1. it groups the services in the database for the Services page (the
 *      database stays the source of names, prices and delivery times), and
 *   2. it is the fallback the page shows when the database cannot be reached.
 * The slugs here must match supabase/seed-services-catalogue.sql
 * (tests/site-catalogue.test.ts checks that).
 *
 * Wording differs from the catalogue in three places, on purpose: the public
 * wording rules say "individuals and groups", keep institution wording
 * conditional, and say "stand behind" rather than "defend".
 */

export type GroupKey = "firmware" | "circuits" | "debugging" | "prototyping";
export type IconName = "firmware" | "circuits" | "debugging" | "prototyping";

export type CatalogueService = {
  slug: string;
  name: string;
  summary: string;
  /** One plain sentence from the catalogue's key notes: what we need, or how it is delivered. */
  note: string;
};

export type CatalogueGroup = {
  key: GroupKey;
  title: string;
  /** Short name used on the orbit around the hub. */
  short: string;
  /** "Remote" or "Hybrid", shown on the orbit and on the card. */
  mode: "Remote" | "Hybrid";
  modeLine: string;
  lead: string;
  description: string;
  bestFor: string;
  services: CatalogueService[];
};

export const CATALOGUE: CatalogueGroup[] = [
  {
    key: "firmware",
    title: "Firmware and embedded coding",
    short: "Firmware",
    mode: "Remote",
    modeLine: "Delivered remotely by email or WhatsApp",
    lead: "Code that runs on your board.",
    description:
      "Firmware for ESP32, ESP8266, Arduino and STM32 boards, the sensors and displays wired to them, and the cloud dashboards they report to.",
    bestFor: "Makers, startups, small businesses and anyone with a board to bring to life",
    services: [
      {
        slug: "custom-microcontroller-firmware",
        name: "Custom microcontroller firmware",
        summary:
          "Writing, structuring and optimising code for ESP32, ESP8266, Arduino and STM32 boards, using PlatformIO or the Arduino IDE.",
        note: "We need the target board model, the functions it must perform and any pinout constraints.",
      },
      {
        slug: "sensor-integration-bus-configuration",
        name: "Sensor integration and bus configuration",
        summary:
          "Setting up I2C, SPI and UART sensors, including power-monitoring modules (INA219, INA3221), AC and DC voltage and current sensing (ZMPT101B, ACS712), environmental sensors and displays.",
        note: "We need the exact list of sensor modules and the sampling and output format you want.",
      },
      {
        slug: "iot-cloud-dashboard-setup",
        name: "IoT cloud and dashboard setup",
        summary:
          "Connecting ESP32 and ESP8266 devices over Wi-Fi to MQTT, Blynk, ThingSpeak, Firebase or a custom web dashboard, for live monitoring and alerts.",
        note: "We need your preferred cloud platform and what should be logged or trigger an alert.",
      },
    ],
  },
  {
    key: "circuits",
    title: "Circuits, schematics and documentation",
    short: "Circuits",
    mode: "Remote",
    modeLine: "Delivered remotely by email or WhatsApp",
    lead: "Drawings and parts lists you can build from.",
    description:
      "Wiring diagrams, parts lists with locally available components, and simulations that test your logic before you spend money on hardware.",
    bestFor: "Anyone who needs clear drawings, a shopping list or a proof of concept first",
    services: [
      {
        slug: "circuit-schematics-pinout-diagrams",
        name: "Circuit schematics and pinout diagrams",
        summary:
          "Clean wiring diagrams, block diagrams and system flowcharts, drawn in Draw.io, Fritzing or KiCad and ready to use in your project report or documentation.",
        note: "Delivered as high-resolution PNG, SVG or PDF files.",
      },
      {
        slug: "bom-component-sourcing-guides",
        name: "Bill of materials and component sourcing guides",
        summary:
          "Exact components that are available in Nigeria, with voltage and current ratings, a power budget and safer alternatives.",
        note: "Tailored to your project budget and to what the local market stocks.",
      },
      {
        slug: "simulation-proof-of-concept",
        name: "Simulation and proof-of-concept modelling",
        summary:
          "Testing logic and circuit behaviour in Proteus, Tinkercad or Wokwi before you buy hardware.",
        note: "Delivered with the simulation project files and verification screenshots or notes.",
      },
    ],
  },
  {
    key: "debugging",
    title: "Debugging and troubleshooting",
    short: "Debugging",
    mode: "Remote",
    modeLine: "Delivered remotely by email or WhatsApp",
    lead: "Find the fault, fix the code.",
    description:
      "Live help to track down wiring and power faults with a multimeter, and a fresh pair of eyes on code that crashes, drifts or keeps dropping its connection.",
    bestFor: "Builds that almost work and need someone to find what is wrong",
    services: [
      {
        slug: "guided-fault-isolation",
        name: "Guided fault isolation",
        summary:
          "Live troubleshooting by WhatsApp or video call to find wiring errors, I2C address conflicts, floating pins, power supply drops and faulty modules, using a multimeter.",
        note: "Have your hardware powered down at the start and a digital multimeter ready.",
      },
      {
        slug: "code-debugging-refactoring",
        name: "Code debugging and refactoring",
        summary:
          "Fixing compiler errors, memory leaks, sensor calibration problems and unstable Wi-Fi or MQTT reconnect loops in code you already have.",
        note: "We need your current source code, the error logs and a photo or list of your wiring.",
      },
    ],
  },
  {
    key: "prototyping",
    title: "Prototyping and custom builds",
    short: "Prototyping",
    mode: "Hybrid",
    modeLine: "Built in milestones, sent by courier or collected",
    lead: "Working hardware, bench tested.",
    description:
      "Breadboard, perfboard and PCB prototypes assembled and tested on the bench, and a walkthrough that makes sure you understand what you are holding.",
    bestFor: "Engineering projects, including academic ones, and small business pilots",
    services: [
      {
        slug: "prototyping-breadboard-perfboard-pcb",
        name: "Breadboard, perfboard and PCB prototyping",
        summary:
          "Assembling, soldering and bench-testing working hardware prototypes for engineering projects, including academic ones, and for small business pilots.",
        note: "Hardware and component costs are quoted separately. Delivery is by courier or arranged pickup.",
      },
      {
        slug: "project-walkthrough-support",
        name: "Project walkthrough and presentation support",
        summary:
          "Concise technical documentation, wiring explanations and a walkthrough, so you understand your system and can explain it with confidence, including preparation for a viva or review if your institution asks for one.",
        note: "Delivered as a written technical guide or as a live remote walkthrough session.",
      },
    ],
  },
];

export const GROUP_BY_KEY: Record<GroupKey, CatalogueGroup> = Object.fromEntries(
  CATALOGUE.map((g) => [g.key, g]),
) as Record<GroupKey, CatalogueGroup>;

export const ALL_CATALOGUE_SERVICES: CatalogueService[] = CATALOGUE.flatMap((g) => g.services);

/** Which group a service slug belongs to, or null for a service outside the catalogue. */
export function groupOfSlug(slug: string): GroupKey | null {
  for (const g of CATALOGUE) if (g.services.some((s) => s.slug === slug)) return g.key;
  return null;
}

/**
 * The "pick the job" list on the home page. Each line points at one service,
 * so the request form opens already set to it.
 */
export const FINDER_JOBS: { label: string; slug: string }[] = [
  { label: "Build an IoT or embedded system", slug: "custom-microcontroller-firmware" },
  { label: "Add sensors or a display to my board", slug: "sensor-integration-bus-configuration" },
  { label: "Send my device data to a dashboard", slug: "iot-cloud-dashboard-setup" },
  { label: "Draw the wiring for my project", slug: "circuit-schematics-pinout-diagrams" },
  { label: "Choose parts I can buy locally", slug: "bom-component-sourcing-guides" },
  { label: "Test my idea before buying hardware", slug: "simulation-proof-of-concept" },
  { label: "My circuit is not working", slug: "guided-fault-isolation" },
  { label: "My code crashes or keeps disconnecting", slug: "code-debugging-refactoring" },
  { label: "Have a prototype built for me", slug: "prototyping-breadboard-perfboard-pcb" },
  { label: "Understand and present my project", slug: "project-walkthrough-support" },
];
