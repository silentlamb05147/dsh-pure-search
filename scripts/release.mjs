#!/usr/bin/env node
// Zero-dependency release helper for dsh-pure-search.
//
//   node scripts/release.mjs patch|minor|major|X.Y.Z [--dry-run] [--skip-tests]
//                                [--no-push] [--no-publish] [--no-release]
//
// Steps: git clean check on main -> tests -> bump package.json -> sync
// README versions/install command + CHANGELOG skeleton -> commit -> annotated
// tag -> push -> npm publish -> GitHub Release (when GITHUB_TOKEN/GH_TOKEN is
// available; otherwise it prints the manual fallback).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const flags = new Set(argv.filter((a) => a.startsWith('--')))
const target = argv.find((a) => !a.startsWith('--'))
const dryRun = flags.has('--dry-run')
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function die(message) {
  console.error(`\n✗ ${message}`)
  process.exit(1)
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: opts.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    env: process.env,
    timeout: opts.timeout ?? 0,
  })
  if (opts.capture && res.status !== 0) {
    die(`${cmd} ${args.join(' ')} failed:\n${res.stderr || res.stdout || ''}`)
  }
  return res
}

function bump(version, kind) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!m) die(`current package.json version is not plain semver: ${version}`)
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`
  if (kind === 'minor') return `${major}.${minor + 1}.0`
  if (kind === 'major') return `${major + 1}.0.0`
  die(`usage: node scripts/release.mjs patch|minor|major|X.Y.Z (got "${kind ?? ''}")`)
}

function replaceOrDie(file, pattern, repl, expect = 1) {
  const full = path.join(root, file)
  if (!fs.existsSync(full)) die(`missing ${file}`)
  const before = fs.readFileSync(full, 'utf8')
  const after = before.replace(pattern, repl)
  const hits = (before.match(pattern instanceof RegExp && !pattern.global ? new RegExp(pattern.source, pattern.flags + 'g') : pattern) || []).length
  if (hits < expect) die(`${file}: expected to replace version text but found none`)
  if (!dryRun && after !== before) fs.writeFileSync(full, after)
}

function updateChangelog(version, date) {
  const full = path.join(root, 'CHANGELOG.md')
  const text = fs.readFileSync(full, 'utf8')
  if (new RegExp(`^## ${version.replace(/\./g, '\\.')}\\b`, 'm').test(text)) return false
  const heading = `## ${version} — ${date}\n\n### 新增\n\n- \n\n`
  const idx = text.search(/^## /m)
  if (idx < 0) die('CHANGELOG.md has no "## " heading to insert before')
  if (!dryRun) fs.writeFileSync(full, text.slice(0, idx) + heading + text.slice(idx))
  return true
}

async function githubRelease(version, body) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  if (!token) {
    console.log('\n! No GITHUB_TOKEN/GH_TOKEN: skipped GitHub Release. Create it at')
    console.log(`  https://github.com/${repoSlug()}/releases/new?tag=v${version}`)
    return
  }
  const res = await fetch(`https://api.github.com/repos/${repoSlug()}/releases`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'dsh-pure-search-release',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ tag_name: `v${version}`, name: `dsh-pure-search ${version}`, body }),
  })
  if (!res.ok) {
    const text = await res.text()
    console.error(`\n! GitHub Release creation failed (${res.status}): ${text}`)
    return
  }
  const json = await res.json()
  console.log(`✓ GitHub Release: ${json.html_url}`)
}

