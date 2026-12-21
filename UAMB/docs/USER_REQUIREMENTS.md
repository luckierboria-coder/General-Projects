# UAMB — Universal Agent MCP Bridge

## 一、项目目标

基于以下开源项目进行二次开发：

https://github.com/haseebgb92/ChatGPT-MCp

将原本面向 ChatGPT 的 MCP Bridge 改造成面向主流 AI 平台的通用 Agent MCP Bridge。

项目名称：Universal Agent MCP Bridge（UAMB）。

核心目标是让用户在现有 AI 网页版、桌面客户端及开发工具中直接调用本机 Agent 和 MCP 功能，无需自行搭建 AI 聊天界面，优先使用用户已有的 AI 账号及订阅。

本项目将作为 PIC2（Personal Infinite Chat 2）的潜在替代项目。

## 二、开发原则

1. 必须基于上游项目最新源码进行二次开发，而不是从零重写。
2. 所有模块优先参考、复用和扩展上游源码，保留已有成熟功能。
3. 继续使用原项目 Electron、Node.js、JavaScript/TypeScript 技术栈，除非有充分理由调整。
4. 保留上游 Git 关联、版权及许可证，建立后续上游同步机制。
5. 优先支持 Windows 10/11 x64，同时保留 Linux 支持。
6. 所有开发、测试、构建及版本管理通过 GitHub 进行。
7. 不将 OpenAI API Key 或其他模型 API Key 作为软件启动的必要条件。
8. 优先复用成熟开源实现，避免重复造轮子。
9. 提供简体中文及英文界面，中文为默认语言。
10. 必须实际修改源码、编译和测试，不得仅输出设计文档。

## 三、通用 MCP 核心

解除原项目对 OpenAI Secure MCP Tunnel 的强制依赖，将其改造成可插拔的通用 MCP Gateway，同时保留原有 OpenAI Tunnel 功能。

UAMB 必须同时具备 MCP Client 和 MCP Server 能力，并依据开发时最新稳定版 MCP 官方规范，实现完整协议功能。

包括：

- Stdio、Streamable HTTP，以及旧式 SSE 兼容。
- Tools、Resources、Resource Templates、Prompts。
- Sampling、Elicitation、Roots 等高级能力及正确代理。
- 协议版本协商、Capability Negotiation。
- Session、Progress、Cancellation、Logging、Notifications。
- MCP Server 注册、发现、启动、停止、更新及健康检查。
- 多 MCP Server 聚合、工具路由及命名空间隔离。
- OAuth、Token、客户端认证及权限管理。
- 连接恢复、异常处理及调用审计。
- 官方规范支持的其他必要功能。

高级能力应根据客户端实际支持情况进行协商，不得伪造支持。

支持本地及远程 MCP 接入，远程服务必须具有安全认证，不得直接暴露未经保护的本机服务。

## 四、主流 AI 平台适配

必须同时适配主流 AI 的网页版和桌面客户端，网页端适配属于核心功能，不得作为可有可无的附属功能。

第一优先级：

- ChatGPT Web / Desktop。
- Claude Web / Desktop。
- Gemini Web 及相关客户端。
- Codex Web / Desktop / CLI。
- Cursor。
- Antigravity。

第二优先级：

- Grok。
- DeepSeek。
- Qwen。
- Kimi。
- WorkBuddy。
- VS Code AI Agent。
- 其他主流 AI 及 MCP 客户端。

采用模块化 Provider Adapter 架构，每个平台具有独立适配器，支持后续热插拔及第三方扩展。

优先研究并实现官方 Native MCP、Remote MCP、Local MCP 接入方式。

特别要求研究 ChatGPT Plus 普通网页聊天及 Instant 模式调用本机工具的可行性，优先使用用户已有订阅，不依赖模型推理 API。

必须区分以下兼容状态：

- Native MCP。
- Remote MCP。
- Browser Bridge。
- UI Automation。
- Partial。
- Unsupported。
- Unverified。

不得将未经实测的平台标记为完全支持，也不得将浏览器自动化伪称为原生 MCP。

## 五、网页端 Browser Bridge

在原项目 Browser Companion 基础上开发通用 UAMB Browser Extension。

优先支持 Chrome、Edge 及其他 Chromium 浏览器。

采用 Manifest V3、Native Messaging、Content Scripts 和模块化网页适配器。

提供两种网页接入模式：

**模式 A：Native Web MCP**

对于官方支持 MCP 的 AI 网页端，直接通过官方接口接入 UAMB。

**模式 B：Browser Bridge**

对于不支持原生 MCP、但允许浏览器扩展交互的 AI 网页端，研究通过网页适配器完成结构化工具请求、本机执行、结果返回及后续交互。

必须支持：

- AI 平台及聊天会话识别。
- 工具请求解析与参数验证。
- 工具执行授权及结果返回。
- 多标签页、多账号及会话隔离。
- 页面刷新恢复、超时、取消及异常处理。
- 用户手动接管。
- 网页结构变化检测。
- 适配器独立更新。

