# dsh-pure-search

[![ci](https://github.com/silentlamb05147/dsh-pure-search/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/silentlamb05147/dsh-pure-search/actions/workflows/ci.yml)

**给 DeepSeek Harness 用的本地文档检索插件：把个人电脑里的文档收进一个本地索引，用毫秒级速度找出你要的文件和原文段落，并给出可核对的出处。**

[English](README.md) | 简体中文

| 版本 | 许可 | 运行环境 |
|---|---|---|
| 1.6.3（2026-12-16） | MIT | DSH 0.2.1-rc.2 / 0.2.2-rc.1；Node.js ≥ 18；Python ≥ 3.9 |

> **它是什么**：一个文档检索插件，专门解决“我的文档库里有这些文件，帮我快速翻出来”。
> **它不是什么**：不是记忆插件（不记录对话、不记偏好），不是知识工作台（不做知识图谱、不自动整理笔记），也不生成答案——只返回原文和出处。
>
> 基于 [imaused/dsh-kb-lite](https://github.com/imaused/dsh-kb-lite)（MIT）0.4.x 重构：新增 DOCX / HTML / JSON 解析、工作区与会话分层、章节识别与整章读取、段落级重排、索引管理页、回收站、写锁与完整性自查。默认完全离线。

---

## 为什么适合个人使用

- **快**：日常规模（395 块）单次查询中位 **2.7 ms**（p95 6.6 ms）；10,000 块语料中位 **45 ms**。建索引 8 篇 / 376 块 **132 ms**，37 篇 / 2,013 块 **746 ms**。
- **小**：插件本体约 **0.3 MB**（整仓库 0.7 MB），**零运行时依赖**（BM25、分词、DOCX/HTML/JSON 解析全用 Python 标准库）；索引只保存切块文本和元数据，**不复制原文件**，不做后台服务、不监听端口。默认不安装任何模型——不下载、不联网、不占额外空间。
- **找文件**：按文件名 / 真实路径搜索，按类型筛选（MD / PDF / DOCX / HTML / JSON / TXT），按“缺失”筛选，结果直接给出 `path`、`title`、`heading`、`start_line` / `end_line` / `page`，`kb_get` 可读原文或整章。
- **找段落**：中文 BM25 二元组切词；`matched_terms` 告诉你为什么命中；片段以命中位置为中心，而不是固定头部截断；文档—段落两段式重排，合成评测里“答案段出现在结果中”从 24% 提到 95%。
- **个人文档库**：工作区间隔离 + 会话私有层；源文件移动/删除后条目标记缺失，不影响已存内容检索；设置页可打开文件夹定位、复制路径。
- **管理放心**：设置页只改索引、绝不动磁盘原文件；删除先进回收站，可恢复、可彻底删除、可清空；带 `.kbignore` 忽略规则、跨进程写锁、`kb_stats.integrity` 完整性自查。

## 事实速览

| 指标 | 数值 | 测试条件 |
|---|---|---|
| 单次查询延迟 | 中位 **2.7 ms**，p95 6.6 ms | 395 块中文语料，引擎复用、索引已缓存 |
| 万块规模延迟 | 中位 **45 ms** | 10,000 块合成语料；同条件上游实现 1,077 ms |
| 字面检索准确率 | top-1 **10 / 10** | 真实小说 20 题中字面题 |
| 语义检索准确率（纯 BM25） | top-1 **4 / 10**，top-5 **6 / 10** | 真实小说 20 题中同义改写题 |
| 段落命中提升 | **24% → 95%** | 合成 50 篇 100 题，答案段出现在返回结果中 |
| 建索引耗时 | **132 ms / 746 ms** | 8 篇 376 块 / 37 篇 2,013 块 |
| 插件体积 | 引擎 169 KB + 插件 80 KB | 不含可选语义模型 |

## 占用空间明细

| 项目 | 大小 | 说明 |
|---|---:|---|
| 插件本体 | **约 0.3 MB** | 引擎 + 宿主插件 + 设置页；零运行时依赖 |
| 索引 | 约原文本的 1–1.5 倍 | 只存切块文本、标题、行号和元数据，不复制原文件；实测 376 块约 0.4 MB |
| 语义检索模型（可选，默认不装） | **约 95 MB** | `BAAI/bge-small-zh-v1.5` 的 `model.safetensors` 为 95,827,648 B，另有 tokenizer 约 0.5 MB |
| 语义检索 Python 依赖（可选） | **下载约 200–230 MB，安装后约 0.6–1.1 GB** | `sentence-transformers` 会拉起 PyTorch（wheel 121 MB）以及 scipy、transformers、numpy 等共 48 个包 |
| 语义向量（可选） | **约 2 KB / 块** | 512 维 × float32；376 块约 0.77 MB，10,000 块约 20 MB |

## 语义检索（可选，默认关闭）

默认只使用 BM25：不联网、不调模型、不占额外空间。想按意思检索时，到设置页的「语义检索（可选）」卡片点击 **下载并安装（约 300 MB）**，插件会安装 `sentence-transformers` 并下载约 95 MB 的 `bge-small-zh-v1.5` 模型；之后可随时 **启用 / 关闭 / 重建向量 / 删除模型**。

开启后的代价（实测/估算）：

- 磁盘：依赖安装后约 0.6–1.1 GB + 模型约 95 MB + 向量约 2 KB/块；
- 内存：额外约 300–500 MB（PyTorch 运行时）；
- 速度：首次加载约 10 秒（后台预热）；warm 后每次查询多约 50–300 ms；首次全量建向量需要一次额外时间；
- 未安装时插件保持纯 BM25，不产生任何网络请求。

## 支持哪些文档

| 格式 | 解析方式 | 引用信息 | 说明 |
|---|---|---|---|
| `.md` / `.markdown` | 标题感知分块，识别 front-matter；`##` 及更深标题识别为章节 | 标题、章节标题、行号 | 文档首个 `#` 视为标题而非章节 |
| `.txt` | 纯文本分块，识别章节行（`第N章/卷/节/回`、`卷N`、`…纪/传/志`、`序章/楔子/尾声` 等） | 行号、章节标题 | 无章节行时按段落切分 |
| `.pdf` | PyMuPDF 提取文本 | 页码 | 扫描件无文字层，需先 OCR |
| `.docx` | 标准库 `zipfile` 解析 `word/document.xml` | 标题（`dc:title`，缺省取首段） | 表格与图片按纯文本处理 |
| `.html` / `.htm` | 标准库 `HTMLParser`，跳过脚本与样式节点 | `<title>` | 块级标签转换为换行 |
| `.json` | 递归扁平化为 `a.b[0] = value` | 键路径 | 深度上限 8，单值 2,000 字，总量 2 MB |

目录递归入库自动跳过隐藏目录、`.git`、`node_modules`、`.venv`、`__pycache__`；索引根下的 `.kbignore` 可再排除项目噪音（`build/`、`*.tmp`、`!keep.md` 取反、`#` 注释）。

## 工具接口

| 工具 | 用途 | 主要参数 |
|---|---|---|
| `kb_ingest` | 文档入库 | `paths`、`workspace`、`session`、`force`、`prune`、`max_files`、`max_file_mb`、`with_embeddings` |
| `kb_search` | 检索文本块 | `query`、`workspace`、`session`、`fallback`、`top_k`、`mode`、`weights`、`include_superseded`、`context` |
| `kb_ask` | 返回原文证据与出处（不改写、不摘要） | 同 `kb_search`，另含 `max_chars` |
| `kb_outline` | 列出文档与标题结构 | `query`（按路径或标题过滤）、`workspace`、`session`、`limit` |
| `kb_get` | 按路径或块 ID 读原文；`path + chapter` 读整章 | `path`、`chunk_id`、`chapter`、`start_line`、`end_line`、`max_chars` |
| `kb_delete` | 移到回收站（搜索与列表不再返回，原文件不动）；`restore: true` 恢复 | `path`、`restore`、`workspace`、`session` |
| `kb_stats` | 索引统计与健康检查（含 `integrity`） | `workspace`、`session`、`verify_hashes` |
| `kb_sync` | 增量同步 | `max_files`、`prune` |
| `kb_clear` | 清理索引 | `scope`：`session` / `workspace` / `all` |

每 30 秒对**显式订阅的目录**（只有传目录给 `kb_ingest` 时才会订阅）惰性扫描：新增/变更自动入库，删除标 `missing`；传入单个文件不会连带同目录其它文档。删除是移入回收站（`trash.jsonl`），`kb_clear` 或“清空回收站”才真正移除。

## 设置页（知识库管理）

- **文件列表**：文件名 + 真实路径，支持按文件名/路径实时搜索、按类型筛选（带数量）、按缺失筛选；
- **每行操作**：打开所在文件夹并选中文件、复制路径、删除（移入回收站）；
- **批量与缺失清理**：勾选后批量移入回收站（单次上限 500）；缺失条目一键清理；
- **回收站**：恢复 / 彻底删除 / 清空；
- **语义检索（可选）**：显示安装与占用大小，提供安装、启用、关闭、重建向量、删除模型；
- **接口准入**：设置页接口按 DSH 路由准入注册（`auth: 'required'`），旧宿主回退到同源 loopback 检查；
- 所有操作只改索引（`manifest.json`、`chunks.jsonl`、`trash.jsonl`），**磁盘原文件始终保留**。

## 安装与升级

从 npm 安装（桌面端插件市场只接受 npm 包）：

```powershell
dsh plugin --profile desktop add dsh-pure-search@1.6.3
```

从 Git 仓库安装：

```powershell
dsh plugin --profile desktop add "git+https://github.com/silentlamb05147/dsh-pure-search.git"
```

本地开发用链接安装：

```powershell
dsh plugin --profile desktop add "link:<仓库路径>"
```

安装后重启 DSH。首次使用先建立索引（工具名保持 `kb_*` 前缀）：

```json
{ "paths": ["<你的文档目录>"], "workspace": "my-docs" }
```

升级重新执行 `add` 并重启；索引格式向后兼容，无需重建。

## 性能与准确率

| 指标 | 结果 |
|---|---|
| 7 篇 / 259 KB / 376 块，7 个自然语言问题 top-3 | 7 / 7 |
| 单次查询延迟 | 中位 2.7 ms，p95 6.6 ms |
| 10,000 块合成语料 | 中位 45 ms（同条件上游 1,077 ms） |
| 1.33M 字小说（1,472 块 / 438 章） | 首次查询 3.3 s（构建缓存）；此后中位 16.7 ms |
| 59 万字《晋书》（695 块 / 130 传纪） | 首次查询 1.9 s；此后中位 8.8 ms |

20 题真实小说评测（人工标注期望章节与锚点原文）：字面 top-1 **10/10**、top-5 10/10；同义改写 top-1 **4/10**、top-5 **6/10**；合计 top-1 14/20、top-5 16/20。

## 已知限制

- 纯 BM25 对同义改写召回有限（4–6 / 10）；需要语义检索请在设置页手动安装（见上方大小说明）。
- 扫描版 PDF 无文字层，需先 OCR。
- DOCX 只提取正文文本，不保留表格结构、图片与批注；DOCX 样式标题不识别为章节。
- JSON 只扁平化，深度超过 8 层截断。
- 与上游 0.4.x 的分叉与合并策略见 [UPSTREAM-DIFF.md](UPSTREAM-DIFF.md)。

## 开发与维护

- 开发说明见 [DEVELOPMENT.md](DEVELOPMENT.md)；
- 测试：`node test/run-all.mjs`（九套：smoke、layers、section-rerank、chapter、delete、watch-scope、features、guards、http）；
- 持续集成：`.github/workflows/ci.yml`（Ubuntu / Windows，Node 20 / 22）；
- 上游同步：不自动跟随，按需 `git fetch upstream && git merge`，冲突热点与步骤见 `UPSTREAM-DIFF.md`。

## 许可证

MIT。本项目源于 [imaused/dsh-kb-lite](https://github.com/imaused/dsh-kb-lite)（MIT），原始版权归原作者所有。
