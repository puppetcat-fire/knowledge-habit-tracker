(function exposeProductRules(root) {
  // 纯规则：不上传数据、不修改事件，也不把五分钟经过等同于点亮。
  function recommendNextAction(tree, forest = {}, targetNodeId = null) {
    if (!tree || !tree.tree || !Array.isArray(tree.nodes)) return null;
    const nodes = new Map(tree.nodes.map((node) => [node.id, node]));
    const edges = (tree.edges || []).filter((edge) => edge.type === "prereq" && nodes.has(edge.from) && nodes.has(edge.to));
    const confirmed = (forest.lightups || []).filter((item) => item.treeId === tree.tree.id && item.status === "confirmed");
    const lit = new Set(confirmed.map((item) => item.nodeId));
    const prerequisites = (id) => edges.filter((edge) => edge.to === id).map((edge) => edge.from);
    const target = nodes.get(targetNodeId || forest.selectedNodeId);
    let node = null;
    let reason = "从一个可以开始的目标做起";
    if (target && !lit.has(target.id)) {
      const visited = new Set();
      function findStartingPoint(id) {
        if (visited.has(id)) return null;
        visited.add(id);
        for (const prerequisite of prerequisites(id)) {
          if (!lit.has(prerequisite)) {
            return findStartingPoint(prerequisite);
          }
        }
        return nodes.get(id);
      }
      node = findStartingPoint(target.id);
      reason = node && node.id !== target.id ? `为「${target.title || target.id}」先补一个前置` : "继续你选中的目标";
    }
    if (!node) {
      const last = confirmed.slice().sort((a, b) => Date.parse(b.confirmedAt || b.createdAt) - Date.parse(a.confirmedAt || a.createdAt))[0];
      const successors = new Set(last ? edges.filter((edge) => edge.from === last.nodeId).map((edge) => edge.to) : []);
      const candidates = tree.nodes.filter((candidate) => !lit.has(candidate.id) && prerequisites(candidate.id).every((id) => lit.has(id)));
      candidates.sort((a, b) => Number(successors.has(b.id)) - Number(successors.has(a.id)) || (a.estMinutes || 10) - (b.estMinutes || 10));
      node = candidates[0];
      if (node && successors.has(node.id)) reason = "接着你上次点亮的节点往下做";
    }
    return node ? { treeId: tree.tree.id, nodeId: node.id, title: node.title || node.id, goal: node.goal || "", verifyHint: node.verifyHint || "", estMinutes: node.estMinutes || 10, reason } : null;
  }

  const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id);

  // A goal can outlive several sessions. A step's tutorial is stored on the event separately.
  function practiceGoal(value) {
    if (!value || !validId(value.treeId) || !validId(value.targetId)) return null;
    const goal = { treeId: value.treeId, targetId: value.targetId };
    if (validId(value.tutorialId) && validId(value.tutorialVersion)) {
      goal.tutorialId = value.tutorialId;
      goal.tutorialVersion = value.tutorialVersion;
    }
    if (validId(value.sourceRecordId)) goal.sourceRecordId = value.sourceRecordId;
    return goal;
  }

  function sameGoal(left, right) {
    const a = practiceGoal(left);
    const b = practiceGoal(right);
    return !!(a && b && a.treeId === b.treeId && a.targetId === b.targetId && a.tutorialId === b.tutorialId &&
      a.tutorialVersion === b.tutorialVersion && a.sourceRecordId === b.sourceRecordId);
  }

  function normalizePlan(value) {
    const goal = practiceGoal(value);
    if (!goal) return null;
    const plan = { ...goal, remainingMs: Number.isFinite(value.remainingMs) ? Math.max(0, Math.min(value.remainingMs, 900000)) : 900000 };
    if (validId(value.habitId)) plan.habitId = value.habitId;
    if (validId(value.stepId) && Number.isInteger(value.minutes) && value.minutes > 0 && value.minutes <= 15) {
      plan.stepId = value.stepId;
      plan.minutes = value.minutes;
    }
    return plan;
  }

  function planRoute(hash) {
    const match = /^#plan\/([^/]+)\/([^/]+)(?:\/tutorial\/([^/]+)\/([^/]+))?(?:\/practice\/([^/]+))?$/.exec(hash);
    if (!match) return null;
    try {
      const [, treeId, targetId, tutorialId, tutorialVersion, sourceRecordId] = match.map((part) => part && decodeURIComponent(part));
      if ([tutorialId, tutorialVersion, sourceRecordId].some((id) => id !== undefined && !validId(id))) return null;
      return normalizePlan({ treeId, targetId, tutorialId, tutorialVersion, sourceRecordId });
    } catch { return null; }
  }

  function planHash(plan) {
    const goal = practiceGoal(plan);
    if (!goal) return "";
    const { treeId, targetId, tutorialId, tutorialVersion, sourceRecordId } = goal;
    return "#plan/" + treeId + "/" + targetId + (tutorialId ? "/tutorial/" + tutorialId + "/" + tutorialVersion : "") +
      (sourceRecordId ? "/practice/" + sourceRecordId : "");
  }

  function planPractice(tree, targetId, lightups, minutes = 15) {
    const nodes = new Map(tree.nodes.map((node) => [node.id, node]));
    const completed = new Set(lightups.filter((item) => item.treeId === tree.tree.id && item.status === "confirmed").map((item) => item.nodeId));
    const prerequisites = new Map();
    for (const edge of tree.edges || []) {
      if (edge.type !== "prereq") continue;
      if (!prerequisites.has(edge.to)) prerequisites.set(edge.to, []);
      prerequisites.get(edge.to).push(edge.from);
    }
    const visiting = new Set();
    const ordered = [];
    function visit(id) {
      if (completed.has(id)) return true;
      if (visiting.has(id) || !nodes.has(id)) return false;
      visiting.add(id);
      for (const before of prerequisites.get(id) || []) {
        if (!visit(before)) return false;
      }
      visiting.delete(id);
      completed.add(id);
      ordered.push(nodes.get(id));
      return true;
    }
    if (!visit(targetId)) return null;
    let remaining = minutes;
    const steps = [];
    for (const node of ordered) {
      if (remaining <= 0) break;
      const estimate = Number(node.estMinutes) > 0 ? Number(node.estMinutes) : 10;
      const allocation = Math.min(estimate, remaining);
      steps.push({ node, minutes: allocation, partial: allocation < estimate });
      remaining -= allocation;
    }
    return steps;
  }

  function weekStart(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return date;
  }

  function habitWeek(habit, events, now = new Date()) {
    const monday = weekStart(now);
    const days = Array.from({ length: 7 }, () => ({ count: 0, durationMs: 0 }));
    if (!habit || !monday) return days;
    forEachHabitEvent(habit, events, now, (event, time) => {
      if (time < monday.getTime()) return;
      const day = days[(new Date(time).getDay() + 6) % 7];
      day.count++;
      if (event.source === "timer" && Number.isFinite(event.durationMs) && event.durationMs > 0) day.durationMs += event.durationMs;
    });
    return days;
  }

  function forEachHabitEvent(habit, events, now, visit) {
    const seen = new Set();
    const startTime = Date.parse(habit.startDate);
    for (const event of events || []) {
      if (event.habitId !== habit.id || event.source === "quick-note" || (event.id && seen.has(event.id))) continue;
      const time = Date.parse(event.createdAt);
      if (!Number.isFinite(time) || time > Number(now) || time < startTime) continue;
      if (event.id) seen.add(event.id);
      visit(event, time);
    }
  }

  function habitMilestone(habit, events, now = new Date()) {
    const currentWeek = weekStart(now);
    if (!habit || !currentWeek) return { achieved: false, counts: [0, 0, 0, 0] };
    const countsByWeek = new Map();
    forEachHabitEvent(habit, events, now, (event) => {
      const key = weekStart(event.createdAt).getTime();
      countsByWeek.set(key, (countsByWeek.get(key) || 0) + 1);
    });
    const previousWeek = (date, offset) => {
      const result = new Date(date);
      result.setDate(result.getDate() + offset * 7);
      return result.getTime();
    };
    const counts = [-3, -2, -1, 0].map((offset) => countsByWeek.get(previousWeek(currentWeek, offset)) || 0);
    // 达成后保留资格，不因下一周开始、暂歇或月份切换而撤销。
    const achieved = Array.from(countsByWeek.keys()).some((key) => [0, 1, 2, 3].every((offset) => (countsByWeek.get(previousWeek(key, offset)) || 0) >= 5));
    return { achieved, counts };
  }

  function tutorialSnapshot(tutorial) {
    if (!tutorial || typeof tutorial.id !== "string" || typeof tutorial.title !== "string") return null;
    return {
      id: tutorial.id.slice(0, 64), version: typeof tutorial.version === "string" ? tutorial.version.slice(0, 64) : "seed-1",
      title: tutorial.title.slice(0, 80), method: typeof tutorial.method === "string" ? tutorial.method.slice(0, 8000) : "",
      startAction: typeof tutorial.startAction === "string" ? tutorial.startAction.slice(0, 240) : "",
      authorName: typeof tutorial.authorName === "string" ? tutorial.authorName.slice(0, 80) : "种子方法",
      ...(tutorial.archived === true ? { archived: true } : {})
    };
  }
  function hasUnfinishedTimer(timer) {
    return Boolean(timer && (timer.running || timer.sessionStartedAt || timer.elapsedMs > 0));
  }

  function normalizeSharedState(raw, { version, normalizeHabit, normalizeEvent, normalizeForest, freeHabitName }) {
    const candidate = raw && typeof raw === "object" ? raw : {};
    const timer = candidate.timer && typeof candidate.timer === "object" ? candidate.timer : {};
    const settings = candidate.settings && typeof candidate.settings === "object" ? candidate.settings : {};
    const events = Array.isArray(candidate.events) ? candidate.events.map(normalizeEvent).filter(Boolean) : [];
    const sessionId = hasUnfinishedTimer(timer) && typeof timer.sessionId === "string" &&
      /^[A-Za-z0-9_-]{1,64}$/.test(timer.sessionId) && !events.some((event) => event.id === timer.sessionId)
      ? timer.sessionId : null;
    return {
      version,
      habit: normalizeHabit(candidate.habit, true),
      habitLibrary: Array.isArray(candidate.habitLibrary) ? candidate.habitLibrary.map((habit) => normalizeHabit(habit, false)).filter(Boolean) : [],
      habitHistory: Array.isArray(candidate.habitHistory)
        ? candidate.habitHistory.map((habit) => normalizeHabit(habit, false)).filter(Boolean)
        : [],
      events,
      timer: {
        sessionId,
        elapsedMs: Number(timer.elapsedMs) > 0 ? Number(timer.elapsedMs) : 0,
        running: Boolean(timer.running),
        startedAt: typeof timer.startedAt === "string" ? timer.startedAt : null,
        sessionStartedAt: typeof timer.sessionStartedAt === "string" ? timer.sessionStartedAt : typeof timer.startedAt === "string" ? timer.startedAt : null,
        predictionCandidates: Array.isArray(timer.predictionCandidates) ? timer.predictionCandidates.filter((title) => typeof title === "string" && title.trim()).slice(0, 3) : [],
        predictedAction: typeof timer.predictedAction === "string" ? timer.predictedAction : "",
        singleLog: typeof timer.singleLog === "string" ? timer.singleLog : "",
        practiceContext: timer.practiceContext && typeof timer.practiceContext === "object" ? timer.practiceContext : null,
        selectedOption: ["p1", "p2", "p3", "custom"].includes(timer.selectedOption)
          ? timer.selectedOption
          : "custom",
        selectedHabitId: typeof timer.selectedHabitId === "string" && timer.selectedHabitId ? timer.selectedHabitId : null,
        selectedHabitExplicit: Boolean(timer.selectedHabitExplicit),
        selectedHabitName:
          typeof timer.selectedHabitName === "string" && timer.selectedHabitName
            ? timer.selectedHabitName
            : freeHabitName
      },
      settings: {
        hubConnected: Boolean(settings.hubConnected),
        lastBackupAt: typeof settings.lastBackupAt === "string" ? settings.lastBackupAt : null,
        actionLogs: Object.fromEntries(Object.entries(settings.actionLogs && typeof settings.actionLogs === "object" ? settings.actionLogs : {}).filter(([key, value]) => key.length <= 80 && typeof value === "string").map(([key, value]) => [key, value.slice(0, 400)]))
      },
      forest: normalizeForest(candidate.forest)
    };
  }

  const rules = { practiceGoal, sameGoal, planHash, habitWeek, normalizePlan, planRoute, normalizeSharedState, hasUnfinishedTimer, recommendNextAction, planPractice, habitMilestone, tutorialSnapshot };
  root.KHTProductRules = rules;
  if (typeof module !== "undefined" && module.exports) module.exports = rules;
})(globalThis);