function repoSlug() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const url = (pkg.repository && (pkg.repository.url || pkg.repository)) || ''
  const m = /github\.com[:/]+([^/]+\/[^/#?]+?)(?:\.git)?$/.exec(url)
  if (!m) die(`cannot read owner/repo from package.json repository: ${url}`)
  return m[1]
}

function changelogBody(version) {
  const text = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
  const start = text.search(new RegExp(`^## ${version.replace(/\./g, '\\.')}\\b`, 'm'))
  if (start < 0) return ''
  const rest = text.slice(start)
  const next = rest.slice(1).search(/^## /m)
  return (next < 0 ? rest : rest.slice(0, next + 1)).trim()
}

async function main() {
  if (!target) die('usage: node scripts/release.mjs patch|minor|major|X.Y.Z [--dry-run]')
  if (!/^\d+\.\d+\.\d+$/.test(target) && !['patch', 'minor', 'major'].includes(target)) {
    die(`invalid version argument: ${target}`)
  }

  if (!flags.has('--skip-tests')) {
    console.log('→ running tests: node test/run-all.mjs')
    if (!dryRun) {
      const t = run(process.execPath, ['test/run-all.mjs'])
      if (t.status !== 0) die('tests failed; refusing to release')
    }
  }

  const status = run('git', ['status', '--porcelain'], { capture: true }).stdout.trim()
  if (status) die(`working tree is not clean:\n${status}`)
  const branch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { capture: true }).stdout.trim()
  if (branch !== 'main') die(`must be on main (currently ${branch})`)

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const next = /^\d+\.\d+\.\d+$/.test(target) ? target : bump(pkg.version, target)
  if (fs.existsSync(path.join(root, '.git'))) {
    const tagCheck = spawnSync('git', ['rev-parse', '-q', '--verify', `refs/tags/v${next}`], {
      cwd: root,
      encoding: 'utf8',
    })
    if (tagCheck.status === 0) die(`tag v${next} already exists`)
  }

  const date = new Date().toISOString().slice(0, 10)
  console.log(`→ ${pkg.version} -> ${next} (${date})${dryRun ? ' [dry-run]' : ''}`)

  pkg.version = next
  if (!dryRun) fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')

  replaceOrDie('README.md', /^\| \d+\.\d+\.\d+ \([^)]*\) \|/m, `| ${next} (${date}) |`)
  replaceOrDie('README.zh.md', /^\| \d+\.\d+\.\d+（[^）]*） \|/m, `| ${next}（${date}） |`)
  replaceOrDie('README.md', /(dsh plugin --profile desktop add dsh-pure-search@)\d+\.\d+\.\d+/g, `$1${next}`, 1)
  replaceOrDie('README.zh.md', /(dsh plugin --profile desktop add dsh-pure-search@)\d+\.\d+\.\d+/g, `$1${next}`, 1)
  if (fs.existsSync(path.join(root, 'docs/market-listing.md'))) {
    replaceOrDie('docs/market-listing.md', /(dsh-pure-search@)\d+\.\d+\.\d+/g, `$1${next}`, 0)
  }
  const inserted = updateChangelog(next, date)
  if (inserted) console.log('→ CHANGELOG.md: inserted an empty section — fill it in before publishing!')

  if (dryRun) {
    console.log('dry-run: no commit/tag/push/publish done')
    return
  }

  run('git', ['add', '-A'])
  run('git', ['commit', '-m', `release: v${next}`])
  run('git', ['tag', '-a', `v${next}`, '-m', `dsh-pure-search ${next}`])
  if (!flags.has('--no-push')) {
    run('git', ['push', 'origin', 'main'])
    run('git', ['push', 'origin', `v${next}`])
  }

  if (!flags.has('--no-publish')) {
    console.log(`→ npm publish dsh-pure-search@${next}`)
    const pub = process.platform === 'win32'
      ? run('cmd.exe', ['/d', '/s', '/c', 'npm publish --access public'])
      : run(NPM, ['publish', '--access', 'public'])
    if (pub.status !== 0) {
      console.error(`\n! npm publish failed. The commit and tag v${next} are pushed.`)
      console.error('  Fix npm auth and run: npm publish --access public')
    }
  }

  if (!flags.has('--no-release')) {
    await githubRelease(next, changelogBody(next))
  }

  console.log(`\n✓ released v${next}`)
}

main().catch((err) => die(err && err.stack ? err.stack : String(err)))
