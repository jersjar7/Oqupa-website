# WIP — DISC-21 (website contact flow), paused 2026-12-15 (Mac out of memory)

Done (commit ce9a01e3 + this WIP commit), branch feature/disc21-contacto, not pushed:
- contactFlow.ts, signInSeam.tsx (DISC-11 plugs in via registerContactSignInWindow), ContactPhoneWindow.tsx,
  ContactWindow.tsx (QR via `qrcode`, lazy), PropertyPage wiring behind switch `webContactFlow`.
- Tests written first; full suite was green at ce9a01e3 (520 files), tsc + build green.
- Hostile review round 1 done: fixes for #1 ("otra vez" only when record says verified), #2 (30 s SMS wait),
  #3 (clear on listing change), #4 (recovery hint), #5 (no contact if closed during "Listo"), with tests.
  The round-1 fix tests were NOT yet re-run (a stray brace was fixed just before the stop).

Left:
1. Under ~/jarvis/bin/testlock: run contact + PropertyPage tests, tsc, eslint; then full suite once; build.
2. Hostile review round 2 (max 2 rounds) on the new diff.
3. Staging proof (Playwright script in scratchpad/disc21-proof/proof.mjs; fix getByLabel('Contraseña', {exact:true})):
   guest path (gate shown already observed on staging) and signed-in phone path; check the lead for the publisher.
   Listing: listing_1793595654747_qcxg8i2 (QA-owned). Needs .env/.env.development copied in, dev server on 5191.
4. UI-design breaker at 500/768/1280 (max 3 rounds).
5. Cleanup on staging: delete throwaway accounts STAGING_DISC21A/B (root .env.local), their users docs and leads;
   remove test phones +51900000101/102 from staging Auth config. Switch webContactFlow is ON on staging (off on prod).
6. Set DISC-21 in build-plan/status.json; report.
