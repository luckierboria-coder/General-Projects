# 限制 / Limits

GitHub 403 阻止创建独立仓库。桌面打包缺少 vendor 运行时，尚无安装包。HTTP 仅限本机令牌认证，尚无 OAuth。参见 [安全边界](docs/SECURITY.md)。
GitHub denied fork and repository creation. Desktop installers require missing vendor assets. HTTP is loopback-only with bearer authentication. OAuth is pending.

模板只支持尾部单参数。订阅仅转发精确匹配的 URI。没有历史事件回放，跨客户端会话需要重新订阅。注册表修改需重启。不发送变化通知的服务需要重新连接才能更新。
Templates accept one trailing ID. Updates require exact URI matches. There is no history replay or persistence across client sessions. Restart after registry changes. Reconnect to refresh peers without tool notifications.

进度不持久化，缓冲、过载或断线可能丢失中间更新。取消需下游配合。长任务与持久队列尚待实现。
Progress is transient. Buffering, overload or disconnects may omit updates. Cancellation requires peer cooperation. Durable tasks are pending.

D01 · 本地一次并发 SSE 回归漏收最后的进度 2/2。三次单独复测及全量复测通过。保留原断言，待跟踪 SDK 同批分派。以最终响应判断完成。
One concurrent SSE run missed progress 2/2. Three targeted repeats and a full rerun passed with unchanged assertions. Track SDK dispatch timing. Treat the final response as authoritative.
