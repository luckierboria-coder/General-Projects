# PIC2 Progress — 简体中文

## 2026-12-15 — M0 技术审计与架构冻结

**状态：M0 文档审计完成；M1 已启动。**

### 已完成
- 检查 General-Projects 默认分支、根 README/AGENTS、PROJECT-MANAGEMENT 和新项目规则。
- 只读审计 PIC1 权威分支 feature/pic-chat-engine，确认其最新提交、README、AGENTS、ROADMAP、PROGRESS、LOCAL-AGENT、第三方许可、关键 Provider/Local Agent/Context/Memory/Database 源码、测试和 Windows CI 记录。
- 检查 PIC1 固定 SIWC DevKit commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a；确认上游 main 当前指向同一 commit。
- 确认 PIC1 DevKit 的 streamResponse 公共接口不暴露结构化工具字段。
- 根据 OpenAI 官方 SIWC Preview Limitations 和 Responses API 文档，确认直接 SIWC Responses 路线支持 additional_tools 输入项中的 function/custom tools；因此 Plus 原生结构化 Tool Calling 可行，无需文本 JSON 模拟、API Key 或未公开接口。
- 审计 MCP TypeScript SDK v2.5.0、STDIO Client/Server 包和 Windows Job Objects/AppContainer 文档。
- 冻结 PIC2 架构：SIWC direct Responses Provider + 独立 OpenAI API Provider + Mock Provider；Agent Runtime + MCP TypeScript SDK；AppContainer + Job Objects 安全方向。
- 从 General-Projects main 创建独立 Agent 分支，未修改 PIC1。

### 未完成 / 未验证
- 真实 SIWC OAuth 授权和 Plus function_call 端到端测试尚未执行。
- MCP SDK 的实际安装、STDIO 往返和 Agent 连续调用将在 M1 GitHub CI 验证。
- Windows AppContainer 原生 Broker 尚未实现；当前只是经官方 Win32 文档确认的设计方向。
- M1 代码、安装包和 CI 尚未验收。

### 下一步
1. 建立独立 Node.js 24 / npm 11 工作区、Electron 桌面壳和 Windows CI。
2. 实现 MCP Host、测试 MCP Server、Mock Provider 和结构化 Agent Runtime。
3. 通过 GitHub Actions 完成 M1 集成测试，再实现真实 SIWC/OpenAI Provider。

---

# PIC2 Progress — English

## 2026-12-15 — M0 technical audit and architecture freeze

**Status: M0 documentary audit complete; M1 started.**

### Completed
- Inspected the General-Projects default branch, root README/AGENTS, PROJECT-MANAGEMENT and new-project rules.
- Read-only audit of PIC1's authoritative feature/pic-chat-engine branch: latest commit, README, AGENTS, ROADMAP, PROGRESS, LOCAL-AGENT, third-party notices, key Provider/Local Agent/Context/Memory/Database source, tests and Windows CI record.
- Inspected PIC1's pinned SIWC DevKit commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a; upstream main currently points to the same commit.
- Confirmed PIC1 DevKit's public streamResponse interface does not expose structured tool fields.
- Official OpenAI SIWC Preview Limitations and Responses API documentation confirm that direct SIWC Responses supports function/custom tools through additional_tools input items. Native Plus structured Tool Calling is therefore feasible without text-JSON simulation, API keys or undocumented endpoints.
- Audited MCP TypeScript SDK v2.5.0, STDIO client/server packages and Microsoft Job Objects/AppContainer documentation.
- Froze PIC2 architecture: SIWC direct Responses Provider + independent OpenAI API Provider + Mock Provider; Agent Runtime + MCP TypeScript SDK; AppContainer + Job Objects security direction.
- Created an isolated Agent branch from General-Projects main; PIC1 was not modified.

### Not completed / not verified
- Live SIWC OAuth authorization and Plus function_call end-to-end tests have not run.
- MCP SDK installation, STDIO round trip and continuous Agent calls will be verified in M1 GitHub CI.
- The Windows AppContainer native broker is not implemented; this is a design direction based on official Win32 documentation.
- M1 code, installer and CI are not yet accepted.

### Next
1. Create an independent Node.js 24 / npm 11 workspace, Electron shell and Windows CI.
2. Implement MCP Host, test MCP Server, Mock Provider and structured Agent Runtime.
3. Pass M1 integration tests in GitHub Actions, then implement live SIWC/OpenAI Providers.


## 2026-12-15 — M1 基础架构首轮提交

**状态：代码已提交，GitHub Windows CI 待运行。**

- 建立 npm workspaces、Node 24 / TypeScript 6 工程配置和独立 Electron 桌面壳。
- 建立 Provider Adapter 契约；加入 SIWC additional_tools payload builder、OpenAI API 独立 Provider 和 Mock Provider。
- 使用 MCP TypeScript SDK v2.5.0 实现 STDIO MCP Host：Server 注册、启动/停止/重启、tools/list、tools/list_changed、tools/call、stderr 日志、超时和取消。
- 建立结构化 Agent Runtime：function_call 事件、Schema 校验、权限决策、审批回调、function_call_output 和循环上限。
- 建立 SQLite 初始表、FTS5 消息索引和 profile_id 查询隔离。
- 加入真实 STDIO 子进程测试 MCP Server、Agent 集成测试、数据库隔离测试和 SIWC payload 测试。
- 加入 Windows GitHub Actions；首次运行会生成并提交 package-lock.json，再执行安装、类型检查、测试和 Electron 构建。

**注意：** 本次代码尚未通过 CI；不能把 M1 标记为验收通过。真实 SIWC OAuth、真实 Plus 模型调用、Windows AppContainer Broker 和本机文件/命令工具仍未实现。

## 2026-12-15 — M1 first foundation commit

**Status: code committed; GitHub Windows CI pending.**

- Added npm workspaces, Node 24 / TypeScript 6 configuration and an independent Electron desktop shell.
- Added the Provider Adapter contract, SIWC additional_tools payload builder, separate OpenAI API Provider and Mock Provider.
- Implemented an MCP TypeScript SDK v2.5.0 STDIO Host: server registration, start/stop/restart, tools/list, tools/list_changed, tools/call, stderr logs, timeout and cancellation.
- Added a structured Agent Runtime: function_call events, schema validation, permission decisions, approval callback, function_call_output and loop limits.
- Added initial SQLite tables, FTS5 message indexing and profile_id query isolation.
- Added a real STDIO child-process test MCP Server, Agent integration test, database isolation tests and SIWC payload test.
- Added Windows GitHub Actions. The first run generates and commits package-lock.json before installation, type checking, tests and Electron build.

**Note:** This code has not passed CI yet; M1 is not accepted. Live SIWC OAuth, live Plus model calls, the Windows AppContainer Broker and local file/command tools remain unimplemented.


