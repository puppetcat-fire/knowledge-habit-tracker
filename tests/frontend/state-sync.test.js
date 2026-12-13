const path = require("path");

function response(state, revision = "r0", status = 200) {
  return { ok: status < 400, status, json: async () => ({ ok: status < 400, state, revision }) };
}

describe("account persistence under interruptions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    document.body.innerHTML = `<div id="save-status" class="hidden"><span id="save-status-message"></span>
      <button id="save-retry"></button><button id="save-export"></button><button id="save-reload"></button></div>`;
    const modulePath = path.join(__dirname, "../../state-sync.js");
    delete require.cache[require.resolve(modulePath)];
    require(modulePath);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("retains a failed save and restores it after reopening, isolated by account", async () => {
    window.fetch = vi.fn().mockResolvedValueOnce(response(null)).mockRejectedValueOnce(new Error("连接中断"));
    const client = new window.KHTStateSync("alice");
    expect(await client.load()).toBeNull();
    expect(document.getElementById("save-status").classList.contains("hidden")).toBe(true);
    client.queue({ version: 3, events: [{ id: "work" }] });
    expect(document.getElementById("save-status").classList.contains("hidden")).toBe(true);
    expect(await client.flush()).toBe(false);
    expect(document.getElementById("save-status").classList.contains("hidden")).toBe(false);
    expect(localStorage.getItem(client.key)).toContain("work");
    expect(document.getElementById("save-retry").hidden).toBe(false);

    window.fetch.mockResolvedValueOnce(response(null));
    const reopened = new window.KHTStateSync("alice");
    expect((await reopened.load()).events).toEqual([{ id: "work" }]);
    window.fetch.mockResolvedValueOnce(response(null));
    expect(await new window.KHTStateSync("bob").load()).toBeNull();
    window.fetch.mockResolvedValueOnce(response(null, "r1"));
    expect(await reopened.flush()).toBe(true);
    expect(document.getElementById("save-status").classList.contains("hidden")).toBe(true);
    expect(localStorage.getItem(client.key)).toBeNull();
    expect(window.fetch.mock.calls.at(-1)[1].headers["If-Match"]).toBe("r0");
  });

  it("keeps another tab's offline edits when a delayed save succeeds", async () => {
    const first = new window.KHTStateSync("alice");
    const second = new window.KHTStateSync("alice");
    window.fetch = vi.fn().mockResolvedValue(response(null));
    await first.load();
    await second.load();
    let acknowledge;
    window.fetch.mockImplementationOnce(() => new Promise((resolve) => { acknowledge = resolve; }));
    first.queue({ version: 3, timer: { singleLog: "第一份" } });
    const writing = first.flush();
    const offline = { version: 3, timer: { singleLog: "第二份" } };
    second.queue(offline);
    acknowledge(response(null, "r1"));
    expect(await writing).toBe(true);
    expect(JSON.parse(localStorage.getItem(second.key))?.state).toEqual(offline);
  });

  it("keeps malformed drafts intact without blocking a valid recovery or uploading damaged data", async () => {
    const client = new window.KHTStateSync("alice");
    const raw = ['{"state":', '{"revision":"r0","state":[]}', '{"revision":"r0","state":{},"priorState":"invalid"}'];
    raw.forEach((value, i) => localStorage.setItem(client.prefix + ":" + i, value));
    const state = { version: 3, events: [{ id: "good" }] };
    localStorage.setItem(client.prefix, JSON.stringify({ revision: "r0", state }));
    window.fetch = vi.fn().mockResolvedValueOnce(response(null)).mockResolvedValueOnce(response(state, "r1"));
    expect(await client.load()).toEqual(state);
    expect(client.conflicts).toHaveLength(raw.length);
    expect(await client.flush()).toBe(true);
    expect(JSON.parse(window.fetch.mock.calls.at(-1)[1].body)).toEqual(state);
    raw.forEach((value, i) => expect(localStorage.getItem(client.prefix + ":" + i)).toBe(value));
  });

  it("does not manufacture an empty state when reading fails", async () => {
    window.fetch = vi.fn().mockResolvedValue(response(null, "r0", 500));
    const client = new window.KHTStateSync("alice");
    await expect(client.load()).rejects.toThrow("读取失败");
    expect(window.fetch).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
  });

  it("keeps an older-format conflicting draft for review while opening the saved version", async () => {
    const draft = { revision: "r0", state: { version: 3, events: [{ id: "offline" }] } };
    localStorage.setItem("knowledge-habit-pending:alice", JSON.stringify(draft));
    window.fetch = vi.fn().mockResolvedValue(response({ version: 3, events: [{ id: "other" }] }, "r1"));
    const client = new window.KHTStateSync("alice");
    expect((await client.load()).events).toEqual([{ id: "other" }]);
    expect(client.conflicts.map((entry) => entry.draft)).toEqual([draft]);
    expect(await client.flush()).toBe(true);
    expect(JSON.parse(localStorage.getItem(client.prefix))).toEqual(draft);
    expect(window.fetch).toHaveBeenCalledTimes(1);
  });

  it("offers competing offline edits for separate review, including after a different tab updates one", async () => {
    const a = new window.KHTStateSync("alice");
    const b = new window.KHTStateSync("alice");
    window.fetch = vi.fn().mockResolvedValue(response(null));
    await a.load();
    await b.load();
    a.queue({ version: 3, timer: { singleLog: "读完第一章" } });
    b.queue({ version: 3, timer: { singleLog: "补充摘录" } });
    const reopened = new window.KHTStateSync("alice");
    expect(await reopened.load()).toBeNull();
    expect(reopened.conflicts).toHaveLength(2);
    expect(reopened.pending).toBeNull();
    const old = reopened.conflicts.find((entry) => entry.key === a.key);
    a.queue({ version: 3, timer: { singleLog: "读完第二章" } });
    expect(reopened.removeIfUnchanged(old)).toBe(false);
    expect(localStorage.getItem(a.key)).toContain("读完第二章");
    expect(localStorage.getItem(b.key)).toContain("补充摘录");
    const other = new window.KHTStateSync("ali");
    await other.load();
    expect(other.conflicts).toHaveLength(0);
    expect(other.pending).toBeNull();
  });

  it("clears a recovered draft whose exact contents were already saved before the receipt was lost", async () => {
    const state = { version: 3, events: [{ id: "committed" }] };
    localStorage.setItem("knowledge-habit-pending:alice", JSON.stringify({ revision: "r0", state }));
    window.fetch = vi.fn().mockResolvedValue(response(state, "r1"));
    const client = new window.KHTStateSync("alice");
    expect(await client.load()).toEqual(state);
    expect(client.revision).toBe("r1");
    expect(await client.flush()).toBe(true);
    expect(localStorage.getItem(client.prefix)).toBeNull();
    expect(window.fetch).toHaveBeenCalledTimes(1);
    expect(window.fetch.mock.calls[0][1].headers["X-Action-Account"]).toBe("alice");
  });

  it("recognizes HTTP errors as failed writes, including stale windows", async () => {
    window.fetch = vi.fn().mockResolvedValueOnce(response(null))
      .mockResolvedValueOnce(response(null, "r1", 409));
    const client = new window.KHTStateSync("alice");
    await client.load();
    client.queue({ version: 3, events: [{ id: "work" }] });
    expect(await client.flush()).toBe(false);
    expect(client.blocked).toBe(true);
    expect(localStorage.getItem(client.key)).toContain("work");
    expect(document.getElementById("save-reload").hidden).toBe(false);
  });

  it("saves edits made during an in-flight write using the returned revision", async () => {
    let finish;
    window.fetch = vi.fn().mockResolvedValueOnce(response(null))
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce(response(null, "r2"));
    const client = new window.KHTStateSync("alice");
    await client.load();
    client.queue({ version: 3, events: [{ id: "first" }] });
    const saving = client.flush();
    client.queue({ version: 3, events: [{ id: "first" }, { id: "second" }] });
    finish(response(null, "r1"));
    expect(await saving).toBe(true);
    expect(window.fetch.mock.calls.at(-1)[1].headers["If-Match"]).toBe("r1");
    expect(JSON.parse(window.fetch.mock.calls.at(-1)[1].body).events).toHaveLength(2);
    expect(client.pending).toBeNull();
  });

  it.each(["retry", "reopen"])("preserves later edits after an earlier write loses its receipt (%s)", async (mode) => {
    const first = { version: 3, events: [{ id: "first" }] };
    const latest = { version: 3, events: [{ id: "second" }, ...first.events] };
    let loseReceipt;
    window.fetch = vi.fn().mockResolvedValueOnce(response(null))
      .mockImplementationOnce(() => new Promise((_, reject) => { loseReceipt = reject; }));
    let client = new window.KHTStateSync("alice");
    await client.load();
    client.queue(first);
    const sending = client.flush();
    client.queue(latest);
    loseReceipt(new Error("没有收到保存结果"));
    expect(await sending).toBe(false);
    expect(JSON.parse(localStorage.getItem(client.key))).toMatchObject({ state: latest, priorState: first });

    if (mode === "reopen") {
      client = new window.KHTStateSync("alice");
      window.fetch.mockResolvedValueOnce(response(first, "r1"));
      expect(await client.load()).toEqual(latest);
    } else {
      window.fetch.mockResolvedValueOnce(response(null, "r1"));
    }
    window.fetch.mockResolvedValueOnce(response(null, "r2"));
    expect(await client.flush()).toBe(true);
    const puts = window.fetch.mock.calls.filter(([, options]) => options.method === "PUT").map(([, options]) => options);
    expect(puts.map((options) => JSON.parse(options.body))).toEqual(mode === "retry" ? [first, first, latest] : [first, latest]);
    expect(puts.at(-1).headers["If-Match"]).toBe("r1");
    expect(localStorage.getItem(client.key)).toBeNull();
  });
});
