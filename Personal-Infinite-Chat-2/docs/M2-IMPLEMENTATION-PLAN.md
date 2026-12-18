# M2 Implementation Plan — 简体中文

## 目标与范围

在 M1 已通过 Windows CI 的 MCP/Agent 基础上，交付受权限控制的本机执行能力。M2 不实现无限上下文（M3）、长期记忆（M4）或完整多账号 UI（M5）。MCP 生产 STDIO 进程启动在 Broker 验收前保持关闭。

## M2.0 — Windows Process Broker 原型

**目标：** 建立一个原生 Windows helper，在目标进程启动前配置 AppContainer 安全上下文，并将进程加入 Job Object。

交付：
- C++17/20 + MSVC x64 Broker，使用 CMake；构建产物只通过 CI artifact 发布。
- 明确版本化 IPC 协议：请求 ID、可执行文件、参数数组、工作目录、受控环境变量、授权目录、超时、资源限制；响应包含 stdout/stderr 增量、退出码、取消/错误状态。
- Broker 验证输入、规范化路径、拒绝 UNC/设备路径、拒绝未授权可执行文件与环境变量；不接受任意 shell 字符串作为默认执行接口。
- AppContainer profile/SID 生命周期管理；仅授予所需文件夹 ACL；默认不授予网络 capability。
- 使用 STARTUPINFOEX 与 PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES 创建受限进程；在恢复主线程前将进程纳入 Job Object，启用 KILL_ON_JOB_CLOSE，并设置可配置的 CPU/内存/时间限制。
- 失败关闭：无法创建 AppContainer、应用 ACL、配置 Job 或验证启动属性时，不启动普通未隔离进程。

验收：
- Windows CI 编译 Broker 并运行本机测试 harness。
- 子进程能访问明确授权的临时目录，不能读取未授权测试目录。
- 默认网络访问不可用；未授权环境变量不会泄露到子进程。
- Job 关闭后整个测试进程树退出。
- 超时和取消会终止进程树并返回明确状态。
- 记录 AppContainer/Job 的实际运行证据；仅编译成功不算通过。

## M2.1 — 文件系统 MCP Server

交付：
- list/read/search file/content、create/update/delete、batch、diff、directory analysis。
- 所有路径必须相对授权 workspace；拒绝 traversal、盘符/UNC、ADS、设备路径、reparse point escape。
- 使用句柄级最终路径验证，避免只靠字符串前缀判断；读写前后检查文件身份与 workspace 授权。
- 敏感文件策略默认拒绝（凭证、浏览器配置、SSH 私钥、.env、应用数据目录等）。
- 写入采用预览 Diff + 单次审批 + 同目录临时文件原子替换；删除逐次明确确认。
- 大文件和目录结果分页/截断，返回大小、哈希、截断标志，不将完整内容自动塞入模型上下文。

验收：临时 workspace 正常读写；路径穿越、junction/symlink/reparse-point、敏感文件和越权删除均被拒绝；Diff 与审批绑定同一目标文件版本。

## M2.2 — Process / Developer MCP Servers

交付：
- 程序执行使用 executable + argv + cwd，不拼接任意命令行字符串。
- 首批支持 EXE、CMD 脚本（受限）、Node.js、Python、Git、.NET、CMake；工具存在性和版本探测。
- PowerShell 作为独立高风险工具，独立审批；显示完整命令、工作目录、环境与网络权限。
- 进程列表、输出流、超时、取消、退出码和 Job 生命周期管理。
- 子进程仅继承明确 allowlist 环境变量；不继承 SIWC token、API key、Cookie、凭证和完整用户环境。

验收：真实 Windows runner 上执行无害的 Git/Node/Python/.NET/CMake smoke tasks；验证取消、超时、输出上限、进程树终止和环境隔离。PowerShell 必须单独审批。

## M2.3 — MCP Host 生产接入

