# WebToCode

[Open the site](https://webtocode.spidey.bond/) · [Try a sample](https://webtocode.spidey.bond/account?demo=1)

Cloudflare Pages publishes `public` from `main` with no build step. Pages Functions compiles `functions/api/page.js` separately. For local development run `npx wrangler pages dev public` at the repository root and open the guest link on that origin. Google sign-in returns to the production site.

## Converter and Studio

- Use **Try a sample** or **Open file** without a login. Import HTML up to 1.8 MB or a Chrome MHTML archive up to 12 MB. For sites that fill in content after loading, save a public page after the content appears, then open its archive. Only the first HTML document, styles and supported resources are used. Sign in with Google to request a public HTTPS page you have permission to use. In **Whole website**, select links and use **Find more links** to discover pages inside your selection. Discovery reuses successful fetches. Builds support up to five same-origin pages in total, subject to the existing local allowance.
- The engine works locally in the browser with no AI service. It sanitizes the captured page, measures the script-disabled result and generates a fresh element tree and reusable CSS rules. Layout, headings, ARIA roles and repeated groups inform the choice of landmarks and cards. The output still follows the source content order. Generated IDs reconnect local anchors, labels, SVG references and linked pages.
- Standard mode reports 1920, 1440, 768 and 390 px, with up to six additional measurements based on the page's media queries. It probes viewport-relative dimensions and selected height conditions. Fast mode uses 1440 px only. After the first render, the engine tries bounded typography and box corrections. A trial is kept only when the measured layout score improves without lowering the regional estimates.
- **Full report** compares geometry and selected computed styles. The four scroll measurements use the top, 33%, 66% and bottom of each page's own scroll range. **Compare pixels** compares the first viewport of the static reference and the latest saved rebuild. Pink marks pixels differing by more than 10 in any RGB channel. Unavailable remote images and fonts may be omitted. Scores describe the sanitized capture at a specific size. They cannot certify the live website or its interactive states.
- **Play** in Studio enables native disclosures, detected menu and tab controls, supported keyframes and hover transitions on the rebuild. The frames stay script-disabled. A trusted listener handles local controls. HTML ZIPs include a small interactions.js when needed. The Next.js export uses React and Tailwind with generated CSS. The motion rules respect reduced motion.
- Use only authorized public content. Source scripts, active forms and authenticated pages are excluded. Custom application behavior, canvas, video, complex animation, unavailable assets and unsampled layouts may differ. External fonts and images can still need a network connection.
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

Local Chromium checks covered the responsive homepage, sample conversion, Studio, ZIP downloads, archiving and the demo checkout. The exported Next.js sample and a three-page fixture built successfully. Tests covered keyboard tabs, disclosure menus, reduced motion, responsive sizes, navigation to a nested page fragment, and removing source scripts and forms. Chromium tests also covered Bengali text in a JS-generated MHTML archive and pixel fixtures at 0%, 50% and 100% agreement. PostgreSQL tests exercised owner isolation and revision changes. Multi-page conversion, cloud backup and feedback used simulated signed-in requests. Browser Run used a simulated upstream response. Production OAuth completion, backup persistence and remote rendering require live account verification.
