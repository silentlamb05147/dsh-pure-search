// Guards: .kbignore filtering, integrity checks in kb_stats, and the
// cross-process index lock.
// Run: node test/guards.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { applyPlugin } from '../lib/plugin.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(here)
const base = process.env.KB_LITE_TEST_ROOT
  || path.join(os.tmpdir(), `kb-lite-guards-${process.pid}`)
const enginePath = path.join(root, 'engine', 'kb_engine.py')
const python = process.env.KB_LITE_PYTHON || 'python'
fs.rmSync(base, { recursive: true, force: true })

const checks = []
function check(name, condition, detail) {
  checks.push({ name, ok: Boolean(condition), detail })
  if (!condition) console.error(`FAIL ${name}`, JSON.stringify(detail) ?? '')
}

function writeDoc(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, body, 'utf8')
}

const tools = new Map()
applyPlugin({
  tools: { register: (definition) => tools.set(definition.name, definition) },
  effect: () => {},
}, (definition) => definition, { kbRoot: base, autoWorkspace: false, watch: false })

async function call(name, args) {
  const tool = tools.get(name)
  if (!tool) throw new Error(`tool ${name} not registered`)
  return tool.execute(args, {})
}

function runEngine(requests, env = {}) {
  const input = requests.map((item, index) => JSON.stringify({ id: index + 1, ...item })).join('\n')
  const ran = spawnSync(python, [enginePath], {
    input: `${input}\n`, encoding: 'utf8', timeout: 60_000,
    env: { ...process.env, KB_LITE_LAZY_DENSE: '1', KB_LITE_DENSE: '0', ...env },
  })
  return String(ran.stdout || '').split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line))
}

function runEngineAsync(request, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, [enginePath], {
      env: { ...process.env, KB_LITE_LAZY_DENSE: '1', KB_LITE_DENSE: '0', ...env },
    })
    let out = ''
    let err = ''
    child.stdout.on('data', (chunk) => { out += chunk })
    child.stderr.on('data', (chunk) => { err += chunk })
    child.on('error', reject)
    child.on('close', () => {
      const lines = out.split('\n').filter((line) => line.trim() !== '')
      resolve({ lines: lines.map((line) => JSON.parse(line)), stderr: err })
    })
    child.stdin.write(`${JSON.stringify({ id: 1, ...request })}\n`)
    child.stdin.end()
  })
}

