const fs = require("node:fs");
const path = require("node:path");

const proof = {
  id: "proof", treeId: "mysql", nodeId: "mysql-select", authorName: "小陈", authorId: "author",
  text: "查询结果是 30 分钟", lightUp: true, visibility: "public", images: [],
  tutorialId: "mysql-select-lab", tutorialVersion: "seed-1"
};
const plan = "#plan/mysql/mysql-select/tutorial/mysql-select-lab/seed-1";
const byId = (id) => document.getElementById(id);
const json = (data) => ({ ok: true, json: async () => data });

function openPage(view, load) {
  document.documentElement.innerHTML = fs.readFileSync(path.join(__dirname, "../../product.html"), "utf8");
  history.replaceState(null, "", "/product.html?view=" + view);
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  vi.stubGlobal("fetch", vi.fn(async (url) => {
    if (url.includes("/discussion?")) return json({ ownerId: "reader", comments: [] });
    return json(load());
  }));
  const listeners = [document, window].map((target) => [target, vi.spyOn(target, "addEventListener")]);
  onTestFinished(() => {
    for (const [target, listener] of listeners) {
      for (const args of listener.mock.calls) target.removeEventListener(...args);
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  delete require.cache[require.resolve("../../product.js")];
  require("../../product.js");
  return (state) => {
    visibility.mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  };
}

it("only references another account's public light-up and drops stale links when returning", async () => {
  let records = [
    { ...proof, sourceRecordId: "earlier" },
    { ...proof, id: "own", authorId: "reader" },
    { ...proof, id: "without-method", tutorialId: null, tutorialVersion: null },
    { ...proof, id: "practice-only", lightUp: false }
  ];
  const switchTab = openPage("practice", () => ({ ownerId: "reader", records }));
  const plans = () => Array.from(document.querySelectorAll(".practice-plan"), (link) => link.hash);
  await vi.waitFor(() => expect(plans()).toEqual([
    plan + "/practice/proof", plan, "#plan/mysql/mysql-select/practice/without-method"
  ]));
  const list = byId("demand-results");
  expect(list.querySelector('a[href$="record=earlier"]').textContent).toBe("查看参考的实践");
  switchTab("hidden");
  expect(list.childElementCount).toBe(0);
  records = [{ ...proof, sourceUnavailable: true }];
  switchTab("visible");
  await vi.waitFor(() => expect(list.textContent).toContain("原实践已不可查看"));
  expect(list.innerHTML).not.toContain("earlier");
  expect(plans()).toEqual([plan + "/practice/proof"]);
});

it("shows direct results and refreshes them even when the source record itself stays unchanged", async () => {
  const record = { ...proof, sourceRecordId: "earlier" };
  let replications = [{ id: "result", authorName: "小王", createdAt: "2026-12-14T01:00:00Z" }];
  const switchTab = openPage("practice-detail&record=proof", () => ({ record, replications, ownerId: "reader", canBookmark: true }));
  const section = byId("practice-replications");
  await vi.waitFor(() => expect(section.hidden).toBe(false));
  expect(section.querySelector("a").search).toBe("?view=practice-detail&record=result");
  expect(section.textContent).toContain("小王");
  expect(document.querySelector(".practice-plan").hash).toBe(plan + "/practice/proof");
  switchTab("hidden");
  expect(section.querySelector("a")).toBeNull();
  replications = [];
  switchTab("visible");
  await vi.waitFor(() => expect(byId("practice-detail").hidden).toBe(false));
  expect(section.hidden).toBe(true);
  expect(section.textContent).not.toContain("小王");
  expect(byId("practice-detail-content").querySelector('a[href$="record=earlier"]')).toBeTruthy();
});

it("preserves private edits when the linked practice disappears without suggesting self-attribution", async () => {
  let record = { ...proof, authorId: "reader", visibility: "private", sourceRecordId: "earlier" };
  const switchTab = openPage("practice-detail&record=proof", () => ({ record, ownerId: "reader", revision: "rev", canBookmark: false }));
  await vi.waitFor(() => expect(byId("practice-edit").hidden).toBe(false));
  expect(document.querySelector(".practice-plan").hash).toBe(plan);
  byId("practice-edit").click();
  const draft = byId("practice-edit-form").elements.text;
  draft.value = "尚未保存的查询";
  switchTab("hidden");
  record = { ...record, sourceRecordId: undefined, sourceUnavailable: true };
  switchTab("visible");
  await vi.waitFor(() => expect(byId("practice-detail-content").textContent).toContain("原实践已不可查看"));
  expect(byId("practice-detail-content").innerHTML).not.toContain("earlier");
  expect(draft.value).toBe("尚未保存的查询");
  expect(byId("practice-edit-form").hidden).toBe(false);
});