## 2026-12-15 — M1 首轮 CI 失败与修复

- Windows CI Run 49487157219：Node 24.23.0 / npm 11.21.3。
- 已通过：lockfile 生成、GitHub Actions 自动提交 package-lock.json、npm ci。
- 失败阶段：TypeScript build/type check；测试和 Electron build 因前置步骤失败而跳过。
- 根因：Node 类型未纳入项目 tsconfig；NodeNext 下 Ajv v8 应使用命名导出；MCP SDK v2 的 registerTool 接收 Zod raw shape；严格可选属性检查与部分可选参数定义不匹配。
- 修复：纳入 @types/node、使用 Ajv 命名导出、按 MCP SDK v2 传入 raw shape、调整可选属性策略；新增 npm allowScripts 精确版本白名单并启用 strict-allow-scripts，避免 native/esbuild 安装脚本被静默跳过。
- 下一步：重新运行完整 Windows CI。未通过前 M1 仍未验收。

## 2026-12-15 — M1 first CI failure and remediation

- Windows CI Run 49487157219: Node 24.23.0 / npm 11.21.3.
- Passed: lockfile generation, GitHub Actions lockfile commit and npm ci.
- Failed stage: TypeScript build/type check; tests and Electron build were skipped because the prerequisite failed.
- Root causes: Node types were not included in project tsconfig; Ajv v8 requires a named import under this NodeNext setup; MCP SDK v2 registerTool expects a Zod raw shape; strict optional-property checking conflicted with optional parameter declarations.
- Remediation: include @types/node, use the Ajv named export, pass the MCP SDK v2 raw shape, adjust optional-property policy, add exact-version npm allowScripts approvals and enable strict-allow-scripts so native/esbuild install scripts are not silently skipped.
- Next: rerun full Windows CI. M1 remains unaccepted until it passes.


## 2026-12-15 — M1 第二轮 CI 发现 Zod 版本不匹配

- Windows CI Run 49487806857：npm lockfile、npm ci、前述所有包的 TypeScript 编译均通过；失败仅发生在测试 MCP Server 的 registerTool Schema 类型。
- 根因：MCP TypeScript SDK v2.5.0 的 runtimeShared catalog 要求 Zod ^4.2.0；PIC2 初始固定 Zod 4.1.12，导致 MCP SDK 的 Standard Schema 类型与 Zod 类型不兼容。
- 修复：测试 MCP Server 升级到 Zod 4.2.0，并恢复 SDK 官方示例使用的 z.object inputSchema。
- 下一步：重新运行 Windows CI，继续暴露并修复后续集成问题。

## 2026-12-15 — M1 second CI run: Zod version mismatch

- Windows CI Run 49487806857: lockfile generation, npm ci and TypeScript compilation of the other packages passed. The only failure was the test MCP Server registerTool schema type.
- Root cause: MCP TypeScript SDK v2.5.0's runtimeShared catalog requires Zod ^4.2.0; PIC2 initially pinned Zod 4.1.12, making the MCP SDK Standard Schema type incompatible with the Zod type.
- Fix: upgrade the test MCP Server to Zod 4.2.0 and restore the official SDK example's z.object inputSchema.
- Next: rerun Windows CI and continue resolving integration issues.


## 2026-12-15 — M1 第三轮 CI：Draft 2020-12 Schema 校验器修复

- Windows CI Run 49488203356：TypeScript build/type check 通过；数据库隔离测试 2/2 通过；SIWC additional_tools payload 测试 1/1 通过。
- Agent + MCP STDIO 集成测试失败，原因是 MCP Server tools/list 返回 JSON Schema Draft 2020-12，而默认 Ajv 实例只注册 Draft-07 meta-schema。
- 修复：Agent Runtime 改用 Ajv2020，并确保工具调用响应中的 assistant 文本也进入下一轮 input/持久化结果，避免在工具调用轮次丢失模型文本。
- 下一步：重跑 Windows CI，验证真实 STDIO 工具调用链。

## 2026-12-15 — M1 third CI run: Draft 2020-12 validator fix

- Windows CI Run 49488203356: TypeScript build/type check passed; database isolation tests passed 2/2; SIWC additional_tools payload test passed 1/1.
- The Agent + MCP STDIO integration test failed because MCP Server tools/list returned JSON Schema Draft 2020-12 while the default Ajv instance only registers Draft-07.
- Fix: Agent Runtime now uses Ajv2020 and preserves assistant text from tool-call responses in the next input/persisted result rather than dropping it.
- Next: rerun Windows CI to validate the real STDIO tool-call chain.


## 2026-12-15 — M1 首轮端到端 CI 通过，安全加固继续

- Windows CI Run 49488584308：**成功**。
- Node 24.23.0 / npm 11.21.3；npm ci 成功；TypeScript package build/type check 成功；Vitest 3 个测试文件、4 项测试全部通过。
- 核心验收证据：真实 STDIO 子进程启动 MCP Server；MCP tools/list 发现 echo；Mock Provider 产生结构化 function_call；Agent Runtime 通过 MCP tools/call 执行；工具结果作为 function_call_output 返回；Provider 输出最终回复。
- SQLite：FTS5 搜索与 profile 隔离测试通过；SIWC additional_tools payload 测试通过。
- Electron main/preload/renderer bundle 构建成功；Artifact ID 16854936112，大小 100,557 bytes。
- 构建检查发现 preload 输出扩展名为 .mjs，已修正主进程引用并加入 bundle layout 验证。
- 继续安全加固：MCP 直接进程启动默认禁用（仅 CI 测试开关可用）；Server 默认 untrusted；只读 annotations 不再单独构成自动授权；Schema 校验限制外部 $ref、大小、深度和节点数；增加 Draft-07 与 Draft 2020-12 兼容；Provider 增加 listModels()；SQLite 增加 response_items、summary_sources、memory_versions、memory_sources 表。
- 因安全加固和新增测试尚未通过下一轮 CI，M1 暂不标记最终验收完成。

## 2026-12-15 — M1 first end-to-end CI passed; security hardening continues

- Windows CI Run 49488584308: **success**.
- Node 24.23.0 / npm 11.21.3; npm ci passed; TypeScript package build/type check passed; all 4 tests across 3 Vitest files passed.
- Core acceptance evidence: a real STDIO child process started the MCP Server; tools/list discovered echo; Mock Provider emitted a structured function_call; Agent Runtime executed MCP tools/call; the result returned as function_call_output; the Provider produced a final response.
- SQLite FTS5 search and profile-isolation tests passed; SIWC additional_tools payload test passed.
- Electron main/preload/renderer bundles built successfully; artifact ID 16854936112, size 100,557 bytes.
- Build inspection found the preload output extension is .mjs; the main-process reference has been corrected and a bundle-layout assertion added.
- Further hardening: direct MCP process launch is disabled by default (CI-test-only switch); Servers default to untrusted; readOnly annotations alone no longer grant automatic permission; schema validation limits external $ref, size, depth and node count; Draft-07 and Draft 2020-12 are supported; Provider listModels() is added; SQLite adds response_items, summary_sources, memory_versions and memory_sources tables.
- M1 is not marked finally accepted until the security hardening and new tests pass in the next CI run.


