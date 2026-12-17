/** Limits and names for the portfolio editor. Adjustable without a migration. */

export const PORTFOLIO = {
  privateBucket: "portfolio-private",
  publicBucket: "portfolio-public",
  /** Largest file the editor accepts. The bucket itself allows 25 MiB. */
  maxInputBytes: 12 * 1024 * 1024,
  maxInputPixels: 40_000_000,
  /** The private master: large and high quality, so it can be restamped later. */
  masterMaxDimension: 2400,
  masterQuality: 88,
  masterMaxBytes: 8 * 1024 * 1024,
  maxMediaPerProject: 30,
  /** Holding folder inside the private bucket, closed to everyone but the admin. */
  incomingPrefix: "_incoming",
} as const;

export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type UploadType = (typeof UPLOAD_TYPES)[number];

/** Kinds an admin can upload as a picture. A video is added from its link. */
export const IMAGE_KINDS = ["image", "diagram", "simulation"] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];

export const KIND_LABEL: Record<string, string> = {
  image: "Photo",
  diagram: "Diagram",
  simulation: "Simulation",
  video: "Video",
};

/** Consent bases the editor can set today. "order" arrives with the order system. */
export const CONSENT_BASES = ["own_work", "legacy_client_permission"] as const;
export type ConsentBasis = (typeof CONSENT_BASES)[number];

export const CONSENT_LABEL: Record<string, string> = {
  own_work: "My own work, no client involved",
  legacy_client_permission: "A past client agreed outside the platform",
  order: "Built through the platform (managed by the order system)",
};
