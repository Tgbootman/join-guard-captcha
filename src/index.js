// Join Guard — Telegram group human verification bot.
// Runs on Cloudflare Workers + D1 (free tier is enough, no server needed).
//
// Features: math / emoji / custom questions, strict mode (two questions +
// 24h new-member media restriction), open groups and join-request groups,
// all-button DM admin panel, Chinese/English UI, stats, failed list.
//
// Privacy: keep the bot's privacy mode ON in BotFather. This bot never
// reads group message text; it only reacts to membership events, join
// requests, button taps and private-chat commands. Records store user
// ids, results and timestamps only.
//
// The join-verification flow (question on join / join request, time
// limit, temporary ban on failure) follows the approach popularised by
// VDS13/telegram-captcha (MIT); this implementation was written for
// webhook + D1 and does not copy its source.

const EMOJIS = ['🍎', '🍌', '🍇', '🍓', '🍑', '🍍', '🥝', '🍒', '🍋', '🥭'];
const SERVICE_USER_IDS = new Set(['777000', '1087968824', '136817688']);
const CHALLENGE_TIMEOUT_SECONDS = 300;
const BAN_SECONDS = 86400;
const PROBATION_SECONDS = 86400;
const PANEL_STATE_TTL_MS = 30 * 60 * 1000;

