# 安全边界 / Security boundary

仅授权可信项目目录。目录内所有文件均可能被读取。禁止选择包含密钥、硬链接或不可信写入者的目录。路径检查与打开之间仍存在竞态。只读限制适用于网关，不能推断旧版桌面服务同样受限。
Use trusted, non-sensitive folders only. All files beneath the root are readable. Avoid hard links and concurrent untrusted writers. Path checks and opens are not atomic. The gateway policy does not cover legacy desktop services.

Terminal diagnostics require --terminal. No shell interpreter, free-form arguments or inherited command environment. This is not OS sandboxing.

默认所有挂载对同一客户端可见。命名空间仅分流，不隔离账号。
By default all mounts share one client principal. Namespaces route requests and provide no account isolation.

HTTP 仅绑定 127.0.0.1。检查 Host、Origin 和每个请求的 Bearer 凭据。每个会话绑定令牌，权限在注册工具时应用。令牌泄漏者可重用令牌。无 TLS、OAuth 或防重放保证，严禁公网转发。目录之间不可嵌套或通过链接共享敏感文件。
HTTP binds to 127.0.0.1. Host, Origin and bearer credentials are checked on each request. Sessions are token-bound. Grants filter tool registration. Stolen bearer tokens are reusable. No TLS, OAuth or replay protection. Do not forward ports. Keep roots disjoint and avoid linked sensitive files.
