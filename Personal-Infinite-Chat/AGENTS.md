# Agent 指南 — 简体中文

先读仓库 PROJECT-MANAGEMENT.md、AGENTS.md、本目录 README.md、ROADMAP.md、PROGRESS.md。权威位置 General-Projects/main/Personal-Infinite-Chat/。仅修改本项目及必要索引/CI。

用户确认：完整历史、自动延续、全历史检索；各自 Plus 账号、多对话并发；A 优先、B 保留；不要求无限调用。技术栈为暂定工程决策。

SIWC 仅用于本应用内经用户授权的功能；通过官方 OAuth 流程及公开 Responses API。令牌只存在用户控制的本地安全存储，不能进入渲染进程、日志、同步服务或仓库。不采集密码/Cookie，不做通用订阅 API 转发、额度池或自动换账号/付费回退。背景模型调用须明确同意。按账号发现模型与能力，不假定网页端完全等价。B 若为托管产品，须先核实官方资格和授权；不得集中保管 Plus 凭证或代他人请求。

数据必须按用户、账号配置和对话隔离；同一对话的写入有序；独立聊天可并发。长期记忆须附原消息来源和版本状态，压缩不得删除原始历史；用户主动删除及备份恢复另有明确操作。跨聊天记忆由用户控制。不得提交私人聊天数据。

测试须区分离线、CI、真实账号验证、用户验收。未获真实授权不可声称 SIWC 成功。每轮更新双语 PROGRESS。

---

# Agent guide — English

Read the repository PROJECT-MANAGEMENT.md and AGENTS.md, then this project's README.md, ROADMAP.md and PROGRESS.md. Canonical path: General-Projects/main/Personal-Infinite-Chat/. Limit edits to this project and necessary index/CI changes.

Confirmed requirements: complete history, automatic continuation, full-history retrieval; individual Plus accounts and concurrent chats; A first, B retained; no unlimited inference requirement. The stack is a provisional engineering decision.

Use SIWC only for authorized in-app features via the official OAuth flow and public Responses API. Tokens stay in user-controlled local protected storage, never in the renderer, logs, sync service or repository. No passwords/cookies, general-purpose subscription API proxy, quota pools, automatic account rotation or paid fallback. Obtain express consent for background inference. Discover models and capabilities per account; do not assume parity with web ChatGPT. A hosted B product requires verification of official eligibility and authorization first; never centrally store Plus credentials or make requests for other users.

Isolate data by user, account profile and conversation; order writes within a conversation and allow independent conversations to run concurrently. Long-term memories require source-message provenance and revision status; compaction must not delete raw history. User-directed deletion and backup recovery are explicit operations. Cross-chat memory is user-controlled. Never commit private chat data.

Distinguish offline tests, CI, live-account verification and user acceptance. Never claim SIWC works without live authorization and verification. Update bilingual PROGRESS each round.