const TEXT = {
  zh: {
    pickLanguage: '请选择语言 / Please choose a language',
    homeTitle: '🛡️ 入群验证 · Join Guard',
    homeBody: '把我加进群并设为管理员，新成员要先答对一道选择题才能发言；申请入群的群会在私聊里出题，答对才批准。\n\n管理员点下面按钮管理你的群：开关、题型、严格模式、自定义题、验证数据、未通过名单，全按键操作。',
    addToGroup: '➕ 加到群组',
    myGroups: '📋 我的群组',
    language: '🌐 语言 / Language',
    help: '❓ 使用说明',
    helpBody: '三步开始：\n① 点「加到群组」，把我设为管理员（限制成员、删除消息、邀请用户三个权限都要给）。\n② 回来点「我的群组」，选你的群。\n③ 确认验证是开着的，按需要选题型或严格模式。\n\n如果我已经在群里却不显示：用管理员账号在群里发 /start 登记一次，再回来点「我的群组」。',
    noGroups: '还没有找到你管理的群。先点「加到群组」把我设为管理员，再回来点「我的群组」。\n如果我已经在群里：在群里用管理员账号发 /start 登记一次。',
    back: '⬅️ 返回',
    backHome: '🏠 主页',
    groupPanel: (title) => `🛡️ ${title}`,
    statusLine: (c) => `验证：${c.enabled ? '✅ 开' : '⏸️ 关'} · 题型：${{ math: '数学题', emoji: '表情题', custom: '自定义题' }[c.question_type] || '数学题'} · 严格模式：${c.strict ? '✅ 开' : '关'} · 语言：${c.language === 'en' ? 'English' : '中文'}`,
    permissionWarn: '⚠️ 我在群里的权限不足（需要：限制成员、删除消息、邀请用户）。权限不足时我不会禁言或踢人，验证等于没生效，请在群设置里补齐我的管理员权限。',
    toggleOn: '✅ 开启验证',
    toggleOff: '⏸️ 关闭验证',
    questionType: '❓ 题型',
    typeMath: '🔢 数学题',
    typeEmoji: '🍎 表情题',
    typeCustom: '✏️ 自定义题',
    strictOn: '🔒 严格模式：开（两题+新人24小时限制）',
    strictOff: '🔓 严格模式：关',
    setCustom: '✏️ 设置自定义题',
    clearCustom: '🗑️ 删除自定义题',
    groupLanguage: '🌐 群语言',
    stats: '📊 验证数据',
    failedList: '🚫 未通过名单',
    clearRecords: '🧹 清理记录',
    notAdmin: '你不是这个群的管理员，无法查看或修改。',
    saved: '已保存。',
    customAskQuestion: '请发送自定义题的题目文字（例如：本群的入群暗号是什么？）。发送 /cancel 取消。',
    customAskAnswer: '题目收到了。请发送正确答案（按钮上显示的文字，尽量短）。',
    customAskWrong: '请发送 3 个错误选项，用逗号分隔（例如：选项甲,选项乙,选项丙）。',
    customSaved: '✅ 自定义题已保存，题型已切换为自定义题。',
    customCleared: '自定义题已删除，题型切回数学题。',
    customInvalid: '格式不对，请重新发送。需要 3 个不重复、且和正确答案不同的错误选项，用逗号分隔。',
    cancelled: '已取消。',
    statsBody: (s) => `📊 验证数据\n\n✅ 通过：${s.passed}\n🚫 未通过：${s.failed}\n⏳ 超时：${s.timeout}\n⌛ 进行中：${s.pending}`,
    failedEmpty: '暂无未通过记录。',
    failedBody: (lines) => `🚫 最近未通过（最多 10 条）\n\n${lines.join('\n')}`,
    clearConfirm: '确定要清理这个群的全部验证记录吗？此操作不可恢复。',
    clearYes: '✅ 确定清理',
    cleared: (n) => `已清理 ${n} 条记录。`,
    challengeOpen: (name, prompt, mins) => `👋 ${name}，欢迎加入！请在 ${mins} 分钟内完成验证，答对才能发言。\n\n${prompt}`,
    challengeDm: (title, prompt, mins) => `你申请加入「${title}」，请在 ${mins} 分钟内完成验证，答对后自动批准。\n\n${prompt}`,
    mathPrompt: (expr) => `请选择正确答案：${expr} = ?`,
    emojiPrompt: (emoji) => `请选择这个表情：${emoji}`,
    stepLine: (step, total) => `（第 ${step}/${total} 题）`,
    passedOpen: (name) => `✅ ${name} 验证通过，欢迎发言！`,
    passedDm: (title) => `✅ 验证通过，你已加入「${title}」。`,
    failedOpen: (name) => `🚫 ${name} 验证未通过，已暂时移出群组，24 小时后可重新加入。`,
    failedDm: '🚫 验证未通过，入群申请已拒绝。',
    notYourQuestion: '这道题不是你的，请等轮到你验证。',
    expired: '这道题已过期。',
    registered: '✅ 已登记本群。管理员私聊我点「我的群组」即可管理验证设置。',
  },
  en: {
    pickLanguage: '请选择语言 / Please choose a language',
    homeTitle: '🛡️ Join Guard · Human Verification',
    homeBody: 'Add me to your group as an admin. New members must answer a multiple-choice question before they can post; in approval groups, applicants get the question in DM and are approved only after passing.\n\nAdmins: tap below to manage your groups — on/off, question type, strict mode, custom question, stats and failed list, all buttons.',
    addToGroup: '➕ Add to group',
    myGroups: '📋 My Groups',
    language: '🌐 语言 / Language',
    help: '❓ How to use',
    helpBody: 'Three steps:\n1. Tap "Add to group" and make me an admin (restrict members, delete messages, invite users).\n2. Come back, tap "My Groups" and pick your group.\n3. Make sure verification is ON; choose a question type or strict mode if you want.\n\nIf I am already in the group but it does not show up, send /start in the group from an admin account to register it, then tap "My Groups" again.',
    noGroups: 'No groups found yet. Tap "Add to group" and make me an admin first, then come back.\nIf I am already in the group, send /start in the group from an admin account to register it.',
    back: '⬅️ Back',
    backHome: '🏠 Home',
    groupPanel: (title) => `🛡️ ${title}`,
    statusLine: (c) => `Verification: ${c.enabled ? '✅ ON' : '⏸️ OFF'} · Type: ${{ math: 'Math', emoji: 'Emoji', custom: 'Custom' }[c.question_type] || 'Math'} · Strict: ${c.strict ? '✅ ON' : 'OFF'} · Language: ${c.language === 'en' ? 'English' : '中文'}`,
    permissionWarn: '⚠️ I do not have enough admin rights in this group (need: restrict members, delete messages, invite users). Without them I will not mute or remove anyone, so verification has no effect. Please grant the rights in group settings.',
    toggleOn: '✅ Turn verification ON',
    toggleOff: '⏸️ Turn verification OFF',
    questionType: '❓ Question type',
    typeMath: '🔢 Math',
    typeEmoji: '🍎 Emoji',
    typeCustom: '✏️ Custom',
    strictOn: '🔒 Strict: ON (2 questions + 24h limits)',
    strictOff: '🔓 Strict: OFF',
    setCustom: '✏️ Set custom question',
    clearCustom: '🗑️ Delete custom question',
    groupLanguage: '🌐 Group language',
    stats: '📊 Stats',
    failedList: '🚫 Failed list',
    clearRecords: '🧹 Clear records',
    notAdmin: 'You are not an admin of this group.',
    saved: 'Saved.',
    customAskQuestion: 'Send the custom question text (e.g. "What is this group\'s entry code?"). Send /cancel to abort.',
    customAskAnswer: 'Got it. Now send the correct answer (short button text).',
    customAskWrong: 'Send 3 wrong options separated by commas (e.g. Option A, Option B, Option C).',
    customSaved: '✅ Custom question saved and selected.',
    customCleared: 'Custom question deleted; type switched back to Math.',
    customInvalid: 'Invalid format. Send 3 distinct wrong options, different from the answer, separated by commas.',
    cancelled: 'Cancelled.',
    statsBody: (s) => `📊 Verification stats\n\n✅ Passed: ${s.passed}\n🚫 Failed: ${s.failed}\n⏳ Timed out: ${s.timeout}\n⌛ In progress: ${s.pending}`,
    failedEmpty: 'No failed records yet.',
    failedBody: (lines) => `🚫 Recent failures (up to 10)\n\n${lines.join('\n')}`,
    clearConfirm: 'Clear all verification records for this group? This cannot be undone.',
    clearYes: '✅ Yes, clear',
    cleared: (n) => `Cleared ${n} records.`,
    challengeOpen: (name, prompt, mins) => `👋 Welcome, ${name}! Please finish verification within ${mins} minutes; you can post after passing.\n\n${prompt}`,
    challengeDm: (title, prompt, mins) => `You applied to join "${title}". Please finish verification within ${mins} minutes; you will be approved automatically after passing.\n\n${prompt}`,
    mathPrompt: (expr) => `Pick the correct answer: ${expr} = ?`,
    emojiPrompt: (emoji) => `Pick this emoji: ${emoji}`,
    stepLine: (step, total) => `(Question ${step}/${total})`,
    passedOpen: (name) => `✅ ${name} passed verification. Welcome!`,
    passedDm: (title) => `✅ Verification passed. You have joined "${title}".`,
    failedOpen: (name) => `🚫 ${name} failed verification and was removed temporarily; they may rejoin after 24 hours.`,
    failedDm: '🚫 Verification failed; your join request was declined.',
    notYourQuestion: 'This question is not for you.',
    expired: 'This question has expired.',
    registered: '✅ Group registered. Admins: DM me and tap "My Groups" to manage verification.',
  },
};

function t(lang) {
  return TEXT[lang === 'en' ? 'en' : 'zh'];
}

function displayName(user) {
  if (!user) return 'User';
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  return name || (user.username ? `@${user.username}` : 'User');
}

function shuffle(arr, random) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- Telegram API ----------

export async function apiCall(env, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const err = new Error(`${method} failed: ${data.description || res.status}`);
    err.telegram = data;
    throw err;
  }
  return data.result;
}

async function apiQuiet(env, method, payload) {
  try {
    return await apiCall(env, method, payload);
  } catch {
    return null;
  }
}

function botId(env) {
  return Number(String(env.BOT_TOKEN || '').split(':')[0]) || 0;
}

