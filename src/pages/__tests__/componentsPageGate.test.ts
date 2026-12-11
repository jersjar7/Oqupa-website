import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// UI-03: /components shows every component in every state. Like /tokens
// (UI-01), it exists only on staging and in local development — the route
// and its chunk are left out of the production build.
const app = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8')

describe('/components never reaches production', () => {
  it('registers the page only when the build mode is not production', () => {
    expect(app).toMatch(/const ComponentsPage = import\.meta\.env\.MODE !== 'production'\s*\?\s*lazy\(\(\) => import\('@\/pages\/ComponentsPage'\)\)\s*:\s*null/)
    expect(app).toMatch(/\{ComponentsPage && \(\s*<Route path="\/components"/)
  })

  it('is not imported anywhere else, so no other chunk can pull it in', () => {
    const others = ['main.tsx', 'pages/TokensPage.tsx'].map((f) => readFileSync(resolve(__dirname, '../../', f), 'utf8'))
    for (const src of others) expect(src).not.toMatch(/ComponentsPage/)
  })
})
