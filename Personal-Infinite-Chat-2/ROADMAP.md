# PIC2 Roadmap — 简体中文

| 阶段 | 目标 | 验收 | 状态 |
|---|---|---|---|
| M0 | 审计 PIC1、SIWC、MCP SDK、Windows 安全并冻结架构 | 形成审计、Provider 可行性、安全和架构文档 | **完成** |
| M1 | 桌面基础、SQLite、Provider Adapter、MCP Host、Agent Runtime、权限骨架 | Mock Provider 通过结构化 function_call 调用测试 MCP Server，获得结果并完成最终回复 | **完成 — Windows CI 49490363431 / 后续分支 CI 49490968207** |
| M1.5 | SIWC Provider 适配：账号模型目录、GPT-6.2 Sol、推理强度 | 模型目录按账号动态发现；Low 默认及请求级覆盖；单元测试与 live SIWC 验证 | **代码已提交；CI 待验证；真实账号验证待用户授权** |\n| M2.0 | Windows 原生 Process Broker：AppContainer + Job Objects | MSVC 编译及 Windows 运行测试；授权目录 ACL、网络默认关闭、进程树终止、超时/取消通过 | **进行中：原生编译已通过；Broker CTest 的受限进程启动失败，需继续诊断** |
| M2.1 | 文件系统 MCP Server | 真实句柄路径验证；读写、Diff、删除审批；路径穿越/reparse point/敏感文件测试 | 计划 |
| M2.2 | Process/Developer MCP Servers：EXE、Node、Python、Git、.NET、CMake、独立 PowerShell | Windows 工具链 smoke tests、输出限制、环境隔离、取消与超时 | 计划 |
| M2.3 | MCP Host 生产接入与动态管理 UI | 生产 STDIO 只经 Broker；Server 生命周期、工具发现、日志、权限和故障恢复 | 计划 |
| M2.4 | 模型自主完成工作区分析 | 无人工复制文件；结构化工具调用审计；Mock 与真实 SIWC Live Validation 分开 | 计划 |
| M3 | 无限聊天上下文与历史引擎 | 同一聊天跨越多次压缩仍能调用早期信息，原文完整可检索 | 计划 |
| M4 | 独立长期记忆 | 跨聊天建立、检索、编辑、删除并追溯来源 | 计划 |
| M5 | 多账号、多模型、多聊天并发和完整 UI | 两个账号、多个聊天并发且数据/凭证隔离 | 计划 |
| M6 | 完整验收与发布 | Windows CI、安装/升级、集成、安全、并发、压缩、记忆和用户验收 | 计划 |

阶段验收不得以代码存在替代运行证据。M2 必须真实验证文件访问边界和进程隔离；M6 必须区分模拟 Provider、真实 SIWC 授权、真实模型调用和用户机器验收。MCP 生产子进程启动在 AppContainer Broker 验收前保持关闭。

---

# PIC2 Roadmap — English

| Stage | Goal | Acceptance | Status |
|---|---|---|---|
| M0 | Audit PIC1, SIWC, MCP SDK and Windows security; freeze architecture | Audit, Provider feasibility, security and architecture documents | **Complete** |
| M1 | Desktop foundation, SQLite, Provider Adapter, MCP Host, Agent Runtime and permission skeleton | Mock Provider uses a structured function_call to call a test MCP Server, receives its result and completes the turn | **Complete — Windows CI 49490363431 / follow-up branch CI 49490968207** |
| M1.5 | SIWC Provider: account model catalog, GPT-6.2 Sol and reasoning effort | Per-account model discovery; low default and per-request override; unit tests and live SIWC validation | **Code committed; CI pending; live account validation requires user authorization** |\n| M2.0 | Native Windows Process Broker: AppContainer + Job Objects | MSVC build and Windows runtime tests; authorized-folder ACLs, network disabled by default, process-tree termination, timeout/cancellation | **In progress: native compile passed; Broker CTest restricted-process launch failed and needs diagnosis** |
| M2.1 | Filesystem MCP Server | Handle-based final-path validation; read/write, diff, delete approvals; traversal/reparse-point/sensitive-file tests | Planned |
| M2.2 | Process/Developer MCP Servers: EXE, Node, Python, Git, .NET, CMake and separately approved PowerShell | Windows toolchain smoke tests, output limits, environment isolation, cancellation and timeout | Planned |
| M2.3 | Production MCP Host integration and dynamic management UI | Production STDIO only through Broker; lifecycle, discovery, logs, permissions and recovery | Planned |
| M2.4 | Model-driven workspace analysis | No manual file copying; structured tool-call audit; Mock and live SIWC validation kept separate | Planned |
| M3 | Infinite-chat context and history engine | One chat crosses multiple compaction points, still retrieves early information and preserves searchable originals | Planned |
| M4 | Independent long-term memory | Create, retrieve, edit, delete and trace memories across chats | Planned |
| M5 | Multi-account, multi-model, concurrent chats and complete UI | Two accounts and multiple concurrent chats remain isolated | Planned |
| M6 | Full acceptance and release | Windows CI, install/upgrade, integration, security, concurrency, compaction, memory and user acceptance | Planned |

Source-code presence is not runtime evidence. M2 must test actual filesystem boundaries and process isolation. M6 must distinguish mock Provider tests, live SIWC authorization, live model calls and acceptance on the user's machine. Production MCP child-process launch remains disabled until the AppContainer Broker passes acceptance.
