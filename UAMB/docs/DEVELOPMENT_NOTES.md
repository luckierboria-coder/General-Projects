# 经验 / Notes

Zod 内联打包导致 Class2 is not a constructor。保留独立 zod 目录并回归测试解压包。仅运行源码测试无法发现此问题。
Inlining Zod broke initialization. Ship it separately and always test the extracted artifact. Use a writable npm cache.