Browser Bridge 不得绕过平台权限、提取会话凭据、调用未经授权的私有接口或规避平台限制。

对于无法安全、合法、稳定接入的平台，应明确记录限制。

## 六、本机 Agent Runtime

优先复用原项目 Local MCP Server、Chrome DevTools MCP、Browser Companion 和现有权限管理机制，并扩展以下功能：

### Filesystem

文件读取、写入、删除、移动、复制、搜索、目录管理、Diff、Patch、原子写入及备份恢复。

### Terminal

支持 PowerShell、CMD、Bash，以及本机已安装的 Node.js、Python、Git、npm、.NET、MSBuild、CMake 等开发工具。

### Persistent Terminal

支持持久化终端、后台进程、长时间运行任务、实时输出、任务取消、进程管理及异常恢复。

### Browser Agent

保留并增强 Chrome DevTools MCP，包括网页导航、DOM 读取、点击、输入、截图、网络检查、标签页管理及手动接管。

### Development Agent

支持本机源码修改、Git 管理、编译、测试、打包及其他开发任务。

### Task Manager

支持持久化任务、Task ID、进度记录、任务恢复、任务调度及定时任务。

长期任务不得依赖单次 MCP 请求持续保持连接。

## 七、MCP 与 Skills 管理

建立统一管理界面，支持第三方 MCP Server 和 Agent Skills 的：

- 安装、配置、更新、卸载。
- 启动、停止及连接测试。
- 工具发现及权限设置。
- 版本管理、日志及运行状态。
- Agent 与 Skills/MCP 的绑定。
- npm、npx、Python、uv、本地程序及远程 MCP 接入。

必须区分 Skill 指令文件、可执行脚本和 MCP Server。

第三方代码及脚本不得未经授权自动执行。

## 八、继承 PIC2 核心功能

UAMB 应继承 PIC2 的主要开发目标：

1. 无限持久化聊天。
2. 自动上下文压缩。
3. 跨聊天、跨平台长期记忆。
4. 原生 Agent 工具调用及 MCP 支持。
5. 多聊天、多 Agent 并发及独立账号管理。

建议采用 SQLite 建立本地持久化数据库，保存聊天记录、项目资料、用户偏好、任务状态、历史决策及记忆索引。

支持摘要、上下文检索、会话续接、数据导入导出及删除。

无限聊天是指通过持久化、压缩和会话续接实现逻辑上的无限连续聊天，而不是突破模型实际上下文窗口。

具体功能应根据各 AI 平台开放能力实现，不能假设所有平台均允许自动获取完整聊天历史。

## 九、安全与多 Agent 隔离

支持多个 AI 平台、客户端、账号及会话同时连接 UAMB。

每个连接必须具有独立身份、权限、任务状态及工具调用记录。

实现：

- 最小权限原则。
- 文件目录授权。
- Shell 权限控制。
- 高风险操作审批。
- 文件及共享资源并发锁。
- 浏览器标签页隔离。
- 客户端认证。
- 凭据加密存储。
- 操作日志与安全审计。
- Prompt Injection 防护。
- Path Traversal、Symlink/Junction 越界防护。
- Command Injection、SSRF、重放攻击防护。
- 第三方依赖安全检查。

特别注意：原项目的 Shell 命令黑名单不是完整沙箱，必须改进实际执行隔离能力。

默认不得开启 Full Shell、授权整个磁盘或暴露公网服务。

## 十、桌面程序与安装体验

继续使用原项目 Electron 界面及安装体系，保留并扩展已有功能。

统一管理：

- AI Providers。
- Web/Desktop Adapters。
- MCP Servers。
- Agent Runtime。
- Skills。
- Memory。
- Tasks。
- Security。
- Logs。
- Settings。

支持托盘运行、开机启动、一键启动/停止、服务自动恢复、健康检查及自动更新。

普通 Windows 用户应能通过安装程序完成部署，无需单独安装项目所依赖的 Node.js、MCP SDK 等运行环境。

## 十一、开发路线

| 阶段 | 开发目标 |
|---|---|
| M0 | 上游源码审计、Fork、工程初始化及 CI |
| M1 | 通用 MCP Gateway、完整 MCP 协议及解除 OpenAI 强制依赖 |
| M2 | 通用浏览器扩展及 Browser Bridge |
| M3 | ChatGPT Web/Desktop 适配 |
| M4 | Claude Web/Desktop 适配 |
| M5 | Gemini Web 及相关客户端适配 |
| M6 | Codex、Cursor、Antigravity 等开发工具适配 |
| M7 | 第三方 MCP Manager 与 Skills Manager |
| M8 | 持久化 Agent Runtime、终端及任务系统 |
| M9 | 长期记忆、无限聊天及上下文压缩 |
| M10 | 多 Agent 并发、多账号及权限隔离 |
| M11 | Grok、DeepSeek、Qwen、Kimi、WorkBuddy 等平台适配 |
| M12 | 安全审计、性能优化、安装包及正式发行 |

