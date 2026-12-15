/**
 * dsh-pure-search — optional settings page.
 *
 * Index management only: the files currently in the index (name + real path,
 * searchable and filterable by type) and the recycle bin (restore / purge).
 * Every operation edits the index; files on disk are never touched.
 *
 * @module client.js
 */

window.__ModuleLoader__.load({
  id: 'dsh-pure-search',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    const React = require('react');
    const { createElement: h, useState, useEffect, useCallback, useMemo } = React;

    const API = '/api/pure-search';
    const STYLE_ID = 'dsh-pure-search-style';

    const CSS = `
.ps-root {
  --ps-border: rgba(127,127,127,.18);
  --ps-border-soft: rgba(127,127,127,.1);
  --ps-surface: rgba(127,127,127,.035);
  --ps-hover: rgba(127,127,127,.07);
  --ps-field: rgba(127,127,127,.06);
  --ps-accent: rgba(127,127,127,.5);
  --ps-ring: rgba(127,127,127,.16);
  --ps-chip-bg: rgba(127,127,127,.16);
  --ps-chip-border: rgba(127,127,127,.4);
  --ps-danger: #e5484d;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 2px 0 24px;
  font-size: 13px;
  line-height: 1.5;
}
.ps-head { display: flex; align-items: center; gap: 10px; }
.ps-title { font-size: 16px; font-weight: 650; margin: 0; letter-spacing: .01em; }
.ps-pill {
  font-size: 11px; padding: 1px 9px; border-radius: 999px;
  border: 1px solid var(--ps-border); opacity: .75;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.ps-spacer { flex: 1; }
.ps-hint { font-size: 12px; opacity: .55; line-height: 1.7; margin: -8px 0 0; }
.ps-help {
  font-size: 12px; line-height: 1.75; opacity: .85;
  margin: -6px 0 0; padding: 10px 12px;
  border: 1px solid var(--ps-border); border-radius: 9px;
  background: var(--ps-surface);
}
.ps-error {
  font-size: 12px; color: var(--ps-danger); padding: 8px 12px;
  border: 1px solid rgba(229,72,77,.35); border-radius: 10px;
  background: rgba(229,72,77,.06);
}
.ps-card {
  border: 1px solid var(--ps-border); border-radius: 14px;
  background: var(--ps-surface); overflow: hidden;
  box-shadow: 0 1px 2px rgba(0,0,0,.04);
}
.ps-toolbar {
  display: flex; flex-direction: column; gap: 10px;
  padding: 12px 14px; border-bottom: 1px solid var(--ps-border-soft);
}
.ps-search { position: relative; display: flex; align-items: center; }
.ps-search-icon {
  position: absolute; left: 11px; font-size: 13px; opacity: .4;
  pointer-events: none; line-height: 1;
}
.ps-input {
  width: 100%; font-size: 13px; padding: 8px 34px 8px 32px;
  border-radius: 10px; border: 1px solid var(--ps-border);
  background: var(--ps-field); color: inherit; outline: none;
  transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
}
.ps-input::placeholder { color: inherit; opacity: .38; }
.ps-input:hover { border-color: var(--ps-accent); }
.ps-input:focus {
  border-color: var(--ps-accent);
  box-shadow: 0 0 0 3px var(--ps-ring);
  background: transparent;
}
.ps-clear {
  position: absolute; right: 8px; width: 20px; height: 20px;
  border: none; border-radius: 6px; background: transparent;
  color: inherit; opacity: .45; cursor: pointer; font-size: 11px;
  display: flex; align-items: center; justify-content: center;
}
.ps-clear:hover { opacity: .85; background: var(--ps-hover); }
.ps-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ps-chip {
  font-size: 11px; padding: 3px 10px; border-radius: 8px;
  border: 1px solid var(--ps-border); background: transparent;
  color: inherit; cursor: pointer; white-space: nowrap;
  transition: background .12s ease, border-color .12s ease;
  font-variant-numeric: tabular-nums;
}
.ps-chip:hover { background: var(--ps-hover); }
.ps-chip-active {
  background: var(--ps-chip-bg); border-color: var(--ps-chip-border);
  font-weight: 600;
}
.ps-chip-danger { color: var(--ps-danger); border-color: var(--ps-danger); }
.ps-chip-danger.ps-chip-active { background: rgba(229,72,77,.14); }
.ps-check {
  appearance: none; -webkit-appearance: none;
  width: 15px; height: 15px; margin: 0; flex: none; position: relative;
  border: 1px solid var(--ps-chip-border); border-radius: 4px;
  background: var(--ps-field); cursor: pointer;
  transition: background .12s ease, border-color .12s ease;
}
.ps-check:hover { border-color: var(--ps-accent); }
.ps-check:checked { background: rgba(127,127,127,.72); border-color: transparent; }
.ps-check:checked::after {
  content: ''; position: absolute; left: 4px; top: 1px;
  width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.ps-check:focus-visible { outline: 2px solid var(--ps-ring); outline-offset: 2px; }
.ps-selbar {
  display: flex; align-items: center; gap: 10px;
  padding: 7px 10px; font-size: 11.5px;
  border: 1px solid var(--ps-border); border-radius: 9px;
  background: var(--ps-chip-bg); color: var(--ps-fg);
}
.ps-sellabel { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; opacity: .9; }
.ps-selcount { color: var(--ps-accent); font-weight: 600; }
.ps-list { max-height: 46vh; overflow-y: auto; }
.ps-list::-webkit-scrollbar { width: 9px; }
.ps-list::-webkit-scrollbar-thumb {
  background: rgba(127,127,127,.26); border-radius: 5px;
  border: 2px solid transparent; background-clip: content-box;
}
.ps-row {
  display: flex; align-items: center; gap: 12px;
  padding: 11px 14px; border-top: 1px solid var(--ps-border-soft);
  transition: background .12s ease;
}
.ps-row:first-child { border-top: none; }
.ps-row:hover { background: var(--ps-hover); }
.ps-grow { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ps-name {
  font-size: 13px; font-weight: 550; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.ps-path {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px; opacity: .48; line-height: 1.45;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.ps-miss {
  margin-left: 6px; padding: 1px 6px; border-radius: 999px; font-size: 10px;
  color: var(--ps-danger); border: 1px solid rgba(229,72,77,.35);
  vertical-align: 1px; font-weight: 500;
}
.ps-meta { font-size: 11px; opacity: .45; }
.ps-ext {
  width: 34px; height: 34px; flex-shrink: 0; border-radius: 9px;
  display: flex; align-items: center; justify-content: center;
  font-size: 9px; font-weight: 700; letter-spacing: .04em;
  background: rgba(127,127,127,.12); user-select: none;
}
.ps-ext-md { background: rgba(46,160,67,.16); color: #3fb950; }
.ps-ext-pdf { background: rgba(248,81,73,.14); color: #f85149; }
.ps-ext-docx, .ps-ext-doc { background: rgba(88,166,255,.15); color: #58a6ff; }
.ps-ext-html, .ps-ext-htm { background: rgba(240,136,62,.15); color: #f0883e; }
.ps-ext-json { background: rgba(210,153,34,.15); color: #d29922; }
.ps-ext-txt { background: rgba(139,148,158,.16); color: #8b949e; }
.ps-ext-trash { background: rgba(139,148,158,.12); color: #8b949e; }
.ps-btn {
  font-size: 12px; padding: 4px 12px; border-radius: 8px;
  border: 1px solid var(--ps-border); background: transparent;
  color: inherit; cursor: pointer; white-space: nowrap;
  transition: background .12s ease, border-color .12s ease, opacity .12s ease;
}
.ps-btn:hover { background: var(--ps-hover); border-color: var(--ps-accent); }
.ps-btn:disabled { opacity: .4; cursor: default; }
.ps-btn-sm { font-size: 11px; padding: 3px 8px; min-width: 56px; text-align: center; }
.ps-btn-danger { color: var(--ps-danger); border-color: rgba(229,72,77,.35); }
.ps-btn-danger:hover {
  background: rgba(229,72,77,.08); border-color: rgba(229,72,77,.5);
}
.ps-btn-quiet { border-color: transparent; opacity: .6; }
.ps-btn-quiet:hover { opacity: 1; }
.ps-icon-btn {
  width: 28px; height: 28px; border-radius: 8px;
  border: 1px solid var(--ps-border); background: transparent;
  color: inherit; cursor: pointer; font-size: 13px;
  display: flex; align-items: center; justify-content: center;
  opacity: .65; transition: background .12s ease, opacity .12s ease;
}
.ps-icon-btn:hover { opacity: 1; background: var(--ps-hover); }
.ps-foot {
  display: flex; align-items: center; justify-content: space-between;
  gap: 10px; padding: 8px 14px; font-size: 11px; opacity: .5;
  border-top: 1px solid var(--ps-border-soft);
}
.ps-empty { padding: 28px 16px; text-align: center; font-size: 12.5px; opacity: .5; line-height: 1.8; }
.ps-warn { margin: 10px 0 2px; padding: 9px 11px; font-size: 12px; line-height: 1.6; color: #d9a33a; background: rgba(217, 163, 58, .09); border: 1px solid rgba(217, 163, 58, .28); border-radius: 8px; }
.ps-empty strong { font-weight: 600; opacity: .85; }
.ps-section { display: flex; align-items: center; gap: 8px; margin-top: 2px; }
.ps-section-title { font-size: 13px; font-weight: 600; margin: 0; opacity: .88; }
.ps-kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px; padding: 1px 5px; border-radius: 5px;
  border: 1px solid var(--ps-border); opacity: .55;
}
.ps-dense-head { display: flex; align-items: center; gap: 8px; }
.ps-dense-head strong { font-size: 13px; font-weight: 600; }
.ps-dense-body { margin-top: 6px; font-size: 12px; line-height: 1.65; opacity: .68; }
.ps-dense-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.ps-dense-log {
  margin: 10px 0 0; padding: 8px 10px; max-height: 120px; overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px; line-height: 1.5; white-space: pre-wrap;
  background: var(--ps-field); border: 1px solid var(--ps-border-soft); border-radius: 8px;
}
.ps-tag {
  font-size: 10.5px; padding: 1px 7px; border-radius: 999px;
  border: 1px solid var(--ps-border); opacity: .6;
}
.ps-tag-on { color: var(--ps-accent); border-color: currentColor; opacity: .9; }

/* ---- v1.6 visual refresh --------------------------------------------- */
.ps-root {
  --ps-accent: #5b8def;
  --ps-accent-soft: rgba(91, 141, 239, .14);
  --ps-accent-line: rgba(91, 141, 239, .42);
  max-width: 960px; margin: 0 auto; gap: 18px; padding: 4px 2px 40px;
}
.ps-hero { display: flex; align-items: flex-start; gap: 14px; }
.ps-hero-badge {
  width: 40px; height: 40px; flex: none; border-radius: 13px;
  display: grid; place-items: center; font-size: 19px; line-height: 1;
  background: linear-gradient(145deg, rgba(91,141,239,.28), rgba(91,141,239,.05));
  border: 1px solid rgba(91,141,239,.34);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.09);
}
.ps-titles { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ps-title { font-size: 17px; font-weight: 660; }
.ps-sub { font-size: 12px; opacity: .55; }
.ps-hero-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.ps-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.ps-stat {
  display: flex; flex-direction: column; gap: 1px;
  padding: 10px 13px; border-radius: 13px;
  border: 1px solid var(--ps-border); background: var(--ps-surface);
}
.ps-stat-num {
  font-size: 19px; font-weight: 650; letter-spacing: .01em;
  font-variant-numeric: tabular-nums;
}
.ps-stat-label { font-size: 11px; opacity: .5; }
.ps-stat-warn .ps-stat-num { color: #e0a33c; }
@media (max-width: 720px) {
  .ps-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ps-hero-actions .ps-btn { display: none; }
}
.ps-card {
  border-radius: 16px;
  box-shadow: 0 1px 2px rgba(0,0,0,.05), 0 20px 44px -34px rgba(0,0,0,.4);
}
.ps-toolbar { padding: 14px 16px; gap: 12px; }
.ps-input { padding: 10px 34px; border-radius: 11px; }
.ps-search-icon { left: 12px; font-size: 14px; }
.ps-input:focus { box-shadow: 0 0 0 3px var(--ps-accent-soft); border-color: var(--ps-accent-line); }
.ps-chips { gap: 7px; }
.ps-chip { padding: 4px 11px; border-radius: 999px; font-size: 11.5px; }
.ps-chip:hover { border-color: var(--ps-accent-line); }
.ps-chip-active { background: var(--ps-accent-soft); border-color: var(--ps-accent-line); }
.ps-chip-danger.ps-chip-active { background: rgba(229,72,77,.14); border-color: rgba(229,72,77,.5); }
.ps-list { max-height: 52vh; }
.ps-row { min-height: 56px; padding: 10px 14px; }
.ps-row:hover { background: rgba(91,141,239,.05); }
.ps-row-actions { display: flex; align-items: center; gap: 6px; opacity: .7; transition: opacity .12s ease; }
.ps-row:hover .ps-row-actions, .ps-row:focus-within .ps-row-actions { opacity: 1; }
.ps-ext { width: 36px; height: 36px; border-radius: 11px; border: 1px solid transparent; font-size: 9.5px; }
.ps-ext-md { border-color: rgba(63,185,80,.3); }
.ps-ext-pdf { border-color: rgba(248,81,73,.28); }
.ps-ext-docx, .ps-ext-doc { border-color: rgba(88,166,255,.28); }
.ps-ext-html, .ps-ext-htm { border-color: rgba(240,136,62,.28); }
.ps-ext-json { border-color: rgba(210,153,34,.28); }
.ps-btn { border-radius: 9px; padding: 5px 12px; }
.ps-btn-sm { padding: 4px 10px; }
.ps-btn:hover { background: var(--ps-accent-soft); border-color: var(--ps-accent-line); }
.ps-btn-danger:hover { background: rgba(229,72,77,.1); border-color: rgba(229,72,77,.5); }
.ps-icon-btn { width: 30px; height: 30px; border-radius: 9px; }
.ps-foot { padding: 9px 16px; }
.ps-empty { padding: 36px 16px; }
.ps-empty::before {
  content: '▤'; display: block; font-size: 26px; opacity: .25; margin-bottom: 8px;
}
.ps-selbar {
  position: sticky; bottom: 12px; z-index: 5; border-radius: 12px;
  border-color: var(--ps-accent-line); background: rgba(127,127,127,.14);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 32px -20px rgba(0,0,0,.6);
}
.ps-section { margin-top: 6px; }
.ps-section-title { font-size: 13.5px; }
.ps-dense { padding: 14px 16px; }
.ps-dense-head strong { font-size: 13.5px; }
.ps-dense-body { opacity: .64; }
.ps-help { border-radius: 12px; padding: 12px 14px; }
.ps-warn { border-radius: 11px; }
.ps-tag { padding: 2px 8px; }
.ps-pill { font-variant-numeric: tabular-nums; }
.ps-error { border-radius: 11px; }
.ps-missing-bar {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 14px; border-radius: 12px; font-size: 12.5px;
  border: 1px dashed rgba(229, 72, 77, .45);
  background: rgba(229, 72, 77, .06);
}
.ps-missing-bar span { flex: 1; min-width: 0; }
`;

    function useStyles() {
      useEffect(() => {
        if (document.getElementById(STYLE_ID)) return;
        const tag = document.createElement('style');
        tag.id = STYLE_ID;
        tag.textContent = CSS;
        document.head.appendChild(tag);
      }, []);
    }

    async function getJson(path) {
      const res = await fetch(`${API}${path}`, { headers: { accept: 'application/json' } });
      const body = await res.json();
      if (!body || body.ok !== true) throw new Error((body && body.error) || '请求失败');
      return body;
    }

    async function postJson(path, payload) {
      const res = await fetch(`${API}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!body || body.ok !== true) throw new Error((body && body.error) || '请求失败');
      return body;
    }

    function extOf(doc) {
      const fromKind = String(doc.kind || '').trim();
      if (fromKind) return fromKind.slice(0, 4).toUpperCase();
      const name = String(doc.name || '');
      const dot = name.lastIndexOf('.');
      return dot >= 0 ? name.slice(dot + 1).slice(0, 4).toUpperCase() : 'FILE';
    }

    function kindClass(kind) {
      const key = String(kind || '').trim().toLowerCase();
      return `ps-ext ps-ext-${key || 'file'}`;
    }

    function formatTime(value) {
      if (!value) return '';
      return String(value).replace('T', ' ').replace('Z', '').slice(0, 16);
    }

    function Page() {
      useStyles();
      const [docs, setDocs] = useState([]);
      const [trash, setTrash] = useState([]);
      const [typeFilter, setTypeFilter] = useState('');
      const [missingOnly, setMissingOnly] = useState(false);
      const [selected, setSelected] = useState(() => new Set());
      const [showHelp, setShowHelp] = useState(false);
      const [query, setQuery] = useState('');
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [busy, setBusy] = useState('');
      const [copied, setCopied] = useState('');
      const [dense, setDense] = useState(null);
      const [denseBusy, setDenseBusy] = useState('');

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          const [docsBody, trashBody, denseBody] = await Promise.all([
            getJson('/docs'), getJson('/trash'), getJson('/dense').catch(() => null),
          ]);
          setDocs(Array.isArray(docsBody.docs) ? docsBody.docs : []);
          setTrash(Array.isArray(trashBody.items) ? trashBody.items : []);
          if (denseBody && denseBody.ok !== false) setDense(denseBody);
        } catch (err) {
          setError(`读取失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setLoading(false);
        }
      }, []);

      const denseAction = useCallback(async (action) => {
        setDenseBusy(action);
        setError('');
        try {
          const res = await fetch(`${API}/dense`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action }),
          });
          const body = await res.json();
          if (body) setDense(body);
          if (!body || body.ok !== true) {
            throw new Error((body && body.error) || `HTTP ${res.status}`);
          }
        } catch (err) {
          setError(`语义检索操作失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setDenseBusy('');
        }
      }, []);

      useEffect(() => {
        if (!dense || !dense.job || !dense.job.running) return undefined;
        const timer = setInterval(async () => {
          try {
            const body = await getJson('/dense');
            if (body && body.ok !== false) setDense(body);
          } catch {
            // keep the last known state; the next poll retries
          }
        }, 2000);
        return () => clearInterval(timer);
      }, [dense]);

      useEffect(() => {
        load();
      }, [load]);

      const openFolder = useCallback(async (doc) => {
        setBusy(doc.path);
        setError('');
        try {
          const res = await fetch(`${API}/reveal`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ path: doc.path }),
          });
          const body = await res.json();
          if (!body || body.ok !== true) {
            const code = body && body.error;
            if (code === 'file_missing') throw new Error('原文件已不存在（可能已被移动或删除）');
            if (code === 'unknown_path') throw new Error('该路径不在索引中');
            throw new Error(code || '打开失败');
          }
        } catch (err) {
          setError(`打开文件夹失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, []);

      const copyPath = useCallback(async (doc) => {
        try {
          await navigator.clipboard.writeText(String(doc.path || ''));
          setCopied(doc.path);
          window.setTimeout(() => setCopied(''), 1600);
        } catch {
          setError('复制失败：浏览器不允许写剪贴板，请手动选中路径复制');
        }
      }, []);

      const trashOne = useCallback(async (doc) => {
        const ok = window.confirm(
          `把「${doc.name}」移入回收站？\n\n只删除索引，磁盘上的原文件不会被删除。`,
        );
        if (!ok) return;
        setBusy(doc.path);
        setError('');
        try {
          await postJson('/delete', { path: doc.path });
          await load();
        } catch (err) {
          setError(`移入回收站失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, [load]);

      const restore = useCallback(async (item) => {
        setBusy(item.path);
        setError('');
        try {
          await postJson('/restore', { path: item.path });
          await load();
        } catch (err) {
          setError(`恢复失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, [load]);

      const purge = useCallback(async (item) => {
        const ok = window.confirm(
          `彻底删除「${item.name || item.path}」？\n\n会从索引中清掉它的全部内容块；磁盘上的原文件不会被删除。`,
        );
        if (!ok) return;
        setBusy(item.path);
        setError('');
        try {
          await postJson('/purge', { path: item.path });
          await load();
        } catch (err) {
          setError(`彻底删除失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, [load]);

      const emptyTrash = useCallback(async () => {
        if (trash.length === 0) return;
        const ok = window.confirm(
          `清空回收站？\n\n共 ${trash.length} 个文件；磁盘上的原文件不会被删除。`,
        );
        if (!ok) return;
        setBusy('*');
        setError('');
        try {
          await postJson('/purge', { all: true });
          await load();
        } catch (err) {
          setError(`清空回收站失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, [load, trash.length]);

      const typeCounts = useMemo(() => {
        const counts = new Map();
        for (const doc of docs) {
          const key = extOf(doc);
          counts.set(key, (counts.get(key) || 0) + 1);
        }
        return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      }, [docs]);

      useEffect(() => {
        if (typeFilter && !typeCounts.some(([key]) => key === typeFilter)) setTypeFilter('');
      }, [typeFilter, typeCounts]);

      const missingCount = useMemo(
        () => docs.filter((doc) => doc.status === 'missing').length,
        [docs],
      );

      useEffect(() => {
        if (missingOnly && missingCount === 0) setMissingOnly(false);
      }, [missingOnly, missingCount]);

      const clearMissing = useCallback(async () => {
        const ok = window.confirm(
          `把 ${missingCount} 个“原文件已不存在”的索引移入回收站？\n\n源文件已经被移动或删除，这里只清理索引；需要时可在回收站恢复或彻底删除。`,
        );
        if (!ok) return;
        setBusy('*');
        setError('');
        try {
          await postJson('/delete-missing', {});
          await load();
        } catch (err) {
          setError(`清除失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, [load, missingCount]);

      useEffect(() => {
        setSelected((prev) => {
          if (prev.size === 0) return prev;
          const live = new Set(docs.map((doc) => doc.path));
          const next = new Set([...prev].filter((item) => live.has(item)));
          return next.size === prev.size ? prev : next;
        });
      }, [docs]);

      const toggleDoc = useCallback((target) => {
        setSelected((prev) => {
          const next = new Set(prev);
          if (next.has(target)) next.delete(target);
          else next.add(target);
          return next;
        });
      }, []);

      const batchTrash = useCallback(async () => {
        const paths = [...selected];
        if (paths.length === 0) return;
        const ok = window.confirm(
          `把选中的 ${paths.length} 个索引条目移入回收站？\n\n只清理索引，磁盘上的原文件不会被移动或删除。`,
        );
        if (!ok) return;
        setBusy('*');
        setError('');
        try {
          await postJson('/delete-batch', { paths });
          setSelected(new Set());
          await load();
        } catch (err) {
          setError(`批量删除失败：${err && err.message ? err.message : String(err)}`);
        } finally {
          setBusy('');
        }
      }, [load, selected]);

      const visibleDocs = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return docs.filter((doc) => {
          if (missingOnly && doc.status !== 'missing') return false;
          if (typeFilter && extOf(doc) !== typeFilter) return false;
          if (!needle) return true;
          return String(doc.name || '').toLowerCase().includes(needle)
            || String(doc.path || '').toLowerCase().includes(needle);
        });
      }, [docs, typeFilter, query, missingOnly]);

      const allVisibleSelected = visibleDocs.length > 0
        && visibleDocs.every((doc) => selected.has(doc.path));

      const toggleAll = useCallback(() => {
        setSelected((prev) => {
          const next = new Set(prev);
          if (visibleDocs.every((doc) => next.has(doc.path))) {
            for (const doc of visibleDocs) next.delete(doc.path);
          } else {
            for (const doc of visibleDocs) next.add(doc.path);
          }
          return next;
        });
      }, [visibleDocs]);

      const docRows = visibleDocs.map((doc) => h('div', { key: doc.path, className: 'ps-row' },
        h('input', {
          type: 'checkbox',
          className: 'ps-check',
          checked: selected.has(doc.path),
          onChange: () => toggleDoc(doc.path),
          'aria-label': `选择 ${doc.name}`,
        }),
        h('div', { className: kindClass(doc.kind) }, extOf(doc)),
        h('div', { className: 'ps-grow' },
          h('div', { className: 'ps-name', title: doc.name },
            doc.name,
            doc.status === 'missing'
              ? h('span', { className: 'ps-miss', title: '原文件已被移动或删除，索引内容仍在' }, '缺失')
              : null),
          h('div', { className: 'ps-path', title: doc.path }, doc.path)),
        h('div', { className: 'ps-row-actions' },
          h('button', {
            type: 'button',
            className: 'ps-btn ps-btn-sm',
            disabled: busy === doc.path || doc.status === 'missing',
            title: doc.status === 'missing' ? '原文件已不存在' : '在系统文件管理器中显示该文件',
            onClick: () => openFolder(doc),
          }, '打开'),
          h('button', {
            type: 'button',
            className: 'ps-btn ps-btn-sm',
            title: copied === doc.path ? '已复制' : '复制真实路径',
            onClick: () => copyPath(doc),
          }, copied === doc.path ? '已复制' : '复制'),
          h('button', {
            type: 'button',
            className: 'ps-btn ps-btn-sm ps-btn-danger',
            disabled: busy === doc.path,
            title: '移出索引，放进回收站',
            onClick: () => trashOne(doc),
          }, '删除')),
      ));

      const trashRows = trash.map((item) => h('div', { key: `${item.path}:${item.layer || ''}`, className: 'ps-row' },
        h('div', { className: 'ps-ext ps-ext-trash' }, '♻'),
        h('div', { className: 'ps-grow' },
          h('div', { className: 'ps-name', title: item.path }, item.name || item.path),
          h('div', { className: 'ps-path', title: item.path }, item.path),
          h('div', { className: 'ps-meta' },
            `移入回收站：${formatTime(item.trashed_at)}${item.exists === false ? ' · 原文件已不存在' : ''}`)),
        h('div', { className: 'ps-row-actions' },
          h('button', {
            type: 'button',
            className: 'ps-btn',
            disabled: busy === item.path,
            onClick: () => restore(item),
          }, '恢复'),
          h('button', {
            type: 'button',
            className: 'ps-btn ps-btn-danger',
            disabled: busy === item.path,
            onClick: () => purge(item),
          }, '彻底删除')),
      ));

      return h('div', { className: 'ps-root' },
        h('div', { className: 'ps-hero' },
          h('div', { className: 'ps-hero-badge', 'aria-hidden': true }, '⌕'),
          h('div', { className: 'ps-titles' },
            h('h3', { className: 'ps-title' }, '知识库管理'),
            h('div', { className: 'ps-sub' },
              loading
                ? '读取中…'
                : `${docs.length} 个文件 · ${typeCounts.length} 种类型 · ${trash.length} 个在回收站`)),
          h('div', { className: 'ps-hero-actions' },
            h('button', {
              type: 'button',
              className: 'ps-icon-btn',
              title: showHelp ? '收起说明' : '查看说明',
              'aria-expanded': showHelp ? 'true' : 'false',
              onClick: () => setShowHelp((value) => !value),
            }, showHelp ? '✕' : 'ⓘ'),
            h('button', {
              type: 'button',
              className: 'ps-icon-btn',
              title: '刷新',
              disabled: loading,
              onClick: load,
            }, '↻'))),
        h('div', { className: 'ps-stats' },
          h('div', { className: 'ps-stat' },
            h('div', { className: 'ps-stat-num' }, String(docs.length)),
            h('div', { className: 'ps-stat-label' }, '已索引文件')),
          h('div', { className: 'ps-stat' },
            h('div', { className: 'ps-stat-num' }, String(typeCounts.length)),
            h('div', { className: 'ps-stat-label' }, '文件类型')),
          h('div', { className: `ps-stat${missingCount > 0 ? ' ps-stat-warn' : ''}` },
            h('div', { className: 'ps-stat-num' }, String(missingCount)),
            h('div', { className: 'ps-stat-label' }, '缺失源文件')),
          h('div', { className: 'ps-stat' },
            h('div', { className: 'ps-stat-num' }, String(trash.length)),
            h('div', { className: 'ps-stat-label' }, '回收站'))),
        missingCount > 0 ? h('div', { className: 'ps-missing-bar' },
          h('span', null, `有 ${missingCount} 个索引的原文件已不存在，索引内容仍可检索。`),
          h('button', {
            type: 'button',
            className: 'ps-btn ps-btn-sm ps-btn-danger',
            disabled: busy === '*',
            title: '把所有原文件已不存在的索引移入回收站',
            onClick: clearMissing,
          }, busy === '*' ? '清理中…' : `移入回收站 ${missingCount}`)) : null,
        showHelp ? h('div', { className: 'ps-help' },
          '本页管理本地文档索引：列出已入库文件，可按名称、类型、缺失状态筛选与批量删除；删除只移入回收站，不碰磁盘原文件；索引与检索均在本机完成，适合集中管理项目文档、资料与笔记。') : null,
        error ? h('div', { className: 'ps-error', role: 'alert' }, error) : null,

        dense ? h('div', { className: 'ps-card ps-dense' },
          h('div', { className: 'ps-dense-head' },
            h('strong', null, '语义检索（可选）'),
            h('span', { className: `ps-tag${dense.enabled ? ' ps-tag-on' : ''}` },
              dense.enabled ? '已开启' : '默认 BM25')),
          h('div', { className: 'ps-dense-body' },
            dense.installed
              ? '依赖已安装。开启后换说法的问题命中率会明显提升。占用：sentence-transformers 依赖安装后约 0.6–1.1 GB（含 PyTorch）+ 模型约 95 MB + 向量索引约 2 KB/块；首次加载约 10 秒、每次查询多 50–300 ms。'
              : '未安装。默认的 BM25 只认字面词，不联网、不占额外空间；安装语义检索后才能按意思检索。安装占用：sentence-transformers 依赖下载约 200–230 MB、安装后约 0.6–1.1 GB（含 PyTorch）+ 模型约 95 MB + 向量索引约 2 KB/块；首次加载约 10 秒、每次查询多 50–300 ms。',
            dense.status && dense.status.cache_bytes
              ? ` 模型缓存 ${Math.round(dense.status.cache_bytes / 1048576)} MB。` : ''),
          h('div', { className: 'ps-dense-actions' },
            !dense.installed ? h('button', {
              type: 'button',
              className: 'ps-btn ps-btn-sm',
              disabled: Boolean(denseBusy) || Boolean(dense.job && dense.job.running),
              onClick: () => denseAction('install'),
            }, dense.job && dense.job.running ? '安装中…' : '下载并安装（约 300 MB）') : null,
            dense.installed && !dense.enabled ? h('button', {
              type: 'button',
              className: 'ps-btn ps-btn-sm',
              disabled: Boolean(denseBusy),
              onClick: () => denseAction('enable'),
            }, '启用') : null,
            dense.enabled ? h('button', {
              type: 'button',
              className: 'ps-btn ps-btn-sm',
              disabled: Boolean(denseBusy),
              onClick: () => denseAction('disable'),
            }, '关闭') : null,
            dense.enabled ? h('button', {
              type: 'button',
              className: 'ps-btn ps-btn-sm',
              disabled: Boolean(denseBusy),
              title: '按当前索引重建向量文件',
              onClick: () => denseAction('reembed'),
            }, '重建向量') : null,
            (dense.installed || (dense.status && dense.status.cache_bytes))
              ? h('button', {
                type: 'button',
                className: 'ps-btn ps-btn-sm ps-btn-danger',
                disabled: Boolean(denseBusy),
                title: '删除本地模型与向量，随时可重新下载',
                onClick: () => {
                  if (window.confirm('删除本地语义模型和已建向量？之后可以重新下载。')) denseAction('delete');
                },
              }, '删除模型') : null),
          dense.error ? h('div', { className: 'ps-error' }, dense.error) : null,
          dense.job && dense.job.running ? h('pre', { className: 'ps-dense-log' }, dense.log || '等待 pip 输出…') : null) : null,

        h('div', { className: 'ps-card' },
          h('div', { className: 'ps-toolbar' },
            h('div', { className: 'ps-search' },
              h('span', { className: 'ps-search-icon', 'aria-hidden': true }, '⌕'),
              h('input', {
                className: 'ps-input',
                type: 'search',
                placeholder: '搜索文件名或路径…',
                value: query,
                'aria-label': '搜索文件名或路径',
                onChange: (event) => setQuery(event.target.value),
              }),
              query ? h('button', {
                type: 'button',
                className: 'ps-clear',
                title: '清空搜索',
                onClick: () => setQuery(''),
              }, '✕') : null),
            (typeCounts.length > 1 || missingCount > 0) ? h('div', { className: 'ps-chips' },
              h('button', {
                type: 'button',
                className: `ps-chip${typeFilter === '' && !missingOnly ? ' ps-chip-active' : ''}`,
                onClick: () => {
                  setTypeFilter('');
                  setMissingOnly(false);
                },
              }, `全部 ${docs.length}`),
              ...typeCounts.map(([key, count]) => h('button', {
                key,
                type: 'button',
                className: `ps-chip${typeFilter === key ? ' ps-chip-active' : ''}`,
                onClick: () => setTypeFilter(key),
                title: `只看 ${key} 类型`,
              }, `${key} ${count}`)),
              missingCount > 0 ? h('button', {
                type: 'button',
                className: `ps-chip ps-chip-danger${missingOnly ? ' ps-chip-active' : ''}`,
                onClick: () => setMissingOnly((value) => !value),
                title: '只看原文件已被移动或删除的条目',
              }, `缺失 ${missingCount}`) : null,
            ) : null),
          docs.length > 1000 ? h('div', { className: 'ps-warn' },
            `已索引 ${docs.length} 篇：超过 1,000 篇后，这份列表和按名称筛选会明显变慢，`
            + '建议把用不到的条目移入回收站，或拆到独立索引根。') : null,
          selected.size > 0 ? h('div', { className: 'ps-selbar' },
            h('label', { className: 'ps-sellabel' },
              h('input', {
                type: 'checkbox',
                className: 'ps-check',
                checked: allVisibleSelected,
                onChange: toggleAll,
                'aria-label': '选择当前列表里的全部文件',
              }),
              `全选当前 ${visibleDocs.length} 条`),
            h('span', { className: 'ps-selcount' }, `已选 ${selected.size}`),
            h('span', { className: 'ps-spacer' }),
            h('button', {
              type: 'button',
              className: 'ps-btn ps-btn-sm',
              disabled: busy === '*',
              onClick: () => setSelected(new Set()),
            }, '取消选择'),
            h('button', {
              type: 'button',
              className: 'ps-btn ps-btn-sm ps-btn-danger',
              disabled: busy === '*',
              title: '把选中的索引条目批量移入回收站',
              onClick: batchTrash,
            }, busy === '*' ? '处理中…' : `移入回收站 ${selected.size}`)) : null,
          docs.length === 0 && !loading
            ? h('div', { className: 'ps-empty' },
              h('div', null, '索引还是空的'),
              h('div', null, '用 kb_ingest 导入文件后，它们会出现在这里'))
            : visibleDocs.length === 0
              ? h('div', { className: 'ps-empty' },
                query ? h('div', null, `没有匹配「${query.trim()}」的文件`) : h('div', null, '这个类型下没有文件'))
              : h('div', { className: 'ps-list' }, ...docRows),
          h('div', { className: 'ps-foot' },
            h('span', null, `显示 ${visibleDocs.length} / ${docs.length} 个文件`),
            h('span', null, '删除只移出索引，原文件保留'))),

        h('div', { className: 'ps-section' },
          h('h4', { className: 'ps-section-title' }, '回收站'),
          h('span', { className: 'ps-pill' }, `${trash.length}`),
          h('span', { className: 'ps-spacer' }),
          h('button', {
            type: 'button',
            className: 'ps-btn ps-btn-danger',
            disabled: trash.length === 0 || busy === '*',
            onClick: emptyTrash,
          }, busy === '*' ? '清空中…' : '清空回收站')),
        h('div', { className: 'ps-card' },
          trash.length === 0 && !loading
            ? h('div', { className: 'ps-empty' },
              h('div', null, '回收站是空的'),
              h('div', null, '删除的文件会先来到这里，可随时恢复'))
            : h('div', { className: 'ps-list' }, ...trashRows)),
      );
    }

    function apply(ctx) {
      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          { name: 'settings.section', id: 'pure-search', order: 44, label: () => '知识库管理' },
          () => h(Page),
        ),
      );
    }

    exports.apply = apply;
    exports.inject = ['slots'];
    exports.name = 'dsh-pure-search';
    return module.exports;
  },
});
