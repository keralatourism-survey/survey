# Kerala Tourism survey portal

Create surveys, collect responses by link or QR code, and analyse each survey. Needs Node 22.13 or newer. There are no packages to install.

## Run it

Real portal. It starts with the International Visitor Survey as a draft and no responses:

    ADMIN_PASSWORD='choose-a-long-password' npm start

Demo with made-up sample responses, in its own separate database:

    ADMIN_PASSWORD='demo' npm run demo

Then open http://localhost:3000. If no `ADMIN_PASSWORD` is set, a password is created on first start and printed once.

`preview.html` opens in any browser without a server. It uses sample data and saves nothing. Rebuild it with `npm run preview`.

## Put it on a server

1. Copy this folder to the server and run `npm start` under a process manager (systemd or pm2).
2. Put nginx or another web server in front with an HTTPS certificate. Set `HTTPS=1` and `TRUST_PROXY=1`, and have the proxy set `X-Forwarded-For`.
3. Back up the `data` folder. It holds every survey and response, including names and emails.

| Setting | Meaning | Default |
|---|---|---|
| `PORT`, `HOST` | Where it listens | `3000`, `127.0.0.1` |
| `DATA_DIR` | Database folder | `./data` |
| `ADMIN_PASSWORD` | Admin password. Changing it signs everyone out | created on first start |

## Or: GitHub Pages with Supabase

GitHub Pages serves the site. Supabase handles staff sign-in and stores surveys and responses.

1. Apply `supabase/migrations`, then deploy the `portal` Edge Function from `supabase/functions/portal` with JWT verification off. The function checks staff itself, and visitors have no account.
2. In Supabase, open Authentication and add a user for each staff member. Then give that user access by adding their id to `portal.admins`. An account that is not in that table cannot open the portal.
3. Put the project's address and publishable key in `.github/workflows/publish.yml`. Every change to `main` is then tested, built and published to the `gh-pages` branch. To build the site by hand:

       SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=sb_publishable_... npm run pages

The allowed site address is set in `supabase/functions/portal/index.ts`. Change it if the site moves to another domain. After editing `public/core.js`, copy it to `supabase/functions/portal/core.js` and deploy the function again. The Edge Function is not published automatically.

Supabase pauses free projects that go unused, which takes the survey offline. Use a paid plan, or check on it, while a survey is running. Export responses regularly as a backup.

## Files

- `public/core.js`: question types, answer checks and all analytics maths, shared by server and browser
- `public/templates.js`: the Department's questionnaire and the sample data
- `public/admin.js`: overview, surveys, builder and analytics
- `public/import.js`: reads Word, PDF, Excel, CSV and text questionnaires into surveys
- `public/form.js`: the form visitors fill in
- `server.js`: sign-in, API and SQLite storage

Run the tests with `npm test`.

Third-party: Figtree font (SIL Open Font License) and qrcode-generator (MIT), PDF.js 4.10.38 (Apache 2.0, loaded only when a PDF is chosen).
