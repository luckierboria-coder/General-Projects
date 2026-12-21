# UAMB 0.2.0 · stdio preview

需要 Node.js 24。解压后保留全部目录。将下列命令及参数分别填入 MCP 客户端，替换为实际绝对路径。仅选择可信、无敏感信息的项目目录。删除 --terminal 可关闭诊断命令。无需 API Key。不要在终端等待聊天提示，标准输入输出专用于 MCP。

Use Node.js 24. Extract the whole package and replace both paths below. Configure your MCP client to launch this process directly. Only grant a trusted project directory without secrets. Omit --terminal to disable diagnostics. No API key is required. Standard I/O carries protocol messages only.

```json
{
  "mcpServers": {
    "uamb": {
      "command": "node",
      "args": ["/absolute/path/gateway.mjs", "/absolute/path/project", "--terminal"]
    }
  }
}
```

Windows example / Windows 示例: ["C:/UAMB/gateway.mjs", "C:/Projects/demo", "--terminal"]

- local_read_file {"path":"README.md"} — UTF-8，只读 / read only, 512000 bytes
- local_terminal {"command":"pwd"} — 工作目录 / working directory
- local_terminal {"command":"node_version"} — Node 版本 / Node version

不含桌面安装程序或任意命令执行。不要允许不可信进程并发修改授权目录或其父目录。
No desktop installer or arbitrary commands. Do not allow untrusted concurrent edits of the authorized directory or its ancestors.

## 多目录 / Multiple projects

在 args 末尾添加 "--mount", "docs", "/absolute/docs" 以启用 docs_read_file。最多八个目录（含 local）。名称以小写字母开头，最多 24 个小写字母、数字或下划线。所有目录对同一个客户端可见。请勿将不同信任域的项目放在一起。终端诊断只使用主目录。

Append "--mount", "docs", "/absolute/docs" to args to enable docs_read_file. Up to eight roots including local. Names must match [a-z][a-z0-9_]{0,23}. All tools are visible to the same client. Keep separate trust domains in separate processes. Diagnostics run only in the primary directory.
