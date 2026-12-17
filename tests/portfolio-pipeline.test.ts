import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  attachImage,
  attachPoster,
  checkFileClaim,
  incomingPath,
  masterPath,
  prepareUpload,
  removeMedia,
} from "../lib/portfolio/pipeline";
import { PORTFOLIO } from "../lib/portfolio/config";
import { B, PROJECT, jpegWithExif, rig, stage } from "./helpers/portfolio-rig";

test("file claims are checked before anything is sent", () => {
  assert.equal(checkFileClaim(1000, "image/jpeg"), null);
  assert.equal(checkFileClaim(1000, "image/webp"), null);
  assert.equal(checkFileClaim(1000, "image/svg+xml"), "bad_type");
  assert.equal(checkFileClaim(1000, "application/pdf"), "bad_type");
  assert.equal(checkFileClaim(0, "image/png"), "invalid");
  assert.equal(checkFileClaim(-5, "image/png"), "invalid");
  assert.equal(checkFileClaim(Number.NaN, "image/png"), "invalid");
  assert.equal(checkFileClaim(PORTFOLIO.maxInputBytes + 1, "image/png"), "too_big");
  assert.equal(checkFileClaim(PORTFOLIO.maxInputBytes, "image/png"), null);
});

test("prepareUpload issues a link only for a real project, inside the closed holding folder", async () => {
  const r = rig();
  const ok = await prepareUpload(r.storage, r.db, { projectId: PROJECT, sizeBytes: 5000, declaredType: "image/png" });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.path, incomingPath(PROJECT, ok.uploadId));
    assert.ok(ok.path.startsWith(`${PORTFOLIO.incomingPrefix}/${PROJECT}/`));
    assert.deepEqual(r.calls.signed, [`${B}/${ok.path}`]);
  }
  const bad = [
    { projectId: "nope", sizeBytes: 5, declaredType: "image/png" },
    { projectId: PROJECT, sizeBytes: 5, declaredType: "text/html" },
    { projectId: PROJECT, sizeBytes: 99_999_999, declaredType: "image/png" },
    { projectId: "22222222-2222-4222-8222-222222222222", sizeBytes: 5, declaredType: "image/png" },
  ];
  for (const b of bad) assert.equal((await prepareUpload(r.storage, r.db, b)).ok, false);
  assert.equal(r.calls.signed.length, 1, "no extra links were issued for refused requests");
});

test("prepareUpload refuses a project that already holds the maximum number of pictures", async () => {
  const r = rig();
  for (let i = 0; i < PORTFOLIO.maxMediaPerProject; i++) {
    r.media.set(randomUUID(), { id: "x", kind: "image", publicPath: "p", videoUrl: null, projectId: PROJECT, sort: i });
  }
  const res = await prepareUpload(r.storage, r.db, { projectId: PROJECT, sizeBytes: 5, declaredType: "image/png" });
  assert.deepEqual(res, { ok: false, code: "too_many" });
});

test("the test picture really carries an orientation tag and hidden text", async () => {
  const input = await jpegWithExif(3000, 2000, 6);
  const meta = await sharp(input).metadata();
  assert.equal(meta.orientation, 6);
  assert.ok(input.includes(Buffer.from("SECRET-OWNER")));
});

test("a picture becomes a clean master: rotated, resized, no metadata, holding file deleted", async () => {
  const r = rig();
  // 3000 x 2000 stored sideways (orientation 6): upright it is 2000 x 3000, then limited to 2400 on the long side.
  const uploadId = stage(r, await jpegWithExif(3000, 2000, 6));
  const res = await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId, kind: "image", caption: "A", alt: "B" });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const path = masterPath(PROJECT, res.mediaId);
  const stored = r.files.get(r.key(B, path));
  assert.ok(stored, "master stored in the private bucket");
  const meta = await sharp(stored).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.height, 2400);
  assert.equal(meta.width, 1600);
  assert.equal(meta.exif, undefined, "no EXIF survives");
  assert.ok(!stored!.includes(Buffer.from("SECRET-OWNER")), "no hidden text survives");

  assert.equal(r.files.has(r.key(B, incomingPath(PROJECT, uploadId))), false, "holding file removed");
  const row = r.media.get(res.mediaId)!;
  assert.equal(row.publicPath, path);
  assert.equal(r.originals.get(res.mediaId), path);
});

test("small pictures are not enlarged", async () => {
  const r = rig();
  const uploadId = stage(r, await jpegWithExif(800, 600));
  const res = await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId, kind: "diagram", caption: null, alt: null });
  assert.equal(res.ok, true);
  if (res.ok) assert.deepEqual([res.width, res.height], [800, 600]);
});

test("files that are not JPEG, PNG or WebP are refused and removed", async () => {
  const r = rig();
  const cases: Array<[string, Buffer]> = [
    ["svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ["pdf", Buffer.from("%PDF-1.7\n1 0 obj\n")],
    ["html", Buffer.from("<html><body>hi</body></html>")],
    ["gif", Buffer.from("GIF89a\x01\x00\x01\x00")],
  ];
  for (const [name, data] of cases) {
    const uploadId = stage(r, data);
    const res = await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId, kind: "image", caption: null, alt: null });
    assert.deepEqual(res, { ok: false, code: "type" }, name);
    assert.equal(r.files.has(r.key(B, incomingPath(PROJECT, uploadId))), false, `${name}: holding file removed`);
  }
  assert.equal(r.media.size, 0);
});

