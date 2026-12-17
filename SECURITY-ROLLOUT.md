# Security release and incident containment runbook

**Release status:** local candidate. No production Firebase, source-control settings, credentials, public endpoints, live deployment, user data, or mobile-store release has been changed.

## P0 — Contain before reopening
1. Establish whether the audited GitHub revision and named Firestore database serve the live domain. Record deployed revisions, effective rules, service-account IAM, and configuration. Preserve access-controlled exports/backups and audit logs; rehearse restoration in a separate project. Do not publish, delete or overwrite private historical records.
2. Pause voting and sensitive endpoints / enter a maintenance window. Disable vulnerable public bootstrap, admin export, arbitrary AI/TTS and broadcast endpoints in the currently deployed application. If exposure is suspected, obtain qualified incident and privacy advice.
3. Retire the exposed shared administrator credential permanently. Inventory administrator grants and existing custom claims, revoke unauthorized grants and refresh tokens, retire potentially issued legacy keys, investigate service usage/costs and rotate any affected real secrets. Firebase web client config is not a service-account credential, but verify API/domain restrictions. Historical commit/artifact exposure cannot be undone by this patch.
4. Evaluate retained political-opinion data exposure and legal/privacy obligations with qualified counsel. Define consent, retention, account deletion, moderator access, user-access/erasure requests and breach response. A private UID-linked receipt is **pseudonymous**, not anonymous. Optional cohort data is aggregated; public time-series totals still permit some differencing risk. Do not claim national representativeness.

## Isolated staging
- Create a dedicated project/database, seeded only with fictional votes. Set explicit project/database and the corresponding Firebase web config. Enable email verification, anonymous and Google authentication, Identity Platform TOTP and App Check (reCAPTCHA Enterprise for web). Use separate keys, authorized domains, quota and budget limits; do not allow staging identities to access production.
- Deploy default-deny Firestore rules to the **actual target database**. `firebase.json` is for the local default emulator; the production app originally used a named database. To create a reviewed CLI config for the named database:
  ```bash
  export FIREBASE_PROJECT_ID=YOUR_EXACT_PROJECT
  export FIRESTORE_DATABASE_ID=YOUR_EXACT_DATABASE
  node scripts/firestore-deployment-config.mjs
  cat firebase.deploy.local.json
  # Only after reviewing project, named database and credentials:
  npx --yes --package firebase-tools@16.0.0 firebase deploy --project "$FIREBASE_PROJECT_ID" --config firebase.deploy.local.json --only firestore
  ```
  Confirm in the Firebase console that the named database receives these rules. Server Admin SDK bypasses rules; restrict service IAM appropriately. A direct-client rules rollout without the compatible backend will intentionally block previous clients.
- Provision an administrator after the account has verified email and enrolled a TOTP factor using the Firebase-supported enrollment flow. Do not grant to an anonymous account. Operator must use authorized Firebase/Google Cloud ADC, with permissions limited to the intended project/database. Grant/revoke audit events are written; verify with dedicated test users.
  ```bash
  node --import tsx scripts/provision-admin.ts grant APPROVED_UID "$FIREBASE_PROJECT_ID"
  # Revocation:
  node --import tsx scripts/provision-admin.ts revoke APPROVED_UID "$FIREBASE_PROJECT_ID"
  ```
  Reauthentication is required after changes. The web login supports Google sign-in and TOTP challenge; first-time MFA enrolment is an external operator task. Verify browser popup, App Check and email verification before enabling admin access.
- Deploy TLS ingress, explicit trusted proxy configuration, centralized multi-replica IP/device abuse controls, Firebase Auth quotas, App Check enforcement, budget caps/alerts, DDoS protection and privacy-safe audit retention. Application rate limiters are in-memory per process except shared Firestore broadcast budget; multi-instance rate limits require gateway/shared controls. Configure TTL for `security_rate_limits.expiresAt` and review retention for moderation, receipts, tokens and audit records. App Check cannot prove unique people: many guest accounts remain possible. Consider stronger verification for high-stakes polls following a privacy review.
- Run CI and rules emulator script; manually test real staging Firebase transactions, parallel voting from separate clients, wrong identities, Firebase App Check and second factor, key revocation, invalid/closed surveys, comment queue, FCM consent/delivery, notification deregistration/retention, rate-limit behavior from multiple instances, CSV export and browser CSP. Load-test a single hot survey document; Firestore transaction contention can limit throughput. If response volume requires it, design sharded counters with reconciliation rather than relaxing transaction integrity.
- Restrict native build distribution until Android/iOS compilation and dependency/secret scanning, Auth/App Check and FCM device tests pass. Old mobile binaries may contain backend source and cannot be recalled by rebuilding. WebView Google popup/App Check may require a native integration; validate before shipping.
- Add protected branches, required CI, GitHub secret scanning, dependency alerts, CodeQL, native Gradle/Swift dependency scans and incident alerting. The included workflow is a starting gate, not configuration of GitHub settings. Review new findings continuously.

## Poll and data migration
- Older surveys are deliberately excluded from public results and submissions: they were writable via the former implementation. Keep documents for forensic review; do not simply set `integrityVersion:2` on a legacy record.
- Audit old survey receipts and trustworthy source evidence separately; if totals cannot be independently reconciled, label historical figures unverified. Historical rewards, comments, keys and FCM registrations are not automatically republished or trusted. Re-register push consent and issue new analytics keys.
- Schedule a new survey with the admin UI after a fully validated rollout. The app requires date windows and creates zeroed counters. The transaction writes receipt, aggregate, private history, reward update and optional moderation queue atomically. Same option retries are idempotent; one per Firebase UID, not one per person.
- Comments require human moderation before public release; automated checking is only a backstop and does not guarantee removal of all identifying or inappropriate text. Public cohorts are suppressed when any nonzero cell has fewer than 10 responses; no option-by-demographic cross-tabs are exposed.
- Deterministic summaries replace paid generative AI; device speech synthesis replaces paid TTS. This is a product trade-off for cost/control/security; deterministic summaries currently use English. Unsupported historical comparisons, simulated leaderboards and fake analytics are disabled.

## Cutover and rollback
1. Confirm backups, the approved deployment account, release candidate SHA and the acceptance test matrix.
2. Start maintenance; deploy restrictive rules and server/API together; rebuild web/mobile clients; validate no raw direct reads or writes. Inventory/revoke old keys and grants.
3. Validate health, latency, permissions, aggregate consistency, audit events and spend; open only a new validated poll. Monitor errors, duplicate attacks, unusual vote patterns and broadcast budgets.
4. If a failure occurs, return to maintenance/read-only with restrictive rules. **Do not restore insecure Firestore rules or a vulnerable server as rollback.** Roll forward a tested fix, or recover from verified backups in isolation.