- 生产 MCP STDIO 启动必须经 Broker；删除/封闭生产路径上的 unsafe direct spawn。
- MCP Server 注册界面展示来源、command、args、cwd、env、trust level、workspace grants。
- 支持动态注册、发现、启动/停止/重启、状态、tools/list_changed、调用日志、超时、取消和故障恢复。
- Server 默认 untrusted；annotations 不能证明可信；Schema 与输出均视为不可信。
- Server 与工具权限按 profile/workspace 隔离；不能由模型自行扩大权限。

## M2.4 — 模型自主完成工作区分析

验收任务由测试 Agent 在 CI 生成的真实项目目录执行：
1. 模型/Mock Provider 通过结构化 tool call 自主发现目录结构。
2. 按需读取 package/solution/config/readme 等文件；不人工复制文件内容。
3. 调用 Git 与工具链检查项目状态。
4. 输出结构化分析结果，并附工具调用审计记录。
5. 在上下文预算内摘要工具输出；完整输出留在本机审计日志。

Mock Provider 验收只能证明 Agent/MCP/Broker 链路；SIWC Plus 真实模型任务必须单独标记为 Live Validation，不能用 Mock 替代。

## 安全不变量

- 无 Broker / AppContainer 时不允许生产子进程执行。
- Job Object 不是文件系统沙箱；AppContainer 不是 VM。
- Broker 无法建立请求的隔离等级时失败关闭，不静默降级。
- 文件写入和删除必须经 Permission Broker；删除每次确认。
- PowerShell 每次独立确认。
- 工具输出是不可信数据，不可升级权限或改变系统策略。
- MCP Server 不得继承任何 Provider 凭证。
- 每个调用可取消、可审计；取消不承诺回滚已完成的文件写入。
- 任何 OS 沙箱能力必须有实际 Windows 运行测试，不得由静态代码推断通过。

## 依赖与风险

- CMake + Visual Studio Build Tools/MSVC；Windows CI 负责编译与集成测试。
- AppContainer ACL、程序运行目录依赖、Git credential helper、Node/Python runtime、PowerShell 兼容性需要逐项验证。
- AppContainer 对需要写入用户 profile、访问网络或注册表的工具可能不兼容；不应因此默认授予广泛能力。
- 第三方 MCP Server 是任意代码执行入口；只允许用户明确注册，默认不信任。
- Windows CI 证明 runner 上的行为，不等于所有用户 Windows 版本/企业策略环境均兼容。

---

# M2 Implementation Plan — English

## Goal and scope

Deliver permission-controlled local execution on top of the M1 MCP/Agent foundation, which passed Windows CI. M2 does not implement infinite context (M3), long-term memory (M4), or the complete multi-account UI (M5). Production MCP STDIO process launch stays disabled until the Broker passes acceptance.

## M2.0 — Windows Process Broker prototype

**Goal:** Build a native Windows helper that configures the AppContainer security context before process creation and places the child in a Job Object.

Deliverables:
- C++17/20 MSVC x64 Broker built with CMake; distribute binaries only as CI artifacts.
- Versioned IPC protocol: request ID, executable, argv array, cwd, allowlisted environment, authorized roots, timeout and resource limits; responses stream stdout/stderr and report exit code, cancellation and errors.
- Validate and canonicalize inputs; reject UNC/device paths, unauthorized executables and environment variables. Do not accept arbitrary shell strings as the default execution interface.
- Manage AppContainer profile/SID lifecycle and grant ACLs only to required directories; no network capability by default.
- Create the restricted process with STARTUPINFOEX and PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES; assign it to a Job Object before resuming the primary thread, enable KILL_ON_JOB_CLOSE and configure CPU/memory/time limits.
- Fail closed: if AppContainer creation, ACL setup, Job configuration or launch-attribute validation fails, never start an unrestricted fallback process.

Acceptance:
- Windows CI compiles the Broker and runs a native test harness.
- Child can access an explicitly authorized temporary directory but cannot read a denied test directory.
- Network access is unavailable by default; unauthorized environment variables do not reach the child.
- Closing the Job terminates the entire test process tree.
- Timeout and cancellation terminate the process tree and return explicit status.
- Capture actual AppContainer/Job runtime evidence; compilation alone is insufficient.