每个里程碑必须具有明确的功能范围、测试项目及验收条件。

允许在不破坏核心架构的情况下并行开发独立模块。

## 十二、多 Agent 协作与开发交接

本项目将由多个 AI Agent 共同参与开发。

GitHub 仓库必须作为项目唯一可信的工程状态来源（Single Source of Truth）。

不得依赖某个 Agent 的聊天记录、临时上下文或个人记忆维持开发连续性。

必须维护以下文件：

| 文件 | 内容 |
|---|---|
| AGENTS.md | Agent 开发规范及接手指南 |
| ROADMAP.md | 完整开发路线及验收标准 |
| PROGRESS.md | 当前开发进度及下一步计划 |
| HANDOFF.md | Agent 交接说明 |
| TASKS.md | 任务编号、负责人、依赖及状态 |
| CHANGELOG.md | 版本及功能变更 |
| KNOWN_ISSUES.md | 已知问题及技术债务 |
| docs/ARCHITECTURE.md | 系统架构 |
| docs/DECISIONS.md | 技术决策及原因 |
| docs/USER_REQUIREMENTS.md | 用户需求及已批准事项 |
| docs/DEVELOPMENT_NOTES.md | 所有开发注意事项及失败经验 |
| docs/COMPATIBILITY_MATRIX.md | AI 平台及 MCP 兼容性 |
| docs/UPSTREAM_AUDIT.md | 上游源码审计及复用情况 |
| docs/SECURITY.md | 安全规范及风险 |
| docs/TEST_REPORT.md | 测试结果 |
| docs/BUILD_GUIDE.md | 编译及构建指南 |
| docs/devlogs/ | 每次开发的独立历史记录 |

每个 Agent 接手前必须读取上述相关文档、最新 Commit、Pull Request 和 CI 状态，确认任务是否已被其他 Agent 领取。

多 Agent 并行开发必须使用独立任务编号、开发分支或 Git Worktree，避免重复开发和代码冲突。

每次开发、暂停或交接前必须记录：

- Agent 标识、日期、任务编号及里程碑。
- 本次开发目标、实际改动及涉及文件。
- 起始和最新 Commit SHA。
- 技术决策及原因。
- 编译结果、测试命令及测试结果。
- 已知问题、安全风险及兼容性限制。
- 所有开发注意事项及失败方案。
- 未完成任务、阻断事项及下一步计划。

历史开发记录不得随意删除或覆盖。

用户已批准的需求和技术决策不得被其他 Agent 擅自推翻。

每次开发必须完成：

**读取项目状态 → 领取任务 → 实施开发 → 编译测试 → 更新文档 → Git Commit → 推送 GitHub → 完成交接。**

禁止强制覆盖其他 Agent 的提交，禁止未经测试直接合并实验性代码。

最终必须确保任何未参与过本项目的新 Agent，仅通过读取 GitHub 仓库即可无缝接手开发。

## 十三、测试及交付要求

必须通过真实测试验证：

- MCP 协议完整性。
- 本机文件及终端调用。
- 第三方 MCP Server 接入。
- 浏览器扩展与本机通信。
- AI 网页端及桌面客户端适配。
- 多 Agent 并发及权限隔离。
- 长期任务及异常恢复。
- 安全防护。
- Windows/Linux 安装、升级及回归测试。

不得将未测试、无法编译或仅完成设计的功能标记为完成。

通过 GitHub Actions 自动执行测试、构建及发行。

最终交付：

- 完整项目源码。
- Windows x64 EXE 安装程序。
- Linux DEB / AppImage。
- Chrome/Edge 浏览器扩展。
- 完整开发及使用文档。
- 测试报告及安全审计报告。
- GitHub Releases 及 SHA-256 校验文件。

## 十四、立即执行

现在开始实际开发，不要仅复述需求。

首先克隆上游项目最新源码，记录版本及 Commit SHA，完成源码、许可证、依赖、安全及现有功能审计。

建立独立 UAMB 仓库及开发分支，初始化多 Agent 协作所需的全部工程文档。

优先实施 M0 和 M1。

**第一项关键验收：在不配置 OpenAI API Key 的情况下，UAMB 能够独立启动，并通过标准 MCP Client 实际调用本机文件及终端功能。**

完成后进行编译、测试、修复、GitHub 提交及开发交接记录，再按照 ROADMAP.md 继续推进。

对于需要用户登录、OAuth 授权或真实设备验证的事项，明确记录阻断原因，其余可执行工作继续推进。

最终将 ChatGPT-MCp 改造成一个完整、通用、安全、可扩展、支持主流 AI 网页版及桌面客户端，并能够由多个 Agent 持续协作开发的 Universal Agent MCP Bridge。