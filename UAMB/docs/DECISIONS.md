# 决策 / Decisions

先以 stdio 验证无密钥启动，避免开放端口。远程接入等待认证和会话隔离验证。保留上游服务以减少分叉。
Use stdio first to avoid network exposure. Gate remote access on authentication and session isolation. Reuse the upstream service to minimize divergence.
