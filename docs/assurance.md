# Assurance and release qualification

Run the [CI build sequence](../.github/workflows/ci.yml) under Node 22 with an independent archive reader installed. Build v0.7.0 separately from its tag with npm ci and npm run build:example. Run these commands in the candidate checkout after its own example build.

```sh
npx tsx scripts/open-publishing-benchmark.ts
npx tsx scripts/assurance.mjs .build/paired ../baseline/out
```

Use a new output folder for each attempt. ROPB v1 still runs its original ten model scenarios. ROPB v2 records the commit, browser, platform, output HTML digests, raw samples and failures. Set RHIZO_ASSETS to a directory of downloaded release files for SHA-256 association. Keep the JSON after failures. The single-build diagnostic invocation reports SELF_TEST_ONLY. CI builds the pinned v0.7.0 checkout separately on the same runner and requires the paired thresholds as well as browser interaction, recovery, large-project fidelity and width. Keep all runs, including noisy or incomplete ones.

Thirty alternating pairs in fresh Chromium contexts use 1440 × 900, first visible preview h1 and a real collection heading click through visible selection. Reload measures warm readiness. Width must reach 95% every time. Both medians retain the 110% ceiling. Selection must additionally reach the same-machine v0.7 median. P95 uses nearest rank. Editing ends at visible text, drag feedback at the insertion mark. Recovery requires a committed edit and explicit Restore. The 100, 500 and 1,000 component runs use real clicks after scrolling, compare saved JSON and measure heap after collection. Model export timing excludes archive compression. Single operations need repeated runs to characterize variability.

The [Windows job](../.github/workflows/desktop.yml) verifies installer identity and launches the installed binaries. Only the disposable runner uses loopback WebView2 automation. Its instrumented dialog driver is separate. Process termination cannot establish reboot or power-loss safety. Qualify those on a restartable test machine, recording the exact installer, Windows build, WebView2 version, pre-reboot file hashes, autosave commit and post-reboot recovery. Do not restart a user's working machine.

Use the [desktop guide](desktop.md) for signature, checksum and recovery limitations. Record independent checks against the actual commit and published bytes. A successful workflow alone cannot establish that a published site or a user project works.

In Editor guide → Shortcuts, disable single-character shortcuts to avoid accidental activation from dictation. The information button remains available. The preference stays in this browser profile when local storage is available. It is excluded from project JSON.
