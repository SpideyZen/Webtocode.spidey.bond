# WebToCode

[Open the site](https://webtocode.spidey.bond/) · [Try a sample](https://webtocode.spidey.bond/account?demo=1)

Cloudflare Pages publishes `public` from `main` with no build step. Pages Functions compiles `functions/api/page.js` separately. For local development run `npx wrangler pages dev public` at the repository root and open the guest link on that origin. Google sign-in returns to the production site.

## Converter and Studio

- Use **Try a sample** or **Open file** without a login. Import HTML up to 1.8 MB or a Chrome MHTML archive up to 12 MB. For sites that fill in content after loading, save a public page after the content appears, then open its archive. Only the first HTML document, styles and supported resources are used. Sign in with Google to request a public HTTPS page you have permission to use. Website mode offers links found on the first page, up to five same-origin pages in total.
- The browser sanitizes static markup, measures elements in script-disabled frames and generates class rules from computed styles. Standard mode measures 1920, 1440, 768 and 390 px. Fast mode uses 1440 px. Reports estimate layout and style agreement. Scroll scores group elements by viewport region. In Full report, **Compare pixels** rasterizes the first viewport of the original and latest saved rebuild locally. Pink highlights pixels differing by more than 10 in any RGB channel. The comparison uses static preview renders, with unavailable remote images or fonts excluded. It cannot verify interactions or the content of the live site.
- Studio provides split, overlay difference and code views. Download HTML/CSS or a Next.js project with Tailwind and generated CSS. External images and fonts may still need a network connection. The converter also measures CSS-generated labels and icons. Source scripts, login forms and private pages are unsupported.
- IndexedDB stores designs per account in the current browser. Export a ZIP before clearing site data. Usage counters are local. Paid plans, bKash and referral rewards are demonstrations.

## Operations

Supabase handles Google OAuth and signed-in feedback. Only the publishable key belongs in the browser. Keep the Google client secret in Supabase. The Auth redirect allowlist should include `https://webtocode.spidey.bond/`. Keep RLS enabled and the design bucket private. The optional backup feature uses its own owner-scoped table. It does not change the existing design, page, match, feedback or storage policies.

### Enable private backups

Deploy [the snapshot migration](supabase/migrations/20261220092500_webtocode_snapshots.sql) through the linked Supabase GitHub integration, or run it once in SQL Editor if the table is absent and automatic deployment is off. Existing local designs remain available without the migration.

Use **Designs → ••• → Save to cloud** to upload or update one backup, and **Designs → Cloud backups** to restore on another device. Saves are manual. Each signed-in user has 16 slots of up to 1 MiB of compressed design data each. A changed revision blocks an outdated overwrite. Restoring a design already on the device creates a separate copy. Treat backups as unverified user content.

### Optional JavaScript capture by URL

Cloudflare Pages needs the `BROWSER_RUN_ACCOUNT_ID` variable and an encrypted `BROWSER_RUN_TOKEN` secret on the production project. Use an account-scoped Browser Run token only. Redeploy after setting both. Never commit the token or supply it to a client. Check the account's [browser usage limits](https://developers.cloudflare.com/browser-run/limits/) before enabling this feature.

When configured, **Customize → Render JavaScript before capture** enables a single-page Browser Run request. Only the rendered markup is processed. A previously saved MHTML file can also be opened locally with no token.

The site ships its browser dependencies in `public/js/vendor.js`. See `public/NOTICE.txt` for licenses. The application does not require a paid AI API or a VPS.

Local Chromium checks covered the responsive homepage, sample conversion, Studio, ZIP downloads, archiving and the demo checkout. The exported Next.js sample built successfully. Chromium tests also covered Bengali text in a JS-generated MHTML archive and pixel fixtures at 0%, 50% and 100% agreement. PostgreSQL tests exercised owner isolation and revision changes. Multi-page conversion, cloud backup and feedback used simulated signed-in requests. Browser Run used a simulated upstream response. Production OAuth completion, backup persistence and remote rendering require live account verification.
