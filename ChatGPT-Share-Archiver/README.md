# ChatGPT Share Archiver v2.1.1 — HTML 优先，高保真离线归档

本项目支持普通 ChatGPT 公开分享链接和 Codex 共享快照。**默认导出可双击离线打开的 HTML，而不是 XML**；同时将可获取的源数据保存为同名 JSON 文件。软件不属于 OpenAI 官方产品。

## 默认导出格式

- 项目名-聊天标题.html：单文件 HTML，内置 CSS，不依赖在线脚本；展示聊天角色、消息顺序、Markdown 标题、粗体、列表、引用、代码块、表格与可转换的 LaTeX 数学公式；每条消息均可展开原始 Markdown。
- 项目名-聊天标题.json：结构化备份，保留未渲染的原始会话字段。Codex 保存接口 JSON 快照；普通 ChatGPT 分享保存 React Router 索引数据（只限公开页面实际返回的内容）。
- 程序将 HTML 和 JSON 同时保存到 chat_archives；浏览器自动下载 HTML，并提供 JSON 备份下载链接。原有 XML 文件不会被覆盖或删除。

## 支持内容与限制

- 支持 https://chatgpt.com/share/UUID 和 https://chatgpt.com/s/cx_... 公开分享。
- 文本尽可能保持原有内容和次序。源数据没有提供的图片原文件、附件二进制、未公开的工具调用结果无法恢复；已有资源引用和非文本记录尽量保留。
- HTML 离线可以查看文本、排版、代码、表格与 MathML 公式；网络图片可能仍需要联网。不会在导出 HTML 中加载第三方 JavaScript。
- 页面结构变化、网络代理、分享权限或接口风控均可能导致抓取失败；请保留诊断信息用于后续适配。

## Windows 使用

在 GitHub Actions 的 ChatGPT Share Archiver - Windows EXE 构建中下载 ChatGPT-Share-Archiver-Windows，解压后双击 ChatGPT-Share-Archiver.exe。此前的 EXE 不会读取新的源码改动，请停止旧后台进程后再运行新 EXE。本地 UI 地址为 http://127.0.0.1:8791。

## 命令行

python scripts/export_shares.py https://chatgpt.com/share/01234567-89ab-cdef-0123-456789abcdef

默认生成 HTML 与 JSON。若需要旧 XML 兼容格式，可使用 --format xml。使用 --format json 则仅保存 JSON 结构备份。

## v2.1.0 无损归档基础架构（冻结需求）

- JSON v3 保存原始公开源数据、归档树、SHA-256 清单、资源对象和 URL 引用映射；相同图片二进制只保存一次。历史文件不覆盖。
- HTML 和 JSON 在同一次导出共用校验后的缓存。导入 v3 默认完全离线，不重复下载；可勾选联网补齐缺失图片。旧 v2 JSON 可读取，但未保存的图片仍需补下载。
- 核对消息顺序、数量、角色、ID（缺失 ID 单列）、正文哈希与实际 HTML 原始正文；Octane 公开源存在时比对 ID、角色与正文。其他旧源格式未实现独立语义比对，报告标为不可验证。
- HTML 和 JSON 均包含完整性报告，区分缺失图片、原附件限制、未验证源和实际错误。SHA-256 检测损坏，不是身份认证签名。
- 新增静态选项、控件值、表单、表格分组等支持；不执行脚本或推断未知动态状态。未知组件继续使用 Markdown/附属资料回退。
- 图片上限单张 2 MiB、去重资源总量 12 MiB，JSON 导入上限 128 MiB。验证 Base64、长度、MIME 文件签名与 SHA-256，不宣称像素级解码或原图精度校验。

## v2.2.0 官方数据导出导入（开发中）

