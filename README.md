# dsh-pure-search

[![ci](https://github.com/silentlamb05147/dsh-pure-search/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/silentlamb05147/dsh-pure-search/actions/workflows/ci.yml)

**A local document search plugin for DeepSeek Harness: index the documents on your personal computer and find the file or passage you need in milliseconds, with a verifiable source location.**

English | [简体中文](README.zh.md)

| Version | License | Runtime |
|---|---|---|
| 1.6.2 (2026-12-15) | MIT | DSH 0.2.1-rc.2 / 0.2.2-rc.1; Node.js ≥ 18; Python ≥ 3.9 |

> **What it is**: a document search plugin that answers "I have these files — find the right one quickly".
> **What it is not**: not a memory plugin (does not remember conversations or preferences), not a knowledge workbench (no graph, no auto note-organising), and it does not generate answers — it returns source text and locations only.
>
> Rebuilt from [imaused/dsh-kb-lite](https://github.com/imaused/dsh-kb-lite) (MIT) 0.4.x: adds DOCX/HTML/JSON parsing, workspace/session layers, chapter detection and whole-chapter reading, passage-level reranking, an index management page, a recycle bin, a write lock and integrity checks. Offline by default.

---

## Why it fits personal use

- **Fast**: median **2.7 ms** per query at everyday size (395 chunks; p95 6.6 ms); median **45 ms** at 10,000 chunks. Ingest: **132 ms** for 8 docs / 376 chunks, **746 ms** for 37 docs / 2,013 chunks.
- **Small**: the plugin itself is about **0.3 MB** (repo 0.7 MB) and has **no runtime dependencies** — BM25, tokenisation and DOCX/HTML/JSON parsing all use the Python standard library. The index stores chunk text and metadata only, **never copies of your files**, runs no background service and listens on no port. No model is installed by default: no download, no network, no extra space used.
- **Find the file**: search by file name or real path, filter by type (MD / PDF / DOCX / HTML / JSON / TXT) or by "missing", and get `path`, `title`, `heading`, `start_line` / `end_line` / `page` on every hit; `kb_get` reads the source or a whole chapter.
- **Find the passage**: Chinese BM25 over bigrams; `matched_terms` shows why a hit matched; the snippet is centred on the match instead of trivially truncating the chunk head; two-stage document→passage reranking raises "answer passage present" from 24% to 95% on the synthetic set.
- **Personal library**: separate workspace and session layers; missing source files are flagged without losing searchable content; the settings page can reveal a file in the folder or copy its path.
- **Safe to manage**: the settings page only edits the index and never touches source files on disk; delete moves to a recycle bin (restore / delete permanently / empty); `.kbignore`, a cross-process write lock and `kb_stats.integrity` self-check are included.

## Facts at a glance

| Metric | Value | Condition |
|---|---|---|
| Per-query latency | median **2.7 ms**, p95 6.6 ms | 395-chunk Chinese corpus, engine reused, warm index |
| 10k-chunk latency | median **45 ms** | synthetic corpus; upstream 1,077 ms under the same conditions |
| Literal retrieval | top-1 **10 / 10** | literal questions in a 20-question real-novel set |
| Semantic retrieval (BM25 only) | top-1 **4 / 10**, top-5 **6 / 10** | paraphrase questions in the same set |
| Passage hit rate | **24% → 95%** | 100 synthetic questions over 50 documents |
| Ingest time | **132 ms / 746 ms** | 8 docs / 376 chunks; 37 docs / 2,013 chunks |
| Plugin size | engine 169 KB + plugin 80 KB | excludes the optional semantic model |

## Disk footprint

| Item | Size | Notes |
|---|---:|---|
| Plugin itself | **~0.3 MB** | engine + host plugin + settings page; no runtime dependencies |
| Index | ~1–1.5× the original text | chunk text, headings, line numbers and metadata only; 376 chunks ≈ 0.4 MB measured |
| Semantic model (optional, off by default) | **~95 MB** | `BAAI/bge-small-zh-v1.5` `model.safetensors` is 95,827,648 B, plus ~0.5 MB tokenizer |
| Semantic Python dependencies (optional) | **~200–230 MB download; ~0.6–1.1 GB installed** | `sentence-transformers` pulls PyTorch (121 MB wheel) and 47 other packages (scipy, transformers, numpy …) |
| Semantic vectors (optional) | **~2 KB per chunk** | 512-dim float32; ~0.77 MB for 376 chunks, ~20 MB for 10,000 |

## Optional semantic search (off by default)

By default only BM25 runs: no network, no model, no extra space. To search by meaning, open the **Semantic search (optional)** card in the settings page and click **Download & install (~300 MB)**; the plugin installs `sentence-transformers` and downloads the ~95 MB `bge-small-zh-v1.5` model, then offers **Enable / Disable / Rebuild vectors / Delete model**.

What it costs once enabled (measured / estimated):

- Disk: ~0.6–1.1 GB of installed dependencies + ~95 MB model + ~2 KB per chunk of vectors;
- Memory: roughly 300–500 MB extra (PyTorch runtime);
- Speed: first load takes about 10 seconds (background warm-up); each warm query adds roughly 50–300 ms; the first full vector build takes one extra pass;
- While uninstalled the plugin stays pure BM25 and makes no network requests.

## Supported formats

| Format | Parsing | Citation info | Notes |
|---|---|---|---|
| `.md` / `.markdown` | Heading-aware chunking; front matter recognised; `##` and deeper headings become chapters | Title, chapter heading, line range | The first `#` is the document title, not a chapter |
| `.txt` | Plain-text chunking; chapter lines detected (`第N章/卷/节/回`, `卷N`, `…纪/传/志`, 序章 / 楔子 / 尾声 …) | Line range, chapter title | Paragraph chunking when no chapter lines exist |
| `.pdf` | Text extraction via PyMuPDF | Page number | Scanned files have no text layer; OCR first |
| `.docx` | `word/document.xml` parsed with `zipfile` | Title (`dc:title`; first paragraph as fallback) | Tables and images are treated as plain text |
| `.html` / `.htm` | `HTMLParser`; script/style nodes skipped | `<title>` | Block-level tags become newlines |
| `.json` | Flattened recursively to `a.b[0] = value` | Key path | Depth limit 8, 2,000 characters per value, 2 MB total |

Recursive ingestion skips hidden directories, `.git`, `node_modules`, `.venv` and `__pycache__`; a `.kbignore` at the index root can exclude more (`build/`, `*.tmp`, `!keep.md` negation, `#` comments).

## Tool reference

| Tool | Purpose | Main arguments |
|---|---|---|
| `kb_ingest` | Ingest documents | `paths`, `workspace`, `session`, `force`, `prune`, `max_files`, `max_file_mb`, `with_embeddings` |
| `kb_search` | Search passages | `query`, `workspace`, `session`, `fallback`, `top_k`, `mode`, `weights`, `include_superseded`, `context` |
| `kb_ask` | Return evidence and sources (no rewriting or summarising) | as `kb_search`, plus `max_chars` |
| `kb_outline` | List documents and headings | `query` (path or title filter), `workspace`, `session`, `limit` |
| `kb_get` | Read source by path/chunk ID; `path + chapter` reads a whole chapter | `path`, `chunk_id`, `chapter`, `start_line`, `end_line`, `max_chars` |
| `kb_delete` | Move to the recycle bin (search/lists stop returning it; file stays); `restore: true` restores | `path`, `restore`, `workspace`, `session` |
| `kb_stats` | Index statistics and health (incl. `integrity`) | `workspace`, `session`, `verify_hashes` |
| `kb_sync` | Incremental sync | `max_files`, `prune` |
| `kb_clear` | Clear indexes | `scope`: `session` / `workspace` / `all` |

Every 30 seconds the plugin lazily scans **explicitly subscribed directories** (only when you pass a directory to `kb_ingest`): new/changed files are ingested, deleted files are marked `missing`; passing a single file never subscribes its parent. Deletes are recycle-bin moves (`trash.jsonl`); `kb_clear` or "empty recycle bin" removes entries for real.

## Settings page (Knowledge Base)

- **File list**: file name + real path; live search by name/path, type filter (with counts) and missing filter;
- **Per-row actions**: open the containing folder and select the file, copy path, delete (to recycle bin);
- **Batch & missing cleanup**: tick rows to move to recycle bin in one request (up to 500); one-click cleanup for missing entries;
- **Recycle bin**: restore / delete permanently / empty;
- **Semantic search (optional)**: shows install size and offers install, enable, disable, rebuild vectors, delete model;
- **Route admission**: the settings API registers with DSH route admission (`auth: 'required'`); older hosts fall back to a same-origin loopback check;
- Every action edits only the index (`manifest.json`, `chunks.jsonl`, `trash.jsonl`); **files on disk are always kept**.

## Installation and upgrade

From npm (desktop plugin market installs npm packages only):

```powershell
dsh plugin --profile desktop add dsh-pure-search@1.6.2
```

From the git repository:

```powershell
dsh plugin --profile desktop add "git+https://github.com/silentlamb05147/dsh-pure-search.git"
```

Local development via link:

```powershell
dsh plugin --profile desktop add "link:<repo path>"
```

Restart DSH after installing. Build an index before first use (tool names keep the `kb_*` prefix):

```json
{ "paths": ["<your documents folder>"], "workspace": "my-docs" }
```

Upgrade by running `add` again and restarting; the index format is backward compatible and needs no rebuild.

## Performance and accuracy

| Metric | Result |
|---|---|
| 7 docs / 259 KB / 376 chunks, 7 natural-language questions, top-3 | 7 / 7 |
| Per-query latency | median 2.7 ms, p95 6.6 ms |
| 10,000-chunk synthetic corpus | median 45 ms (upstream 1,077 ms) |
| 1.33M-character novel (1,472 chunks / 438 chapters) | first query 3.3 s (cache build); median 16.7 ms afterwards |
| 590k-character *Jinshu* (695 chunks / 130 biographies) | first query 1.9 s; median 8.8 ms afterwards |

20 real-novel questions with human-labelled chapters and anchor passages: literal top-1 **10/10**, top-5 10/10; paraphrase top-1 **4/10**, top-5 **6/10**; overall top-1 14/20, top-5 16/20.

## Known limitations

- Plain BM25 has limited paraphrase recall (4–6 / 10); install optional semantic search manually from the settings page (sizes above).
- Scanned PDFs have no text layer; OCR first.
- DOCX extraction keeps body text only; no tables, images or comments; DOCX heading styles are not treated as chapters.
- JSON is flattened only; nesting deeper than 8 levels is truncated.
- Divergence from upstream 0.4.x and merge strategy: [UPSTREAM-DIFF.md](UPSTREAM-DIFF.md).

## Development

- Developer notes: [DEVELOPMENT.md](DEVELOPMENT.md);
- Tests: `node test/run-all.mjs` (nine suites: smoke, layers, section-rerank, chapter, delete, watch-scope, features, guards, http);
- CI: `.github/workflows/ci.yml` (Ubuntu / Windows, Node 20 / 22);
- Upstream sync: not automatic; merge on demand with `git fetch upstream && git merge`; conflict hotspots and steps in `UPSTREAM-DIFF.md`.

## License

MIT. Derived from [imaused/dsh-kb-lite](https://github.com/imaused/dsh-kb-lite) (MIT); original copyright remains with the original author.
