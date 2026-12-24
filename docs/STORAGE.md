# Recovering editor changes

Baseline 48c85918d37f0fc5fc522e30e1f3b33db4177f9e follows v0.5.2. The intervening edits cover guides, package metadata and lockfile. The reducer still owns the current SiteProject, undo history and baseline. Explicit Save writes the selected desktop directory or downloads project JSON. Website export is independent. Recovery contains potentially private drafts and assets. No server writes, credentials, cookies, SessionStorage, SQLite or OPFS participate.

EditorShell waits for lib/project/recovery-db.ts before autosaving. First access to rhizomaybor.recovery v1 validates the old rhizomaybor.recovery.v1 value and commits a candidate and prepared revision, then independently reads every field before activating that revision. A restart must repeat verification. Earlier active copies remain valid. The old string stays in place. The marker prevents discarded copies from reappearing. The desktopRoot hint remains in LocalStorage. Project IDs define identity, so cloned projects sharing an ID compete for one copy.

Each dirty edit resets a 900 ms delay. Until confirmation the status shows recovery unconfirmed. Hiding or leaving the page requests an earlier flush. Queued writes check the expected revision in the same transaction, then read back the stored snapshot. New baseline hints contain project ID and update time. Only verified commits display autosaved. A crash during the delay or before commit may lose recent edits. On conflict, save a separate file before reloading. Restore loads the copy into the editor, and does not save a file. Discard removes the indicated revision. Review pending projects before editing the same ID. On a damaged record or unavailable storage use explicit file save.

Back up JSON independently before upgrades. A downgrade sees only the old snapshot. Use explicit project import to transfer edits. Never clear the shared origin. Namespaces prevent accidental collisions but do not protect drafts from same-origin scripts. Storage estimates cover sibling apps and cannot guarantee a write. The app does not request persistence for the whole origin.

## Validation

Use npm run build:example, then npm run test:e2e. The autosave and MarkText suites exercise actual edits, JSON, reload, two writers, project isolation, legacy migration and discard. Windows Chromium probe over examples/project/rhizomaybor.project.json plus metadata.body; each figure below is a single run in milliseconds. Old timings measure JSON and LocalStorage with a short baseline. New timings include validation and independent readback.

|Record characters|Old autosave / read|First migration|New autosave / reopen|
|---|---|---|---|
|62454|0.3 / <0.1|10.9|3.5 / 1.1|
|2267454|14.6 / 2|34.5|14.7 / 3.3|

A separate 7,000,000-character body committed in 26.8 ms and reloaded. An injected QuotaExceededError preserved the prior project. Startup reads all pending copies, so many large projects cost memory. Real power loss and manual installed-client interaction remain unverified.
