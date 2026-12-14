const { loadApp, getState } = require("./harness");
const { loadPlatform } = require("./platform-harness");
const rules = require("../../product-rules");

const goal = { treeId: "mysql", targetId: "mysql-filter", tutorialId: "mysql-filter-lab", tutorialVersion: "seed-1", sourceRecordId: "practice-a" };
const el = (id) => document.getElementById(id);
const aim = () => ({
  version: 3,
  forest: {
    activeTreeId: "mysql", selectedNodeId: "mysql-select", selectedNodeAt: new Date().toISOString(),
    selectedTutorial: { id: "mysql-select-lab", version: "seed-1", title: "SQL", method: "SELECT 12 + 9;" },
    plan: { ...goal, remainingMs: 900000, stepId: "mysql-select", minutes: 5 }
  }
});

describe("practising a shared goal as a habit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 14, 9));
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    history.replaceState(null, "", location.pathname);
  });

  it("keeps the method used on the prerequisite separate from the intended result and resumes on the following day", () => {
    loadApp({ seedState: aim() });
    document.querySelector('[data-practice-action="create"]').click();
    expect(el("habit-use-goal").checked).toBe(true);
    el("habit-name").value = "每天练习 SQL";
    el("habit-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(getState().habit.practiceGoal).toEqual(goal);
    expect(el("practice-instructions-body").textContent).toContain("SELECT 12 + 9");
    el("timer-start").click();
    vi.advanceTimersByTime(120000);
    el("timer-pause").click();
    expect(el("practice-remaining").textContent).toBe("本步还剩 03:00 · 本轮还剩 13:00");
    const paused = getState();
    expect(paused.timer.practiceContext.practiceGoal).toEqual(goal);
    vi.setSystemTime(new Date(2026, 11, 14, 10));
    loadApp({ seedState: paused });
    expect(el("practice-instructions-body").textContent).toContain("SELECT 12 + 9");
    expect(el("practice-remaining").textContent).toBe("本步还剩 03:00 · 本轮还剩 13:00");
    el("timer-start").click();
    vi.advanceTimersByTime(60000);
    el("timer-finish").click();
    const saved = getState();
    expect(saved.events[0]).toMatchObject({ durationMs: 180000, habitId: saved.habit.id,
      nodeId: "mysql-select", tutorialSnapshot: { id: "mysql-select-lab" }, practiceGoal: goal });
    expect(saved.forest.plan).toMatchObject({ ...goal, remainingMs: 720000, habitId: saved.habit.id });
    expect(saved.forest.lightups[0].status).toBe("draft");
    expect(el("habit-practice").textContent).toContain("00:03:00");
    vi.setSystemTime(new Date(2026, 11, 15, 9));
    loadApp({ seedState: saved });
    expect(el("resume-practice").textContent).toContain("核对上次练习");
    expect(el("resume-practice").hash).toBe("#node/mysql/mysql-select");
    history.replaceState(null, "", "#habit-practice");
    loadPlatform({ seedState: saved });
    expect(el("next-action").textContent).toContain("每天练习 SQL");
    expect(el("next-action").querySelector("li").textContent).toContain("第一条查询");
    el("next-action").querySelector("li button").click();
    document.querySelector("[data-action=platform-confirm]").click();
    expect(el("next-action").querySelector("li").textContent).toContain("筛选与排序");
    loadApp({ seedState: getState() });
    expect(el("resume-practice").hash).toBe("#habit-practice");
    expect(getState().events[0].practiceGoal).toEqual(goal);
    expect(getState().habit.practiceGoal).toEqual(goal);
  });

  it("does not switch the current habit on a preview and unlinks without touching recorded practice", () => {
    const habit = { id: "reading", name: "阅读", active: true };
    const events = [{ id: "book", title: "读书", habitId: "reading", createdAt: new Date().toISOString() }];
    loadApp({ seedState: { ...aim(), habit, events } });
    expect(el("habit-practice").querySelector("[data-unpin-goal]")).toBeNull();
    document.querySelector("[data-practice-action=pin]").click();
    const linked = getState();
    expect(linked.habit.practiceGoal).toEqual(goal);
    expect(linked.timer.selectedHabitId).toBe("reading");
    expect(linked.timer.running).toBe(false);
    document.querySelector("[data-unpin-goal]").click();
    expect(getState().habit.practiceGoal).toBeUndefined();
    expect(getState().forest.plan.habitId).toBeUndefined();
    expect(getState().events).toEqual(linked.events);
  });

  it("keeps the active plan when previewing and dismissing a different person's goal", () => {
    const seedState = aim();
    history.replaceState(null, "", rules.planHash({ ...goal, sourceRecordId: "practice-b" }));
    loadPlatform({ seedState });
    document.querySelector("[data-action=plan-end]").click();
    expect(getState().forest.plan.sourceRecordId).toBe("practice-a");
    expect(location.hash).toBe("");
  });
});
