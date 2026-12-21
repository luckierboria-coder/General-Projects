# 限制 / Limits

GitHub 403 阻止创建独立仓库。桌面打包缺少 vendor 运行时，尚无安装包。HTTP 仅限本机令牌认证，尚无 OAuth。参见 [安全边界](docs/SECURITY.md)。
GitHub denied fork and repository creation. Desktop installers require missing vendor assets. HTTP is loopback-only with bearer authentication. OAuth is pending.

模板仅支持尾部单参数。目录变更需要重连。尚无资源订阅、动态目录通知或完整 RFC 6570 支持。
Templates accept one trailing ID. Catalog changes require reconnection. Resource subscriptions, list notifications and full RFC 6570 expansion remain pending.
