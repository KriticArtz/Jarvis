# Weekly content run (for the scheduled Claude session)

Runs every Thursday. Makes the posts for the next Friday to Thursday.

1. Check out the `social` branch. Read `PLAN.md` for this week's phase and
   `state/published.json` for what has already gone out.
2. If the Buffer connector is available, read last week's post metrics
   (views, saves, shares, comments). Make more of the formats that did best and
   drop the weakest. Note the numbers in the PR description.
3. Write 7 posts (4 short reels, 1 long reel, 2 stills or carousels) using the
   formats and rules in `PLAN.md`. Copy the closest existing page in `studio/`
   (`v11.html` to `v15.html` short reels, `L1.html` to `L3.html` long reels,
   `s16.html` to `s20.html` stills, `n1.html` to `n5.html` feed posts) and
   change the words and scenes.
4. Render:
   - Voice: Kokoro from GitHub release thewh1teagle/kokoro-onnx
     `model-files-v1.0` into `/tmp/tts/` (kokoro.onnx, voices.bin), copy
     `deep.npy` to `/tmp/ttsw/`, scripts in `voiceover-scripts/`, `vo.py` or
     `vo_seq.py`, then `vofx.sh`. Spell the name as in `kvoice.py`.
     If Derick has uploaded ElevenLabs MP3s for a post, use those instead.
   - Video and stills: `node cap.js page.html out` (Playwright, 1080x1920 for
     reels, 1080x1350 for stills), SFX from `sfx.py`.
   - Check 3 stills from each video before encoding once.
5. Put files in `media/`, one `queue/YYYY-MM-DD-NN-slug.json` per post at
   18:00 -07:00, run `node --test tests/` and `DRY_RUN=1 node scripts/buffer-sync.mjs`.
6. Open a PR into `social` titled "Posts for <dates>", with a contact sheet
   image of all 7 and each caption in the description. Do not merge it: Derick's
   merge is the approval.
