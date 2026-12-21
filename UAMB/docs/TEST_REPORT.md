# 结果 / Results

[Windows and Linux CI · 02f9084](https://github.com/luckierboria-coder/General-Projects/actions/runs/50720219657)

- npm run check — Linux 上游 43 项通过 / 43 Linux upstream tests passed.
- npm run test:gateway — Node 24，源码及构建产物各两组 / two cases each against source and bundle.
- SDK 无密钥启动、工具发现、中文文件、pwd 和 node_version 实际调用通过；拒绝越界、链接逃逸、命令拼接与额外参数。
- SDK launched without model credentials, discovered tools, read UTF-8 and executed fixed commands. Traversal, link escape, injected commands and extra arguments were denied.
- Linux 解压包独立复测通过 / Extracted Linux-tested ZIP passed outside the source tree.
- 未覆盖真实 AI 账号或安装升级 / Provider accounts and installer upgrades untested.

## 0.2.0 · 2ad6d45

Linux Node 24 · npm run test:gateway · 6/6。三项 stdio 测试使用独立解压产物，包括双服务并发和跨目录拒绝。三项内存测试验证能力缺失、断线重连和取消。
Three stdio tests used the extracted ZIP including parallel multi-root reads and traversal denial. Three SDK in-memory tests covered missing capabilities, reconnect and cancellation.

## 0.3.0 · 981c6ff

Node 24 Linux · npm run check 43/43 · npm run build:gateway · npm run test:gateway 8/8 twice.
解压复测时四项进程测试指向解压包，另四项直接验证源模块。验证两种 HTTP 传输读取、令牌权限、跨会话拒绝、删除与无效来源。未测真实平台、负载上限及长时间过期。
On the second run four process tests targeted the extracted gateway and four module tests used source. Covered both HTTP transports, scoped reads, cross-session denial, deletion and invalid origins. Provider integrations, saturation and long idle expiry remain unverified.
