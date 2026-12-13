const request = require("supertest");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createApp } = require("../server");

describe("verified email accounts", () => {
  let dataDir, app, inbox;
  const email = "reader+test@example.org";
  const credentials = { name: "reader", password: "test-secret" };
  const next = "new-password";
  const sendCode = (agent, purpose, address = email) =>
    agent.post("/api/account/email-code").send({ email: address, purpose });
  beforeEach(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "kht-email-"));
    inbox = [];
    app = createApp({ dataDir, sendAccountCode: async message => inbox.push(message) }).app;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  async function register(agent) {
    await sendCode(agent, "register", email.toUpperCase()).expect(202);
    const code = inbox.at(-1).code;
    expect(code).toMatch(/^[0-9]{8}$/);
    return (await agent.post("/api/register").send({ ...credentials, email, code }).expect(201)).body.user;
  }
  it("requires verification even for older clients, keeps the address private and rejects duplicate registrations", async () => {
    const agent = request.agent(app);
    await agent.post("/api/register").send(credentials).expect(400);
    await sendCode(agent, "register", "a@example.org,b@other.net").expect(400);
    const user = await register(agent);
    expect(user).toEqual({ id: expect.any(String), name: credentials.name, emailBound: true });
    const me = await agent.get("/api/me").expect(200);
    expect(me.body.user).toEqual(user);
    expect((await agent.get("/api/account/export").expect(200)).text).not.toContain(email);
    await agent.post("/api/register").send({ ...credentials, name: "reader2", email, code: inbox[0].code }).expect(400);
    await agent.post("/api/login").send({ ...credentials, name: email.toUpperCase() }).expect(200);
    await agent.post("/api/account/bind-email").set("X-Action-Account", user.id).send({ email }).expect(409);
  });
  it("keeps old accounts and sessions until reset, checks binding ownership and revokes every previous session", async () => {
    const old = createApp({ dataDir }).app;
    const registration = await request(old).post("/api/register").send(credentials).expect(201);
    const id = registration.body.user.id;
    const cookie = registration.headers["set-cookie"][0].split(";")[0];
    const file = path.join(dataDir, "sessions.json");
    const sessions = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const session of Object.values(sessions)) delete session.authVersion;
    fs.writeFileSync(file, JSON.stringify(sessions));
    const state = { version: 3, events: [{ id: "before" }] };
    await request(app).put("/api/state").set("Cookie", cookie).send(state).expect(200);
    const agent = request.agent(app);
    await agent.post("/api/login").send(credentials).expect(200);
    const bind = (owner, password, code) => agent.post("/api/account/bind-email")
      .set("X-Action-Account", owner).send({ email, password, code });
    await sendCode(request(app), "bind").expect(401);
    await sendCode(agent, "bind").set("X-Action-Account", id).expect(202);
    const code = inbox.at(-1).code;
    await bind("other", credentials.password, code).expect(401);
    await bind(id, "not-the-password", code).expect(400);
    await agent.post("/api/register").send({ ...credentials, name: "another", email, code }).expect(400);
    await bind(id, credentials.password, code).expect(200);
    await sendCode(agent, "reset").expect(202);
    const reset = otp => request(app).post("/api/account/reset-password").send({ email, code: otp, password: next });
    await reset(inbox.at(-1).code).expect(200);
    await reset(inbox.at(-1).code).expect(400);
    await agent.get("/api/state").expect(401);
    await request(app).get("/api/me").set("Cookie", cookie).expect(401);
    await agent.post("/api/login").send(credentials).expect(401);
    const login = await agent.post("/api/login").send({ name: email, password: next }).expect(200);
    expect(login.body.user.id).toBe(id);
    expect((await agent.get("/api/state")).body.state).toEqual(state);
  });
  it("limits retries, expires codes, and gives the same response for unknown recovery addresses", async () => {
    const agent = request.agent(app);
    await register(agent);
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const response = await sendCode(agent, "reset").expect(202);
    const unknown = await sendCode(agent, "reset", "other@example.org").expect(202);
    expect(unknown.body).toEqual(response.body);
    expect(inbox).toHaveLength(2);
    await sendCode(agent, "reset").expect(429);
    const reset = code => agent.post("/api/account/reset-password").send({ email, password: next, code });
    const first = inbox.at(-1).code;
    for (let i = 0; i < 5; i++) await reset("00000000").expect(400);
    await reset(first).expect(400);
    now += 61000;
    await sendCode(agent, "reset").expect(202);
    now += 600000;
    await reset(inbox.at(-1).code).expect(400);
    await agent.post("/api/login").send(credentials).expect(200);
  });
  it("does not downgrade to unverified registration when required mail configuration is missing", async () => {
    const unavailable = createApp({ dataDir, requireEmail: true, sendAccountCode: null }).app;
    await request(unavailable).post("/api/register").send(credentials).expect(503);
    await sendCode(request(unavailable), "register").expect(503);
    for (const route of ["habit", "platform", "knowledge"]) {
      await request(app).get("/" + route + "/runtime-config.js").expect(/"emailVerification":true/);
      await request(app).get("/" + route + "/account-form.js").expect(200);
      await request(app).get("/" + route + "/account-form.css").expect(200);
    }
  });
});
