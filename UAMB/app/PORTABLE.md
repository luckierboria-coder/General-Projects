# UAMB 0.8.2 · MCP Bridge

解压后运行 UAMB.exe 或 UAMB。主界面使用上游 MCP Bridge 控制台，侧栏「AI 接入」集中管理其他连接。详见中文使用说明。关闭窗口会最小化，请使用托盘退出。外部客户端启动的服务需在客户端停止。未签名预览版，更新请从 UAMB GitHub 获取。
Extract and run UAMB.exe or UAMB. The upstream console is the default. Open AI 接入 for additional client profiles and optional web automation. Closing minimizes the application. Quit via the tray. Clients manage their own stdio children. Unsigned preview. Use UAMB GitHub builds for updates.

- ChatGPT Tunnel: configure OpenAI credentials and distinct tunnel IDs in Settings, then start services in Connections. Requires compatible account and connector access.
- Native local MCP: save folders and review write and shell permissions. Copy Local or Chrome JSON only into a trusted client's MCP settings. Reissue the profile after changing permissions or moving the application.
- Browser automation: the UAMB web extension supports compatible page layouts. It is separate from Browser Companion, which manages browser targets for the upstream Chrome tools. No claim of universal website compatibility.

The packaged check (--check-install) opens the upstream dashboard and AI tab without starting tunnels. Build with Node 24, npm, Git and Go 1.27+ via npm ci --ignore-scripts, node node_modules/electron/install.js and npm run build:portable in a fresh checkout.
