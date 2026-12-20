# Setting up Kelly Industrial Revolution (website + admin)

## 1. Put it on Netlify
1. Create a free GitHub account and a new **private** repository. Upload everything in this folder (except `node_modules`).
2. In Netlify: **Add new site > Import an existing project**, pick the repository. Build settings are already in `netlify.toml`.
   (You can reuse your existing site: Site configuration > Build & deploy > Link to a repository.)
3. Netlify installs `@netlify/blobs` automatically. Blobs is where products, photos and leads are stored.

## 2. First sign-in (no password to set up on Netlify)
1. Open `https://your-site.netlify.app/admin/`.
2. Sign in with the starting password **kelly-change-me**.
3. The admin immediately asks you to choose your own password. Do this straight away, because anyone who knows the starting password could sign in until you do. After that the starting password stops working.
4. Later, change it any time in **Settings > Change my password**.
5. On the Home screen press **Import current catalogue** (one time). This copies the 76 machines into the admin.

Forgot the password? In Netlify add an environment variable `ADMIN_PASSWORD`, but note a password you already chose in the admin takes priority. To reset, open Netlify > Blobs, delete the `auth` entry in the `kir` store, then sign in with `kelly-change-me` again.

## 3. Optional Netlify settings
Netlify > Site configuration > Environment variables.

| Name | What it does |
|---|---|
| `BUILD_HOOK_URL` | Makes the **Publish changes** button work. Site configuration > Build & deploy > Build hooks > Add build hook, then paste its URL here. |
| `RESEND_API_KEY` + `NOTIFY_EMAIL` | Emails you every new lead (free account at resend.com). |
| `LEAD_WEBHOOK_URL` | Sends each lead to a Slack/Discord-style webhook. |

After adding variables, trigger a new deploy (Deploys > Trigger deploy).

## Daily use
- **Products > Add product**: name, category, description, photos (taken on a phone is fine), optional specs. Set Status to *Published*.
- Changes are saved at once but only appear on the website after **Publish changes** (rebuilds in about a minute).
- **Leads**: every website enquiry, contact message and WhatsApp-button click with details lands here. Call or WhatsApp from the lead, set status, follow-up date and deal value, add notes. Download CSV any time.
- **Settings**: numbers, hours, announcement bar, social links, prices on/off, analytics IDs. Also a full backup download.

## Good to know
- Prices are hidden by default (the old prices were placeholders). Turn on in Settings once real prices are in the products.
- Fancy doors and home décor categories are ready but empty: add products with photos in the admin.
- A blank setting keeps the built-in value, so a social link cannot be removed from the admin; edit `data/site.mjs` for that.
- Photos are shrunk in the browser before upload. Lead-form spam is blocked by a hidden field and a per-visitor limit.
- Old page addresses (`description3.html`, `category11.html` ...) redirect to the new pages.

## Run locally
`npm install`, then `KIR_OFFLINE=1 node build.mjs`, then `node scripts/dev-server.mjs` (sign in with kelly-change-me) (data is in memory and resets). Tests: `npm test`.

## Not yet verified
The code was tested with an in-memory store and a local server, not on live Netlify. Please do a first-day check: sign in, import, add a product with photos, Publish, send a test enquiry. If something fails, the Netlify function logs show why.
