#!/usr/bin/env node
// Pushes approved posts from queue/ into Buffer, which publishes them to
// Instagram, TikTok and YouTube Shorts at their publishAt time.
//
// Runs in GitHub Actions on every push to the social branch (see
// .github/workflows/social-sync.yml). No dependencies: Node 20+ only.
//
// Env:
//   BUFFER_API_KEY      required (GitHub secret)
//   BUFFER_API_URL      optional, default https://api.buffer.com (tests use a mock)
//   BUFFER_UPLOAD_URL   optional, default https://uploads.buffer.com
//   DRY_RUN=1           print what would happen, call nothing

import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, basename, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = process.env.BUFFER_API_URL || "https://api.buffer.com";
const UPLOAD = process.env.BUFFER_UPLOAD_URL || "https://uploads.buffer.com";
const KEY = process.env.BUFFER_API_KEY;
const DRY = process.env.DRY_RUN === "1";
const NOW = process.env.NOW ? new Date(process.env.NOW) : new Date();

const config = JSON.parse(readFileSync(join(ROOT, "config.json"), "utf8"));
const statePath = join(ROOT, "state", "published.json");
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { posts: {} };

// Which channel can take which kind of post.
const SUPPORTS = {
  instagram: ["reel", "image", "carousel"],
  tiktok: ["reel", "image", "carousel"],
  youtube: ["reel"],
  facebook: ["reel", "image", "carousel"],
  threads: ["reel", "image", "carousel"],
};

function log(...a) {
  console.log(...a);
}

function saveState() {
  if (DRY) return;
  writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
}

async function gql(query, variables = {}) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    throw new Error(`Buffer API ${res.status}: ${JSON.stringify(body.errors || body).slice(0, 800)}`);
  }
  return body.data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function uploadFile(orgId, file) {
  const bytes = readFileSync(join(ROOT, file));
  const b64 = (s) => Buffer.from(s).toString("base64");
  const res = await fetch(`${UPLOAD}/uploads`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Tus-Resumable": "1.0.0",
      "Content-Type": "application/offset+octet-stream",
      "Upload-Length": String(bytes.length),
      "Upload-Metadata": `filename ${b64(basename(file))},organizationId ${b64(orgId)}`,
    },
    body: bytes,
  });
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after") || 30);
    log(`  rate limited, waiting ${wait}s`);
    await sleep(wait * 1000);
    return uploadFile(orgId, file);
  }
  if (res.status !== 201 && res.status !== 200) {
    throw new Error(`Upload of ${file} failed: ${res.status} ${(await res.text()).slice(0, 400)}`);
  }
  const asset = await res.json();
  return waitReady(orgId, asset);
}

async function waitReady(orgId, asset) {
  let wait = 5000;
  let cur = asset;
  for (let i = 0; cur.status !== "ready"; i++) {
    if (cur.status === "failed") throw new Error(`Buffer could not process asset ${cur.id}`);
    if (i > 12) throw new Error(`Asset ${cur.id} still processing after several minutes`);
    await sleep(wait);
    wait = Math.min(wait * 2, 60000);
    const d = await gql(
      `query($input: AssetsInput!) { assets(input: $input) { edges { node { id status type } } } }`,
      { input: { organizationId: orgId, ids: [cur.id] } },
    );
    const node = d.assets.edges.map((e) => e.node).find((n) => n.id === cur.id);
    if (node) cur = { ...cur, ...node };
  }
  return cur.id;
}

function loadQueue() {
  const dir = join(ROOT, "queue");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), "utf8")) }))
    .sort((a, b) => new Date(a.publishAt) - new Date(b.publishAt));
}

export function validate(post) {
  const errs = [];
  if (!post.id) errs.push("missing id");
  if (!post.publishAt || isNaN(new Date(post.publishAt))) errs.push("bad publishAt");
  if (!["reel", "image", "carousel"].includes(post.kind)) errs.push(`bad kind ${post.kind}`);
  if (!Array.isArray(post.media) || post.media.length === 0) errs.push("no media");
  if (post.kind === "carousel" && post.media.length < 2) errs.push("carousel needs 2+ images");
  if (post.kind !== "carousel" && post.media.length !== 1) errs.push(`${post.kind} takes exactly 1 file`);
  for (const m of post.media || []) if (!existsSync(join(ROOT, m))) errs.push(`file not found: ${m}`);
  if ((post.hashtags || []).length > 5) errs.push("Instagram allows at most 5 hashtags");
  if (post.kind === "reel" && !post.youtubeTitle) errs.push("reel needs youtubeTitle");
  if (post.youtubeTitle && post.youtubeTitle.length > 100) errs.push("youtubeTitle over 100 chars");
  const text = buildText(post);
  if (text.length > 2200) errs.push(`caption ${text.length} chars, Instagram/TikTok max 2200`);
  for (const m of post.media || []) {
    const p = join(ROOT, m);
    if (existsSync(p) && statSync(p).size > 95 * 1024 * 1024) errs.push(`${m} over 95 MB (single-request upload limit)`);
  }
  return errs;
}

export function buildText(post) {
  return [post.caption, (post.hashtags || []).join(" ")].filter(Boolean).join("\n\n");
}