## 2026-12-15 — M1 Provider 模型列表类型修正

- Windows CI Runs 49489847786 与 49489932192 在 TypeScript 阶段失败：MockProvider.listModels() 调用 capabilitiesFor("mock-model")，但该实现暂时声明为零参数。
- 修复：MockProvider.capabilitiesFor 接受 modelId 参数，保持与 ProviderAdapter 契约一致。
- 同时增加 MCP Server 环境变量安全检查：M1 不允许通过普通 env 传入 Token、API Key、密码、Cookie 或凭证；待 OS 凭证库接入后改用 credential reference。
- 下一轮 CI 将验证 Provider 模型列表、MCP 环境变量拒绝、权限策略、Agent/MCP 集成和 Electron 桌面类型检查。

## 2026-12-15 — M1 Provider model-list type correction

- Windows CI Runs 49489847786 and 49489932192 failed during TypeScript checking: MockProvider.listModels() called capabilitiesFor("mock-model") while that implementation temporarily declared zero parameters.
- Fix: MockProvider.capabilitiesFor now accepts modelId, matching the ProviderAdapter contract.
- Added MCP Server environment hardening: M1 rejects tokens, API keys, passwords, cookies and credentials passed through ordinary env variables; secure credential references will be added with the OS vault.
- The next CI run will verify Provider model discovery, secret-env rejection, permission policy, Agent/MCP integration and Electron desktop type checking.


## 2026-12-15 — M1 基础架构验收通过

**CI：Run 49490363431，结果 success；验证提交 e9c9ca901a4494fe6b4df178253f57fd8529a5d8。**

- 环境：GitHub Actions Windows Latest；Node 24.23.0；npm 11.21.3。
- 依赖安装：npm ci 成功，164 packages。
- 类型检查：`tsc -b --pretty false` 与 Electron 桌面 `tsc -p apps/desktop/tsconfig.json --noEmit` 均通过。
- 自动化测试：6 个测试文件、9 项测试全部通过。
  - MCP STDIO 真实子进程端到端：tools/list → 结构化 function_call → Ajv2020 Schema 验证 → 权限判断 → MCP tools/call → function_call_output → Provider 最终回复。
  - MCP 默认禁止直接进程启动；拒绝普通环境变量注入 API Key/Token。
  - 不信任 untrusted Server 自报的 readOnlyHint；trusted Server 的只读工具才可自动放行。
  - SQLite FTS5、profile 数据隔离、Provider 模型能力列表、SIWC additional_tools 请求结构均通过。
- Electron：main/preload/renderer 构建成功；bundle 路径检查通过（main/index.js、preload/index.mjs、renderer/index.html）。
- Artifact：ID 16855142819；100,558 bytes。该产物是 Electron 构建输出，不是 Windows 安装包。
- 结论：**M1 基础架构验收通过**。M1 的 Agent/MCP 链路由 Mock Provider 和 CI 测试 MCP Server 验证；尚未进行真实 ChatGPT Plus 登录与 live model call。

### 当前明确未完成项

1. SIWC OAuth/凭证库尚未接入桌面 UI；SIWC Provider 的 additional_tools 请求适配已实现，真实 Plus 账号调用仍待用户端授权验证。
2. 生产环境 MCP STDIO 进程启动默认禁用；M1 测试专用开关只用于 CI。必须等 M2 Windows AppContainer Process Broker 验收后才能开放真实 MCP Server。
3. 本机文件系统、命令执行、PowerShell、Git 等工具尚未实现，属于 M2。
4. 无限历史上下文压缩与恢复属于 M3；跨聊天长期记忆属于 M4。
5. 多账号授权、并发聊天完整 UI 属于 M5；安装升级和完整安全验收属于 M6。

## 2026-12-15 — M1 foundation accepted

**CI: Run 49490363431, conclusion success; verified commit e9c9ca901a4494fe6b4df178253f57fd8529a5d8.**

- Environment: GitHub Actions Windows Latest; Node 24.23.0; npm 11.21.3.
- Dependency installation: npm ci passed, 164 packages.
- Type checking: both `tsc -b --pretty false` and Electron desktop `tsc -p apps/desktop/tsconfig.json --noEmit` passed.
- Automated tests: all 9 tests across 6 test files passed.
  - Real MCP STDIO child-process integration: tools/list → structured function_call → Ajv2020 schema validation → permission decision → MCP tools/call → function_call_output → final Provider response.
  - MCP direct process launch denied by default; ordinary environment injection of API keys/tokens rejected.
  - readOnlyHint from an untrusted Server is not trusted; only read-only tools on explicitly trusted Servers may be auto-allowed.
  - SQLite FTS5, profile isolation, Provider model capability listing and SIWC additional_tools payload tests passed.
- Electron: main/preload/renderer builds succeeded; bundle layout verified (main/index.js, preload/index.mjs, renderer/index.html).
- Artifact: ID 16855142819; 100,558 bytes. This is Electron build output, not a Windows installer.
- Conclusion: **M1 foundation accepted**. The Agent/MCP chain was validated with a Mock Provider and CI test MCP Server; no live ChatGPT Plus login or model call has been performed.

### Explicit remaining work

1. SIWC OAuth and credential vault are not yet connected to the desktop UI. The SIWC Provider's additional_tools request adapter is implemented; real Plus-account invocation still requires user-side authorization testing.
2. Production MCP STDIO process launch is disabled by default. The M1 test-only override is used only by CI. Real MCP Server launch must wait until the M2 Windows AppContainer Process Broker passes acceptance.
3. Local filesystem, command execution, PowerShell and Git tools are not implemented yet; these belong to M2.
4. Infinite history compaction/recovery belongs to M3; cross-chat long-term memory belongs to M4.
5. Multi-account authorization and complete concurrent-chat UI belong to M5; installer, upgrade and full security acceptance belong to M6.


## 2026-12-18 — M1 复核完成，启动 M2 Windows 本机 Agent

**状态：M1 已有 Windows CI 证据；M2 处于设计/实施拆分阶段，尚无 Broker 代码或运行验收。**

