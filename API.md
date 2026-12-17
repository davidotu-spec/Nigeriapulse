# NigeriaPulse API (v2 integrity protocol, /api/v1 routes)

## Transport and access

Use HTTPS. Requests with JSON bodies require Content-Type: application/json. Authenticated requests send a Firebase ID token in `Authorization: Bearer <ID_TOKEN>` and a Firebase App Check token in `X-Firebase-AppCheck`. Production admin calls additionally need verified email, admin custom claim, recent MFA-authenticated session and active server-stored role. Clients cannot access Firestore directly.

## Public read-only data (no key)
- GET /api/v1/public/surveys – up to 100 eligible surveys.
- GET /api/v1/public/surveys/:surveyId – aggregate counts and methodology.
- GET /api/v1/public/surveys/:surveyId/comments – approved text and reply IDs only.
- GET /api/v1/pulse/:surveyId/ai-summary – deterministic aggregate summary (English). No external paid AI call.

Results are self-selected, not nationally representative; legacy counts are excluded, demographics withheld until closing with small-cell suppression, no raw voter listing.

## Authenticated participation
- POST /api/v1/pulse/:surveyId/vote: `{"optionIndex":0,"comment":"","demographics":{}}`. Optional approved demographic categories. 201 on first accepted response, 200 for the identical option replay, 409 for another option, closed or quarantined poll. The backend derives identity; client UID/device/count fields are rejected.
- GET /api/v1/pulse/:surveyId/my-vote – only the authenticated current identity's receipt.
- GET /api/v1/user/me – current server-owned rewards.
- GET /api/v1/user/me/participation – current identity's recent history.
- POST /api/v1/pulse/:surveyId/comments: `{"comment":"Text","parentId":null}`. Returns 202 pending approval; no author identity is published.
- POST /api/v1/ratings: `{"surveyId":"...","rating":5,"comment":""}`, once per identity and survey.
- POST /api/v1/notifications/register: `{"token":"..." }`.

## Administrator endpoints
- GET /api/v1/admin/session; GET /api/v1/admin/surveys.
- POST /api/v1/admin/surveys: question, 2–10 distinct options, optional translations (pidgin/hausa/yoruba/igbo), ISO activeFrom/activeTo, weekLabel.
- POST /api/v1/admin/surveys/:surveyId/archive: empty object; does not delete.
- GET /api/v1/admin/moderation; POST /api/v1/admin/moderation/:itemId: `{"decision":"approve"}` or reject.
- POST /api/v1/admin/broadcast: title/body; POST /api/v1/admin/broadcast-survey: surveyId. Broadcasts bounded and audited.
- POST /api/v1/admin/keys: empty object; secret returned once, server stores SHA-256 fingerprint and expiry; GET /api/v1/admin/keys; DELETE /api/v1/admin/keys/:keyId.
- GET /api/v1/admin/export/:surveyId: aggregate CSV only, formula-escaped, audit logged.

## Scoped analytics keys
Send new 30-day key as Authorization: Bearer <API_KEY>. No query string or legacy shared credential. Valid scope: analytics:read. Routes GET /api/v1/pulse, GET /api/v1/pulse/:surveyId/analytics, GET /api/v1/pulse/:surveyId/results return the same safe aggregate fields. No raw votes, demographic cross-tabs, personal profiles, administration or export permissions. Expired/revoked/incorrect-scope keys rejected; legacy API keys do not migrate.

## Errors
400 bad input; 401 missing/invalid authentication; 403 forbidden; 404 unavailable; 409 conflict; 410 retired bootstrap/TTS; 413 too-large JSON; 429 throttling; 500 sanitized server failure. No raw stack traces or credentials in responses.
