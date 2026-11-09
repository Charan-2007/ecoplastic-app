# EcoPlastic — recovered frontend

This folder contains the web frontend files extracted from the uploaded `EcoPlastic.apk`.

## What was recovered

- 15 HTML pages
- `css/style.css`
- `js/main.js`
- `manifest.json` and `sw.js`
- Flutter asset metadata, bundled icon fonts, and shader files in `flutter-assets-support/`

The source files under `frontend/` were extracted from `assets/flutter_assets/assets/public/` in the APK. They are the files that can be edited directly in Antigravity.

## Open in Antigravity

1. Extract this ZIP to a normal writable folder, for example `C:\Users\<you>\Projects\EcoPlastic-Recovered`.
2. Open that extracted folder in Google Antigravity.
3. Work primarily inside the `frontend/` folder.
4. Keep a backup copy of this recovery folder before making major changes.

## Preview the recovered website locally

From PowerShell, run:

```powershell
cd "C:\Users\<you>\Projects\EcoPlastic-Recovered\frontend"
py -m http.server 8080
```

Then open `http://localhost:8080` in a browser. Stop the local server with `Ctrl+C`.

A local static server is preferable to opening `index.html` with `file://`, because the app uses root-relative paths such as `/login.html` and `/dashboard.html`.

## Important: backend is not included

The JavaScript calls API routes such as `/api/auth/login`, `/api/auth/me`, `/api/centers`, `/api/deposits`, `/api/rewards`, `/api/events`, `/api/pickups`, `/api/admin/*`, and `/api/ai/analyze`. The APK contains the frontend calling these routes, but does not contain the server implementation. Login, database-backed records, admin operations, and other API-dependent features will need the original backend source or a newly recreated backend.

In `frontend/js/main.js`, the API base URL can be overridden with the `ecoplastic_api_url` localStorage key. Otherwise, the code uses relative paths on web hosting and has an Android-emulator fallback of `http://10.0.2.2:3001` for `file:` URLs.

## Important: original Flutter source is not included

The APK identifies the app as Flutter and includes compiled Flutter/Dart runtime artifacts plus a WebView plugin. The original editable Dart files (such as `lib/main.dart`), `pubspec.yaml`, Android Gradle project, and original project history are not present in the APK as source files. A new Flutter wrapper can be recreated later, but it would be a reconstruction, not the recovered original.
