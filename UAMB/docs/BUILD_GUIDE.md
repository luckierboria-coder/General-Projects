# 构建 / Build

在 app 目录使用 Node.js 24 / From app with Node.js 24

```sh
npm ci --ignore-scripts
npm run check
npm run test:gateway
npm run build:gateway
```

输出 dist/gateway，保留整个目录。使用 [客户端配置](../app/GATEWAY.md)。将 GATEWAY_ENTRY 设为 dist/gateway/gateway.mjs 后再次运行 npm run test:gateway 验证产物。
Keep the entire dist/gateway directory. Repeat the gateway test with GATEWAY_ENTRY set to dist/gateway/gateway.mjs. Desktop packaging requires additional vendor assets.

## D01 · 从桌面启动 / Launch from Electron

在 app 目录完成上述安装后补装 Electron，运行源码。无需隧道运行包。
After the dependency installation above, install Electron and run from source. Local mode requires no tunnel binary.

```sh
node node_modules/electron/install.js
npm start
```

1. 在 Overview 找到 UAMB 本地网关。按需勾选诊断，点击“选择目录并启动”，仅选择无敏感内容的目录。In Overview, optionally enable diagnostics and select a trusted folder without secrets.
2. 在可信 MCP 客户端选择 Streamable HTTP，填入显示的完整 /mcp 地址，点击“复制令牌”，粘贴到 Bearer token 栏。若手工配置请求头，使用 `Authorization: Bearer <token>`。Use the displayed URL and copied Bearer token with a trusted client.
3. 调用 local_read_file，传入目录内相对路径。诊断仅支持 local_terminal 的 pwd 和 node_version。Call local_read_file with a relative path. Diagnostics support pwd and node_version only.
4. 点击“停止共享”或退出应用。收起窗口不会停止共享。重新启动后更新地址和令牌。Stop sharing or quit the app. Minimizing keeps access active. Refresh the endpoint and token after restart.

此路径独立于原 Local MCP 隧道控件。不要将网关 ZIP 当成桌面安装包。
The original Local MCP tunnel has separate controls. The gateway ZIP does not include Electron.

## D02 · 目录与搜索 / File discovery

启动前按需勾选“允许列目录及搜索正文”，调用 local_list_files 和 local_search_files。变更权限需先停止再启动并更新客户端凭证。详见[网关示例](../app/GATEWAY.md)。
Enable List and search contents before startup. Stop and restart to change permissions, then refresh credentials. See the gateway guide for SDK tool names and arguments.

## D03 · 文件详情与语法 / Metadata and syntax

启动前可勾选浏览权限来调用 local_file_info。单独勾选 JS 语法检查可调用 local_check_js。桌面 Activity 中查找 [gateway] 记录。构建及启动命令与 D01 相同。参数见[配置](../app/GATEWAY.md)。
Enable browsing for local_file_info and separately enable syntax checks for local_check_js. Look for [gateway] in Activity. Build and launch as for D01. See the linked configuration.

## UAMB-011 · Roots

按 D01 启动，按需勾选“要求客户端声明相同目录”。让支持 Roots 的客户端把同一个规范目录加入工作区。若工具为空，检查客户端能力、file URI、大小写和令牌权限。旧客户端保留默认设置。见[示例](../app/GATEWAY.md)。
Launch as in D01. Optionally require matching Roots and configure the same canonical workspace in the client. If no tools appear, verify capabilities, file URI, case and token grants. Leave unchecked for legacy clients.

## UAMB-012 · 官方服务复测 / Official server check

使用独立目录中已审核的 @modelcontextprotocol/server-filesystem 2.5.0 和预先核准的入口 SHA-256。在 app 目录运行以下命令。测试自动创建临时数据和测试注册表，生产注册表仍需人工审核。
Use a reviewed standalone installation and its preapproved entry digest. Run from app. The check generates only a temporary test project and registry. Review production manifests separately.

```sh
node scripts/check-roots-filesystem.mjs /absolute/package/index.js APPROVED_ENTRY_SHA256
```

此测试仅传 --read-only 给服务，项目路径由 roots/list 协商。设置 GATEWAY_ENTRY 可测试解压包。
Only --read-only is passed to the server. Project access is negotiated via roots/list. Set GATEWAY_ENTRY to verify an extracted preview.

## UAMB-013 · 表单测试 / Form checks

在 app 中运行 `node --test tests/elicitation.test.mjs`。真实接入时按[配置示例](../app/GATEWAY.md)审核注册表并重新固定哈希。使用支持 form 的客户端调用。表单由客户端显示，当前不提供 Electron 内置表单查看器。
Run the targeted suite from app. For deployment review the registry and renew its pinned hash. The connected client renders forms. Electron has no built-in form viewer.

