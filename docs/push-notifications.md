# Push notifications

Reminders, today's next step, task nudges and the evening check-in, on the
phone app (iOS / Android) and in browsers (Windows, Mac, Android, and iPhone
when Arovenna is added to the Home Screen). Both transports are free:

| Where | Transport | Needs |
|---|---|---|
| Phone app | Expo push service → APNs / FCM | `EAS_PROJECT_ID` in the app build; APNs key and FCM credentials uploaded to Expo (`eas credentials`) |
| Browser | Web Push (VAPID) | `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` on the server (`npx web-push generate-vapid-keys`) |

Without the VAPID keys, push still works in the phone app; browsers show
"Phone app only".

## What is sent, and when

`src/lib/push/schedule.ts` (pure, tested in `push.test.ts`):

- **Today's next step** at the morning check-in time: the first pending
  priority task (earliest timed first), else any pending task.
- **Up next**: shortly before a timed priority task.
- **Evening check-in** at the evening time.
- **Reminders** the user set (Notifications page), on their days and at their
  time, even in quiet hours.

The morning and evening check-ins are **written by the advisor** in the
person's chosen voice, from their real day (next step, tasks done, goals):
`src/lib/push/ai-copy.ts`, about $0.0005 a message. The template above is the
fallback whenever AI is unavailable, blocked by the spending cap, or returns
something that doesn't fit a notification. `runPushDispatch` takes plan gates
(`checkIn`, `ai`) from the billing work: advisor check-ins (morning, evening,
task nudges) count against the daily allowance, person-set reminders never do.

Check-ins follow the toggles, times and quiet hours in Settings, the same
schedule texts and email use. Every push is recorded in
`public.notifications` (channel `push`) with a dedupe key, so overlapping cron
runs never send twice, and it shows in Notifications → Recently sent.

## Turning it on

- Phone app: Settings → "This phone" (native), or Notifications → "Turn on
  notifications" (the page asks the app). The app asks the system for
  permission, gets its Expo push token and registers it
  (`POST /api/push/devices`, Bearer token). Signing out removes the phone.
- Browser: Notifications → "Turn on notifications" registers
  `/push-sw.js` and a Web Push subscription (`POST /api/push/devices`, session
  cookie).

Devices live in `public.push_devices` (server-written, owner-readable, max 10
per account). Uninstalled devices (Expo `DeviceNotRegistered`, Web Push
404/410) are deleted on the next send; devices failing 5 times in a row are
dropped.

## Scheduling the dispatcher

`GET /api/cron/push` with `Authorization: Bearer $CRON_SECRET`, every 15
minutes. Vercel Hobby only allows daily crons, so either:

- **Vercel Pro**: add to `vercel.json`:
  `{"crons":[{"path":"/api/cron/push","schedule":"*/15 * * * *"}]}`
- **Supabase (free)**, with `pg_cron` and `pg_net` enabled, the secret kept in
  Vault:

  ```sql
  select vault.create_secret('<CRON_SECRET>', 'cron_secret');
  select cron.schedule('push-dispatch', '*/15 * * * *', $$
    select net.http_get(
      url := 'https://www.arovenna.com/api/cron/push',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
    );
  $$);
  ```

`PUSH_MODE=disabled` turns all sending off.
