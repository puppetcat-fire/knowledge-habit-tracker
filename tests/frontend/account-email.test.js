const fs = require("node:fs");
const path = require("node:path");

describe.each(["index.html", "platform.html"])("%s verified account form", html => {
  const byId = id => document.getElementById(id);
  beforeEach(() => {
    document.documentElement.innerHTML = fs.readFileSync(path.join(__dirname, "../..", html), "utf8");
    window.KHTRuntime = { emailVerification: true };
    require("../../account-form");
    window.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));
    window.KHTAccountForm.setup({ signedIn: () => false, onFailure: vi.fn() });
  });
  afterEach(() => {
    delete window.KHTRuntime;
    vi.restoreAllMocks();
  });
  it("clears codes between modes and asks for a fresh login after reset", async () => {
    const email = "reader@example.org";
    byId("account-name").value = "reader";
    byId("account-code").value = "12345678";
    byId("account-mode-reset").click();
    expect(byId("account-code").value).toBe("");
    expect(byId("account-name").disabled).toBe(true);
    byId("account-email").value = email;
    byId("account-code").value = "22222222";
    byId("account-password").value = "new-secret";
    byId("account-confirm").value = "different";
    byId("account-submit").click();
    expect(window.fetch).not.toHaveBeenCalled();
    byId("account-confirm").value = "new-secret";
    byId("account-submit").click();
    await vi.waitFor(() => expect(byId("account-submit").textContent).toBe("登录"));
    expect(window.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = window.fetch.mock.calls[0];
    expect(url).toBe("/api/account/reset-password");
    expect(JSON.parse(options.body)).toEqual({ email, code: "22222222", password: "new-secret" });
    expect(byId("account-name").value).toBe(email);
    expect(byId("account-password").value).toBe("");
    expect(byId("account-code").disabled).toBe(true);
  });
  it("shows binding only for an existing signed-in account without email", () => {
    const entry = byId("account-bind");
    expect(entry.hidden).toBe(true);
    window.KHTAccountForm.showBinding({ id: "old", emailBound: false });
    expect(entry.hidden).toBe(false);
    expect(entry.disabled).toBe(false);
    window.KHTAccountForm.showBinding({ id: "old", emailBound: true });
    expect(entry.disabled).toBe(true);
  });
});
