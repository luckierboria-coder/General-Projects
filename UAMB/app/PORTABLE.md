# UAMB Local 0.7 · 本地桌面预览 / Desktop preview


自动任务请先读《中文使用说明.md》。授权后在对话页按 Alt+Shift+U。For automatic tasks approve in the desktop dashboard, then press Alt+Shift+U on the exact chat page. The instructions below cover manual sharing.
Windows 或 Linux x64。解压到可信的固定目录，保留所有文件。Windows 双击 UAMB.exe。Linux 在桌面环境运行 ./UAMB。内含 Node.js 24 和 Electron，无需 npm。未签名，请核对 SHA-256 并遵守设备策略。Linux 若缺少系统图形库或 Chromium 沙箱支持，请先修复系统环境。
Extract the entire archive to a stable, trusted folder on Windows or Linux x64. Start UAMB.exe or ./UAMB in a desktop session. Includes Electron and Node 24. No npm needed. Unsigned preview. Check SHA-256 and respect device policy. Linux requires desktop libraries and Chromium sandbox support.

1. 展开网页扩展，选择浏览器，核对路径并注册本机通信。打开扩展目录，按 WEB.md 手动加载并检查连接。Select the browser, confirm registration, open the folder and follow WEB.md to load the extension and test the connection.
2. “体验”仅查询本机 Node 版本。使用外部工具时，选择“仅共享工具”，审核注册表和工具权限。令牌仅输入扩展弹窗。Demo checks the local Node version. For external tools select Share tools only and review the registry. Enter tokens only in the popup.
3. 关闭窗口会停止共享。移动程序后重新注册。不同副本共用本机启动脚本。Closing the window stops sharing. Register again after moving. Copies share a native launcher.

预览版仅包含本地网关、工具授权与网页接入。未包含隧道、远程管理和自动更新。应用配置由系统用户目录保存。使用 --check-install 可检查启动与注册读取，无需写入浏览器配置。
Local gateway, tool approvals and web setup only. No tunnels, remote management or automatic updates. App data uses the system user profile. Use --check-install for a launch and read-only registration check.
