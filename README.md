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
- 简体中文、繁体中文和 English 界面
- 多选编程语言、按来源筛选、热度升降序与更新时间排序
- 自定义 HTTPS JSON 搜索源及字段映射
- 本地搜索记录、浏览记录和保存搜索条件
- 项目概述限制为 50 个 Unicode 字符，支持 Markdown、CSV 和 JSON 导出
- 可选 Agent-Reach 渠道体检，展示后端、状态与完整诊断信息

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

页面中输入的 Token 默认只保留在当前页面内存。主动勾选“在此设备上记住凭证”后，浏览器会使用 Web Crypto 加密并在本地保存；共享设备请关闭此选项。这是浏览器便利存储，不是操作系统密钥链。Token 不写入 URL、导出内容或应用日志。本地开发使用 HTTP，公开部署时应配置 HTTPS。

Reddit 官方 OAuth 应用还可在服务端配置 `REDDIT_CLIENT_ID`、`REDDIT_CLIENT_SECRET` 和 `REDDIT_USER_AGENT`，由服务端获取并缓存短期访问令牌。

## Agent-Reach（可选）

在运行 API 服务的同一台机器安装 [Agent-Reach](https://github.com/Panniantong/Agent-Reach)，并确保 `agent-reach` 在 PATH 中。高级设置中的“检测渠道”会调用只读 `agent-reach doctor --json`，显示版本、渠道状态、当前后端及检查时间；并发检查会合并，成功结果缓存 30 秒。

本集成仅提供诊断。搜索结果仍由项目现有 API 适配器获取，渠道体检成功不代表该渠道已接入搜索。安装 Agent-Reach 和配置各渠道属于独立步骤，不会由网页自动执行。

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

搜索记录、浏览记录、自定义来源和保存的搜索条件保存在当前浏览器本地；服务端不持久化搜索历史或结果。最近搜索最多保留 8 条，浏览记录最多 20 条，重复浏览会移到最前。部署到公网时，建议在反向代理或服务层增加访问频率限制，以避免上游 API 被滥用。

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
