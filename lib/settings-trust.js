// Route admission for the settings HTTP API.
//
// Newer DSH hosts run the webServer's own admission check (auth: 'required')
// before calling a route handler and pass the authenticated `peer` as the
// third argument. Older hosts ignore `auth` and pass nothing. For those we
// fall back to a structural same-origin check: loopback Host only, no
// cross-site fetch, and Origin/Referer must match the request authority.
// Deny by default — a missing or unparsable authority is rejected.

const LOOPBACK_NAMES = new Set(['127.0.0.1', '[::1]', '::1', 'localhost'])

function authority(value, fallbackScheme) {
  if (typeof value !== 'string' || value.trim() === '') return null
  let url
  try {
    url = new URL(value.includes('://') ? value.trim() : `${fallbackScheme ?? 'http'}://${value.trim()}`)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const port = url.port === '' ? (url.protocol === 'https:' ? '443' : '80') : url.port
  return { scheme: url.protocol.replace(':', ''), hostname: url.hostname.toLowerCase(), port }
}

function sameAuthority(a, b) {
  return a.scheme === b.scheme && a.hostname === b.hostname && a.port === b.port
}

function isDesktopRelay(value) {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'dsh-app:' &&
      url.hostname === 'app' &&
      url.port === '' &&
      url.username === '' &&
      url.password === ''
    )
  } catch {
    return false
  }
}

function hasHeader(headers, name) {
  const raw = headers[name]
  return typeof raw === 'string' && raw.trim() !== ''
}

function structuralVerdict(req) {
  const headers = req?.headers ?? {}
  const host = authority(headers.host, 'http')
  if (host === null) return { code: 'no-host' }
  if (!LOOPBACK_NAMES.has(host.hostname)) return { code: 'host-not-loopback' }
  if (String(headers['sec-fetch-site'] ?? '').toLowerCase() === 'cross-site') {
    return { code: 'cross-site' }
  }
  if (hasHeader(headers, 'origin')) {
    const origin = authority(headers.origin.trim())
    if (origin === null) return { code: 'origin-invalid' }
    if (!sameAuthority(origin, host)) return { code: 'origin-mismatch' }
  }
  if (hasHeader(headers, 'referer')) {
    const referer = headers.referer.trim()
    if (isDesktopRelay(referer)) {
      if (hasHeader(headers, 'origin')) return { code: 'desktop-relay-with-origin' }
    } else {
      const parsed = authority(referer)
      if (parsed === null) return { code: 'referer-invalid' }
      if (!sameAuthority(parsed, host)) return { code: 'referer-mismatch' }
    }
  }
  return undefined
}

/** @returns {{ok: true, path: 'peer'|'legacy'} | {ok: false, status: number, code: string}} */
export function assessRequest(req, peer) {
  if (peer !== undefined && peer !== null) return { ok: true, path: 'peer' }
  const verdict = structuralVerdict(req)
  if (verdict !== undefined) return { ok: false, status: 403, code: verdict.code }
  return { ok: true, path: 'legacy' }
}

/** @returns {number | undefined} 403 when the request must be rejected. */
export function rejectionFor(req, peer) {
  const verdict = assessRequest(req, peer)
  return verdict.ok ? undefined : verdict.status
}
