(function () {
  const byId = id => document.getElementById(id);
  const enabled = () => window.KHTRuntime?.emailVerification === true;

  async function post(url, fields, userId) {
    const headers = { "Content-Type": "application/json" };
    if (userId) headers["X-Action-Account"] = userId;
    const response = await window.fetch(url, {
      method: "POST", credentials: "same-origin", headers, body: JSON.stringify(fields)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw new Error(data?.message || "账号服务暂时不可用，请稍后重试。");
    return data;
  }

  function emailFields(prefix, parent, purpose, userId = null) {
    const group = document.createElement("div");
    group.className = "email-fields";
    group.innerHTML = `
      <label class="field"><span>邮箱</span>
        <input id="${prefix}-email" type="email" required autocomplete="email" maxlength="254" placeholder="常用邮箱">
      </label>
      <div class="field">
        <label for="${prefix}-code">邮箱验证码</label>
        <div class="email-code-row">
          <input id="${prefix}-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{8}" placeholder="8 位验证码" required>
          <button id="${prefix}-send-code" type="button">获取验证码</button>
        </div>
      </div>
      <p class="email-tip" role="status"></p>`;
    parent.before(group);
    const email = byId(prefix + "-email");
    const code = byId(prefix + "-code");
    const send = byId(prefix + "-send-code");
    const tip = group.querySelector(".email-tip");
    const cooldowns = new Map();
    let timer, sending = false;
    const key = () => purpose() + ":" + email.value.trim().toLowerCase();
    function update() {
      clearTimeout(timer);
      if (!group.isConnected) return;
      const remaining = Math.ceil(((cooldowns.get(key()) || 0) - Date.now()) / 1000);
      send.disabled = sending || remaining > 0;
      send.textContent = sending ? "请求中…" : remaining > 0 ? remaining + " 秒后重发" : "获取验证码";
      if (remaining > 0) timer = setTimeout(update, 1000);
    }
    function clearCode() {
      code.value = "";
      tip.textContent = "";
      update();
    }
    email.addEventListener("input", clearCode);
    send.addEventListener("click", async () => {
      if (sending || !email.reportValidity()) return;
      const requestKey = key();
      const action = purpose();
      sending = true;
      tip.textContent = "";
      update();
      try {
        await post("/api/account/email-code", { email: email.value.trim(), purpose: action }, userId);
        cooldowns.set(requestKey, Date.now() + 60000);
        if (!group.isConnected || key() !== requestKey) return;
        tip.textContent = action === "reset"
          ? "如果邮箱已绑定，请查收重置验证码，10 分钟内有效。"
          : "如果邮箱可用，请查收验证码，10 分钟内有效。已绑定的邮箱请直接登录。";
        code.focus();
      } catch (error) {
        if (key() === requestKey) tip.textContent = error instanceof TypeError ? "请检查网络后重试。" : error.message;
      } finally {
        sending = false;
        update();
      }
    });
    return {
      show(visible) {
        group.hidden = !visible;
        email.disabled = code.disabled = !visible;
        clearCode();
      },
      values: () => ({ email: email.value.trim(), code: code.value })
    };
  }

  function setup(options) {
    const form = byId("account-form");
    const name = byId("account-name");
    const password = byId("account-password");
    const submit = byId("account-submit");
    const guest = byId("account-guest");
    const errorBox = byId("account-error");
    const buttons = ["register", "login", "reset"].map(key => byId("account-mode-" + key));
    const confirm = byId("account-confirm");
    let mode;
    const fields = enabled() ? emailFields("account", password.parentElement, () => mode) : null;
    buttons[2].hidden = !fields;
    function notice(text) {
      errorBox.textContent = text;
      errorBox.classList.toggle("hidden", !text);
    }
    function setMode(next) {
      const reset = next === "reset";
      const login = next === "login";
      if (mode && next !== mode) password.value = "";
      mode = next;
      buttons.forEach(button => {
        const selected = button.id === "account-mode-" + mode;
        button.classList.toggle("active", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      name.parentElement.hidden = name.disabled = reset;
      name.parentElement.querySelector("span").textContent = login && fields ? "名字或邮箱" : "名字";
      name.maxLength = login ? 254 : 24;
      name.placeholder = login ? (fields ? "注册时的名字或邮箱" : "注册时的名字") : "2–24 个字符";
      name.required = true;
      fields?.show(!login);
      password.required = true;
      password.minLength = 8;
      password.autocomplete = login ? "current-password" : "new-password";
      password.parentElement.querySelector("span").textContent = reset ? "新密码" : "密码";
      confirm.parentElement.hidden = confirm.disabled = !reset;
      confirm.value = "";
      submit.textContent = reset ? "重置密码" : login ? "登录" : "注册并进入";
      byId("reset-help").hidden = !reset;
      notice("");
    }
    buttons.forEach(button => button.addEventListener("click", () => setMode(button.id.slice("account-mode-".length))));
    setMode(options.initialMode || "register");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (submit.disabled || options.signedIn()) return;
      if (mode === "reset" && password.value !== confirm.value) {
        notice("两次输入的新密码不一致。");
        return;
      }
      options.onStart?.();
      const locks = [submit, ...buttons, ...(guest ? [guest] : [])];
      locks.forEach(button => { button.disabled = true; });
      notice("");
      try {
        const payload = { password: password.value };
        if (mode !== "reset") payload.name = name.value.trim();
        if (fields && mode !== "login") Object.assign(payload, fields.values());
        if (mode === "reset") {
          await post("/api/account/reset-password", payload);
          setMode("login");
          name.value = payload.email;
          notice("密码已重置，请用新密码登录。");
          password.focus();
          return;
        }
        const data = await post("/api/" + mode, payload);
        if (!data.user) throw new Error("没有收到账号信息，请重新登录。");
        form.reset();
        await options.onSignedIn(data.user);
      } catch (error) {
        options.onFailure();
        notice(error instanceof TypeError ? "无法连接到账号服务。请稍后再试。本地开发可用 start-product.cmd 启动服务。" : error.message);
      } finally {
        locks.forEach(button => { button.disabled = false; });
      }
    });
  }

  function showBinding(user) {
    const entry = byId("account-bind");
    if (!enabled() || !user || !entry) return;
    entry.hidden = false;
    entry.disabled = !!user.emailBound;
    entry.textContent = user.emailBound ? "已绑定邮箱" : "绑定邮箱";
    entry.onclick = () => {
      const dialog = document.createElement("dialog");
      dialog.className = "bind-dialog";
      dialog.setAttribute("aria-labelledby", "bind-title");
      dialog.innerHTML = `<form class="form" method="dialog">
        <h2 id="bind-title">绑定邮箱</h2>
        <p>验证后，可用这个邮箱登录或重置密码。</p>
        <label class="field"><span>当前密码</span><input id="bind-password" type="password" autocomplete="current-password" required maxlength="72"></label>
        <p role="alert"></p>
        <button class="primary" type="submit">确认绑定</button>
        <button class="account-mode-button" type="button">取消</button>
      </form>`;
      document.body.append(dialog);
      const form = dialog.querySelector("form");
      const submit = form.querySelector("button[type=submit]");
      const cancel = form.querySelector("button[type=button]");
      const message = form.querySelector("[role=alert]");
      const password = byId("bind-password");
      const fields = emailFields("bind", password.parentElement, () => "bind", user.id);
      dialog.addEventListener("close", () => dialog.remove());
      dialog.addEventListener("cancel", event => { if (submit.disabled) event.preventDefault(); });
      cancel.onclick = () => dialog.close();
      form.onsubmit = async event => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = cancel.disabled = true;
        message.textContent = "";
        try {
          await post("/api/account/bind-email", { ...fields.values(), password: password.value }, user.id);
          user.emailBound = true;
          showBinding(user);
          dialog.close();
        } catch (error) {
          message.textContent = error instanceof TypeError ? "连接中断，请刷新后核对绑定状态。" : error.message;
        } finally {
          submit.disabled = cancel.disabled = false;
        }
      };
      dialog.showModal();
    };
  }
  window.KHTAccountForm = { setup, showBinding };
})();
