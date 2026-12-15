# PIC2 Roadmap — 简体中文

| 阶段 | 目标 | 验收 | 状态 |
|---|---|---|---|
| M0 | 审计 PIC1、SIWC、MCP SDK、Windows 安全并冻结架构 | 形成审计、Provider 可行性、安全和架构文档 | **完成** |
| M1 | 桌面基础、SQLite、Provider Adapter、MCP Host、Agent Runtime、权限骨架 | Mock Provider 通过结构化 function_call 调用测试 MCP Server，获得结果并完成最终回复 | **进行中** |
| M2 | 真正本机 Agent：文件系统、命令执行、Git、PowerShell、进程管理和 Windows 隔离 | 模型自主完成真实工作区分析；无人工复制；AppContainer/Job Object 安全测试通过 | 计划 |
| M3 | 无限聊天上下文与历史引擎 | 同一聊天跨越多次压缩仍能调用早期信息，原文完整可检索 | 计划 |
| M4 | 独立长期记忆 | 跨聊天建立、检索、编辑、删除并追溯来源 | 计划 |
| M5 | 多账号、多模型、多聊天并发和完整 UI | 两个账号、多个聊天并发且数据/凭证隔离 | 计划 |
| M6 | 完整验收与发布 | Windows CI、安装/升级、集成、安全、并发、压缩、记忆和用户验收 | 计划 |

阶段验收不得以代码存在替代运行证据。M2 必须真实验证文件访问边界和进程隔离；M6 必须区分模拟 Provider、真实 SIWC 授权、真实模型调用和用户机器验收。

---

# PIC2 Roadmap — English

| Stage | Goal | Acceptance | Status |
|---|---|---|---|
| M0 | Audit PIC1, SIWC, MCP SDK and Windows security; freeze architecture | Audit, Provider feasibility, security and architecture documents | **Complete** |
| M1 | Desktop foundation, SQLite, Provider Adapter, MCP Host, Agent Runtime and permission skeleton | Mock Provider uses a structured function_call to call a test MCP Server, receives its result and completes the turn | **Complete — CI 49490363431** |
| M2 | Real local Agent: filesystem, command execution, Git, PowerShell, process management and Windows isolation | Model analyzes a real workspace without manual copying; AppContainer/Job Object security tests pass | Planned |
| M3 | Infinite-chat context and history engine | One chat crosses multiple compaction points, still retrieves early information and preserves searchable originals | Planned |
| M4 | Independent long-term memory | Create, retrieve, edit, delete and trace memories across chats | Planned |
| M5 | Multi-account, multi-model, concurrent chats and complete UI | Two accounts and multiple concurrent chats remain isolated | Planned |
| M6 | Full acceptance and release | Windows CI, install/upgrade, integration, security, concurrency, compaction, memory and user acceptance | Planned |

Source-code presence is not runtime evidence. M2 must test actual filesystem boundaries and process isolation. M6 must distinguish mock Provider tests, live SIWC authorization, live model calls and acceptance on the user's machine.