## M2.1 — Filesystem MCP Server

Deliver:
- List/read/search files and contents, create/update/delete, batch operations, diffs and directory analysis.
- Paths are relative to authorized workspaces; reject traversal, drive/UNC/device paths, ADS and reparse-point escapes.
- Verify final paths through handles rather than string-prefix checks; revalidate file identity and workspace grants around reads/writes.
- Deny sensitive files by default (credentials, browser profiles, SSH keys, .env files and application data).
- Writes require a diff preview and per-operation approval, then same-directory atomic replacement; every deletion requires explicit confirmation.
- Paginate/truncate large files and directory results; return size, hash and truncation metadata instead of injecting unbounded content into model context.

Acceptance: normal operations work in a temporary workspace; traversal, junction/symlink/reparse-point escapes, sensitive files and unauthorized deletion are denied; approval is bound to the same target file version as the diff.

## M2.2 — Process / Developer MCP Servers

Deliver:
- Execute using executable + argv + cwd, not a concatenated arbitrary command string.
- Initial support: EXE, constrained CMD scripts, Node.js, Python, Git, .NET and CMake; probe tool availability and versions.
- PowerShell is a separate high-risk tool with independent approval; show the full command, cwd, environment and network permissions.
- Manage process listing, output streams, timeout, cancellation, exit codes and Job lifecycle.
- Child processes inherit only an explicit allowlist, never SIWC tokens, API keys, cookies, credentials or the full user environment.

Acceptance: run harmless Git/Node/Python/.NET/CMake smoke tasks on a real Windows runner; verify cancellation, timeout, output limits, process-tree termination and environment isolation. PowerShell requires separate approval.

## M2.3 — Production MCP Host integration

- All production MCP STDIO launches must go through the Broker; remove/close unsafe direct-spawn paths in production.
- MCP registration UI shows source, command, args, cwd, env, trust level and workspace grants.
- Support dynamic registration/discovery, start/stop/restart, status, tools/list_changed, call logs, timeout, cancellation and recovery.
- Servers default to untrusted; annotations do not establish trust; schemas and outputs are untrusted.
- Scope Server and tool permissions by profile/workspace; models cannot expand grants.

## M2.4 — Model-driven workspace analysis

Acceptance task uses a real project directory generated in CI:
1. Provider autonomously discovers the directory structure through structured tool calls.
2. Reads package/solution/config/README files as needed without manual copying.
3. Invokes Git and toolchain checks.
4. Produces a structured analysis with a tool-call audit trail.
5. Summarizes outputs within the context budget while retaining complete local audit logs.

Mock Provider acceptance proves only the Agent/MCP/Broker chain. A real SIWC Plus model task must be separately marked Live Validation; Mock must never substitute for it.

## Security invariants

- No production process execution without the Broker/AppContainer.
- A Job Object is not a filesystem sandbox; AppContainer is not a VM.
- Fail closed if requested isolation cannot be established; never silently downgrade.
- File writes/deletes require the Permission Broker; every deletion requires confirmation.
- PowerShell requires independent per-call approval.
- Tool output is untrusted and cannot elevate permissions or alter system policy.
- MCP Servers never inherit Provider credentials.
- Every call is cancellable and auditable; cancellation does not promise rollback of completed file writes.
- OS sandbox capability requires real Windows runtime tests, never static inference.

## Dependencies and risks

- CMake and Visual Studio Build Tools/MSVC; Windows CI builds and tests the native component.
- AppContainer ACLs, runtime directory dependencies, Git credential helpers, Node/Python runtimes and PowerShell compatibility require individual validation.
- AppContainer may not support tools that write to user profiles or require network/registry access; do not respond by granting broad capabilities by default.
- Third-party MCP Servers are arbitrary-code execution entry points; require explicit user registration and default to untrusted.
- Windows CI demonstrates behavior on its runner, not universal compatibility across Windows versions and enterprise policies.
