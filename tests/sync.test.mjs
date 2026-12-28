// Runs buffer-sync.mjs against a fake Buffer API. `node --test tests/`
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function fakeBuffer() {
  const calls = { uploads: 0, posts: [] };
  let n = 0;
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/uploads") {
        calls.uploads++;
        assert.equal(req.headers["tus-resumable"], "1.0.0");
        assert.equal(Number(req.headers["upload-length"]), Buffer.concat(chunks).length);
        res.statusCode = 201;
        return res.end(JSON.stringify({ id: `asset${++n}`, status: "ready" }));
      }
      const { query, variables } = JSON.parse(Buffer.concat(chunks).toString());
      if (query.includes("organizations")) return res.end(JSON.stringify({ data: { account: { organizations: [{ id: "org1" }] } } }));
      if (query.includes("channels"))
        return res.end(JSON.stringify({ data: { channels: [
          { id: "ig1", service: "instagram", name: "arovenna" },
          { id: "tt1", service: "tiktok", name: "arovenna" },
          { id: "yt1", service: "youtube", name: "Arovenna" },
        ] } }));
      if (query.includes("createPost")) {
        calls.posts.push(variables.input);
        return res.end(JSON.stringify({ data: { createPost: { __typename: "PostActionSuccess", post: { id: `p${calls.posts.length}` } } } }));
      }
      res.statusCode = 400;
      res.end(JSON.stringify({ errors: [{ message: "unknown" }] }));
    });
  });
  return { server, calls };
}

function run(dir, port, env = {}) {
  return new Promise((resolve) =>
    execFile("node", [join(dir, "scripts/buffer-sync.mjs")], {
      env: { ...process.env, BUFFER_API_KEY: "k", BUFFER_API_URL: `http://127.0.0.1:${port}`, BUFFER_UPLOAD_URL: `http://127.0.0.1:${port}`, NOW: "2026-12-28T18:30:00Z", ...env },
    }, (err, stdout, stderr) => resolve({ code: err?.code ?? 0, out: stdout + stderr })),
  );
}

test("drafts, then scheduling with the 10-per-channel cap, without duplicates", async () => {
  const dir = mkdtempSync(join(tmpdir(), "social-"));
  for (const p of ["scripts", "queue", "media", "state", "config.json"]) cpSync(join(ROOT, p), join(dir, p), { recursive: true });
  writeFileSync(join(dir, "state/published.json"), JSON.stringify({ posts: {} }));
  const { server, calls } = fakeBuffer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  try {
    let r = await run(dir, port);
    assert.equal(r.code, 0, r.out);
    const drafts = calls.posts.length;
    assert.ok(drafts > 20);
    assert.ok(calls.posts.every((p) => p.saveToDraft === true));
    const reel = calls.posts.find((p) => p.metadata?.youtube);
    assert.equal(reel.metadata.youtube.type, "short");
    const carousel = calls.posts.find((p) => p.metadata?.instagram && p.assets.length > 1);
    assert.equal(carousel.assets.length, 6);

    // Second run in draft mode sends nothing new.
    r = await run(dir, port);
    assert.equal(calls.posts.length, drafts, r.out);

    // Switch to schedule: at most 10 per channel go out.
    const cfg = JSON.parse(readFileSync(join(dir, "config.json")));
    writeFileSync(join(dir, "config.json"), JSON.stringify({ ...cfg, mode: "schedule" }));
    r = await run(dir, port);
    assert.equal(r.code, 0, r.out);
    const scheduled = calls.posts.slice(drafts);
    assert.ok(scheduled.every((p) => p.saveToDraft === false));
    for (const ch of ["ig1", "tt1", "yt1"]) assert.ok(scheduled.filter((p) => p.channelId === ch).length <= 10);
    assert.equal(scheduled.filter((p) => p.channelId === "ig1").length, 10);
    const uploadsBefore = calls.uploads;

    // A week later the earlier posts have gone out, so the rest are topped up.
    r = await run(dir, port, { NOW: "2027-01-06T00:00:00Z" });
    const later = calls.posts.slice(drafts + scheduled.length);
    assert.ok(later.length > 0, r.out);
    assert.equal(calls.uploads, uploadsBefore, "each file is uploaded once");
    assert.equal(uploadsBefore, 18);
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
