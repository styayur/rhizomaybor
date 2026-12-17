# Rhizomaybor

可视化编辑个人网站和数字花园。用 Muya 编辑内容、排列组件，导出独立静态网站。在线版和桌面版共用项目格式，无需账户或后台。

[用户指南](docs/user-guide.md) · [下载 0.5.2](https://github.com/styayur/rhizomaybor/releases/tag/v0.5.2) · [English](README.md)

![Rhizomaybor 可视化编辑器](docs/assets/editor.png)

## 本地编辑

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

用 `npm run export:project` 导出可编辑的 7z 项目，可能包含私有内容。公开发布请使用 `npm run export:website` 并检查归档。

## 隐私与发布边界

公开网站构建会：

1. 只接受旧内容契约中的 `published/`；
2. 要求 frontmatter 状态与目录一致；
3. 排除草稿和私有项目记录；
4. 从公开静态产物中移除 admin 与 API 路由；
5. 扫描私有 canary、密钥、本地路径、source map 和禁止路由。

不要把秘密放入 `NEXT_PUBLIC_*` 环境变量，它们会进入客户端可见输出。

GitHub Pages 不能直接把任意修改写回仓库。Rhizomaybor 因此使用明确的本地导入/导出流程，不会假装静态编辑器拥有仓库写入权限。

## 文档

- [架构](docs/architecture.md)
- [项目模式](docs/project-schema.md)
- [用户指南](docs/user-guide.md)
- [迁移指南](docs/migration.md)
- [桌面指南](docs/desktop.md)
- [导出格式](docs/export-format.md)
- [MarkText 与 Muya 集成](docs/marktext-integration.md)
- [旧内容模式](docs/content-schema.md)
- [安全模型](docs/security-model.md)
- [第三方声明](docs/third-party-notices.md)
- [测试报告](docs/test-report.md)

## 已知限制

- 独立网站生成器不执行 MDX 组件。
- 可视化组件集有意小于任意 HTML/CSS。
- 不支持的 HTML 结构使用源码编辑，不承诺完全视觉保真。
- 在线编辑器不能直接保存到 Git 仓库。
- 未提供代码签名环境时，桌面安装包未签名。
- GitHub Pages 部署需要仓库 Pages 环境允许 Actions 部署。
- 如果桌面打包或任何必要外部部署检查仍未验证，应发布准确的候选版本。

## 许可证

Rhizomaybor 使用 Mozilla Public License 2.0。用户内容与资源不会仅因经过 Rhizomaybor 编辑或导出而自动改用该许可证。第三方组件保留各自许可证，见 [docs/third-party-notices.md](docs/third-party-notices.md)。

