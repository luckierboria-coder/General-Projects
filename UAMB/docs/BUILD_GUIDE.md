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