export function metadataFor(service, post) {
  switch (service) {
    case "instagram":
      return {
        instagram: {
          type: post.kind === "reel" ? "reel" : "post", // several images on a "post" make a carousel
          shouldShareToFeed: true,
          ...(post.firstComment ? { firstComment: post.firstComment } : {}),
        },
      };
    case "youtube":
      return {
        youtube: {
          title: post.youtubeTitle,
          categoryId: config.youtubeCategoryId || "26",
          type: "short",
          privacy: "public",
          madeForKids: false,
          notifySubscribers: true,
        },
      };
    case "tiktok":
      return post.kind === "reel" ? null : { tiktok: { title: (post.title || post.youtubeTitle || post.caption).slice(0, 90) } };
    default:
      return null;
  }
}

function assetsFor(post, ids) {
  if (post.kind === "reel") return [{ video: { id: ids[0], metadata: { thumbnailOffset: post.thumbnailOffsetMs ?? 0 } } }];
  return ids.map((id) => ({ image: { id } }));
}

async function createPost(service, channelId, post, ids) {
  const draft = config.mode !== "schedule";
  const input = {
    channelId,
    text: buildText(post),
    schedulingType: "automatic",
    mode: "customScheduled",
    dueAt: new Date(post.publishAt).toISOString(),
    needsApproval: false,
    saveToDraft: draft,
    aiAssisted: true,
    assets: assetsFor(post, ids),
  };
  const md = metadataFor(service, post);
  if (md) input.metadata = md;
  const d = await gql(
    `mutation($input: CreatePostInput!) {
      createPost(input: $input) {
        __typename
        ... on PostActionSuccess { post { id } }
        ... on MutationError { message }
      }
    }`,
    { input },
  );
  const r = d.createPost;
  if (r.message || !r.post) throw new Error(`${service}: ${r.message || r.__typename}`);
  return { id: r.post.id, draft };
}

function scheduledAhead(service) {
  let n = 0;
  for (const p of Object.values(state.posts)) {
    const c = p.channels?.[service];
    if (c && !c.draft && new Date(p.publishAt) > NOW) n++;
  }
  return n;
}

async function main() {
  const queue = loadQueue();
  let bad = 0;
  for (const p of queue) {
    const errs = validate(p);
    if (errs.length) {
      bad++;
      log(`✗ ${p.file}: ${errs.join("; ")}`);
    }
  }
  if (bad) throw new Error(`${bad} queue file(s) invalid, nothing sent`);
  log(`Queue OK: ${queue.length} posts. Mode: ${config.mode}.`);

  if (config.paused) {
    log("config.paused is true, nothing sent.");
    return;
  }
  if (!KEY && !DRY) throw new Error("BUFFER_API_KEY secret is not set");

  let orgId = config.organizationId;
  let channels = [];
  if (!DRY) {
    if (!orgId) {
      const d = await gql(`query { account { organizations { id } } }`);
      orgId = d.account.organizations[0].id;
    }
    const d = await gql(
      `query($input: ChannelsInput!) { channels(input: $input) { id service name } }`,
      { input: { organizationId: orgId } },
    );
    channels = d.channels;
    log(`Buffer channels: ${channels.map((c) => `${c.service} (${c.name})`).join(", ") || "none"}`);
  }

  const wanted = config.channels;
  const cap = config.maxScheduledPerChannel ?? 10;
  const minLeadMs = (config.minLeadMinutes ?? 15) * 60000;
  let sent = 0;

  for (const post of queue) {
    const entry = (state.posts[post.id] ||= { publishAt: post.publishAt, channels: {} });
    entry.publishAt = post.publishAt;
    const due = new Date(post.publishAt);
    const targets = (post.channels || wanted).filter((s) => wanted.includes(s) && SUPPORTS[s]?.includes(post.kind));

    for (const service of targets) {
      if (service.endsWith("_error")) continue;
      if (entry.channels[service] && !(entry.channels[service].draft && config.mode === "schedule")) continue;
      if (due - NOW < minLeadMs) {
        if (!entry.channels[service]) log(`- ${post.id} → ${service}: time has passed, skipped`);
        continue;
      }
      if (config.mode === "schedule" && scheduledAhead(service) >= cap) {
        log(`- ${post.id} → ${service}: ${cap} already queued, waits for the next run`);
        continue;
      }
      const channel = channels.find((c) => c.service === service);
      if (DRY) {
        log(`would send ${post.id} → ${service} at ${due.toISOString()} (${config.mode})`);
        continue;
      }
      if (!channel) {
        log(`- ${service} is not connected in Buffer, skipped`);
        continue;
      }
      if (!entry.assetIds || entry.assetsUploadedAt < Date.now() - 6 * 864e5) {
        log(`  uploading ${post.media.length} file(s) for ${post.id}`);
        entry.assetIds = [];
        for (const m of post.media) entry.assetIds.push(await uploadFile(orgId, m));
        entry.assetsUploadedAt = Date.now();
        saveState();
      }
      try {
        const r = await createPost(service, channel.id, post, entry.assetIds);
        const old = entry.channels[service];
        if (old?.draft && !r.draft) log(`  note: the earlier draft ${old.bufferPostId} for ${service} can be deleted in Buffer`);
        entry.channels[service] = { bufferPostId: r.id, draft: r.draft, at: new Date().toISOString() };
        delete entry.channels[service + "_error"];
        sent++;
        log(`✓ ${post.id} → ${service} ${r.draft ? "saved as draft" : "scheduled"} for ${due.toISOString()}`);
      } catch (e) {
        log(`✗ ${post.id} → ${service}: ${e.message}`);
        entry.channels[service + "_error"] = e.message;
        process.exitCode = 1;
      }
      saveState();
    }
  }
  log(`Done. ${sent} post(s) sent to Buffer.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