- 复核既有 PIC2 分支 `agent/chatgpt/pic2-20261215-m0-m1`，head 为 `217cd1b2a4b51b7d1d86cf6b3fe94ccc488be516`。M1 验收记录对应 Windows CI Run `49490363431`，后续分支文档提交 Run `49490968207` 成功；M1 测试覆盖真实 MCP STDIO 子进程、Mock Provider 结构化 function_call、Schema 校验、权限审批、function_call_output 和最终回复。CI 产物是 Electron 构建输出，不是安装包。
- 发现并保留已有 M1 Agent 分支，不覆盖其历史；本轮从该分支创建独立工作分支 `agent/chatgpt/pic2-20261218-m2`。
- 新增 `docs/M2-IMPLEMENTATION-PLAN.md`，将 M2 拆分为 Windows 原生 Broker、文件系统 MCP、开发工具/进程 MCP、生产 MCP Host 接入和模型驱动工作区分析。
- 更新 ROADMAP：M1 标记完成，M2.0 标记进行中。生产 MCP STDIO 启动继续默认关闭，直到 AppContainer Broker 通过真实 Windows 运行测试。
- 安全方案明确：使用 C++/MSVC Broker，在启动前建立 AppContainer 安全上下文和 Job Object；无法建立隔离时失败关闭，不允许普通 spawn 静默降级。Job Object 不被描述为文件系统沙箱；AppContainer 不被描述为 VM。
- 本轮仅提交设计文档和路线更新；尚未运行 PIC2 CI，也未执行 Windows Broker 编译、AppContainer ACL、网络隔离、进程树终止或真实 SIWC Live Validation。

### 下一步
1. 实现 CMake/MSVC 原生 Broker 与版本化 IPC 协议。
2. 建立 Windows CI 原生测试 harness，先证明 AppContainer + Job Object 运行时边界。
3. Broker 验收前继续禁止生产 MCP 进程启动。
4. Broker 通过后再接入文件系统 MCP Server，随后扩展 Git/Node/Python/.NET/CMake 和独立审批的 PowerShell。

## 2026-12-18 — M1 revalidated; M2 Windows local Agent started

**Status: M1 has Windows CI evidence. M2 is in design and implementation breakdown; no Broker code or runtime acceptance exists yet.**

- Rechecked the existing PIC2 branch `agent/chatgpt/pic2-20261215-m0-m1`, head `217cd1b2a4b51b7d1d86cf6b3fe94ccc488be516`. The M1 acceptance record cites Windows CI Run `49490363431`; a later documentation commit on that branch passed Run `49490968207`. M1 tests cover a real MCP STDIO child process, Mock Provider structured function_call, schema validation, permission approval, function_call_output and final response. The CI artifact is an Electron build output, not an installer.
- Preserved the existing M1 Agent branch and its history; created this isolated work branch from it: `agent/chatgpt/pic2-20261218-m2`.
- Added `docs/M2-IMPLEMENTATION-PLAN.md`, decomposing M2 into the native Windows Broker, filesystem MCP, developer/process MCP, production MCP Host integration and model-driven workspace analysis.
- Updated ROADMAP: M1 is complete and M2.0 is in progress. Production MCP STDIO launch remains disabled until the AppContainer Broker passes real Windows runtime tests.
- Security direction: a C++/MSVC Broker establishes the AppContainer security context and Job Object before process execution. Fail closed if isolation cannot be established; never silently downgrade to ordinary spawn. A Job Object is not described as a filesystem sandbox, and AppContainer is not described as a VM.
- This round commits design and roadmap documentation only. PIC2 CI, native Broker compilation, AppContainer ACL, network isolation, process-tree termination and live SIWC validation have not been run.

### Next
1. Implement the CMake/MSVC native Broker and versioned IPC protocol.
2. Add a Windows CI native test harness to prove AppContainer + Job Object runtime boundaries first.
3. Keep production MCP process launch disabled until Broker acceptance.
4. After Broker passes, integrate the filesystem MCP Server, then Git/Node/Python/.NET/CMake and separately approved PowerShell.


## 2026-12-18 — M2.0 原生 Broker 基础原型提交

**状态：基础代码已提交；Windows CI 正在运行；尚未实现进程启动或 OS 隔离验收。**

- 新增 `native/windows-broker` CMake/MSVC x64 项目。
- 新增 AppContainer profile 创建/打开与 SID 获取封装。
- 新增 Job Object RAII 封装，启用 `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`。
- 新增 `--self-test`，输出 AppContainer SID 与 Job Object 创建状态。
- PIC2 Windows CI 增加 CMake configure/build/CTest 阶段。当前最新提交 `1f673dbb457a59de9e55c8cf3108fb75ecd3fa2b` 对应的 CI 尚待结果。
- 明确当前原型不启动任何子进程、不授予 workspace ACL、不实现 STARTUPINFOEX/SECURITY_CAPABILITIES、IPC、输出流、超时或取消。因此它只是安全原语编译/创建测试，不是可用沙箱，也不允许接入生产 MCP。
- 早期提交的 CI 运行中：Run `50219464270`（push，commit `8d0e599d9926a7afb7383c7d2982a61c1748048b`）和 Run `50219461526`（PR）。需要以最新提交的 CI 结果为准。

### 下一步

1. 确认最新 Windows CI 编译与 CTest 通过；如失败，读取 job logs 修复。
2. 实现授权目录 ACL 的最小授权和回滚机制。
3. 实现 STARTUPINFOEX + SECURITY_CAPABILITIES 创建 suspended AppContainer 进程，并在 ResumeThread 前加入 Job。
4. 编写运行时测试证明越权目录访问失败、授权目录访问成功、默认网络受限、Job 关闭终止整个进程树。
5. 完成上述测试前，生产 MCP STDIO 启动继续禁用。

## 2026-12-18 — M2.0 native Broker foundation committed

**Status: foundational code committed; Windows CI is running; process launch and OS-isolation acceptance are not implemented.**

