# WebToCode

[Open the site](https://webtocode.spidey.bond/) · [Try a sample](https://webtocode.spidey.bond/account?demo=1)

Cloudflare Pages publishes `public` from `main` with no build step. Pages Functions compiles `functions/api/page.js` separately. For local development run `npx wrangler pages dev public` at the repository root and open the guest link on that origin. Google sign-in returns to the production site.

## First release

- Use **Try a sample** or **Open HTML** without a login. Sign in with Google to request a public HTTPS page you have permission to use. Website mode offers links found on the first page, up to five same-origin pages in total.
- The browser sanitizes static markup, measures elements in script-disabled frames and generates class rules from computed styles. Standard mode measures 1920, 1440, 768 and 390 px. Fast mode uses 1440 px. Reports estimate layout and style agreement. Scroll scores group elements by viewport region. The scores cannot verify pixel accuracy or interactive behavior.
- Studio provides split, overlay difference and code views. Download HTML/CSS or a Next.js project with Tailwind and generated CSS. External images and fonts may still need a network connection. Client-rendered content, private pages, forms and source scripts are unsupported.
- IndexedDB stores designs per account in the current browser. Export a ZIP before clearing site data. Usage counters are local. Paid plans, bKash and referral rewards are demonstrations.

## Operations

Supabase handles Google OAuth and signed-in feedback. Only the publishable key belongs in the browser. Keep the Google client secret in Supabase. The Auth redirect allowlist should include `https://webtocode.spidey.bond/`. Keep RLS enabled and the design bucket private. Cloud sync will need an authenticated server-side writer and storage policies.

The site ships its browser dependencies in `public/js/vendor.js`. See `public/NOTICE.txt` for licenses. The application does not require a paid AI API or a VPS.

Local Chromium checks covered the responsive homepage, sample conversion, Studio, ZIP downloads, archiving and the demo checkout. The exported Next.js sample built successfully. The multi-page and feedback tests used simulated signed-in requests. A production Google account sign-in still needs verification.
