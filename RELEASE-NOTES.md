# Release Notes

All notable changes to the Oqupa website are documented here. Each entry corresponds to a deployment (push to master).

---

## 2026-12-24 — A larger private copy of each photo, for Estudio (ADR-115)

Jerson: "Keep it exactly as it is for the app and website, and save a second, larger copy that only Estudio uses." Only this item: `development` holds unreleased work and is not in this release.

### Technical
- After a listing is published or edited, a second copy of each new photo (at most 4096 px, without location or phone details) is sent in the background to private storage, one photo at a time. Nothing on screen changes, and publishing neither waits for it nor fails because of it. Skipped when the browser saves data or the photo is no larger than the one shown.
- The photos people see are unchanged. reCAPTCHA / App Check: unchanged. Firestore and Storage rules: unchanged.

---

## 2026-12-07 — Cookie choice before Meta and Google Analytics; TikTok and Metricool removed

Jerson: "We don't even use that TikTok tracker at all so that must be removed", "I am okay to add the cookie choice" (2026-12-07); Metricool "no longer used on the website". This release is `development` at 6d32bfe (on staging, network-checked there).

### Privacy and measurement
- **Cookie choice.** A card at the bottom asks first: ACEPTAR or RECHAZAR, equal buttons, "Más información" to the privacy page. The Meta pixel and Google Analytics load only after ACEPTAR (and never for team accounts, ADR-050); before a choice or after RECHAZAR nothing is requested from Meta or Google Analytics, and events from before the choice are dropped. Switching to RECHAZAR stops sending at once and clears their cookies. Footer "Cookies" and the privacy page's "Cambiar mi elección" reopen it. Our own listing counters are not affected.
- **TikTok pixel removed** (code, security policy, privacy page).
- **Metricool removed** (it loaded on every page before any choice).
- **Política de Privacidad:** new Cookies part; TikTok, Metricool and the Spain transfer removed.
- A test fails if Metricool or the TikTok pixel comes back.

### Dependencies
- react-router 7.18.5, cross-spawn 7.1.2, websocket-driver 0.8.3 (new audit advisories).

Expect fewer visits and events in Meta and Google Analytics: people who refuse or ignore the card are no longer measured. Firestore rules: unchanged. reCAPTCHA / App Check: unchanged.

---

## 2026-11-29 — Terms and privacy rewritten like a large marketplace's (ADR-064)

Jerson's yes: "Ship legal" (2026-11-29). This release is `development` with the privacy change (on staging since 2026-11-28) and the terms rewrite.

### Legal
- **Términos de Servicio rewritten** in the style of large marketplaces: Oqupa is not a party to deals between users; verifications and agent approval are no guarantee; nothing is a valuation or professional advice; broad licence over listing content for promotion (never personal data); moderation and feature limits; a destacado guarantees no result; refund abuse; independent agents; third parties; app stores; liability cap (greater of 12 months' payments or US$100), with dolo, culpa inexcusable and Peruvian consumer rights preserved; narrow indemnity; general clauses.
- **Política de Privacidad:** anyone on the Oqupa team may contact users about the service; authorised staff may access contact data when needed; the SMS code verifies the number; "agente" instead of "asesor" (database name kept); no promise to notify changes.
- Both pages in the small Legal type.

No product behaviour changed. Firestore rules: unchanged. reCAPTCHA / App Check: unchanged.

---

## 2026-11-28 — Usuarios in Números (ADR-063)

Jerson's yes: "yes, ship usuarios" (2026-11-28). This release is `development` at 06e6f72 (on staging since 2026-11-28, verified by outcome as admin@ at phone width).

### New Features
- **Números → Usuarios**, for Jerson and Branko only (new access area `contacts`): every owner with an active listing — name, a WHATSAPP button with the number, how many active listings, a button per listing — most listings first, team accounts left out. Asked for only when the tab is opened; every opening is recorded (who, when — never a number). No export, download or copy-all.
- Everyone else on Números (Sarah, Sam, Becca) does not see the tab, and the server refuses them if they try.

Contact gate, phone verification and sign-in: unchanged. Firestore rules: a new `contactsListLog` (readable by the two, written only by the server); users and listings unchanged. reCAPTCHA / App Check: unchanged.

---

## 2026-11-22 — Ad attribution on listings (B1–B3)

Jerson's yes: "Website production release: APPROVED" (2026-11-22). This release is `development` at 5be2835 (on staging since 2026-11-22, CI run 45077806205).

### Analytics
- Every new website listing also saves `platform: 'web'` (beside the existing `createdFrom: 'web'`).
- `listing_created` (Firebase/GA4 only) also sends `publisher_role`, `property_type` and `district`. Meta `ListingPublished` and TikTok still receive only `operation_type`.
- A visit from Instagram without campaign tags is saved with source `instagram` (was `facebook`). Facebook links stay `facebook`; explicit `utm_source` is untouched; older records are not rewritten.

No visible changes. Contact gate, phone verification, sign-in and Firestore rules: unchanged. reCAPTCHA / App Check: unchanged.

---

## 2026-11-15 — Analítica marked as beta

Jerson's yes: "Ship beta" (2026-11-15), wording approved the same day; decided in the 2026-11-14 weekly meeting.

### UX Improvements
- A small green **BETA** beside Analítica in the menu.
- A notice at the top of Analítica: Oqupa wants to give the best real-estate tools in Piura; the numbers grow more
  useful as Oqupa grows; Analítica is in beta; feedback to admin@oqupa.com. Owners can close it (remembered on that
  browser). Not in the PDF report.

reCAPTCHA / App Check: unchanged.

---

## 2026-11-15 — Names with capitals (ADR-060) and price commas (ADR-061)

Jerson's yes: "Ship names" (2026-11-15). This release is `development` as it stands (on staging since 2026-11-14).

### UX Improvements
- **Names are saved with capitals** (ADR-060) at sign-up (email, Google, Apple), in the sign-up name step and in Mi
  perfil: "pedro guerrero" becomes "Pedro Guerrero", "MARÍA DE LOS ÁNGELES" becomes "María de los Ángeles". Jerson's rules: **"Two letters plus list"** (II, III, IV always in capitals; a capital word of 1–2 letters
  inside a normal name stays as typed) and **"Protect surnames"** (SA, SAC, SRL, EIRL… stay in capitals only when
  typed that way or with periods, so "Juan Saa Pérez" is left alone). The name boxes ask the phone keyboard for a capital
  at each word and no longer autocorrect names. Existing names are not corrected by this release.
- **Price and m² boxes show commas as you type** (ADR-061) in Publicar: 250000 shows as "250,000" while typing, and
  the cursor stays where the person typed. What a number means is unchanged.

### Technical
- The temporary staging diagnostic log on the server is removed (with the server release the same day).

reCAPTCHA / App Check: unchanged.

---

## 2026-11-14 — Analítica for owners (ADR-058)

Jerson's yes: "Ship names, then Analítica" (2026-11-14). This release is `development` as it stood at `24f263a`
(on staging since 2026-11-11); the names fix and price commas follow in the next release.

### New Features
- **Analítica** (menu → Analítica, `/app/analitica`): every listing's numbers in one page — shown/opened per day,
  when people look, how they arrived, the price against similar listings, what people search for in the zone, where
  viewers are (groups of 3+ only), a portfolio table and a PDF report. A section without enough data says
  "Necesitamos más datos…". Numbers appear after the nightly build (04:00 Lima) or when the owner opens the page.

### Technical
- Listing pages and the map send the new recordings to the view counter: how the visitor arrived, WhatsApp taps,
  map searches (points of the screen, turned into districts on the server and not kept) and, only for visitors not
  signed in whose browser already allows location, a rounded point the server turns into a district and drops.
- Phone layout: bottom tabs keep labels on one line; map district colours fixed.

### Privacy
- Privacy policy section 4 and the data list now say location is used to count viewers' districts (only with permission already given, only when not signed in, district only, shown in groups of 3+) and that map-search points become districts and are not kept. Jerson: "Policy approved" (2026-11-14).

reCAPTCHA / App Check: unchanged.

---

## 2026-11-09 — When the SMS code does not come (ADR-056)

Jerson's yes: "Yes ship it" (2026-11-09).

### UX Improvements
- Phone step (sign-up and Perfil): when Google refuses to send the code, it says "Google está bloqueando los códigos
  desde tu conexión de internet. Prueba con los datos móviles de tu celular o desde la app de Oqupa." A minute after
  a code is sent, "¿No te llegó el código?" explains what to try and how to reach us.
- Every failure is reported to the team (never the phone number); admin@ gets an email on someone's second request
  for help in a day.
- Números → Resumen: "Personas a las que no les llegó el código SMS".

---

## 2026-11-09 — www.oqupa.com goes to oqupa.com

Jerson: "can you please solve these issues" (Search Console, 2026-11-09).

### Bug Fixes
- Search: https://www.oqupa.com/ served a second copy of the whole site, which Google reported as "Duplicate without
  user-selected canonical". Pages on www now go to the same address on oqupa.com; the app-link files stay on www so
  links to www still open the app. No visible change on oqupa.com.

---

## 2026-11-09 — The homepage says only what Oqupa does

Jerson's yes: "Fix the home page claims" (2026-11-09).

### Bug Fixes
- Inicio (homepage): removed claims the product does not back — "elimina fraudes", "Avisos verificados",
  "agentes verificados", "datos verificados", "ubicación exacta" and "miles de personas". Now: every publisher
  confirmed their phone by SMS and their email; contact is by WhatsApp; the location is exact or approximate as the
  owner chooses; the property appears on the map for people searching in Piura. The search-engine description
  matches. A test keeps the old claims out.

---

## 2026-11-08 — Mis propiedades: one main button and ⋯; the numbers say what happened; 0 bedrooms reads 0

Jerson's yes: "ship the website to production" (2026-11-08).

### UX Improvements
- Mis propiedades cards match the app's owner card: one main button and "⋯". The main button follows the listing —
  DESTACAR (green outline, ADR-042: available, not promoted) → EDITAR once boosted → VOLVER A PUBLICAR when off,
  sold or rented. Everything else is in "⋯" (Ver publicación, Editar, Compartir, Ver agentes interesados,
  Desactivar, Marcar como vendido/alquilado, Eliminar last in red). An orange dot on "⋯" when agents are interested.
  The menu opens upward near the bottom of a phone screen and is no longer clipped on a computer.
- Agent help when off is the app's AYUDA DE AGENTES box with SÍ, ACTIVAR.
- The listing numbers read what happened (ADR-054): "Se mostró N veces" and "La abrieron N veces" (Lo/Las/Se
  mostraron by property type and count), replacing Apariciones and Vistas. Counting unchanged.

### Bug Fixes
- No "Monoambiente" word (ADR-053): a bedroom count shows exactly what the owner entered, 0 included.

reCAPTCHA / App Check: unchanged.

---

## 2026-11-06 (evening) — Equipo board: priority, details, finished tasks out of the way

From the weekly meeting of 2026-11-05; Jerson: "The new dashboard looks good" (soft grey background at his request).
- A person's column shows unfinished work; "Mostrar terminadas (N)" shows the rest.
- Priority on every task (Alta / Normal / Cuando haya tiempo); the shared list puts Alta first and keeps tech debt
  and bugs in their own "Cuando haya tiempo" section.
- "Añadir detalles" / "Detalles" under every task.
- Soft grey behind the board for readability. Internal page only; rules allowing the two new fields are live.

reCAPTCHA / App Check: unchanged.

---

## 2026-11-06 — Vistas and Apariciones; the team out of analytics; boosted only while live

Jerson's yes: the "go" of 2026-11-06 for the website release (ADR-051 step 4).

### New Features
- Two numbers per listing, counted for everyone, guests included (ADR-051): **Apariciones** (a listing card half on
  screen for 1 second, once per person per Lima day) and **Vistas** (the listing opened for 2 seconds, again after an
  hour), sent through the one server counter. The owner and the team are never counted.
- Owners see their Apariciones: Mi panel "Apariciones totales — Veces que apareció en pantalla", and on Mis
  propiedades and their own listing page "N vistas · N apariciones". Buyers keep seeing Vistas only.
- Team accounts never count (ADR-050): nothing reaches GA4, Meta or TikTok while a team account is signed in; the App
  Store review account counts as team.

### Bug Fixes
- A listing reads as boosted only while isBoosted AND its end date is ahead (a refunded or lapsed boost no longer
  shows DESTACADO); days left use the app's rule.
- One refresh for every listing change: owner cards, the explore map and list, and the listing page update at once.
- Agent help says up to 3 agents may contact and the owner chooses; sentence-case menu and page labels, as in the app.

reCAPTCHA / App Check: unchanged — the new counter records the App Check token and does not require it.

---

## 2026-11-02 (evening) — Leader line for every selected listing; confirmation windows; card stays on the map

Jerson: "It looks super good… the leader line is what I was looking for" and, for the windows, "They all look great".
- Every selected listing shows its pin raised on the leader line, at any zoom (ADR-048).
- The floating listing card on tablet/computer stays fully inside the map near its edges (it was cut off at the left).
- Confirmation windows: one row of choices only when both fit, otherwise stacked full width with the action on top;
  48 px; red only for destructive actions.
- After a refused SIGUIENTE, focus reaches the first error even on slow devices (released earlier today).

reCAPTCHA / App Check: unchanged.

---

## 2026-11-02 (afternoon) — Simpler wizard, one boost, Guardados, sign-in, audit fixes (Jerson: "Promote to production")

