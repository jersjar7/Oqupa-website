# WIP — PUB-19 (website: member publishes under the inmobiliaria, no name chooser)

Stopped 2026-12-15 on the coordinator's out-of-memory STOP. Delete this file before the final commit.

## Base
Branch `feature/pub19-member-publish` from the LOCAL website `development` (13d52181), because that is where
PUB-08 is merged. origin/development (ffa1c29d) has TEAM-01/ACC-05 but **not** PUB-08, so the two have diverged.
Not merged on purpose.

## Done
- Read ADR-082, ADR-086 #6, spec 11 §4/§9, the gateway (`oqupa/functions/lib/gateway/company-listing-run.js`) and the
  app's twin (`oqupa/lib/models/1_domain/features/listings/company_publish.dart`, `create_listing_page.dart` ~L190-340).
- Server needs nothing: `listing.create` already takes `asesorUid` / `withoutAsesor`, falls back to the team default
  for a pure admin, and tells the person put in charge (`tell` → "Tienes una propiedad a cargo").
  Refusals do not store the command key, so retrying with another pick is safe.
- Tests written first (NOT run yet; expected red):
  - `src/app/features/publicar/__tests__/publishAs.test.ts`: new blocks for the card, the options and gatewaySave
  - `src/app/features/publicar/__tests__/PublicarMember.test.tsx`: the page for a seated member and a pure admin

## Left
1. `publishAs.ts`: add `choosesWhoAttends`, `AsesorOption`, `Attends` (`{kind:'asesor',uid,name}|{kind:'none'}`),
   `asesorOptions(members)` (attending only, default first), `startingAttends` (default → asesor; empty → none;
   no default → null), `readAsesorOptions(inmId, read = readTeam)`. Then `publisherCard(pa, name, attends?)`:
   company title "Se publica a nombre de {inm}"; seated body "A cargo: {name}"; pure admin "A cargo: {X}. Le avisamos
   al publicar." / none "A cargo: nadie por ahora. Los compradores no podrán escribir hasta que pongas a alguien a
   cargo." / null "Elige quién atiende a los compradores.". Also `gatewaySave(inmId, id, send, attends?)` → asesorUid
   or withoutAsesor:true. Keep the unseated-asesor wording ("Pídelo a un administrador"); an existing test pins it.
2. `PasoPrecio.tsx`: a "Quién atiende" radiogroup (brand tokens) for the pure admin, with the default tagged
   "Predeterminado", "Sin asesor" always last, an error "No pudimos cargar tu equipo." with a REINTENTAR button.
3. `PublicarPage.tsx`: load the options when `choosesWhoAttends`; keep the picked state; publish() refuses with the
   "Elige…" error when nothing is picked or the team was not read; pass attends to gatewaySave; lock the picker while
   publishing.
4. Run the targeted tests (green), then tsc, the full vitest suite once and the build, all through
   `~/jarvis/bin/testlock … --maxWorkers=4`.
5. Hostile auth review (≤2 rounds); UI breaker at 500/768/1280 (≤3 rounds).
6. Staging proof: switch `companyListings` on in staging, publish as a seated member and as a pure admin (NEG-20 seed or
   the QA account), check the seller card, who is in charge, and the push; then switch it back off.
7. pub19-platform (clone exists, master): PRODUCT-FACTS line "built, not live", FEATURE-INVENTORY, metrics/plan docs.
8. status.json PUB-19 (Python read-modify-write of that key only). Delete copied .env files and stop any servers.
