# TripInside — Live Production Travel Platform

**TripInside** is a multi-city travel planning, safety intelligence, and concierge booking platform built with React, TypeScript, Tailwind CSS, Leaflet, Google Maps deep links/embeds, Recharts, GSAP, and Lenis.

## What's Inside
- **Trip Doctor:** Scores itineraries (0–100) and detects overlapping activities, overpacked days, empty days, missing stays, long inter-city jumps without transit, and budget overruns.
- **True All-In Cost & Smart Group Bill Splitter:** Estimates visa fees, eSIM/data, insurance, local transit buffer, and 3.5% vs 0% forex markup — plus computes minimal settlement transfers (`A pays B`).
- **Safety, SOS & Scam-Shield Pocket Guide:** Per-country emergency numbers (`tel:`), tap water safety, plug & voltage types, tipping rules, transit apps, SIM tips, scam alerts, and tap-to-copy local phrases.
- **Passport-Aware Visa & Smart Packing Planner:** Visa guidance for `IN`, `US`, `UK/EU`, `JP` passports (*verify on official embassy portals before travel*) + one-click push to trip checklist.
- **24 Curated Cities (7 World Regions) + Global Search:** OpenStreetMap Nominatim + dual `Leaflet` / `Google Maps` embeds & directions + live Open-Meteo weather.
- **Bookings & Verified Travel Partner Directory:** 10 live outbound partner links (Google Flights, Skyscanner, MakeMyTrip, Booking.com, Airbnb, Google Hotels, IRCTC, Rome2Rio, GetYourGuide, Klook), real agent onboarding/management (zero fake placeholder numbers), and Razorpay Checkout integration ready via Cloudflare Pages Functions.
- **Trust & Legal Pages:** Privacy Policy, Terms of Service, Refunds & Disclaimers, and Contact page.

## Environment Variables
Copy `.env.example` to `.env` and fill in your real values:
- `VITE_SITE_URL` — your live domain (e.g. `https://tripinside.com`)
- `VITE_SUPPORT_EMAIL` — your real business support email
- `VITE_SUPPORT_WHATSAPP` — digits only with country code
- `VITE_RAZORPAY_KEY_ID` — public Razorpay Key ID (only after enabling merchant account)

Server-only secrets (set via hosting dashboard / `wrangler pages secret put`, **never** prefixed with `VITE_`):
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

## Local Development & Production Build
```powershell
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # tsc --noEmit && vite build -> dist/
npm run preview
```

## Deploy Live
- **Cloudflare Pages (Recommended — supports `functions/api/payments/*`):** Connect your Git repo, set build command `npm run build`, output directory `dist`, and add env vars/secrets in the Cloudflare dashboard.
- **Vercel:** Import repo (`vercel.json` included). Move `functions/api/payments/*` to Vercel `/api` functions if activating Razorpay there.

> **Important before taking live payments:** Replace the placeholder domain in `public/robots.txt` and `public/sitemap.xml` with your actual domain, connect a real database/auth provider (e.g., Supabase or Cloudflare D1) for multi-device user accounts, and complete Razorpay KYC before setting live merchant keys.
