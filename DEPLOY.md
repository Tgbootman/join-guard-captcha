# 部署说明 / Deployment

把 Join Guard 部署到你自己的 Cloudflare，免费额度够用，不需要服务器。整个过程大约 10 分钟。

## 1. 在 BotFather 建 bot

1. 打开 [@BotFather](https://t.me/BotFather)，发送 `/newbot`，按提示起名字、定 username。
2. BotFather 会给你一串 **bot token**。
3. ⚠️ **token 不要发给任何人、不要截图、不要贴到任何网站或聊天里。** 拿到 token 的人就能完全控制你的 bot。本说明后面所有 `<BOT_TOKEN>` 都指这串 token，只填在你自己的 Cloudflare secret 和你自己执行的命令里。
4. 隐私模式保持默认开启即可（本 bot 不需要读群消息原文）。不要关闭它。

## 2. 部署到你自己的 Cloudflare Workers

把本仓库部署为一个 Cloudflare Worker。两种方式任选：

- 一键部署：[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Tgbootman/join-guard-captcha)
- 或本地用 wrangler：克隆仓库后 `npm install`，改好 `wrangler.toml` 里的 D1 `database_id`，然后 `npx wrangler deploy`。

仓库根目录的 `wrangler.toml` 已配好入口（`src/index.js`）、D1 绑定名（`DB`）和每分钟一次的定时任务（用来处理验证超时）。可选变量：`BOT_USERNAME`（填你的 bot username，面板会出现一键「加到群组」按钮）、`DEFAULT_LANGUAGE`（`zh` 或 `en`）。

## 3. 自建 D1 数据库并执行建表 SQL

自建一个 D1 数据库，绑定到这个 Worker，绑定名必须是 `DB`。然后把仓库里的建表 SQL 执行到这个数据库：[migrations/0001_init.sql](migrations/0001_init.sql)。

> Worker 首次收到请求时也会自动建表，所以这一步即使漏了 bot 也能跑；手动执行一遍是为了让你清楚数据库里有什么。表里只存群配置、验证记录（用户标识、结果、时间）和面板状态，不存任何群消息原文。

## 4. 设置 secret

给 Worker 设置两个 secret（不要写进代码或 `wrangler.toml`）：

- `BOT_TOKEN`：第 1 步 BotFather 给的 token。
- `WEBHOOK_SECRET`：自己编一串够长的随机字符（字母数字即可），用来确认 webhook 请求真的来自 Telegram。

用 wrangler 时：

```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
```

## 5. 设置 webhook

把下面命令里的占位换成你自己的，在你自己的电脑上执行：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -d "url=https://<你的Worker地址>/webhook" \
  -d "secret_token=<WEBHOOK_SECRET>" \
  -d 'allowed_updates=["message","callback_query","chat_member","my_chat_member","chat_join_request"]'
```

返回 `{"ok":true,...}` 就成功了。`<你的Worker地址>` 是部署后 Cloudflare 给你的 `*.workers.dev` 地址（或你绑定的自定义域名）。

## 6. 拉进群并设为管理员

1. 把 bot 拉进你的群，设为管理员。
2. 三个权限都要给：**限制成员、删除消息、邀请用户**。缺任何一个，验证都不会真正生效（bot 不会在权限不足时禁言或踢人，面板会提示）。
3. 私聊 bot，第一次先选语言，然后点「我的群组」选你的群，确认验证是开着的。
4. 按需要选题型（数学题 / 表情题 / 自定义题）或打开严格模式。

如果 bot 已经在群里、面板却不显示这个群：用管理员账号在群里发送 `/start` 登记一次，再回私聊点「我的群组」。

## 7. 验证一下

用一个小号进群试一次：应该被禁言并看到验证题，答对后能发言。再试申请入群的群：小号申请后会在私聊收到题目，答对自动批准。

## 常见问题

- **新人进群没出题**：检查 bot 是不是管理员、三个权限是否齐全、面板里验证是否开着、webhook 是否设置成功（第 5 步返回 ok）。
- **面板里找不到群**：在群里用管理员账号发 `/start` 登记；只有群管理员能在面板里看到和管理这个群。
- **换 bot token**：在 BotFather 撤销旧 token 后，把新 token 更新到 Worker 的 `BOT_TOKEN` secret，并重新执行第 5 步设置 webhook（撤销 token 时 Telegram 会同时删掉 webhook，只换 secret 不够）。
- **费用**：Cloudflare Workers + D1 免费额度对一般群足够；本项目不收集任何数据，数据全在你自己的 D1 里。

## English summary

1. Create a bot with [@BotFather](https://t.me/BotFather) and keep the token private — never share or screenshot it. Keep privacy mode on.
2. Deploy this repo to your own Cloudflare Workers (one-click button in README, or `wrangler deploy` with the included `wrangler.toml`).
3. Create your own D1 database, bind it as `DB`, and run [migrations/0001_init.sql](migrations/0001_init.sql) (the Worker also auto-creates tables on first request).
4. Set secrets `BOT_TOKEN` and `WEBHOOK_SECRET` (a random string you invent).
5. Call `setWebhook` with your Worker URL + `/webhook`, the secret, and allowed updates `["message","callback_query","chat_member","my_chat_member","chat_join_request"]` (exact curl above).
6. Add the bot to your group as admin with restrict-members, delete-messages and invite-users rights; manage it from the DM panel ("My Groups").
