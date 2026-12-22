# UAMB 0.15.0 · local gateway preview

需要 Node.js 24。解压后保留全部目录。将下列命令及参数分别填入 MCP 客户端，替换为实际绝对路径。仅选择可信、无敏感信息的项目目录。删除 --terminal 可关闭诊断命令。无需 API Key。不要在终端等待聊天提示，标准输入输出专用于 MCP。

Use Node.js 24. Extract the whole package and replace both paths below. Configure your MCP client to launch this process directly. Only grant a trusted project directory without secrets. Omit --terminal to disable diagnostics. No API key is required. Standard I/O carries protocol messages only.

```json
{
  "mcpServers": {
    "uamb": {
      "command": "node",
      "args": ["/absolute/path/gateway.mjs", "/absolute/path/project", "--terminal"]
    }
  }
}
```

Windows example / Windows 示例: ["C:/UAMB/gateway.mjs", "C:/Projects/demo", "--terminal"]

- local_read_file {"path":"README.md"} — UTF-8，只读 / read only, 512000 bytes
- local_terminal {"command":"pwd"} — 工作目录 / working directory
- local_terminal {"command":"node_version"} — Node 版本 / Node version

不含桌面安装程序或任意命令执行。不要允许不可信进程并发修改授权目录或其父目录。
No desktop installer or arbitrary commands. Do not allow untrusted concurrent edits of the authorized directory or its ancestors.

## MCP Roots · 可选严格模式 / Optional strict mode

桌面启动前勾选“要求客户端声明相同目录”，或在命令后添加 `--client-roots`。默认关闭，沿用本机目录和令牌授权，客户端无需提供 Roots。开启后，网关在工具发现及调用时请求 `roots/list`，只保留客户端与本机已授权目录完全匹配的工具。传入规范目录的本机 file URI，例如 `file:///home/me/demo` 或 `file:///C:/Projects/demo`。目录名区分大小写。父目录、子目录和别名均不替代已选目录。请将所需子目录单独挂载。

Enable Require matching MCP Roots or append `--client-roots`. Default mode keeps local and token grants without requesting Roots. Strict mode requests roots/list on discovery and invocation. Use the exact canonical local directory as a file URI, including case. A parent, child or alias does not match. Mount a narrower folder explicitly.

客户端需声明 roots 能力并响应请求。支持变更通知时发送 `notifications/roots/list_changed`，网关会通知客户端刷新工具清单。无能力、空列表、请求失败、超过 128 项或超时（5 秒）均不提供本地工具。严格模式只接受逐项绑定目录的第三方工具注册表。目录声明不会创建挂载或覆盖令牌授权。

Clients must advertise Roots and respond. Send notifications/roots/list_changed after updates to trigger tool rediscovery. Missing support, empty or failed replies, over 128 entries or a five-second timeout expose no local tools. Strict mode requires explicit per-peer root bindings for registered tools. Roots never add mounts or override token grants.

## Sampling · 单条文本 / Single text message

默认关闭。仅为已审核的单工具服务加入下列字段，保留原 entry、name、sha256 等配置，更新注册表审批哈希。不能同时配置 form 或 catalog。启动网关时添加 `--sampling`。HTTP 和 SSE 必须同时给同一个令牌分配工具和 Sampling 权限，例如服务 demo 使用 `UAMB_SCOPES=@demo.draft,@sampling:demo`。未获批准或不支持 Sampling 的客户端看不到该工具。

Off by default. Add the fields below to a reviewed single-tool peer, keeping its name, entry and digest. Renew registry approval and launch with `--sampling`. Do not combine with form or catalog. For HTTP and SSE grant both the tool and sampling scope to the same token. Unsupported or unauthorized clients do not see the tool.

```json
{
  "tools": ["draft"],
  "sampling": { "input": "text", "maxTokens": 256 }
}
```

