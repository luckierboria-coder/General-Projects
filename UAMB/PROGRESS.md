# 上游验证 / Upstream validation

[ChatGPT-MCp 0.3.3 · main · 1e31c64](https://github.com/haseebgb92/ChatGPT-MCp/tree/1e31c648c50f0cd135e2cc3164314fb4e2a61714) · MIT · Copyright (c) 2026 Advertpreneur

复制源码时保留版权及许可声明，并单独核对第三方组件。Retain the copyright and license notices when copying code and review third-party terms separately.

Electron 主进程 src/main.js 管理本地 MCP 服务 bundled/local-mcp/server.js 及 Chrome 工具。浏览器补丁要求 chrome-devtools-mcp 1.10.1。完整改造需求待补充，尚未导入源码。

The Electron main process manages the local MCP server and Chrome tools. The browser patch requires chrome-devtools-mcp 1.10.1. The full change request is pending. No upstream source has been imported.

## 独立复现 / Reproduce in a separate checkout

```sh
git clone https://github.com/haseebgb92/ChatGPT-MCp.git
cd ChatGPT-MCp
git checkout --detach 1e31c648c50f0cd135e2cc3164314fb4e2a61714
npm ci --ignore-scripts
npm run check
node scripts/check-runtime-assets.js linux
node scripts/check-runtime-assets.js win
```

Linux · Node.js 24.22.3 · npm run check 通过 43 项，失败 0 项。两个平台的打包预检均因缺少 vendor/tunnel-client 下对应程序而停止。打包还需 Node 和 cloudflared。未验证桌面实机或真实隧道。

43 checks passed, 0 failed. Both packaging preflights stopped at the missing tunnel-client binary. Packaging also requires Node and cloudflared assets. Desktop and live tunnel operation remain untested.
