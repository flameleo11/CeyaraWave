# GitHub Pages 部署说明

> 项目：CeyaraWave（本地目录 `tools/wave-editor/`）
> 仓库：https://github.com/flameleo11/CeyaraWave
> 更新：2026-12-04

---

## 1. 结论

GitHub Pages 已启用，自动部署链路已打通。

- 发布方式：GitHub Actions（不是「从分支部署」）
- 触发方式：push `main`，或手动 `workflow_dispatch`
- 站点地址：https://flameleo11.github.io/CeyaraWave/site/
- 文档地址：https://flameleo11.github.io/CeyaraWave/site/docs.html

---

## 2. 工作流在做什么

文件：`.github/workflows/pages.yml`

| 配置 | 作用 |
| --- | --- |
| `on.push.branches: [main]` | 每次推送到 `main` 自动部署 |
| `on.workflow_dispatch` | 支持在 Actions 页面手动触发 |
| `permissions.pages: write` | 允许工作流向 Pages 发布 |
| `permissions.id-token: write` | 允许 `deploy-pages` 使用 OIDC 校验 |
| `environment: github-pages` | 绑定 GitHub Pages 部署环境，产出站点 URL |
| `concurrency.group: pages` | 同一时间只跑一个 Pages 部署，避免互相覆盖 |

步骤：

1. **Checkout**：拉取仓库代码；
2. **Configure Pages**：读取/初始化 Pages 站点配置（`actions/configure-pages@v5`）；
3. **Prepare site**：把要发布的内容整理到 `_site/`：
   - `site/`（主页与文档）
   - `sdk/`（SDK 与示例配置）
   - `examples/`（演示页）
   - `index.html`（在线编辑器）
   - `README.md`、`LICENSE`、`NOTICE`
4. **Upload artifact**：把 `_site/` 打成部署包；
5. **Deploy to GitHub Pages**：发布到 GitHub Pages CDN（`actions/deploy-pages@v4`）。

> `audio/`、`output/`、`.git/` 等不会进入部署包。

---

## 3. 之前为什么失败

在 Pages 尚未启用时，3 次 push 触发的运行全部失败，报错都停在 `Configure Pages`：

```
Get Pages site failed. Please verify that the repository has Pages enabled
and configured to build using GitHub Actions, or consider exploring the
`enablement` parameter for this action.
Error: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
```

原因：仓库的 Pages 站点还没创建，`configure-pages` 调 `GET /repos/{owner}/{repo}/pages` 得到 404，后续上传与部署步骤被跳过。

---

## 4. 修复方式（本次采用：手动启用）

1. 打开 `Settings → Pages`：
   https://github.com/flameleo11/CeyaraWave/settings/pages
2. **Build and deployment → Source** 选择 **GitHub Actions**（不要选 Deploy from a branch）；
3. 保存；如提示确认 `github-pages` 环境，确认；
4. 打开 Actions 页面手动跑一次：
   https://github.com/flameleo11/CeyaraWave/actions/workflows/pages.yml
5. 点击 **Run workflow**。

修复后运行结果：

| 运行 | 触发 | 结果 |
| --- | --- | --- |
| #1 ~ #3 | push（Pages 未启用） | failure（Configure Pages 404） |
| #4 | workflow_dispatch | success |
| #5 | workflow_dispatch | success |

线上检查（均返回 200）：

- `/site/`：主页，标题 `CeyaraWave｜语音、音乐波形可视化调试工具`
- `/site/docs.html`：接入文档
- `/sdk/wave-sdk.js`
- `/sdk/sample-config.json`
- `/LICENSE`
- `/site/robots.txt`、`/site/llms.txt`

---

## 5. 日常发布流程

```bash
cd tools/wave-editor

# 改完代码后
git add -A
git commit -m "feat: ..."
git push origin main   # Gitee
git push github main   # GitHub（推送后自动部署）
```

然后到 Actions 页面确认最新运行是绿色；通常 1~2 分钟内生效。

> 如果只想重新发布、不改代码：Actions → Deploy static site to GitHub Pages → Run workflow。

---

## 6. 常见问题

**Q1：Actions 显示成功，但打开页面是 404？**
- 确认访问路径带 `/site/`，即 `/CeyaraWave/site/`；
- 刚部署完 CDN 可能有几十秒缓存，稍等再刷新；
- 确认 `Prepare site` 步骤成功、`_site/site/index.html` 存在。

**Q2：`Configure Pages` 仍然 404？**
- 检查 `Settings → Pages → Source` 是否为 **GitHub Actions**；
- 确认工作流权限包含 `pages: write` 与 `id-token: write`；
- 若组织策略限制，需管理员放开 Pages 权限。

**Q3：站点样式或 SDK 404？**
- 部署包只包含 `site/`、`sdk/`、`examples/`、`index.html`、`README.md`、`LICENSE`、`NOTICE`；
- 新增需要发布的目录时，要在 `Prepare site` 步骤里补 `cp`。

**Q4：能否用「从分支部署」？**
- 不推荐。当前仓库根目录是编辑器，站点在 `site/` 子目录；
- 用 Actions 可以先整理出 `_site/`，结构更干净，也不会把 `audio/`、`output/` 发布出去。

---

## 7. 相关文件

- 工作流：`.github/workflows/pages.yml`
- 站点：`site/`
- SDK：`sdk/wave-sdk.js`
- 仓库 README：`README.md`
- 许可：`LICENSE`、`NOTICE`