调用 `ext_demo__draft`，例如参数 `{"text":"Summarize the following public notes ..."}`。服务需在调用期间发送一次 sampling/createMessage，单条 user 文本必须与 text 参数完全相同。输入最多 8192 个 UTF-16 代码单元，注册表令牌上限为 1–2048，等待 45 秒。网关只转发 includeContext=none 的纯文本请求，拒绝系统提示、模型偏好、工具、额外上下文及提供商参数。只接受单条 assistant 文本回复，最多 32768 个 UTF-16 代码单元。客户端决定模型、同意或拒绝及计费，可能产生费用。

The worker can request one sampling/createMessage during the call. The user text must match the configured argument exactly. Limits are 8192 UTF-16 code units in, 32768 out, 1–2048 requested output tokens and a 45-second deadline. The relay sets includeContext to none and rejects system prompts, tool use, model preferences and extra context. The client selects the model, controls consent and may incur provider charges.

## Elicitation · 已审核表单 / Approved forms

在一个只含单个工具且没有 catalog 的可信服务注册项中增加下列 form 字段，重新审核并固定注册表哈希。示例用于工具 choose。客户端负责显示表单。仅在客户端声明 elicitation.form 或兼容的空 elicitation 能力时提供该工具。HTTP/SSE 仍需授权对应工具。

Add the form field to a reviewed one-tool registry entry without a catalog and renew registry approval. This example uses choose. A form-capable MCP client renders the prompt. Empty elicitation capabilities also support legacy forms. HTTP/SSE still require the tool grant.

```json
{
  "tools": ["choose"],
  "form": {
    "message": "Choose a format",
    "requestedSchema": {
      "type": "object",
      "properties": {
        "ok": { "type": "boolean" },
        "format": { "type": "string", "enum": ["json", "csv"] }
      },
      "required": ["ok", "format"]
    }
  }
}
```

每次调用仅允许一个与注册表一致的表单，显示服务和工具名。允许 1–8 个必填布尔或固定单选字段，不支持自由文本、URL 或默认填写。45 秒超时。拒绝、关闭或答复不符合约束时不转发填写内容，工具调用返回失败。accept 表示提交表单，布尔值 false 仍为 false，服务须正确处理。该机制传递用户选择，不阻止服务在询问前执行代码，仅使用可信服务。不要收集凭据。

Each isolated tool call supports one exact approved form with a service/tool prefix, 1–8 required boolean or single-choice fields and a 45-second deadline. No free text, URLs or defaults. Declined, cancelled and invalid replies send no field values and fail the call. Accept submits values, including false. Services remain responsible for interpreting them. Form routing cannot prevent a peer from acting before it asks. Use trusted peers only and never request credentials.

## 第三方 Roots 转发 / Per-peer forwarding

仅限经审核的 Node stdio 工具。命令行同时使用 `--client-roots --registry /absolute/registry.json`。每个注册项必须新增如下字段并重新核准注册表哈希。

For reviewed Node stdio tools, combine both flags above. Add this field to each entry and renew registry approval.

```json
{ "root": { "mount": "local", "path": "/absolute/project" } }
```

path 必须与挂载的规范绝对路径完全相同。服务包应放在所有挂载目录外，目录不得交叠。每项限一个挂载，仅支持 tools。HTTP/SSE 需同时授权目录和工具，如 `UAMB_SCOPES=local,@files.read_text_file`。只有客户端声明该目录时才会启动服务。下游请求 roots/list 时只收到本机重新生成的单个 file URI。服务对其包目录和绑定的整个目录有读取权限，包括敏感文件。仅使用受信任的独立测试目录。普通模式不接受 root 字段。

Use an exact canonical absolute path and disjoint package and mount directories. One root per tools-only entry. HTTP/SSE scopes must include both the mount and tool. The client must declare this directory before the worker starts. Only a locally generated file URI is shared with the peer. The worker receives read access to its package and the entire pinned folder. Keep secrets out. Normal mode rejects root bindings.