- Added a CMake/MSVC x64 project under `native/windows-broker`.
- Added AppContainer profile create/open and SID acquisition wrapper.
- Added a Job Object RAII wrapper with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`.
- Added `--self-test` to report AppContainer SID and Job Object creation status.
- Extended PIC2 Windows CI with CMake configure/build/CTest. CI for latest commit `1f673dbb457a59de9e55c8cf3108fb75ecd3fa2b` is pending.
- The current prototype launches no child process, grants no workspace ACL, and has no STARTUPINFOEX/SECURITY_CAPABILITIES launch, IPC, output streaming, timeout or cancellation. It is only a compile/primitive-creation test, not a usable sandbox, and must not be connected to production MCP.
- Earlier CI runs are still in flight: Run `50219464270` (push, commit `8d0e599d9926a7afb7383c7d2982a61c1748048b`) and Run `50219461526` (PR). Use CI for the latest commit as the acceptance source.

### Next

1. Confirm latest Windows CI compile and CTest; inspect job logs and fix failures.
2. Implement minimal authorized-directory ACL grants with a rollback mechanism.
3. Launch a suspended AppContainer process using STARTUPINFOEX + SECURITY_CAPABILITIES and assign it to the Job before ResumeThread.
4. Add runtime tests proving denied access outside the workspace, allowed access inside it, default network restriction and full process-tree termination on Job close.
5. Keep production MCP STDIO launch disabled until all these tests pass.


## 2026-12-18 — M2.1 suspended AppContainer launch primitive

- Added `LaunchRestrictedProcess`: builds a STARTUPINFOEX attribute list with SECURITY_CAPABILITIES, creates the child with CREATE_SUSPENDED, assigns it to the configured Job Object, and only then resumes the primary thread.
- Added Job Object assignment and explicit job termination APIs.
- Child environment is now an explicit minimal Unicode environment containing only SystemRoot/WINDIR; it does not inherit the parent environment (and therefore does not inherit provider tokens/API credentials).
- Added Windows 10 SDK target definition for AppContainer process attributes.
- This is a low-level primitive only. No workspace ACL is granted, so it cannot yet read/write authorized workspace data. It is not connected to MCP Host and must not be used as a general command runner yet.
- Runtime CI has not completed in the available GitHub Actions status snapshots: the workflow remains at CMake configure with later steps pending. No successful native compile or CTest result is claimed.

### Next engineering work

1. Diagnose why the current hosted runner remains in CMake configure; inspect completed job logs once GitHub exposes them. Avoid further repeated CI triggers until this is resolved.
2. Add a dedicated workspace ACL grant routine using AppContainer SID, restricted to a single canonical authorized root, with ACL snapshot/rollback and reparse-point checks.
3. Add broker IPC with framed messages, strict schema validation, bounded stdout/stderr, timeout and cancellation.
4. Add runtime tests for allowed workspace access, denied outside paths, no credential inheritance, Job process-tree termination, and no network capability.
5. Only after those tests pass, wire the broker to MCP STDIO process launch.

## 2026-12-18 — M2.1 suspended AppContainer launch primitive

- Added `LaunchRestrictedProcess`: builds a STARTUPINFOEX attribute list with SECURITY_CAPABILITIES, creates the child suspended, assigns it to the configured Job Object, and resumes the primary thread only after successful assignment.
- Added Job Object assignment and explicit termination APIs.
- The child receives an explicit minimal Unicode environment containing only SystemRoot/WINDIR; the parent environment is not inherited, preventing provider tokens/API credentials from leaking into MCP child processes.
- Added the Windows 10 SDK target definition required by AppContainer process attributes.
- This remains a low-level primitive only. No workspace ACL is granted, so it cannot access authorized workspace data. It is not connected to MCP Host and must not yet be used as a general command runner.
- Available GitHub Actions snapshots still show the hosted runner at CMake configure with subsequent steps pending. No successful native compile or CTest result is claimed.

### Next engineering work

1. Diagnose the hosted runner's CMake configure delay; inspect completed job logs when GitHub exposes them. Avoid repeatedly triggering CI until resolved.
2. Implement a workspace ACL grant restricted to one canonical authorized root, including ACL snapshot/rollback and reparse-point checks.
3. Add broker IPC with framed messages, strict schema validation, bounded stdout/stderr, timeout and cancellation.
4. Add runtime tests for allowed workspace access, denied outside paths, no credential inheritance, Job process-tree termination and absent network capabilities.
5. Wire the broker to MCP STDIO only after these tests pass.


## 2026-12-18 — M2.2 Broker self-test expanded

- Extended native `--self-test` to launch `cmd.exe` under the AppContainer identity, create the child suspended, assign it to a Job Object, then resume it.
- The parent sets a synthetic `PIC2_BROKER_TEST_SECRET` variable before launch; the child exits non-zero if it sees that variable. The broker passes an explicit minimal environment, so this checks that parent environment variables are not inherited.
- The test waits at most 15 seconds and validates the child exit code.
- This test has been added to CTest through the existing `broker-self-test` target. It is not yet confirmed passing; the latest GitHub Actions run for commit `d59a2f424fd8967603217b7b18d2e479f14f0d99` is queued.
- Still missing: workspace ACL grants, path/reparse-point enforcement inside the Broker, IPC, streaming, task cancellation/timeout, process-tree kill verification, and production MCP wiring.

### Important status

Do not describe M2 as complete or claim local computer operation is available. The Broker is still an in-development native component. Its only current end-to-end self-test is a simple AppContainer child launch and environment inheritance check, pending Windows CI evidence.

## 2026-12-18 — M2.2 Broker self-test expanded

- Extended native `--self-test` to launch `cmd.exe` under the AppContainer identity, create the child suspended, assign it to a Job Object, and only then resume it.
- The parent sets a synthetic `PIC2_BROKER_TEST_SECRET` variable before launch; the child fails if that variable is present. The Broker supplies an explicit minimal environment, verifying that parent environment variables are not inherited.
- The test has a 15-second wait bound and validates the child exit code.
- This test is wired into CTest through the existing `broker-self-test` target. It is not yet confirmed passing; GitHub Actions for commit `d59a2f424fd8967603217b7b18d2e479f14f0d99` is queued.
- Still missing: workspace ACL grants, in-Broker path/reparse-point enforcement, IPC, output streaming, task cancellation/timeout, process-tree termination verification, and production MCP wiring.

### Important status

M2 is not complete and PIC2 cannot yet operate on the user's computer. The Broker remains in development. Its only current end-to-end self-test is a basic AppContainer child launch and environment-inheritance check, pending Windows CI evidence.


## CI failure diagnosis and correction — 2026-12-18

- Retrieved the failed Windows Actions job logs for commit `0f4c7e8ab32765830778220c29ac583841310798`.
- CMake configure succeeded. The native build failed at link time with unresolved symbols for `RestrictedProcess::~RestrictedProcess` and `LaunchRestrictedProcess`.
- Root cause: the CMake target was still using a one-line `add_executable(...)` declaration; the earlier source-list edit did not match and therefore did not add `restricted_process.cpp`.
- Corrected the CMake target to compile/link `src/restricted_process.cpp`.
- Also corrected wide-character null terminators in the explicit child environment block (`L'\\0'`) after reviewing the committed source.
- New Windows CI runs for commit `ae804f1ce1c62ef345e1cfcf3a59f7a3cfb3ba97` are in progress. No successful result is claimed until both native build and CTest finish successfully.


## 2026-12-18 — GPT-6.2 Sol / Instant-like Provider adaptation

**Status: Provider implementation and deterministic tests committed; Windows CI and live SIWC validation pending.**

Official documentation re-check:
- SIWC explicitly documents account-specific model discovery through `GET /v1/models`; the UI should display only `visibility: "list"`, show `display_name`, and submit `slug`. Refresh the catalog when switching accounts.
- SIWC inference uses `POST /v1/responses`, `store:false`, `stream:true`, and the selected account's OAuth token. Do not use ChatGPT backend endpoints.
- SIWC preview supports function/custom tools via `additional_tools`; it does not support hosted MCP, native computer use, Code Interpreter, file search or tool_search. PIC2 continues to execute local MCP itself.
- GPT-6.2 Sol is explicitly shown in the official SIWC inference example. Its official model page confirms Responses function/tool support, a 1.05M context window, and reasoning efforts low/medium/high/xhigh/max. `none` is rejected.
- "Instant" is a ChatGPT UI mode, not a documented Responses model ID or exact API reasoning setting. PIC2 uses `gpt-6.2-sol` with `reasoning.effort=low` as an Instant-like lower-effort profile, without claiming identical ChatGPT UI scheduling or adaptive routing.

Code changes:
- Extended Provider capability/request contracts with supported reasoning efforts and per-turn `reasoningEffort`.
- SIWC Provider now fetches the selected account's live model catalog using its OAuth token, filters to visible models, and uses official `slug` / `display_name` fields.
- Added verified GPT-6.2 Sol capability metadata: structured tool calling, context window 1,050,000, reasoning efforts low/medium/high/xhigh/max, default low.
- Added request-level reasoning override and passed it through Agent Runtime.
- Added deterministic tests for visible model filtering, malformed catalog rejection, SIWC additional_tools shape, Sol low default, explicit override, and unknown-model non-inference.
- Updated ARCHITECTURE and PROVIDER-FEASIBILITY.

Not yet complete:
- No live ChatGPT account has been authorized or queried; actual availability of GPT-6.2 Sol must be confirmed from that account's catalog.
- No UI model picker/account-switch refresh integration yet; this is scheduled for M5.
- Provider-specific CI after these commits has not yet been observed. The existing M2 branch still has an independent Windows Broker CTest failure; do not attribute that to the Provider changes.
- No claim that ChatGPT UI Instant is exactly replicated.

Official references reviewed:
- https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- https://developers.openai.com/api/docs/models/gpt-6.2-sol
- https://developers.openai.com/api/docs/guides/reasoning

## 2026-12-18 — GPT-6.2 Sol / Instant-like Provider adaptation

**Status: Provider implementation and deterministic tests committed; Windows CI and live SIWC validation pending.**

Official docs reconfirm:
- SIWC documents account-specific discovery with `GET /v1/models`; display only `visibility: "list"`, show `display_name`, submit `slug`, and refresh when switching accounts.
- SIWC inference uses `POST /v1/responses`, `store:false`, `stream:true`, and the selected account's OAuth token. Do not use ChatGPT backend endpoints.
- SIWC preview supports function/custom tools through `additional_tools`, but not hosted MCP, native computer use, Code Interpreter, file search or tool_search. PIC2 continues to execute local MCP itself.
- The official SIWC inference example uses GPT-6.2 Sol. Its model page confirms Responses tool support, a 1.05M context window, and reasoning efforts low/medium/high/xhigh/max; `none` is rejected.
- "Instant" is a ChatGPT UI mode, not a documented Responses model ID or exact API reasoning setting. PIC2 uses `gpt-6.2-sol` with `reasoning.effort=low` as an Instant-like lower-effort profile, without claiming identical ChatGPT UI scheduling or adaptive routing.

Code changes:
- Extended Provider capability/request contracts with reasoning effort support and per-turn `reasoningEffort`.
- SIWC Provider now fetches the selected account's live model catalog using its OAuth token, filters visible models, and uses official `slug` / `display_name`.
- Added verified GPT-6.2 Sol metadata: structured tool calling, 1,050,000 context window, low/medium/high/xhigh/max reasoning, default low.
- Added request-level reasoning override and passed it through Agent Runtime.
- Added deterministic tests for visible-model filtering, malformed catalog rejection, SIWC `additional_tools` shape, Sol low default, explicit override, and unknown-model non-inference.
- Updated ARCHITECTURE and PROVIDER-FEASIBILITY.

Still pending:
- No live ChatGPT account has been authorized or queried; availability must be confirmed from that account's catalog.
- No UI model picker/account-switch refresh integration yet; planned for M5.
- Provider-specific CI after these commits has not yet been observed. The existing M2 branch has an independent Windows Broker CTest failure; do not attribute it to Provider changes.
- Exact ChatGPT UI Instant behavior is not claimed.

Official references reviewed:
- https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- https://developers.openai.com/api/docs/models/gpt-6.2-sol
- https://developers.openai.com/api/docs/guides/reasoning


## 2026-12-18 — Windows AppContainer launch diagnosis (continued)

**Status: root cause narrowed to the AppContainer child environment; fix implementation is in CI, not yet accepted.**

Observed evidence:
- Commit `ad9fad8`: native Broker compiled, but the real `CreateProcessW` AppContainer launch still failed with Win32 error 203 (`ERROR_ENVVAR_NOT_FOUND`). Node/TypeScript validation passed.
- Initial attempt to preserve the per-drive `=X:` pseudo-variable did not resolve the failure.
- Microsoft documents that AppContainer children require redirected `LOCALAPPDATA`, `TEMP`, and `TMP` values, and provides `GetAppContainerFolderPath` to obtain the correct profile folder. The explicit child environment replaces (does not supplement) the parent environment.
- Broker implementation now calls `GetAppContainerFolderPath` using the current AppContainer SID, builds `LOCALAPPDATA`, `TEMP`, and `TMP` from the returned profile path, ensures the Temp directory exists, and retains a narrow allowlist of non-secret OS variables. It never copies the full parent environment.
- The Unicode environment block terminators were corrected after MSVC /WX caught a malformed wide-character literal. `ole32` was added for `CoTaskMemFree`.

Relevant Microsoft documentation:
- https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer
- https://learn.microsoft.com/en-us/windows/win32/api/userenv/nf-userenv-getappcontainerfolderpath
- https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw

Commits on `agent/chatgpt/pic2-20261218-m2`:
- `ad9fad8`: initial environment-block correction (still failed runtime launch).
- `8bb3265`: attempted allowlisted environment; its C++ compile failed because of escaped null-character literals.
- `7787e0e`: added AppContainer-specific LOCALAPPDATA/TEMP/TMP; compile review then found the null-literal issue.
- `2d49ed8`: corrected wide-character null terminators.
- `5a1f298`: linked ole32 for CoTaskMemFree.
- `07811e5`: corrected the active branch name in this guide.

**Do not mark M2.0 accepted yet.** The CI runs for the newer commits are still queued/running at the time of this entry. The next gate is a successful MSVC build and real AppContainer child launch, followed by evidence that the process is actually in the expected AppContainer and that Job Object termination works. If launch still fails, add a Windows diagnostic probe for each required AppContainer environment variable and fail closed; do not enable production MCP spawning.

The independent Node/TypeScript CI passed on commit `99c855d`, including typecheck and unit/integration tests. That result does not validate the later native Broker changes or live SIWC account access.


## 2026-12-18 — AppContainer token verification exposed a real security failure

The new child-token assertions correctly rejected the previous apparent success.

CI evidence on commit `37e239d`:
- MSVC native Broker compilation: PASS.
- CTest launched the child process, but `TokenIsAppContainer` returned success with value `0`.
- The child process therefore was **not** running as an AppContainer. The earlier self-test's successful launch and environment isolation were insufficient evidence and must not be described as a successful AppContainer launch.
- The first diagnostic incorrectly reported stale `GetLastError()` value `998` even though `GetTokenInformation` succeeded; commit `e894437` separates API-query failure from the explicit non-AppContainer token result.

Current acceptance status:
- Native Broker compiles.
- Basic Job Object primitives compile and their earlier CTest passed.
- AppContainer process identity: FAIL / unresolved.
- Production MCP process spawning remains disabled.

Next investigation:
1. Capture the child token's TokenUser, TokenIsAppContainer, TokenAppContainerSid and TokenCapabilities independently.
2. Verify the profile SID with IsValidSid/GetLengthSid and record the exact SID supplied in SECURITY_CAPABILITIES.
3. Compare the launch implementation line-by-line against Microsoft's documented AppContainer sequence, including SECURITY_CAPABILITIES.Reserved=0 and the exact STARTUPINFOEXW/CreateProcessW contract.
4. Test with a minimal native executable rather than cmd.exe to remove shell behavior from the experiment.
5. Record runner OS build and user context. If GitHub-hosted runner policy prevents this test, add a reproducible self-hosted Windows test path; do not weaken the identity assertion.

Do not mark M2.0 accepted, and do not claim the child is sandboxed until TokenIsAppContainer=1, the child AppContainer SID matches the intended profile, and the Job membership assertion all pass.


## 2026-12-18 — AppContainer token diagnostics (latest)

Further investigation against hosted Windows CI:
- The native probe executable replaced `cmd.exe` as the child process. This removes shell/runtime behavior from the AppContainer launch test and checks that the sensitive test environment variable is absent inside the child.
- A normal `TokenUser` query on the child process token succeeds.
- `GetTokenInformation(TokenIsAppContainer)` fails on the hosted runner with `ERROR_NOACCESS (998)`, rather than returning a boolean. This is now treated as an API-query failure, not misreported as a non-AppContainer token.
- The test was changed to inspect `TokenAppContainerSid` directly, require a non-null SID, and compare it to the exact profile SID used in `SECURITY_CAPABILITIES`. This is a stronger payload-level check than relying on process creation success.
- Commit `ec28912` contains the direct SID-payload verification. Its Windows CI is queued; no result is claimed yet.
- Commit `82d9f81` introduced the native self-probe; its CI still failed at the separate `TokenIsAppContainer` query before the latest change.

Current gate remains **FAIL / NOT ACCEPTED** until the direct SID query, Job membership, environment non-inheritance and child completion assertions all pass together. The Broker remains unavailable to production MCP spawning.


## 2026-12-18 — AppContainer self-test passes; filesystem MCP server added

### Windows Broker — first successful identity-and-job acceptance run
GitHub Actions run `50236307590` on commit `c3063a9` reports:
- Windows native Broker configure: PASS.
- MSVC build: PASS.
- `broker-self-test` CTest: PASS.
- Node 24 install, TypeScript build/typecheck and unit/integration tests: PASS.
- The self-test now starts a minimal native child executable, verifies the child's `TokenAppContainerSid` matches the requested profile SID, checks Job Object membership, confirms the test secret environment variable is absent, and waits for clean child exit.
- The previous `TokenIsAppContainer` query failure was avoided by inspecting the authoritative `TokenAppContainerSid` token payload directly. This is a verified AppContainer SID assertion, not a claim that all OS isolation requirements are complete.

**Still not accepted as production security:** workspace ACL provisioning, network-denial verification, symlink/TOCTOU adversarial tests, process-tree kill-on-close behavior under failure, and cancellation/timeout integration remain to be tested. The production MCP Host still disables direct process spawning.

### Filesystem MCP — first implementation committed
Added `@pic2/filesystem-mcp-server` under `mcp-servers/filesystem`:
- `list_directory`
- `read_file` (256 KiB cap)
- `search_files` (bounded recursion/results; skips .git and node_modules)
- `search_content` (1 MiB per-file cap; skips binary files)
- `write_file` (1 MiB cap; explicit approval required by Agent Runtime)
- Requires `PIC2_WORKSPACE_ROOT`; canonicalizes the workspace and checks real paths to block ordinary traversal and symlink escape.
- Does not implement delete or arbitrary command execution.
- Added path-guard tests for valid paths, traversal and directory symlink escape.
- Added the filesystem MCP server to TypeScript project references and package build.

The filesystem server is a tool implementation, not yet production-connected. Path checks are defense in depth and do not eliminate TOCTOU races; OS-level AppContainer and workspace ACL restrictions remain mandatory. Its new build and tests are pending the latest Windows CI.

### Next acceptance gates
1. Pass CI for the new filesystem package and path-guard tests.
2. Add filesystem MCP STDIO integration test through MCP Host (test-only launch override).
3. Verify permission approval for `write_file`; do not auto-allow based on annotations.
4. Complete AppContainer workspace ACL, network, process-tree and cancellation tests.
5. Only then enable production Broker-backed MCP spawning.


## 2026-12-18 — Filesystem MCP STDIO integration and CI serialization

### New implementation
- Added a real `@pic2/filesystem-mcp-server` workspace package.
- MCP tools: `list_directory`, `read_file`, `search_files`, `search_content`, and approval-gated `write_file`.
- Workspace root is mandatory via `PIC2_WORKSPACE_ROOT`; no implicit unrestricted root is selected.
- Existing paths are canonicalized with `realpath`; traversal and ordinary symlink escapes are rejected.
- Bounded output: 256 KiB read, 1 MiB per searched file and 1 MiB write; recursion and result counts capped; .git/node_modules and symlink traversal excluded from recursive search.
- Delete and shell execution are intentionally not included in this server.
- Added path-guard unit tests and a real MCP STDIO integration test that starts the server, discovers its tools, reads a workspace file and checks an outside-workspace read is returned as an MCP error.
- Added the new package to TypeScript project references and package build scripts.

### CI issue found and corrected
- The old workflow ran a parallel Node validation job while the Windows job generated and committed package-lock.json. The parallel job could check out before the lockfile commit and fail `npm ci` with “Missing: @pic2/filesystem-mcp-server from lock file”.
- Removed the redundant parallel job. The single Windows job now performs lockfile generation, optional branch commit, `npm ci`, typecheck, tests and Electron build in order.
- Added same-branch workflow concurrency so newer commits cancel superseded CI runs.
- Latest completed evidence before the filesystem integration changes: Windows native Broker configure/build/CTest passed; Node typecheck and existing unit/integration tests passed on `c3063a9`.
- The run for `8bcd89a` passed native configure/build/CTest and generated/committed the updated lockfile; dependency installation was still running when this entry was written. The new filesystem tests have not yet passed CI.

**Current status:** Filesystem MCP implementation is committed but not accepted until the single-job Windows CI passes. Production MCP process spawning remains disabled pending full OS security acceptance.


## 2026-12-18 — M2 权限审批与 Windows Broker 首轮完整 CI 通过

### 已验证（commit `f71ac58bba9392032340282754914e3f9e6d620d`）
- Windows native Broker CMake configure/build 成功。
- Broker CTest self-test 成功：AppContainer child token SID 与目标 profile SID 匹配；Job Object membership 已验证；受限子进程未继承父进程测试 secret。
- Node 24 lockfile、npm ci、TypeScript build/typecheck、全部 Vitest 单元与集成测试通过。
- Electron desktop build 与 bundle layout verification 通过；CI artifact 上传成功。
- Filesystem MCP STDIO integration 验证实际 MCP Server 启动、工具发现及 Agent 工具调用链。
- 文件写入权限测试验证：无审批拒绝写入；审批取消时不会继续写入；显式批准后写入成功。
- Permission policy 测试验证：不可信 Server 的 readOnlyHint 不会自动放行；destructiveHint 与 readOnlyHint 同时存在时仍需确认；可信只读工具可按策略自动放行。
- Agent Runtime 审批等待现在可被 AbortSignal 取消；Provider 工具名映射冲突会拒绝启动，避免歧义路由。

### 新增测试（commit `b51a4345b808edbb27d88722b047ce77b1316af0`，CI 待验证）
- 新增 Agent Runtime 安全边界测试：JSON Schema 不匹配、非法 JSON、未知工具名均不得调用 MCP Server。
- 该提交之后的完整 CI 尚未完成；不得把新增三项测试记为通过。

### 当前安全边界
- Windows Broker 已能创建并验证受限 AppContainer 子进程，但尚未授予指定 workspace ACL。
- Broker 尚无正式 IPC/stdout/stderr streaming、通用 timeout/cancellation 接口。
- MCP Host 生产环境直接进程启动仍禁用；仅测试专用 override 可启动 STDIO server。
- 不宣称已有完整网络隔离、抗 TOCTOU 或生产级文件系统沙箱。

### 下一步
1. 先通过新增 Agent Runtime 安全边界测试的完整 Windows CI。
2. 为 Broker 设计并实现可回滚的最小 workspace ACL 授权，限定到用户明确选择的 workspace。
3. 增加 Broker IPC、stdout/stderr streaming、进程树取消与超时；失败路径必须终止 Job Object 中的全部子进程。
4. 通过对抗性测试后，才允许 MCP Host 使用 Broker 启动本机 MCP Server。
5. 再实现受限命令执行 MCP；禁止提供无约束 shell 执行接口。


## 2026-12-18 — Agent Runtime safety-test fixture correction

- CI for `ccd1c052` confirmed TypeScript build/typecheck and Windows Broker configure/build/CTest passed.
- Three new Agent Runtime safety tests initially failed because the mock Provider kept emitting the same tool call after receiving the corresponding `function_call_output`; the Runtime correctly continued its Agent loop and eventually hit the configured iteration limit. This was a test-fixture defect, not evidence of MCP execution bypass.
- Updated `tests/agent-runtime-safety.test.ts`: after receiving a function_call_output, the mock Provider now emits a final text response and stops generating tool calls.
- Corrected test commit: `8ffaf15ca7209049474d17eb4fb6c379b384d05f`.
- Windows CI Run `50239464628` is currently running. Native Broker configure/build/CTest and lockfile generation/commit have passed; locked dependency installation is in progress. The new tests remain unaccepted until the test and full Electron build stages complete successfully.


## 2026-12-18 — Windows Broker IPC design baseline

- Added docs/WINDOWS-BROKER-IPC.md before implementing IPC or workspace ACL changes.
- The protocol specifies a local named pipe with remote-client rejection, strict DACL, client PID verification, one-time nonce handshake, bounded length-prefixed JSON frames and request correlation.
- Defined launch/stdout/stderr/exit/error/cancel message types, per-task Job Objects, broker-enforced timeout/cancellation, bounded output/backpressure, and fail-closed behavior.
- Defined a transactional workspace ACL grant/restore lifecycle, including canonical handle-based path resolution, local NTFS-only initial scope, concurrency handling and mandatory restoration on every terminal path.
- Documented required Windows acceptance tests and explicit non-goals. This is a design baseline only: no IPC, workspace ACL grant or production process-launch integration is claimed implemented.


## 2026-12-18 — CI stabilized; first IPC framing implementation

### CI acceptance
- Commit `4529a0d07d6474672a9d6353a1127241cae7180f`: both push and pull_request Windows CI runs succeeded (run IDs `50240024582` and `50240031389`).
- Verified native Broker configure/build/CTest, locked npm install, TypeScript build/typecheck, Vitest suite, Electron build, bundle layout and artifact upload all passed.
- Removed CI-time lockfile mutation; CI now consumes the committed lockfile with `npm ci`.

### IPC codec implementation (new commits; validation pending)
- Added a bounded 4-byte little-endian length-prefixed UTF-8 frame codec under `native/windows-broker/src/ipc_protocol.*`.
- Maximum frame payload: 1 MiB. Rejects empty, oversized, truncated, trailing-byte and invalid UTF-8 frames.
- Added a dedicated Windows CTest target with ASCII/Unicode round-trip and malformed-frame cases.
- This is only the framing/codec layer. No live Named Pipe listener, client PID authentication, nonce handshake, JSON schema validation, workspace ACL grant, or process launch IPC is implemented yet.
- Latest IPC changes are undergoing CI; do not mark the new codec tests accepted until the latest workflow completes successfully.

### Next
1. Get the IPC codec CTest and full Windows CI green.
2. Implement strict message envelope parsing/validation and request correlation.
3. Implement local Named Pipe creation with remote-client rejection, DACL and client PID verification.
4. Add one-time handshake and connection lifecycle.
5. Only then implement task launch/output/cancel messages and workspace ACL transactions.
