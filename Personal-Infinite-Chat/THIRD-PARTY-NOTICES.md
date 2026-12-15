# 第三方组件与许可 — 简体中文

## OpenAI Sign in with ChatGPT DevKit

- 上游仓库：https://github.com/openai/sign-in-with-chatgpt-devkit
- 固定版本：0a36fefeb913055c8c7a1a29b63d82b96b2e841a
- 许可：Sign-in with ChatGPT DevKit Noncommercial License 1.0（非商业许可），原文随上游仓库提供。
- 使用范围：仅用于本项目本地开源客户端的开发、测试及非商业分发。该许可不授予商业用途；若未来计划商业化，必须先取得 OpenAI 书面许可，或替换为具有适当许可的独立实现。
- 分发要求：随应用提供上游 LICENSE 与 THIRD_PARTY_NOTICES；不修改上游 DevKit 文件；不得将上游代码重新标注为 MIT。
- 本项目自行编写的代码与 DevKit 是许可边界不同的独立部分。仓库根目录 MIT 许可不覆盖 OpenAI DevKit。

## OpenAI JavaScript SDK

- npm package: openai
- 固定版本：7.74.0
- 上游：https://github.com/openai/openai-node
- 许可：Apache-2.0。
- 用途：仅在 Electron 主进程使用标准 OpenAI API Key 调用 Models API 和 Responses API；不在 renderer 中初始化 SDK。
- API Key 属于 OpenAI API 凭证，其用量独立于 ChatGPT Plus；用户自行承担密钥所属组织产生的 API 费用。

## js-tiktoken

- 固定版本为 1.0.21，采用 MIT 许可。
- 上游仓库见 [dqbd/tiktoken](https://github.com/dqbd/tiktoken)。
- 主进程使用本地 BPE 编码估算文本 Token。对话内容不提交给 Tokenizer 服务。

## 其他依赖

运行 npm install 后应生成 package-lock.json。发布前必须生成并审查完整第三方依赖清单、许可证和安全公告。不得仅凭 npm 包元数据推断所有传递依赖许可。

---

# Third-party components and licenses — English

## OpenAI Sign in with ChatGPT DevKit

- Upstream repository: https://github.com/openai/sign-in-with-chatgpt-devkit
- Pinned revision: 0a36fefeb913055c8c7a1a29b63d82b96b2e841a
- License: Sign-in with ChatGPT DevKit Noncommercial License 1.0; the original license is supplied by the upstream repository.
- Scope: use only for development, testing and noncommercial distribution of this local open-source client. It grants no commercial-use rights. Before any future commercialization, obtain written permission from OpenAI or replace the DevKit with an independently implemented component under an appropriate license.
- Redistribution: include the upstream LICENSE and THIRD_PARTY_NOTICES with the app; do not modify upstream DevKit files or relabel its code as MIT.
- First-party code in this project and the DevKit are separate licensing components. The repository-root MIT license does not cover the OpenAI DevKit.

## OpenAI JavaScript SDK

- npm package: openai
- Pinned version: 7.74.0
- Upstream: https://github.com/openai/openai-node
- License: Apache-2.0.
- Purpose: use only in the Electron main process for standard OpenAI API-key authentication through the Models and Responses APIs; never initialize the SDK in the renderer.
- An API key is an OpenAI API credential. Its usage is billed separately from ChatGPT Plus to the organization that owns the key.

## js-tiktoken

- Version 1.0.21 is pinned and licensed under MIT.
- The upstream repository is [dqbd/tiktoken](https://github.com/dqbd/tiktoken).
- The main process uses local BPE encoding to estimate text tokens. Conversation text stays on the device during tokenization.

## Other dependencies

Running npm install should generate package-lock.json. Before release, generate and review the complete third-party dependency inventory, licenses and security advisories. Do not infer every transitive dependency license solely from npm package metadata.
