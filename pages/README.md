# Hello Party Quest — Cloudflare Pages Website

This folder contains the static website, App Store landing page, Privacy Policy, and Support pages for **Hello Party Quest**.

## Files
- `index.html` — App landing page, feature highlights, and TestFlight call-to-action.
- `privacy.html` — Privacy Policy (App Store review and GDPR/COPPA compliant).
- `support.html` — Support & Help Center (App Store required support URL).
- `styles.css` — Modern dark mode styling matching the Quest Hub iPad design language.
- `wrangler.toml` — Cloudflare Pages configuration.

---

## Deploy with Wrangler

To deploy this site live to Cloudflare Pages:

```bash
cd pages
npx wrangler pages deploy . --project-name=hello-party-quest
```

After deployment, your live URLs will be:
- **Landing Page**: `https://hello-party-quest.pages.dev`
- **Privacy Policy**: `https://hello-party-quest.pages.dev/privacy` (or `/privacy.html`)
- **Support URL**: `https://hello-party-quest.pages.dev/support` (or `/support.html`)

Paste these URLs directly into **App Store Connect** for your Privacy Policy and Support URL fields.
