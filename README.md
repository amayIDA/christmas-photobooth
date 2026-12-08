# Santa HQ Access Scan

Photo booth: register, scan, get a Santa HQ Access Pass to print or save by QR.

## Run
Double-click `start.bat`. The first run needs internet: it installs Node.js and the
packages if they are missing, then opens the booth fullscreen. Close with **Alt+F4**.

## Connect your accounts
1. Open `.env` (created on first run) and fill in the Replicate token and Supabase URL + secret key.
2. In the Supabase SQL Editor, run `supabase.sql` once.
3. Restart `start.bat`.

Without keys the booth still works: the photo keeps its real background, and the QR code
only opens for phones on the same Wi-Fi as the booth PC (allow Node.js through Windows
Firewall when asked).

## Printing
Set your photo printer as the Windows **default printer**, paper 4x6 in, borderless.
The Print button then prints straight away with no dialog.

## Where data goes
Every registration is also appended to `data/registrations.jsonl` and every pass is kept
in `data/photos/`. If the internet drops, those local files are the backup (they are not
re-uploaded automatically). Delete the `data` folder after the event.

## Deploy to Vercel (iPad booth)
1. Run `supabase.sql` once in Supabase.
2. In Vercel: **Add New > Project**, import this repo, leave the build settings as they are.
3. Add environment variables: `REPLICATE_API_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and `BOOTH_KEY` (any long random word).
4. On the iPad open `https://<your-app>.vercel.app/?key=<BOOTH_KEY>` in Safari and allow the camera.

Without Supabase variables a hosted booth keeps **no registrations and no photos**.
Without `BOOTH_KEY` anyone with the link can use the booth and your Replicate credits.

For a kiosk feel: Share > Add to Home Screen, open it from there, then turn on Guided Access
(Settings > Accessibility). Add it from the link that still has `?key=` in it. Print uses AirPrint; **Save photo** opens the share sheet.
