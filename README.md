# NigeriaPulse – security-hardened release candidate

This source update addresses the application's 17 findings from the 17 December 2026 repository audit. Base: GitHub revision `099ab0d54dae53cba2a27fa0c2b41a284058e4fd`. This is a source release candidate, not evidence that the live site, its data, or deployed rules have been secured.

## Quick checks (Node 24 recommended)
```bash
npm ci --ignore-scripts
npm run lint
npm test
npm run build
npm run check:artifacts
npm audit --audit-level=moderate
```

For local development use a dedicated demo Firebase project. Firebase CLI 16 requires JDK 25 or newer for its emulators. Copy `.env.example` to `.env`, check all values, and run the Firebase Authentication and Firestore emulators in a separate terminal:
```bash
npx --yes --package firebase-tools@16.0.0 firebase emulators:start --project demo-nigeria-pulse --only auth,firestore
npm run dev
```
Dev is loopback-only; it does not automatically select the old production database. It supports emulator-only anonymous and email identity. Production always requires App Check and administrator MFA. Do not introduce production secrets into a VITE_ variable.

Run rules acceptance checks (uses demo emulator and synthetic records only):
```bash
npx --yes --package firebase-tools@16.0.0 firebase emulators:exec --project demo-nigeria-pulse --only auth,firestore 'node scripts/test-firestore-rules.mjs'
```

## Production / staging release

**Read [SECURITY-ROLLOUT.md](SECURITY-ROLLOUT.md) before making changes to a live database.** This release intentionally quarantines old unverified polls; it will not resume an existing live poll or migrate historical totals automatically.

- Explicit `FIREBASE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `APP_CHECK_APP_IDS` (comma-separated Firebase application IDs).
- Set the matching public Firebase web configuration and reCAPTCHA Enterprise site key (`VITE_FIREBASE_*`) **before building**. For another environment replace every public Firebase project field; defaults are original web configuration only.
- Enable Firebase Auth (guest anonymous, Google and/or email), App Check, and Identity Platform TOTP MFA. Set authorized domains and restrict public Firebase API keys to appropriate APIs.
- Provide the backend workload identity with narrowly scoped Firebase permissions. No service-account credentials in git. Set correct proxy hop count and explicit CORS origins for any cross-origin client.
- Build with `npm run build`, serve using `npm start`; public assets are in `dist`, backend is in `dist-server`. Restrict network access via TLS reverse proxy/WAF. Enable centralized rate limiting, budget alerts, and security monitoring.
- Administrator grants are operator-provisioned only with `scripts/provision-admin.ts`; no bootstrap route or shared password. Enable TOTP on verified administrator account before provisioning.
- Native clients must be rebuilt after configuration: set the HTTPS API origin in `VITE_API_BASE_URL`, set expected CORS origins, run `npm run build && npx cap sync`. Test real App Check/Auth flows on supported physical devices before distribution. Previous generated mobile assets were removed from version control; do not distribute them.

See [API.md](API.md) for current endpoint contracts.