## UAMB-014 · Sampling

在 app 下运行 `node --test tests/sampling.test.mjs`。按[配置指南](../app/GATEWAY.md)审核服务、固定注册表并显式启用 Sampling。示例测试使用受控回复，无需模型账号。
Run the targeted test from app. Review the peer, pin its manifest and opt in using the linked guide. The fixture uses scripted completions without provider credentials.

## Codex CLI · UAMB-015

构建网关后在 app 目录执行。将 /tmp/uamb-client 替换为独立临时目录。测试自行创建临时配置，无需更改个人设置。
After building in app, use a separate temporary installation path. The test creates its own configuration. See [client setup](M1_ACCEPTANCE.md).

```sh
npm install --prefix /tmp/uamb-client --ignore-scripts --no-audit --no-fund @openai/codex@0.179.0
node scripts/check-codex.mjs /tmp/uamb-client/node_modules/@openai/codex/bin/codex.js
```

<a id="peer-health"></a>

## UAMB-016 · 检查已授权服务 / Check approved servers

1. 按[注册表说明](../app/GATEWAY.md)审核服务代码、依赖、入口、参数及授权。仅使用可信的本地 Node 服务，最多四个。启动服务本身可以产生副作用。Review code, dependencies, entry points, arguments and grants first. Starting a trusted Node peer can have side effects.
2. 启动 Electron 前，设置 UAMB_REGISTRY_PATH 为注册表文件绝对路径，UAMB_REGISTRY_SHA256 为人工审核后固定的 SHA-256。不要在启动脚本中自动更新哈希。Set the absolute registry path and previously approved digest before launching Electron. Never refresh the digest automatically.
3. 在概览展开“已授权 MCP 服务”，点击“检查服务”。完成后显示检查时间及各项结果。修复故障后再次点击。Open Approved MCP servers in Overview and select Check servers. Repeat after repair.

PowerShell 示例 / Example from app

```powershell
$env:UAMB_REGISTRY_PATH = 'C:\UAMB\registry.json'
$env:UAMB_REGISTRY_SHA256 = '<approved 64-character digest>'
npm start
```

Linux

```sh
UAMB_REGISTRY_PATH=/absolute/registry.json UAMB_REGISTRY_SHA256='<approved 64-character digest>' npm start
```

检查独立于目录共享。每次检查先验证注册表与入口，临时启动服务，执行 MCP 初始化、发现和 ping，关闭服务后重新核验。任何入口校验失败会使整份结果失效。要求客户端 Roots 的服务跳过。单服务限时 12 秒，辅助进程限时 20 秒。检查不会调用业务工具、自动重启服务或为共享网关授予新权限。通过环境变量变更批准哈希后需退出应用再启动。
Each snapshot verifies the registry and entries before launch and after shutdown. It checks initialization, discovery and ping. Invalid approval invalidates the entire snapshot. Roots-bound peers are skipped. The probe budget is 12 seconds per peer and 20 seconds for the helper. No business tool calls, automatic recovery or extra gateway grants. Quit and relaunch to change the environment pin.

<a id="peer-approval"></a>

## UAMB-017 · 桌面授权 / Desktop approvals

