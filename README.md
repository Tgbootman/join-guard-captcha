# 入群验证 · Join Guard

Telegram 群人机验证 bot，跑在 Cloudflare Workers + D1 上（免费额度够用，不需要服务器）。新成员入群先答一道选择题，答对才能发言；申请入群的群在私聊里出题，答对自动批准。全部功能开源免费，MIT 许可证。

A Telegram group human-verification bot on Cloudflare Workers + D1 (free tier is enough, no server). New members answer a multiple-choice question before posting; join-request groups get the question in DM and are approved on pass. Fully open source under MIT.

## 功能

- **三种题型**：🔢 数学题、🍎 表情题、✏️ 管理员自定义题（题目、正确答案、3 个错误选项全在面板里设置）
- **严格模式**：连答两题 + 通过后新人 24 小时媒体/链接预览限制
- **两种群都支持**：开放群（入群禁言出题）和申请入群群（私聊出题、答对批准、答错/超时拒绝）
- **限时验证**：5 分钟内答完；答错或超时暂时移出（24 小时后可重新加入）
- **全按钮私聊面板**：管理员私聊 bot 点「我的群组」管理开关、题型、严格模式、自定义题、群语言；每次点击都现场核对管理员身份
- **验证数据**：通过/未通过/超时统计、未通过名单、清理记录
- **中英双语**：面板和验证文案 zh/en 切换
- **隐私**：保持 bot 隐私模式开启，不读取群消息原文；只存用户标识、验证结果和时间
- **权限不足时不误伤**：bot 没拿到管理员权限时不会禁言或踢人，面板会提示补齐权限

## 部署

大步骤（详细版见 [DEPLOY.md](DEPLOY.md)）：

1. 在 [@BotFather](https://t.me/BotFather) 建一个 bot，拿到 bot token。**token 不要发给任何人、不要截图分享。**
2. 把本仓库部署到你自己的 Cloudflare Workers（可用仓库根目录的 `wrangler.toml`，或点下面的 Deploy 按钮）：

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Tgbootman/join-guard-captcha)

3. 自建一个 D1 数据库绑定到 Worker（绑定名 `DB`），执行仓库里的建表 SQL：[migrations/0001_init.sql](migrations/0001_init.sql)（Worker 首次请求也会自动建表，手动执行一遍更清楚）。
4. 给 Worker 设置两个 secret：`BOT_TOKEN`（BotFather 给的 token）和 `WEBHOOK_SECRET`（自己编一串随机字符）。
5. 设置 webhook，把 `<你的Worker地址>`、`<BOT_TOKEN>`、`<WEBHOOK_SECRET>` 换成你自己的：

   ```bash
   curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     -d "url=https://<你的Worker地址>/webhook" \
     -d "secret_token=<WEBHOOK_SECRET>" \
     -d 'allowed_updates=["message","callback_query","chat_member","my_chat_member","chat_join_request"]'
   ```

6. 把 bot 拉进群并设为管理员，给齐三个权限：**限制成员、删除消息、邀请用户**。
7. 私聊 bot，点「我的群组」选群，确认验证开着，按需要选题型/严格模式。

## 使用方法

- 管理员私聊 bot →「我的群组」→ 选群 → 开关验证、选题型（数学/表情/自定义）、开严格模式、看验证数据和未通过名单，全按键。
- 设置自定义题：面板点「设置自定义题」，按提示依次发送题目、正确答案、3 个逗号分隔的错误选项。
- bot 已在群里但面板不显示群：用管理员账号在群里发 `/start` 登记一次，再回私聊点「我的群组」。
- 本地测试：`npm test`（离线测试，mock Telegram + SQLite，不需要任何真实 token）。

## 不想自己部署？直接用现成的 @youhumanbot

同样的验证功能有现成 bot，不用注册 Cloudflare、不用部署：把 [@youhumanbot](https://t.me/youhumanbot) 加进群设为管理员即可用。

👉 一键加群：https://t.me/youhumanbot?startgroup&admin=restrict_members+delete_messages+invite_users

### 收费标准

| 档位 | 价格 | 内容 |
| --- | --- | --- |
| 免费 | 0 | 一道数学题验证，长期可用，含开关、面板、语言切换 |
| 进阶验证 | 100 星星（Stars）一次付清，按群终身 | 表情题、严格模式（两题+新人24小时限制）、自定义题、验证数据、未通过名单、清理记录；一个管理员付，全群用，不过期 |
| 分身 bot | 在进阶基础上 +50 星星 / 30 天 | 用你自己的 bot 运营：收费进群、卡密/链接/文件自动发货；买家星星直接进你自己 bot 的余额 |
| 完全自部署 | 500 星星买断（独立产品） | 整套部署到你自己的 Cloudflare，数据和 bot 完全归你，可自行更换 bot API token 和 Cloudflare token |

退款：付款后 7 天无理由退款（一个账号对该 bot 限一次）；重复扣款、付了没开通为例外，补开通或退款，不占无理由额度。

## English summary

Join Guard is a Telegram group verification bot (Cloudflare Workers + D1, MIT). Math / emoji / custom questions, strict mode (two questions + 24h new-member media limits), open and join-request groups, all-button DM admin panel, Chinese/English UI, stats and failed list. See [DEPLOY.md](DEPLOY.md) for deployment. Don't want to self-host? Use the hosted [@youhumanbot](https://t.me/youhumanbot): free math verification; advanced verification 100 Stars one-time per group for life; clone bot (your own bot, paid entry, card-code/link/file auto-delivery) +50 Stars/30 days on top of advanced; full self-deploy buyout 500 Stars. 7-day no-questions refund, once per account for that bot; duplicate charges or paid-but-not-activated are exceptions.

## 致谢

入群出题、限时、失败暂时移出的流程参考了 [VDS13/telegram-captcha](https://github.com/VDS13/telegram-captcha)（MIT）的思路；本仓库代码为 webhook + D1 的独立实现，未复制其源码。

## License

[MIT](LICENSE)