try {
  // --- .kbignore ---------------------------------------------------------
  const docs = path.join(base, 'docs')
  writeDoc(path.join(docs, 'keep.md'), '# Keep\n\n保留内容 alpha\n')
  writeDoc(path.join(docs, 'skip.tmp.md'), '# Skip\n\n忽略内容 secretword\n')
  writeDoc(path.join(docs, 'build', 'inside.md'), '# Inside\n\n忽略目录内容 secretword\n')
  fs.writeFileSync(path.join(docs, '.kbignore'), '*.tmp.md\nbuild/\n', 'utf8')

  const ingested = await call('kb_ingest', { paths: [docs] })
  check('kbignore: only the kept file is ingested',
    ingested.ok === true && ingested.added === 1 && ingested.ignored >= 2, ingested)

  const outline = await call('kb_outline', {})
  const paths = (outline.docs || []).map((doc) => doc.path)
  check('kbignore: ignored files are absent from the outline',
    paths.length === 1 && paths[0].endsWith('keep.md'), paths)

  const search = await call('kb_search', { query: 'secretword' })
  check('kbignore: ignored content is not searchable',
    (search.hits || []).length === 0, search.hits)

  writeDoc(path.join(docs, 'later.tmp.md'), '# Later\n\n两个 secretword\n')
  writeDoc(path.join(docs, 'later.md'), '# Later keep\n\n正式内容 beta\n')
  runEngine([{ op: 'watch', params: { kb_root: base } }])
  const afterWatch = await call('kb_outline', {})
  const watched = (afterWatch.docs || []).map((doc) => doc.path)
  check('kbignore: watch adds the new kept file only',
    watched.length === 2 && watched.some((p) => p.endsWith('later.md'))
      && !watched.some((p) => p.endsWith('later.tmp.md')), watched)

  // --- integrity ---------------------------------------------------------
  const clean = await call('kb_stats', {})
  check('integrity: a healthy index reports ok',
    clean.integrity && clean.integrity.ok === true
      && clean.integrity.orphan_chunks === 0
      && clean.integrity.chunk_count_mismatch === 0
      && clean.integrity.duplicate_chunk_ids === 0, clean.integrity)

  const chunksPath = path.join(base, 'chunks.jsonl')
  fs.appendFileSync(chunksPath, `${JSON.stringify({
    chunk_id: 'ghost:0', doc_id: 'ghost-doc', ordinal: 0, text: 'orphan chunk',
  })}\n`, 'utf8')
  const dirty = await call('kb_stats', {})
  check('integrity: an orphan chunk is detected',
    dirty.integrity && dirty.integrity.ok === false
      && dirty.integrity.orphan_chunks === 1, dirty.integrity)

  // Restore a clean chunks file before checking hashes.
  const originalChunks = fs.readFileSync(chunksPath, 'utf8')
  fs.writeFileSync(chunksPath, originalChunks.split('\n')
    .filter((line) => !line.includes('ghost-doc')).join('\n'), 'utf8')

  const keepFile = path.join(docs, 'keep.md')
  fs.writeFileSync(keepFile, '# Keep\n\n内容被改过大改\n', 'utf8')
  const hashStats = await call('kb_stats', { verify_hashes: true })
  check('integrity: a changed file is caught by verify_hashes',
    hashStats.integrity && hashStats.integrity.ok === false
      && hashStats.integrity.hash_mismatches === 1
      && hashStats.integrity.checked_hashes >= 1, hashStats.integrity)

  // --- cross-process lock ------------------------------------------------
  const parallelRoot = path.join(base, 'parallel')
  fs.mkdirSync(parallelRoot, { recursive: true })
  const files = [0, 1, 2, 3].map((n) => {
    const file = path.join(parallelRoot, `doc-${n}.md`)
    writeDoc(file, `# Doc ${n}\n\n并行写入内容 number-${n}\n`)
    return file
  })
  const results = await Promise.all(files.map((file) =>
    runEngineAsync({ op: 'ingest', params: { kb_root: parallelRoot, paths: [file] } })))
  const okAll = results.every((item) => {
    const reply = item.lines.find((line) => line.id === 1)
    return reply && reply.ok === true && reply.result.added === 1
  })
  check('lock: four concurrent ingests all succeed', okAll,
    results.map((item) => item.lines.find((line) => line.id === 1)))

  const finalOutline = runEngine([{ op: 'outline', params: { kb_root: parallelRoot, limit: 50 } }])
    .find((line) => line.id === 1)
  check('lock: concurrent ingests never lose a document',
    finalOutline && finalOutline.ok === true && finalOutline.result.total === 4,
    finalOutline && finalOutline.result)

  const busyRoot = path.join(base, 'busy')
  fs.mkdirSync(busyRoot, { recursive: true })
  const holderScript = path.join(base, '_hold_lock.py')
  fs.writeFileSync(holderScript, [
    'import sys, time',
    'try:',
    '    import msvcrt',
    'except ImportError:',
    '    msvcrt = None',
    'try:',
    '    import fcntl',
    'except ImportError:',
    '    fcntl = None',
    'h = open(sys.argv[1], "a+b")',
    'h.seek(0, 2)',
    'if h.tell() == 0:',
    '    h.write(b"\\0"); h.flush()',
    'h.seek(0)',
    'if msvcrt:',
    '    msvcrt.locking(h.fileno(), msvcrt.LK_NBLCK, 1)',
    'elif fcntl:',
    '    fcntl.flock(h.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)',
    'print("locked", flush=True)',
    'time.sleep(float(sys.argv[2]))',
    'h.seek(0)',
    'if msvcrt:',
    '    msvcrt.locking(h.fileno(), msvcrt.LK_UNLCK, 1)',
    'elif fcntl:',
    '    fcntl.flock(h.fileno(), fcntl.LOCK_UN)',
    'h.close()',
    '',
  ].join('\n'), 'utf8')
  const lockFile = path.join(busyRoot, '.kb.lock')
  const holder = spawn(python, [holderScript, lockFile, '2'], { stdio: ['ignore', 'pipe', 'ignore'] })
  await new Promise((resolve, reject) => {
    let buffered = ''
    const timer = setTimeout(() => reject(new Error('lock holder did not start')), 10_000)
    holder.stdout.on('data', (chunk) => {
      buffered += chunk
      if (buffered.includes('locked')) { clearTimeout(timer); resolve() }
    })
    holder.on('error', reject)
  })
  const busyFile = path.join(base, 'busy-doc.md')
  writeDoc(busyFile, '# Busy\n\nbusy document\n')
  const busyReply = await runEngineAsync(
    { op: 'ingest', params: { kb_root: busyRoot, paths: [busyFile] } },
    { KB_LITE_LOCK_TIMEOUT: '0.3' },
  )
  const busyLine = busyReply.lines.find((line) => line.id === 1)
  check('lock: a held lock yields kb_busy instead of corrupting data',
    busyLine && busyLine.ok === false && busyLine.error && busyLine.error.code === 'kb_busy',
    busyLine)
  await new Promise((resolve) => holder.on('close', resolve))

  // A second ingest after the holder releases succeeds (lock is not stuck).
  const unlocked = await runEngineAsync(
    { op: 'ingest', params: { kb_root: busyRoot, paths: [busyFile] } },
  )
  const unlockedLine = unlocked.lines.find((line) => line.id === 1)
  check('lock: ingest succeeds once the lock is released',
    unlockedLine && unlockedLine.ok === true && unlockedLine.result.added === 1, unlockedLine)
} finally {
  fs.rmSync(base, { recursive: true, force: true })
}

const failed = checks.filter((item) => !item.ok)
for (const item of checks) console.log(`${item.ok ? 'ok  ' : 'FAIL'} ${item.name}`)
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
process.exit(failed.length === 0 ? 0 : 1)
