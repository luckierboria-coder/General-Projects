# 上游验证 / Upstream validation

[ChatGPT-MCp 0.3.3 · main · 1e31c64](https://github.com/haseebgb92/ChatGPT-MCp/tree/1e31c648c50f0cd135e2cc3164314fb4e2a61714) · MIT · Copyright (c) 2026 Advertpreneur

复制源码时保留版权及许可声明，并单独核对第三方组件。Retain the copyright and license notices when copying code and review third-party terms separately.

Electron 主进程 src/main.js 管理本地 MCP 服务 bundled/local-mcp/server.js 及 Chrome 工具。浏览器补丁要求 chrome-devtools-mcp 1.10.1。源码已导入 app。

The Electron main process manages the local MCP server and Chrome tools. The browser patch requires chrome-devtools-mcp 1.10.1. Source imported under app.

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

原始归档导入后更新生产依赖，含 Zod 4。npm audit --omit=dev 从 8 项降到 0。旧 Shell 黑名单不足以隔离任意命令，因此不代理。后续同步应在独立分支比较 git archive 与 app 并重跑 CI。
Production audit findings fell from eight to zero after dependency updates including Zod 4. Legacy shell filtering is insufficient for isolation. Compare new upstream archives against app on a separate branch and rerun CI.
