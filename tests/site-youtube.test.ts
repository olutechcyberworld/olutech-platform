import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeId, youTubeEmbedUrl } from "../lib/site/youtube";
import { publicMediaUrl } from "../lib/site/media";

const ID = "dQw4w9WgXcQ";

test("accepts the usual YouTube address shapes", () => {
  for (const u of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=10s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `  https://youtu.be/${ID}  `,
  ]) {
    assert.equal(parseYouTubeId(u), ID, u);
  }
});

test("rejects other hosts, other schemes and malformed ids", () => {
  for (const u of [
    null,
    undefined,
    "",
    "not a url",
    `http://www.youtube.com/watch?v=${ID}`,
    `https://evil.example/watch?v=${ID}`,
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=short`,
    `https://www.youtube.com/watch?v=${ID}x`,
    `https://www.youtube.com/watch`,
    `https://www.youtube.com/playlist?list=PL123`,
    `javascript:alert(1)`,
    `https://youtu.be/<script>alert(1)</script>`,
  ]) {
    assert.equal(parseYouTubeId(u as string), null, String(u));
  }
});

test("the embed address is built only from a valid id", () => {
  assert.equal(
    youTubeEmbedUrl(ID),
    `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1&rel=0&modestbranding=1`,
  );
  assert.equal(youTubeEmbedUrl("x"), null);
  assert.equal(youTubeEmbedUrl(`${ID}"><script>`), null);
});

test("public media addresses are built per segment and refuse odd paths", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://proj.supabase.co/";
  assert.equal(
    publicMediaUrl("11111111-1111-4111-8111-111111111111/a b.webp"),
    "https://proj.supabase.co/storage/v1/object/public/portfolio-public/11111111-1111-4111-8111-111111111111/a%20b.webp",
  );
  assert.equal(publicMediaUrl("../secret.png"), null);
  assert.equal(publicMediaUrl("/abs.png"), null);
  assert.equal(publicMediaUrl(null), null);
  assert.equal(publicMediaUrl(""), null);
});