每次发现或调用独立启动并关闭进程，增加延迟，不保留服务状态。撤销通知会关闭本会话正在运行的绑定进程，不能撤回已发出的数据。Node 权限机制不提供针对恶意代码的完整隔离。
Each discovery or call starts a fresh process. This adds latency and loses worker state. Withdrawal notifications close active bound workers in that session. Previously disclosed data cannot be recalled. Node permissions are not a sandbox for hostile code.

## 语法检查与审计 / Syntax checks and audit

桌面可单独勾选“仅检查 JS 语法”，CLI 加 `--check-js`。显式 HTTP 授权需 `local,@check-js`。调用 `local_check_js`，参数 `{"path":"src/main.js","mode":"commonjs"}`。只检查主目录内最多 512000 字节的 .js、.mjs、.cjs 文件。默认 .cjs 为 commonjs，其余为 module。可显式指定 mode。Node.js 仅解析标准输入，不执行源码、导入依赖或进行类型检查。结果含 valid、mode，语法错误时尽可能返回行号。

Check JS syntax in the desktop UI or pass `--check-js`. Explicit scopes require `local,@check-js`. Use `local_check_js` with the example above. Only .js, .mjs and .cjs files up to 512000 bytes in local are supported. Override mode if needed. Defaults to commonjs for .cjs and module otherwise. Node parses stdin without running code, resolving dependencies or type checking. Results include valid, mode and an optional error line.

桌面活动日志记录工具调用时间、类别、结果。CLI 加 `--audit` 输出到 stderr，stdout 保留给协议。MCP 客户端调用 `logging/setLevel` 后，本会话接收符合阈值的工具事件，成功为 info，失败或拒绝为 warning。ok 表示工具调用成功，语法是否有效另看 valid。审计不记录参数、路径、源码、令牌及工具原始返回值。

Desktop activity shows tool time, category and outcome. CLI `--audit` writes events to stderr. MCP clients opt in per session via `logging/setLevel` (info for completed calls, warning for failures or denials). Check valid separately for syntax results. Events omit arguments, paths, source, tokens and raw results.

## 目录和搜索 / File discovery

默认关闭。桌面启动前勾选“允许列目录及搜索正文”，或在命令行添加 `--browse`。stdio 与未显式分配范围的单令牌获得所有挂载的浏览权限。显式 HTTP/SSE 授权需同时包含目录及浏览项，例如 `UAMB_SCOPES=local,@browse:local;docs` 只允许第一个令牌浏览 local，第二个只能按路径读取 docs。请勿共享含机密的目录。

Off by default. Check List and search contents before desktop startup or pass `--browse`. Stdio and a single token without explicit scopes receive discovery for all mounts. Explicit HTTP/SSE grants require both the mount and its discovery scope. In the example above only the first token can browse local. The second can only read docs by path.

- `local_file_info` · `{"path":"README.md"}` · 文件或目录详情 / type, size and modification time
- `local_list_files` · `{"path":".","limit":20}` · 当前目录名称、相对路径、类型、大小、修改时间 / immediate entries and metadata
- `local_search_files` · `{"path":"src","query":"config","limit":20,"offset":0}` · 递归匹配文件名或正文，忽略大小写 / recursive case-insensitive name or content matches

返回 JSON 文本。将 next_offset 用作下页 offset，null 表示本轮无下一页。每页 1–100 条，默认 50。每次翻页重新扫描，目录变化可能造成重复或遗漏。上游至多列出 1,500 项或搜索 3,000 个文件并返回前 200 个匹配。possibly_truncated 提示触及上限，建议缩小 path。正文搜索跳过超过 1,000,000 字节或含零字节的文件。递归时跳过符号链接及常见构建目录，权限错误也可能导致遗漏。

The JSON text includes results and next_offset. Reuse that offset until null. Each page rescans, so changing trees can produce gaps or duplicates. Page size 1–100, default 50. Narrow the path if possibly_truncated signals the upstream caps of 1,500 entries or 3,000 scanned files and 200 matches. Text search skips files over 1,000,000 bytes or containing NUL. Recursive traversal skips symlinks and common build directories. Inaccessible files may be omitted.

