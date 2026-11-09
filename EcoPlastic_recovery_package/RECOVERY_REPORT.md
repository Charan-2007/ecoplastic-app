# EcoPlastic APK recovery report

## Inspection results

- Input: `EcoPlastic.apk` (42 MB; Android APK)
- Framework fingerprint: Flutter (`libflutter.so`, `libapp.so`, Flutter asset bundle)
- Android package/class fingerprint found in DEX: `com.ecoplastic.app.ecoplastic_flutter.MainActivity`
- WebView plugin fingerprint found in DEX: `webview_flutter_android`
- Extracted frontend location in APK: `assets/flutter_assets/assets/public/`
- Recovered frontend files: 19 total
  - 15 HTML pages
  - 1 CSS file
  - 1 JavaScript file
  - 1 web app manifest
  - 1 service worker

## Recovered pages

`about.html`, `admin.html`, `apk-generator.html`, `business.html`, `centers.html`, `dashboard.html`, `deposit.html`, `events.html`, `index.html`, `login.html`, `partner.html`, `pickup.html`, `profile.html`, `rewards.html`, `signup.html`.

## What this means

The app is a Flutter Android shell with a bundled web frontend. The HTML, CSS, and JavaScript files were present as readable assets and have been copied into `frontend/` without intentionally editing them.

The APK contains compiled Flutter/Dart artifacts, not the original editable Dart project. No backend server source, database schema/migrations, package lockfiles, Git history, or original build configuration were found in the inspected APK contents.

## Backend API routes referenced by the frontend

- `/api/auth/login`
- `/api/auth/register`
- `/api/auth/me`
- `/api/auth/log-action`
- `/api/auth/my-logs`
- `/api/ai/analyze`
- `/api/centers`
- `/api/admin/stats`
- `/api/admin/users`
- `/api/admin/logs`
- `/api/admin/sim-verify`
- `/api/deposits`
- `/api/deposits/history`
- `/api/deposits/my-deposits`
- `/api/deposits/verify`
- `/api/deposits/sim-verify`
- `/api/events`
- `/api/events/my-events`
- `/api/events/register/{id}`
- `/api/pickups`
- `/api/pickups/pending`
- `/api/pickups/my-pickups`
- `/api/pickups/{id}/status`
- `/api/rewards`
- `/api/rewards/my-redemptions`
- `/api/rewards/partner-impact`
- `/api/rewards/redeem/{id}`

These are API calls, not recovered endpoint implementations.
