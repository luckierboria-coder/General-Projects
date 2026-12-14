# m3u8-finder — Agent 导航

本项目是独立 Windows HLS 资源发现与下载 GUI，不与其他项目共享运行时。
- 入口：`m3u8_finder.py`；依赖：`requirements.txt`；安装与启动：`install.bat`、`run.bat`。
- 测试：在本目录运行 `python -m unittest -v test_m3u8_finder.py`。
- 阅读 README.md 和实际代码后再修改；目前未发现独立 GitHub Actions 工作流，不将存在测试文件视为测试通过。
- 只处理用户有权访问的资源，不绕过 DRM、付费墙、授权或访问控制；不提交真实签名 URL、Cookie、凭据、下载内容或代理配置。
- 后续修改需记录变更、验证证据、已知限制及下一步。
