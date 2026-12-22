# 里程碑验收 / Acceptance gates

[2026-12-22 路线复审 / Current review](docs/WEB_ROADMAP_REVIEW.md)

按用户最新优先级，M2 通用网页接入是当前交付重点。M0/M1 未通过项继续跟踪，优先解决阻碍网页使用的依赖。下列编号为验收范围。
Prioritize generic web access under M2. Keep M0/M1 gaps visible and address dependencies blocking web use.

- M0 独立 Fork、上游审计及两平台 CI / Verify upstream lineage, audit and both CI targets.
- M1 无密钥调用文件和终端，协议协商与代理 / Test no-key tools, transports, authentication, cancellation and feature negotiation against official clients.
- M2 通用网页扩展 / Verify cross-site MV3 selection, approval, result return, tab and account isolation, recovery and manual takeover.
- M3 ChatGPT Web/Desktop / Verify account eligibility and record Instant limitations.
- M4 Claude Web/Desktop / Verify authorized round trips separately.
- M5 Gemini / Verify each supported client and report gaps.
- M6 开发工具 / Test Codex, Cursor and Antigravity separately.
- M7 MCP 与技能 / Test approved install, discovery, update and rollback.
- M8 持久任务 / Verify process cancellation and restart recovery.
- M9 长期记忆 / Test session continuation, export and deletion.
- M10 并发隔离 / Test cross-account denial and file locking.
- M11 其他平台 / Record per-platform evidence for Grok, DeepSeek, Qwen, Kimi and WorkBuddy.
- M12 发行 / Audit permissions and performance, verify clean installs, upgrades and release checksums on Windows and Linux.

[完整范围 / Full scope](docs/USER_REQUIREMENTS.md)

[UAMB-R01 · 0.8.0 阶段审核及后续复审模板 / Stage review and checklist](docs/ROADMAP_REVIEW.md) · M0/M1 部分完成 / partial.