仅适用于[健康检查](#peer-health)，不改变网关路由。无需预设环境变量。先按[注册表说明](../app/GATEWAY.md)准备受信任的 JSON 文件，核对程序、依赖、参数、权限和注册表 SHA-256。
Health checks only. Gateway routes remain unchanged. No environment variables required. Prepare a [trusted registry](../app/GATEWAY.md) and verify the program, dependencies, arguments, grants and manifest SHA-256.

1. 在概览展开“已授权 MCP 服务”，点击“选择注册表”。“查看当前配置”重新读取当前文件。查看不会启动服务。Open Approved MCP servers in Overview. Select a registry or review the current file. Inspection starts no peer.
2. 对照原文件检查服务名、入口摘要、参数数量、工具、目录别名、资源与提示词别名、表单和 Sampling。界面不显示参数值、完整路径或资源目标。Compare the summary against the source. Argument values, full entry paths and targets are omitted.
3. 点击“审核并批准”，在系统确认框核对文件路径和摘要。默认取消，原授权不变。确认后重新校验，若内容变化，请重新查看。只有成功确认后才替换原授权。Select Review and approve. Check the path and digest in the native dialog. Cancel preserves the active grant. Changes during approval require a new review.
4. 手动点击“检查服务”。“撤销本次授权”禁止后续检查，退出应用后本次操作失效。若环境变量仍存在，重启会重新读取环境授权。Run Check servers manually. Revoke blocks subsequent checks for this session. On relaunch any configured environment grant applies again.

| 提示 / Result | 处理 / Action |
|---|---|
| 注册表已变 / Registry changed | 对照变更重新审核，空白符也影响哈希 / Review changes including whitespace |
| 入口文件不可读或哈希不符 / Entry unavailable or hash mismatch | 核实来源及文件，恢复可信版本或独立审核新版本 / Verify origin and restore or separately review the update |
| 配置无效 / Invalid registry | 检查 JSON、64 KiB 上限、最多四个服务和授权字段 / Check JSON, 64 KiB limit, four-peer limit and grant fields |

<a id="share-tools"></a>

## UAMB-018 · 仅共享工具 / Share tools only

1. 按[注册表说明](../app/GATEWAY.md)准备单独的 JSON 清单，只列出愿意共享的工具。核对入口、依赖、完整参数、服务权限和注册表哈希。最多四个服务、12 个工具，确认框的授权列表总长限 600 字符。Prepare a separate tools-only registry. Verify the entry, dependencies, arguments, permissions and registry digest. The dialog accepts up to four peers and 12 tools with up to 600 characters in the grant list.
2. 在概览停止已有共享，点击“仅共享工具”。选中清单，核对系统对话框中的工具、摘要和路径。默认取消，每次启动独立确认。健康检查授权不适用。Stop any running share. Select Share tools only. Verify every grant, digest and path before confirming. Cancel is the default. Health approval does not authorize sharing.
3. 在可信客户端选择 Streamable HTTP，填入显示的本机地址并用“复制令牌”设置 Bearer 令牌。清单中的 @files.read_text_file 对应 ext_files__read_text_file。Use the displayed loopback address and Copy token for Bearer authentication. The example grant maps to the namespaced tool above.
4. “停止共享”关闭整个会话并撤销令牌。变更权限时先停止，再重新审核启动。仅编辑磁盘文件或撤销健康检查不会终止现有会话。Stop sharing closes the session and invalidates its token. Stop before changing grants. Editing files or revoking health access does not terminate a live share.

此模式不授予内置目录、终端、搜索或语法检查权限，不能与目录共享同时运行。不接受带 Roots、表单、Sampling 或资源目录的清单。若需要严格 Roots，请保持该设置并使用支持对应授权的客户端与网关配置。工具自身可能读写或联网，详见[安全说明](SECURITY.md)。
No built-in file, terminal, browse or JS grants. This mode is exclusive with folder sharing and rejects Roots, form, sampling or catalog registrations. Keep strict Roots enabled where required and use compatible clients and gateway configuration. Review external tools for side effects.

## UAMB-019 · 通用网页扩展 / Generic browser extension

在 app 运行以下命令，产物为 dist/uamb-web。保持目录完整，按[网页指南](../app/web/README.md)安装。浏览器测试只在允许加载开发扩展的独立 Linux Chrome 测试环境中运行。使用临时用户目录，不修改日常浏览器。
Build in app. Keep dist/uamb-web together. Run browser checks in an isolated Linux Chrome test environment allowing unpacked extensions. The harness uses a temporary profile.

```sh
npm ci --ignore-scripts
npm run build:web
WEB_DIR=dist/uamb-web/web node --test tests/web-native.test.mjs
WEB_DIR=dist/uamb-web/web CHROME_PATH=/absolute/path/to/chrome npm run test:web
```

## UAMB-020 · Web 0.2

沿用 019 构建命令。解压后先运行[多轮体验](../app/web/README.md)。Chrome 测试通过 Puppeteer 的 triggerExtensionAction 触发 activeTab，原始扩展清单无需添加测试站点权限。
Reuse the Web 0.1 build commands. Follow the linked-turn demo after extraction. Chrome tests trigger the toolbar action on the original manifest without extra host permissions.

## UAMB-021 · Web 0.3

沿用 019 构建命令。网页测试覆盖同文档首轮确认、后续导航拒绝及多编辑器回退。真实公开入口检查独立于常规测试，只有推送提交标题包含 `[web-public]` 时在独立 Windows CI 执行。参见 [tests/web-public.mjs](../app/tests/web-public.mjs)。测试只记录域名、响应状态、编辑器类型和检查阶段。不要在日常账户中运行。
Use the 019 build instructions. Browser fixtures cover first-route confirmation, later route denial and multiple editors. A push with the explicit marker runs the public probe on an isolated Windows runner. Do not run it in a personal profile.

## UAMB-022 · Web 0.4

沿用 019 的构建与检查命令。解压到独立目录后设置 WEB_DIR 指向该目录下的 web，GATEWAY_ENTRY 指向 gateway.mjs。测试需允许加载本地未打包扩展。
Reuse the 019 build and test commands. For extracted archives set WEB_DIR to the extracted web folder and GATEWAY_ENTRY to the extracted gateway.mjs. Browser checks require permission to load unpacked extensions.

## Web 0.5

沿用 Web 0.4 构建流程。更新解压目录并重新加载扩展后核对 storage 权限。Chrome 测试使用临时配置和两个同网址标签，不能用公开网页探测替代。
Use the 0.4 build flow. Reload the updated unpacked extension and review the storage permission. Chrome tests use an isolated profile and two tabs with the same URL. Public probes cannot cover these checks.

<a id="web-setup"></a>
## Web 0.6 · 桌面注册 / Desktop setup

在源码目录 app 使用 Node.js 24。桌面预览从源码启动。独立网页包按[扩展说明](../app/web/README.md)注册即可。
Use Node.js 24 in app. Start the desktop preview from source. The standalone Web archive has separate registration instructions.

```sh
npm ci --ignore-scripts
node node_modules/electron/install.js
npm start
```

1. 在概览页的 UAMB 本地网关展开“网页扩展”，选 Chrome 或 Edge。点击“检查注册”。Open Web extension in Overview, choose Chrome or Edge and check registration.
2. 如需注册，确认本机路径。两种浏览器共用启动脚本。只用一份安装。Confirm the displayed paths to register. Both browsers share a launcher. Use one copy.
3. 打开扩展目录，在浏览器扩展管理页手动加载并核对 ID。点击扩展内“检测连接”，应显示 Node 版本。Open the extension folder, load it manually, verify the ID and select Test connection to see the Node version.
4. 如需测试 AI 对话，另行运行“体验”。桌面端注册检查不运行工具。连接测试不会向 AI 网站发送消息。Use Demo separately for chat. Registration checks run no tools. The diagnostic sends no messages to AI sites.

仅在隔离 CI 中运行 desktop-smoke.cjs。注册测试会更新当前用户的真实本机通信配置。注册确认弹窗以测试替身代替。
Run desktop-smoke.cjs only on isolated CI machines. Registration checks modify real per-user configuration with confirmation dialogs stubbed.

<a id="portable"></a>
## UAMB-029 · 0.8.0 便携版 / Portable

需要 Git、Go 1.27 或具备自动工具链下载能力的 Go。构建下载并核对 OpenAI tunnel-client v0.0.15 源码提交，构建客户端，并校验 Cloudflared 发行包。原版控制台和其他 AI 接入使用同一 main.js。下方 0.7 说明仅描述历史行为。
Requires Git and Go 1.27 or automatic Go toolchain downloads. Build checks the pinned tunnel-client revision, compiles it and verifies Cloudflared. The portable and dev desktop share main.js. The 0.7 notes below are historical.


使用干净的 app 工作目录，Windows 或 Linux x64，官方 Node.js 24。构建脚本只向新建的 dist/UAMB 写入，不与旧包混用。保留完整目录及许可证。
Use a clean app checkout on Windows or Linux x64 with official Node 24. The script stages a fresh dist/UAMB and refuses to mix with prior builds. Retain all files and licenses.

```sh
npm ci --ignore-scripts
node node_modules/electron/install.js
npm run build:portable
```

运行 dist/UAMB/UAMB.exe 或 dist/UAMB/UAMB，追加 --check-install 执行只读启动测试。Windows 压缩为 ZIP，Linux 用 tar 保留执行位。推送提交标题包含 [portable] 时 CI 构建两端并保存七天。上游完整发行命令仍要求隧道程序。详见[使用说明](../app/PORTABLE.md)。
Launch dist/UAMB/UAMB.exe or dist/UAMB/UAMB. Append --check-install for read-only startup checks. Archive Windows as ZIP and Linux with tar to preserve permissions. A push containing [portable] triggers both builds with seven-day retention. Upstream full distribution commands still require tunnel binaries.

## UAMB-026 · 0.7

使用上面的便携版命令。新增自动任务仅在便携主入口启用。Windows 构建在打包后用 Edge、已打包的管理器及内置 Node 执行模拟网页双工具验收。Electron 为 42.11.18。工作目录与固定命令均作为独立 stdio MCP 服务打包。
Use the portable build above. Only the portable entry enables the new task dashboard. Windows packaging exercises Edge against the packaged manager and embedded Node on a fixture page. Electron 42.11.18. The workspace and fixed jobs run as separate stdio services.

```sh
node --test tests/automation.test.mjs
npm audit --omit=dev
```

CI 中 web 任务验证 Chrome 自动流程。推送带 [portable] 的提交可重新生成两端压缩包。Windows 构建使用独立临时用户，禁止在个人账号运行 tests/web-edge.mjs。
The web job verifies Chrome automation. Push with [portable] for both archives. Only run Windows Edge checks on a disposable CI account.
