# 发布到 DSH Plugin Hub

DSH Plugin Hub 是社区市场，不是 DeepSeek 官方市场。收录要求（以站点最新说明为准）：

1. 公开的 GitHub 仓库
2. GitHub Topics 添加 `dsh-plugin`
3. README 包含可复制的安装命令
4. README 必须包含收录声明（指向 https://dsh-plugin.org/）
5. 插件导出 `apply(ctx)`
6. 不冒充官方项目
7. 想进入 DSH 内置「插件中心」还需要发布 NPM 包；仅源码安装可被 DSH Plugin Hub 收录，但不会进入内置插件中心

## 发布前检查

- [ ] `npm test` 通过
- [ ] `npm run build` 生成 `dist/client.js`
- [ ] `package.json` 的 `files` 包含 `dist`、`shared`、`cordis.patch.yml`
- [ ] 仓库公开，README 的安装命令 owner 已替换为真实用户名
- [ ] GitHub Topics: `dsh-plugin`
- [ ] README 已加入收录声明：本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。
- [ ] README 写明：不是 DeepSeek 官方、只支持 DeepSeek 官方 API Key 余额、当前会话 token
- [ ] README 的安全说明：Key 只在 Host 使用、不返回浏览器、不写设置文件
- [ ] MIT LICENSE
- [ ] 可选：添加真实截图、Release、演示视频
- [ ] 想出现在内置插件中心：发布 NPM 包，并提供 `dsh plugin --profile web add dsh-token-studio` 安装命令

## 发布步骤

本地仓库已初始化并提交，远端仓库：

<https://github.com/Winding20/dsh-token-studio>

```bash
git push -u origin main
```

在 GitHub 仓库设置里添加 topic：`dsh-plugin`。

然后到 <https://dsh-plugin.org/zh/submit> 提交仓库地址。

## 安装命令

```bash
dsh plugin --profile web add github:Winding20/dsh-token-studio
```

## 版本与兼容性

- 当前版本：0.1.0
- DSH：`>=0.2.1-rc.2 <0.3.0`
- Node：`^22.19.0 || >=24.0.0`
- 发布新版本时同步更新 README、CHANGELOG 与 `package.json` 版本号。