## 多目录 / Multiple projects

在 args 末尾添加 "--mount", "docs", "/absolute/docs" 以启用 docs_read_file。最多八个目录（含 local）。名称以小写字母开头，最多 24 个小写字母、数字或下划线。默认情况下所有目录对同一个客户端可见。请勿将不同信任域的项目放在一起。终端诊断只使用主目录。

Append "--mount", "docs", "/absolute/docs" to args to enable docs_read_file. Up to eight roots including local. Names must match [a-z][a-z0-9_]{0,23}. By default all tools are visible to the same client. Keep separate trust domains in separate processes. Diagnostics run only in the primary directory.

## 本机 HTTP / Loopback HTTP

默认 stdio 不监听端口。仅在需要时添加 --http 8787。为每个客户端生成独立令牌，保存在密码管理器中，不要提交令牌、放入 URL 或开启公网转发。
Stdio opens no port. Use --http 8787 only when needed. Generate a separate token per client and store it privately. Never commit tokens, include them in URLs or forward the port.

Generate one token locally / 本机生成一个令牌

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

设置进程环境变量 UAMB_TOKENS 为生成的 64 位小写十六进制字符串。示例 / Set UAMB_TOKENS in the process environment to that 64-character lowercase hex string. Example launch

```sh
node gateway.mjs /absolute/project --mount docs /absolute/docs --http 8787
```

- Streamable HTTP · http://127.0.0.1:8787/mcp
- Legacy SSE · http://127.0.0.1:8787/sse
- 每次请求（包括 SSE 消息 POST）都发送 / Send on every request including SSE message POSTs: Authorization: Bearer <token>

多个令牌按逗号分隔，必须按相同顺序设置 UAMB_SCOPES。例：local;docs 仅允许第一个令牌读取主目录，第二个读取 docs。每组内用逗号分隔。@terminal 需要同时启用 --terminal，诊断针对主目录。单令牌省略权限配置时获得全部命令行授权。父目录授权包含子目录，请使用互不重叠的目录。轮换令牌需重启服务。
For comma-separated tokens, set UAMB_SCOPES in matching order. With local;docs the first token reads only local and the second only docs. Separate grants within a group by commas. @terminal also requires --terminal and runs diagnostics in local. A single token defaults to all CLI grants. Use non-overlapping roots because parent access includes descendants. Restart to rotate credentials.

限制 / Limits: 16 tokens, 8 sessions per token, 32 total, 256 KiB JSON, 15 minutes between requests. Reinitialize expired sessions. No OAuth or external network access.

## 授权本机服务 / Approved local servers

仅适用于已审核的 Node.js 24 stdio 服务。将入口、全部依赖及运行所需只读数据放入独立可信目录。不要将凭据、注册表或其他项目放入该目录。
Only use reviewed Node.js 24 stdio packages. Keep the entry, dependencies and required read-only data together in a dedicated trusted directory. Keep credentials, the registry and unrelated files elsewhere.

1. 用以下命令获取入口文件 SHA-256。Hash the reviewed entry file with this command.

   node -e "console.log(require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(process.argv[1])).digest('hex'))" /absolute/package/index.js

2. 在授权目录之外创建 registry.json，替换示例路径、哈希及工具名。Create registry.json outside all grants. Replace example paths, digest and tools.

```json
[{
  "name": "files",
  "entry": "/absolute/package/index.js",
  "sha256": "<64 lowercase hex characters>",
  "args": ["--read-only", "/absolute/package/sample"],
  "tools": ["read_text_file"]
}]
```

3. 审核注册表后，用同一命令计算 registry.json 的哈希并固定为网关环境变量 UAMB_REGISTRY_SHA256。不要在每次启动时自动计算。Review the manifest and pin its hash in the gateway environment as UAMB_REGISTRY_SHA256. Do not recompute automatically on startup.
4. 启动 / Launch: node gateway.mjs /absolute/project --registry /absolute/registry.json

