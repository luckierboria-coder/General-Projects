# Local Agent — 简体中文

## 如何使用

1. 在连接设置的「本地执行代理」中，通过系统目录选择器授权一个项目目录。
2. 在聊天中选择该工作区和 ChatGPT Plus 模型，输入任务并点击「提议本机操作」。
3. 查看模型显示的单次操作。点击「执行所示操作」。写文件、启动程序和 PowerShell 每次都会再显示系统确认框。查看结果后，可选择「发送已审阅结果」，让当前聊天继续。普通聊天无需选择工作区。
4. 例如在临时项目目录要求「列出当前目录，再读取 README.md」。每一步分别查看提议与结果，拒绝任何不符合预期的命令。编译任务可提议在已授权 CMake 项目里运行 `cmake --build build`，实际可用的工具链取决于设备安装。

## 架构与权限

- PIC 通过固定版本的官方 SIWC DevKit 请求 ChatGPT Plus。其公开流式接口接收文本指令与消息，返回文本增量和最终文本。该版本没有结构化工具请求或结果字段。
- 本地提议通道只识别用户主动启用后、完整助理回复中的一个 `pic-local-tool` JSON 代码块。主进程校验字段，把提议绑定到发出请求的聊天及其授权工作区。普通消息、未完成的流和过期提议均不能发起操作。
- 本机执行结果进入同一聊天的本机记录。点击发送并确认后，当前 ChatGPT 会话收到屏幕上可见的最多 2,400 字符结果；普通历史组装和检索排除本机工具结果。待执行提议和待发送状态仅在应用运行期间有效。
- 文件工具使用授权目录的相对路径，检查路径范围、链接及常见凭证路径。文件预览最多 2,000 字符，原提议可在聊天中查看。原子提交前再次检查目标。文件名过滤无法识别任意文件内容中的秘密，用户应审阅将要发送的文本。
- 程序使用参数数组且不启用 shell。Windows PowerShell 使用系统路径。执行前显示工作目录与命令，启动时传递有限的环境变量。子进程拥有当前 Windows 用户权限，没有 OS 级沙箱，可访问工作区之外的资源。超时和取消会尽力结束进程树，不能保证终止已经脱离的程序。已完成的文件写入无法通过取消撤回。
- 原生结构化工具事件仍需上游提供受支持的接口。当前验收覆盖语法、审批、结果提交与隔离；真实 Plus 模型遵守提议格式的情况需用户验证。

---

# Local Agent — English

## Use

1. In Connections, use the Local Agent system picker to authorize a project folder.
2. In chat, select that workspace and a ChatGPT Plus model. Enter the task and click Propose local action.
3. Review the one proposed action and choose Run shown action. File writes, process launches and PowerShell each require an additional native confirmation. Review the result, then choose Send reviewed result to continue the same conversation. Ordinary chat requires no workspace.
4. For example, in a disposable project folder ask PIC to list its contents and then read README.md. Review each proposal and result separately, and reject unexpected commands. For a build, ask PIC to propose `cmake --build build` in an authorized CMake project; this requires the toolchain to be installed on the device.

## Architecture and permissions

- PIC accesses ChatGPT Plus through the pinned official SIWC DevKit. Its public streaming interface accepts text instructions and messages, and returns text deltas and final text. This revision has no structured tool request or result fields.
- Local proposal mode accepts one `pic-local-tool` JSON code block in a complete assistant message after the user turns the mode on. The main process checks the fields and binds the proposal to its originating chat and authorized workspace. Ordinary messages, incomplete streams and stale proposals cannot launch actions.
- Results are logged locally in the same conversation. After the user clicks send and confirms, the current ChatGPT conversation receives up to 2,400 characters of visible output. Ordinary history assembly and retrieval exclude local tool results. Pending proposals and unsent results are actionable only during the current app run.
- File tools use relative paths in authorized folders and check containment, links and common credential paths. The native file preview shows up to 2,000 characters. The full proposal is visible in chat. The target is rechecked before atomic commit. Filename checks cannot identify secrets embedded in arbitrary files. Review any text before sharing it.
- Programs start with an argument array and the shell disabled. Windows PowerShell uses its system path. PIC previews the command and working directory and supplies a limited environment. Processes run with the Windows user's privileges without an OS sandbox and can access resources outside the workspace. Timeout and cancellation attempt to stop the process tree. Detached processes may survive, and cancellation cannot undo an already committed file write.
- Native structured tool events require a supported upstream interface. Acceptance covers syntax, approval, result submission and isolation. The user can verify whether a live Plus model follows the proposal format.
