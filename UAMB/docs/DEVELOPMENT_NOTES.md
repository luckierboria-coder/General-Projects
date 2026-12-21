# 经验 / Notes

Zod 内联打包导致 Class2 is not a constructor。保留独立 zod 目录并回归测试解压包。仅运行源码测试无法发现此问题。
Inlining Zod broke initialization. Ship it separately and always test the extracted artifact. Use a writable npm cache.

0.7 · 版本替换命令中未转义的点误匹配文件权限字面量。已恢复 0o600。只更新精确版本字段，运行 node --check gateway.mjs 并检查 git diff。
An unescaped version pattern matched a permission literal. Restored 0o600. Target the exact version field, run node --check gateway.mjs and inspect the diff.

0.8 · SDK 1.32 异步处理通知，却同步清除已完成请求的进度回调。下游 stdio 同批消息需要依次分派。向客户端发送完成响应前，已产生进度的请求留出 10 ms 供接收端处理。缓冲传输仍可能合并消息。升级 SDK 后复测。
SDK 1.32 schedules notifications asynchronously but removes progress handlers on response receipt. Dispatch downstream stdio frames sequentially. After progress, allow a 10 ms receiver turn before replying. Buffered transports can still combine frames. Retest on SDK upgrades.

0.13 · SDK 1.32 的 _oncancel 会跳过数字 0，导致首个反向请求可能无法取消。首次转发表单前发起关联 ping，避免表单使用编号 0。升级 SDK 后保留首次表单取消测试，重新评估该兼容处理。
SDK 1.32 ignores cancellation of numeric request ID zero. Probe with a related ping before the first prompt so it has a cancellable ID. Retest the workaround after SDK upgrades.
