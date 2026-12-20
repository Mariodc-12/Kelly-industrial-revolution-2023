# Kelly Industrial Revolution: premium storefront + admin

- `build.mjs` generates the static site into `public/` (catalogue from the admin database, or `data/seed.json` offline).
- `data/` taxonomy, site settings, seed catalogue. `scripts/` image pipeline and seed generator.
- `netlify/functions/api.mjs` + `lib/` the backend (Netlify Blobs). `public/admin/` the admin app.
- See SETUP.md to deploy and use it.
