# Telegram 群人机验证 bot · Join Guard

[中文](#中文) · [English](#english)

## 中文

Telegram 群人机验证 bot，跑在 Workers + 自建数据库上。新成员入群先答一道选择题，答对才能发言；申请入群的群在私聊里出题，答对自动批准。全部功能开源免费，MIT 许可证。

### 功能

- **三种题型**：🔢 数学题、🍎 表情题、✏️ 管理员自定义题（题目、正确答案、3 个错误选项全在面板里设置）
- **严格模式**：连答两题 + 通过后新人 24 小时媒体/链接预览限制
- **两种群都支持**：开放群（入群禁言出题）和申请入群群（私聊出题、答对批准、答错/超时拒绝）
- **限时验证**：5 分钟内答完；答错或超时暂时移出（24 小时后可重新加入）
- **全按钮私聊面板**：管理员私聊 bot 点「我的群组」管理开关、题型、严格模式、自定义题、群语言；每次点击都现场核对管理员身份
- **验证数据**：通过/未通过/超时统计、未通过名单、清理记录
- **中英双语**：面板和验证文案 zh/en 切换
- **隐私**：保持 bot 隐私模式开启，不读取群消息原文；只存用户标识、验证结果和时间
- **权限不足时不误伤**：bot 没拿到管理员权限时不会禁言或踢人，面板会提示补齐权限

### 部署

大步骤（详细版见 [DEPLOY.md](DEPLOY.md)）：

1. 在 [@BotFather](https://t.me/BotFather) 建一个 bot，拿到 bot token。**token 不要发给任何人、不要截图分享。**
2. 把本仓库部署到自己的 Workers，自建数据库（绑定名 `DB`），执行仓库里的建表 SQL：[migrations/0001_init.sql](migrations/0001_init.sql)（Worker 首次请求也会自动建表，手动执行一遍更清楚）。
3. 给 Worker 设置两个 secret：`BOT_TOKEN`（BotFather 给的 token）和 `WEBHOOK_SECRET`（自己编一串随机字符）。
4. 设置 webhook，把 `<你的Worker地址>`、`<BOT_TOKEN>`、`<WEBHOOK_SECRET>` 换成你自己的：

   ```bash
   curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     -d "url=https://<你的Worker地址>/webhook" \
     -d "secret_token=<WEBHOOK_SECRET>" \
     -d 'allowed_updates=["message","callback_query","chat_member","my_chat_member","chat_join_request"]'
   ```

5. 把 bot 拉进群并设为管理员，给齐三个权限：**限制成员、删除消息、邀请用户**。
6. 私聊 bot，点「我的群组」选群，确认验证开着，按需要选题型/严格模式。

### 使用方法

- 管理员私聊 bot →「我的群组」→ 选群 → 开关验证、选题型（数学/表情/自定义）、开严格模式、看验证数据和未通过名单，全按键。
- 设置自定义题：面板点「设置自定义题」，按提示依次发送题目、正确答案、3 个逗号分隔的错误选项。
- bot 已在群里但面板不显示群：用管理员账号在群里发 `/start` 登记一次，再回私聊点「我的群组」。
- 本地测试：`npm test`（离线测试，mock Telegram + SQLite，不需要任何真实 token）。

### 不想自己部署？直接用现成的 @youhumanbot

同样的验证功能有现成 bot，不用注册账号、不用部署：把 [@youhumanbot](https://t.me/youhumanbot) 加进群设为管理员即可用。

👉 一键加群：https://t.me/youhumanbot?startgroup&admin=restrict_members+delete_messages+invite_users

#### 收费标准

| 档位 | 价格 | 内容 |
| --- | --- | --- |
| 免费 | 0 | 一道数学题验证，长期可用，含开关、面板、语言切换 |
| 进阶验证 | 100 星星（Stars）一次付清、按群开通，长期陪伴——只要 bot 还在运营，这个群就一直能用 | 表情题、严格模式（两题+新人24小时限制）、自定义题、验证数据、未通过名单、清理记录；一个管理员付，全群用 |
| 分身 bot | 在进阶基础上 +50 星星 / 30 天 | 用你自己的 bot 运营：收费进群、卡密/链接/文件自动发货；买家星星直接进你自己 bot 的余额，我们不经手、不托管 |
| 完全自部署 | 500 星星买断（独立产品） | 整套部署到你自己的 Workers 和数据库，数据和 bot 完全归你，可自行更换 bot API token 和部署 token |

**分身 bot 的支付方式可以自定义**：默认使用 Telegram Stars，买家付的星星直接进你自己 bot 的余额，我们不经手、不托管；你也可以自行开启支付宝/微信收款码并填写付款说明（默认关闭），买家付款后由你人工确认，再放行进群或发货。

退款：付款后 7 天无理由退款（一个账号对该 bot 限一次）；重复扣款、付了没开通为例外，补开通或退款，不占无理由额度。

#### Telegram 风险说明

- 运营须遵守 Telegram 服务条款与 Bot 平台规则。违规行为（垃圾信息、违禁内容或商品、欺诈等）可能导致 bot 被限制或封禁、群被处置，责任在运营者本人。
- 按 Telegram 平台规则，数字商品和服务在 Telegram 内应使用 Stars 支付。自行开启支付宝/微信等外部收款可能违反平台规则，存在 bot 被限制、账号受影响的风险；是否开启由卖家自行决定并自担风险。人工确认的到账与纠纷（假付款截图、退款争议等）由卖家自行核对处理，我们不担保到账。
- Stars 余额的提现受 Telegram/Fragment 规则约束（如身份验证、提现门槛、到账时间），相关规则可能变化。我们不经手你的星星，也无法替你提现或保证提现成功。
- 平台政策、接口和收费规则可能调整，功能可用性会随之变化。重要数据请自行备份（自部署版的数据在你自己的数据库里）。

### 致谢

入群出题、限时、失败暂时移出的流程参考了 [VDS13/telegram-captcha](https://github.com/VDS13/telegram-captcha)（MIT）的思路；本仓库代码为 webhook + 自建数据库的独立实现，未复制其源码。

---

## English

Telegram Group Human Verification Bot · Join Guard — a Telegram group human-verification bot running on Workers with your own database. New members answer a multiple-choice question before they can post; in join-request groups the question is sent in DM and applicants are approved automatically on a correct answer. Fully open source under the MIT license.

### Features

- **Three question types**: 🔢 math, 🍎 emoji, ✏️ admin-defined custom question (question, correct answer and 3 wrong options, all set from the panel)
- **Strict mode**: two questions in a row + 24-hour media/link-preview limits for new members after passing
- **Both group types**: open groups (muted on join, question in group) and join-request groups (question in DM, approved on pass, rejected on wrong answer/timeout)
- **Time limit**: answer within 5 minutes; wrong answer or timeout removes the user temporarily (can rejoin after 24 hours)
- **All-button DM panel**: admins DM the bot and tap "My Groups" to manage on/off, question type, strict mode, custom question and group language; admin status is re-checked live on every tap
- **Verification data**: passed/failed/timeout stats, failed list, clear records
- **Bilingual UI**: panel and verification texts switch between Chinese and English
- **Privacy**: keep the bot's privacy mode on; it never reads group message text, and only stores user IDs, verification results and timestamps
- **Fail-safe without permissions**: if the bot lacks admin rights it will not mute or kick anyone; the panel tells you which rights to grant

### Deployment

The short version (full guide: [DEPLOY.md](DEPLOY.md)):

1. Create a bot with [@BotFather](https://t.me/BotFather) and get the bot token. **Never share the token with anyone, and never screenshot it.**
2. Deploy this repo to your own Workers, create your own database (binding name `DB`), and run the schema SQL in this repo: [migrations/0001_init.sql](migrations/0001_init.sql) (the Worker also auto-creates tables on first request; running it manually makes the schema explicit).
3. Set two secrets on the Worker: `BOT_TOKEN` (the token from BotFather) and `WEBHOOK_SECRET` (a random string you invent).
4. Set the webhook, replacing `<your-worker-address>`, `<BOT_TOKEN>` and `<WEBHOOK_SECRET>` with your own values:

   ```bash
   curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     -d "url=https://<your-worker-address>/webhook" \
     -d "secret_token=<WEBHOOK_SECRET>" \
     -d 'allowed_updates=["message","callback_query","chat_member","my_chat_member","chat_join_request"]'
   ```

5. Add the bot to your group as an admin with all three rights: **restrict members, delete messages, invite users**.
6. DM the bot, tap "My Groups", pick your group, confirm verification is on, and choose a question type / strict mode as needed.

### Usage

- Admin DMs the bot → "My Groups" → pick a group → toggle verification, choose question type (math/emoji/custom), enable strict mode, view verification data and the failed list — all buttons.
- Set a custom question: tap "Set custom question" in the panel, then send the question, the correct answer, and 3 comma-separated wrong options as prompted.
- Bot is in the group but the panel doesn't list it: send `/start` in the group from an admin account to register it, then tap "My Groups" in DM again.
- Local tests: `npm test` (offline tests, mock Telegram + SQLite, no real token needed).

### Don't want to self-host? Use the ready-made @youhumanbot

The same verification features are available as a hosted bot — no account registration, no deployment: add [@youhumanbot](https://t.me/youhumanbot) to your group as an admin and it works.

👉 One-tap add to group: https://t.me/youhumanbot?startgroup&admin=restrict_members+delete_messages+invite_users

#### Pricing

| Tier | Price | Includes |
| --- | --- | --- |
| Free | 0 | One math-question verification, available long-term, with on/off, panel and language switching |
| Advanced verification | 100 Stars one-time unlock for the group, yours for as long as the bot is running | Emoji questions, strict mode (two questions + 24h new-member limits), custom question, verification data, failed list, clear records; one admin pays, the whole group benefits |
| Clone bot | +50 Stars / 30 days on top of Advanced | Run your own bot: paid group entry, automatic card-code/link/file delivery; buyers' Stars go straight into your own bot's balance — we never touch or custody them |
| Full self-deploy | 500 Stars buyout (standalone product) | The whole stack deployed to your own Workers and database; the data and the bot are entirely yours, and you can rotate the bot API token and the deployment token yourself |

**Clone-bot payment methods are customizable**: Telegram Stars by default, with buyers' Stars going straight into your own bot's balance — we never touch or custody them. You can also enable your own Alipay/WeChat payment QR code with payment instructions (off by default); after a buyer pays, you confirm manually before granting group entry or delivering goods.

Refunds: 7-day no-questions refund after payment (once per account for that bot); duplicate charges or paid-but-not-activated are exceptions — activated or refunded without using the no-questions quota.

#### Telegram risks

- Operating a bot must comply with Telegram's Terms of Service and Bot platform rules. Violations (spam, prohibited content or goods, fraud, etc.) may lead to the bot being restricted or banned and groups being taken down; responsibility rests with the operator.
- Under Telegram's platform rules, digital goods and services inside Telegram should be paid for with Stars. Enabling external payment methods such as Alipay/WeChat may violate platform rules and risks the bot being restricted and your account being affected; whether to enable them is the seller's own decision, at the seller's own risk. Manually confirmed receipts and disputes (fake payment screenshots, refund disputes, etc.) are for the seller to verify and handle; we do not guarantee receipt of funds.
- Withdrawing a Stars balance is subject to Telegram/Fragment rules (such as identity verification, withdrawal thresholds and payout timing), and those rules may change. We never touch your Stars and cannot withdraw them for you or guarantee a successful withdrawal.
- Platform policies, APIs and payment rules may change, and feature availability will change with them. Back up important data yourself (with the self-deploy version, your data lives in your own database).

### Acknowledgements

The join-question, time-limit and temporary-removal flow was inspired by [VDS13/telegram-captcha](https://github.com/VDS13/telegram-captcha) (MIT); this repo is an independent webhook + own-database implementation and does not copy its source code.

## License

[MIT](LICENSE)
