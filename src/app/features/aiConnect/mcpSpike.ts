// AI-00 — where the MCP spike server lives. Staging only: on production there
// is no server, and the page says the feature is not available. The address is
// fixed per Firebase project, never taken from the page's own URL, so a link
// cannot point the page (and the person's ID token) at another server.

const STAGING_MCP = 'https://mcp-spike-324931340315.southamerica-east1.run.app'

interface Env {
  VITE_FIREBASE_PROJECT_ID?: string
  VITE_MCP_SPIKE_URL?: string
  DEV?: boolean
}

export function mcpSpikeBaseUrl(env: Env = import.meta.env as Env): string | null {
  // Local development against a local server (npm run dev only).
  if (env.DEV && env.VITE_MCP_SPIKE_URL) return env.VITE_MCP_SPIKE_URL.replace(/\/+$/, '')
  return env.VITE_FIREBASE_PROJECT_ID === 'oqupa-staging' ? STAGING_MCP : null
}
