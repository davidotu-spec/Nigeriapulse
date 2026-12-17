# NigeriaPulse Security Specification (integrity protocol v2)
This replaces the earlier client-write specification. All direct Firestore reads and writes are denied, including authenticated clients; the scoped server identity mediates all operations.

## Invariants
- Survey windows, option schemas and authenticated identity are checked server-side; only eligible v2 surveys accept submissions.
- A receipt is unique by survey ID and Firebase UID. One transaction writes the receipt, aggregate counters, participation history, authoritative reward and optional private comment queue; duplicate retries do not increment.
- The server requires verified Firebase ID tokens (revocation checked), production App Check application allowlisting, and verified email + administrator claim + active grant + MFA for administrative routes.
- No raw voting, profile, or moderation records in public APIs. Optional demographics are published only after closing and when small-cell controls permit. Public counts are self-selected, not representative of the national population.
- Keys are generated using cryptographic randomness, stored as SHA-256 fingerprints, scoped, short-lived and revocable. Raw vote CSV exports and shared administrator passwords are unsupported.
- No billable external AI calls; deterministic summaries. Signed-in FCM registration; bounded and audited broadcasts; human approval of public comments.
- v1 records remain private for forensic review; do not relabel them as v2. See SECURITY-ROLLOUT.md.

## Private server-owned paths
- surveys/{surveyId}; surveys/{surveyId}/votes/{uid}
- users/{uid}; users/{uid}/participation/{surveyId}
- moderation_queue/{itemId}; surveys/{surveyId}/public_comments_v2/{itemId}
- admins/{uid}; api_keys_v2/{sha256}; ratings_v2/{sha256}
- fcm_installations_v2/{sha256}; security_audit/{id}; security_rate_limits/{sha256}

These paths are not public API endpoints. Client visibility is governed by the allowlist serializers and server authorization, not by document names.
