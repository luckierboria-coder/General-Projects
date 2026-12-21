# 经验 / Notes

Zod 内联打包导致 Class2 is not a constructor。保留独立 zod 目录并回归测试解压包。仅运行源码测试无法发现此问题。
Inlining Zod broke initialization. Ship it separately and always test the extracted artifact. Use a writable npm cache.

0.7 · 版本替换命令中未转义的点误匹配文件权限字面量。已恢复 0o600。只更新精确版本字段，运行 node --check gateway.mjs 并检查 git diff。
An unescaped version pattern matched a permission literal. Restored 0o600. Target the exact version field, run node --check gateway.mjs and inspect the diff.
