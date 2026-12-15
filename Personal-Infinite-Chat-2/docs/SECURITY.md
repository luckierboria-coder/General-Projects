# Windows Security Design — 简体中文

## 安全边界

Electron renderer 不直接访问文件系统、子进程、凭证或数据库。所有能力通过 preload -> main process 的窄 API。Provider 凭证只由 main process 管理；MCP Server 子进程不继承这些凭证。

## 权限等级

| 操作 | 默认策略 |
|---|---|
| 已授权工作区内列目录、读取普通文件、搜索 | 可自动执行，仍受路径和敏感文件策略约束 |
| 写入/修改文件 | 展示 Diff；首次或高风险写入必须确认 |
| 删除文件/目录 | 每次明确确认 |
| 执行 EXE/CMD/Node/Python/Git/.NET/CMake | 显示可执行文件、参数、工作目录；按风险确认 |
| PowerShell | 独立确认，不与普通程序执行共用审批 |
| 网络访问 | 默认关闭；按任务单独申请能力 |
| MCP Server 安装/注册 | 显示 command、args、cwd、env、来源和信任等级；用户明确授权 |

## 路径与文件安全

- 仅接受用户授权根目录下的路径。
- 拒绝绝对路径、盘符切换、UNC 路径、路径穿越和未授权挂载点。
- Windows reparse point/symlink 必须在打开目标后重新验证最终句柄路径，不能只做字符串前缀判断。
- 默认拒绝凭证、Cookie、SSH 私钥、浏览器配置、Windows 凭证导出、.env 和应用密钥等敏感目标。
- 文件写入先生成 Diff，写入前再次验证目标；采用同目录临时文件与原子替换。
- 删除必须有独立审批，并记录目标、时间和执行结果。

## Windows 进程隔离

Job Objects：
- 管理整个进程树、超时、CPU/内存等资源限制。
- 启用 JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE。
- 默认不启用 breakaway；子进程继承 Job。
- Job Object 不限制文件系统、注册表或网络访问，不得称为沙箱。

AppContainer：
- 每个用户档案或受信任执行域创建独立 AppContainer SID。
- 使用 SECURITY_CAPABILITIES / PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES 创建进程。
- 只向 SID 授予授权工作区 ACL 和运行所需的程序目录读取/执行权限。
- 默认不添加 internetClient；用户批准网络操作后才为该进程添加所需 capability。
- AppContainer 不是虚拟机；高风险第三方代码仍可提供可选 Windows Sandbox/VM 运行模式。

Native Process Broker：
- 由 Windows 原生 helper 负责 STARTUPINFOEX、AppContainer capability、Job Object、进程启动、stdout/stderr、取消和退出码。
- 在进程开始执行前完成安全属性与 Job 关联；不能在任意进程已运行后才声称它受到完整隔离。
- Broker 无法建立目标隔离时失败关闭。不得自动退回普通 child_process.spawn。
- 对 Git、Node、Python、PowerShell、.NET、CMake 逐一做兼容性测试；程序目录和 DLL 依赖只开放最小读取权限。

## MCP Server 安全

- M1 的 STDIO 直接子进程启动仅用于隔离 CI 测试；McpHost 默认拒绝直接启动。只有显式 test-only 开关可启用，生产代码不得设置该开关。
- M2 必须先实现 Windows AppContainer Process Broker，再开放真实 MCP Server 进程启动。Broker 未就绪时不得通过普通 child_process 或直接 StdioClientTransport 降级。
- MCP Server 默认 trustLevel=untrusted。Server 自报的 readOnlyHint 等 annotations 不构成信任证明；只有用户明确审核并将 Server 标记为 trusted 后，可信 Server 的只读工具才可能自动放行。
- MCP Server 是可执行的第三方程序，注册前必须展示并审核 command、args、cwd、环境变量和来源。
- 默认 STDIO；stdout 只用于 MCP 协议，stderr 单独捕获。
- 环境变量采用 allowlist；禁止继承 SIWC token、API Key、DPAPI 明文和不必要的系统环境。
- Server 工具 Schema 和输出均不可信；调用前验证参数，调用后裁剪输出并保留完整本机审计记录。
- 每个 Server 独立超时、取消、重启策略和权限域；异常退出不得拖垮其他聊天或 Server。

## 验收门槛

M1：权限策略单元测试、Mock Provider 工具调用、MCP STDIO 往返、拒绝审批测试。

M2：Windows 原生 Broker 编译；AppContainer SID/ACL 验证；路径穿越与 reparse point 测试；Job 进程树终止；网络 capability 默认关闭；命令执行超时/取消；Git/Node/Python/.NET 工具链回归。

