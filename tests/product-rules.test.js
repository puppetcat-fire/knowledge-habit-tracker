const { recommendNextAction, habitMilestone, planPractice } = require("../product-rules");

const tree = {
  tree: { id: "study" },
  nodes: [
    { id: "a", title: "起点", estMinutes: 10 },
    { id: "b", title: "目标", estMinutes: 15 },
    { id: "c", title: "实例", estMinutes: 5 }
  ],
  edges: [{ from: "a", to: "b", type: "prereq" }, { from: "c", to: "b", type: "instance-of" }]
};

describe("next five minutes", () => {
  it("offers an uncompleted prerequisite without treating instances as prerequisites", () => {
    expect(recommendNextAction(tree, { selectedNodeId: "b" }).nodeId).toBe("a");
    expect(recommendNextAction(tree, { selectedNodeId: "b", lightups: [{ treeId: "study", nodeId: "a", status: "confirmed" }] }).nodeId).toBe("b");
  });

  it("does not treat drafts or another tree's evidence as completion", () => {
    const forest = { selectedNodeId: "b", lightups: [{ treeId: "study", nodeId: "a", status: "draft" }, { treeId: "other", nodeId: "a", status: "confirmed" }] };
    expect(recommendNextAction(tree, forest).nodeId).toBe("a");
  });

  it("continues along the last confirmed node before another short root", () => {
    expect(recommendNextAction(tree, { lightups: [{ treeId: "study", nodeId: "a", status: "confirmed" }] }).nodeId).toBe("b");
  });

  it("returns no fabricated action when all goals are lit or content is missing", () => {
    expect(recommendNextAction(null)).toBeNull();
    expect(recommendNextAction(tree, { lightups: tree.nodes.map((node) => ({ treeId: "study", nodeId: node.id, status: "confirmed" })) })).toBeNull();
  });

  it("handles a cyclic imported graph without recursion failure", () => {
    const cyclic = { ...tree, edges: [...tree.edges, { from: "b", to: "a", type: "prereq" }] };
    expect(recommendNextAction(cyclic, { selectedNodeId: "b" })).not.toBeNull();
  });
});

const habit = { id: "h", startDate: "2026-08-01T00:00:00" };
function weeksOfEvents(offsets, source = "manual") {
  return offsets.flatMap((offset) => Array.from({ length: 5 }, (_, index) => {
    const date = new Date("2026-08-03T12:00:00");
    date.setDate(date.getDate() + offset * 7 + index);
    return { id: `${offset}-${index}`, habitId: "h", createdAt: date.toISOString(), source };
  }));
}

describe("four weeks with five completed practices", () => {
  it("requires four consecutive weeks and retains a historical achievement", () => {
    expect(habitMilestone(habit, weeksOfEvents([0, 1, 2, 3]), new Date("2026-09-30T12:00:00")).achieved).toBe(true);
    expect(habitMilestone(habit, weeksOfEvents([0, 1, 3, 4]), new Date("2026-09-30T12:00:00")).achieved).toBe(false);
  });

  it("excludes notes, other habits, future records and duplicate event ids", () => {
    const events = weeksOfEvents([0, 1, 2]);
    const lastWeek = weeksOfEvents([3]);
    const extras = [lastWeek[0], lastWeek[0], ...lastWeek.slice(1).map((event) => ({ ...event, source: "quick-note" })), ...lastWeek.map((event) => ({ ...event, habitId: "other" }))];
    expect(habitMilestone(habit, events.concat(extras), new Date("2026-08-31T12:00:00")).achieved).toBe(false);
    expect(habitMilestone(habit, weeksOfEvents([0, 1, 2, 3]), new Date("2026-08-24T10:00:00")).achieved).toBe(false);
  });

  it("allows the fifth practice in the current week and uses local Monday boundaries", () => {
    const events = weeksOfEvents([0, 1, 2, 3]);
    expect(habitMilestone(habit, events, new Date("2026-08-28T13:00:00"))).toEqual({ achieved: true, counts: [5, 5, 5, 5] });
    expect(habitMilestone(habit, events, new Date("2026-08-31T00:00:00")).counts).toEqual([5, 5, 5, 0]);
  });
});

it("allocates the next 15 minutes to outstanding prerequisites then the target", () => {
  const steps = (history) => planPractice(tree, "b", history).map(({ node, minutes, partial }) => [node.id, minutes, partial]);
  expect(steps([])).toEqual([["a", 10, false], ["b", 5, true]]);
  expect(steps([{ treeId: "study", nodeId: "a", status: "confirmed" }])).toEqual([["b", 15, false]]);
  expect(steps([{ treeId: "study", nodeId: "b", status: "confirmed" }])).toEqual([]);
  expect(planPractice({ ...tree, edges: [...tree.edges, { from: "b", to: "a", type: "prereq" }] }, "b", [])).toBeNull();
});

it("keeps the source version while allocating only the remaining minutes to unfinished steps", () => {
  const { normalizePlan, planRoute } = require("../product-rules");
  const tree = require("../seed-trees/mysql.json");
  const plan = planRoute("#plan/mysql/mysql-report/tutorial/mysql-report-lab/seed-1");
  expect(plan).toMatchObject({ targetId: "mysql-report", remainingMs: 900000, tutorialId: "mysql-report-lab", tutorialVersion: "seed-1" });
  expect(planRoute("#plan/mysql/%xx")).toBeNull();
  expect(normalizePlan({ ...plan, remainingMs: -10 }).remainingMs).toBe(0);
  const history = [{ treeId: "mysql", nodeId: "mysql-select", status: "confirmed" }];
  const steps = planPractice(tree, plan.targetId, history, 12);
  expect(steps.map(({ node, minutes }) => [node.id, minutes])).toEqual([["mysql-filter", 10], ["mysql-group", 2]]);
  expect(steps[1].partial).toBe(true);
});

it("counts each actual habit session once and keeps manual entries untimed", () => {
  const { habitWeek } = require("../product-rules");
  const now = new Date(2026, 11, 16, 12);
  const habit = { id: "sql", startDate: new Date(2026, 11, 1).toISOString() };
  const session = { id: "a", habitId: "sql", source: "timer", createdAt: new Date(2026, 11, 14, 13).toISOString(), durationMs: 90000 };
  const days = habitWeek(habit, [session, session, { ...session, id: "b", source: "manual" },
    { ...session, id: "c", source: "quick-note" }, { ...session, id: "d", habitId: "other" },
    { ...session, id: "e", createdAt: new Date(2026, 11, 13).toISOString() },
    { ...session, id: "f", createdAt: new Date(2026, 11, 17).toISOString() }], now);
  expect(days[0]).toEqual({ count: 2, durationMs: 90000 });
  expect(days.slice(1).every((day) => !day.count && !day.durationMs)).toBe(true);
});

it("round trips goal references with and without tutorials and rejects malformed practice links", () => {
  const { planRoute, planHash, practiceGoal } = require("../product-rules");
  for (const method of ["", "/tutorial/intro/v1"]) {
    const route = "#plan/mysql/mysql-select" + method + "/practice/record-1";
    expect(planHash(planRoute(route))).toBe(route);
    expect(practiceGoal(planRoute(route))).not.toHaveProperty("remainingMs");
  }
  expect(planRoute("#plan/mysql/mysql-select/practice/%2F")).toBeNull();
});
