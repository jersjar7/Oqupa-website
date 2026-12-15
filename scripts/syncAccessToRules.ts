/**
 * Writes the access lists from `people.ts` into `firestore.rules` and
 * `storage.rules`.
 *
 * Firestore rules are evaluated by Google, not by this app, so they cannot
 * import TypeScript — the rules file will always hold a second copy of the
 * emails. This script makes that copy GENERATED instead of hand-maintained,
 * and `accessSync.test.ts` fails the build if the two ever disagree.
 *
 *   npm run access:sync     rewrite the generated blocks
 *   npm run access:check    fail if they are stale (also runs in tests/CI)
 *
 * Only the lines BETWEEN the markers are touched. Everything else in
 * firestore.rules is left exactly as it is.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { emailsWith, type AccessArea } from '../src/app/features/access/people'

const RULES_PATH = resolve(import.meta.dirname, '../../firestore.rules')
/** storage.rules holds only the dev list: Equipo task files (teamTaskFiles/). */
const STORAGE_RULES_PATH = resolve(import.meta.dirname, '../../storage.rules')

/** Rules function name → the access area that fills it. */
const GENERATED: Array<{ marker: string; area: AccessArea; fn: string }> = [
  { marker: 'ACCESS:admin',     area: 'admin',     fn: 'isAdmin' },
  { marker: 'ACCESS:metrics',   area: 'metrics',   fn: 'isMetricsViewer' },
  { marker: 'ACCESS:dev',       area: 'dev',       fn: 'isTeamMember' },
  { marker: 'ACCESS:marketing', area: 'marketing', fn: 'isMarketingMember' },
  { marker: 'ACCESS:contacts',  area: 'contacts',  fn: 'isContactsViewer' },
  // The team tools' areas (TEAM-01, platform spec 17). The server checks its
  // own copy (team-roster.js AREA_EMAILS); these let the rules say the same.
  { marker: 'ACCESS:identity',     area: 'identity',     fn: 'isIdentityArea' },
  { marker: 'ACCESS:verification', area: 'verification', fn: 'isVerificationArea' },
  { marker: 'ACCESS:reclamos',     area: 'reclamos',     fn: 'isReclamosArea' },
  { marker: 'ACCESS:moderation',   area: 'moderation',   fn: 'isModerationArea' },
  { marker: 'ACCESS:privacy',      area: 'privacy',      fn: 'isPrivacyArea' },
  { marker: 'ACCESS:whatsapp',     area: 'whatsapp',     fn: 'isWhatsappArea' },
  { marker: 'ACCESS:supervision',  area: 'supervision',  fn: 'isSupervisionArea' },
  { marker: 'ACCESS:sales',        area: 'sales',        fn: 'isSalesArea' },
]

function block(fn: string, area: AccessArea, indent: string): string {
  const emails = emailsWith(area)
    .map((e) => `${indent}               '${e}',`)
    .join('\n')
  return [
    `${indent}function ${fn}() {`,
    `${indent}  return request.auth != null &&`,
    `${indent}         request.auth.token.email != null &&`,
    // The address must be PROVEN, not merely claimed. Self-signup is open on
    // both clients with no domain restriction, so an allowlisted address that
    // has no Auth account yet could be registered by anyone and the token would
    // carry it with email_verified:false. Google/Apple tokens are always
    // verified; email/password tokens only after the verification link.
    // Hostile review of B6, 2026-08-25 — staging had exactly that gap.
    `${indent}         request.auth.token.email_verified == true &&`,
    `${indent}         request.auth.token.email.lower() in [`,
    emails,
    `${indent}         ];`,
    `${indent}}`,
  ].join('\n')
}

/** The blocks storage.rules carries. */
const STORAGE_GENERATED = GENERATED.filter((g) => g.area === 'dev')

export function renderRules(
  source: string,
  blocks: Array<{ marker: string; area: AccessArea; fn: string }> = GENERATED,
  fileName = 'firestore.rules',
): string {
  let out = source
  for (const { marker, area, fn } of blocks) {
    const start = `// >>> GENERATED ${marker} — do not edit by hand; run npm run access:sync`
    const end = `// <<< GENERATED ${marker}`
    const re = new RegExp(
      `([ \\t]*)${escape(start)}[\\s\\S]*?[ \\t]*${escape(end)}`,
      'm',
    )
    const match = out.match(re)
    if (!match) {
      throw new Error(
        `Marker "${marker}" not found in ${fileName}. ` +
          `Every generated block must keep its >>> / <<< comments.`,
      )
    }
    const indent = match[1] ?? '    '
    out = out.replace(
      re,
      `${indent}${start}\n${block(fn, area, indent)}\n${indent}${end}`,
    )
  }
  return out
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const checkOnly = process.argv.includes('--check')
let stale = false

for (const [path, blocks, name] of [
  [RULES_PATH, GENERATED, 'firestore.rules'],
  [STORAGE_RULES_PATH, STORAGE_GENERATED, 'storage.rules'],
] as const) {
  const current = readFileSync(path, 'utf8')
  const next = renderRules(current, blocks, name)
  if (current === next) {
    console.log(`${name} is in sync with people.ts`)
    continue
  }
  if (checkOnly) {
    console.error(`${name} is STALE — people.ts has changed.`)
    stale = true
    continue
  }
  writeFileSync(path, next)
  console.log(`${name} updated from people.ts`)
  console.log('Remember to deploy it — rules do NOT deploy automatically:')
  const target = name === 'storage.rules' ? 'storage' : 'firestore:rules'
  console.log(`  cd .. && firebase deploy --only ${target} --project oqupa-staging`)
  console.log(`  cd .. && firebase deploy --only ${target} --project oqupa-production`)
}

if (stale) {
  console.error('Run:  npm run access:sync   then commit people.ts and the rules files together.')
  process.exit(1)
}
