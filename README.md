# Arovenna social autopilot

This branch (`social`) runs Arovenna's Instagram, TikTok and YouTube Shorts.
It holds no app code, and Vercel is told not to build it (`vercel.json`).

## How it works

```
 Claude (weekly)                GitHub (this branch)              Buffer (free plan)        Platforms
 makes next week's posts  ──►   PR "Posts for Jan 16-22"   
 from studio/ templates         Derick merges = approved  ──►    scheduled posts    ──►   Instagram
                                Action uploads + schedules        publishes on time         TikTok
                                state/published.json updated                                YouTube Shorts
```

1. **Making content.** Every week a scheduled Claude session renders the next
   seven posts with the templates in `studio/` (the same pipeline that made the
   first 15), writes a `queue/*.json` file for each, and opens a pull request
   into `social` with previews.
2. **Approving.** Nothing is public until Derick merges that PR. Merging is the
   approval. To change a caption, edit it in the PR or ask Claude in the thread.
3. **Scheduling.** The merge starts `.github/workflows/social-sync.yml`, which
   runs `scripts/buffer-sync.mjs`: it uploads each file to Buffer once and
   creates one post per platform at its `publishAt` time. Buffer publishes it.
4. **Record.** The Action commits `state/published.json`, so nothing is ever
   sent twice.

## Switches (`config.json`)

| Key | Meaning |
|---|---|
| `mode` | `draft` puts posts in Buffer as drafts only (nothing goes public). `schedule` schedules them for real. Starts as `draft` for the first test. |
| `paused` | `true` stops all sending. |
| `channels` | Which Buffer channels to use: `instagram`, `tiktok`, `youtube` (also `facebook`, `threads` if added). |
| `maxScheduledPerChannel` | Buffer's free plan holds 10 scheduled posts per channel. The rest wait for the next run. |

## One post (`queue/2027-01-03-08-pov-january-3rd.json`)

```json
{
  "id": "08-pov-january-3rd",
  "publishAt": "2027-01-03T18:00:00-07:00",
  "kind": "reel",                       // reel | image | carousel
  "media": ["media/08-reel-13s-pov-january-3rd.mp4"],
  "caption": "POV: it's January 3rd ...",
  "hashtags": ["#pov", "#relatable", "#newyearsresolution", "#2027goals", "#selfimprovement"],
  "youtubeTitle": "POV: it's January 3rd #shorts"
}
```

Reels go to all three platforms. Stills and carousels go to Instagram and
TikTok (YouTube Shorts takes video only). Add `"channels": ["instagram"]` to
limit one post.

## Setup (once)

1. Create a free Buffer account and connect the Instagram business or creator
   account, the TikTok business account and the YouTube channel.
2. Buffer → Settings → API (https://publish.buffer.com/settings/api): create a key.
3. GitHub → this repo → Settings → Secrets and variables → Actions → New
   repository secret: name `BUFFER_API_KEY`, value the key.
4. Run the workflow once (push to `social`). Check the drafts in Buffer, then
   set `"mode": "schedule"`.

## Checks

`node --test tests/` runs the publisher against a fake Buffer (no network).
`DRY_RUN=1 node scripts/buffer-sync.mjs` lists what would be sent.

## Costs

Buffer free plan $0 (3 channels, 10 queued per channel). GitHub Actions $0
(public repo). Content is made in Claude sessions on the existing plan. No
paid AI or video service is used.
