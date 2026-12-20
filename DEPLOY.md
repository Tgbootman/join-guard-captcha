# 部署说明 · Deployment Guide

[中文](#中文) · [English](#english)

## 中文

把 Telegram 群人机验证 bot · Join Guard 部署到自己的 Workers、自建数据库。整个过程大约 10 分钟。

### 1. 在 BotFather 建 bot

1. 打开 [@BotFather](https://t.me/BotFather)，发送 `/newbot`，按提示起名字、定 username。
2. BotFather 会给你一串 **bot token**。
3. ⚠️ **token 不要发给任何人、不要截图、不要贴到任何网站或聊天里。** 拿到 token 的人就能完全控制你的 bot。本说明后面所有 `<BOT_TOKEN>` 都指这串 token，只填在你自己的 Worker secret 和你自己执行的命令里。
4. 隐私模式保持默认开启即可（本 bot 不需要读群消息原文）。不要关闭它。

### 2. 部署到自己的 Workers，自建数据库

把本仓库部署到自己的 Workers，自建数据库并绑定到 Worker（绑定名 `DB`），执行仓库里的建表 SQL：[migrations/0001_init.sql](migrations/0001_init.sql)。

入口是 `src/index.js`；每分钟一次的定时任务用来处理验证超时。可选变量：`BOT_USERNAME`（填你的 bot username，面板会出现一键「加到群组」按钮）、`DEFAULT_LANGUAGE`（`zh` 或 `en`）。

> Worker 首次收到请求时也会自动建表，所以这一步即使漏了 bot 也能跑；手动执行一遍是为了让你清楚数据库里有什么。表里只存群配置、验证记录（用户标识、结果、时间）和面板状态，不存任何群消息原文。

### 3. 设置 secret

给 Worker 设置两个 secret（不要写进代码）：

- `BOT_TOKEN`：第 1 步 BotFather 给的 token。
- `WEBHOOK_SECRET`：自己编一串够长的随机字符（字母数字即可），用来确认 webhook 请求真的来自 Telegram。

### 4. 设置 webhook

把下面命令里的占位换成你自己的，在你自己的电脑上执行：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -d "url=https://<你的Worker地址>/webhook" \
  -d "secret_token=<WEBHOOK_SECRET>" \
  -d 'allowed_updates=["message","callback_query","chat_member","my_chat_member","chat_join_request"]'
```

返回 `{"ok":true,...}` 就成功了。`<你的Worker地址>` 是部署后得到的 Worker 地址（或你绑定的自定义域名）。

### 5. 拉进群并设为管理员

1. 把 bot 拉进你的群，设为管理员。
2. 三个权限都要给：**限制成员、删除消息、邀请用户**。缺任何一个，验证都不会真正生效（bot 不会在权限不足时禁言或踢人，面板会提示）。
3. 私聊 bot，第一次先选语言，然后点「我的群组」选你的群，确认验证是开着的。
4. 按需要选题型（数学题 / 表情题 / 自定义题）或打开严格模式。

如果 bot 已经在群里、面板却不显示这个群：用管理员账号在群里发送 `/start` 登记一次，再回私聊点「我的群组」。

### 6. 验证一下

用一个小号进群试一次：应该被禁言并看到验证题，答对后能发言。再试申请入群的群：小号申请后会在私聊收到题目，答对自动批准。

### 常见问题

- **新人进群没出题**：检查 bot 是不是管理员、三个权限是否齐全、面板里验证是否开着、webhook 是否设置成功（第 4 步返回 ok）。
- **面板里找不到群**：在群里用管理员账号发 `/start` 登记；只有群管理员能在面板里看到和管理这个群。
- **换 bot token**：在 BotFather 撤销旧 token 后，把新 token 更新到 Worker 的 `BOT_TOKEN` secret，并重新执行第 4 步设置 webhook（撤销 token 时 Telegram 会同时删掉 webhook，只换 secret 不够）。
- **数据**：本项目不收集任何数据，数据全在你自己的数据库里。

---

## English

Deploy Telegram Group Human Verification Bot · Join Guard to your own Workers with your own database. The whole process takes about 10 minutes.

### 1. Create a bot with BotFather

1. Open [@BotFather](https://t.me/BotFather), send `/newbot`, and follow the prompts to pick a name and username.
2. BotFather will give you a **bot token**.
3. ⚠️ **Never send the token to anyone, never screenshot it, and never paste it into any website or chat.** Anyone holding the token fully controls your bot. Every `<BOT_TOKEN>` below refers to that string; only put it in your own Worker secret and in commands you run yourself.
4. Keep privacy mode at its default (on) — this bot does not need to read group message text. Do not turn it off.

### 2. Deploy to your own Workers, create your own database

Deploy this repo to your own Workers, create your own database and bind it to the Worker (binding name `DB`), and run the schema SQL in this repo: [migrations/0001_init.sql](migrations/0001_init.sql).

The entry point is `src/index.js`; a once-per-minute scheduled task handles verification timeouts. Optional variables: `BOT_USERNAME` (your bot's username; enables a one-tap "Add to group" button in the panel) and `DEFAULT_LANGUAGE` (`zh` or `en`).

> The Worker also auto-creates the tables on its first request, so the bot still runs if you skip this step; running the SQL manually just makes it clear what is in your database. The tables only store group settings, verification records (user ID, result, timestamp) and panel state — never any group message text.

### 3. Set the secrets

Set two secrets on the Worker (do not put them in code):

- `BOT_TOKEN`: the token BotFather gave you in step 1.
- `WEBHOOK_SECRET`: a long random string you invent (letters and digits are fine), used to confirm webhook requests really come from Telegram.

### 4. Set the webhook

Replace the placeholders below with your own values and run it on your own computer:

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -d "url=https://<your-worker-address>/webhook" \
  -d "secret_token=<WEBHOOK_SECRET>" \
  -d 'allowed_updates=["message","callback_query","chat_member","my_chat_member","chat_join_request"]'
```

A `{"ok":true,...}` response means it worked. `<your-worker-address>` is the Worker address you got after deploying (or a custom domain you bound).

### 5. Add the bot to your group as admin

1. Add the bot to your group and make it an admin.
2. Grant all three rights: **restrict members, delete messages, invite users**. If any is missing, verification will not actually take effect (the bot will not mute or kick without sufficient rights; the panel will warn you).
3. DM the bot, pick a language the first time, then tap "My Groups", choose your group, and confirm verification is on.
4. Choose a question type (math / emoji / custom) or enable strict mode as needed.

If the bot is already in the group but the panel doesn't list it: send `/start` in the group from an admin account to register it, then tap "My Groups" in DM again.

### 6. Test it

Join the group with a spare account: it should be muted and shown a verification question, and be able to post after answering correctly. Then test a join-request group: the spare account applies, receives the question in DM, and is approved automatically on a correct answer.

### FAQ

- **No question when a new member joins**: check that the bot is an admin, all three rights are granted, verification is on in the panel, and the webhook was set successfully (step 4 returned ok).
- **Group not listed in the panel**: send `/start` in the group from an admin account to register it; only group admins can see and manage the group in the panel.
- **Rotating the bot token**: after revoking the old token in BotFather, update the Worker's `BOT_TOKEN` secret with the new token and redo step 4 to set the webhook again (revoking a token also deletes the webhook on Telegram's side, so updating the secret alone is not enough).
- **Data**: this project collects no data; everything stays in your own database.
