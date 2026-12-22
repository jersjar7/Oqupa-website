// VAR-04 — kept free of imports: lib/firebase.ts reads it while it starts.
/**
 * Firebase's sign-in domain (the address Google's chooser shows after «para ir
 * a»). Staging signs in through its own site, so the chooser reads
 * oqupa-staging.web.app. Production keeps its configured domain here: moving it
 * to oqupa.com needs the Google Cloud redirect address added first, a console
 * step that is written in the VAR-04 verification note.
 */
const SELF_AUTH_HOSTS = ['oqupa-staging.web.app']

export function resolveAuthDomain(configured: string, hostname: string): string {
  return SELF_AUTH_HOSTS.includes(hostname) ? hostname : configured
}