- 新增 `scripts/official_export.py`：直接读取 ChatGPT 官方数据导出 ZIP 中的 `conversations.json`，不解压到磁盘；限制 ZIP 总解压大小、JSON 大小、文件数、会话数和单会话消息数。
- 保留 user/assistant 消息树顺序、分支节点、时间戳、消息 ID 和可读文本；非文本/多模态消息用明确占位符提示，原始会话数据在 JSON 源数据中保留。
- 新增命令行转换器：`python scripts/import_official_export.py <ChatGPT-export.zip> --output chat_archives`，为每条会话输出离线 HTML 与 JSON。
- 该功能尚未支持通过 GUI 选择 ZIP，也尚未实现已登录浏览器 CDP 采集；导入后需要检查消息数量与分支顺序。官方导出中未包含的内容无法恢复。

## v2.1.2 HTTP 故障分类（开发分支）

- 将公开分享页持续 HTTP 408/429/5xx 与 HTML/JSON 解析失败分开报告。对 408、429 及 5xx 执行最多三次有限重试，尊重短 Retry-After；重试耗尽后进行一次 Headless 浏览器交叉检查，不再重复启动多个浏览器模式。
- 错误诊断仅保留安全响应元数据（Content-Type、Server、CF-Ray、请求 ID、Retry-After 等）及错误体长度/短哈希，不记录 Cookie、完整响应体或聊天内容。
- 对浏览器返回的常见 503 错误页做识别，避免将服务端错误页误判为新协议或解析器故障。
- 该改动改善故障分类和诊断，不会绕过服务端限制，也不能恢复服务器未返回的会话数据。当前为开发分支，尚待 CI 验证。

## v2.1.1 分享页诊断与手动导入

- 对新版空壳页面显示结构诊断（主 JSON、conversation、消息数、协议、settled、transcript、streaming），不输出会话正文或认证数据。
- 常规两轮浏览器抓取失败且出现新版标记时，追加一次延长虚拟时间的抓取；不降低完整性或分享身份验证标准。
- 新增「打开分享页 HTML」：普通浏览器中公开分享页加载完成后 Ctrl+S 保存 HTML（或保存 view-source HTML），可直接本地解析。仅接受可验证的完整公开分享页；旧归档 HTML 请使用相应 JSON 导入。
- 尚无此次故障的实际页面样本，不能断言已适配未知新协议；若普通浏览器也无完整会话，诊断仍会失败。

## 历史修复

- v2.0.6：修复 HTTP IncompleteRead 未被捕获的问题。分享页及 Codex 遇到传输中断最多尝试三次，普通分享仍可回退到浏览器；校验声明响应长度，拒绝截断数据。单张图片的网络异常独立隔离，遇到传输中断额外重试一次后继续备用地址，失败只记录诊断及链接，不中止其他图片及正文/JSON 导出。

- v2.0.5：支持历史归档 JSON 本地导入及重新导出（默认不联网；可勾选图片下载），命令行 `--json-file` 同样支持归档备份。对可安全静态解析的结构按原位置渲染链接、引用、图片、静态控件，保留完整 Markdown 正文与 JSON，无法解析的消息继续使用 Markdown 加附属资料。图片按 CDN、缩略图、许可原图域名回退，记录失败类型，不执行页面代码、不允许任意地址下载、不跟随重定向。历史 sandbox 文件只标记引用，不恢复文件本体。

- v2.0.4：正文及原始 JSON 不变，恢复消息附属的公开链接、来源引用、图片与公开思考摘要；将静态选项及可识别的清单保留，不执行页面程序。导出时仅从公开图片 CDN 尝试限量下载 PNG/JPEG/GIF/WebP（不跟随重定向），成功以 data URL 嵌入，失败则明确保留引用；统计链接、引用、图片与嵌入数量。修复普通转义括号被误识别为数学公式的问题。复杂交互、未解析组件、原附件仍不能保证还原。

- v2.0.3：新增 Octane/Web Mobile 协议 2 的结构化会话读取；校验分享身份、完成状态、消息 ID、角色、顺序、用户计数与最后一条消息；支持虚拟化聊天记录。JSON 备份保留公开会话和 transcript，排除页面登录及会话环境；仍不执行页面脚本或恢复未公开附件。旧 React Router 和 Codex 分支保留。