const PERM_MUTE = {
  can_send_messages: false, can_send_audios: false, can_send_documents: false,
  can_send_photos: false, can_send_videos: false, can_send_video_notes: false,
  can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false,
  can_add_web_page_previews: false, can_change_info: false,
  can_invite_users: false, can_pin_messages: false,
};
const PERM_FULL = {
  can_send_messages: true, can_send_audios: true, can_send_documents: true,
  can_send_photos: true, can_send_videos: true, can_send_video_notes: true,
  can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true,
  can_add_web_page_previews: true, can_change_info: false,
  can_invite_users: true, can_pin_messages: false,
};
const PERM_PROBATION = {
  ...PERM_FULL,
  can_send_audios: false, can_send_documents: false, can_send_photos: false,
  can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false,
  can_send_polls: false, can_send_other_messages: false,
  can_add_web_page_previews: false,
};

// ---------- D1 store ----------

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS processed_updates (
     update_id INTEGER PRIMARY KEY, received_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS group_configs (
     chat_id TEXT PRIMARY KEY, title TEXT,
     enabled INTEGER NOT NULL DEFAULT 1,
     language TEXT NOT NULL DEFAULT 'zh',
     question_type TEXT NOT NULL DEFAULT 'math',
     strict INTEGER NOT NULL DEFAULT 0,
     custom_question TEXT, custom_answer TEXT,
     custom_wrong_json TEXT NOT NULL DEFAULT '[]',
     bot_status TEXT NOT NULL DEFAULT 'member',
     can_restrict INTEGER NOT NULL DEFAULT 0,
     can_delete INTEGER NOT NULL DEFAULT 0,
     can_invite INTEGER NOT NULL DEFAULT 0,
     registered_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS group_admins (
     chat_id TEXT NOT NULL, user_id TEXT NOT NULL,
     PRIMARY KEY (chat_id, user_id))`,
  `CREATE TABLE IF NOT EXISTS challenges (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     chat_id TEXT NOT NULL, user_id TEXT NOT NULL,
     username TEXT NOT NULL DEFAULT '', display_name TEXT NOT NULL DEFAULT '',
     mode TEXT NOT NULL DEFAULT 'open',
     kind TEXT NOT NULL DEFAULT 'math',
     step INTEGER NOT NULL DEFAULT 1, total_steps INTEGER NOT NULL DEFAULT 1,
     strict INTEGER NOT NULL DEFAULT 0,
     answer TEXT NOT NULL, options_json TEXT NOT NULL DEFAULT '[]',
     message_chat_id TEXT, message_id INTEGER, record_id INTEGER,
     status TEXT NOT NULL DEFAULT 'pending',
     created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
     resolved_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_challenges_pending ON challenges (status, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_challenges_chat_user ON challenges (chat_id, user_id, status)`,
  `CREATE TABLE IF NOT EXISTS records (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     chat_id TEXT NOT NULL, user_id TEXT NOT NULL,
     username TEXT NOT NULL DEFAULT '', display_name TEXT NOT NULL DEFAULT '',
     result TEXT NOT NULL DEFAULT 'pending',
     mode TEXT NOT NULL DEFAULT 'open',
     created_at INTEGER NOT NULL, resolved_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_records_chat_result ON records (chat_id, result, id)`,
  `CREATE TABLE IF NOT EXISTS panel_states (
     user_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, step TEXT NOT NULL,
     draft_json TEXT NOT NULL DEFAULT '{}',
     updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS user_languages (
     user_id TEXT PRIMARY KEY, language TEXT NOT NULL DEFAULT 'zh',
     updated_at INTEGER NOT NULL)`,
];

const schemaReadyFor = new WeakMap();
export function ensureSchema(env) {
  let ready = schemaReadyFor.get(env.DB);
  if (!ready) {
    ready = (async () => {
      for (const sql of SCHEMA) await env.DB.prepare(sql).run();
    })().catch((err) => { schemaReadyFor.delete(env.DB); throw err; });
    schemaReadyFor.set(env.DB, ready);
  }
  return ready;
}

async function dbRun(env, sql, ...args) {
  return env.DB.prepare(sql).bind(...args).run();
}
async function dbFirst(env, sql, ...args) {
  return env.DB.prepare(sql).bind(...args).first();
}
async function dbAll(env, sql, ...args) {
  const res = await env.DB.prepare(sql).bind(...args).all();
  return (res && res.results) || [];
}

async function getConfig(env, chatId) {
  return dbFirst(env, 'SELECT * FROM group_configs WHERE chat_id = ?', String(chatId));
}

async function upsertConfig(env, chatId, title, now, language) {
  const existing = await getConfig(env, chatId);
  if (existing) {
    if (title && title !== existing.title) {
      await dbRun(env, 'UPDATE group_configs SET title = ?, updated_at = ? WHERE chat_id = ?', title, now, String(chatId));
      existing.title = title;
    }
    return existing;
  }
  await dbRun(env,
    `INSERT INTO group_configs (chat_id, title, language, registered_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    String(chatId), title || null, language === 'en' ? 'en' : 'zh', now, now);
  return getConfig(env, chatId);
}

async function updateConfig(env, chatId, fields, now) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  await dbRun(env, `UPDATE group_configs SET ${sets}, updated_at = ? WHERE chat_id = ?`,
    ...keys.map((k) => fields[k]), now, String(chatId));
}

async function getUserLanguage(env, userId) {
  const row = await dbFirst(env, 'SELECT language FROM user_languages WHERE user_id = ?', String(userId));
  return row ? row.language : null;
}

async function setUserLanguage(env, userId, language, now) {
  await dbRun(env,
    `INSERT INTO user_languages (user_id, language, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET language = excluded.language, updated_at = excluded.updated_at`,
    String(userId), language, now);
}

function permissionOk(cfg) {
  return cfg && cfg.bot_status === 'administrator' && cfg.can_restrict && cfg.can_delete && cfg.can_invite;
}

async function refreshBotPermissions(env, chatId, now) {
  const me = await apiQuiet(env, 'getChatMember', { chat_id: chatId, user_id: botId(env) });
  if (!me) return getConfig(env, chatId);
  await updateConfig(env, chatId, {
    bot_status: me.status || 'member',
    can_restrict: me.can_restrict_members ? 1 : 0,
    can_delete: me.can_delete_messages ? 1 : 0,
    can_invite: me.can_invite_users ? 1 : 0,
  }, now);
  return getConfig(env, chatId);
}

async function refreshAdmins(env, chatId) {
  const admins = await apiQuiet(env, 'getChatAdministrators', { chat_id: chatId });
  if (!Array.isArray(admins)) return;
  await dbRun(env, 'DELETE FROM group_admins WHERE chat_id = ?', String(chatId));
  for (const a of admins) {
    if (a.user && !a.user.is_bot) {
      await dbRun(env, 'INSERT OR IGNORE INTO group_admins (chat_id, user_id) VALUES (?, ?)',
        String(chatId), String(a.user.id));
    }
  }
}

async function isGroupAdmin(env, chatId, userId) {
  const member = await apiQuiet(env, 'getChatMember', { chat_id: chatId, user_id: userId });
  return !!member && (member.status === 'administrator' || member.status === 'creator');
}

// ---------- Questions ----------

export function makeQuestion(kind, cfg, lang, random = Math.random) {
  const L = t(lang);
  if (kind === 'emoji') {
    const pool = shuffle(EMOJIS, random);
    const answer = pool[0];
    return { prompt: L.emojiPrompt(answer), answer, options: shuffle(pool.slice(0, 4), random) };
  }
  if (kind === 'custom' && cfg && cfg.custom_question && cfg.custom_answer) {
    let wrong = [];
    try { wrong = JSON.parse(cfg.custom_wrong_json || '[]'); } catch { wrong = []; }
    wrong = wrong.filter((w) => w && w !== cfg.custom_answer).slice(0, 3);
    if (wrong.length === 3) {
      return {
        prompt: cfg.custom_question,
        answer: cfg.custom_answer,
        options: shuffle([cfg.custom_answer, ...wrong], random),
      };
    }
    // Custom question incomplete: fall back to math rather than locking people out.
  }
  const a = 2 + Math.floor(random() * 18);
  const b = 2 + Math.floor(random() * 18);
  const op = ['+', '-', '×'][Math.floor(random() * 3)];
  const value = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const options = new Set([value]);
  for (const delta of shuffle([1, -1, 2, -2, 10, -10, 3, -3], random)) {
    if (options.size >= 4) break;
    options.add(value + delta);
  }
  return {
    prompt: L.mathPrompt(`${a} ${op} ${b}`),
    answer: String(value),
    options: shuffle([...options].map(String), random),
  };
}

function questionKinds(cfg) {
  const primary = ['math', 'emoji', 'custom'].includes(cfg.question_type) ? cfg.question_type : 'math';
  if (!cfg.strict) return [primary];
  const second = primary === 'math' ? 'emoji' : 'math';
  return [primary, second];
}

async function createChallenge(env, { cfg, user, mode, step, kinds, recordId, now, random }) {
  const kind = kinds[step - 1];
  const q = makeQuestion(kind, cfg, cfg.language, random);
  const res = await dbRun(env,
    `INSERT INTO challenges (chat_id, user_id, username, display_name, mode, kind,
       step, total_steps, strict, answer, options_json, record_id, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    String(cfg.chat_id), String(user.id), user.username || '', displayName(user),
    mode, kind, step, kinds.length, cfg.strict ? 1 : 0,
    q.answer, JSON.stringify(q.options), recordId, now, now + CHALLENGE_TIMEOUT_SECONDS * 1000);
  const id = res && res.meta ? res.meta.last_row_id : null;
  return { id, question: q, kind, step, totalSteps: kinds.length };
}

function challengeKeyboard(challenge) {
  const buttons = challenge.question.options.map((opt, i) => ({
    text: opt, callback_data: `ans:${challenge.id}:${i}`,
  }));
  return { inline_keyboard: [buttons.slice(0, 2), buttons.slice(2, 4)] };
}

async function sendChallenge(env, cfg, user, mode, challenge) {
  const L = t(cfg.language);
  const mins = Math.round(CHALLENGE_TIMEOUT_SECONDS / 60);
  const stepNote = challenge.totalSteps > 1 ? ` ${L.stepLine(challenge.step, challenge.totalSteps)}` : '';
  const text = mode === 'join_request'
    ? L.challengeDm(cfg.title || cfg.chat_id, challenge.question.prompt, mins) + stepNote
    : L.challengeOpen(displayName(user), challenge.question.prompt, mins) + stepNote;
  const targetChat = mode === 'join_request' ? user.id : cfg.chat_id;
  const sent = await apiQuiet(env, 'sendMessage', {
    chat_id: targetChat, text, reply_markup: challengeKeyboard(challenge),
  });
  if (sent) {
    await dbRun(env, 'UPDATE challenges SET message_chat_id = ?, message_id = ? WHERE id = ?',
      String(targetChat), sent.message_id, challenge.id);
  }
  return sent;
}

async function startVerification(env, cfg, user, mode, now, random) {
  // One pending challenge per user per group: replace any stale one.
  await dbRun(env,
    `UPDATE challenges SET status = 'superseded', resolved_at = ?
     WHERE chat_id = ? AND user_id = ? AND status = 'pending'`,
    now, String(cfg.chat_id), String(user.id));
  const rec = await dbRun(env,
    `INSERT INTO records (chat_id, user_id, username, display_name, mode, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    String(cfg.chat_id), String(user.id), user.username || '', displayName(user), mode, now);
  const recordId = rec && rec.meta ? rec.meta.last_row_id : null;
  const kinds = questionKinds(cfg);
  const challenge = await createChallenge(env, { cfg, user, mode, step: 1, kinds, recordId, now, random });
  await sendChallenge(env, cfg, user, mode, challenge);
  return challenge;
}

async function resolveRecord(env, recordId, result, now) {
  if (!recordId) return;
  await dbRun(env, 'UPDATE records SET result = ?, resolved_at = ? WHERE id = ?', result, now, recordId);
}

async function deleteChallengeMessage(env, challenge) {
  if (challenge.message_chat_id && challenge.message_id) {
    await apiQuiet(env, 'deleteMessage', {
      chat_id: challenge.message_chat_id, message_id: challenge.message_id,
    });
  }
}

async function passVerification(env, cfg, challenge, now) {
  const L = t(cfg.language);
  const user = { id: challenge.user_id, username: challenge.username, first_name: challenge.display_name };
  await deleteChallengeMessage(env, challenge);
  if (challenge.mode === 'join_request') {
    await apiQuiet(env, 'approveChatJoinRequest', { chat_id: cfg.chat_id, user_id: Number(challenge.user_id) });
    await apiQuiet(env, 'sendMessage', { chat_id: challenge.user_id, text: L.passedDm(cfg.title || cfg.chat_id) });
  } else {
    if (challenge.strict) {
      await apiQuiet(env, 'restrictChatMember', {
        chat_id: cfg.chat_id, user_id: Number(challenge.user_id),
        permissions: PERM_PROBATION,
        until_date: Math.floor(now / 1000) + PROBATION_SECONDS,
      });
    } else {
      await apiQuiet(env, 'restrictChatMember', {
        chat_id: cfg.chat_id, user_id: Number(challenge.user_id), permissions: PERM_FULL,
      });
    }
    await apiQuiet(env, 'sendMessage', { chat_id: cfg.chat_id, text: L.passedOpen(displayName(user)) });
  }
  await resolveRecord(env, challenge.record_id, 'passed', now);
}

async function failVerification(env, cfg, challenge, now, result = 'failed') {
  const L = t(cfg.language);
  const user = { id: challenge.user_id, username: challenge.username, first_name: challenge.display_name };
  await deleteChallengeMessage(env, challenge);
  if (challenge.mode === 'join_request') {
    await apiQuiet(env, 'declineChatJoinRequest', { chat_id: cfg.chat_id, user_id: Number(challenge.user_id) });
    if (result === 'failed') {
      await apiQuiet(env, 'sendMessage', { chat_id: challenge.user_id, text: L.failedDm });
    }
  } else {
    await apiQuiet(env, 'banChatMember', {
      chat_id: cfg.chat_id, user_id: Number(challenge.user_id),
      until_date: Math.floor(now / 1000) + BAN_SECONDS,
    });
    if (result === 'failed') {
      await apiQuiet(env, 'sendMessage', { chat_id: cfg.chat_id, text: L.failedOpen(displayName(user)) });
    }
  }
  await resolveRecord(env, challenge.record_id, result, now);
}

async function handleAnswer(env, callback, now, random) {
  const [, idStr, idxStr] = String(callback.data || '').split(':');
  const challenge = await dbFirst(env, 'SELECT * FROM challenges WHERE id = ?', Number(idStr));
  const answer = (text, alert = false) => apiQuiet(env, 'answerCallbackQuery', {
    callback_query_id: callback.id, text, show_alert: alert,
  });
  if (!challenge || challenge.status !== 'pending') {
    const lang = (await getUserLanguage(env, callback.from.id)) || 'zh';
    await answer(t(lang).expired, true);
    return;
  }
  const cfg = await getConfig(env, challenge.chat_id);
  const L = t(cfg ? cfg.language : 'zh');
  if (String(callback.from.id) !== String(challenge.user_id)) {
    await answer(L.notYourQuestion, true);
    return;
  }
  if (now > challenge.expires_at) {
    await dbRun(env, "UPDATE challenges SET status = 'timeout', resolved_at = ? WHERE id = ?", now, challenge.id);
    if (cfg) await failVerification(env, cfg, challenge, now, 'timeout');
    await answer(L.expired, true);
    return;
  }
  let options = [];
  try { options = JSON.parse(challenge.options_json || '[]'); } catch { options = []; }
  const picked = options[Number(idxStr)];
  if (picked !== challenge.answer) {
    await dbRun(env, "UPDATE challenges SET status = 'failed', resolved_at = ? WHERE id = ?", now, challenge.id);
    if (cfg) await failVerification(env, cfg, challenge, now, 'failed');
    await answer('🚫');
    return;
  }
  await dbRun(env, "UPDATE challenges SET status = 'passed', resolved_at = ? WHERE id = ?", now, challenge.id);
  await answer('✅');
  if (!cfg) return;
  if (challenge.step < challenge.total_steps) {
    await deleteChallengeMessage(env, challenge);
    const kinds = questionKinds(cfg);
    const user = { id: challenge.user_id, username: challenge.username, first_name: challenge.display_name };
    const next = await createChallenge(env, {
      cfg, user, mode: challenge.mode, step: challenge.step + 1,
      kinds, recordId: challenge.record_id, now, random,
    });
    await sendChallenge(env, cfg, user, challenge.mode, next);
    return;
  }
  await passVerification(env, cfg, challenge, now);
}

// Expire pending challenges. Called from the cron trigger; safe to call often.
export async function runTimeoutTick(env, now = Date.now()) {
  await ensureSchema(env);
  const expired = await dbAll(env,
    "SELECT * FROM challenges WHERE status = 'pending' AND expires_at <= ? ORDER BY id LIMIT 100", now);
  for (const challenge of expired) {
    const claim = await dbRun(env,
      "UPDATE challenges SET status = 'timeout', resolved_at = ? WHERE id = ? AND status = 'pending'",
      now, challenge.id);
    if (!claim || !claim.meta || claim.meta.changes !== 1) continue;
    const cfg = await getConfig(env, challenge.chat_id);
    if (cfg) await failVerification(env, cfg, challenge, now, 'timeout');
  }
  await dbRun(env, 'DELETE FROM processed_updates WHERE received_at < ?', now - 7 * 86400 * 1000);
  return expired.length;
}

// ---------- DM admin panel ----------

function btn(text, data) {
  return { text, callback_data: data };
}

async function botUsername(env) {
  if (env.BOT_USERNAME) return String(env.BOT_USERNAME).replace(/^@/, '');
  const me = await apiQuiet(env, 'getMe', {});
  return me && me.username ? me.username : '';
}

async function homeView(env, lang) {
  const L = t(lang);
  const username = await botUsername(env);
  const rows = [];
  if (username) {
    rows.push([{
      text: L.addToGroup,
      url: `https://t.me/${username}?startgroup&admin=restrict_members+delete_messages+invite_users`,
    }]);
  }
  rows.push([btn(L.myGroups, 'groups')]);
  rows.push([btn(L.help, 'help'), btn(L.language, 'lang')]);
  return { text: `${L.homeTitle}\n\n${L.homeBody}`, reply_markup: { inline_keyboard: rows } };
}

async function sendView(env, chatId, view, messageId) {
  if (messageId) {
    const edited = await apiQuiet(env, 'editMessageText', {
      chat_id: chatId, message_id: messageId, text: view.text, reply_markup: view.reply_markup,
    });
    if (edited) return edited;
  }
  return apiQuiet(env, 'sendMessage', { chat_id: chatId, text: view.text, reply_markup: view.reply_markup });
}

async function groupsView(env, userId, lang, now) {
  const L = t(lang);
  const rows = await dbAll(env,
    `SELECT c.* FROM group_configs c
     JOIN group_admins a ON a.chat_id = c.chat_id
     WHERE a.user_id = ? ORDER BY c.registered_at LIMIT 30`, String(userId));
  const verified = [];
  for (const cfg of rows) {
    // Re-verify live; never reveal a group the tapper no longer admins.
    if (await isGroupAdmin(env, cfg.chat_id, userId)) verified.push(cfg);
  }
  if (!verified.length) {
    return {
      text: L.noGroups,
      reply_markup: { inline_keyboard: [[btn(L.backHome, 'home')]] },
    };
  }
  return {
    text: L.myGroups,
    reply_markup: {
      inline_keyboard: [
        ...verified.map((cfg) => [btn(cfg.title || cfg.chat_id, `g:${cfg.chat_id}`)]),
        [btn(L.backHome, 'home')],
      ],
    },
  };
}

async function groupPanelView(env, cfg, lang) {
  const L = t(lang);
  let text = `${L.groupPanel(cfg.title || cfg.chat_id)}\n\n${L.statusLine(cfg)}`;
  if (!permissionOk(cfg)) text += `\n\n${L.permissionWarn}`;
  const rows = [
    [btn(cfg.enabled ? L.toggleOff : L.toggleOn, `tgl:${cfg.chat_id}`)],
    [btn(`${cfg.question_type === 'math' ? '✅ ' : ''}${L.typeMath}`, `qtype:${cfg.chat_id}:math`),
     btn(`${cfg.question_type === 'emoji' ? '✅ ' : ''}${L.typeEmoji}`, `qtype:${cfg.chat_id}:emoji`),
     btn(`${cfg.question_type === 'custom' ? '✅ ' : ''}${L.typeCustom}`, `qtype:${cfg.chat_id}:custom`)],
    [btn(cfg.strict ? L.strictOn : L.strictOff, `strict:${cfg.chat_id}`)],
    [btn(L.setCustom, `custom:${cfg.chat_id}`)],
  ];
  if (cfg.custom_question) rows.push([btn(L.clearCustom, `customclear:${cfg.chat_id}`)]);
  rows.push([btn(L.stats, `stats:${cfg.chat_id}`), btn(L.failedList, `failed:${cfg.chat_id}`)]);
  rows.push([btn(L.groupLanguage, `glang:${cfg.chat_id}`), btn(L.clearRecords, `clear:${cfg.chat_id}`)]);
  rows.push([btn(L.back, 'groups')]);
  return { text, reply_markup: { inline_keyboard: rows } };
}

async function requireAdminPanel(env, callback, chatId, lang) {
  if (await isGroupAdmin(env, chatId, callback.from.id)) return true;
  await apiQuiet(env, 'answerCallbackQuery', {
    callback_query_id: callback.id, text: t(lang).notAdmin, show_alert: true,
  });
  return false;
}

async function handlePanelCallback(env, callback, now, random) {
  const data = String(callback.data || '');
  const userId = callback.from.id;
  const chatId = callback.message ? callback.message.chat.id : userId;
  const messageId = callback.message ? callback.message.message_id : null;
  let lang = await getUserLanguage(env, userId);

  if (data.startsWith('setlang:')) {
    lang = data.split(':')[1] === 'en' ? 'en' : 'zh';
    await setUserLanguage(env, userId, lang, now);
    await apiQuiet(env, 'answerCallbackQuery', { callback_query_id: callback.id });
    await sendView(env, chatId, await homeView(env, lang), messageId);
    return;
  }
  if (!lang) lang = env.DEFAULT_LANGUAGE === 'en' ? 'en' : 'zh';
  const L = t(lang);
  const ack = (text) => apiQuiet(env, 'answerCallbackQuery', { callback_query_id: callback.id, text });

  if (data === 'home') { await ack(); await sendView(env, chatId, await homeView(env, lang), messageId); return; }
  if (data === 'help') {
    await ack();
    await sendView(env, chatId, {
      text: L.helpBody,
      reply_markup: { inline_keyboard: [[btn(L.backHome, 'home')]] },
    }, messageId);
    return;
  }
  if (data === 'lang') {
    await ack();
    await sendView(env, chatId, {
      text: L.pickLanguage,
      reply_markup: { inline_keyboard: [[btn('中文', 'setlang:zh'), btn('English', 'setlang:en')]] },
    }, messageId);
    return;
  }
  if (data === 'groups') { await ack(); await sendView(env, chatId, await groupsView(env, userId, lang, now), messageId); return; }

  const parts = data.split(':');
  const action = parts[0];
  const groupId = parts[1];
  if (!groupId) { await ack(); return; }
  if (!(await requireAdminPanel(env, callback, groupId, lang))) return;
  let cfg = await upsertConfig(env, groupId, null, now, lang);
  cfg = await refreshBotPermissions(env, groupId, now);

  if (action === 'g') {
    await ack();
    await sendView(env, chatId, await groupPanelView(env, cfg, lang), messageId);
  } else if (action === 'tgl') {
    await updateConfig(env, groupId, { enabled: cfg.enabled ? 0 : 1 }, now);
    await ack(L.saved);
    await sendView(env, chatId, await groupPanelView(env, await getConfig(env, groupId), lang), messageId);
  } else if (action === 'qtype') {
    const type = parts[2];
    if (type === 'custom' && !cfg.custom_question) {
      await ack();
      await startCustomSetup(env, userId, groupId, lang, now);
      return;
    }
    await updateConfig(env, groupId, { question_type: type }, now);
    await ack(L.saved);
    await sendView(env, chatId, await groupPanelView(env, await getConfig(env, groupId), lang), messageId);
  } else if (action === 'strict') {
    await updateConfig(env, groupId, { strict: cfg.strict ? 0 : 1 }, now);
    await ack(L.saved);
    await sendView(env, chatId, await groupPanelView(env, await getConfig(env, groupId), lang), messageId);
  } else if (action === 'glang') {
    await updateConfig(env, groupId, { language: cfg.language === 'en' ? 'zh' : 'en' }, now);
    await ack(L.saved);
    await sendView(env, chatId, await groupPanelView(env, await getConfig(env, groupId), lang), messageId);
  } else if (action === 'custom') {
    await ack();
    await startCustomSetup(env, userId, groupId, lang, now);
  } else if (action === 'customclear') {
    await updateConfig(env, groupId, {
      custom_question: null, custom_answer: null, custom_wrong_json: '[]',
      question_type: cfg.question_type === 'custom' ? 'math' : cfg.question_type,
    }, now);
    await ack(L.customCleared);
    await sendView(env, chatId, await groupPanelView(env, await getConfig(env, groupId), lang), messageId);
  } else if (action === 'stats') {
    const rows = await dbAll(env,
      'SELECT result, COUNT(*) AS n FROM records WHERE chat_id = ? GROUP BY result', String(groupId));
    const s = { passed: 0, failed: 0, timeout: 0, pending: 0 };
    for (const r of rows) if (r.result in s) s[r.result] = r.n;
    await ack();
    await sendView(env, chatId, {
      text: L.statsBody(s),
      reply_markup: { inline_keyboard: [[btn(L.back, `g:${groupId}`)]] },
    }, messageId);
  } else if (action === 'failed') {
    const rows = await dbAll(env,
      `SELECT * FROM records WHERE chat_id = ? AND result IN ('failed', 'timeout')
       ORDER BY id DESC LIMIT 10`, String(groupId));
    const lines = rows.map((r) => {
      const when = new Date(r.created_at).toISOString().slice(0, 16).replace('T', ' ');
      const who = r.username ? `@${r.username}` : (r.display_name || r.user_id);
      return `${when} · ${who} · ${r.result}`;
    });
    await ack();
    await sendView(env, chatId, {
      text: lines.length ? L.failedBody(lines) : L.failedEmpty,
      reply_markup: { inline_keyboard: [[btn(L.back, `g:${groupId}`)]] },
    }, messageId);
  } else if (action === 'clear') {
    await ack();
    await sendView(env, chatId, {
      text: L.clearConfirm,
      reply_markup: {
        inline_keyboard: [[btn(L.clearYes, `clearok:${groupId}`)], [btn(L.back, `g:${groupId}`)]],
      },
    }, messageId);
  } else if (action === 'clearok') {
    const res = await dbRun(env, 'DELETE FROM records WHERE chat_id = ?', String(groupId));
    const n = res && res.meta ? res.meta.changes : 0;
    await ack(L.cleared(n));
    await sendView(env, chatId, await groupPanelView(env, await getConfig(env, groupId), lang), messageId);
  } else {
    await ack();
  }
}

async function startCustomSetup(env, userId, groupId, lang, now) {
  await dbRun(env,
    `INSERT INTO panel_states (user_id, chat_id, step, draft_json, updated_at, expires_at)
     VALUES (?, ?, 'custom_question', '{}', ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET chat_id = excluded.chat_id, step = excluded.step,
       draft_json = '{}', updated_at = excluded.updated_at, expires_at = excluded.expires_at`,
    String(userId), String(groupId), now, now + PANEL_STATE_TTL_MS);
  await apiQuiet(env, 'sendMessage', { chat_id: userId, text: t(lang).customAskQuestion });
}

async function handlePanelText(env, message, now) {
  const userId = message.from.id;
  const lang = (await getUserLanguage(env, userId)) || (env.DEFAULT_LANGUAGE === 'en' ? 'en' : 'zh');
  const L = t(lang);
  const state = await dbFirst(env, 'SELECT * FROM panel_states WHERE user_id = ?', String(userId));
  const text = String(message.text || '').trim();
  if (!state || now > state.expires_at) {
    if (state) await dbRun(env, 'DELETE FROM panel_states WHERE user_id = ?', String(userId));
    return false;
  }
  if (text === '/cancel') {
    await dbRun(env, 'DELETE FROM panel_states WHERE user_id = ?', String(userId));
    await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.cancelled });
    return true;
  }
  if (!(await isGroupAdmin(env, state.chat_id, userId))) {
    await dbRun(env, 'DELETE FROM panel_states WHERE user_id = ?', String(userId));
    await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.notAdmin });
    return true;
  }
  let draft = {};
  try { draft = JSON.parse(state.draft_json || '{}'); } catch { draft = {}; }
  const saveState = (step) => dbRun(env,
    'UPDATE panel_states SET step = ?, draft_json = ?, updated_at = ?, expires_at = ? WHERE user_id = ?',
    step, JSON.stringify(draft), now, now + PANEL_STATE_TTL_MS, String(userId));

  if (state.step === 'custom_question') {
    if (!text || text.length > 300) {
      await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.customAskQuestion });
      return true;
    }
    draft.question = text;
    await saveState('custom_answer');
    await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.customAskAnswer });
    return true;
  }
  if (state.step === 'custom_answer') {
    if (!text || text.length > 60) {
      await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.customAskAnswer });
      return true;
    }
    draft.answer = text;
    await saveState('custom_wrong');
    await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.customAskWrong });
    return true;
  }
  if (state.step === 'custom_wrong') {
    const wrong = text.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    const unique = [...new Set(wrong)];
    if (unique.length !== 3 || unique.includes(draft.answer) || unique.some((w) => w.length > 60)) {
      await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.customInvalid });
      return true;
    }
    await updateConfig(env, state.chat_id, {
      custom_question: draft.question, custom_answer: draft.answer,
      custom_wrong_json: JSON.stringify(unique), question_type: 'custom',
    }, now);
    await dbRun(env, 'DELETE FROM panel_states WHERE user_id = ?', String(userId));
    await apiQuiet(env, 'sendMessage', { chat_id: userId, text: L.customSaved });
    const cfg = await getConfig(env, state.chat_id);
    await sendView(env, userId, await groupPanelView(env, cfg, lang));
    return true;
  }
  return false;
}

