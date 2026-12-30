# Token Studio

Repository: <https://github.com/Winding20/dsh-token-studio>

> DSH 的高 DIY Token 与 DeepSeek 官方 API 余额工作台。
> 标题栏常驻徽标 + 侧栏总览 + 可持久化设置；不是 DeepSeek 官方插件。

![Token Studio](docs/preview.png)

*界面预览（示例数据；实际界面跟随 DSH 主题和你的 API 余额）。*

## 收录声明

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## 它解决什么

在 DeepSeek Harness（DSH）里，你通常只能看到会话底部的 Token 统计，余额则需要另外打开开放平台。Token Studio 把这两件事放到一起：

- **标题栏徽标**：当前会话 token + DeepSeek API 余额，点击进入完整面板
- **侧栏总览**：余额拆分、当前会话 token、历史会话累计、缓存命中率、上下文占用
- **高 DIY**：组件开关、Token 拆分方式、刷新策略、阈值、主题、强调色、密度、隐私遮罩、凭据和 API 地址
- **低余额提醒**：余额低于黄色/红色阈值时在面板提示，可选发送浏览器系统通知
- **中英文界面**：在 DIY 设置外观中选择中文或 English，保存后生效
- **少打扰**：默认 60 秒查一次余额；页面隐藏可暂停；宿主侧还有 10 秒缓存
- **安全读取**：API Key 从 DSH 凭据服务读取，只由 Host 请求 DeepSeek；浏览器拿不到 Key

## 安装

GitHub：

```bash
dsh plugin --profile web add github:Winding20/dsh-token-studio
```

本地开发安装：

```bash
dsh plugin --profile web add link:B:/path/to/dsh-token-studio
```

安装后刷新 DSH 或重启桌面端。首次使用如果 DSH 里已经有 `DEEPSEEK_API_KEY`，插件会自动读取；否则打开侧栏 **Token Studio → DIY 设置** 填入 API Key。

## 使用

### 标题栏

连接会话后，标题栏右侧会出现一个胶囊：

```text
● ¥4.88 · 159M
```

- 绿点：余额正常
- 黄点：余额低于「黄色阈值」
- 红点：余额低于「红色阈值」，或查询失败
- 灰点：查询中

点击徽标打开 Token Studio 面板。

### 侧栏总览

打开侧栏的 **Token Studio**，可以看到：

- **DeepSeek 余额**：总额、充值余额、赠送余额、更新时间、Key 来源
- **会话 Token**：本会话总量、输入/缓存/输出拆分、缓存命中率
- **历史会话**：所有可见会话的累计 Token、会话数量、拆分与缓存命中率；同一会话只计一次，包含当前会话和子会话
- **上下文占用**：可选显示 `contextPressure` 投影
- **余额告警**：启用浏览器通知后，余额低于阈值时在面板顶部提示并发送系统通知
- 右上角强制刷新余额

### DIY 设置

设置页包含：

| 分类 | 选项 |
|---|---|
| 数据源 | API Key 凭据名、API Base URL、刷新间隔、超时、自动刷新、隐藏暂停、币种 |
| 显示 | 标题栏徽标开关/内容/紧凑模式、余额/Tokens 卡片开关、历史会话汇总开关、充值/赠送拆分、缓存命中、上下文、会话标题、更新时间、遮罩 |
| Token | 全部 4 段 / 输入输出 / 只显示合计 |
| 提醒 | 黄色阈值、红色阈值、浏览器通知开关、黄色/红色通知开关、通知冷却时间、通知权限状态 |
| 外观 | 主题（跟随 DSH/浅色/深色）、界面语言（中文/English）、强调色、密度、侧栏标题 |
| 安全 | Key 保存到 DSH 凭据库、清除 Key、API Key 不外传 |

预设：**极简 / 标准 / 数据控**，只改显示项。

## 安全与隐私

- **API Key 不落设置文件**：设置保存在 `$DSH_HOME/token-studio/settings.json`，不包含 Key。
- **API Key 不回传浏览器**：余额由 Host 请求 `{baseURL}/user/balance`，浏览器只收到余额数字。
- **路由鉴权**：所有 `/token-studio/*` 路由由 DSH WebServer 以 `auth: 'required'` 准入，未授权请求在进入 handler 前被拒绝。
- **不调用模型、不写会话、不发遥测**：Token 来自 DSH 已有 `tokenUsage` / `contextPressure` 投影；余额接口不消耗模型 token。
- **自定义 API Base URL 需自行信任**：修改后 Key 会被发送到该地址；默认只使用 `https://api.deepseek.com`。
- **保存 Key 的副作用**：写入的是 `DEEPSEEK_API_KEY`（或你设置的凭据名）；若模型路由也使用这个凭据，会同时影响模型调用。
- **浏览器通知**：通知只在本机 DSH 页面运行且浏览器已授权时发送；告警状态保存在当前浏览器本地存储中，不发送到外部服务器。

## 数据口径

- 余额：DeepSeek 官方 API `GET /user/balance`，`total_balance` / `granted_balance` / `topped_up_balance`。
- Token：当前会话的 `tokenUsage` 投影：`uncachedInputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens`。
- 缓存命中率：`cacheReadTokens / (uncachedInputTokens + cacheReadTokens + cacheWriteTokens)`。
- 上下文：`contextPressure.projectedTokens`（或 `pressureTokens`）/ `contextWindow`。
- 当前会话卡片只统计当前会话；历史汇总统计 DSH 当前可读取的所有会话（含当前与子会话），优先使用实时投影，列表摘要补齐，同一会话只计一次。
- 历史汇总不包含已删除会话、其他设备或其他客户端的用量，也不读取账户级历史账单。
- 余额告警使用 DeepSeek 官方余额与黄色/红色阈值，不是月度消费预算，也不做费用估算。

## 限制

- 只支持 DeepSeek 官方 API Key 的余额接口；不支持 DeepSeek 账号登录余额、第三方中转站或套餐额度。
- 不提供费用估算；浏览器通知需要本机 DSH 页面仍在运行并已授权，关闭 DSH 后不会继续推送。
- 余额告警按当前余额阈值触发；同一级别在冷却时间内不会重复通知，余额回升后再次下跌可以重新提醒。
- 历史汇总不是持久化的独立统计数据库，只汇总 DSH 当前可读取的会话数据。
- 界面支持中文 / English 切换，默认中文；不随 DSH 外壳语言自动切换。
- DSH 版本要求：`^0.4.0-rc.2`（已在 0.4.0-rc.2 适配）。
- 不是 DeepSeek 官方插件；DeepSeek 官方接口变更时需要适配。

## 开发

```bash
npm install
npm test
npm run build
```

- `npm test` 会先构建 `dist/client.js`，再跑 host 与 bundle 测试。
- `npm run build` 生成浏览器半边（esbuild，Reactive lazy-CJS factory）。
- Host 入口：`src/host.js`；客户端入口：`client.cjs`。
- 设置默认值：`shared/default-settings.json`。

本地安装后，在 web profile 中验证：

```bash
dsh plugin --profile web add link:B:/path/to/dsh-token-studio
dsh --profile web --dump-config
```

## 插件市场

- GitHub 仓库需公开，Topics 加 `dsh-plugin`
- README 包含安装命令（见上）
- 保留 MIT LICENSE 与安全说明
- 建议在 GitHub Release 中附上截图/演示

提交入口：<https://dsh-plugin.org/zh/submit>（社区插件市场，非 DeepSeek 官方）。

## License

MIT. 详见 [LICENSE](LICENSE)。
