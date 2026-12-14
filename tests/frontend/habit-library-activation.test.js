const { loadApp, getState } = require("./harness");

const element = (id) => document.getElementById(id);

describe("starting a habit from earlier practice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T08:00:00Z"));
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("keeps the original identity and progress when an unnamed practice is edited and activated", () => {
    loadApp();
    element("new-unnamed-habit").click();
    const original = getState().habitLibrary[0];
    element("timer-recurring-log").value = "先准备练习库";
    element("timer-recurring-log").dispatchEvent(new Event("input"));
    vi.advanceTimersByTime(60000);
    element("timer-finish").click();
    const event = getState().events[0];
    vi.setSystemTime(new Date("2026-12-13T08:00:00Z"));
    loadApp({ seedState: getState() });
    document.querySelector("[data-edit-habit]").click();
    expect(element("modal-habit-log").value).toBe("先准备练习库");
    element("modal-habit-name").value = "每天一条 SQL";
    element("modal-habit-days").value = "30";
    element("modal-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(getState().habit).toBeNull();
    document.querySelector("[data-activate-habit]").click();
    const state = getState();
    expect(state.habit).toMatchObject({
      id: original.id, startDate: original.startDate, name: "每天一条 SQL", targetDays: 30,
      recurringLog: "先准备练习库", active: true, paused: false
    });
    expect(state.habitLibrary).toEqual([]);
    expect(state.habitHistory).toEqual([]);
    expect(state.events).toHaveLength(1);
    expect(state.events[0]).toMatchObject({ id: event.id, habitId: original.id, durationMs: 60000 });
    loadApp({ seedState: state });
    expect(element("habit-days-progress").textContent).toBe("1 / 30");
    expect(element("habit-library").textContent).toBe("");
    element("start-timer-from-habit").click();
    expect(getState().timer.practiceContext.habit.id).toBe(original.id);
  });

  it.each(["running", "paused"])("keeps a %s session and pauses only the prior active habit", (status) => {
    const habit = { id: "reading", name: "阅读" };
    const habitLibrary = ["first", "second"].map((id) => ({ id, name: "未命名习惯" }));
    loadApp({ seedState: {
      version: 3, habit, habitLibrary,
      habitHistory: [{ id: "archived", name: "跑步", completedAt: new Date().toISOString() }],
      events: [{ id: "event", habitId: "second", title: "查询排序", createdAt: new Date().toISOString() }]
    } });
    element("start-timer-from-habit").click();
    vi.advanceTimersByTime(10000);
    if (status === "paused") element("timer-pause").click();
    element("timer-single-log").value = "本次练习笔记";
    element("timer-single-log").dispatchEvent(new Event("input"));
    const before = getState();
    const button = document.querySelector('[data-activate-habit="second"]');
    expect(button.closest("article").textContent).toContain("查询排序");
    button.click();
    const promoted = getState();
    expect(promoted.timer).toEqual(before.timer);
    expect(promoted.events).toEqual(before.events);
    expect(promoted.habit).toMatchObject({ id: "second", active: true });
    expect(promoted.habitHistory[0]).toMatchObject({ id: "reading", active: false, paused: true });
    expect(promoted.habitHistory[1]).toEqual(before.habitHistory[0]);
    expect(promoted.habitLibrary).toEqual([before.habitLibrary[0]]);
    element("timer-finish").click();
    expect(getState().events[0]).toMatchObject({ habitId: "reading", singleLog: "本次练习笔记" });
    element("habit-switch").value = "reading";
    element("habit-switch").dispatchEvent(new Event("change"));
    expect(getState().habit.id).toBe("reading");
    expect(getState().habitHistory[0]).toMatchObject({ id: "second", active: false, paused: true });
  });
});