// ---------- Update dispatch ----------

async function registerGroup(env, chat, now, language) {
  const cfg = await upsertConfig(env, chat.id, chat.title || null, now, language);
  await refreshAdmins(env, chat.id);
  return refreshBotPermissions(env, chat.id, now) || cfg;
}

export async function dispatchUpdate(env, update, now = Date.now(), random = Math.random) {
  await ensureSchema(env);
  if (update.update_id != null) {
    const res = await dbRun(env,
      'INSERT OR IGNORE INTO processed_updates (update_id, received_at) VALUES (?, ?)',
      update.update_id, now);
    if (res && res.meta && res.meta.changes === 0) return; // duplicate delivery
  }

  if (update.callback_query) {
    const cb = update.callback_query;
    if (String(cb.data || '').startsWith('ans:')) await handleAnswer(env, cb, now, random);
    else await handlePanelCallback(env, cb, now, random);
    return;
  }

  if (update.my_chat_member) {
    const m = update.my_chat_member;
    if (m.chat && (m.chat.type === 'group' || m.chat.type === 'supergroup')) {
      const cfg = await upsertConfig(env, m.chat.id, m.chat.title || null, now);
      const status = m.new_chat_member && m.new_chat_member.status;
      const member = m.new_chat_member || {};
      await updateConfig(env, m.chat.id, {
        bot_status: status || 'member',
        can_restrict: member.can_restrict_members ? 1 : 0,
        can_delete: member.can_delete_messages ? 1 : 0,
        can_invite: member.can_invite_users ? 1 : 0,
      }, now);
      if (status === 'administrator') await refreshAdmins(env, m.chat.id);
      void cfg;
    }
    return;
  }

  if (update.chat_member) {
    const m = update.chat_member;
    const chat = m.chat;
    const user = m.new_chat_member && m.new_chat_member.user;
    if (!chat || !user || user.is_bot || SERVICE_USER_IDS.has(String(user.id))) return;
    const oldStatus = m.old_chat_member && m.old_chat_member.status;
    const newStatus = m.new_chat_member && m.new_chat_member.status;
    if (newStatus === 'administrator' || newStatus === 'creator') {
      await dbRun(env, 'INSERT OR IGNORE INTO group_admins (chat_id, user_id) VALUES (?, ?)',
        String(chat.id), String(user.id));
      return;
    }
    const joined = newStatus === 'member'
      && ['left', 'kicked', 'restricted', undefined].includes(oldStatus);
    if (!joined) return;
    const cfg = await registerGroup(env, chat, now);
    if (!cfg.enabled || !permissionOk(cfg)) return; // fail-open without rights
    await apiQuiet(env, 'restrictChatMember', {
      chat_id: chat.id, user_id: user.id, permissions: PERM_MUTE,
    });
    await startVerification(env, cfg, user, 'open', now, random);
    return;
  }

  if (update.chat_join_request) {
    const req = update.chat_join_request;
    const chat = req.chat;
    const user = req.from;
    if (!chat || !user || user.is_bot) return;
    const cfg = await registerGroup(env, chat, now);
    if (!cfg.enabled || !permissionOk(cfg)) return; // leave request for admins
    await startVerification(env, cfg, user, 'join_request', now, random);
    return;
  }

  if (update.message) {
    const msg = update.message;
    const chat = msg.chat || {};
    const text = String(msg.text || '').trim();
    if (chat.type === 'private' && msg.from) {
      if (await handlePanelText(env, msg, now)) return;
      const lang = await getUserLanguage(env, msg.from.id);
      if (!lang) {
        await apiQuiet(env, 'sendMessage', {
          chat_id: chat.id,
          text: t('zh').pickLanguage,
          reply_markup: { inline_keyboard: [[btn('中文', 'setlang:zh'), btn('English', 'setlang:en')]] },
        });
        return;
      }
      await sendView(env, chat.id, await homeView(env, lang));
      return;
    }
    if ((chat.type === 'group' || chat.type === 'supergroup') && text.startsWith('/start')) {
      const cfg = await registerGroup(env, chat, now);
      await apiQuiet(env, 'sendMessage', { chat_id: chat.id, text: t(cfg.language).registered });
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok', { status: 200 });
    if (url.pathname !== '/webhook' || request.method !== 'POST') {
      return new Response('not found', { status: 404 });
    }
    if (env.WEBHOOK_SECRET
      && request.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) {
      return new Response('unauthorized', { status: 401 });
    }
    let update;
    try {
      update = await request.json();
    } catch {
      return new Response('bad request', { status: 400 });
    }
    await dispatchUpdate(env, update);
    return new Response('ok', { status: 200 });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runTimeoutTick(env));
  },
};
