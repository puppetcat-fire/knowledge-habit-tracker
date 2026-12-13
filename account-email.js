const nodeCrypto = require("node:crypto");

function normalizeEmail(input) {
  if (typeof input !== "string") return "";
  const email = input.trim().toLowerCase();
  const [local, domain, extra] = email.split("@");
  if (email.length > 254 || !local || local.length > 64 || !domain || extra !== undefined ||
      !/^[a-z0-9_+.'%-]+$/.test(local) || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return "";
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9-]{1,63}$/.test(label) || label.startsWith("-") || label.endsWith("-"))) return "";
  return email;
}

function createMailer(key, from) {
  if (!key || !from) return null;
  return async ({ email, purpose, code }) => {
    const action = { register: "注册", reset: "重置密码", bind: "绑定邮箱" }[purpose];
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [email], subject: `点亮 · ${action}验证码`,
        text: `你正在 humansneeds.com ${action}。验证码为 ${code}，10 分钟内有效。请勿转发。如果不是你本人操作，请忽略这封邮件。`
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!result.ok) throw new Error("Email delivery failed");
  };
}

function installAccountEmail(app, config, hooks) {
  const { readUsers, authenticate, writeJsonFile, verifyPassword, hashPassword, authLimiter, sendLimiter, send } = hooks;
  const entries = new Map();
  const secret = nodeCrypto.randomBytes(32);
  const digest = code => nodeCrypto.createHmac("sha256", secret).update(code).digest();
  const invalid = res => res.status(400).json({ ok: false, message: "邮箱或验证码无效，或验证码已过期。" });
  const unavailable = res => res.status(503).json({ ok: false, message: "邮件服务未就绪，请稍后重试。" });
  const keyFor = (purpose, email) => purpose + ":" + email;
  function consume(purpose, email, code, owner) {
    const key = keyFor(purpose, email);
    const entry = entries.get(key);
    if (!entry || entry.owner !== owner || !entry.hash || entry.expires <= Date.now() || entry.attempts <= 0) return false;
    entry.attempts--;
    if (typeof code !== "string" || !/^\d{8}$/.test(code) || !nodeCrypto.timingSafeEqual(entry.hash, digest(code))) return false;
    entries.delete(key);
    return true;
  }

  function bindingUser(req, res) {
    const user = authenticate(config, req);
    if (!user || user.id !== req.get("X-Action-Account")) {
      res.status(401).json({ ok: false, message: "请重新登录后绑定邮箱。" });
    } else if (user.email) {
      res.status(409).json({ ok: false, message: "当前账号已经绑定邮箱。" });
    } else {
      return user;
    }
    return null;
  }

  app.post("/api/account/email-code", sendLimiter, (req, res) => {
    if (!send) return unavailable(res);
    const email = normalizeEmail(req.body?.email);
    const purpose = req.body?.purpose;
    if (!email || !["register", "reset", "bind"].includes(purpose)) {
      return res.status(400).json({ ok: false, message: "请输入有效邮箱。" });
    }
    const user = purpose === "bind" ? bindingUser(req, res) : null;
    if (purpose === "bind" && !user) return;
    const now = Date.now();
    for (const [key, entry] of entries) if (entry.expires <= now) entries.delete(key);
    const key = keyFor(purpose, email);
    if (entries.get(key)?.sentAt + 60000 > now || entries.size >= 10000) {
      return res.status(429).json({ ok: false, message: "请求频繁，请一分钟后再试。" });
    }
    const registered = readUsers(config).find(item => item.email === email);
    const eligible = Boolean(registered) === (purpose === "reset");
    const code = String(nodeCrypto.randomInt(10000000, 100000000));
    const entry = {
      owner: user?.id || registered?.id || null, attempts: 5, sentAt: now,
      expires: now + 600000, hash: eligible ? digest(code) : null
    };
    entries.set(key, entry);
    // 所有地址使用相同的响应和冷却时间，避免通过等待发信结果判断账号是否存在。
    res.status(202).json({ ok: true });
    if (eligible) {
      Promise.resolve().then(() => send({ email, purpose, code })).catch(() => {
        entry.hash = null;
        console.error("Account verification email delivery failed");
      });
    }
  });

  app.post("/api/account/bind-email", authLimiter, (req, res) => {
    if (!send) return unavailable(res);
    const current = bindingUser(req, res);
    if (!current) return;
    const { password, code } = req.body || {};
    const email = normalizeEmail(req.body?.email);
    const users = readUsers(config);
    const user = users.find(item => item.id === current.id);
    if (typeof password !== "string" || password.length > 72 || !verifyPassword(password, user)) {
      return res.status(400).json({ ok: false, message: "当前密码不正确。" });
    }
    if (!email || users.some(item => item.email === email) || !consume("bind", email, code, user.id)) return invalid(res);
    user.email = email;
    writeJsonFile(config.usersPath, users);
    return res.json({ ok: true });
  });

  app.post("/api/account/reset-password", authLimiter, (req, res) => {
    if (!send) return unavailable(res);
    const { password, code } = req.body || {};
    if (typeof password !== "string" || password.length < 8 || password.length > 72) {
      return res.status(400).json({ ok: false, message: "新密码需为 8–72 个字符。" });
    }
    const email = normalizeEmail(req.body?.email);
    const users = readUsers(config);
    const user = users.find(item => item.email === email);
    if (!email || !user || !consume("reset", email, code, user.id)) return invalid(res);
    Object.assign(user, hashPassword(password));
    // 密码与会话版本一次写入，旧登录凭证立即失效。
    user.authVersion = (user.authVersion || 0) + 1;
    writeJsonFile(config.usersPath, users);
    return res.json({ ok: true });
  });

  return function registrationEmail(req, res, users) {
    if (!send) {
      unavailable(res);
      return null;
    }
    const email = normalizeEmail(req.body?.email);
    if (!email || users.some(user => user.email === email) || !consume("register", email, req.body.code, null)) {
      invalid(res);
      return null;
    }
    return email;
  };
}

module.exports = { installAccountEmail, createMailer, normalizeEmail };
