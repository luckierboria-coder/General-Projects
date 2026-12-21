@echo off
setlocal DisableDelayedExpansion
set "AP_COMPANION_CONTROL_DIR=%APPDATA%\chatgpt-mcp-bridge\browser-companion"
"%~dp0..\..\..\node-runtime\node.exe" "%~dp0native-host.mjs" "%~1"
exit /b %errorlevel%