- v2.0.2：修正前端残留 XML 文案，增加 JSON 下载链接与版本显示；完整数据优先，缺失时允许身份匹配的页面可见消息作为部分归档，UI 和 HTML 明确警告，导出前确认，JSON 标记不完整。兼容 streamController 别名和换行记录。真实报错页面仍待验证。

- v2.0.1：浏览器抓取非空但缺少完整会话时继续重试；校验分享 ID；解析器兼容多个 share 路由、enqueue 空白及 globalThis 写法。失败诊断仅报告 HTML 大小和 stream chunk 数量，不输出聊天正文。CLI 部分 DOM 导出仍需显式开启，在线真实样本待验证。

- v1.1.2：公开分享页直接 HTTPS 获取及 Chrome/Edge 空 HTML 重试。
- v1.1.1：PyInstaller 后台子进程独立解包，避免 base_library.zip 被提前删除。
- 2026-11-04 Crashpad 修复：忽略浏览器临时配置文件清理时的 WinError 5。

## 构建与测试

运行 python -m unittest discover -s tests -v。GitHub Actions 安装 HTML 渲染依赖、执行离线回归测试、构建 PyInstaller Windows EXE，并做启动冒烟测试；真实联网分享读取仍需要在用户环境确认。

---

# ChatGPT Share Archiver v2.1.1 — HTML-first, high-fidelity offline archiving

Supports ordinary public ChatGPT share links and Codex shared snapshots. The default export is HTML that can be opened offline by double-clicking, not XML; available source data is also saved in a same-named JSON file. This software is not an official OpenAI product.

## Default export formats

- Project name-chat title.html: single-file HTML with embedded CSS and no online scripts. Displays roles, message order, Markdown headings, bold, lists, quotations, code blocks, tables and convertible LaTeX; each message exposes its original Markdown.
- Project name-chat title.json: structured backup retaining unrendered original conversation fields. Codex saves API JSON snapshots; ordinary shares save React Router indexed data, limited to what the public page actually returns.
- HTML and JSON are both saved in chat_archives; the browser automatically downloads HTML and offers a JSON backup link. Existing XML files are not overwritten or deleted.

## Supported content and limitations

- Supports public https://chatgpt.com/share/UUID and https://chatgpt.com/s/cx_... shares.
- Text retains original content and order as far as possible. Original images, attachment binaries and non-public tool results absent from the source cannot be recovered; available resource references and non-text records are retained where possible.
- Offline HTML displays text, formatting, code, tables and MathML equations. Network images may still require connectivity. No third-party JavaScript loads in exported HTML.
- Page structure changes, proxies, sharing permissions or API risk controls can cause retrieval failure. Retain diagnostics for future adaptation.

## Windows usage

Download ChatGPT-Share-Archiver-Windows from the GitHub Actions ChatGPT Share Archiver - Windows EXE build, extract and double-click ChatGPT-Share-Archiver.exe. Old EXEs do not read new source changes; stop the old background process before running the new EXE. Local UI: http://127.0.0.1:8791.

## Command line

python scripts/export_shares.py https://chatgpt.com/share/01234567-89ab-cdef-0123-456789abcdef

Generates HTML and JSON by default. Use --format xml for legacy XML compatibility, or --format json for structured JSON backup only.

## v2.1.0 lossless archive infrastructure (frozen requirements)

