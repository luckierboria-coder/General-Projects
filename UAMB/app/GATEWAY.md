# UAMB 0.3.0 · local gateway preview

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

在 args 末尾添加 "--mount", "docs", "/absolute/docs" 以启用 docs_read_file。最多八个目录（含 local）。名称以小写字母开头，最多 24 个小写字母、数字或下划线。默认情况下所有目录对同一个客户端可见。请勿将不同信任域的项目放在一起。终端诊断只使用主目录。

Append "--mount", "docs", "/absolute/docs" to args to enable docs_read_file. Up to eight roots including local. Names must match [a-z][a-z0-9_]{0,23}. By default all tools are visible to the same client. Keep separate trust domains in separate processes. Diagnostics run only in the primary directory.

## 本机 HTTP / Loopback HTTP

默认 stdio 不监听端口。仅在需要时添加 --http 8787。为每个客户端生成独立令牌，保存在密码管理器中，不要提交令牌、放入 URL 或开启公网转发。
Stdio opens no port. Use --http 8787 only when needed. Generate a separate token per client and store it privately. Never commit tokens, include them in URLs or forward the port.

Generate one token locally / 本机生成一个令牌

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

设置进程环境变量 UAMB_TOKENS 为生成的 64 位小写十六进制字符串。示例 / Set UAMB_TOKENS in the process environment to that 64-character lowercase hex string. Example launch

```sh
node gateway.mjs /absolute/project --mount docs /absolute/docs --http 8787
```

- Streamable HTTP · http://127.0.0.1:8787/mcp
- Legacy SSE · http://127.0.0.1:8787/sse
- 每次请求（包括 SSE 消息 POST）都发送 / Send on every request including SSE message POSTs: Authorization: Bearer <token>

多个令牌按逗号分隔，必须按相同顺序设置 UAMB_SCOPES。例：local;docs 仅允许第一个令牌读取主目录，第二个读取 docs。每组内用逗号分隔。@terminal 需要同时启用 --terminal，诊断针对主目录。单令牌省略权限配置时获得全部命令行授权。父目录授权包含子目录，请使用互不重叠的目录。轮换令牌需重启服务。
For comma-separated tokens, set UAMB_SCOPES in matching order. With local;docs the first token reads only local and the second only docs. Separate grants within a group by commas. @terminal also requires --terminal and runs diagnostics in local. A single token defaults to all CLI grants. Use non-overlapping roots because parent access includes descendants. Restart to rotate credentials.

限制 / Limits: 16 tokens, 8 sessions per token, 32 total, 256 KiB JSON, 15 minutes between requests. Reinitialize expired sessions. No OAuth or external network access.
