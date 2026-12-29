# Rhizomaybor

排列组件，用 Muya 写作，再把个人网站或数字花园导出为静态文件。在线版和桌面版共用同一种项目格式，无需注册。

## 开始使用

- **[打开在线编辑器](https://styayur.github.io/rhizomaybor/editor/)**。自动保存的记录留在当前浏览器中。清除站点数据前，请用 **Save Project** 另存项目。项目包包含草稿和私人笔记。要分享网站，请先核对已发布的部分，再选 **Publish Website**。
- **[下载 Windows 桌面版](https://github.com/styayur/rhizomaybor/releases/latest)** —— 使用本地项目文件夹。见[桌面指南](docs/desktop.md)。
- **[示例网站](https://styayur.github.io/rhizomaybor/)** —— 用 Rhizomaybor 构建并发布示例花园，是*产物*而不是编辑器。

[用户指南](docs/user-guide.md) · [English](README.md)

**v0.15.0 · Synthesis** — 选择 **New from template → Last ferry（末班渡船）**，改写潮名，用 Page map 追踪题注，调节宽度让五则观察重新排列。[联动笔记](docs/user-guide.md#connected-notebooks) · [本地操作 API 和 CLI](docs/operations.md) · [发行变更](CHANGELOG.md#0150---2026-12-27)

请用 v0.15.0 重开带有联动字段和自适应布局的作品。降级前保留可编辑的备份。安装依赖后执行 `node --import tsx scripts/operate.ts describe` 查看本地 JSON 协议。

导入支持无加密、无链接的 7z 项目，压缩与展开体积上限均为 256 MiB，条目上限为 10,000。网站媒体使用本地文件或嵌入数据。

![Rhizomaybor 可视化编辑器](docs/assets/expressivity.png)

## 本地运行编辑器

使用 Node.js 22 和 npm 10+，启动后在本地地址打开 `/editor/`。

```sh
npm ci
npm run dev
```

## 构建独立网站

```bash
npm run build:project -- --project examples/project/rhizomaybor.project.json --output out-project
node scripts/serve-static.mjs out-project 4174
```

打开 `http://127.0.0.1:4174/`。

生成站点包含自己的 HTML、CSS 和本地运行文件，不依赖 Rhizomaybor、Next.js 或生产服务器应用。独立构建不执行 MDX 组件；导出前可用源码模式检查并转换为受支持的静态 HTML。

编辑器提供两种导出意图：**Save Project**（可编辑 7z，保留草稿与私有内容，可重新导入）与 **Publish Website**（仅发布内容，标准 ZIP 或 7z）。命令行：

```bash
npm run export:project                                     # 可编辑 7z，可能包含私有内容
npm run export:website                                     # 发布网站，7z
npm run export:website -- --format zip                     # 发布网站，ZIP
```

发布前请检查归档内容。

## 隐私与发布边界

在线编辑器把项目保存在你的浏览器中，只写入你选择的文件。它没有后台，也没有仓库写入权限：GitHub Pages 无法把修改推回仓库，因此 Rhizomaybor 使用明确的本地导入/导出流程。

网站导出只包含已发布的页面、章节、文档与资源。草稿和私有记录会被排除，并列在 manifest 的 `excluded` 中，便于确认省略了哪些内容。内容中的脚本会被清理。

旧内容契约的公开静态构建还会：

1. 只接受 `published/` 内容；
2. 要求 frontmatter 状态与目录一致；
3. 从公开产物中移除 admin 与 API 路由；
4. 扫描私有 canary、密钥、本地路径、source map 和禁止路由。

不要把秘密放入 `NEXT_PUBLIC_*` 环境变量，它们会进入客户端可见输出。

## 文档

产品：[用户指南](docs/user-guide.md) · [桌面指南](docs/desktop.md) · [导出格式](docs/export-format.md)

构建与部署：[自定义](docs/customisation.md) · [私有内容](docs/private-content.md) · [Cloudflare Pages](docs/deployment-cloudflare.md) · [故障排查](docs/troubleshooting.md)

参考：[架构](docs/architecture.md) · [项目模式](docs/project-schema.md) · [迁移指南](docs/migration.md) · [MarkText 与 Muya 集成](docs/marktext-integration.md) · [旧内容模式](docs/content-schema.md) · [安全模型](docs/security-model.md) · [第三方声明](docs/third-party-notices.md) · [v0.5.0 验证记录](docs/test-report.md)

发行记录：[变更日志](CHANGELOG.md) · [v0.5.0](docs/release-v0.5.0.md) · [v0.5.1](docs/release-v0.5.1.md)

## 已知限制

- 独立网站生成器不执行 MDX 组件。
- 可视化组件集有意小于任意 HTML/CSS；不支持的结构改用源码编辑。
- 在线编辑器不能直接保存到 Git 仓库。
- 桌面安装包未签名，Windows 会显示 SmartScreen 提示。见 [docs/desktop.md](docs/desktop.md)。
- GitHub Pages 部署需要仓库 Pages 环境允许 Actions 部署。

## 许可证

Rhizomaybor 使用 Mozilla Public License 2.0。用户内容与资源不会仅因经过 Rhizomaybor 编辑或导出而自动改用该许可证。第三方组件保留各自许可证，见 [docs/third-party-notices.md](docs/third-party-notices.md)。

[指定应用文件的 AGPL 许可选项](APPLICATION-LICENSE.md)
