# OpenRank Radar

**跨开源社区的项目发现与检索工具。**

[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

OpenRank Radar 将代码托管平台、AI 开源社区和开发者讨论社区汇集到同一个搜索界面。输入关键词后，它会并行检索各来源，保留项目链接、简介、语言、主题和更新时间，并按来源的原生热度指标排序。结果可直接复制或导出为 Markdown。

> 热度用于发现线索，而非衡量不同平台之间的绝对影响力。

## 为什么使用它？

在技术选型、开源调研或寻找可贡献项目时，信息通常分散在不同平台。OpenRank Radar 用一次检索汇总这些公开线索，并明确标出指标的来源与含义，避免把不同社区的热度伪装成同一种数据。

## 功能

- 并行搜索 9 个公开开源与开发者社区
- 保留每个平台的原生热度信号，例如 Stars、Likes、Upvotes、Points、Votes 和 Reactions
- 显示来源级状态，单个来源限流或失败不会中断其他结果
- 按热度、来源和项目名进行稳定排序
- 支持复制结果、导出 Markdown，以及分享当前检索条件
- 可在页面「高级设置」中临时输入 Token，或通过环境变量配置

## 工作方式

```text
关键词 + 来源选择
        │
        ▼
并行请求各公开平台 API
        │
        ▼
规范化项目与社区结果
        │
        ▼
按原生热度排序，复制或导出 Markdown
```

## 支持的来源

| 来源 | 类型 | 热度指标 |
| --- | --- | --- |
| GitHub | 代码托管 | Stars |
| GitLab.com | 代码托管 | Stars |
| Codeberg | 代码托管 | Stars |
| Gitee | 代码托管 | Stars |
| Hugging Face | AI 开源 | Likes |
| Reddit | 开发者社区 | Upvotes |
| Hacker News | 开发者社区 | Points |
| Stack Overflow | 开发者社区 | Votes |
| DEV Community | 开发者社区 | Reactions |

## 快速开始

### 环境要求

- Node.js 20 或更高版本
- npm（随 Node.js 安装）

无需数据库、Docker、Python 或 Java。

### 本地开发

```powershell
npm install
npm run dev
```

打开 <http://localhost:5173>。开发模式会同时启动：

- Vite 前端开发服务器：`5173`
- Express API 服务：`8787`

如遇端口占用，可在 `.env` 中修改 `PORT`；Vite 开发端口可在 `vite.config.ts` 中调整。

### 生产运行

```powershell
npm run build
npm start
```

打开 <http://localhost:8787>。

## Token 与隐私

无需 Token 即可搜索公开内容；配置 Token 可减少匿名请求限流。

1. 复制 `.env.example` 为 `.env`。
2. 仅填写你需要的平台 Token。
3. `.env` 已被 `.gitignore` 忽略，**不要**提交它。

```powershell
Copy-Item .env.example .env
```

支持的环境变量：

```text
GITHUB_TOKEN=
GITLAB_TOKEN=
CODEBERG_TOKEN=
GITEE_TOKEN=
HUGGINGFACE_TOKEN=
REDDIT_TOKEN=
STACKEXCHANGE_KEY=
PORT=8787
```

页面中临时输入的 Token 只保留在当前页面内存：不会写入 URL、`localStorage`、Markdown 导出内容或应用日志。请求会通过 HTTPS 发送到本地 API，再由 API 调用相应的上游平台。

请使用权限最小化、可随时撤销的 Token；不要在 Issue、截图、日志或提交记录中分享它们。

## API

### `GET /api/health`

返回服务健康状态。

### `GET /api/sources`

返回可用搜索来源、热度指标和 Token 标签。

### `POST /api/search`

请求示例：

```json
{
  "query": "vector database",
  "sources": ["github", "gitlab", "codeberg", "gitee", "huggingface"],
  "limit": 20,
  "tokens": {
    "github": "optional-token"
  }
}
```

限制：关键词长度为 2–100 个字符，每个来源返回 1–50 条结果。

## 验证

```powershell
npm test
npm run build
```

## 贡献

欢迎提交 Issue 与 Pull Request。请勿提交 `.env`、真实 Token、构建产物或本地工作目录；提交前请运行测试和生产构建。

## 架构

```text
React + Vite 前端
        │ POST /api/search
        ▼
Express 聚合 API
        │ 并行检索（12 秒超时）
        ▼
代码托管 / AI Hub / 开发者社区 API
```

应用不保存搜索历史或结果。部署到公网时，建议在反向代理或服务层增加访问频率限制，以避免上游 API 被滥用。

## 数据来源

- [GitHub Repository Search](https://docs.github.com/en/rest/search/search)
- [GitLab Projects API](https://docs.gitlab.com/api/projects/)
- [Forgejo / Gitea Repository Search API](https://docs.gitea.com/api/1.21/)
- [Hugging Face Hub Search](https://huggingface.co/docs/huggingface_hub/en/guides/search)
- [Reddit Search API](https://www.reddit.com/dev/api/#GET_search)
- [Hacker News Search API](https://hn.algolia.com/api)
- [Stack Exchange Advanced Search](https://api.stackexchange.com/docs/advanced-search)
- [DEV Community API](https://developers.forem.com/api/v0)

## 许可证

[MIT License](LICENSE) © 2026 ape-sz。