### New Features
- The simpler publishing wizard (ADR-043 step 4, D1–D13; Jerson: "Wizard ok"): SIGUIENTE/ATRÁS, "¿Vendes o alquilas?",
  "Soy el dueño" by default, − / + counts, "Medidas" and "¿Qué tiene?" (the app's amenities), "Busca tu dirección" and
  "¿Ubicación es correcta?", Sí/No for the exact address, AGREGAR FOTOS with tap-for-cover (maximum 20), "S/ Soles" /
  "US$ Dólares", agent help moved to Mis Propiedades, drafts kept per account across tab close (photos included,
  30-day expiry). Monoambiente is built but switched off (MONOAMBIENTE_ENABLED = false) until the app that reads it
  is on most phones.
- One 30-day boost (ADR-042/045): "30 días · S/ 29.90"; no "MÁS POPULAR" badge; quieter Destacar button; no
  dashboard nudge.
- Guardados in one place with the app (ADR-046 #1): one flat list, the heart saves and un-saves; old lists move in once.
- My Location on the map; "Reportar anuncio"; the seller's number with LLAMAR and COPIAR after the contact gate;
  Eliminar on Vendido/Alquilado; "Ayuda" in the menu; "Buenas prácticas" for agents; one agent application form with
  the app; "Cambiar contraseña" in Mi perfil.

### UX Improvements
- Wizard bug fixes (ADR-043 step 3): Spanish field errors, ATRÁS and the browser's back keep everything, "120,5" and
  "1,500" read like the app, limits with plain messages, refused pins go back, one-finger page scroll on phones,
  photos that can't be used are refused at once, price kept in the draft.
- Sign-in and sign-up (ADR-046 #7–#13): phone typed any way, Peru mobiles only, one password box, terms line on both
  doors, rules in words, "¿Primera vez en Oqupa?", a profile lost at sign-up is repaired safely (create-only).
- Same words as the app: "dueño", status badges, agent tabs (Disponibles / En espera / Invitaciones / Asignadas).
- Price filter compares each listing in its own currency; US$ prices shown as US$ on the listing page.
- About 60 clearer messages: no raw server text, no English, "Sin conexión" only when offline.

### Privacy
- A publishing draft belongs to one account: cleared on sign-out, never shown to another account on a shared computer.

### Legal
- Términos and Privacidad use "destacado" and "oportunidades" instead of "boost" and "leads"; Términos section 9 says
  "agentes inmobiliarios". Their "Última actualización" dates move with this.

reCAPTCHA / App Check: unchanged.

---

## 2026-11-02 — Publishing can't make a second copy; the PUBLICAR button fills (ADR-043 step 2)

Decided by Claude under Jerson's standing instruction (2026-11-02, "Follow through with your recommendations"); on
staging since 2026-11-01, verified there by outcome (one listing per publish, lands on the new listing).

### New Features
- One publish identity per draft: pressing PUBLICAR again, retrying after an error, or refreshing can never create a
  second listing. Photos upload first (4 at a time, 30 s each); property and listing are saved together in one step.
- The PUBLICAR button fills while publishing (fast to 70%, slow to 90%, 100% and "¡PUBLICADO!" only once saved) and
  becomes REINTENTAR on failure. After publishing, the person lands on the new listing, which offers to share it.

### UX Improvements
- A specific Spanish message for each reason publishing fails (no internet, slow connection, server down, signed out,
  account not allowed, photo can't be opened, photo refused), and "Algo salió mal. Verifica tus datos y vuelve a
  intentarlo." for anything else. No message mentions duplicates (Jerson, 2026-11-02).

### Legal
- Privacidad no longer lists "Recordatorios de expiración de anuncios" among the push notifications: listings never expire and no such reminder is sent (ADR-014). Its "Última actualización" date moves with this change.

### Bug Fixes
- The owner dashboard no longer says "N caducan en menos de 7 días" (listings never expire, ADR-014); it says how many listings are not shown on the map.

reCAPTCHA / App Check: unchanged.

---

## 2026-11-01 (evening) — Legal dates update themselves

### Legal
- "Última actualización" on Privacidad and Términos is now worked out from each page's own change history when the site is built, so it can no longer go stale (Jerson, 2026-11-01). Styling-only changes are listed in `legal-dates-ignore-revs.txt` and do not move it.
- Términos now reads 24 de octubre de 2026. It had said 28 de abril de 2026 although its text changed on 24 October (IGN map credit).

### Technical
- CI checks out the full history; a shallow checkout fails the build instead of showing the build day.

reCAPTCHA / App Check: unchanged.

---

## 2026-11-01 (later) — Privacy: 2-year erasure, representative moved

### Legal
- Section 13: the deletion record is erased 2 years after an account is deleted, and each sent email 2 years after sending (ADR-039; the job is live on production since today).
- The representative for Peru now sits in section 18, Contáctanos, named once, instead of at the top (Jerson, 2026-11-01).
- "Última actualización" now reads 1 de noviembre de 2026 (it said 31 de octubre; today's privacy changes went live without it — caught by Jerson).

reCAPTCHA / App Check: unchanged.

---

## 2026-11-01 — Follow-up card, Punto de control, Peru privacy

### New Features
- "¿Pudiste contactar al dueño?" (or "al agente") card when a person comes back to the Oqupa tab after WhatsApp; follow-ups "¿El dueño te respondió?" and "¿Por qué?". Same wording and events as the app (metrics plan A11b; wording approved by Jerson 2026-11-01). Uses the follow-up server change promoted 2026-11-01.
- Números → Punto de control tab (team only): active listings, contacts and people who came back, by month.

### Legal
- Privacy page: Peru data-protection sections (Ley 29733, DS 016-2024-JUS) — representative for Peru (Jerson Jaramillo Garcia, admin@oqupa.com), bases de datos, international transfers, retention, automated decisions, rights. Registration with the ANPD requested by email 2026-11-01. Approved by Jerson ("Privacy ok").

reCAPTCHA / App Check: unchanged.

---

## 2026-10-31 (night) — Owner fixes, sold listings, and the brand pass (ADR-038)

### Bug Fixes
- Editing a hidden-address listing keeps the address private; urbanización no longer erased on edit.
- Listings with fewer than 3 photos can be edited again.
- Owners can release an assigned agent from Mis propiedades.
- An edit keeps the cover photo's blurred preview; the stored address text follows a new address.

### Listings no longer live
- Sold / rented listings show a "VENDIDO" / "ALQUILADO" banner, no WhatsApp, and "VER PROPIEDADES DISPONIBLES"; page title starts "Vendido · " / "Alquilado · ".
- Draft, unpaid, expired and deactivated listings are "Propiedad no encontrada" for strangers; the owner sees their own with a note.
- A refused contact says "Esta publicación ya no está disponible."
- Desactivar on a boosted listing asks first ("¿Desactivar esta publicación?").

### Brand (ADR-038, docs/brand-audit-2026-10-31.md)
- The deck cream #FFF9F0 everywhere (with a darker cream token for hover/fill); "PUBLICAR" for the create action everywhere.
- DESTACADO dark on amber; prices green; status badges neutral (no red); Venta/Alquiler green when selected; serif headings Regular; 404 page restyled.
- Brand tokens replace stock greys, reds and greens; about 160 accent fixes.
- Orange buttons keep white text; logo and sign-in unchanged.

reCAPTCHA / App Check: unchanged.

## 2026-10-31 (evening) — Privacy: the payment method we record

- Privacy policy's data list names the payment method we keep (tarjeta, Link, Apple Pay o Google Pay), matching section 5; never card details. Last updated 31 Oct 2026.
- reCAPTCHA / App Check: unchanged.

## 2026-10-31 (later) — Refunds and payment history in plain Spanish, Reembolsos on Números

### Bug Fixes

- Mis pagos shows "Reembolsado", "Reembolso parcial — Te devolvimos S/. X", "En disputa", "Disputa perdida" and a Spanish line for failed payments; never Stripe's English text. Refused refunds explain why in Spanish (before, every refusal showed the generic error).
- A partly refunded payment no longer offers the owner a refund button.

### New Features

- Números → Dinero: "Reembolsos" as its own series; paid checkouts and revenue stay on the day they were paid.
- Refund tracking events (requested / succeeded / refused).

### Technical

- Test pinning that the payment form keeps Apple Pay and Google Pay on.
- Staging build gets Stripe's test publishable key (staging only).
- reCAPTCHA / App Check: unchanged.

## 2026-10-31 — Metrics plan weeks 3–4: tracking, honest boost messages, one tap on a dot

### New Features

- **One tap on a dot** raises its pin on its line AND opens the listing card (ADR-036); the pin stays raised, dark, while the card is open, and drops back into its dot when the card closes. The map never zooms.
- **Tracking for the metrics plan** (Firebase Analytics only, nothing personal): realtor application and every claim attempt with its result (A8), each step of buying a boost (A9), searches with their filters and the ones that find nothing (A12a), and each signed-in person's user groups as Analytics labels (A12c — needs the `analyticsLabels` rule on production first; without it the site simply sends no labels).

### Bug Fixes

- A refused boost checkout now says the real reason ("Ya tienes un pago en proceso para esta publicación. Espera a que termine.", "Solo puedes destacar tus propias publicaciones", …) instead of the generic "Error al procesar el pago".
- "Pagar ahora" stays greyed out until a card is typed in full or a saved card is confirmed.

### Technical

- Server side ships with the oqupa functions promotion the same day (abandoned checkouts no longer lock a listing; claim attempt log; follow-up cards; nightly labels).
- reCAPTCHA / App Check: unchanged.

## 2026-10-26 — The map in words, and Guardados sin cuenta

### New Features

- **The map moves to Mapbox and speaks in words** (ADR-031–033): far out, one dot per listing with its type drawing (gold edge = destacado); from zoom 14 every listing is its own pin with type and price; tapping a dot raises its pin on a line without moving the map. No groups — only listings at the identical point share an "N aquí" pin (ADR-032). No business names on the base map.
- **VER LISTA**: the list of exactly what is in view, with Recomendados / Nuevos en el mercado / Precio / Más grandes primero; list and map point at each other; slim listing card on the map.
- **Guardados sin cuenta** (ADR-034): a visitor's heart saves in the browser; one card after the third save ("No pierdas tus guardados. Crea una cuenta"); saves move into the account once it is fully set up; "Guardados" everywhere, with a header heart and the /guardados page.
- "Departamento" everywhere for the flat type; live exchange rate for sorting by price.

### Bug Fixes

- List cards no longer cut "DEPARTAMENTO" next to long prices on a computer.
- At tablet width the header buttons no longer break onto two lines or run off the screen.
- On a phone, a visitor with saves gets the Guardados heart in the landing header.
- Clicking "N aquí" shows every listing at that spot; the map fills its box.
- Land listings' drawing on list cards showed only its flag (follow-up the same night, after checking oqupa.com).

### Technical

- End-to-end walkthrough tests (`npm run e2e`, Playwright) at computer, tablet and phone sizes; 72/72 passed against staging before this release.
- Publish form's location picker on Mapbox, verified on staging (pin placed, district filled).
- No Cloud Function, rules or index change needed; production rules verified identical to the repo.

Approved by Jerson 2026-10-25 ("push the website to production" once walked through).

## 2026-10-24 — Data credit in Términos

### Technical

- **Términos, section 17 "Créditos de datos"**: credits the Instituto Geográfico Nacional (IGN) of Peru, via OCHA HDX, for the district outlines the app now uses to place each listing in its district. Required by the data's CC BY-IGO 3.0 licence. The app's "Términos" link opens this page. Text only. Approved by Jerson 2026-10-24.

## 2026-10-24 — Email sign-up fix (website half)

### New Features

- **Google first on "Crea tu cuenta".** The email form now sits behind "Continuar con correo", like the sign-in screen and the app.
- **"¿No es tu correo? Cámbialo"** on the email step: a mistyped address can be corrected and the confirmation link goes to the new one. Confirming it ends the old session, so the sign-in screen opens with the new email filled in and "Tu correo cambió…".
- **A phone number stuck on an abandoned sign-up moves to the person who verifies it**, through the server function live since 21 Oct. A finished account's number is never taken.

### Bug Fixes

- Finishing the phone step on the website now marks the account active, as the app does; app accounts finished here were being treated by the app as unable to publish or contact.
- The profile's own email copy follows a confirmed email change.
- The "undo" link Firebase sends to the old address after a change is explained, never applied (it may be a stranger's inbox).

Hostile-reviewed twice (website and app); walked through in a browser against staging. Approved by Jerson 2026-10-24. Plan: docs/email-signup-fix-plan.md.

## 2026-10-24 — Where each new account came from (metrics plan A12b)

### New Features

- **Every new account remembers how it arrived.** At sign-up (email, Google or Apple) the website saves a small private note on the account: the campaign or source (Facebook, the flyer, WhatsApp…), whether a paid ad click was involved (never the click id itself), the listing they were on, and which sign-in method. Written once, in the same step that creates the account; production's security rules (live earlier today) refuse any later change. Only brand-new sign-ins get it; a crafted link can never block a sign-up.
- **Shared listing links are tagged** (`?utm_source=share&utm_medium=web`), so "someone shared a listing with me" counts as its own source. Old links keep working.
- **The email sign-up event carries the campaign and listing** (Firebase only; nothing new goes to Meta or TikTok).

Hostile-reviewed twice; Google door verified on Jerson's iPhone on staging. Approved by Jerson 2026-10-24.

## 2026-10-24 — "Usar otra cuenta": a way out of an unfinished account

### New Features

- **"Usar otra cuenta"** — on a phone there was no way to sign out of a half-finished account: the header hides "Salir", and the sign-up steps had no exit. Now a small link on the contact window (signed-in only) and at the bottom of every sign-up step signs out and opens the sign-in screen. From the contact window the listing is kept, so the next account lands back on it and WhatsApp opens; from the sign-up steps any pending contact is forgotten, so another person on the same phone never inherits it. Nothing is deleted. Approved and device-tested by Jerson on staging 2026-10-24.
- **Google always shows its account chooser**, otherwise switching led straight back into the same Google account.

### Bug Fixes

- **"Verifica tu número otra vez" only when the profile really said verified.** Brand-new people were told to verify "again" a number they never verified; they now read "Solo esta vez".

Released alone — A12b sign-up attribution stays on staging for its own release.

## 2026-10-24 — Clear Spanish error messages on every sign-in step

### Bug Fixes

- **A phone number already used by another account now says so.** The website said only "Error al verificar. Intenta de nuevo." — Firebase's web SDK reports that case under a different name than the one we handled. Now: "Este número ya está asociado a otra cuenta. Usa un número diferente." Found by Jerson on staging 2026-10-24.

### UX Improvements

- **Every known failure has its own sentence** on phone verification, Google sign-in, name save, email resend, profile save and account deletion (popup blocked, cookies blocked, offline, too many attempts, disabled account, expired session, and more). Anything still unknown shows its error code in brackets, so a screenshot is enough to diagnose it. The forgot-password screen never shows a code (it would reveal whether an email has an account).

Released alone — "Usar otra cuenta" and A12b sign-up attribution stay on staging for their own releases. Approved by Jerson 2026-10-24.

## 2026-10-23 — Números opens on "Esta semana"

### New Features

- **Headline tiles (metrics plan A1b).** Above the tabs, seven numbers for the last 7 complete days whatever tab or range is chosen: real contacts vs the 4-week average, share of active listings contacted in 14 days, median time to first contact, active seekers (buyers / renters), boost attach rate and lift, realtors at the monthly claim limit, and cost per contact (estimated). Fed by the nightly `buildDashboardSeries` rebuild; hidden until it carries the new numbers. Reviewed by Jerson on staging 2026-10-23.

### Technical

- **Dependency fix:** undici and zod advisories published 2026-10-23 made the CI gate refuse every build; lockfile updated (zod 4.6.7, undici 7.30.1).

## 2026-10-20 — Vendido / Alquilado on the website, the close survey, and the contact sign-up funnel

### New Features

- **Owners can mark a listing Vendido or Alquilado from the website** (Mis propiedades), with the same confirmation as the app, and put it back up later with "Volver a publicar" (asks first).
- **The close survey** (wording approved by Jerson 2026-10-20): ¿Lo vendiste/rentaste gracias a Oqupa? Sí · No · Prefiero no responder → if No, where → an optional comment. An answer is kept even if the owner closes the window after the first question. Saved by the `submitCloseSurvey` Cloud Function, live on production since earlier the same night.
- **Números → Cierres tab**: listings sold and rented now, answers, the share "gracias a Oqupa", where the others closed, and the comments. Fills in after the nightly rebuild.

### Technical

- **Contact sign-up funnel (plan task A10).** `contact_tapped`, `contact_gate_step` (gate shown, door chosen, signed in, code sent, phone verified, email verified, returned) and `contact_reveal_failed` for dead ends, named exactly as in the app. Firebase only; nothing reaches Meta or TikTok. Walked on staging in a private window 2026-10-20 (contact granted, counted, App Check present); events confirmed in GA after this release.

## 2026-10-18 — Metrics plan, week 1: richer tracking (Sam)

### Technical

- **Tracking foundation (plan task A0).** Every event the four-week metrics plan needs now exists in `analytics.ts`, named and shaped exactly as in the app so both report into one Google Analytics property. Plan-only events go to Firebase alone; nothing new reaches Meta or TikTok.
- **Events carry listing context (plan task A3).** `listing_viewed` and `contact_revealed` now include district, property type, a price band (never the exact price) and currency. Sharing a listing (link or branded card) and submitting a realtor application are tracked. No user-visible change.

## 2026-10-11 (3) — Números en pestañas

### New Features

- **The Números tab is rebuilt as five tabs** — Resumen, Buscadores, Oferta, Dinero, Publicidad — each answering one question, with one glance card per tab, line charts for trends and one switch for 7 days / 30 days / 90 days / all time. Adds app installs and uninstalls, web and app users, install sources, real contacts and boost checkouts. The team's own accounts are left out of every count. Reads `dashboardSeries/current`, rebuilt nightly by the new `buildDashboardSeries` Cloud Function; if that is missing, the previous page renders unchanged.

---

## 2026-10-11 (2) — Publicar ya no rompe la página a quien la tiene abierta

### Bug Fixes

- **A release no longer leaves returning visitors on a blank page.** Every page route was cached by browsers for an hour (the no-cache rule only matched a literal `/index.html`), so after a deploy a browser could keep running the previous release and ask for code files the deploy had removed. Those requests got the homepage HTML back as HTTP 200 under the year-long "immutable" header, which Cloudflare then kept. Now: page routes are `no-cache`, a missing `/assets/` file is a real 404, and a page that still fails to load a code file reloads itself once. The function-served paths (`/property/…`, `/descargar`, the Piura city page) keep their own caching.

---

## 2026-10-11 — Olvidé mi contraseña ya no delata cuentas; pruebas al 92 %

> Prepared for 2026-10-02 but held: website CI was red from 2026-09-11 until 2026-10-08, so none of this reached production until now.

### New Features

- **Números: web views start on 5 Aug 2026.** The views chart now says so under the chart and marks the day with a dashed line. Before it, the website's views were rejected, so totals are app-only; the jump after it is the website being counted, not growth. (Metrics plan A1a.)
- **Números access:** Sam and Sarah granted; Kaden and Libardo removed (they keep Contenido).


### Bug Fixes

- **"Olvidé mi contraseña" no longer reveals whether an email has an account** (Sarah). The August rework had the page ask the server whether the address existed and say *"No encontramos una cuenta"* when it did not — an enumeration oracle, and the reason the feature was held off production on 30 August. Her 5 September fixes removed that call and the special-cased "no account" message: the page now says the same thing for every address, and `auth/user-not-found` falls through to the generic message. The rest of the rework ships with it: proper error handling, the email trimmed before use, and a reset flow that completes.
- **Both doors of the contact gate lead to the same screen** — pinned by a test (30 Aug).

### Technical

- **Dependency audit clean** (Sarah): browserslist updated to clear the high-severity audit failures.
- **Removed the website's call to the deleted `checkAccountExists` function** — unused since Sarah's fix; the function itself was deleted on 2026-10-02.
- **Website CI green again** (Samuel, 7–8 Oct): every type and lint error in the test files fixed; coverage measured on unit-testable files only — 92 % of statements.
- **Test coverage to 50 % of statements** (Samuel, 9–11 Sep): complete suites for the services (auth, firestore, storage, boost, contact, lists, growth plan, content links, team tasks), the hooks, the stores, the schemas and the lib helpers — about fifty commits, each reviewed by a verifier pass that replaced always-passing assertions. No change to what visitors see.

---

## 2026-08-30 — El rechazo dice cuál es el problema

### Bug Fixes

- **A listing with no number is no longer the buyer's fault.** A fully verified buyer who asked for the contact of a listing whose seller never provided a number was told to verify their own phone — sent to a page with nothing left to ask them, bounced back, and the request fired again. The server now gives that case its own reason and the site says *"Esta publicación no tiene un número de contacto."* and stops there.
- **"Teléfono verificado" on the profile page and "no se pudo obtener el contacto" no longer contradict each other.** An account whose number was never actually attached to Firebase got a generic "try again" error, and trying again could not help. It now explains that the number needs verifying once more — *"verifica tu número otra vez"* — with a button that leads to the page that asks.
- **Reloading no longer demands the phone a second time.** `?reverify=phone` was read but left in the address bar, so a reload — or Back then Forward — re-armed it for someone who had just finished. It is now stripped as soon as it is read. The likeliest victim was a person waiting on the email step, which is exactly where people reload.

### Security

- **The session refreshes the moment a phone is linked.** The browser held its previous credential — the one without the number — for up to an hour, and security rules can read only the credential, never the account. Without this, anyone who verified a number and published immediately would be refused by a rule that could not yet see the phone they had just linked.
- **`unlinkPhone` removed.** It had no callers, and any future one would have produced the exact state the contact check refuses: a phone unlinked in Firebase while the profile still claims it is verified.

### Technical

- Firestore rules-test count is 285. CI recomputes it and fails the build when the prose disagrees.

---

## 2026-08-27 — Una sola puerta, el teléfono antes que el correo

### New Features

- **One entry screen for everyone.** *Continuar con Google* first; *Continuar con correo* reveals email and password on the same screen. No sign-up-vs-sign-in choice up front: Google knows; for email, the site cannot tell whether an address has an account (that is deliberate protection), so a mismatch is where both ways forward appear — create the account with that email, or recover the password. Every door — the WhatsApp gate, the header button, the register form — leads here. Magic-link accounts from before April are told how to set a password.
- **Phone before email.** The email link step sent people out of the site to an inbox before they had done anything; it is now last, and only for email/password accounts. Google accounts skip it and the name step. The code field submits itself on the sixth digit, resend waits 30 s, and a quiet line says what to do if nothing arrives.
- **The email step notices by itself** when the link is clicked — every few seconds and when you come back to the tab. The "Ya verifiqué" button, which people pressed before clicking the link, is gone.
- **Back to where you were.** After the pipeline you land on the listing you came from, and if you came to contact the seller, WhatsApp opens for you — no second tap. That stored return address expires after 30 minutes.
- **The WhatsApp button shows it is working** while it asks the server for the number.

### Security

- Both verifications stay mandatory. The server now refuses a number until the email is verified as well as the phone (deployed ahead of this change). The page refreshes the sign-in token when the email flips, so the team pages open at once.

### Technical

- `pipelineOrder.ts` (order and entry decisions as pure functions, 8 tests), `AuthPipelinePage` rewritten around it (14 tests), entry screen (6), contact return (2). Three hostile review rounds; all findings closed. Suite is 387.

---

## 2026-08-26 (3) — La puerta: "Anuncia tu propiedad" en cada página

### New Features

- **"Anuncia tu propiedad" is now the primary button in the header, on every page** — full pages, property pages and the mobile menu. Before, publishing was a plain text link on the landing page only; property pages, where the ads land, said nothing about it. A visitor is taken to create an account with the wizard remembered as the destination; a signed-in person goes straight to the wizard. Step 4 of the approved new-user path. *Anunciar* on the public site, *publicar* inside the product (brand rule of 2026-08-25); the footer link follows the same wording.
- On phones the header keeps the logo and this one button; the sign-in pill returns on wider screens (the register page and the WhatsApp gate both offer "¿Ya tienes cuenta?"). Sized with the real Gotham metrics so it fits a 360px screen.

### Bug Fixes

- **On a phone, the price took two lines and "Compartir" fell off the screen.** The price now has its own line; views, Guardar and Compartir sit on the row beneath. Unchanged on larger screens.

### Technical

- `PublishCta` in `Header.tsx`, three tests. Hostile review found the first version hidden exactly where it mattered (phones) and then overflowing; both fixed before merge.

---

## 2026-08-26 (2) — El botón de WhatsApp explica por qué pide una cuenta

### UX Improvements

- **Pressing "Escríbele por WhatsApp" without an account now says why, says it is free, and offers the account.** "Verificación requerida … necesitas iniciar sesión" read as a demand with no reason. Now: *"Para escribirle al propietario, crea tu cuenta y verifica tu número. Es gratis y toma unos minutos."* with **CREA TU CUENTA**, *Ya tengo cuenta* and *Ahora no*. Signed in with the phone still unverified: *"…verifica tu número. Solo esta vez."*; with the email link still unclicked: *"…termina de verificar tu cuenta."* — so the dialog never promises one step when more remain. The page you came from is remembered, so you land back on the listing. Step 3 of the approved new-user path; the same words ship in the app with its next release, pinned by tests on both sides. Two advisor reviews ranked this the single most effective copy change in the product.

### Technical

- `contactGate.ts` + test; `PropertyPage` reads it. Nothing about security changed — the server still refuses the number to guests and unverified people.

---

## 2026-08-26 — Quién publica el aviso, y perfiles que ya no son públicos

### New Features

- **Every property page now says who published it.** Name, photo, verified badge and member-since year, in the sidebar under the WhatsApp button — the same four things the app has shown since August. Jerson noticed the gap on staging while verifying the security change below. The card reads the listing's own copy of that information, never the owner's profile; it is hidden while an agent represents the listing, so the name next to the WhatsApp button is never the wrong person.

### Security

- **User profiles are no longer readable by the public.** Since launch, anyone could read every user's record — email, contact details — with no login. A profile is now readable only by its owner or an admin. Nothing changes on any page: the website never read those records to draw a listing, and the WhatsApp number was already handed out by the server only to signed-in, phone-verified people. *(The rule lives in the platform repo and was deployed by hand; this entry records the website side.)*
- **The admin, metrics, team and marketing allowlists now require a verified email.** The lists are generated into the security rules from `people.ts`; the generator now also demands `email_verified`, so an allowlisted address that has no account yet cannot be claimed by self-signup. Google and Apple sign-ins are always verified; email/password after the verification link. Known edge, not yet fixed: after verifying by email the browser keeps its previous token for up to an hour, so a teammate on email/password may see the team board refuse them briefly.

### Technical

- `OwnerCard` + `ownerCardFor` in `src/app/features/listings/components/`, six tests written first; `Listing` gains the four optional owner fields. Website suite is 372.

---

## 2026-08-25 — El tablero del equipo: notas largas, columnas plegables

### UX Improvements

- **Tasks can be as long as they need to be.** The limit went from 500 to 1000 characters, the field now grows with the text instead of scrolling sideways, and a counter shows where you stand from the first character — turning red in the last 100. Adding a task that was too long previously failed with "No se pudo añadir la tarea" and nothing else, which is indistinguishable from a permissions problem.
- **Long tasks no longer swallow the board.** Cards show three lines in a person's column and two in the shared list, cut with an ellipsis; a chevron expands the rest. The chevron only appears when text is genuinely cut.
- **Columns fold away.** A minimized column becomes a card with the name and how much is on that plate. Folded columns collect into one stack on the left, so folding one never reshuffles the others; whatever stays open takes the space to the right — a lone column fills it. What you fold is remembered in your own browser.
- **Columns got wider and the row scrolls sideways** instead of squeezing four onto one screen. A column narrow enough to fit four on a laptop was too narrow to read a real task in.
- Clicking a task still edits it, and the editor now grows and respects the same limit — it previously had no limit at all and could be edited into the same silent failure.

### Technical

- **Google Analytics was being blocked on oqupa.com.** The Content Security Policy allowed `*.google-analytics.com`, but GA4 also posts to `analytics.google.com` and `www.google.com/g/collect` — neither was listed, so those requests were refused and page views may not have been reaching the reports. The TikTok pixel was half-blocked the same way. All three added.
- Both error paths on the board now log the underlying failure before showing a message. Discarding it is what made a length rejection look like a permissions fault.

## 2026-08-25 — The waiting-list form is gone

### UX Improvements

- **The pop-up asking people to request Oqupa in their department has been removed.** It opened by itself five seconds after the page loaded, on every page except the map, and people in Piura who were trying to publish a property were filling it in believing it was how you publish. A form that interrupts someone mid-task gets mistaken for the task.
- The same request lived in three places — the floating pop-up, a section on the landing page, and a "Pide en tu departamento" item in the menu. All three are gone, along with the footer link and the banner call-to-action that pointed at them.
- **The Piura banner keeps its message.** "Lanzamos en Piura y aprendemos de nuestros clientes" still reads as before; only the link underneath it was removed.

### Technical

- The form had not worked since **4 May 2026**. The browser sent a field named `departamento` while the server function required `city`, so every submission was rejected, fell through to a backup path that also failed, and still told the person "¡Recibimos tu solicitud!". No notification email was ever sent, because it was queued past the point the function failed.
- The 23 stored entries — none newer than that date, all from before launch — were deleted, along with the collection's security rule, its 9 tests and the server function. The reCAPTCHA key stays in use by the bug-report form, so spam protection is unchanged.

## 2026-08-23 — Números shows the advertising, and reads at a glance

### New Features

- **Meta Ads now appear on the Números page.** What has been spent, how many people the advert reached, how often it was clicked, and — the two numbers that actually say whether the money is working — the **cost per install** and the **click-through rate**. The figures come from Meta every night alongside the rest of the snapshot, so the dashboard is the one place to see listings, users, revenue and advertising together.

### UX Improvements

- **The page was redesigned to be skimmed, not studied.** Four hero numbers lead — active listings, verified users, contact rate, boost revenue — each with its change since Monday and a 30-day trend strip, instead of ten equally-weighted tiles. The four flat trend panels became one wide chart of views and contacts, the single curve that shows whether interest turns into action.
- **Every number and chart now has a small "?"** that explains in plain Spanish what it measures and how to read it.
- **"Por operación" is a labelled bar, not a two-slice donut**, and the district chart groups everything outside the top 8 into "Otros" so it stays legible as inventory grows.
- **Districts no longer appear twice** because one owner typed "Piura" and another "piura" — the breakdown is grouped case-insensitively (and the nightly snapshot now stores it normalised at the source).

### Technical

- The snapshot type gains an optional `metaAds` block (lifetime and last-7-day windows); the page renders the section only when the block is present, so older snapshots and days Meta is unreachable degrade gracefully.

---

## 2026-08-16 — "Cuarto", not "Habitación"

### UX Improvements

- **A room for rent is now called a "Cuarto"** everywhere on the site, instead of "Habitación". It is the word people in Piura actually use, and the compact label on property cards reads "Cuarto" too rather than the abbreviated "Habita.". Nothing changed in the data — existing listings of this type are untouched and nobody needs to re-publish anything. The same change ships in the mobile app.

### Technical

- `firebase-debug.log` is no longer tracked in the repository, and is now ignored.

---

## 2026-08-13 — A click on an advert can now be traced to a published listing

### New Features

- **The site remembers how someone first found Oqupa**, and writes it onto any property they publish. Until now a visit from a Facebook advert and a visit from a friend's WhatsApp message were indistinguishable by the time the person reached the publish form — so there was no way to know whether paying for advertising produced anything. Someone can click an advert on Monday, come back on Thursday and list their house, and the listing will still carry "first arrived from the Castilla advert". The record is kept on our side rather than relying on Meta, whose own reporting only counts a result when it recognises the browser — which ad blockers, Safari and iPhones increasingly prevent.
- **Meta is now told when something real happens**: a property viewed, an owner's contact revealed, an account created, a property published. Without this an advert can be measured only by clicks, and Meta optimises for whatever is cheapest to buy, which is people who leave immediately.

### Privacy

- **The privacy policy now discloses all of it** — Google Analytics, Meta, and the note about how you arrived, including that it deletes itself after 90 days and how to remove it sooner. It previously disclosed neither analytics service.
- **No name, email, phone number or street address reaches Meta or Google.** Meta's "advanced matching", which improves their tracking in exchange for customer data, is deliberately switched off.
- The identifier Facebook attaches to an advert click is **not** stored. That a click was paid is recorded; the identifier itself is Meta's handle for a person and does not belong in our database.

### Technical

- The advert tracking runs on production only, verified by counting: the staging bundle contains it zero times, production once. Development traffic cannot pollute the advertising data.
- A test caught a fault with no visible symptom: moving between pages on the site counted as an arrival and claimed the "first arrival" slot, so a genuine advert click landing afterwards could only ever register as secondary. Every advert would have appeared to produce nothing.

---

## 2026-08-11 — Google can finally read the property pages, and the shared card stopped saying "coming soon"

### Bug Fixes

- **None of the 47 property pages were in Google.** Search Console reported 5 pages indexed and 49 not, with every property page stuck in "Discovered — currently not indexed". The page Google received had a title and a preview card and then stopped: an empty body, no words at all. Google does not store a page with nothing in it. The one page built properly for search — the Piura buying guide — indexed without trouble, which is what made the contrast obvious. Property pages now carry the heading, price, district, bedrooms, bathrooms, size, the description and every photo.
- **The card WhatsApp and Instagram show for oqupa.com advertised a launch date in the past.** It read "Lanzamiento este 4 de Mayo" and invited people to join a waiting list — on a product that had been live in both app stores for four days. Every share carried it, and nothing about a picture goes stale loudly. Replaced with a card that carries no date at all, so it cannot expire on its own.
- **Every page looked like the same page.** The homepage, /explorar and /privacy served byte-for-byte identical HTML, so Google reported "Duplicate without user-selected canonical" and had to guess which was real. Each page now states its own address.
- **The error colour was a different red from the rest of the brand** — the site used one shade, the Brand Deck and the app another.

### Technical

- Preview descriptions are cut on a word boundary instead of at a fixed character count, which is why the live card ended mid-sentence.
- Git hooks now run on every commit and push: a credentials scan on commit, and the production build before any push to a branch that deploys. The guide had described these hooks for months; they had never existed.
- The preview image is on its second filename. Cloudflare answers a missing asset path with the site's fallback page and caches that against the URL, so checking whether the new card was live before it had shipped left the first name serving HTML instead of an image.

---

## 2026-08-08 — Content that is finished but not yet scheduled has somewhere to live

### New Features

- **"Sin programar" on the Contenido tab.** Material gets made in batches and published on a different schedule, but until now a link could only ever live on a specific day. Anything without a date had nowhere to go — you either parked it on a wrong day or kept it out of the system entirely. Now it waits in its own view, with a count on the tab so it is visible without opening it.
- **Assign a day from a month grid that shows what is already there.** A plain date field makes you choose blind: you pick the 14th and only afterwards find three reels already stacked on it. Every cell lists what is already scheduled that day, so spacing decisions are made with the facts in view. The grid shows what is there and edits nothing — it is for choosing, not for changing someone else's work.
- **Move a scheduled item, or send it back.** You will schedule something to the wrong day; now there is a way back. "Quitar fecha" returns it to Sin programar without deleting anything.
- **Every link now carries a label** saying what it is — "Reel casa Castilla" — and a copy button on the address. A row of bare Drive addresses is unreadable: they all look identical and finding one meant opening several.

### Bug Fixes

- **The label and the address ran together on screen**, reading as one sentence — "Qué es (ej. Reel casa CaPega el enlace de Drive…" — because both were borderless boxes sitting flush. Each now has its own box, and the label gets twice the width of the address: a Drive address is a string you copy rather than read, while the label is the only part anyone reads.
- **The whole page sat flush against the right edge of the window.** The shell adds no side padding and every page supplies its own; this one never did.

### Technical

- One item is one record with an optional day, rather than a copy on a second list. Two copies would have to be kept in agreement by a person, and people forget.
- Before any of it was built, the one assumption underneath was checked against the real database: material with no day must never appear on the calendar. It doesn't — and the day has to be stored as an explicit "empty" rather than left out, because the database can match an empty value but not a missing one. That would have silently broken the shelf. Both facts are now permanent tests.
- A link's day used to be unchangeable by security rule. That requirement was deliberately reversed, since moving material is the point. What the rule protected is kept: a day can still only ever be a real date or empty.
- The shelf sorts in the browser rather than asking the database to sort, which avoids needing an index. A forgotten index is what shipped the dev board broken on 1 August.
- The week starts on Sunday, taken from Peru's locale data rather than assumed. A wrong guess would shift the entire grid by one day — nobody reports that, they just mis-schedule things.
- 278 security-rule tests, nine of them new.

---

## 2026-08-07 — A page for people searching "casas en venta en Piura"

### New Features

- **`oqupa.com/casas-en-venta-en-piura` is live.** Until now the only pages a stranger could find on Google were individual properties — useful if you already know what you want, useless to someone typing the phrase almost everyone actually types. This page answers that phrase directly: what a house really costs in each zone, what makes each part of the region different, and the questions a seller will not volunteer.
- **The facts came from Branko**, who lives in Piura, in a recorded conversation — then every claim was checked before publishing. One was corrected: he recalled Piura being top three nationally for murders; it is third for extortion complaints and fourth for homicides. A wrong number would have destroyed exactly the credibility the honesty was meant to buy.
- **It says which zones flood, including the expensive ones.** Miraflores is both the priciest area and a flood zone, and the page says so. Oqupa is a catalogue, not a broker for either side — being straight about a *place* is what keeps that true. The page never passes judgement on an individual property.
- **Eight real listings at the bottom**, pulled live, so the article ends inside the product rather than at a dead stop.

### Bug Fixes

- **Those eight listings were the eight OLDEST in the database.** No sort order had ever been set, so the database fell back to ordering by ID — and listing IDs start with the date they were created. Anyone publishing today could never have appeared on the page built to attract them, and nothing anywhere would have reported it. They are now the newest, with at most two boosted listings mixed in at random positions rather than pinned to the top.
- **Staging was showing a stale copy of this page for hours after each change.** The page is stored for six hours to keep it fast, which is right for the live site and useless for reviewing one. Staging now refreshes every minute.
- **A manual re-run of a deploy reported success while deploying nothing.** The deploy step only ran on an automatic trigger, so re-running by hand did the tests, skipped the deploy, and went green. Found when GitHub's outage swallowed the automatic trigger and the fix appeared to ship twice without ever going out.

### Technical

- Server-rendered rather than a normal page in the app, because the words *are* the product here: Google receives the finished text instead of an empty shell it has to run code to fill.
- Nothing on the page is hidden behind a click. Collapsing sections would have read better on a phone, but anything behind interaction is not reliably read by search engines, and ranking is the entire point.
- Every number in the summary strip is counted from the data rather than typed, so none can drift out of date and no round-sounding invented figure can appear on a page whose whole pitch is honesty.
- "Piura" means the department, not the city, so Sullana, Paita, Marcavelica and Máncora belong. Listings with no department recorded are included for now; that must reverse when Oqupa opens a second region, and a test says so.
- 40 tests covering the corrected crime figures, the flood disclosures, and the rule that the page never rates an individual listing. Verified by breaking each fix and confirming the tests catch it.
- Hero photograph by Alan Ghersi Blanco, credited in the page footer.

---

## 2026-08-05 — Google can finally see the whole catalogue

### New Features

- **`oqupa.com/sitemap.xml` now exists.** It lists the four public pages plus **every active listing**, so Google can find all of them instead of stumbling onto whichever it happens to crawl. Each listing carries the date it last changed, so a property whose price moved yesterday gets re-checked ahead of one untouched since April.
- **A proper `robots.txt`**, declaring the sitemap and keeping crawlers out of the logged-in area, where every page needs an account and indexing them would waste Google's time on the site.

### Bug Fixes

- **That address used to return a page that looked fine and was useless.** Asking for the sitemap returned a normal "OK" response carrying the website's own HTML — the app answering an address it did not recognise. Google would fetch it, find a web page where a machine-readable list belongs, and discard it. **The site has had no sitemap for its entire life and nothing ever reported it.** Found while preparing to submit it to Google, which would have failed with no obvious cause.

### Technical

- Built fresh on each request rather than as a saved file. A saved file is wrong the moment a listing is published or removed — and wrong in the direction that matters, pointing buyers at properties no longer for sale. Cached for an hour so a crawler sweep does not re-read the database each time.
- Draft, deactivated and test listings are excluded by the database query itself rather than filtered out afterwards, so a new listing state added later cannot leak in by default.
- If the database is unreachable it returns a valid short sitemap rather than an error. An error makes Google mark the sitemap broken and back off for weeks; a short one costs nothing.
- 17 tests covering the failures that happen silently — is it machine-readable rather than a web page, is every active listing present, is anything not-for-sale being advertised. Verified by deliberately breaking it and confirming the tests catch it.
- Verified on staging against the real database: 19 listings in the sitemap, 19 active in the database, nothing gated or redirecting leaked in.

---

## 2026-08-04 (4) — Short links for social bios

### New Features

- **`oqupa.com/ig`, `/tiktok`, `/fb`, `/yt`** now redirect to the property map, carrying the campaign tags that tell you which platform a visitor came from. Both short and full spellings work (`/ig` and `/instagram`), so neither has to be remembered.
- The point is the bio itself: a raw campaign-tagged URL is roughly four times longer, looks amateurish in a profile, and gets fewer taps.
- **The indirection matters more than the length.** The bio says `oqupa.com/ig` forever; where it points can be changed in `firebase.json` without touching a single social profile. Same reasoning as `/descargar` on the printed flyers, which cannot be reprinted.

### Technical

- Firebase Hosting redirects — no Cloud Function, no cold start, nothing to break.
- **302, not 301, deliberately.** A 301 is cached by browsers near-permanently, so anyone who tapped once would keep landing on the old destination after the config changed — silently defeating the indirection.
- All eight paths verified returning 302 to the correct tagged destination on staging before promotion.
- Keep `utm_source` values exactly as written: Google treats `instagram`, `Instagram` and `IG` as three separate sources and splits the numbers three ways.

---

## 2026-08-04 (3) — The website starts counting listing views

### Bug Fixes

- **The website had never recorded a single listing view.** Not few — none. View recording is protected so the counts cannot be inflated by a script, and that protection needs a key the site was never given. So every view the website reported was rejected by the server, and the error was discarded silently. Confirmed against production: the collection that tracks web views was completely empty.
- **Every view number on the platform, until today, came from the mobile app alone.** Web traffic was invisible in them.

### Why now

The six-week growth plan is about to put paid traffic on the website — the platform where the traffic actually is. Without this, the plan could not measure what any of that traffic looked at. Fixing the measurement before spending the budget rather than after.

### Technical

- The keys existed all along: dedicated reCAPTCHA v3 sites for production and staging, correctly domain-bound, created and never connected. `.env.example` already documented the variable name.
- Added by appending in CI rather than folding into the stored environment secrets — those cannot be read back, so rewriting one risks silently dropping config nobody can verify. Appending cannot.
- **Not** the waitlist form's key, which is a different reCAPTCHA site. Using that one would have produced valid-looking tokens the server rejects — failing exactly as silently as before.
- **Verified end to end on staging, not assumed:** the tracking collection held 0 records, a property page was opened in a real browser, and the record appeared — correct listing, correct user, with the 30-day dedupe stamp that stops repeat visits inflating the count.

> **Reading the numbers:** view counts on the website will rise from today. That is the same visitors finally being counted, not a marketing result. Compare against 4 August, not against last week.

---

## 2026-08-04 (2) — The map was showing 30 of 47 properties

### Bug Fixes

- **A third of the catalogue was invisible on the explore map.** Properties load 30 at a time, and the next batch only arrived when someone scrolled the **list** panel — but people using a map pan and zoom instead. So the map simply drew fewer properties, with nothing to suggest more existed. On the **Todos** tab that was 30 of 47 (**36% missing**); on **Venta**, 30 of 36.
- **It hid the oldest listings.** Properties are ordered newest-first, so the ones cut off were the April sellers — Roberto, Cesa Group, Jonathan, Victoria, Branko. The people who have waited longest for a buyer were the least visible.
- **Not a regression.** This has been true since the explore page shipped and only became noticeable once inventory passed 30 — meaning it got quietly worse exactly as recruiting sellers succeeded. It is also what made the app and the website disagree in the 2026-08-04 comparison: the pins the app showed and the website did not were properties the website had never loaded.

### Technical

- The explore hook keeps fetching until the catalogue is complete. The list still paginates visually; only the timing of the data changes. Guarded three ways against a request loop: only while another page exists, never while one is in flight, and never past a fixed ceiling.
- **The ceiling is surfaced, not silent.** Beyond it the panel states that the map is showing a subset. A quiet cap would be this same bug again with a larger number. It cannot trigger at Piura's current size; when it does, the correct fix is querying by map viewport rather than loading everything.
- Sabotage-verified: removing the auto-load fails 3 of the 4 new tests.
- **Known, not fixed here:** the mobile app has the same design and has not hit it yet — its page size is 50 against 36 sale listings. The same bug is waiting at 50 per tab.
- 334 tests pass; lint, type-check and build clean.

---

## 2026-08-04 — A guard against the class of bug that broke the property pages

### Bug Fixes

- **The admin view-switcher could crash the dashboard header.** Found by the new linter on its first run — the same mistake, still live, that had taken down every property page hours earlier. The menu returned early for non-admins *above* one of its hooks, so the moment sign-in resolved and the account turned out to be an admin, the number of hooks changed between renders and React threw. Only ever affected the two admin accounts, which is why it survived months of normal use.

### Technical

- **The site now has a linter, and it blocks the build.** There was none: CI ran a type-check and the tests, and neither can see React hook order. That is precisely why the 2026-08-03 property-page crash reached production with 323 tests passing and a green build.
- `react-hooks/rules-of-hooks` is an **error** — a violation is a page that crashes for every visitor, not a style preference. Sabotage-verified: reintroducing the exact change that broke the property pages now fails `npm run lint` in about a second, naming the cause.
- Scope is deliberately narrow. Pre-existing issues that would need a sweep through working code are warnings (10 today) rather than errors. A lint step that floods the console on day one gets ignored, and an ignored guard is worth nothing.
- Two genuine escape errors fixed in the password-symbol regex, proven behaviour-identical across every relevant character first. Note for later: that regex is **duplicated** between the validation schema and the checklist UI — if the copies ever disagree, the UI will tell someone their password is fine while validation rejects it. Worth removing that duplication.
- 330 tests pass; lint, type-check and build all clean.

---

## 2026-08-04 — Hotfix: every property page was showing "Algo salió mal"

### Bug Fixes

- **Opening any listing from the map or the list failed.** The page showed *"Algo salió mal — Ocurrió un error inesperado"* instead of the property. The map and the cards worked, so the site looked healthy; the failure was on the one screen that matters most, the detail page a buyer reaches after clicking. Broken from the 2026-08-03 contact-disclosure deploy until this fix.
- **Cause.** In ADR-015 Phase 3.4 a plain `const whatsappNumber = …` was replaced by `const [contactLoading] = useState(false)` in the same spot — which sits below the page's `isLoading` and `not found` early returns. That position is harmless for a variable and invalid for a React hook: the loading render returned before reaching it, the loaded render ran it, the hook count changed between renders, and React threw #310. It affected every listing equally; a hidden-address listing was simply the one that got clicked.

### Technical

- **A test now covers the loading → loaded transition**, which is the only moment the fault existed — either state rendered on its own passes, which is exactly why 323 tests stayed green while the live page was dead. Sabotage-verified: restoring the old arrangement fails it.
- **Follow-up, not in this release:** the project has no ESLint. `react-hooks/rules-of-hooks` flags this precise mistake and is not installed, and CI runs only the build — TypeScript cannot see hook-order errors. Tracked as its own piece of work.

---

## 2026-08-03 — Who can see this page, shown on the page

### New Features

- **Each restricted tab now says who can reach it.** Next to the title on **Números**, **Ing. de Software** and **Contenido** there is a quiet button showing a headcount; pressing it lists every person's name and email. These pages are invisible to anyone off the roster, so until now the only way to answer "who else sees this?" was to read the source — which meant nobody checked, and an access mistake could sit unnoticed indefinitely.
- **It cannot show a list that isn't the real one.** The panel reads the same single access list that the route guards and the generated Firestore rules are built from. Its tests assert the rendered list against the actual access check rather than a copied roster, so they keep holding as people join and leave. Verified by deliberately breaking the component to show everyone: 8 tests failed, which is the point.

### Access

- **Contenido goes from 2 people to 6.** Added **Hernán** (`hrn.mv11@gmail.com`), **Daniel** (`godoy.degs@gmail.com`), and **Kaden** and **Libardo**, who keep Números and gain Contenido alongside it.
- **Hernán is on Contenido only.** His removal from Números on 2026-08-01 still stands — these are two separate decisions, and there is now a test naming him and asserting he stays out of Números, because a careless roster edit is the easy way to undo that by accident.
- Firestore rules regenerated from the access list and deployed to staging and production. The Números and dev gates are unchanged.

### Technical

- The button is wired through the shared page header rather than added to three pages, so a fourth restricted tab costs one line and an unrestricted page cannot accidentally grow one.
- 323 website tests and 269 rules emulator tests pass.

---

## 2026-08-02 — Six-week growth plan inside Contenido

### New Features

- **A `Plan` view in Contenido, holding one specific action for each of 42 days.** `/app/contenido` now has a **Plan / Calendario** toggle. Plan opens by default, because the daily question is "what do I do today" — the calendar is reference material you go looking for. Today's action sits at the top with its definition of done; below it six collapsible weeks, current week open, each day tickable with a note on how it went. Runs 3 August to 13 September 2026, about 40 minutes a day, with $70 of ad budget committed in week 5 and nothing before that.
- **Why the plan looks like this.** A full production baseline taken on 2 August found Oqupa has never observed a single organic event: every listing was personally recruited by the founders, most views and contact clicks came from the team itself, and all seven payment attempts were internal. The platform's largest supplier — a verified agent with 8 photographed listings — had received zero views in fifteen days. So the plan's goal is deliberately binary: **one listing and one interested buyer that nobody on the team recruited.**

### Security / Access

- **The plan can be worked but not rewritten.** Content is seeded from `planContent.ts` with the Admin SDK. Firestore rules forbid client create and delete outright, and restrict updates to `status`, `notes`, `completedAt` and `completedByEmail` — so a browser can record progress but cannot change what a day says to do, the minutes, or the spend. Marketing allowlist only; a dev-team member cannot read it. 13 new emulator tests cover both directions.

### Technical

- Re-seeding after an edit **preserves recorded progress** — verified against staging by writing progress, re-seeding, and confirming it survived, rather than assuming it.
- The plan is 42 documents keyed by date, read whole and ordered by document id, so **no composite index is required**.
- Deploy order was rules → data → website, deliberately. The reverse order is what left the Contenido tab broken on 1 August.

---

## 2026-08-01 — Content calendar, one access list per team, tab rename

### New Features

- **`Contenido` — a month-at-a-glance content calendar for the marketing team.** One row per day of the month, each holding one or more Google Drive links, so the social team always knows where a given day's assets live. Today is highlighted, weekends are shaded, and a running "N de 31 días con contenido" counter sits in the header. Month arrows move between months. A day always shows one empty link slot; extra slots appear as links are added. Restricted to the `marketing` access area. Data lives in Firestore under `contentCalendar/{YYYY-MM-DD}`.
- **`Equipo` renamed to `Ing. de Software`** — the board is engineering-specific and the generic name read as company-wide now that marketing has its own page.

### Security / Access

- **All four access lists collapsed into one file.** Access to the admin panel, the metrics dashboard, the engineering board and the content calendar was previously defined in four separate places, each with its own copy of the emails — so adding a teammate meant remembering all four, and the lists had already begun to disagree. There is now a single roster (`src/app/features/access/people.ts`) where each person carries the areas they may enter, and every guard and every navigation item reads from it.
- **The Firestore rules copy is generated, not hand-written.** `npm run access:sync` writes the emails into `firestore.rules` between generated markers; `npm run access:check` fails if the two have drifted. The comparison is enforced in the Oqupa-Platform CI workflow, which checks out both repos and gates the rules deploy — the website repo alone does not contain `firestore.rules`.
- **Access is area-scoped, so a marketing addition cannot leak the engineering board.** Tests assert the separation in both directions, with guards against passing vacuously.

### Bug Fixes

- **Month label read "Agosto De 2026".** Tailwind's `capitalize` upper-cases every word; Spanish capitalises only the first letter. The label is now built in JS.

### Technical

- 282 vitest tests now run **in CI** on every push. They existed before but only ever executed when someone ran them locally — the same failure shape as the Cloud Functions, where 109 tests went unrun for months.
- The content calendar range-filters and orders on the same `date` field, so it needs **no composite index**.
- **Deploy note:** the Firestore rules for these collections are **not** auto-deployed. Rules AND indexes both went out manually to production. The Contenido tab was initially invisible in production because the rules were deployed but the website itself had not been promoted to `master` — deploying one half of a change looks handled and ships broken.

---

## 2026-05-17 — User-facing bug report form at /reportar

### New Features

- **`/reportar` — a low-friction page for users to report website bugs.** Three visible fields: how to contact them (email or phone), what happened, and an optional collapsible "Detalles técnicos" section. Replaces the previous pattern of just telling users to email `admin@oqupa.com`. Linked from the footer ("Reportar un problema"). On submit it sends a formatted email to `admin@oqupa.com`, which the team triages on its daily duty rotation.
- **Automatic client-error capture — users don't need to open DevTools.** A global in-memory ring buffer (`src/lib/errorBuffer.ts`, initialized in `main.tsx`) records the last 20 uncaught errors, unhandled promise rejections, and `console.error` calls. When the user opens `/reportar`, the optional technical field is pre-filled with whatever was captured before they got there, plus page URL and user-agent are attached silently. The manual "paste the console" path is kept as a desktop fallback but is no longer the primary mechanism, so no screenshot tutorial is needed.
- **Email subject routes to the on-duty developer.** Same-day refinement: the subject is `[Bug web] Para <Name>` where `<Name>` is the developer on duty that day per the team rotation (computed in America/Lima time), instead of the report's first 60 chars. Lets whoever is on rotation spot/filter their reports at a glance in the shared admin@oqupa.com inbox. The duty map is duplicated in the CF and the client fallback and must stay in sync.

### Technical

- **Submit path mirrors the proven waitlist form.** Primary: reCAPTCHA Enterprise token (`bug_report` action) → new `submitBugReportWithCaptcha` Cloud Function, which verifies the token server-side (score ≥ 0.5, same threshold as `submitWaitlistWithCaptcha`) and writes the `mail` doc with the Admin SDK. Degraded fallback when reCAPTCHA is unavailable: direct client write to the public-create `mail` collection. Either path produces the same email via the Trigger Email extension.
- **User input is HTML-escaped** in both the Cloud Function and the client fallback before going into the email body — bug reports contain free-form text and console dumps, which the existing (unescaped) waitlist code would have mangled or allowed injection through. The waitlist code was intentionally left as-is; the flaw was just not replicated.
- New files: `src/pages/BugReportPage.tsx`, `src/hooks/useBugReportForm.ts`, `src/lib/errorBuffer.ts`. Route `/reportar` added in `App.tsx`; footer link added; `firestoreService.submitBugReport()` added. 254/254 vitest pass; `tsc -b && vite build` clean.
- **Deploy note:** the `submitBugReportWithCaptcha` Cloud Function is **not** auto-deployed by CI — it was manually `firebase deploy --only functions:submitBugReportWithCaptcha`'d to **both** `oqupa-staging` and `oqupa-production`, each followed by the required `gcloud run services update submitbugreportwithcaptcha --no-invoker-iam-check` (GCP org policy blocks `allUsers` invoker bindings on new 2nd-gen callables). CF code is committed in the `oqupa` repo (`functions/index.js`).
- **Known environment caveat:** email delivery is **production-only**. `oqupa-staging` has no Trigger Email extension installed, so on staging the `mail` doc is written but never sent (identical to the waitlist form's staging behavior). This feature was therefore validated directly on production, the same way the waitlist form was.

---

## 2026-05-13 — Move /numbers metrics dashboard behind an allowlisted dashboard tab

### Security / Access

- **The team metrics dashboard is no longer a public URL.** Shipped the v2 follow-up promised in the 2026-05-12 entry. Previously `oqupa.com/numbers` was an unlinked-but-public page (`noindex`, but reachable by anyone who had the URL) and the backing `publicMetrics` collection allowed `read: if true` — so active-listing counts, lifetime boost revenue, contact rates, and district breakdowns were exposed to anyone who guessed the path. The page now lives at `/app/numbers` as a gated tab inside the authenticated dashboard shell, restricted to a small email allowlist of teammates. Non-allowlisted authenticated users are redirected to `/app`; the old public `/numbers` route now `<Navigate replace>`s to `/app/numbers` so existing bookmarks still resolve (through `AuthGuard` + `MetricsGuard`). The Flutter app is intentionally untouched — this is web-only.
- **`publicMetrics` Firestore rule tightened** from open read to an email allowlist: `read: if request.auth != null && request.auth.token.email.lower() in [...]`. Writes were already server-only (the `snapshotPlatformMetrics` Cloud Function uses the Admin SDK and bypasses rules). Verified post-deploy: an anonymous Firestore REST read of `publicMetrics` returns `403 PERMISSION_DENIED`.

### Technical

- **New `MetricsGuard`** (`src/app/components/guards/MetricsGuard.tsx`) mirrors `AdminGuard`: a `METRICS_ALLOWED_EMAILS` list + `isMetricsAllowedEmail()` helper, case-insensitive (lowercased) matching. `Capabilities` gains `isMetricsViewer`, wired so the "Números" sidebar/bottom-tab entry only renders for allowlisted users. Access is tied to the **real** user, not the admin "view-as" simulation, so an admin debugging as another role does not see revenue numbers.
- **The allowlist now lives in two files that must be kept in sync** — `MetricsGuard.tsx` (UI gate) and `firestore.rules` `match /publicMetrics/{date}` (data gate). This invariant is documented in `Oqupa-website/CLAUDE.md` → "Internal metrics dashboard". Editing one without the other produces either an empty/error dashboard or a hidden-but-readable collection.
- **`NumbersPage.tsx` → `src/app/features/metrics/pages/MetricsPage.tsx`.** Same charts, adapted for the dashboard shell: topbar title/subtitle via `useSetPageMeta` (snapshot date pulled from Firestore), in-page `<h1>` and the `noindex` meta hack dropped (it is behind auth now). Still `React.lazy()`-loaded so `recharts` stays in its own chunk; non-viewers never download it (`MetricsPage` chunk ≈ 9 KB gzipped, charts vendor chunk loads on demand).
- **Tests:** new `MetricsGuard.test.tsx` mirrors the `AdminGuard` suite (loading, non-allowlisted redirect, allowlisted render, case-insensitive match, helper unit tests). 254/254 vitest pass; `tsc -b && vite build` clean.
- **Deploy note:** `firestore.rules` is **not** auto-deployed by CI — it was manually `firebase deploy --only firestore:rules`'d to **both** `oqupa-staging` and `oqupa-production` alongside the master push that auto-deployed the website. Any future allowlist edit must repeat that manual rules deploy to both projects.
- **Cloudflare cache caveat (one-time, expired):** the SPA HTML at `oqupa.com/numbers` is Cloudflare-cached `max-age=3600`, so for up to ~1h after deploy a stale client could still hit the old bundle and see an error state (the rule was already tightened, so the data fetch failed closed — no leak). Resolved within the hour as the cache rotated.

---

## 2026-05-13 — Clearer reCAPTCHA failure copy on phone verification

### UX Improvements
- **More actionable error message when the security check fails during phone-number entry.** When Firebase Auth returns `auth/captcha-check-failed` or `auth/missing-client-identifier` (the codes raised when the in-browser reCAPTCHA token can't be produced — typically because an ad blocker or privacy extension is blocking the Google reCAPTCHA script), the previous copy ("La verificación de seguridad falló. Recarga la página e intenta de nuevo. Si persiste, intenta desde otro navegador.") told the user something was wrong but not what they could do about it. New copy names the likely cause and gives three concrete recovery steps in priority order: "La verificación de seguridad de Google falló. Suele ser un bloqueador de anuncios o una extensión del navegador." followed by "Recarga la página, prueba en modo incógnito, o desde Chrome o Safari. Si persiste, escríbenos a admin@oqupa.com." Incognito mode resolves the extension-blocker case in one click — the most common cause — and the admin@oqupa.com fallback gives users a real support channel when everything else fails. Surfaced in `src/lib/authErrors.ts` so both phone-verify entry points (`AuthPipelinePage` during signup and `ProfilePage` when adding a phone later) pick up the new wording automatically.

### Technical
- Touched: `src/lib/authErrors.ts` only (4-line copy diff).
- No behaviour change, no new dependencies, TypeScript build passes (`tsc -b && vite build`).
- **Security: `npm audit fix` lockfile bumps.** Recently published advisories against `protobufjs` (one HIGH, six total CVEs covering DoS, prototype pollution, code injection in generated toObject, and unsafe-option-path issues) plus moderate `postcss` and `@protobufjs/utf8` advisories tripped the CI `npm audit --audit-level=high` gate. Patch-level updates within existing semver ranges restore a clean audit: `protobufjs` 7.5.5 → 7.5.8, `@protobufjs/codegen` 2.0.4 → 2.0.5, `@protobufjs/inquire` 1.1.0 → 1.1.1, `@protobufjs/utf8` 1.1.0 → 1.1.1, `postcss` 8.5.9 → 8.5.14. No `package.json` changes (lockfile only), no behaviour change, build still passes. protobufjs is a transitive dep of `@grpc/proto-loader` → `@firebase/firestore`; postcss is a dev-only Tailwind dep.

---

## 2026-05-12 — Internal team metrics dashboard at oqupa.com/numbers

### New Features
- **Daily-snapshot metrics dashboard for the team.** New unlinked route at `oqupa.com/numbers` showing the platform's live numbers in one page. Renders five KPI tiles (active listings, verified users, total listing views, total contact clicks with derived contact-rate %, and lifetime boost revenue in S/.), four time-series charts (active listings, verified users, views & contacts, cumulative revenue) plotted over the last 90 daily snapshots, and three current-state breakdowns of active inventory (operation type donut, property type bar, top-10 distrito bar). The page is intentionally unlinked from the rest of the site and sets `<meta name="robots" content="noindex, nofollow">` so it stays out of search results. The team finds it by knowing the URL — no auth gate at v1 since numbers are low; an email-allowlist gate is documented as a v2 follow-up.

### Technical
- **New Cloud Function:** `snapshotPlatformMetrics` (in `oqupa/functions/`, deployed to `southamerica-east1`, scheduled daily at 03:30 Lima). Aggregates `listings` + `users` + completed `payments` via Admin SDK (bypasses rules so payment PII never reaches the client) and writes a single doc per day to `publicMetrics/{YYYY-MM-DD}`. Doc holds only aggregated counts and group-bys — no PII, no per-user fields. Property-side fields (`propertyType`, `location.distrito`) are pulled by batched `db.getAll(...)` over chunks of 30 since listings only carry a `propertyId` reference. Failure mode is graceful: a crashed run produces a one-day chart gap and nothing else. Scale ceiling at the current in-memory pattern is roughly 100k listings.
- **New Firestore rule:** `match /publicMetrics/{date}` allows `read: if true` and blocks all writes — clients can read aggregated dashboard data but cannot tamper with what the dashboard sees; only the Cloud Function (Admin SDK) populates the collection.
- **New website page** at `src/pages/NumbersPage.tsx` + data hook `src/hooks/useNumbersData.ts` reads the last 90 days from `publicMetrics` ordered by `date` desc. Uses `recharts` for all chart rendering.
- **Bundle-size hygiene:** `NumbersPage` is `React.lazy()`-imported and `recharts` + d3 transitive deps are split into a dedicated `charts` chunk via `vite.config.ts` `manualChunks`. Visitors to the public site do not download the ~90 KB gzipped chart code; main bundle is unchanged.
- **Production seeding:** the function was manually triggered post-deploy so the first snapshot exists immediately rather than waiting for tomorrow's 03:30 schedule. Subsequent days run automatically.

---

## 2026-05-10 — Property Page Redesign + App Store Launch on Web

### New Features
- **App Store + Google Play badges** are now live on the website, since the Oqupa mobile app shipped on both stores (iOS released 2026-05-07, Android shortly after). Two new pieces are reusable across the codebase: `src/lib/appStoreLinks.ts` exports the canonical store URLs (App Store ID `6758535934`, Android package `com.oqupa.app` — both auto-redirect users to their region's store), and a new `<AppStoreBadges />` component renders custom Tailwind pills with the Apple wordmark and the four-color Google Play triangle, opens in a new tab, accepts a `className` for layout. The badges currently render in two surfaces:
  - **PropertyPage right-column banner** — replaces the pre-launch "App movil disponible el 11 de Mayo / Avisarme cuando este lista" placeholder. Banner copy rewritten for the launched state ("Descarga la app de Oqupa · Busca propiedades y publica las tuyas desde tu celular"), badges centered.
  - **Footer (every page)** — new "DESCARGA LA APP" subhead block in the left brand column, badges left-aligned next to the logo + tagline so they're reachable from any page.

### UX Improvements
- **PropertyPage two-column layout on desktop.** The detail page below the gallery used to stack everything in a narrow `max-w-2xl` (~672px) column, leaving the WhatsApp CTA buried at the bottom of the scroll on widescreen monitors. It's now a two-column CSS grid (`lg:grid-cols-3`) inside a `max-w-6xl` container that matches the gallery width:
  - **Left column (lg:col-span-2, scrollable):** price + Destacado badge in the header row, location, feature badges, description.
  - **Right column (lg:col-span-1, sticky below the navbar):** WhatsApp CTA, owner-only boost CTA / status block, app-download banner. `lg:sticky lg:top-24 lg:self-start lg:h-fit` on the aside is what makes the sticky behavior work inside a CSS grid item.
  - Mobile and tablet (`<lg`) stay single-column — same look as before.
  - A subtle 1px hairline (`lg:border-l lg:border-border lg:pl-8`) divides the columns at the `lg` breakpoint only.
- **View count surfaced on listing pages.** `listing.viewCount` (already populated by the App-Check-enforced `recordListingView` Cloud Function) had no UI. It now appears as "N vistas" with an Eye icon in the price-row header next to the share button.
- **Share button is now a pill, not an icon.** The circular share-icon button is replaced by a "Compartir" Subhead-styled rounded-full pill button — more discoverable inside the wider header row, matches the existing border / hover treatment.
- **WhatsApp CTA refresh:** copy changed from "Contactar por WhatsApp" → "Escríbele por WhatsApp" (with the í tilde), font dropped from `text-lg` → `text-sm` and `whitespace-nowrap` added so it stays on one line in the narrower right column. Two helper notes attached just below the button: a no-intermediaries assurance ("Tu mensaje llega directamente a quien publica el aviso. En Oqupa no hay intermediarios") and an etiquette nudge ("Tip: tu mensaje ya incluye la dirección. Cuéntale cuándo te gustaría visitarla").
- **Header + Footer "Publica Gratis" now goes straight to the listing wizard.** Both links used to scroll to the legacy `#precios` section anchor. They now route to `/app/listings/new` with a `setReturnUrl('/app/listings/new')` stash so anonymous users bouncing through `/app/login` land back in the wizard after sign-in — same flow as the hero's "Publicar mi propiedad". The `NavLink` interface in `Header.tsx` was extended with an optional `beforeNavigate?: () => void` so route links can carry a side-effect cleanly.
- **Expansion popup gains a context line.** The collapsed orange "PIDE OQUPA EN TU DEPARTAMENTO" bar was ambiguous to first-time visitors who didn't know Oqupa is Piura-only. A small "Por ahora disponible solo en Piura" caption (white at 80% opacity, sentence case, leading-tight) now sits above the bold uppercase title so the CTA is contextualised correctly. Bar padding tightened (`py-3.5` → `py-3`) to keep the footprint roughly the same.

### Bug Fixes
- **Hero desktop "Publicar mi propiedad" no longer drops signed-in users on the landing page.** The desktop button at `HeroSection.tsx:60` had `onClick={() => { stashPublishReturn(); setReturnUrl(location.pathname) }}` — the second `setReturnUrl` call was clobbering the first, so anonymous users who clicked Publicar bounced through `/app/login` and then landed back at `/` instead of `/app/listings/new`. Removed the redundant call (mobile was already correct), cleaned up the now-unused `useLocation` import.
- **Listing-edit `operationType` payload fix (carried from 2026-05-08).** The website's listing-edit flow had been omitting `operationType` from the `updateListing()` call since launch. Property doc was getting the new value on every edit but the listing doc kept the old, pinning any home-map query result to the wrong tab. Affected ~3% of active listings on production at the time of the diagnostic. After this release no NEW listings can drift; existing diverged listings still need the Phase 3 reconciliation pass.

### Technical
- New files: `src/components/AppStoreBadges.tsx`, `src/lib/appStoreLinks.ts`.
- Touched: `src/pages/PropertyPage.tsx` (the bulk of the diff — 398 → 524 line range refactor), `src/components/landing/HeroSection.tsx`, `src/components/landing/ExpansionPopup.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/Footer.tsx`.
- No type changes: `Listing.viewCount` already existed, no new dependencies, `lucide-react` `Eye` icon imported alongside the existing `Sparkles`.
- TypeScript build passes (`tsc -b && vite build`).

---

## 2026-05-04 — Launch Day Email Campaign

### New Email Infrastructure
- **Sent the May 4 launch announcement** to 37 recipients (9 waitlist-only + 28 existing users, deduped by email). Hand-coded brand-aligned HTML with monochromatic orange-gradient feature cards, Roboto Serif heading + Gotham body via self-hosted `@font-face`, Apple/iCloud-friendly meta tags (`format-detection`, `x-apple-data-detectors` reset, `mso-line-height-alt` for Outlook), VML pill CTA fallback, and a "view in browser" link.
- **Static landing page** `public/email/launch.html` for the view-in-browser link, generated by `sed` substitution from the canonical template at `email/launch-2026-05-04/index.html`.
- **Hero asset** `public/email/launch-hero.jpg` (1200×625 JPEG, 198 KB, downscaled from the 3024×1576 `explorar` page screenshot). Filename is intentionally distinct from the earlier `explorar.jpg` because Cloudflare had cached a stale HTML response for that URL after Firebase Hosting's SPA fallback fired pre-deploy.

### Technical
- `email/launch-2026-05-04/send.cjs` — node script that reads waitlist + users from production Firestore, dedupes by email, personalizes per recipient, and queues mail docs into the `mail` collection (handled by the firestore-send-email extension via Gmail SMTP). Idempotency lock at `campaigns/may4_launch.sentAt`. Dry-run by default; `--test=<email>` for QA; `--send` for the real campaign.
- `email/launch-2026-05-04/README.md` — full design + engineering rationale, sender setup, send process, known limitations.
- Configured `equipo@oqupa.com` as a Workspace alias on `admin@oqupa.com` for the sender identity. Inbound to `equipo@` lands in admin@'s inbox; Gmail auto-registered it as a Send-As alias so the SMTP relay accepts the rewritten From header without DMARC issues.
- Removed the stale `public/email/explorar.jpg` (replaced by `launch-hero.jpg`). The deploy ships clean.

---

## 2026-05-04 — Launch-Day Landing Page Cleanup

### UX Improvements
- **Hero now uses two direct CTAs.** Dropped the "4 de Mayo / 11 de Mayo" date stack and the modal-mediated flow. Both desktop and mobile heroes show "Publicar mi propiedad" → `/app/listings/new` (anonymous visitors are routed through `/app/login` and bounced back via the `setReturnUrl` mechanism) and "Explorar Piura" → `/explorar`. This removes the pre-launch "adelántate" / "11 de mayo" framing that was incoherent on launch day.
- **Waitlist UI repurposed for expansion-city interest.** The platform launched in Piura today, so the "lista de espera" framing no longer fits. The same UI is now an expansion-interest signup: heading "Lleva Oqupa a tu departamento" with a `<select>` dropdown of Peru's 24 departamentos + Callao (excluding Piura). The floating popup, the in-page section, and the navigation link all share the new framing. Submit button: "Quiero Oqupa en mi departamento". Section anchor: `#lista-espera` → `#expansion`.
- **Footer column heading "Lanzamiento" → "Plataforma"**, and its first link "Lista de Espera" → "Pide en tu departamento" pointing at `#expansion`.
- **Header sign-in CTA tildes** (desktop + mobile): "Iniciar Sesion" → "Iniciar sesión". Slipped the prior tildes pass since it lives in the layout, not the auth pipeline.
- **PiuraOnlyBanner copy** moved from the pre-launch "Estamos lanzando" to the present-tense "Lanzamos en Piura". The "Estás fuera de Piura?" link now scrolls to the in-page expansion form instead of opening a `mailto:` draft.

### Removed
- `src/components/landing/SocialProofSection.tsx` — was never imported anywhere; dead code from a prior design.
- `src/components/landing/PostPropertyModal.tsx`, `src/components/landing/SearchPropertyModal.tsx` — both modals were intermediate "are you sure?" dialogs added for the pre-launch teaser. With the hero CTAs going direct now, they have no reason to exist.

### Technical
- New `src/lib/peruDepartamentos.ts` exports the canonical list (excluding Piura) used by the dropdown and form validation.
- Renamed `WaitlistSection` → `ExpansionSection`, `WaitlistPopup` → `ExpansionPopup`, `useWaitlistForm` → `useExpansionForm`, `useWaitlistPopup` → `useExpansionPopup`. Internal pubsub event name (`expand-waitlist-popup`) and the Firestore collection name (`waitlist`) were intentionally **not** renamed — the latter would force a Trigger Email rule update and a data migration for zero functional gain. The data shape inside changed: `WaitlistEntry.city` (free text) → `WaitlistEntry.departamento` (allowlist value), and the `budget` field was dropped (always empty). Email subject/body updated to "Solicitud de expansión: {departamento}".
- 244/244 tests still pass — no logic changed, the form rewrite stayed compatible with existing assertions because no tests targeted the legacy waitlist form directly.

---

## 2026-05-04 — Spanish Typography Pass on Auth Pipeline

### UX Improvements
- **Tildes restored across every auth page**: All user-facing strings on `/app/login`, `/app/register`, `/app/forgot-password`, `/app/auth/complete`, `/app/auth/set-password`, and the four-step `/app/verify` pipeline now carry their proper Spanish accents (contraseña, teléfono, número, código, sesión, verificación, página, política, términos, etc.) and inverted question marks where appropriate (¿Cómo te llamas?, ¿Olvidaste tu contraseña?, ¿No tienes cuenta?, ¿Ya tienes cuenta?). Buttons follow Spanish sentence-case ("Crear cuenta", "Iniciar sesión", "Volver a iniciar sesión") instead of title-case.
- **Form validation messages, toast notifications, and Firebase error mappings updated** to match: every entry in `authSchema.ts` and every catalog in `authErrors.ts` (login, register, phone, magic-link, forgot-password) now uses correct Spanish accents.

### Technical
- Tests refreshed to assert against the tilde'd strings (`/cómo te llamas/i`, `/correo válido/i`, `/aún no detectamos/i`, etc.). 244/244 still passing — no logic changed.

---

## 2026-05-04 — Web Signup Flow + Email Verification Gate

### New Features
- **Account creation on the web**: New `/app/register` page with email + password + confirm-password. The page existed originally but was deleted in the magic-link migration (2026-03-08, commit `5b10cf9`) and never restored when magic-link itself was retired — so the website had no path for new users to create an account at all. The login page now also surfaces a "No tienes cuenta? Crea una" CTA below the forgot-password link, and the register page links back to `/app/login` for users who already have an account.
- **Email verification is now enforced**: After registration, the user lands on the existing post-auth pipeline at `/app/verify`, where a new first step ("Verifica tu correo") gates the rest of the flow. The step shows the user's email, a "Reenviar correo" action (re-sends the Firebase verification link), and a "Ya verifique" button that reloads the Firebase user and advances on success or shows "Aun no detectamos la verificacion" on failure. The pipeline is now 4 steps (email → name → phone → SMS code) instead of 3.

### Security
- **Dashboard blocks unverified email**: `VerifiedGuard` previously checked only name + phone. It now also redirects to the pipeline when `firebaseUser.emailVerified === false`, closing a gap where legacy accounts or users who manually navigated past the pipeline could reach the dashboard with an unverified email. Mid-registration users (Firebase auth user exists but Firestore doc hasn't loaded yet) are also redirected to the pipeline instead of being waved through to the dashboard.
- **GuestGuard treats unverified email as "not fully verified"**: An already-logged-in user landing on `/app/login` is sent to `/app/verify` (not the dashboard) until email + name + phone are all done.

### UX Improvements
- **`SetPasswordPage` verifyEmail success now has a "Continuar" button**: When the verification action link is clicked in the same browser as the open signup session, the success screen sends the user back to `/app/verify` with one click instead of asking them to navigate manually. The "vuelve a la app de Oqupa" copy is preserved as a hint for users who clicked the link from a different device.

### Technical
- New `authService.sendEmailVerificationToCurrentUser()` (continueUrl `/app/verify`) and `authService.reloadCurrentFirebaseUser()`.
- New `authStore.refreshFirebaseUser()` action so a verification flip done in another tab is visible without a sign-out/sign-in cycle.
- New `getRegisterAuthError()` mapping in `lib/authErrors.ts` covers `email-already-in-use`, `invalid-email`, `weak-password`, `operation-not-allowed`, `too-many-requests`, `network-request-failed`, plus a generic fallback.
- 23 new tests (`RegisterPage.test.tsx` 15 cases + `lib/authErrors.test.ts` 8 cases) plus extended coverage on `AuthPipelinePage`, `VerifiedGuard`, `GuestGuard`, and `PasswordLoginPage`. 244/244 passing.

### Deployment Notes
- **Firebase Console action URL must be customized per project** for the verification email link to land on our Oqupa-branded `SetPasswordPage` instead of Firebase's default English hosted page. Production: already set to `https://oqupa.com/app/auth/set-password`. Staging: still pending — the email currently uses the default `https://oqupa-staging.firebaseapp.com/__/auth/action`. To fix, go to Firebase Console → Authentication → Templates → Email address verification → pencil → "customize action URL" → set to `https://oqupa-staging.web.app/app/auth/set-password`. Same console also lets you change the email language to Spanish (Latin America).

---

## 2026-04-25 — Staging Image URL Fix + AnimatedImage Fallback

### Bug Fixes
- **Photos render correctly on staging again**: Listing detail pages and explore-page thumbnails on `oqupa-staging.web.app` had been silently broken since the R2 migration on 2026-04-12 — image URLs were being constructed with the production-only `/cdn-cgi/image/...` Cloudflare Image Transformation prefix pointing at the production CDN host. That path only works on origins served behind Cloudflare; staging Firebase Hosting silently fell through its catch-all SPA rewrite and returned HTML for every image request, leaving `<img>` elements at zero dimensions. The view-side URL builder now branches on `import.meta.env.MODE === 'production'` instead of `import.meta.env.PROD` (which Vite sets `true` for any `vite build`, regardless of which environment the build targets).
- **`AnimatedImage` no longer hides failed loads**: The component starts at `opacity-0` and only fades in when `onLoad` fires — but failed loads (404, DNS error, CORS block) never fire `onLoad`, so the element stayed invisible with no broken-image icon. Added an `onError` handler that renders a fallback `<div>` with the lucide `ImageOff` icon and "No se pudo cargar la imagen" copy. Surfaced while debugging the staging image issue above; would have made the bug obvious from page one.

### Technical
- **CI: staging build now uses `--mode staging`**: `.github/workflows/deploy.yml` explicitly passes `--mode staging` to `npm run build` for the staging deploy, so `import.meta.env.MODE === 'staging'`. Production deploy still uses the default mode (`'production'`). Both branches are constant-folded by Vite, so the inactive code path is eliminated from the bundle (verified: staging bundle has no `cdn-cgi/image` string, prod bundle has no `images-staging.oqupa.com` string).
- All 153 existing tests still pass — Vitest defaults to `MODE='test'` which evaluates the staging branch the tests already assert on.

---

## 2026-04-24 — Listing Wizard: Photos Step + Drag-and-Drop Reorder

### New Features
- **Photos are their own wizard step**: The publish flow is now 5 steps — Tipo → Detalles → Ubicación → Fotos → Precio — instead of cramming photos onto the location step. The Fotos step has a dedicated Roboto Serif page heading and a square-thumbnail grid (2 columns on mobile, 4 on desktop).
- **Drag-and-drop photo reorder**: Built on @dnd-kit. On desktop, click-and-drag any tile to reposition; on mobile, long-press (200ms) to pick up. The dragged tile shows a lifted, shadowed preview while the original dims. A subtle hint under the count tells users how to reorder on each platform.
- **Minimum 3 photos before publishing**: The "Continuar" button is disabled until at least 3 photos are present. A live counter ("Sube al menos 3 fotos para continuar (N/3)") shows progress toward the threshold.

### UX Improvements
- **Cover is implicit at position 0**: The first photo is the cover. To change the cover, just drag any photo to the first slot. The `PORTADA` badge (orange, uppercase, tracking-[1px]) marks whichever photo is in position 0.
- **Cleaner tile chrome**: Removed the per-tile chevron-arrow buttons and "Hacer portada" labels — drag-to-reorder + drag-to-position-0 cover both jobs without crowding the grid.
- **Spanish keyboard accessibility**: Tab to a tile, press Space/Enter to pick it up, arrow keys to move it, Space again to drop or Esc to cancel. The screen-reader live region announces every step in Spanish ("Recogiste la foto N de M", "Foto N sobre la posición M", etc.).
- **Reduced-motion support**: The drop animation is instant when `prefers-reduced-motion: reduce` is set.

### Bug Fixes
- **photoBlurHashes drift after edit-mode reorder**: Editing a listing that uploaded N new photos used to write only the new hashes to `photoBlurHashes`, so existing photos lost their hashes and the cover-photo blurhash could end up pointing at the wrong image. Submit now builds the full ordered hash array using the same mapping that produces `photoKeys`, so both arrays are always written together and aligned.
- **Removed photos no longer orphan in R2**: Deleting an existing photo in edit mode used to drop it from Firestore but leave the R2 object behind. The wizard now diffs against a snapshot taken at edit-init and calls the new `deleteR2Objects` Cloud Function for any keys the user removed (best-effort — failure is logged, doesn't roll back the listing update).
- **Photo upload CSP block**: `browser-image-compression@2`'s web worker fetches itself from `cdn.jsdelivr.net` at runtime, but that host wasn't in our `script-src` allowlist — so compression silently failed and uploads broke. Added the host to the CSP. Surfaced by end-to-end testing of the new wizard.

### Technical
- New `usePhotoQueue` hook centralises the unified photo queue (existing URLs + freshly-picked Files), preview-URL memoization, and the submit-shape splitter that produces `photos`, `existingPhotoUrls`, `existingPhotoBlurHashes`, and the `photoOrder` mapping.
- Photo step decomposed into `PhotoStep`, `PhotoGrid`, `PhotoTile`, `PhotoDropzone`. `WizardStep4.tsx` is now a thin re-export so the page-level slot stays stable.
- New `storageService.deleteR2Photos(objectKeys)` wraps the `deleteR2Objects` callable for batch R2 cleanup.
- Form store gains `existingPhotoBlurHashes` (parallel to `existingPhotoUrls`) and `originalExistingPhotoUrls` (snapshot at edit-init for the delete diff).
- 15 new tests for `usePhotoQueue` and `PhotoGrid` covering reorder, blurhash alignment, gating hints, cover badge, and the Spanish aria-labels.

### Deployment Notes
- **R2 CORS update required**: The R2 buckets need `https://oqupa.com`, `https://*.oqupa.com`, `https://oqupa-production.web.app`, and `https://oqupa-production.firebaseapp.com` in their `AllowedOrigins`. Without this, photo uploads from production will hit a CORS preflight wall. Update via Cloudflare dashboard → R2 → bucket → Settings → CORS Policy.

---

## 2026-04-24 — Anonymous Listing View Tracking

### New Features
- **Listing views now count anonymous visitors**: `listing.viewCount` previously only incremented for signed-in users, massively undercounting real traffic from social shares, search, and direct links. Views now count for every unique device per day, matching how most real-estate browsers actually arrive at the site.

### Technical
- **Unified view tracking through a Cloud Function**: New App-Check-enforced `recordListingView` callable in `southamerica-east1` handles views from both authenticated and anonymous visitors. Server-side dedupe is one-view-per-day keyed on `uid` for signed-in users and on a persistent localStorage `clientId` (UUID) for anonymous visitors. Owner self-views are filtered server-side.
- **Firestore App Check enabled** with reCAPTCHA v3 as the attestation provider on both staging and production web apps. New `VITE_RECAPTCHA_APPCHECK_KEY` env var required; see CLAUDE.md for setup.
- **New server-only `listingViewDedupe` Firestore collection** stores one dedupe doc per `{principal, listingId}` per day. A 30-day TTL policy on the `expiresAt` field prunes old docs automatically.
- **Pinned App Check debug token** via optional `VITE_APPCHECK_DEBUG_TOKEN` in `.env.development` keeps the token stable across local dev sessions so it only needs to be registered in Firebase console once.

---

## 2026-03-14 — OAuth Sign-In, Map & Validation Improvements, Header Consistency

### New Features
- **Apple & Google OAuth sign-in**: Added social login buttons with official logos on the login page
- **US phone number support**: Country code selector now supports +1 (US) in addition to +51 (Peru), with a chevron indicator
- **Pre-publish validation**: Listings are validated before activation — incomplete listings show specific error messages instead of silently failing

### UX Improvements
- **Header always has cream background**: Landing page header no longer starts transparent — consistent `#FFFAF5` background from the start
- **Nav links match page order**: Reordered to Explorar → Publica Gratis → Lista de Espera → Contacto
- **"Mi Perfil" in landing page menu**: Logged-in dropdown now shows Mis Propiedades, Mi Perfil, and Salir
- **Context-aware app menu**: On profile page shows "Mis Publicaciones"; on other pages shows "Mi Perfil" + "Mis Publicaciones"
- **Consistent header sizing**: App layout logo enlarged from `h-8` to `h-12` and header uses padding-based height to match landing page
- **Logo always links home**: App layout logo now navigates to `/` instead of `/app`
- **Map pin UX**: Improved map marker interaction and placement behavior
- **WhatsApp message formatting**: Property address now uses comma-separated location fields

### Bug Fixes
- **OAuth popup fix**: Pass `browserPopupRedirectResolver` explicitly to fix blocked popups
- **reCAPTCHA v2 fallback**: Reverted Enterprise config — use v2 reCAPTCHA for phone verification compatibility

### Technical
- Consolidated Firestore reads to reduce redundant fetches
- Imported `Home` and `User` icons in both header components for unified menu rendering

---

## 2026-03-10 — Auth Session Fixes & UX Improvements

### Bug Fixes
- **Cross-tab auth session restoration**: Replaced `getAuth()` with `initializeAuth()` using explicit persistence (IndexedDB + localStorage) to fix `onAuthStateChanged` not firing in new tabs
- **Login redirect race condition**: Login pages now wait for user document to load before redirecting, preventing verified users from briefly hitting `/app/verify` and consuming the return URL
- **PropertyPage content overlapping header**: Added top padding so the gallery starts below the fixed header

### UX Improvements
- **No more "Ingresar" flash**: Header auth blocks wait for auth initialization before rendering, preventing a brief flash of the login button for already-authenticated users
- **Return URL preservation**: Login flow now remembers and restores the page users were trying to visit before being redirected to sign in
- **Phone verification gate on WhatsApp contact**: Property page contact button now requires phone verification before opening WhatsApp
- **Shared UserMenu component**: Unified user menu across Header and AppLayout for consistent auth UI
- **Auth initialization at App root**: Moved auth setup to the App component so all routes benefit from early session detection

---

## 2026-03-09 — Zillow-style Property Image Gallery

### New Features
- **Desktop image grid**: Hero image (left half) + up to 4 thumbnails in a 2×2 grid (right half), replacing the full-width carousel
- **"Ver todas las X fotos" overlay**: Appears on the last thumbnail when the property has more than 5 images
- **Full-screen gallery modal**: Click any image to open a full-viewport carousel with prev/next arrows, counter badge, touch swipe, and Escape-to-close
- Graceful handling of edge cases: 0 images (placeholder), 1 image (full-width hero), 2–4 images (adaptive grid)

### Technical
- Rewrote `PropertyGallery` in `PropertyPage.tsx` with responsive breakpoints: mobile keeps the existing swipeable carousel, desktop shows the new grid
- Added `GalleryModal` component with body scroll lock and keyboard navigation
- `useGallery` hook now accepts optional `initialSlide` parameter for modal start position

---

## 2026-03-08 — Interactive Map Exploration & Listing Map Picker

### New Features
- **Explore page** (`/explorar`): Zillow-style interactive map to browse all active listings
  - Price-label markers on Google Maps centered on Piura
  - Click marker to see info card with photo, price, specs, and "Ver detalles" link
  - Filter by operation type (Venta / Alquiler), property type, and price range
  - Desktop: sidebar with filters + full map; Mobile: full-screen map with bottom drawer
- **Map picker** in listing wizard (Step 3): click-to-place + draggable marker replaces placeholder
- **"Explorar" nav link** in header (desktop and mobile) navigates to `/explorar`
- Removed description-as-title from property detail page (price serves as header)

### Infrastructure
- Google Maps API key (web, restricted to `oqupa.com`, `www.oqupa.com`, `localhost:5173`)
- Cloud Map ID for vector map rendering and Advanced Markers
- Maps JavaScript API enabled in Google Cloud Console

### Technical
- Added `@vis.gl/react-google-maps` (already in dependencies) with dedicated `maps` build chunk (24KB)
- New service: `getActiveListingsWithProperties()` batch-fetches active listings + properties
- New hooks: `useExploreListings` (React Query, 5-min stale), `useMapFilters` (client-side filtering)
- New components: ExploreMap, PropertyMarker, PropertyInfoCard, ExploreFilters, LocationPicker
- New types: `ListingWithProperty`, `MapFilters`
- New utility: `formatShortPrice()` for compact price labels (e.g. "S/ 250K")
- Header refactored to support both route links (`<Link>`) and hash-scroll anchors (`<a>`)
- `.env` added to `.gitignore` for API key management

---

## 2026-03-08 — Magic Link (Passwordless) Authentication

### New Features
- Magic link sign-in as primary auth method — users enter email, receive a sign-in link
- Merged Login + Register into unified "Ingresar" page (MagicLinkPage)
- Password login available as fallback at `/app/login/password`
- Cross-device magic link support (prompts for email if opened on different device)
- New user accounts auto-created on first magic link sign-in
- `/app/register` now redirects to `/app/login`

### Infrastructure
- Enabled Firebase Email Link (passwordless) sign-in method
- Activated DKIM authentication for `oqupa.com` in Google Workspace

### Technical
- Added `sendMagicLink`, `completeMagicLinkSignIn`, `isSignInLink` to authService
- New pages: MagicLinkPage, CompleteSignInPage, PasswordLoginPage
- New route: `/app/auth/complete` handles magic link redirect
- Added `magicLinkSchema` (email-only Zod schema)
- Removed LoginPage and RegisterPage
- Updated AppLayout nav: single "Ingresar" button (removed "Crear Cuenta")
- Updated Header nav text to "Ingresar"
- ForgotPasswordPage back-link now points to `/app/login/password`

---

## 2026-03-01 — Publisher Web App & Firebase Hosting Migration

### New Features
- Full publisher web app at `/app/*` for property owners to manage listings
- Authentication: login, register, forgot password, phone SMS verification pipeline
- Dashboard: responsive listing grid with status badges, activate/deactivate
- Create Listing: 4-step wizard (basics, details, location + photos, price)
- Edit Listing: pre-fills wizard with existing data, handles photo add/remove
- Profile page: edit name, contact preferences, view verification status
- Auth guards (AuthGuard, VerifiedGuard) protect publisher routes
- Error boundary catches unhandled exceptions in publisher app
- "Iniciar Sesion" button added to landing page header

### Infrastructure
- Migrated hosting from GitHub Pages to Firebase Hosting
- Custom domains: `oqupa.com` and `www.oqupa.com` on Firebase Hosting
- Switched from HashRouter to BrowserRouter (clean URLs, SPA rewrite)
- Firebase Auth and Storage initialized alongside Firestore
- Added `oqupa.com` to Firebase Auth authorized domains

### Technical
- State management: Zustand (authStore, listingFormStore)
- Server state: TanStack Query with QueryClientProvider
- Forms: React Hook Form + Zod v4 validation
- Image compression: browser-image-compression before Firebase Storage upload
- 7 reusable UI components: Button, Input, Select, Card, Badge, Modal, Spinner
- TypeScript types matching Flutter app Firestore schemas exactly
- SMS rate limiting (60s cooldown) on phone verification
- Firestore `stripUndefined()` utility converts undefined to null before writes

### Bug Fixes
- Fixed PropertyPage using wrong contactInfo structure
- Fixed PropertyPage using `ciudad` instead of `departamento`
- Fixed Firestore rejecting undefined values on listing edit

### Dependencies Added
- zustand, @tanstack/react-query, react-hook-form, @hookform/resolvers, zod
- browser-image-compression, lucide-react

---

## 2026-02-23 — Hero Section Brand Refresh

- Updated page background color to `#FFFAF5`
- Swapped header logo from black monochrome to multicolor variant
- Changed "Proximamente 2026" badge to Pacific Green background with white text
- Updated hero heading color to Pacific Green (`#3A6A55`)
- Simplified CTA button: auto-width, removed arrow icon

---

## 2026-02-16 — Firebase Email Extension & Landing Page Updates

- Added Firebase Trigger Email extension for waitlist notification emails to `admin@oqupa.com`
- Waitlist form now sends email notification on signup via Firestore `mail` collection
- Updated pricing section to free model (S/ 0) with "Gratis" badge
- Improved mobile responsiveness for CTA buttons
- Shortened button labels for mobile screens
- Added project documentation (README.md, CLAUDE.md)

## 2025-XX-XX — Brand Deck Application

- Applied new brand colors: primary orange (#F47843), secondary green (#3A6A55), accent yellow (#FFCD60), cream background (#FFF9F0)
- Added custom typography: Gotham (sans) and Roboto Serif (serif)
- Updated logos to Oqupa branding

## 2025-XX-XX — React + Vite Migration

- Migrated entire website from static HTML to React 19 + Vite + TypeScript + Tailwind CSS
- Added component-based architecture with custom hooks
- Implemented HashRouter with routes for landing, property detail, privacy, terms, and 404 pages
- Added scroll animations via IntersectionObserver
- Added property detail page with image gallery and swipe gestures
- Added waitlist signup form with validation and Firestore integration
- Set up GitHub Actions CI/CD for automatic deployment to GitHub Pages
- Code splitting for Firebase and vendor chunks

## 2025-XX-XX — Legal Pages

- Added terms of service page
- Added privacy policy page for Google Play compliance

## 2025-XX-XX — Firebase Project Update

- Updated Firebase configuration to `oqupa-production` project

## 2025-XX-XX — Property Listing Page

- Added property detail page with image gallery
- Deep linking support for mobile app

## 2025-XX-XX — Initial Launch

- Landing page with hero section, trust signals, and waitlist
- Custom domain (oqupa.com) via GitHub Pages
- Favicon and basic SEO meta tags