- JSON v3 retains original public source data, archive tree, SHA-256 manifest, resource objects and URL-reference mapping. Identical image binaries are stored once. Historical files are not overwritten.
- HTML/JSON share validated caches in each export. v3 imports are fully offline by default, without repeated downloads; optionally fetch missing images online. Legacy v2 JSON is readable, but images not stored need downloading.
- Verify message order, count, roles, IDs (report missing IDs separately), body hashes and actual original HTML message text. Compare IDs, roles and bodies when an Octane public source is available. Other legacy formats lack independent semantic comparison and are reported as unverifiable.
- HTML/JSON include integrity reports distinguishing missing images, original attachment limitations, unverified sources and actual errors. SHA-256 detects corruption; it is not an authentication signature.
- Supports static options, control values, forms and table grouping; does not execute scripts or infer unknown dynamic states. Unknown components fall back to Markdown/auxiliary data.
- Individual images limited to 2 MiB, deduplicated resource total to 12 MiB, JSON imports to 128 MiB. Verify Base64, length, MIME signatures and SHA-256; do not claim pixel-level decoding or original image fidelity verification.

## v2.1.1 share-page diagnostics and manual import

- New shell-only pages display structural diagnostics (main JSON, conversation, message count, protocol, settled, transcript, streaming) without conversation text or credentials.
- After two normal browser retrieval failures with new-format markers, add an extended virtual-time retrieval attempt without relaxing integrity or share-identity checks.
- New “打开分享页 HTML” (Open share-page HTML): after the public page finishes loading in a normal browser, save HTML with Ctrl+S (or save view-source HTML) for local parsing. Accept only verifiable complete public pages; import corresponding JSON for old archive HTML.
- No actual sample of this failure is available yet, so adaptation to unknown protocols is unproven. Diagnostics still fail if the normal browser lacks a complete conversation.

## Historical fixes

- v2.0.6: fixed uncaught HTTP IncompleteRead. Retry share/Codex transfer interruptions up to three times; ordinary shares can fall back to browser. Verify declared response length and reject truncation. Isolate individual image network errors; retry interrupted images once more before alternative URLs. Record diagnostics/links on failure without aborting other images or text/JSON export.
- v2.0.5: local historical JSON import/re-export (offline default; optional image downloads), including CLI --json-file. Safely statically parsable structures render links, citations, images and static controls in place, preserving complete Markdown and JSON. Unknown messages fall back to Markdown and auxiliary data. Image fallback uses CDN, thumbnail and authorized original-image domains; records error types without executing page code, arbitrary downloads or redirects. Historical sandbox files retain references only, not file contents.
- v2.0.4: restores public attached links, citations, images and public reasoning summaries without altering text/original JSON; preserves static options and recognizable lists without executing page programs. Limited PNG/JPEG/GIF/WebP downloads from public image CDNs only, no redirects; successful images embedded as data URLs, failed ones retain references. Counts links, citations, images and embeddings. Fixed ordinary escaped parentheses misidentified as math. Complex interactions, unparsed components and original attachments still cannot be guaranteed.
- v2.0.3: structured Octane/Web Mobile protocol 2 reading; verify share identity, completion, message IDs, roles, order, user count and last message; supports virtualized conversation records. JSON retains public conversation/transcript excluding login and session environment; no page script execution or recovery of non-public attachments. Legacy React Router and Codex routes retained.
- v2.0.2: corrected remaining XML wording, added JSON download and version display; prioritize complete data. If missing, identity-matching visible page messages may be a partial archive, with UI/HTML warning, export confirmation and incomplete JSON flag. Supports streamController aliases and newline records. Real failing pages await verification.
- v2.0.1: retry nonempty browser pages without complete conversation, verify share ID, support multiple share routes, enqueue whitespace and globalThis variants. Failure diagnostics report only HTML size and stream chunk counts, not conversation text. CLI partial DOM export still requires explicit enabling; real online samples remain unverified.
- v1.1.2: direct HTTPS for public shares and Chrome/Edge retries for empty HTML.
- v1.1.1: independent PyInstaller background process extraction to prevent premature base_library.zip deletion.
- 2026-11-04 Crashpad fix: ignore WinError 5 during temporary browser profile cleanup.

## Build and tests

Run python -m unittest discover -s tests -v. GitHub Actions installs HTML rendering dependencies, runs offline regressions, builds the PyInstaller Windows EXE and performs a startup smoke test. Real online share retrieval still needs confirmation in the user's environment.
