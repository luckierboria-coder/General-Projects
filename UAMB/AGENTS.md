# UAMB

先读 [仓库规范](../PROJECT-MANAGEMENT.md)、README.md、ROADMAP.md 和 PROGRESS.md。修改限于 UAMB 及相关导航。取得完整需求并核实上游许可后再引入源码。提交前检查文档链接并运行 `git diff --cached --check`。

Read the repository policy and local README, roadmap and progress first. Limit changes to UAMB and its navigation. Confirm requirements and upstream licensing before importing code. Check links and run `git diff --cached --check` before committing.

先检查 PR #11、CI、TASKS.md、HANDOFF.md、docs/USER_REQUIREMENTS.md 和 docs/devlogs。按 docs/BUILD_GUIDE.md 复测。
Review PR #11, CI, ownership, handoff, requirements and development logs. Follow docs/BUILD_GUIDE.md to verify.

每阶段开始和交付前，按 [路线审查](docs/ROADMAP_REVIEW.md) 对照原始需求、路线和上游源码。在开发日志记录版本差异、真实入口验证、偏离与纠偏。分清继承、新增、模拟测试和真实客户端验收。
At stage start and before delivery, compare requirements, roadmap and upstream code. Use the review template in the devlog. Distinguish inherited behavior, new work, fixtures and verified clients.
