# 结果 / Results

[Windows and Linux CI · 02f9084](https://github.com/luckierboria-coder/General-Projects/actions/runs/50720219657)

- npm run check — Linux 上游 43 项通过 / 43 Linux upstream tests passed.
- npm run test:gateway — Node 24，源码及构建产物各两组 / two cases each against source and bundle.
- SDK 无密钥启动、工具发现、中文文件、pwd 和 node_version 实际调用通过；拒绝越界、链接逃逸、命令拼接与额外参数。
- SDK launched without model credentials, discovered tools, read UTF-8 and executed fixed commands. Traversal, link escape, injected commands and extra arguments were denied.
- Linux 解压包独立复测通过 / Extracted Linux-tested ZIP passed outside the source tree.
- 未覆盖真实 AI 账号或安装升级 / Provider accounts and installer upgrades untested.