test("a damaged picture and an oversized pixel count are refused", async () => {
  const r = rig();
  const good = await jpegWithExif(400, 300);
  const damaged = Buffer.concat([good.subarray(0, 300), Buffer.alloc(200, 7)]);
  let id = stage(r, damaged);
  const a = await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "image", caption: null, alt: null });
  assert.equal(a.ok, false);
  if (!a.ok) assert.equal(a.code, "corrupt");

  const huge = await sharp({ create: { width: 7000, height: 7000, channels: 3, background: "#000" } }).png({ compressionLevel: 9 }).toBuffer();
  id = stage(r, huge);
  const b = await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "image", caption: null, alt: null });
  assert.deepEqual(b, { ok: false, code: "too_many_pixels" });
  assert.equal(r.media.size, 0);
  assert.equal([...r.files.keys()].filter((k) => k.includes(PORTFOLIO.incomingPrefix)).length, 0);
});

test("a missing upload, an unknown project and a bad kind are refused", async () => {
  const r = rig();
  const never = randomUUID();
  assert.deepEqual(
    await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: never, kind: "image", caption: null, alt: null }),
    { ok: false, code: "not_found" },
  );
  const id = stage(r, await jpegWithExif(100, 100));
  assert.deepEqual(
    await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "video", caption: null, alt: null }),
    { ok: false, code: "invalid" },
  );
  assert.deepEqual(
    await attachImage(r.storage, r.db, { projectId: "bad", uploadId: id, kind: "image", caption: null, alt: null }),
    { ok: false, code: "invalid" },
  );
});

test("failures after the master is stored leave nothing behind", async () => {
  // storage refuses the master
  let r = rig({ failUpload: true });
  let id = stage(r, await jpegWithExif(200, 200));
  assert.deepEqual(
    await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "image", caption: null, alt: null }),
    { ok: false, code: "storage" },
  );
  assert.equal([...r.files.keys()].some((k) => k.includes(PORTFOLIO.incomingPrefix)), false);

  // the media row cannot be written
  r = rig();
  r.calls.failInsert = true;
  id = stage(r, await jpegWithExif(200, 200));
  assert.deepEqual(
    await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "image", caption: null, alt: null }),
    { ok: false, code: "database" },
  );
  assert.equal(r.files.size, 0, "master and holding file both removed");

  // the private-master record cannot be written
  r = rig();
  r.calls.failOriginal = true;
  id = stage(r, await jpegWithExif(200, 200));
  assert.deepEqual(
    await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "image", caption: null, alt: null }),
    { ok: false, code: "database" },
  );
  assert.equal(r.files.size, 0);
  assert.equal(r.media.size, 0, "the half-created media row was deleted");
});

test("a poster needs a video, and replacing it keeps the same key", async () => {
  const r = rig();
  let id = stage(r, await jpegWithExif(640, 360));
  assert.deepEqual(await attachPoster(r.storage, r.db, { projectId: PROJECT, uploadId: id }), { ok: false, code: "no_video" });
  assert.equal(r.files.size, 0, "holding file removed");

  const videoId = randomUUID();
  r.media.set(videoId, { id: videoId, kind: "video", publicPath: null, videoUrl: "https://youtu.be/dQw4w9WgXcQ", projectId: PROJECT, sort: 1 });

  id = stage(r, await jpegWithExif(640, 360));
  const first = await attachPoster(r.storage, r.db, { projectId: PROJECT, uploadId: id });
  assert.deepEqual(first, { ok: true, mediaId: videoId });
  assert.equal(r.media.get(videoId)!.publicPath, masterPath(PROJECT, videoId));
  assert.equal(r.originals.get(videoId), masterPath(PROJECT, videoId));

  id = stage(r, await jpegWithExif(1280, 720));
  const second = await attachPoster(r.storage, r.db, { projectId: PROJECT, uploadId: id });
  assert.deepEqual(second, { ok: true, mediaId: videoId });
  const meta = await sharp(r.files.get(r.key(B, masterPath(PROJECT, videoId)))!).metadata();
  assert.equal(meta.width, 1280, "the new poster replaced the old one");
});

test("removing a picture deletes the row first, then both files, and reports leftovers", async () => {
  const r = rig();
  const id = stage(r, await jpegWithExif(300, 200));
  const added = await attachImage(r.storage, r.db, { projectId: PROJECT, uploadId: id, kind: "image", caption: null, alt: null });
  assert.equal(added.ok, true);
  if (!added.ok) return;
  const k = masterPath(PROJECT, added.mediaId);
  r.files.set(r.key(PORTFOLIO.publicBucket, k), Buffer.from("public copy"));

  const gone = await removeMedia(r.storage, r.db, { projectId: PROJECT, mediaId: added.mediaId });
  assert.deepEqual(gone, { ok: true, leftovers: 0 });
  assert.equal(r.media.size, 0);
  assert.equal(r.files.size, 0);

  assert.deepEqual(await removeMedia(r.storage, r.db, { projectId: PROJECT, mediaId: added.mediaId }), { ok: false, code: "not_found" });
  assert.deepEqual(await removeMedia(r.storage, r.db, { projectId: PROJECT, mediaId: "bad" }), { ok: false, code: "invalid" });

  // a public copy that cannot be deleted is reported, not hidden
  const r2 = rig({ failRemovePublic: true });
  const id2 = stage(r2, await jpegWithExif(300, 200));
  const a2 = await attachImage(r2.storage, r2.db, { projectId: PROJECT, uploadId: id2, kind: "image", caption: null, alt: null });
  if (!a2.ok) return assert.fail("setup");
  r2.files.set(r2.key(PORTFOLIO.publicBucket, masterPath(PROJECT, a2.mediaId)), Buffer.from("x"));
  assert.deepEqual(await removeMedia(r2.storage, r2.db, { projectId: PROJECT, mediaId: a2.mediaId }), { ok: true, leftovers: 1 });
});
