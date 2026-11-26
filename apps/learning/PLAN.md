# Personal Learning Desktop MVP

User-authorized implementation, 2026-11-26. Upstream 4b399c39a6d1479cd84ca591b4d7c88e24d38a96 (0.2.3-alpha.2, MIT).

Design: retain Electron Desktop and its native profile runner. Add a private, local plugin plus a launcher that prepares a separate Desktop home and profile automatically. No loop or frontend rewrite. A prompt-only overlay cannot enforce file safety; a standalone tutor would duplicate the Harness. Therefore use native tools, guards, skill registry, system prompt and human commands.

- [x] Tests first: initialization, replay, partial-tail recovery, linked evidence, correction/deletion, paths, assessment ownership, pause and secret handling.
- [x] Persistent store: append-only hash-linked journal as authority; atomic profile/state/mastery/review snapshots recover from journal. Private directory; fixed filenames; no arbitrary file tools.
- [x] Teaching plugin: concise Chinese policy, six embedded skills loaded by native skill tool; native tool allowlist and monotonic execution guard; state context through logged system sections; human controls through /learn.
- [x] Independent test: program-generated derivative questions, exact program scoring, no model requests during active test; no answer in model context; no claim of external-assistance prevention.
- [x] Desktop launcher: isolated DSH_HOME and Electron user data, automatic profile patch, safe environment key discovery retained, telemetry disabled; no global installation.
- [x] Validate with mock Loader composition and upstream focused tests; attempt original build and Desktop launch. Record failures and unverified real API/UI behavior.

Scope decisions: one local student, text inputs, deterministic derivative pilot. General subject grading remains AI-assisted feedback and cannot become independent mastery. Corrections and tombstones preserve audit; full erase removes local education journal, while native chat histories need separate deletion. Security assumes the OS account and installed plugin code are trusted.

Result: code and Host/mock verification delivered; full Desktop build and GUI launch remain blocked by upstream dependency CDN timeouts. See TEST-RESULTS.md.
