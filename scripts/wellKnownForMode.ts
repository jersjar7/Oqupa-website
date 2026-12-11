// LST-13 — the staging host serves its own Android link file.
//
// `public/.well-known/` holds the PRODUCTION link files and is what every build
// copies. A staging build (`vite build --mode staging`, see deploy.yml) then
// overwrites them with the files in `well-known-staging/`, which add the debug
// signing keys that `flutter run` builds use. Production never carries a debug
// key. Pinned by scripts/__tests__/appLinks.test.ts.
import { cpSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

export const STAGING_WELL_KNOWN_DIR = 'well-known-staging'

export function copyStagingWellKnown(opts: { mode: string; outDir: string; stagingDir: string }): void {
  if (opts.mode !== 'staging' || !existsSync(opts.stagingDir)) return
  for (const name of readdirSync(opts.stagingDir)) {
    if (name.endsWith('.md')) continue
    cpSync(join(opts.stagingDir, name), join(opts.outDir, '.well-known', name))
  }
}

export function wellKnownForMode(): Plugin {
  let mode = ''
  let outDir = ''
  let root = ''
  return {
    name: 'oqupa-well-known-for-mode',
    apply: 'build',
    configResolved(config) {
      mode = config.mode
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      copyStagingWellKnown({ mode, outDir, stagingDir: join(root, STAGING_WELL_KNOWN_DIR) })
    },
  }
}
