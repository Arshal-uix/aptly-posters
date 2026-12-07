# Automatic WhatsApp sending

Every morning run (09:55 IST, ready by 10:00) builds the posters, publishes them, then sends each clinic its
poster on WhatsApp through the Meta WhatsApp Cloud API. Each clinic gets at most one message a
day (`state/sent.json` remembers). The 12:55 run only sends to clinics that were missed.

## 1. Template (Meta WhatsApp Manager → Message templates → Create)

- Name: `daily_doctors`
- Category: Utility (if Meta changes it to Marketing, it still works, just costs more)
- Language: English
- Header: Image (sample: any poster PNG)
- Body:

```
🩺 *{{1}}* — Doctors available today ({{2}})

{{3}}

ക്യൂവിൽ നിൽക്കാതെ ടോക്കൺ ബുക്ക് ചെയ്യൂ, ഊഴം ലൈവ് ആയി കാണൂ 👇
```

  Samples: {{1}} `Mediland Clinic`, {{2}} `Mon, 7 Dec`, {{3}} `Dr. Anu (ENT) 9:00 AM – 1:00 PM • Dr. Rahul (General Medicine) 4:00 PM – 8:00 PM`
- Button: Visit website → text `Book token`, URL type Dynamic, `https://app.aptly.care/c/{{1}}`
  (sample: `https://app.aptly.care/c/368bcda5-0e0d-4d98-a584-d9df387ac74a`)

## 2. GitHub settings (repo → Settings → Secrets and variables → Actions)

Secrets:
- `WHATSAPP_TOKEN`: permanent System User token with `whatsapp_business_messaging`
- `WHATSAPP_PHONE_NUMBER_ID`: from WhatsApp Manager → API setup (an ID, not the phone number)

Variables:
- `WHATSAPP_MODE`: `off`, `test` (everything goes to your own number) or `live` (to the clinics)
- `WHATSAPP_TEST_TO`: your number with country code, e.g. `919876543210`
- Optional: `WHATSAPP_TEMPLATE` (default `daily_doctors`), `WHATSAPP_LANG` (default `en`),
  `WHATSAPP_SKIP` (clinic IDs to leave out, comma separated)

Clinic numbers come from the Aptly app. To use another WhatsApp number for a clinic, put it in
`clinic-whatsapp.json`: `{ "<clinicId>": "9876543210" }`.

## 3. Test

Actions → Daily doctor posters → Run workflow. Open the run → `whatsapp` job → Summary shows
✅/❌ per clinic. Tick "resend" to send again on the same day.
