import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { masterPath } from "../lib/portfolio/pipeline";
import { completePublish, deleteProjectFully, planPublish, syncOne, unpublish } from "../lib/portfolio/publish";
import { PORTFOLIO } from "../lib/portfolio/config";
import { B, PROJECT, PUB, jpegWithExif, rig, type Rig } from "./helpers/portfolio-rig";

/** A finished picture: a private master and its row, as the upload step leaves them. */
async function addPicture(r: Rig, kind = "image"): Promise<string> {
  const id = randomUUID();
  const master = await sharp(await jpegWithExif(1200, 800)).webp().toBuffer();
  r.files.set(r.key(B, masterPath(PROJECT, id)), master);
  r.media.set(id, { id, kind, publicPath: masterPath(PROJECT, id), videoUrl: null, projectId: PROJECT, sort: r.media.size + 1 });
  return id;
}

test("planning needs something to show, a real project, and rebuild needs a published one", async () => {
  const r = rig();
  assert.deepEqual(await planPublish(r.db, { projectId: PROJECT, mode: "publish" }), { ok: false, code: "nothing_to_show" });
  const a = await addPicture(r);
  const b = await addPicture(r);
  assert.deepEqual(await planPublish(r.db, { projectId: PROJECT, mode: "publish" }), { ok: true, slug: "sample", isPublished: false, mediaIds: [a, b] });
  assert.deepEqual(await planPublish(r.db, { projectId: PROJECT, mode: "rebuild" }), { ok: false, code: "invalid" });
  assert.deepEqual(await planPublish(r.db, { projectId: "nope", mode: "publish" }), { ok: false, code: "invalid" });
  assert.deepEqual(await planPublish(r.db, { projectId: randomUUID(), mode: "publish" }), { ok: false, code: "not_found" });
});

test("a video with no poster still counts as something to show", async () => {
  const r = rig();
  const id = randomUUID();
  r.media.set(id, { id, kind: "video", publicPath: null, videoUrl: "https://youtu.be/dQw4w9WgXcQ", projectId: PROJECT, sort: 1 });
  const plan = await planPublish(r.db, { projectId: PROJECT, mode: "publish" });
  assert.deepEqual(plan, { ok: true, slug: "sample", isPublished: false, mediaIds: [] });
});

test("syncOne writes a watermarked public copy under the same key and leaves the master untouched", async () => {
  const r = rig();
  const id = await addPicture(r);
  const key = masterPath(PROJECT, id);
  const masterBefore = Buffer.from(r.files.get(r.key(B, key))!);

  const res = await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: id });
  assert.equal(res.ok, true);
  const pub = r.files.get(r.key(PUB, key));
  assert.ok(pub, "public copy exists");
  assert.equal((await sharp(pub).metadata()).format, "webp");
  assert.ok(pub.length < 3 * 1024 * 1024);
  assert.deepEqual(r.files.get(r.key(B, key)), masterBefore, "the private master is unchanged");

  // The copy is not just the master resized: the stamp changed it.
  const plain = await sharp(masterBefore).resize({ width: 1200 }).webp({ quality: 80 }).toBuffer();
  assert.notDeepEqual(pub, plain);

  // Running it again (a rebuild) replaces the copy instead of failing.
  assert.equal((await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: id })).ok, true);
});

test("syncOne refuses rows that are not this project's own picture, and reports missing or failing storage", async () => {
  const r = rig();
  const id = await addPicture(r);
  assert.deepEqual(await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: randomUUID() }), { ok: false, code: "not_found" });
  assert.deepEqual(await syncOne(r.storage, r.db, { projectId: "x", mediaId: id }), { ok: false, code: "invalid" });

  // a row whose stored key points somewhere else is not trusted
  r.media.get(id)!.publicPath = `${PROJECT}/${randomUUID()}.webp`;
  assert.deepEqual(await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: id }), { ok: false, code: "not_found" });
  r.media.get(id)!.publicPath = masterPath(PROJECT, id);

  r.files.delete(r.key(B, masterPath(PROJECT, id)));
  assert.deepEqual(await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: id }), { ok: false, code: "missing_master" });

  const r2 = rig({ failUpload: true });
  const id2 = await addPicture(r2);
  assert.deepEqual(await syncOne(r2.storage, r2.db, { projectId: PROJECT, mediaId: id2 }), { ok: false, code: "storage" });
});

