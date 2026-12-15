# WIP — DISC-11 (website account), paused 2026-12-14 (Mac out of memory)

Code: commit fc6bbfb on feature/disc11-entrar (not pushed). tsc + build green; targeted tests 73/73.

## Proven on staging (local branch, switch `webAccount` on in staging only; production has no switch = off)
- Entrar opens over the page; Google opens via the staging auth handler (Google's own sign-in not completed by Claude).
- Correo link keeps the return address; email sign-in works.
- Cambiar celular by SMS (+51 999 000 111, code 246810 test number on staging) — number and toast confirmed.
- Cerrar sesión → /explorar with "Cerraste sesión"; menu shows Soy asesor + Oqupa Negocio.
- Eliminar cuenta (disposable account) → server deleted auth + users + whatsappConnections → Cuenta eliminada with the 4 Desconectar steps → IR AL MAPA → /explorar.

## Left to do
1. Apple: staging Apple provider configured from CLI (clientId com.oqupa.web). WAITING on Apple console: Services ID com.oqupa.web
   (team Oqupa LLC 79KW5HMNLY) → Sign In with Apple → Configure → add domain `oqupa-staging.firebaseapp.com` and return URL
   `https://oqupa-staging.firebaseapp.com/__/auth/handler`. Apple currently answers "Invalid web redirect url." for staging; production URL is accepted.
2. Hostile review round 1 DONE (no high). Fix these, then round 2 (max 3):
   - M1 Ajustes lets an unfinished account (email unverified / no name) confirm a phone → isActive. Redirect to /app/verify unless emailVerified && name; ChangePhoneModal refuses without emailVerified.
   - M2 accountExit 5 s mark can expire during a slow delete → page jumps to /app/login over Cuenta eliminada. Keep mark while pending; start timer on settle.
   - M3 Titular hand-over line missing while ctx loads / account switch off / titular read fails. Disable Eliminar until ctx known; failed read = unknown, not false.
   - M4 Phone verified but profile save fails → misleading error, numbers out of step. Separate message + retry save without code.
   - L5 EntrarModal: buttons live again while abandonNewSocialAccount runs; add `declining` flag.
   - L6 Doors shown while ctx null with account switch on; hide until known.
   - L7 Resend failure invisible on code step.
   - L8 WhatsApp status may be false if Eliminar pressed fast; await loadStatus in confirm().
   - L9 Mobile menu closes before sign-out confirm (dialog unmounts); call before() after logout.
   Reviewer confirmed: switch off = no behaviour change; terms + email-verification routing sound; Spanish OK.
3. UI-design breaker at 500/768/1280 (max 3 rounds): screenshot script scratchpad/disc11-tools/shots.mjs produced no images — debug it
   (needs a fresh disposable account via disc11-tools/mkacct.py, and vite on a free port).
4. Full vitest once, through the lock: `~/jarvis/bin/testlock npx vitest run --maxWorkers=4 --minWorkers=1` (one PasswordLoginPage test was flaky under load).
5. Re-copy .env/.env.development for the dev server; delete them again at the end.
6. status.json DISC-11 update (Python read-modify-write of only that key) + 5-line report.

Findings to report: deleting an inmobiliaria titular retires the company listings until ACC-12 (heir picker) exists; reCAPTCHA/App Check unchanged.
