# 构建 / Build

在 app 目录使用 Node.js 24 / From app with Node.js 24

```sh
npm ci --ignore-scripts
npm run check
npm run test:gateway
npm run build:gateway
```

输出 dist/gateway，保留整个目录。使用 [客户端配置](../app/GATEWAY.md)。将 GATEWAY_ENTRY 设为 dist/gateway/gateway.mjs 后再次运行 npm run test:gateway 验证产物。
Keep the entire dist/gateway directory. Repeat the gateway test with GATEWAY_ENTRY set to dist/gateway/gateway.mjs. Desktop packaging requires additional vendor assets.
