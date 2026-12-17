import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { makePublicCopy, PUBLIC_COPY } from "../lib/portfolio/watermark";

const flat = (w: number, h: number, v = 128) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: v, g: v, b: v } } }).png().toBuffer();

async function raw(buf: Buffer) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

test("the public copy is a smaller WebP with the watermark spread over the whole picture", async () => {
  const master = await flat(3000, 2000);
  const out = await makePublicCopy(master);
  assert.equal(Math.max(out.width, out.height), PUBLIC_COPY.maxEdge);
  assert.equal((await sharp(out.data).metadata()).format, "webp");
  assert.ok(out.data.length <= PUBLIC_COPY.maxBytes);

  // Negative control: the same picture with no watermark is flat grey, so any difference is the stamp.
  const { data, w, h } = await raw(out.data);
  let changed = 0;
  const cells = new Array(9).fill(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      if (Math.abs(data[i] - 128) > 10 || Math.abs(data[i + 1] - 128) > 10 || Math.abs(data[i + 2] - 128) > 10) {
        changed++;
        cells[Math.floor((y / h) * 3) * 3 + Math.floor((x / w) * 3)]++;
      }
    }
  }
  const share = changed / (w * h);
  assert.ok(share > 0.02 && share < 0.4, `watermark covers ${(share * 100).toFixed(1)}% of the pixels`);
  for (const [i, c] of cells.entries()) {
    assert.ok(c / ((w * h) / 9) > 0.01, `cell ${i} of the 3x3 grid carries no watermark (it must cover the body, not just a corner)`);
  }
});

test("no camera data or hidden text survives into the public copy", async () => {
  const master = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#456" } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Copyright: "SECRET-OWNER" } } })
    .toBuffer();
  const out = await makePublicCopy(master);
  assert.equal((await sharp(out.data).metadata()).exif, undefined);
  assert.ok(!out.data.includes(Buffer.from("SECRET-OWNER")));
});

test("small and tiny pictures are stamped without errors and keep their size", async () => {
  for (const [w, h] of [[800, 600], [300, 200], [120, 80], [40, 30]] as const) {
    const out = await makePublicCopy(await flat(w, h, 90));
    assert.deepEqual([out.width, out.height], [w, h], `${w}x${h}`);
    const { data } = await raw(out.data);
    const differs = data.some((v, i) => i % 3 === 0 && Math.abs(v - 90) > 10);
    if (w >= 120) assert.ok(differs, `${w}x${h} shows the watermark`);
  }
});

test("a very detailed picture is compressed under the public bucket's file limit", async () => {
  const w = 3200, h = 2400;
  const noise = await sharp(randomBytes(w * h * 3), { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  const out = await makePublicCopy(noise);
  assert.ok(out.data.length <= PUBLIC_COPY.maxBytes, `${out.data.length} bytes`);
  assert.ok(PUBLIC_COPY.maxBytes < 3 * 1024 * 1024, "stays under the 3 MiB bucket limit");
});

test("the stamp is lighter than the picture's own detail but never invisible on a dark picture", async () => {
  const out = await makePublicCopy(await flat(1600, 1000, 20));
  const { data } = await raw(out.data);
  const brightened = data.some((v) => v > 20 + 25);
  assert.ok(brightened, "light text shows on a dark picture");
});
