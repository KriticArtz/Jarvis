# Going live: Google Calendar, text check-ins and email check-ins

State on 2026-12-28 (checked on www.arovenna.com and in the production database):

- Production has keys for Google Calendar, Twilio and Resend: each shows a
  working **Connect** button, not "Setup required".
- No account has ever connected Google Calendar, and no text or check-in email
  has ever been sent or recorded.
- Nothing called the text sender (`/api/cron/dispatch`), so scheduled texts
  could not go out.
- Scheduled email check-ins were on an unmerged branch.

This branch adds the missing code. The steps below are the outside-account
work that only the owner can do. Steps are in order. Each one is safe on its
own: nothing reaches a user until the last switch for that channel is on.

## 1. Database (Claude can apply these once approved)

1. `20261228000000_email_schedule.sql`: adds morning, afternoon and evening
   email slots, all off by default. **Must be applied before this code is
   deployed** (Settings reads the new columns).
2. `20261228010000_check_in_scheduler.sql`: turns on `pg_net` and runs both
   senders every 15 minutes. It does nothing until the two Vault secrets in
   step 3 exist.

## 2. Vercel → Settings → Environment Variables (Production)

| Variable | Value | Why |
|---|---|---|
| `CRON_SECRET` | `openssl rand -hex 32` (keep a copy for step 3) | Lets the scheduler call the senders; refuses anyone else |
| `NEXT_PUBLIC_APP_URL` | `https://www.arovenna.com` | Links in emails, Twilio signature checks, Google redirect |
| `TWILIO_VERIFY_SERVICE_SID` | from Twilio, step 4 | Texts a 6-digit code to confirm the number |
| `SMS_MODE` | `live` (only after step 4 is approved) | Without it, texts are only recorded, never sent |
| `EMAIL_MODE` | `live` | Without it, emails are only recorded, never sent |
| `EMAIL_FROM` | `Arovenna <checkin@arovenna.com>` (a verified Resend domain) | Sender |
| `EMAIL_SCHEDULE_ENABLED` | `true` | Server switch for scheduled emails |
| `RESEND_WEBHOOK_SECRET` | from Resend inbound webhook | Lets people reply to check-ins |

Leave `PHONE_VERIFICATION_MODE` and `REQUIRE_PHONE_VERIFICATION` **unset**:
verification then turns on by itself and is required whenever texts are live.
Redeploy after changing variables.

## 3. Supabase → Project Settings → Vault

Add two secrets: `check_in_base_url` = `https://www.arovenna.com` and
`cron_secret` = the same value as `CRON_SECRET`.

## 4. Twilio

1. **Verify → Services → Create**: friendly name `Arovenna`, code length 6.
   Copy the SID (starts with `VA`) into `TWILIO_VERIFY_SERVICE_SID`. Verify uses
   Twilio's own registered senders, so it works before step 2 below is approved.
   Cost: about $0.05 per confirmed number.
2. **Messaging → Regulatory Compliance → A2P 10DLC**: register the brand
   (sole proprietor or your company) and a campaign named for Arovenna, use
   case "Account notifications" or "Mixed". Use the opt-in wording in
   `src/lib/notifications/consent.ts` and these sample messages: a morning
   check-in, a task reminder, and the STOP reply. Approval usually takes one
   to three weeks. US carriers block unregistered texts, so keep `SMS_MODE`
   unset until it is approved.
3. Phone number → Messaging webhook: `https://www.arovenna.com/api/sms/inbound`
   (POST); status callback is set per message by the app.

## 5. Resend

1. Domains: `arovenna.com` (or `mail.arovenna.com`) shows **Verified** for SPF
   and DKIM. Add a DMARC record (`_dmarc`, `v=DMARC1; p=none;`) if missing:
   Gmail and Outlook send mail without one to spam.
2. Inbound: a receiving domain such as `reply.arovenna.com` with its MX record,
   and a webhook to `https://www.arovenna.com/api/email/inbound`; copy the
   signing secret into `RESEND_WEBHOOK_SECRET`.
3. **Account confirmation emails** come from Supabase, not from the app. In
   Supabase → Authentication → Emails → SMTP Settings, turn on custom SMTP with
   host `smtp.resend.com`, port 465, user `resend`, password = a Resend API
   key, sender `Arovenna <hello@arovenna.com>`. Supabase's built-in sender is
   limited to a few emails an hour and often lands in spam.
   Then sign up with a Gmail and an Outlook address and check both inboxes.

## 6. Google Cloud (Calendar)

See `google-calendar-launch.md`. Short version: Audience must be
**In production** (in "Testing" only listed test users can connect, and their
access ends after 7 days). Until Google verifies the `calendar.events`
permission, people see an "unverified app" warning and at most 100 people can
connect. Submit verification with the demo video; it takes a few weeks.

## 7. Check it works

1. Settings → Text messages: add your number, tap **Send verification code**,
   enter it, tick the consent box, turn texts on.
2. Settings → Email check-ins: turn on, **Send me a test check-in**, then tick a
   slot a few minutes ahead and wait for it.
3. Settings → Integrations → Google Calendar → Connect, then check your events
   show in Calendar.
