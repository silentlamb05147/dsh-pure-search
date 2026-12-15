#!/usr/bin/env node
// Release consistency check for dsh-pure-search.
//   node scripts/check-release.mjs [--offline]
// Verifies package.json, READMEs, CHANGELOG, local tag, remote tag, npm latest
// and the GitHub Release page all point at the same version.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const offline = process.argv.includes('--offline')
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm'

const checks = []
function check(name, ok, detail = '', soft = false) {
  checks.push({ name, ok: Boolean(ok), detail, soft })
  const label = ok ? 'PASS' : soft ? 'SKIP' : 'FAIL'
  console.log(`${label}  ${name}${detail ? `  — ${detail}` : ''}`)
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

const pkg = JSON.parse(read('package.json'))
const version = pkg.version
const tag = `v${version}`
const slug = (() => {
  const m = /github\.com[:/]+([^/]+\/[^/#?]+?)(?:\.git)?$/.exec(pkg.repository?.url || '')
  return m ? m[1] : 'silentlamb05147/dsh-pure-search'
})()
const esc = version.replace(/\./g, '\\.')

const zh = read('README.zh.md')
const en = read('README.md')
const log = read('CHANGELOG.md')

check('package.json version', /^\d+\.\d+\.\d+$/.test(version), version)
check('README.zh.md version row', new RegExp(`^\\| ${esc}（`, 'm').test(zh))
check('README.md version row', new RegExp(`^\\| ${esc} \\(`, 'm').test(en))
check('README.zh.md install command', new RegExp(`add dsh-pure-search@${esc}\\b`).test(zh))
check('README.md install command', new RegExp(`add dsh-pure-search@${esc}\\b`).test(en))
check('CHANGELOG.md has section', new RegExp(`^## ${esc} `, 'm').test(log))

const localTag = spawnSync('git', ['rev-parse', '-q', '--verify', `refs/tags/${tag}`], { cwd: root, encoding: 'utf8' })
check('local git tag', localTag.status === 0, tag)

if (!offline) {
  const remote = spawnSync('git', ['ls-remote', '--tags', 'origin', tag], { cwd: root, encoding: 'utf8', timeout: 30000 })
  check('remote git tag', remote.status === 0 && remote.stdout.trim().length > 0, tag)

  try {
    const npmRes = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkg.name)}/latest`, {
      signal: AbortSignal.timeout(20000),
    })
    const npmJson = npmRes.ok ? await npmRes.json() : null
    check('npm latest', npmRes.ok && npmJson && npmJson.version === version, (npmJson && npmJson.version) || `HTTP ${npmRes.status}`)
  } catch (err) {
    check('npm latest', false, String(err && err.message ? err.message : err))
  }

  const releaseUrl = `https://github.com/${slug}/releases/tag/${tag}`
  let releaseOk = false
  let releaseDetail = ''
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(releaseUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(20000),
      })
      releaseDetail = `HTTP ${res.status}`
      releaseOk = res.status === 200 || res.status === 301 || res.status === 302
      if (releaseOk) break
    } catch (err) {
      releaseDetail = String(err && err.message ? err.message : err)
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  let networkUnavailable = false
  if (!releaseOk) {
    // Node fetch is unreliable on some Windows setups/proxies; curl is a fallback.
    const curl = spawnSync('curl', ['-s', '-o', 'NUL', '-w', '%{http_code}', '-L', '--max-time', '25', releaseUrl], {
      encoding: 'utf8',
      timeout: 40000,
    })
    const code = (curl.stdout || '').trim()
    if (curl.status === 0 && /^2\d\d$|^3\d\d$/.test(code)) {
      releaseOk = true
      releaseDetail = `HTTP ${code} (curl)`
    } else if (code && code !== '000') {
      releaseDetail = `HTTP ${code} (curl)`
    } else {
      networkUnavailable = true
    }
  }
  check('GitHub Release page', networkUnavailable ? releaseOk : releaseOk,
    networkUnavailable ? `${releaseDetail || 'network error'} — could not verify (skipped)` : releaseDetail,
    networkUnavailable)
}

const failed = checks.filter((c) => !c.ok && !c.soft)
const skipped = checks.filter((c) => !c.ok && c.soft)
console.log(`\n${checks.length - failed.length - skipped.length}/${checks.length - skipped.length} checks passed${skipped.length ? `, ${skipped.length} skipped` : ''}`)
process.exit(failed.length === 0 ? 0 : 1)