stdio 可见全部已批准工具。HTTP 启用注册表时必须设置 UAMB_SCOPES，例如 local,@files.read_text_file。工具名为 ext_files__read_text_file。纯工具服务在首次发现或调用时启动独立进程，关闭会话时停止。修改配置后重新审核并重启。
Stdio exposes all approved tools. HTTP requires explicit UAMB_SCOPES with a registry, e.g. local,@files.read_text_file. The exposed name is ext_files__read_text_file. Each tools-only session starts its own worker on discovery or invocation and stops it on close. Review changes and restart to update.

最多 4 个服务，各 32 项工具。仅校验入口和配置哈希，依赖需另行审核。Node 权限模型不是操作系统沙箱，不能阻止全部网络访问。不要运行不可信代码。
Limit 4 servers and 32 tools each. Only entry and manifest hashes are pinned. Review dependencies separately. Node permissions do not provide OS sandboxing or full network isolation. Never launch untrusted code.

## 资源与提示词 / Resources and prompts

在已审核的服务对象中加入 catalog 数组。可省略 tools。每个服务最多 32 项，每项需显式授权。修改后重新审核并固定注册表哈希。
Add a catalog array to a reviewed server object. Tools are optional. Each server supports up to 32 approved entries. Review and pin the updated manifest again.

```json
{
  "catalog": [
    {"kind":"resource","alias":"intro","target":"demo://shared/readme"},
    {"kind":"template","alias":"doc","target":"demo://shared/docs/{id}"},
    {"kind":"prompt","alias":"question","target":"ask"}
  ]
}
```

假设服务名为 one / For a server named one

| 授权 / UAMB_SCOPES | 客户端标识 / Client identifier |
|---|---|
| @one:resource:intro | uamb://one/resource/intro |
| @one:template:doc | uamb://one/template/doc/{id} |
| @one:prompt:question | ext_one__question |

模板只接受末尾一个 {id}，由 1–128 个英文字母、数字、下划线或连字符组成。提示词中嵌入的资源也需同一服务的独立静态授权。启动会话时发现目录，最多读取每类八页。注册表修改后需重启。
Only a final {id} is supported, with 1–128 ASCII letters, digits, underscores or hyphens. Embedded prompt resources also require a separate static grant on that server. Catalog discovery runs at session initialization and scans up to eight pages per kind. Restart after manifest changes.

### 单文件 / Single file

下游声明 file://{+path} 时，可单独批准指定文件。例 / If the peer advertises file://{+path}, pin one file as follows.

```json
{"catalog":[{"kind":"file","alias":"report","target":"file:///absolute/package/sample/file.txt"}]}
```

服务 files 的权限为 @files:file:report，读取地址为 uamb://files/file/report。请使用规范的本机文件 URI。不要同时授权可覆盖该目录的其他工具。下游必须允许读取该文件，授权不会绕过其权限。
For files, grant @files:file:report and read uamb://files/file/report. Use a canonical local file URI. Avoid overlapping grants such as broad file tools. The downstream server must also permit the read. No general path template is exported.

## 订阅与目录通知 / Subscriptions and catalog changes

默认关闭订阅。在已审核的 catalog 条目中加入 subscribe 并重新固定注册表哈希。例如 / Subscriptions default to off. Opt in on a catalog entry and pin the reviewed manifest again.

```json
{"kind":"resource","alias":"watch","target":"demo://shared/readme","subscribe":true}
```

