/**
 * Extracts the 11-character video id from a YouTube address. Only addresses on
 * youtube.com, www.youtube.com, m.youtube.com, youtube-nocookie.com and
 * youtu.be are accepted; anything else returns null. The embed address is
 * always built by our own code from the id, never from the stored text.
 */
const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "youtu.be",
]);

export function parseYouTubeId(input: string | null | undefined): string | null {
  if (!input) return null;
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname.toLowerCase())) return null;

  let id: string | null = null;
  if (u.hostname.toLowerCase() === "youtu.be") {
    id = u.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (u.pathname === "/watch") {
    id = u.searchParams.get("v");
  } else {
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/);
    id = m ? m[1] : null;
  }
  return id && ID.test(id) ? id : null;
}

export function youTubeEmbedUrl(id: string): string | null {
  if (!ID.test(id)) return null;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`;
}
