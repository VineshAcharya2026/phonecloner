# Phone Cloner Android companion

Authorized migration companion for devices you own.

## Flow
1. Create a migration on the website and generate a **source pairing code**.
2. Enter the code in this app (pairs as source).
3. Grant contacts (and media) permissions when prompted — never silent.
4. Export contacts to VCF and report progress to the API.
5. Destination joins via QR/join link; WebRTC signaling is relayed by `/ws`.

## Build flavors
- **dev** — `http://10.0.2.2:4000/api/v1` (emulator)
- **prod** — `https://api.phone.yourdomain.com/api/v1` (edit in `app/build.gradle.kts` before release)

In Android Studio: Build Variants → `devDebug` or `prodRelease`.

SMS and call history remain companion-only and are subject to Android / Play policy restrictions.
