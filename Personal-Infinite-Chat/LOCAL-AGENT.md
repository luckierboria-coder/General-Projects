# PIC Local Agent — 本地执行代理规格

## 简体中文

### 目标

Local Agent 是 PIC 的本机工具执行层。模型通过统一工具协议提出工具调用；PIC 主进程验证参数、工作区范围和权限，再由本机执行服务完成文件操作或启动进程，并将结构化结果返回模型。它不是独立聊天客户端，也不把本地文件上传到云端。

### 架构边界

- Renderer 只通过窄化、类型化 IPC 调用 Local Agent；不得访问 Node.js、文件系统或 child_process。
- Electron 主进程拥有工具注册表、工作区配置、参数校验、权限提示、进程生命周期和取消控制。
- Model Provider 负责把统一工具定义传给模型，并把模型返回的 tool call 交给 Agent Orchestrator；Provider 不直接执行本机操作。
- Local Agent 返回工具结果；Orchestrator 将结果作为 tool message 交回模型，直到模型完成回复。
- ChatGPT Plus OAuth 与 OpenAI API Key 共用工具注册表和执行层。模型 Provider 能力必须显式声明；SIWC DevKit 当前未暴露 Responses API tools 参数，不得修改 vendor 或绕过官方凭证流程。Plus 通道在获得受支持接口前不得宣称已支持模型自动工具调用。
- 本机客户端 A 是执行宿主；未来 Web 客户端 B 只能通过明确配对、用户控制的本地节点访问工具，不能让云端服务器直接执行用户电脑命令。

### 第一批工具

| 工具 | 能力 | 权限 |
|---|---|---|
| pic_list_directory | 列出已授权工作区目录 | 只读 |
| pic_read_file | 读取 UTF-8 文本文件 | 只读 |
| pic_write_file | 创建或覆盖文本文件 | 每次确认 |
| pic_execute_process | 以 executable + argv、shell:false 启动程序 | 每次确认 |
| pic_execute_powershell | 在工作区内运行 PowerShell 脚本 | 每次确认 |

所有文件路径必须是工作区相对路径。工作区由用户通过原生目录选择器明确授权，按 local profile 保存；默认没有任何授权目录。拒绝路径穿越、工作区外符号链接目标、敏感凭证路径、.git 目录、二进制文本读取及超限文件。单次文本读写上限 1 MiB；目录结果最多 500 项；进程输出最多 256 KiB；进程最长运行 5 分钟。

### 权限与安全

1. 只读工具只能访问用户选定的工作区。
2. 每次写文件都显示目标路径、大小和内容预览，必须由用户批准；覆盖已有文件必须显式设置 overwrite=true。
3. 每次启动进程都显示可执行程序与参数，并由用户批准。PowerShell 属于任意代码执行，必须逐次确认。
4. 进程以当前用户权限运行，不自动提升管理员权限；不设置 shell:true。pic_execute_process 使用参数数组，不接受拼接命令字符串。
5. 进程本身没有 OS 级沙箱，可能访问工作区外资源；确认提示必须明确说明这一点。工作区限制只约束 PIC 文件工具，不是进程隔离边界。
6. 所有执行支持取消；不把凭证、密钥或完整命令输出写入持久日志。未来审计记录应记录脱敏参数、批准状态、退出码和时间，不记录秘密值。
7. 不自动切换 Provider、不自动付费、不绕过订阅或 API 配额。

### 当前实现状态

- 已实现：工作区持久化、原生目录选择、只读目录/文本读取、显式确认的文本写入、显式确认的无 shell 进程启动、显式确认的 PowerShell 启动、进程取消、工具 Schema、类型化 IPC 和设置界面。
- 尚未实现：聊天模型工具调用循环、工具结果自动回灌、并发工具调度、持久化审计记录、操作系统级沙箱。
- Provider 限制：OpenAI API Key 通道待 M0.2b 接入 Responses API tool calling；SIWC DevKit 当前固定版本未暴露 tools 参数，Plus 通道暂不开放自动工具调用。

## English

### Goal

Local Agent is PIC's local tool-execution layer. A model requests tools through a provider-neutral contract; the PIC main process validates arguments, workspace scope and permissions, then performs file operations or starts a process and returns structured results to the model. It is not a separate chat client and does not upload local files to the cloud.

### Architecture boundaries

- The renderer calls Local Agent only through narrow, typed IPC. It must not access Node.js, the filesystem or child_process.
- The Electron main process owns the tool registry, workspace configuration, argument validation, permission prompts, process lifecycle and cancellation.
- Model Providers expose the shared tool definitions and pass model-issued tool calls to the Agent Orchestrator. Providers never execute local operations directly.
- Local Agent returns tool results. The Orchestrator appends them as tool messages and resumes the model until it completes the response.
- ChatGPT Plus OAuth and OpenAI API Key share the tool registry and execution layer. Provider capabilities must be explicit. The pinned SIWC DevKit does not currently expose the Responses API tools parameter; do not modify vendor code or bypass the official credential flow. Do not claim automatic model tool calling on the Plus channel until a supported interface exists.
- The local Windows client (A) is the execution host. A future web client (B) may reach tools only through an explicitly paired, user-controlled local node; cloud servers must not execute commands directly on the user's computer.

### Initial tools

| Tool | Capability | Permission |
|---|---|---|
| pic_list_directory | List directories in an authorized workspace | Read-only |
| pic_read_file | Read UTF-8 text files | Read-only |
| pic_write_file | Create or overwrite text files | Per-call approval |
| pic_execute_process | Launch an executable with argv and shell:false | Per-call approval |
| pic_execute_powershell | Run a PowerShell script in a workspace | Per-call approval |

All file paths must be relative to a workspace. Users explicitly authorize workspace roots through the native folder picker; roots are stored per local profile and none are authorized by default. Reject traversal, symlink targets outside a workspace, sensitive credential paths, .git paths, binary reads and oversized files. Text reads/writes are limited to 1 MiB; directory results to 500 entries; process output to 256 KiB; process duration to five minutes.

### Permissions and security

1. Read-only tools can access only user-selected workspaces.
2. Every file write shows its target path, size and content preview and requires user approval. Overwriting an existing file requires explicit overwrite=true.
3. Every process launch shows its executable and arguments and requires user approval. PowerShell is arbitrary code execution and requires approval every time.
4. Processes run with the current user's privileges and are never automatically elevated. Do not use shell:true; pic_execute_process accepts an argv array, not a concatenated command string.
5. Child processes are not OS-sandboxed and may access resources outside the workspace. Approval prompts must say so. Workspace restrictions apply to PIC file tools, not to process isolation.
6. Every execution supports cancellation. Do not persist credentials, secrets or full command output. Future audit records should contain redacted arguments, approval state, exit code and timestamps, never secret values.
7. Never rotate providers automatically, incur charges automatically or evade subscription/API limits.

### Current implementation status

- Implemented: persisted workspaces, native folder selection, read-only directory/text reads, explicitly approved text writes, explicitly approved no-shell process launches, explicitly approved PowerShell launches, process cancellation, tool schemas, typed IPC and a settings panel.
- Not implemented yet: model tool-call loop, automatic tool-result handoff, concurrent tool scheduling, persistent audit records and OS-level sandboxing.
- Provider limitation: the OpenAI API-key channel is scheduled to connect Responses API tool calling in M0.2b. The pinned SIWC DevKit does not expose tools, so automatic tool calling remains disabled for the Plus channel.

