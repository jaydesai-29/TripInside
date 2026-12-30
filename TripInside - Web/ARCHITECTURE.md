# TripInside — Production Architecture & Feature Coverage

TripInside is a live-ready, zero-demo multi-city travel planning, safety intelligence, and route-comparison platform built on **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Cloudflare Pages Functions + Cloudflare D1 (SQLite)**.

## Stack & Free Live APIs
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Leaflet (`Standard` / `Esri Satellite` / `OpenTopoMap Terrain`), Recharts, GSAP, Lenis, HTML5 Canvas (3D Atlas Globe & PNG Postcards), PWA Service Worker (`public/sw.js`).
- **Backend (Serverless):** Cloudflare Pages Functions (`functions/api/*`) mirrored 1:1 in `vite.config.ts` for local dev (`localhost:5173`).
- **Database:** Cloudflare D1 (SQLite) with versioned migrations `migrations/0001_init.sql` → `0006_platform.sql`.
- **Zero-Key Live APIs:** Open-Meteo (bulk + 7-day forecast), Frankfurter/ECB (live daily FX), OSRM (live highway distance), OpenStreetMap Nominatim (geocoding) & Overpass (hospitals, pharmacies, police, embassies, fuel, EV, Wi-Fi), Google Maps / Street View deep links, `api.qrserver.com` (QR codes).

## Database Migrations (`migrations/`)
1. `0001_init.sql` — `users`, `sessions`, `trips`, `share_links`, `user_vaults`
2. `0002_security.sql` — `audit_logs`, `rate_limits`, brute-force lockout columns
3. `0003_oauth.sql` — `auth_provider`, `provider_subject` (Google, Meta, Apple)
4. `0004_otp.sql` — `otp_challenges` (salted SHA-256 hashes, 5-min TTL) & `users.phone`
5. `0005_backend_infra.sql` — `users.role` (RBAC), `trip_versions`, `bookings` (idempotent), `notifications`, `feature_flags`, `api_metrics`
6. `0006_platform.sql` — `support_tickets`, `platform_config`
7. `0007_ledger_and_compliance.sql` — `ledger_entries` (immutable double-entry), `consent_records`, `partner_agreements`

## Implemented vs. External Enterprise Infrastructure
- **Implemented & Verified in Repo:** Full auth (Password + PBKDF2-SHA256 + Lockout + CSRF + Google/Meta/Apple OAuth + Email/SMS OTP + Remote Logout-All + Audit Logs + Data Export/Delete), RBAC admin overview, idempotent bookings, trip version snapshots, notifications, feature flags, support tickets, versioned `GET /api/v1/destinations`, Plan B Engine, Trip Doctor, 2-Opt Route Optimizer, Safety Radar, Document Vault, Luggage Tracker, World Clock, 3D Globe, Quiz, Dark Mode, Postcard PNG, QR Share, Paste-Text Import, Savings Goal, Virtual Passport, Travel Journal, Floating Assistant, PWA, GitHub Actions CI.
- **Configured via Cloudflare Platform (when live):** WAF, DDoS, Bot Fight, DNSSEC, TLS certs, secrets management, automated D1 backups, edge CDN caching.
- **Requires Dedicated External Vendors / Paid Licenses:** Live GDS/airline/hotel booking & PNR webhooks (Amadeus/Sabre/IRCTC), AV malware scanning, SIEM/IDS/IPS hardware, multi-region DB replicas, distributed job queues, A/B analytics warehouses, SOC 2 / PCI DSS audits, paid LLM vision pipelines.

## Deploy Runbook (Cloudflare Pages + D1)
```powershell
npx wrangler d1 execute tripinside-db --remote --file=./migrations/0001_init.sql
npx wrangler d1 execute tripinside-db --remote --file=./migrations/0002_security.sql
npx wrangler d1 execute tripinside-db --remote --file=./migrations/0003_oauth.sql
npx wrangler d1 execute tripinside-db --remote --file=./migrations/0004_otp.sql
npx wrangler d1 execute tripinside-db --remote --file=./migrations/0005_backend_infra.sql
npx wrangler d1 execute tripinside-db --remote --file=./migrations/0006_platform.sql
npx wrangler pages secret put RAZORPAY_KEY_ID
npx wrangler pages secret put RAZORPAY_KEY_SECRET
npx wrangler pages secret put RAZORPAY_WEBHOOK_SECRET
npx wrangler pages deploy dist
```