test("publishing switches the project on only after every public copy exists", async () => {
  const r = rig();
  const a = await addPicture(r);
  const b = await addPicture(r);
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  // b has no public copy yet
  assert.deepEqual(await completePublish(r.storage, r.db, { projectId: PROJECT, mode: "publish" }), { ok: false, code: "not_synced" });
  assert.equal(r.project.isPublished, false, "still a draft");

  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: b });
  assert.deepEqual(await completePublish(r.storage, r.db, { projectId: PROJECT, mode: "publish" }), { ok: true, slug: "sample" });
  assert.equal(r.project.isPublished, true);
});

test("the database's consent gate can refuse, and the project stays a draft", async () => {
  const r = rig();
  const a = await addPicture(r);
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  r.calls.setPublished = "refused";
  assert.deepEqual(await completePublish(r.storage, r.db, { projectId: PROJECT, mode: "publish" }), { ok: false, code: "refused" });
  r.calls.setPublished = "error";
  assert.deepEqual(await completePublish(r.storage, r.db, { projectId: PROJECT, mode: "publish" }), { ok: false, code: "database" });
  assert.equal(r.project.isPublished, false);
});

test("a rebuild never changes the published flag", async () => {
  const r = rig();
  const a = await addPicture(r);
  r.project.isPublished = true;
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  r.order.length = 0;
  assert.deepEqual(await completePublish(r.storage, r.db, { projectId: PROJECT, mode: "rebuild" }), { ok: true, slug: "sample" });
  assert.ok(!r.order.some((o) => o.startsWith("db:")), "no database change during a rebuild");
});

test("withdrawing switches the project off BEFORE any public file is deleted", async () => {
  const r = rig();
  const a = await addPicture(r);
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  r.files.set(r.key(PUB, `${PROJECT}/stray-file.webp`), Buffer.from("stray"));
  await completePublish(r.storage, r.db, { projectId: PROJECT, mode: "publish" });
  r.order.length = 0;

  const res = await unpublish(r.storage, r.db, { projectId: PROJECT });
  assert.deepEqual(res, { ok: true, leftovers: 0 });
  assert.equal(r.project.isPublished, false);
  assert.equal(r.order[0], "db:published=false");
  assert.ok(r.order.slice(1).every((o) => o.startsWith("remove:")), JSON.stringify(r.order));
  assert.equal([...r.files.keys()].filter((k) => k.startsWith(`${PUB}/`)).length, 0, "known and stray public files are gone");
  assert.ok(r.files.has(r.key(B, masterPath(PROJECT, a))), "the private master stays");
});

test("if the project cannot be switched off, no public file is deleted", async () => {
  const r = rig();
  const a = await addPicture(r);
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  r.project.isPublished = true;
  r.calls.setPublished = "error";
  assert.deepEqual(await unpublish(r.storage, r.db, { projectId: PROJECT }), { ok: false, code: "database" });
  assert.ok(r.files.has(r.key(PUB, masterPath(PROJECT, a))), "the project is still live, so its pictures stay");
});

test("a public copy that cannot be deleted is reported, not hidden", async () => {
  const r = rig({ failRemovePublic: true });
  const a = await addPicture(r);
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  r.project.isPublished = true;
  const res = await unpublish(r.storage, r.db, { projectId: PROJECT });
  assert.deepEqual(res, { ok: true, leftovers: 1 });
  assert.equal(r.project.isPublished, false, "hidden even though the file remains");
});

test("deleting needs a draft, removes the rows first, then every stored file", async () => {
  const r = rig();
  const a = await addPicture(r);
  await syncOne(r.storage, r.db, { projectId: PROJECT, mediaId: a });
  r.files.set(r.key(B, `${PORTFOLIO.incomingPrefix}/${PROJECT}/half-done`), Buffer.from("x"));

  r.project.isPublished = true;
  assert.deepEqual(await deleteProjectFully(r.storage, r.db, { projectId: PROJECT }), { ok: false, code: "published" });
  assert.equal(r.project.deleted, false);

  r.project.isPublished = false;
  r.order.length = 0;
  assert.deepEqual(await deleteProjectFully(r.storage, r.db, { projectId: PROJECT }), { ok: true, leftovers: 0 });
  assert.equal(r.order[0], "db:deleteProject", "the row goes first");
  assert.equal(r.files.size, 0, "masters, public copies and holding files are all gone");
  assert.deepEqual(await deleteProjectFully(r.storage, r.db, { projectId: PROJECT }), { ok: false, code: "not_found" });
});

test("files that cannot be deleted after a project delete are counted", async () => {
  const r = rig({ failRemoveAll: true });
  await addPicture(r);
  const res = await deleteProjectFully(r.storage, r.db, { projectId: PROJECT });
  assert.equal(res.ok, true);
  if (res.ok) assert.ok(res.leftovers >= 1);
});