在上述测试通过前，产品 UI 必须把 OS 沙箱标记为“未验证/不可用”，不能将路径检查等同于沙箱。

---

# Windows Security Design — English

## Security boundary

The Electron renderer does not access the filesystem, child processes, credentials or database directly. All capabilities pass through a narrow preload-to-main API. Provider credentials are managed only by the main process; MCP Server children do not inherit them.

## Permission levels

| Operation | Default policy |
|---|---|
| List/read/search ordinary files inside an authorized workspace | May run automatically, subject to path and sensitive-file rules |
| Write/modify files | Show a diff; require confirmation for first-time or high-risk writes |
| Delete files/directories | Explicit confirmation every time |
| Execute EXE/CMD/Node/Python/Git/.NET/CMake | Show executable, arguments and working directory; approve according to risk |
| PowerShell | Separate confirmation, not shared with ordinary process execution |
| Network access | Disabled by default; request capability per task |
| Install/register an MCP Server | Show command, args, cwd, env, source and trust level; require explicit authorization |

## Path and file safety

- Accept paths only under user-authorized roots.
- Reject absolute paths, drive changes, UNC paths, traversal and unauthorized mount points.
- Revalidate the final handle path after opening Windows reparse points/symlinks; string-prefix checks are insufficient.
- Deny sensitive targets by default, including credentials, cookies, SSH private keys, browser profiles, Windows credential exports, .env files and application secrets.
- Generate a diff before writes and revalidate the target immediately before commit; use a same-directory temporary file and atomic replacement.
- Require separate deletion approval and log target, time and result.

## Windows process isolation

Job Objects:
- Manage process trees, timeouts and CPU/memory resource limits.
- Enable JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE.
- Do not enable breakaway by default; child processes inherit the Job.
- Job Objects do not restrict filesystem, registry or network access and must not be called a sandbox.

AppContainer:
- Create a separate AppContainer SID per local profile or trusted execution domain.
- Launch with SECURITY_CAPABILITIES / PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES.
- Grant the SID ACL access only to authorized workspaces and the minimum runtime directories required for read/execute.
- Do not add internetClient by default; attach required capabilities only after user approval for network operations.
- AppContainer is not a VM; offer Windows Sandbox/VM execution as a possible stronger mode for high-risk third-party code.

Native Process Broker:
- A native Windows helper owns STARTUPINFOEX, AppContainer capabilities, Job Objects, process launch, stdout/stderr, cancellation and exit codes.
- Apply security attributes and Job membership before the process begins executing; do not claim full isolation after an arbitrary process has already started.
- Fail closed if the requested isolation cannot be established. Never silently fall back to ordinary child_process.spawn.
- Test Git, Node, Python, PowerShell, .NET and CMake individually; grant only minimal read access to runtime directories and DLL dependencies.

## MCP Server security

- M1's direct STDIO child-process launch is test-only for isolated CI fixtures; McpHost denies direct launch by default. Only an explicit test-only switch can enable it, and production code must never set that switch.
- M2 must implement the Windows AppContainer Process Broker before real MCP Server process launch is enabled. If the broker is unavailable, do not downgrade to ordinary child_process or direct StdioClientTransport.
- MCP Servers default to trustLevel=untrusted. Server-supplied annotations such as readOnlyHint are not proof of trust. Only after explicit user review and trust approval may read-only tools from a trusted Server be eligible for automatic approval.
- MCP Servers are executable third-party programs. Before registration, display and review command, args, cwd, environment and source.
- Prefer STDIO; reserve stdout for MCP protocol and capture stderr separately.
- M1 rejects token-, API-key-, password-, cookie- and credential-like values in ordinary MCP Server env. Once implemented, use an environment allowlist and OS-vault credential references; never inherit SIWC tokens, API keys, plaintext DPAPI data or unnecessary system variables.
- Treat tool schemas and outputs as untrusted. Validate arguments before calls, truncate model-facing output and retain complete local audit records.
- Give each server independent timeout, cancellation, restart policy and permission domain. A crash must not take down other chats or servers.

## Acceptance gates

M1: permission-policy unit tests, Mock Provider tool calls, MCP STDIO round trip and approval-denial tests.

M2: compile the native Windows Broker; validate AppContainer SID/ACL; test traversal and reparse points; terminate Job process trees; verify network capability is off by default; test command timeout/cancellation; regress Git/Node/Python/.NET toolchains.

Until these tests pass, the UI must mark OS sandboxing as unverified/unavailable. Path validation is not a sandbox.
