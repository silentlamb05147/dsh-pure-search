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
function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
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

  const npm = spawnSync(NPM, ['view', pkg.name, 'version'], { cwd: root, encoding: 'utf8', timeout: 60000 })
  const npmVersion = (npm.stdout || '').trim()
  check('npm latest', npm.status === 0 && npmVersion === version, npmVersion || '(query failed)')

  try {
    const res = await fetch(`https://github.com/${slug}/releases/tag/${tag}`, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    })
    check('GitHub Release page', res.status === 200 || res.status === 301 || res.status === 302, `HTTP ${res.status}`)
  } catch (err) {
    check('GitHub Release page', false, String(err && err.message ? err.message : err))
  }
}

const failed = checks.filter((c) => !c.ok)
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
process.exit(failed.length === 0 ? 0 : 1)