对名为 demo 的服务，持有 @demo:resource:watch 授权的客户端可在握手确认 resources.subscribe 后，对 uamb://demo/resource/watch 使用 resources/subscribe 和 resources/unsubscribe。通知只转发精确匹配的 URI，收到后重新读取。模板需要订阅已展开的 URI。每会话最多 64 项。不允许订阅提示词。
For server demo, grant @demo:resource:watch. If resources.subscribe is advertised, subscribe or unsubscribe using uamb://demo/resource/watch. Re-read after an update. Only exact matches are relayed. Subscribe to concrete template URIs. Limit 64 per session. Prompts cannot be subscribed to.

下游支持 listChanged 时，网关刷新已授权的资源、模板和提示词。移除条目会取消相关订阅。恢复条目后须重新订阅。网关会话仍存活时，订阅中的下游断线会触发重连尝试，重新核验脚本和目录。恢复后发出更新提醒，未记录离线历史。新客户端会话需重新订阅。
If the peer advertises listChanged, the gateway refreshes authorized resources, templates and prompts. Removal cancels matching subscriptions. Subscribe again after reappearance. Within a live gateway session, a subscribed worker disconnect triggers a reconnect attempt with entry and catalog verification. Restored subscriptions receive a refresh hint. There is no offline history. New client sessions must subscribe again.

## 工具列表变化 / Tool list changes

外部工具仍需在注册表和会话中授权。首次访问获准服务后，网关监听支持 tools.listChanged 的下游服务。客户端收到 notifications/tools/list_changed 后应重新请求 tools/list，按最新 inputSchema 构造参数。只改变未授权工具不会触发通知。

After first access, the gateway listens to peers advertising tools.listChanged. On notifications/tools/list_changed, request tools/list and use the current inputSchema. Only changes visible under the existing manifest and session grants trigger notifications.

每个服务最多扫描八页，总时限八秒。扫描失败时暂时禁用该服务的工具，重新请求 tools/list 可重试。重复名称、无效参数规则和已撤销工具不可调用。撤销无法回滚已执行的操作。修改本地授权仍需重启，未发通知的服务可能需要重新连接。

Discovery is limited to eight pages and eight seconds per peer. If discovery fails, calls are denied until a fresh scan succeeds. Request tools/list to retry. Duplicate, invalid or removed tools are unavailable. Previously executed operations cannot be undone. Restart for local grant changes and reconnect for silent peers.

## 进度与取消 / Progress and cancellation

工具调用、资源读取及获取提示词时，使用 SDK 的 onprogress 和 AbortSignal，或在 params._meta.progressToken 中提供当前会话内唯一的字符串或数字。没有进度令牌时网关不请求进度。只转发下游实际报告的递增进度，不能用进度判断最终结果。
For tools/call, resources/read and prompts/get, use SDK onprogress and AbortSignal, or supply a unique string or number in params._meta.progressToken. Without a token no progress is requested. Only increasing values reported by the peer are forwarded. Use the final response to determine success.

```js
const controller = new AbortController();
const pending = client.callTool(
  { name: 'ext_demo__run', arguments: { label: 'example' } },
  undefined,
  { signal: controller.signal, onprogress: event => console.log(event.progress) }
);
// 取消时调用 / To cancel, call controller.abort()
await pending;
```

示例假定已连接并授权兼容工具。取消通过 notifications/cancelled 转发。下游可能忽略取消，已经执行的操作无法回滚。事件仅在请求期间有效。接收方过慢时中间更新会合并，消息最多 4096 个 UTF-16 代码单元。进度不会延长调用时限。
The example assumes an authorized compatible tool. Cancellation is cooperative through notifications/cancelled. A peer can ignore it and side effects cannot be rolled back. Events are transient. Slow receivers may lose intermediate updates. Messages are capped at 4096 UTF-16 code units. Updates do not extend request timeouts.

## 0.15 · 中断 / Interruption

停止共享时，已连接的客户端可能收到 Outcome unknown。请核对执行结果后再决定是否重试。进程崩溃后不会自动重放原操作。下一次调用会尝试重新连接。
On shutdown a connected client may receive Outcome unknown. Verify effects before retrying. Interrupted calls are never automatically replayed. The next explicit call can reconnect.
