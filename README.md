# TripInside

Multi-city travel planning, safety intelligence, and concierge booking platform — available for both **Web** and **Mobile (Expo / React Native)**.

## Repository Structure

| Folder | Description |
| :--- | :--- |
| [`TripInside - Web/`](./TripInside%20-%20Web) | React 19 + TypeScript + Vite + Tailwind CSS v4 web app with Cloudflare Pages Functions & D1 support |
| [`tripinside-mobile/`](./tripinside-mobile) | Expo (React Native 0.88) mobile app (`com.tripinside.app`) |
| `design-system/` | Shared design assets and tokens |

## Key Features
- **Trip Doctor:** Scores itineraries (0–100) and flags overlapping activities, overpacked/empty days, missing stays, long inter-city jumps, and budget overruns.
- **True All-In Cost & Bill Splitter:** Estimates visa fees, eSIM/data, insurance, local transit, forex markup, and calculates minimal group settlement transfers.
- **Safety, SOS & Scam-Shield Pocket Guide:** Country emergency numbers (`tel:`), GPS SOS pin sharing (mobile), tap water safety, plug/voltage info, tipping rules, transit tips, scam alerts, and local phrases.
- **Passport-Aware Visa & Smart Packing Planner:** Visa guidance for `IN`, `US`, `UK/EU`, and `JP` passports with one-click checklist sync.
- **Curated Cities & Maps:** Interactive maps (`Leaflet` / `MapLibre GL` / Google Maps links) with live Open-Meteo weather.
- **Bookings & Partner Directory:** Outbound partner links, agent onboarding/management, and Razorpay Checkout via Cloudflare Pages Functions.

---

## Web App (`TripInside - Web`)

```powershell
cd "TripInside - Web"
npm install
npm run dev       # http://localhost:5173
npm run build     # tsc --noEmit && vite build -> dist/
npm run preview
```

Deploy to Cloudflare Pages:
```powershell
npm run deploy    # builds dist/ and deploys via Wrangler
```

See [`TripInside - Web/README.md`](./TripInside%20-%20Web/README.md) for environment variables and server-side secrets.

---

## Mobile App (`tripinside-mobile`)

### Run Locally
```powershell
cd tripinside-mobile
npm install
npx expo start
```

### Build Android APK (Free — Direct Install)
To install and share the app for free without a Google Play Console account, build with the `preview` profile (already configured with `"buildType": "apk"` in [`eas.json`](./tripinside-mobile/eas.json)):

```powershell
cd tripinside-mobile
npx eas build -p android --profile preview
```

### Build Android App Bundle (`.aab` — Google Play Store)
```powershell
cd tripinside-mobile
npx eas build -p android --profile production
```

> **Note:** Distribute `.apk` builds directly via [GitHub Releases](https://github.com/jaydesai-29/TripInside/releases) or Google Drive. Use `.aab` builds only for Google Play Console uploads.
