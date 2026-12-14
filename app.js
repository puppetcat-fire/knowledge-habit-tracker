(function bootstrapApp() {
  const STORAGE_KEY = "knowledge-habit-tracker";
  const CUSTOM_NODES_KEY = "knowledge-habit-custom-nodes";
  const CUSTOM_HABIT_NAME = "自由记录";
  const MAX_BUG_CACHE = 20;
  const TREE_FORMAT = "forest-tree/v1";
  const STATE_VERSION = 3;
  const AIM_TTL_MS = 8 * 60 * 60 * 1000;
  const AIM_NOTICE_TEXT = {
    expired: "上次对着的那条已经过期",
    dangling: "上次那条已经不在了"
  };

  // 本地/单文件模式：不连服务端，行为与今天的 localStorage 完全一致
  const LOCAL_ONLY = globalThis.__KHT_LOCAL_ONLY__ === true;

  const defaultState = {
    version: STATE_VERSION,
    habit: null,
    habitHistory: [],
    habitLibrary: [],
    events: [],
    timer: {
      sessionId: null,
      elapsedMs: 0,
      running: false,
      startedAt: null,
      sessionStartedAt: null,
      predictionCandidates: [],
      predictedAction: "",
      singleLog: "",
      practiceContext: null,
      selectedOption: "custom",
      selectedHabitId: null,
      selectedHabitExplicit: false,
      selectedHabitName: CUSTOM_HABIT_NAME
    },
    settings: {
      hubConnected: false,
      lastBackupAt: null,
      actionLogs: {}
    },
    forest: {
      activeTreeId: null,
      selectedNodeId: null,
      selectedNodeAt: null,
      lightups: []
    }
  };

  let state = null;
  let appBooted = false;
  let remoteSyncReady = false;
  let retrySessionOnReconnect = false;
  let sessionRetryTimer = null;
  let sessionRetryDelay = 1000;
  let stateSync = null;
  let currentUser = null;
  const GUEST_KEY = "kht:guest";
  const GUEST_STATE_KEY = "kht:guest-state";
  const OVERLAY_STATE_KEY = "kht:overlay-timer";
  let guestMode = false;
  globalThis.KHTBackupContext = { localOnly: LOCAL_ONLY || window.location.protocol === "file:", flush: () => stateSync ? stateSync.flush() : Promise.resolve(true), get ownerId() { return currentUser?.id; }, get revision() { return stateSync?.revision; } };
  let activeRange = "all";
  let activePage = "timer";
  let habitFormOpen = false;
  let activeRecordTab = "events";
  let timerInterval = null;
  let currentBugList = [];
  let bugSession = 0;
  try {
    window.localStorage.removeItem("knowledge-habit-tracker-bugs");
  } catch { /* 旧缓存可能不可访问 */ }
  let modalContext = null;
  let seedTrees = [];
  let nodeIndex = new Map();
  // 个人节点叠加层（本地模式读 localStorage，在线模式读 GET /api/nodes）
  let customNodeOverlay = { nodes: [], edges: [] };
  let lightUpByEventId = new Map();
  // 一次性提示（'expired' | 'dangling' | null）：模块级，不进 state、不参与导出
  let lastAimNotice = null;

  function bootApp() {
    if (globalThis.KHTRuntime && globalThis.KHTRuntime.platformUrl) {
      ["sidebar-platform-entry", "platform-entry", "overview-platform-entry", "node-aim-change"].forEach((id) => {
        document.getElementById(id).href = globalThis.KHTRuntime.platformUrl;
      });
    }
    // 启动顺序：state → 种子树（叠加个人节点）→ 索引 → 清理失效瞄准（只留提示）→ 首次 render()
    if (LOCAL_ONLY) {
      customNodeOverlay = loadLocalNodeOverlay();
    }
    seedTrees = mergeCustomNodes(loadSeedTrees(), customNodeOverlay);
    nodeIndex = buildNodeIndex(seedTrees);
    rebuildLightUpIndex();
    pruneStaleAim();
    bindEvents();
    // hub 开关已从 index.html 移除；settings.hubConnected 仅为兼容历史备份保留
    if (elements.hubToggle) {
      elements.hubToggle.checked = state.settings.hubConnected;
    }
    render();
    const practiceId = new URLSearchParams((window.location.hash || "").slice(1)).get("practice");
    if (practiceId && state.events.some((event) => event.id === practiceId && event.source !== "quick-note")) {
      setActivePage("review");
      document.getElementById("practice-" + practiceId)?.scrollIntoView();
    }
    startTimerTicker();
    window.addEventListener("pagehide", () => window.clearInterval(timerInterval));
    window.addEventListener("pageshow", (event) => { if (event.persisted) startTimerTicker(); });
  }

  const elements = {
    hubToggle: document.getElementById("hub-connected"),
    navButtons: Array.from(document.querySelectorAll(".nav-button[data-page-target]")),
    pages: Array.from(document.querySelectorAll(".page")),
    overviewToday: document.getElementById("overview-today"),
    overviewStreak: document.getElementById("overview-streak"),
    overviewActiveHabit: document.getElementById("overview-active-habit"),
    overviewNodeCandidates: document.getElementById("overview-node-candidates"),
    overviewLitNodes: document.getElementById("overview-lit-nodes"),
    overviewTime: document.getElementById("overview-time"),
    platformEntry: document.getElementById("platform-entry"),
    habitReminder: document.getElementById("habit-reminder"),
    habitForm: document.getElementById("habit-form"),
    habitEmpty: document.getElementById("habit-empty"),
    habitFormHint: document.getElementById("habit-form-hint"),
    newHabitToggle: document.getElementById("new-habit-toggle"),
    habitSwitchField: document.getElementById("habit-switch-field"),
    habitSwitch: document.getElementById("habit-switch"),
    habitActive: document.getElementById("habit-active"),
    habitNameInput: document.getElementById("habit-name"),
    habitDaysInput: document.getElementById("habit-days"),
    habitRecurringLogInput: document.getElementById("habit-recurring-log"),
    habitTitle: document.getElementById("habit-title"),
    habitMeta: document.getElementById("habit-meta"),
    habitDaysProgress: document.getElementById("habit-days-progress"),
    habitWeeklyStatus: document.getElementById("habit-weekly-status"),
    habitRecurringPreview: document.getElementById("habit-recurring-preview"),
    startTimerFromHabitButton: document.getElementById("start-timer-from-habit"),
    editHabitButton: document.getElementById("edit-habit"),
    deleteHabitButton: document.getElementById("delete-habit"),
    completeHabitButton: document.getElementById("complete-habit"),
    habitHistoryList: document.getElementById("habit-history-list"),
    doneForm: document.getElementById("done-form"),
    doneTitleInput: document.getElementById("done-title"),
    doneLogInput: document.getElementById("done-log"),
    recordTabButtons: Array.from(document.querySelectorAll(".record-tab")),
    recordSections: Array.from(document.querySelectorAll(".record-section")),
    doneList: document.getElementById("done-list"),
    quickNoteList: document.getElementById("quick-note-list"),
    eventSearchInput: document.getElementById("event-search"),
    filterButtons: Array.from(document.querySelectorAll(".filter")),
    battleReport: document.getElementById("battle-report"),
    nodeCandidateList: document.getElementById("node-candidate-list"),
    habitEventGroups: document.getElementById("habit-event-groups"),
    dayViewList: document.getElementById("day-view-list"),
    weekViewList: document.getElementById("week-view-list"),
    monthViewList: document.getElementById("month-view-list"),
    timerPredictionInput: document.getElementById("timer-prediction"),
    timerActionPlanner: document.getElementById("timer-action-planner"),
    timerPreparationHint: document.getElementById("timer-preparation-hint"),
    timerActionChoices: document.getElementById("timer-action-choices"),
    timerPauseButton: document.getElementById("timer-pause"),
    timerEventSearchResults: document.getElementById("timer-event-search-results"),
    timerPredictionDisplay: document.getElementById("timer-prediction-display"),
    timerSuggestions: document.getElementById("timer-suggestions"),
    timerDisplay: document.getElementById("timer-display"),
    timerStartButton: document.getElementById("timer-start"),
    timerResetButton: document.getElementById("timer-reset"),
    timerFinishButton: document.getElementById("timer-finish"),
    timerReport: document.getElementById("timer-report"),
    timerRecurringLog: document.getElementById("timer-recurring-log"),
    timerRecurringStatus: document.getElementById("timer-recurring-status"),
    timerSingleLogInput: document.getElementById("timer-single-log"),
    timerQuickSaveButton: document.getElementById("timer-quick-save"),
    habitPicker: document.getElementById("habit-picker"),
    habitPickerToggle: document.getElementById("habit-picker-toggle"),
    habitPickerSearch: document.getElementById("habit-picker-search"),
    habitPickerList: document.getElementById("habit-picker-list"),
    timerHabitLabel: document.getElementById("timer-habit-label"),
    nodeAimLine: document.getElementById("node-aim-line"),
    nodeAimLabel: document.getElementById("node-aim-label"),
    nodeAimClear: document.getElementById("node-aim-clear"),
    nodeAimNotice: document.getElementById("node-aim-notice"),
    backupExportButton: document.getElementById("backup-export"),
    backupFileInput: document.getElementById("backup-file"),
    backupStatus: document.getElementById("backup-status"),
    bugForm: document.getElementById("bug-form"),
    bugTitleInput: document.getElementById("bug-title"),
    bugDescriptionInput: document.getElementById("bug-description"),
    bugStepsInput: document.getElementById("bug-steps"),
    bugExpectedInput: document.getElementById("bug-expected"),
    bugActualInput: document.getElementById("bug-actual"),
    bugSeverityInput: document.getElementById("bug-severity"),
    bugContactInput: document.getElementById("bug-contact"),
    bugStatus: document.getElementById("bug-status"),
    bugList: document.getElementById("bug-list"),
    modalRoot: document.getElementById("modal-root"),
    modalForm: document.getElementById("modal-form"),
    modalTitle: document.getElementById("modal-title"),
    modalFields: document.getElementById("modal-fields"),
    modalClose: document.getElementById("modal-close"),
    modalCancel: document.getElementById("modal-cancel")
  };

  function bindEvents() {
    document.addEventListener("click", async (event) => {
      const link = event.target.closest?.("a[data-practice-return]");
      if (!link || !stateSync || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const sync = stateSync;
      if (await sync.flush() && sync === stateSync) window.location.assign(link.href);
    });
    if (elements.hubToggle) {
      elements.hubToggle.addEventListener("change", () => {
        state.settings.hubConnected = elements.hubToggle.checked;
        saveState();
        renderDoneList();
      });
    }

    elements.navButtons.forEach((button) => {
      button.addEventListener("click", () => {
        setActivePage(button.dataset.pageTarget || "timer");
      });
    });

    elements.habitForm.addEventListener("submit", (event) => {
      event.preventDefault();
      createHabit();
    });
    elements.newHabitToggle.addEventListener("click", () => {
      habitFormOpen = !habitFormOpen;
      renderHabit();
      if (habitFormOpen) elements.habitNameInput.focus();
    });
    elements.habitSwitch.addEventListener("change", () => {
      const habit = state.habitHistory.find(item => item.paused && item.id === elements.habitSwitch.value);
      if (!habit) return;
      state.habitHistory = state.habitHistory.filter(item => item.id !== habit.id);
      activateHabit(habit);
      saveState();
      render();
      elements.habitSwitch.focus();
    });

    elements.startTimerFromHabitButton.addEventListener("click", () => {
      if (!state.habit || !state.habit.active) {
        return;
      }
      // 计时进行中（未暂停、未结束）时不允许再开始下一次：不能把正在走的这一次改写成下一个动作。
      if (hasUnfinishedTimer()) {
        setActivePage("timer");
        showMessage(
          elements.timerReport,
          "这次计时还没暂停或结束，不能开始下一次计时。请先暂停或结束这次计时。",
          false
        );
        return;
      }
      state.timer.selectedHabitId = state.habit.id;
      state.timer.selectedHabitName = state.habit.name;
      state.timer.selectedOption = "custom";
      state.timer.predictedAction = state.habit.name;
      elements.timerPredictionInput.value = state.habit.name;
      saveState();
      setActivePage("timer");
      startTimer();
    });

    elements.editHabitButton.addEventListener("click", () => {
      if (state.habit && state.habit.active) {
        openHabitModal(state.habit, "active");
      }
    });

    elements.deleteHabitButton.addEventListener("click", () => {
      if (!state.habit || !state.habit.active) {
        return;
      }
      const confirmed = window.confirm(`确定删除习惯“${state.habit.name}”吗？当前事件记录会保留。`);
      if (!confirmed) {
        return;
      }
      if (state.timer.selectedHabitId === state.habit.id) {
        state.timer.selectedHabitId = null;
        state.timer.selectedHabitName = CUSTOM_HABIT_NAME;
      }
      state.habit = null;
      saveState();
      render();
    });

    elements.completeHabitButton.addEventListener("click", () => {
      completeActiveHabit();
    });

    elements.doneForm.addEventListener("submit", (event) => {
      event.preventDefault();
      createManualEvent();
    });

    elements.recordTabButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activeRecordTab = button.dataset.recordTabTarget || "events";
        renderRecordTabs();
      });
    });

    elements.eventSearchInput.addEventListener("input", () => {
      renderDoneList();
    });

    elements.filterButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activeRange = button.dataset.range || "all";
        elements.filterButtons.forEach((item) => item.classList.toggle("active", item === button));
        renderDoneList();
      });
    });

    elements.timerPredictionInput.addEventListener("input", () => {
      state.timer.predictedAction = elements.timerPredictionInput.value.trim();
      state.timer.selectedOption = "custom";
      if (!state.timer.selectedHabitExplicit) {
        state.timer.selectedHabitId = null;
        ensureHabitSelection();
      }
      saveState();
      renderTimer();
    });
    document.getElementById("timer-history-search").addEventListener("input", renderActionSearch);

    elements.timerStartButton.addEventListener("click", () => {
      startTimer();
    });
    elements.timerPauseButton.addEventListener("click", pauseTimer);
    let suppressGestureClick = false;
    elements.timerPredictionDisplay.addEventListener("click", () => {
      if (suppressGestureClick) { suppressGestureClick = false; return; }
      setActionChoicesOpen(elements.timerActionChoices.classList.contains("hidden"));
    });
    document.getElementById("timer-action-choices-close").addEventListener("click", () => setActionChoicesOpen(false));
    document.getElementById("timer-action-prev").addEventListener("click", () => cycleCurrentAction(-1));
    document.getElementById("timer-action-next").addEventListener("click", () => cycleCurrentAction(1));
    let gestureStart = null;
    elements.timerPredictionDisplay.addEventListener("pointerdown", (event) => {
      gestureStart = { x: event.clientX, y: event.clientY };
      if (elements.timerPredictionDisplay.setPointerCapture) elements.timerPredictionDisplay.setPointerCapture(event.pointerId);
    });
    elements.timerPredictionDisplay.addEventListener("pointerup", (event) => {
      if (!gestureStart) return;
      const dy = event.clientY - gestureStart.y;
      const dx = event.clientX - gestureStart.x;
      gestureStart = null;
      if (Math.abs(dy) >= 30 && Math.abs(dy) > Math.abs(dx)) {
        cycleCurrentAction(dy < 0 ? 1 : -1);
        suppressGestureClick = true;
        event.preventDefault();
      }
    });
    elements.timerPredictionDisplay.addEventListener("pointercancel", () => { gestureStart = null; });
    elements.timerPredictionDisplay.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        cycleCurrentAction(event.key === "ArrowUp" ? -1 : 1);
      }
    });
    document.getElementById("sidebar-toggle").addEventListener("click", (event) => {
      const compact = document.querySelector(".app-shell").classList.toggle("sidebar-compact");
      const button = /** @type {HTMLButtonElement} */ (event.currentTarget);
      button.setAttribute("aria-expanded", String(!compact));
      button.setAttribute("aria-label", compact ? "展开侧边栏" : "收起侧边栏");
    });
    document.getElementById("sidebar-clock").addEventListener("click", () => setActivePage("timer"));

    elements.timerResetButton.addEventListener("click", () => {
      resetTimer();
    });

    elements.timerFinishButton.addEventListener("click", () => {
      finishTimer();
    });

    document.getElementById("todo-form").addEventListener("submit", (event) => {
      event.preventDefault();
      createQuickNoteEvent();
    });
    elements.timerSingleLogInput.addEventListener("input", () => {
      state.timer.singleLog = elements.timerSingleLogInput.value;
      saveState();
    });

    elements.timerRecurringLog.addEventListener("input", () => {
      const action = currentTimerAction();
      const habit = getHabitById(state.timer.selectedHabitId);
      if (habit) habit.recurringLog = elements.timerRecurringLog.value;
      else Object.defineProperty(state.settings.actionLogs, action, { value: elements.timerRecurringLog.value.trim(), enumerable: true, configurable: true, writable: true });
      saveState();
      renderHabit();
      setRecurringStatus("已自动保存", true);
    });

    elements.habitPickerToggle.addEventListener("click", () => {
      const hidden = elements.habitPicker.classList.toggle("hidden");
      elements.habitPickerToggle.setAttribute("aria-expanded", String(!hidden));
      if (!hidden) renderHabitPicker();
    });

    elements.habitPickerSearch.addEventListener("input", () => {
      renderHabitPicker();
    });

    elements.nodeAimClear.addEventListener("click", () => {
      setSelectedNode(null, null);
    });

    document.getElementById("practice-habit-actions").addEventListener("click", (event) => {
      const button = event.target.closest("[data-practice-action]");
      if (!button || hasUnfinishedTimer()) return;
      const goal = selectedPracticeGoal();
      if (!goal) return;
      if (button.dataset.practiceAction === "create") {
        habitFormOpen = true;
        renderHabit();
        if (!elements.habitNameInput.value.trim()) elements.habitNameInput.value = resolveNodeTitle(goal.treeId, goal.targetId).slice(0, 40);
        document.getElementById("habit-use-goal").checked = true;
        setActivePage("habit");
        elements.habitNameInput.focus();
        return;
      }
      if (!state.habit?.active) return;
      if (state.habit.practiceGoal && !globalThis.KHTProductRules.sameGoal(state.habit.practiceGoal, goal) &&
          !window.confirm("替换当前习惯的练习目标？以往的时间和记录会保留。")) return;
      bindPracticeGoal(goal);
      saveState();
      render();
    });
    document.getElementById("habit-practice").addEventListener("click", (event) => {
      if (event.target.closest("[data-unpin-goal]") && state.habit?.practiceGoal) {
        if (state.forest.plan?.habitId === state.habit.id) delete state.forest.plan.habitId;
        delete state.habit.practiceGoal;
        saveState();
        render();
      }
    });
    document.getElementById("todo-list").addEventListener("change", (event) => {
      const note = state.events.find((item) => item.source === "quick-note" && item.id === event.target.dataset.todoId);
      if (note) { note.todoDone = event.target.checked; saveState(); }
    });
    document.getElementById("habit-library").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-edit-habit], button[data-activate-habit]");
      if (!button) return;
      const { editHabit, activateHabit: activateId } = button.dataset;
      const habit = state.habitLibrary.find((item) => item.id === (editHabit || activateId));
      if (!habit) return;
      if (editHabit) {
        openHabitModal(habit, "library");
        return;
      }
      state.habitLibrary = state.habitLibrary.filter((item) => item.id !== habit.id);
      activateHabit(habit);
      saveState();
      render();
      elements.startTimerFromHabitButton.focus();
    });
    document.getElementById("habit-recommendations").addEventListener("click", (event) => {
      const habit = getHabitById(event.target.dataset.recommendHabit);
      if (habit) chooseStartHabit(habit);
    });
    document.getElementById("new-unnamed-habit").addEventListener("click", () => {
      if (hasUnfinishedTimer()) return;
      const habit = normalizeHabit({ id: createId(), name: "未命名习惯" }, false);
      state.habitLibrary.unshift(habit);
      chooseStartHabit(habit);
      startTimer();
      renderHabitLibrary();
    });

    elements.doneList.addEventListener("click", handleRecordActions);
    elements.quickNoteList.addEventListener("click", handleRecordActions);
    elements.habitHistoryList.addEventListener("click", handleRecordActions);

    elements.backupExportButton.addEventListener("click", () => {
      exportBackup();
    });

    elements.backupFileInput.addEventListener("change", async (event) => {
      const input = /** @type {HTMLInputElement} */ (event.currentTarget);
      const file = input.files && input.files[0];
      if (!file) {
        return;
      }
      try {
        const text = await file.text();
        importBackup(text);
      } catch (error) {
        showMessage(elements.backupStatus, `导入失败：${getErrorMessage(error)}`, false);
      } finally {
        input.value = "";
      }
    });

    if (elements.bugForm) {
      elements.bugForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        await submitBugReport();
      });
    }

    elements.modalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      saveModal();
    });

    elements.modalClose.addEventListener("click", closeModal);
    elements.modalCancel.addEventListener("click", closeModal);
    elements.modalRoot.addEventListener("click", (event) => {
      if (event.target === elements.modalRoot) {
        closeModal();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && modalContext) {
        closeModal();
      }
    });
  }

  function handleRecordActions(event) {
    const target = /** @type {HTMLElement} */ (event.target);
    const button = target.closest("[data-action]");
    if (!button) {
      return;
    }

    const action = button.dataset.action;
    const source = button.dataset.source;
    const id = button.dataset.id;
    if (!action || !source || !id) {
      return;
    }

    if (source === "event") {
      const record = state.events.find((item) => item.id === id);
      if (!record) {
        return;
      }
      if (action === "edit") {
        openEventModal(record);
      } else if (action === "delete") {
        const confirmed = window.confirm(`确定删除记录“${record.title}”吗？`);
        if (!confirmed) {
          return;
        }
        state.events = state.events.filter((item) => item.id !== id);
        // 事件是个人数据，可物理删除；草稿只是"尚未声明的证据副本"，证据没了就该走。
        // 已 confirmed 的点亮是追加式声明，保留（见二期 §C3）。
        state.forest.lightups = state.forest.lightups.filter(
          (lightUp) => lightUp.eventId !== id || lightUp.status === "confirmed"
        );
        rebuildLightUpIndex();
        saveState();
        render();
      }
      return;
    }

    if (source === "history") {
      const habit = state.habitHistory.find((item) => item.id === id);
      if (!habit) {
        return;
      }
      if (action === "edit") {
        openHabitModal(habit, "history");
      } else if (action === "delete") {
        const confirmed = window.confirm(`确定删除历史习惯“${habit.name}”吗？`);
        if (!confirmed) {
          return;
        }
        state.habitHistory = state.habitHistory.filter((item) => item.id !== id);
        if (state.timer.selectedHabitId === id) {
          state.timer.selectedHabitId = null;
          state.timer.selectedHabitName = CUSTOM_HABIT_NAME;
        }
        saveState();
        render();
      }
    }
  }

  function createHabit() {
    if (state.habit && state.habit.active && !habitFormOpen) {
      return;
    }
    const name = elements.habitNameInput.value.trim();
    const targetDays = Number(elements.habitDaysInput.value);
    if (!name) {
      return;
    }
    if (!Number.isInteger(targetDays) || targetDays < 21 || targetDays > 365) {
      window.alert("目标天数需要在 21 到 365 之间。");
      return;
    }

    activateHabit({
      id: createId(),
      name,
      startDate: new Date().toISOString(),
      targetDays,
      active: true,
      recurringLog: elements.habitRecurringLogInput.value.trim(),
      completedAt: null
    });

    const goal = !hasUnfinishedTimer() && document.getElementById("habit-use-goal").checked && selectedPracticeGoal();
    if (goal) bindPracticeGoal(goal);
    elements.habitForm.reset();
    elements.habitDaysInput.value = "60";
    saveState();
    render();
    if (goal) setActivePage("timer");
    showMessage(
      elements.backupStatus,
      "已创建习惯。建议在形成第一批事件后导出一次 JSON 备份。",
      true
    );
  }

  function activateHabit(habit) {
    const previousId = state.habit?.id;
    if (state.habit?.active) state.habitHistory.unshift({ ...state.habit, active: false, paused: true });
    state.habit = { ...habit, active: true, paused: false };
    if (!state.timer.sessionStartedAt && !state.timer.running && state.timer.elapsedMs === 0 &&
        (!state.timer.selectedHabitId || state.timer.selectedHabitId === previousId)) {
      state.timer.selectedHabitId = habit.id;
      state.timer.selectedHabitName = habit.name;
    }
    habitFormOpen = false;
  }

  function completeActiveHabit() {
    if (!state.habit || !state.habit.active) {
      return;
    }
    const milestone = globalThis.KHTProductRules.habitMilestone(state.habit, state.events);
    if (!milestone.achieved) {
      window.alert("达到连续四周、每周至少五次后，即可归档为已养成。");
      return;
    }
    const completedAt = new Date().toISOString();
    state.habitHistory.unshift({
      ...state.habit,
      active: false,
      completedAt,
      progressDays: countHabitDays(state.habit, state.events)
    });
    if (state.timer.selectedHabitId === state.habit.id) {
      state.timer.selectedHabitId = null;
      state.timer.selectedHabitName = CUSTOM_HABIT_NAME;
    }
    state.habit = null;
    saveState();
    render();
  }

  function createManualEvent() {
    const title = elements.doneTitleInput.value.trim();
    if (!title) {
      return;
    }
    const habit = resolveSelectedHabitForManualRecord();
    const createdAt = new Date();
    const singleLog = elements.doneLogInput.value.trim();
    const aimNode = resolveAimNode();
    const aimTree = aimNode ? getActiveTree() : null;
    // 旧字段：v3 起不再写 true，点亮由 state.forest.lightups 表达
    const lightUp = false;
    const newEvent = {
      id: createId(),
      habitId: habit ? habit.id : null,
      habitName: habit ? habit.name : null,
      title,
      createdAt: createdAt.toISOString(),
      lightUp,
      singleLog,
      source: "manual",
      durationMs: null,
      report: buildManualReport(habit, title, createdAt, lightUp, singleLog),
      ...(aimNode ? { practiceGoal: selectedPracticeGoal() } : {}),
      tutorialSnapshot: aimNode ? globalThis.KHTProductRules.tutorialSnapshot(state.forest.selectedTutorial) : null,
      nodeSnapshot: aimNode ? { id: aimNode.id, title: nodeTitle(aimNode), goal: aimNode.goal, version: aimNode.version || "seed-1", estMinutes: aimNode.estMinutes } : null,
      nodeId: aimNode ? aimNode.id : null,
      treeId: aimTree ? aimTree.tree.id : null
    };
    state.events.unshift(newEvent);
    if (aimNode) {
      createLightUpDraft(newEvent);
    }
    elements.doneForm.reset();
    saveState();
    render();
    showMessage(elements.battleReport, newEvent.report, true);
  }

  function createQuickNoteEvent() {
    const singleLog = document.getElementById("todo-text").value.trim();
    if (!singleLog) {
      return;
    }
    const createdAt = new Date();
    const action = resolveQuickNoteTitle(singleLog);
    // 旧字段：v3 起不再写 true，点亮由 state.forest.lightups 表达
    const lightUp = false;
    const newEvent = {
      id: createId(),
      habitId: null,
      habitName: null,
      title: action,
      createdAt: createdAt.toISOString(),
      lightUp,
      singleLog,
      todoDone: false,
      source: "quick-note",
      durationMs: null,
      report: buildQuickNoteReport(action, singleLog, createdAt, lightUp),
      nodeId: null,
      treeId: null
    };
    state.events.unshift(newEvent);
    document.getElementById("todo-text").value = "";
    saveState();
    render();

  }

  function resolveSelectedHabitForManualRecord() {
    if (state.habit && state.habit.active) {
      return state.habit;
    }
    if (state.timer.selectedHabitId) {
      return getHabitById(state.timer.selectedHabitId);
    }
    return null;
  }

  function startTimer() {
    if (state.timer.running) {
      return;
    }
    ensureHabitSelection();
    const candidates = getPredictionCandidates();
    if (state.timer.elapsedMs === 0 || !state.timer.predictionCandidates.length) state.timer.predictionCandidates = candidates;
    const action = resolveSelectedAction(candidates);
    state.timer.predictedAction = action;
    if (!state.timer.practiceContext && state.timer.elapsedMs === 0) {
      const habit = resolveSelectedHabit();
      const node = resolveAimNode();
      const tree = node ? getActiveTree() : null;
      state.timer.practiceContext = {
        habit: habit ? { id: habit.id, name: habit.name } : null,
        nodeId: node ? node.id : null, treeId: tree ? tree.tree.id : null,
        nodeSnapshot: node ? { id: node.id, title: nodeTitle(node), goal: node.goal || "", version: node.version || "seed-1", estMinutes: node.estMinutes } : null,
        ...(node ? { practiceGoal: selectedPracticeGoal() } : {}),
        tutorialSnapshot: node ? globalThis.KHTProductRules.tutorialSnapshot(state.forest.selectedTutorial) : null
      };
    }
    elements.timerPredictionInput.value = action;
    // 新一次计时开始后，上一轮留下的提示（比如“不能开始下一次计时”）不再适用
    elements.timerReport.classList.add("hidden");
    elements.timerReport.textContent = "";
    state.timer.startedAt = new Date().toISOString();
    if (!state.timer.sessionId) state.timer.sessionId = createId();
    if (!state.timer.sessionStartedAt) state.timer.sessionStartedAt = state.timer.startedAt;
    state.timer.running = true;
    elements.habitPicker.classList.add("hidden");
    elements.habitPickerToggle.setAttribute("aria-expanded", "false");
    setActionChoicesOpen(false);
    elements.timerReport.classList.add("hidden");
    saveState();
    renderTimer();
  }

  function pauseTimer() {
    if (!state.timer.running) {
      return;
    }
    state.timer.elapsedMs = getElapsedMs();
    state.timer.running = false;
    state.timer.startedAt = null;
    saveState();
    renderTimer();
  }

  function resetTimer() {
    state.timer.sessionId = null;
    state.timer.elapsedMs = 0;
    state.timer.running = false;
    state.timer.startedAt = null;
    state.timer.practiceContext = null;
    state.timer.sessionStartedAt = null;
    state.timer.predictionCandidates = [];
    state.timer.predictedAction = elements.timerPredictionInput.value.trim();
    saveState();
    renderTimer();
  }

  function finishTimer() {
    const elapsedMs = getElapsedMs();
    if (elapsedMs <= 0) {
      return;
    }

    const candidates = getPredictionCandidates();
    const action = state.timer.predictedAction || resolveSelectedAction(candidates);
    const createdAt = new Date();
    const aimNode = resolveAimNode();
    const aimTree = aimNode ? getActiveTree() : null;
    const context = state.timer.practiceContext;
    const habit = context && Object.hasOwn(context, "habit") ? context.habit : resolveSelectedHabit();
    // 旧字段：v3 起不再写 true，点亮由 state.forest.lightups 表达
    const lightUp = false;
    const singleLog = elements.timerSingleLogInput.value.trim();
    const newEvent = {
      id: state.timer.sessionId || createId(),
      habitId: habit ? habit.id : null,
      habitName: habit ? habit.name : null,
      title: action,
      createdAt: createdAt.toISOString(),
      startedAt: state.timer.sessionStartedAt,
      endedAt: createdAt.toISOString(),
      lightUp,
      singleLog,
      source: "timer",
      durationMs: elapsedMs,
      report: buildTimerReport(action, elapsedMs, createdAt, lightUp, habit, singleLog),
      ...(context?.practiceGoal || aimNode ? { practiceGoal: context ? context.practiceGoal : selectedPracticeGoal() } : {}),
      tutorialSnapshot: context ? context.tutorialSnapshot : aimNode ? globalThis.KHTProductRules.tutorialSnapshot(state.forest.selectedTutorial) : null,
      nodeSnapshot: context ? context.nodeSnapshot : aimNode ? { id: aimNode.id, title: nodeTitle(aimNode), goal: aimNode.goal, version: aimNode.version || "seed-1", estMinutes: aimNode.estMinutes } : null,
      nodeId: context ? context.nodeId : aimNode ? aimNode.id : null,
      treeId: context ? context.treeId : aimTree ? aimTree.tree.id : null
    };

    state.events.unshift(newEvent);
    if (newEvent.nodeId) {
      createLightUpDraft(newEvent);
      const plan = state.forest.plan;
      if (plan && plan.treeId === newEvent.treeId && plan.stepId === newEvent.nodeId) {
        if (plan.habitId && plan.habitId !== newEvent.habitId) delete plan.habitId;
        plan.remainingMs = Math.max(0, plan.remainingMs - elapsedMs);
        delete plan.minutes;
        delete plan.stepId;
      }
    }
    state.timer.elapsedMs = 0;
    state.timer.running = false;
    state.timer.startedAt = null;
    state.timer.practiceContext = null;
    state.timer.singleLog = "";
    state.timer.sessionId = null;
    state.timer.predictedAction = "";
    state.timer.selectedOption = "custom";
    state.timer.sessionStartedAt = null;
    state.timer.selectedHabitId = null;
    state.timer.selectedHabitName = CUSTOM_HABIT_NAME;
    state.timer.selectedHabitExplicit = false;
    state.timer.predictionCandidates = [];
    elements.timerPredictionInput.value = "";
    elements.timerSingleLogInput.value = "";
    saveState();
    render();
    showMessage(elements.timerReport, newEvent.report, true);
    if (newEvent.nodeId && newEvent.treeId) {
      const link = document.createElement("a");
      link.className = "action-button";
      link.href = elements.platformEntry.href.split("#")[0] + "#node/" + [newEvent.treeId, newEvent.nodeId].map(encodeURIComponent).join("/");
      link.textContent = globalThis.KHTProductRules.sameGoal(state.forest.plan, newEvent.practiceGoal) ? "核对点亮草稿，继续计划" : "核对点亮草稿";
      link.dataset.practiceReturn = "true";
      elements.timerReport.append(document.createElement("br"), link);
    }
    if (canRecordPracticeWant()) {
      const link = document.createElement("a");
      link.className = "action-button";
      link.href = practiceWantUrl(newEvent);
      link.textContent = "记下这次缺的东西";
      elements.timerReport.append(document.createElement("br"), link);
    }
    renderTimerHistory(action);
    const body = document.getElementById("completion-body");
    body.replaceChildren(...Array.from(elements.timerReport.childNodes, (node) => node.cloneNode(true)));
    if (habit?.id) {
      const totals = document.createElement("p");
      totals.textContent = `${habit.name} · 累计记录 ${state.events.filter((event) => event.habitId === habit.id).length} 次`;
      body.prepend(totals);
    }
    const dialog = document.getElementById("completion-dialog");
    if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
  }

  function startTimerTicker() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
    }
    timerInterval = window.setInterval(() => {
      if (!state.timer.running) {
        return;
      }
      renderTimer();
    }, 250);
  }

  function render() {
    renderOverview();
    renderHabit();
    renderHabitHistory();
    renderDoneList();
    renderQuickNoteList();
    renderHabitLibrary();
    renderNodeCandidates();
    renderHabitEventGroups();
    renderPeriodViews();
    renderRecordTabs();
    renderTimer();
    renderHabitReminder();
    renderBugList(currentBugList);
    renderBackupStatus();
    setActivePage(activePage);
  }

  function renderOverview() {
    document.getElementById("home-account-name").textContent = currentUser ? `${currentUser.name}的空间` : "我的本机空间";
    document.getElementById("home-account-status").textContent = currentUser ? "已登录 · 两个系统共用此账号；记录按你的可见性选择保存。" : "本机模式 · 当前记录保存在此浏览器。";
    const platformUrl = globalThis.KHTRuntime?.platformUrl || document.getElementById("platform-entry").href;
    document.getElementById("home-profile-entry").href = currentUser ? `${platformUrl.replace(/\/$/, "")}/#person/${encodeURIComponent(currentUser.id)}` : platformUrl;
    document.getElementById("home-action-title").textContent = state.timer.running ? "继续当前实践" : "开始一次实践";
    document.getElementById("home-action-description").textContent = state.timer.predictedAction || (state.habit?.active ? `当前习惯：${state.habit.name}` : "直接开始，系统预测；需要时再调整。");
    const recentEvents = state.events.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 4);
    document.getElementById("home-recent-records").innerHTML = recentEvents.length ? recentEvents.map((event) => `<article class="home-record"><span class="record-point" aria-hidden="true"></span><div><h3>${escapeHtml(event.title)}</h3><p>${escapeHtml(event.source === "quick-note" ? "随手记" : event.source === "timer" ? "计时实践" : "事件记录")}${event.durationMs ? ` · ${escapeHtml(formatDuration(event.durationMs))}` : ""}</p></div><time datetime="${escapeAttribute(event.createdAt)}">${escapeHtml(formatDateTime(event.createdAt))}</time></article>`).join("") : '<div class="home-empty"><span class="empty-orbit" aria-hidden="true"></span><div><h3>第一条记录，从现在开始</h3><p>开始一次计时，或在“习惯与事件”中记下做过的事。内容由你决定是否公开。</p></div></div>';
    const todayKey = getDayKey(new Date());
    const totalMs = state.events.filter((event) => event.source === "timer" && getDayKey(event.createdAt) === todayKey).reduce((sum, event) => sum + (event.durationMs || 0), 0);
    elements.overviewTime.textContent = formatDuration(totalMs);
    const todayCount = countEventsOnDate(state.events, new Date());
    const streak = countDailyStreak(state.events);
    const nodeCandidates = buildNodeCandidates(state.events);
    let confirmed = customNodeOverlay.confirmedNodes || [];
    if (LOCAL_ONLY) {
      try {
        confirmed = JSON.parse(localStorage.getItem("knowledge-habit-practice-records") || "[]").filter((record) => record.lightUp);
      } catch { confirmed = []; }
    }
    const litNodeIds = new Set(confirmed.concat(state.forest.lightups.filter((item) => item.status === "confirmed"))
      .map((item) => item.treeId + "::" + item.nodeId).filter((key) => nodeIndex.has(key)));
    elements.overviewToday.textContent = `${todayCount} 次`;
    elements.overviewStreak.textContent = `${streak} 天`;
    elements.overviewActiveHabit.textContent = state.habit && state.habit.active ? state.habit.name : "未设置";
    elements.overviewNodeCandidates.textContent = `${nodeCandidates.length} 个`;
    elements.overviewLitNodes.textContent = `${litNodeIds.size} / ${nodeIndex.size}`;
  }

  function renderHabit() {
    const hasActiveHabit = Boolean(state.habit && state.habit.active);
    elements.habitEmpty.classList.toggle("hidden", hasActiveHabit && !habitFormOpen);
    elements.newHabitToggle.classList.toggle("hidden", !hasActiveHabit);
    elements.newHabitToggle.setAttribute("aria-expanded", String(hasActiveHabit && habitFormOpen));
    elements.newHabitToggle.textContent = habitFormOpen ? "取消新建" : "新建习惯";
    elements.habitFormHint.textContent = hasActiveHabit ? "开始养成新习惯后，当前习惯会暂停，已有记录会保留。" : "还没有激活习惯。先定义一个目标，再开始记录事件。";
    const paused = state.habitHistory.filter(habit => habit.paused);
    elements.habitSwitchField.classList.toggle("hidden", !paused.length);
    elements.habitSwitch.replaceChildren(new Option("选择暂停养成的习惯", ""));
    paused.forEach(habit => elements.habitSwitch.add(new Option(habit.name, habit.id)));
    elements.habitActive.classList.toggle("hidden", !hasActiveHabit);
    const goal = !hasUnfinishedTimer() && selectedPracticeGoal();
    const option = document.getElementById("habit-goal-option");
    const goalKey = goal ? globalThis.KHTProductRules.planHash(goal) : "";
    if (option.dataset.goal !== goalKey) document.getElementById("habit-use-goal").checked = false;
    option.dataset.goal = goalKey;
    option.classList.toggle("hidden", !goal);
    option.querySelector("span").textContent = goal ? "关联练习目标「" + resolveNodeTitle(goal.treeId, goal.targetId) + "」，本次练习计入这个习惯" : "";
    renderHabitPractice(hasActiveHabit ? state.habit : null);
    if (!hasActiveHabit) {
      return;
    }

    const habit = state.habit;
    const progressDays = countHabitDays(habit, state.events);
    const milestone = globalThis.KHTProductRules.habitMilestone(habit, state.events);
    elements.habitTitle.textContent = habit.name;
    elements.habitMeta.textContent = `开始于 ${formatDate(habit.startDate)} · 个人天数目标 ${habit.targetDays} 天`;
    elements.habitDaysProgress.textContent = `${progressDays} / ${habit.targetDays}`;
    elements.habitWeeklyStatus.textContent = buildConsistencySummary(milestone);
    elements.habitRecurringPreview.textContent = habit.recurringLog || "暂无";
    elements.completeHabitButton.disabled = !milestone.achieved;
  }

  function renderHabitHistory() {
    if (!state.habitHistory.length) {
      elements.habitHistoryList.innerHTML = createEmptyCard("暂无其他习惯。");
      return;
    }
    elements.habitHistoryList.innerHTML = state.habitHistory
      .map((habit) => {
        const progressDays = habit.progressDays || countHabitDays(habit, state.events);
        return `
          <article class="done-item">
            <h4>${escapeHtml(habit.name)}</h4>
            <div class="done-meta">开始 ${formatDate(habit.startDate)} · ${habit.paused ? "暂停养成" : habit.completedAt ? "已养成于 " + formatDate(habit.completedAt) : "历史习惯"} · 完成 ${progressDays}/${habit.targetDays} 天</div>
            <div class="habit-log">${escapeHtml(habit.recurringLog || "暂无重复日志")}</div>
            <div class="item-actions">
              <button class="action-button" type="button" data-action="edit" data-source="history" data-id="${habit.id}">编辑</button>
              <button class="action-button danger" type="button" data-action="delete" data-source="history" data-id="${habit.id}">删除</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderRecordTabs() {
    elements.recordTabButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.recordTabTarget === activeRecordTab);
    });
    elements.recordSections.forEach((section) => {
      section.classList.toggle("hidden", section.dataset.recordTab !== activeRecordTab);
    });
  }

  function eventKnowledgeLink(event, tutorial = null) {
    if (!event.treeId || !event.nodeId) return "";
    const platform = elements.platformEntry.href.split("#")[0];
    const node = `#node/${encodeURIComponent(event.treeId)}/${encodeURIComponent(event.nodeId)}`;
    if (!tutorial) return `<a href="${escapeAttribute(platform + node)}">查看当前知识目标</a>`;
    if (![tutorial.id, tutorial.version].every((part) => /^[A-Za-z0-9_-]{1,64}$/.test(part))) return "";
    return `<a href="${escapeAttribute(platform + node + "/tutorial/" + tutorial.id + "/" + tutorial.version)}">打开当时使用的教程版本</a>`;
  }

  function renderDoneList() {
    const formalEvents = state.events.filter((event) => event.source !== "quick-note");
    const filtered = filterEvents(formalEvents, activeRange, elements.eventSearchInput.value.trim());
    if (!filtered.length) {
      elements.doneList.innerHTML = createEmptyCard("当前筛选条件下还没有事件。");
      return;
    }
    elements.doneList.innerHTML = filtered
      .map((event) => {
        const habitText = event.habitName ? ` · 习惯 ${escapeHtml(event.habitName)}` : "";
        const log = event.singleLog ? `<div class="habit-log">${escapeHtml(event.singleLog)}</div>` : "";
        const durationText = event.durationMs ? ` · ${formatDuration(event.durationMs)}` : "";
        const sourceText =
          event.source === "timer"
            ? "计时"
            : event.source === "quick-note"
              ? "随手记"
              : "手动";
        const lightUpText = escapeHtml(resolveEventLightUpBadge(event));
        return `
          <article class="done-item" id="practice-${escapeAttribute(event.id)}">
            <h4>${escapeHtml(event.title)}</h4>
            <div class="done-meta">${formatDateTime(event.createdAt)} · ${sourceText}${durationText}${habitText} · ${lightUpText}</div>
            ${event.practiceGoal?.sourceRecordId && !LOCAL_ONLY ? `<a class="practice-origin" href="${escapeAttribute(practiceOriginUrl(event.practiceGoal))}">查看计划参考的实践</a>` : ""}
            ${event.nodeSnapshot ? `<details class="event-method"><summary>当时的目标：${escapeHtml(event.nodeSnapshot.title)}</summary><div class="habit-log">${escapeHtml(event.nodeSnapshot.goal || "")}</div></details>` : ""}
            ${event.tutorialSnapshot ? `<details class="event-method"><summary>所用知识：${escapeHtml(event.tutorialSnapshot.title)} · ${escapeHtml(event.tutorialSnapshot.version.slice(0, 8))}</summary><div class="habit-log">${escapeHtml(event.tutorialSnapshot.method)}</div>${eventKnowledgeLink(event, event.tutorialSnapshot)}</details>` : ""}
            ${log}
            <div class="item-actions">
              ${canRecordPracticeWant() ? `<a class="action-button" href="${escapeAttribute(practiceWantUrl(event))}">记下这次缺的东西</a>` : ""}
              <button class="action-button" type="button" data-action="edit" data-source="event" data-id="${event.id}">编辑</button>
              <button class="action-button danger" type="button" data-action="delete" data-source="event" data-id="${event.id}">删除</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function canRecordPracticeWant() {
    return Boolean(currentUser && !guestMode && !LOCAL_ONLY);
  }

  function practiceWantUrl(event) {
    const params = new URLSearchParams({ practice: event.title, practiceId: event.id });
    return "/wants/#" + params;
  }

  function renderQuickNoteList() {
    const quickNotes = state.events.filter((event) => event.source === "quick-note");
    document.getElementById("todo-list").innerHTML = quickNotes.filter((event) => typeof event.todoDone === "boolean").map((event) =>
      `<label><input type="checkbox" data-todo-id="${escapeAttribute(event.id)}" ${event.todoDone ? "checked" : ""}>${escapeHtml(event.singleLog)}</label>`).join("");
    if (!quickNotes.length) {
      elements.quickNoteList.innerHTML = createEmptyCard("还没有随手记。");
      return;
    }
    elements.quickNoteList.innerHTML = quickNotes
      .map((event) => {
        return `
          <article class="done-item">
            <h4>${escapeHtml(event.title)}</h4>
            <div class="done-meta">${formatDateTime(event.createdAt)} · 随手记 · ${escapeHtml(resolveEventLightUpBadge(event))}</div>
            <div class="habit-log">${escapeHtml(event.singleLog || "")}</div>
            <div class="item-actions">
              <button class="action-button" type="button" data-action="edit" data-source="event" data-id="${event.id}">编辑</button>
              <button class="action-button danger" type="button" data-action="delete" data-source="event" data-id="${event.id}">删除</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderNodeCandidates() {
    const candidates = buildNodeCandidates(state.events);
    if (!candidates.length) {
      elements.nodeCandidateList.innerHTML = createEmptyCard("当同一个动作重复出现时，这里会自动浮出节点候选。");
      return;
    }
    elements.nodeCandidateList.innerHTML = candidates
      .map((candidate) => {
        const habitText = candidate.habitName ? ` · ${escapeHtml(candidate.habitName)}` : "";
        return `
          <article class="done-item">
            <h4>${escapeHtml(candidate.title)}</h4>
            <div class="done-meta">重复 ${candidate.count} 次${habitText} · 最近一次 ${formatDateTime(candidate.lastCreatedAt)}</div>
            <div class="habit-log">${escapeHtml(candidate.summary)}</div>
          </article>
        `;
      })
      .join("");
  }

  function renderHabitEventGroups() {
    const groups = buildHabitGroups(state.events);
    if (!groups.length) {
      elements.habitEventGroups.innerHTML = createEmptyCard("还没有按习惯归档的事件链。");
      return;
    }
    elements.habitEventGroups.innerHTML = groups
      .map((group) => {
        const renderEvent = (event) => {
          const durationText = Number.isFinite(event.durationMs) ? ` · ${formatDuration(event.durationMs)}` : "";
          const note = event.singleLog ? `<p class="habit-log">${escapeHtml(event.singleLog)}</p>` : "";
          const goal = event.nodeSnapshot?.title ? `<p>当时的知识目标：${escapeHtml(event.nodeSnapshot.title)}</p>` : "";
          const method = event.tutorialSnapshot?.title ? `<p>使用的方法：${escapeHtml(event.tutorialSnapshot.title)}</p>` : "";
          const targetLink = eventKnowledgeLink(event);
          const versionLink = event.tutorialSnapshot ? eventKnowledgeLink(event, event.tutorialSnapshot) : "";
          return `
            <div class="group-event">
              <div class="group-event-title">${escapeHtml(event.title)}</div>
              <div class="done-meta">${formatDateTime(event.createdAt)}${durationText}</div>
              ${note || goal || method || targetLink ? `<details><summary>查看事件详情</summary>${note}${goal}${method}${targetLink ? `<p>${targetLink}</p>` : ""}${versionLink ? `<p>${versionLink}</p>` : ""}</details>` : ""}
            </div>
          `;
        };
        const recent = group.events.slice(0, 6).map(renderEvent).join("");
        const older = group.events.slice(6);
        return `
          <article class="done-item">
            <div class="group-header">
              <h4>${escapeHtml(group.label)}</h4>
              <span class="meta-note">${group.events.length} 条事件</span>
            </div>
            <div class="group-events">${recent}</div>
            ${older.length ? `<details><summary>展开更早的 ${older.length} 条事件</summary><div class="group-events">${older.map(renderEvent).join("")}</div></details>` : ""}
          </article>
        `;
      })
      .join("");
  }

  function renderPeriodViews() {
    renderPeriodList(elements.dayViewList, buildPeriodGroups(state.events, "day"), "今天还没有任何记录。");
    renderPeriodList(elements.weekViewList, buildPeriodGroups(state.events, "week"), "最近还没有周视角记录。");
    renderPeriodList(elements.monthViewList, buildPeriodGroups(state.events, "month"), "最近还没有月视角记录。");
  }

  function renderPeriodList(container, groups, emptyMessage) {
    if (!groups.length) {
      container.innerHTML = createEmptyCard(emptyMessage);
      return;
    }
    container.innerHTML = groups
      .map((group) => {
        return `
          <article class="done-item">
            <h4>${escapeHtml(group.label)}</h4>
            <div class="done-meta">共 ${group.total} 条 · 正式事件 ${group.formalCount} 条 · 随手记 ${group.quickNoteCount} 条 · 已计时 ${formatDuration(group.totalMs)}</div>
            <div class="meta-note">${group.unmeasuredCount} 条完成记录未计时，不用估算时长代替实际记录。</div>
            <div class="habit-log">${escapeHtml(group.summary)}</div>
          </article>
        `;
      })
      .join("");
  }

  function renderTimer() {
    elements.startTimerFromHabitButton.textContent = hasUnfinishedTimer()
      ? "返回当前计时"
      : "从该习惯开始计时";
    const elapsedMs = getElapsedMs();
    elements.timerDisplay.textContent = formatDuration(elapsedMs);
    document.getElementById("sidebar-clock").textContent = formatDuration(elapsedMs);
    elements.timerStartButton.textContent = elapsedMs > 0 && !state.timer.running ? "继续计时" : "开始计时";
    elements.timerStartButton.disabled = state.timer.running;
    elements.timerPauseButton.disabled = !state.timer.running;
    elements.timerResetButton.disabled = elapsedMs <= 0;
    elements.timerFinishButton.disabled = elapsedMs <= 0;
    elements.timerPreparationHint.classList.toggle("hidden", state.timer.running);
    renderResumeLink();
    if (!elements.timerPredictionInput.value && state.timer.predictedAction) {
      elements.timerPredictionInput.value = state.timer.predictedAction;
    }
    const candidates = currentPredictionCandidates();
    const prediction = currentTimerAction();
    elements.timerPredictionDisplay.textContent = prediction;
    document.getElementById("timer-action-prev").disabled = candidates.length < 2;
    document.getElementById("timer-action-next").disabled = candidates.length < 2;
    const suggestionKey = JSON.stringify([candidates, state.timer.selectedOption]);
    if (elements.timerSuggestions.dataset.renderKey !== suggestionKey) {
      renderSuggestions(candidates);
      elements.timerSuggestions.dataset.renderKey = suggestionKey;
    }
    renderHabitPicker();
    const habit = getHabitById(state.timer.selectedHabitId);
    const recurringLog = habit ? habit.recurringLog : Object.hasOwn(state.settings.actionLogs, prediction) ? state.settings.actionLogs[prediction] : (state.habit?.name === prediction ? state.habit.recurringLog || "" : "");
    if (elements.timerRecurringLog.value !== recurringLog) elements.timerRecurringLog.value = recurringLog;
    if (elements.timerSingleLogInput.value !== state.timer.singleLog) elements.timerSingleLogInput.value = state.timer.singleLog || "";
    setRecurringStatus(elements.timerRecurringLog.value ? "已保存在重复日志" : "可选，下次做这件事时可复用", Boolean(elements.timerRecurringLog.value));
    renderAimLine();
  }

  function renderSuggestions(candidates) {
    const slots = ["p1", "p2", "p3"];
    elements.timerSuggestions.innerHTML = slots
      .map((slot, index) => {
        const title = candidates[index];
        const isActive = title === currentTimerAction();
        const disabled = !title;
        return `
          <button
            class="timer-suggestion${isActive ? " active" : ""}"
            type="button"
            data-slot="${slot}"
            data-title="${escapeAttribute(title || "")}"
            aria-pressed="${isActive}"
            ${disabled ? "disabled" : ""}
          >
            ${title ? escapeHtml(title) : `候选 ${index + 1}`}
          </button>
        `;
      })
      .concat(
        `<button class="timer-suggestion${!candidates.includes(currentTimerAction()) ? " active" : ""}" type="button" data-slot="custom">自定义</button>`
      )
      .join("");

    Array.from(elements.timerSuggestions.querySelectorAll(".timer-suggestion")).forEach((button) => {
      button.addEventListener("click", () => {
        const slot = button.dataset.slot || "custom";
        if (slot === "custom") {
          state.timer.selectedOption = "custom";
          saveState();
          renderTimer();
          elements.timerPredictionInput.focus();
          return;
        }
        const title = button.dataset.title || "";
        if (!title) {
          return;
        }
        selectTimerAction(title);
      });
    });
  }

  function currentPredictionCandidates() {
    return state.timer.predictionCandidates.length && (state.timer.running || state.timer.elapsedMs > 0)
      ? state.timer.predictionCandidates : getPredictionCandidates();
  }

  function currentTimerAction() {
    return state.timer.predictedAction || resolveSelectedAction(currentPredictionCandidates());
  }

  function setActionChoicesOpen(open) {
    elements.timerActionChoices.classList.toggle("hidden", !open);
    elements.timerPredictionDisplay.setAttribute("aria-expanded", String(open));
    if (open) {
      renderActionSearch();
      elements.timerPredictionInput.focus();
    } else {
      elements.habitPicker.classList.add("hidden");
      elements.habitPickerToggle.setAttribute("aria-expanded", "false");
    }
  }

  function selectTimerAction(title) {
    state.timer.predictedAction = title;
    state.timer.selectedOption = "custom";
    elements.timerPredictionInput.value = title;
    if (!state.timer.selectedHabitExplicit) {
      state.timer.selectedHabitId = null;
      ensureHabitSelection();
    }
    saveState();
    renderTimer();
    setActionChoicesOpen(false);
    elements.timerPredictionDisplay.focus();
  }

  function cycleCurrentAction(direction) {
    const candidates = currentPredictionCandidates();
    if (!candidates.length) return;
    const index = candidates.indexOf(currentTimerAction());
    selectTimerAction(candidates[(index + direction + candidates.length) % candidates.length]);
  }

  function renderActionSearch() {
    const query = /** @type {HTMLInputElement} */ (document.getElementById("timer-history-search")).value.trim().toLowerCase();
    const titles = [...new Set(state.events.filter((event) => event.source !== "quick-note").map((event) => event.title))];
    const matches = titles.filter((title) => !query || title.toLowerCase().includes(query)).slice(0, 12);
    elements.timerEventSearchResults.innerHTML = matches.map((title) => `<button class="event-choice" type="button" data-event-title="${escapeAttribute(title)}">${escapeHtml(title)}</button>`).join("");
    const sequence = state.events.filter((event) => event.source !== "quick-note").slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(-16);
    document.getElementById("timer-event-graph-content").innerHTML = sequence.length ? sequence.map((event, index) => `${index ? '<span class="sequence-arrow" aria-hidden="true">→</span>' : ""}<button class="event-choice" type="button" data-event-title="${escapeAttribute(event.title)}"><strong>${escapeHtml(event.title)}</strong><time>${escapeHtml(formatDateTime(event.createdAt))}</time></button>`).join("") : '<p class="meta-note">留下记录后，这里会出现真实的事件顺序。</p>';
    [elements.timerEventSearchResults, document.getElementById("timer-event-graph-content")].forEach((container) => {
      container.querySelectorAll("[data-event-title]").forEach((button) => {
        button.addEventListener("click", () => selectTimerAction(/** @type {HTMLElement} */ (button).dataset.eventTitle));
      });
    });
  }

  function renderTimerHistory(action) {
    const records = state.events.filter((event) => event.title === action && event.source !== "quick-note");
    const today = getDayKey(new Date());
    const todayCount = records.filter((event) => getDayKey(event.createdAt) === today).length;
    const history = document.createElement("div");
    history.className = "timer-report-history";
    history.innerHTML = `<p>今天记录 ${todayCount} 次 · 累计 ${records.length} 次</p><details><summary>这件事的历史记录</summary>${records.slice(0, 12).map((event) => `<article><time>${escapeHtml(formatDateTime(event.createdAt))}</time><span>${event.durationMs ? escapeHtml(formatDuration(event.durationMs)) : "未计时"}</span>${event.singleLog ? `<p>${escapeHtml(event.singleLog)}</p>` : ""}</article>`).join("")}</details>`;
    elements.timerReport.append(history);
  }

  function renderHabitReminder() {
    if (!state.habit || !state.habit.active) {
      elements.habitReminder.classList.add("hidden");
      elements.habitReminder.textContent = "";
      return;
    }
    const todayCount = countHabitEventsOnDate(state.habit.id, state.events, new Date());
    elements.habitReminder.classList.remove("hidden");
    elements.habitReminder.textContent =
      todayCount > 0
        ? `今日已完成 ${todayCount} 次`
        : `今日尚未完成“${state.habit.name}”，适合先做一次最小动作`;
  }

  function hasUnfinishedTimer() {
    return globalThis.KHTProductRules.hasUnfinishedTimer(state.timer);
  }

  function chooseStartHabit(habit) {
    if (hasUnfinishedTimer()) return;
    state.timer.selectedHabitId = habit?.id || null;
    state.timer.selectedHabitName = habit?.name || CUSTOM_HABIT_NAME;
    state.timer.selectedHabitExplicit = true;
    state.timer.selectedOption = "custom";
    if (!state.forest.selectedTutorial) {
      state.timer.predictedAction = habit?.name || "";
      elements.timerPredictionInput.value = state.timer.predictedAction;
    }
    saveState();
    renderTimer();
  }

  function renderHabitLibrary() {
    const library = document.getElementById("habit-library");
    library.replaceChildren();
    if (!state.habitLibrary.length) return;
    // 同名的未命名习惯可能有多个，按原有 ID 展示各自的最近一次练习。
    const lastEvents = new Map();
    for (const event of state.events) {
      if (!event.habitId || event.source === "quick-note") continue;
      const previous = lastEvents.get(event.habitId);
      if (!previous || Date.parse(previous.createdAt) < Date.parse(event.createdAt)) lastEvents.set(event.habitId, event);
    }
    const hint = state.habit?.active
      ? `切换后将暂停养成“${escapeHtml(state.habit.name)}”，已有记录会保留。`
      : "可以先编辑名称和固定步骤。开始养成后，以前的练习也计入进度。";
    library.innerHTML = `<section class="panel">
      <div class="panel-header"><div><h2>习惯库</h2><p>${hint}</p></div></div>
      <div class="habit-card">${state.habitLibrary.map((habit) => {
        const last = lastEvents.get(habit.id);
        const context = last
          ? `上次练习 · ${formatDateTime(last.createdAt)} · ${escapeHtml(last.title)}`
          : `创建于 ${formatDateTime(habit.startDate)}`;
        return `<article class="habit-main">
          <div class="habit-summary"><h3>${escapeHtml(habit.name)}</h3><p>${context}</p></div>
          <div class="habit-actions">
            <button class="secondary" type="button" data-edit-habit="${escapeAttribute(habit.id)}">编辑习惯</button>
            <button class="primary" type="button" data-activate-habit="${escapeAttribute(habit.id)}">${state.habit?.active ? "切换养成" : "开始养成"}</button>
          </div>
        </article>`;
      }).join("")}</div>
    </section>`;
  }

  function renderHabitPicker() {
    ensureHabitSelection();
    const open = hasUnfinishedTimer();
    document.getElementById("habit-start").hidden = open;
    if (open && elements.habitPicker.classList.contains("hidden")) return;
    const keyword = elements.habitPickerSearch.value.trim().toLowerCase();
    const habits = getAvailableHabits().filter((habit) => {
      if (!keyword) {
        return true;
      }
      return habit.name.toLowerCase().includes(keyword);
    });

    const available = getAvailableHabits();
    const scores = new Map(available.map((habit) => [habit.id, habit.active ? 4 : 0]));
    state.events.filter((event) => event.source !== "quick-note" && scores.has(event.habitId))
      .slice(0, 10).forEach((event, index) => scores.set(event.habitId, scores.get(event.habitId) + Math.max(1, 5 - index)));
    const recommended = available.slice().sort((left, right) => scores.get(right.id) - scores.get(left.id)).slice(0, 3);
    document.getElementById("habit-recommendations").innerHTML = recommended.map((habit) =>
      `<button class="habit-picker-item" type="button" data-recommend-habit="${escapeAttribute(habit.id)}" aria-pressed="${habit.id === state.timer.selectedHabitId}">${escapeHtml(habit.name)}</button>`).join("");

    const items = [{ id: "", name: CUSTOM_HABIT_NAME, label: CUSTOM_HABIT_NAME }].concat(
      habits.map((habit) => ({
        id: habit.id,
        name: habit.name,
        label: habit.active ? `${habit.name} · 当前养成中` : `${habit.name} · 历史习惯`
      }))
    );

    elements.timerHabitLabel.textContent = state.timer.selectedHabitName || CUSTOM_HABIT_NAME;
    elements.habitPickerList.innerHTML = items
      .map((item) => {
        const isActive = item.id
          ? item.id === state.timer.selectedHabitId
          : state.timer.selectedHabitId === null && state.timer.selectedHabitName === CUSTOM_HABIT_NAME;
        return `
          <button
            class="habit-picker-item${isActive ? " active" : ""}"
            type="button"
            data-habit-id="${escapeAttribute(item.id)}"
            data-habit-name="${escapeAttribute(item.name)}"
          >
            ${escapeHtml(item.label)}
          </button>
        `;
      })
      .join("");

    Array.from(elements.habitPickerList.querySelectorAll(".habit-picker-item")).forEach((button) => {
      button.addEventListener("click", () => {
        const habit = getHabitById(button.dataset.habitId);
        if (hasUnfinishedTimer()) {
          state.timer.selectedHabitId = habit?.id || null;
          state.timer.selectedHabitName = habit?.name || CUSTOM_HABIT_NAME;
          state.timer.selectedHabitExplicit = true;
          if (state.timer.practiceContext) state.timer.practiceContext.habit = habit ? { id: habit.id, name: habit.name } : null;
          saveState();
          renderTimer();
        } else {
          chooseStartHabit(habit);
        }
      });
    });
  }

  function selectedPracticeGoal() {
    const node = resolveAimNode();
    if (!node) return null;
    const { plan, selectedTutorial } = state.forest;
    const treeId = getActiveTree().tree.id;
    return globalThis.KHTProductRules.practiceGoal(plan?.stepId === node.id && treeId === plan.treeId ? plan : {
      treeId, targetId: node.id, tutorialId: selectedTutorial?.id, tutorialVersion: selectedTutorial?.version
    });
  }

  function bindPracticeGoal(goal) {
    const habit = state.habit;
    habit.practiceGoal = goal;
    if (globalThis.KHTProductRules.sameGoal(state.forest.plan, goal)) state.forest.plan.habitId = habit.id;
    Object.assign(state.timer, { selectedHabitId: habit.id, selectedHabitName: habit.name, selectedHabitExplicit: true });
  }

  function practiceOriginUrl(goal) {
    return new URL("product.html?view=practice-detail&record=" + encodeURIComponent(goal.sourceRecordId),
      elements.platformEntry.href.split("#")[0].replace(/\/?$/, "/")).href;
  }

  function renderPracticeBudget(node) {
    const plan = state.forest.plan;
    const relevant = node && plan?.stepId === node.id && plan.treeId === (state.timer.practiceContext?.treeId || getActiveTree()?.tree.id);
    document.getElementById("practice-budget").classList.toggle("hidden", !relevant);
    if (!relevant) return;
    const stepMs = Math.min(plan.minutes * 60000, plan.remainingMs);
    const elapsed = getElapsedMs();
    const meter = document.getElementById("practice-elapsed");
    meter.max = Math.max(1, stepMs);
    meter.value = Math.min(stepMs, elapsed);
    const remaining = (ms) => formatDuration(Math.ceil((ms - elapsed) / 1000) * 1000).slice(3);
    const message = elapsed >= plan.remainingMs ? "本轮时间已用完，可以继续计时或结束记录" :
      (elapsed >= stepMs ? "本步建议时间已到" : "本步还剩 " + remaining(stepMs)) + " · 本轮还剩 " + remaining(plan.remainingMs);
    const label = document.getElementById("practice-remaining");
    if (label.textContent !== message) label.textContent = message;
  }

  function renderPracticeGuide(node) {
    const guide = document.getElementById("practice-instructions");
    const actions = document.getElementById("practice-habit-actions");
    const inSession = hasUnfinishedTimer();
    const context = state.timer.practiceContext;
    // Clearing a pending aim never changes the snapshot of a session in progress.
    elements.nodeAimClear.classList.toggle("hidden", Boolean(context?.nodeSnapshot));
    document.getElementById("node-aim-change").classList.toggle("hidden", inSession);
    if (!node) {
      guide.classList.add("hidden");
      guide.open = false;
      guide.removeAttribute("data-guide");
      document.getElementById("practice-instructions-body").replaceChildren();
      actions.replaceChildren();
      return;
    }
    const method = context ? context.tutorialSnapshot : state.forest.selectedTutorial;
    const goal = context ? context.practiceGoal : selectedPracticeGoal();
    const treeId = context?.treeId || getActiveTree()?.tree.id;
    const hint = node.verifyHint || getNodeById(treeId, node.id)?.verifyHint;
    const habit = state.habit?.active ? state.habit : null;
    const pinned = habit && globalThis.KHTProductRules.sameGoal(habit.practiceGoal, goal);
    const selected = pinned && state.timer.selectedHabitId === habit.id;
    const key = JSON.stringify([node.id, treeId, node.version, method?.id, method?.version, goal, habit?.id, habit?.name, pinned, selected, inSession]);
    if (guide.dataset.guide === key) return;
    guide.dataset.guide = key;
    guide.classList.toggle("hidden", !method?.method && !node.goal && !hint);
    const body = document.getElementById("practice-instructions-body");
    const methodText = (method?.method || "").split(/```sql\n([\s\S]*?)\n```/g).map((part, index) =>
      index % 2 ? `<pre tabindex="0"><code>${escapeHtml(part)}</code></pre>` : `<p>${escapeHtml(part.trim())}</p>`).join("");
    body.innerHTML = `
      ${node.goal ? `<p>${escapeHtml(node.goal)}</p>` : ""}
      ${method?.method ? methodText : ""}
      ${hint ? `<p><strong>如何自证</strong> ${escapeHtml(hint)}</p>` : ""}
      ${goal?.sourceRecordId && !LOCAL_ONLY ? `<a href="${escapeAttribute(practiceOriginUrl(goal))}" target="_blank" rel="noopener">对照最初参考的实践</a>` : ""}`;
    if (inSession || !goal) { actions.replaceChildren(); return; }
    const title = resolveNodeTitle(goal.treeId, goal.targetId);
    actions.innerHTML = selected ? `<span>本次计入「${escapeHtml(habit.name)}」，下次可从习惯接着练。</span>` :
      `${habit ? `<button type="button" class="action-button" data-practice-action="pin">${pinned ? "本次计入" : "将目标关联到"}「${escapeHtml(habit.name)}」</button>` : ""}
      <button type="button" class="action-button" data-practice-action="create">把「${escapeHtml(title)}」设为新习惯</button>`;
  }

  function renderResumeLink() {
    const link = document.getElementById("resume-practice");
    const goal = state.habit?.active && state.habit.practiceGoal;
    const target = goal && getNodeById(goal.treeId, goal.targetId);
    if (!target || hasUnfinishedTimer() || resolveAimNode()) {
      link.classList.add("hidden");
      link.removeAttribute("href");
      link.textContent = "";
      return;
    }
    const last = state.events.find((event) => event.habitId === state.habit.id && globalThis.KHTProductRules.sameGoal(event.practiceGoal, goal));
    const draft = last && findLightUpByEventId(last.id)?.status === "draft" && getNodeById(last.treeId, last.nodeId);
    const hash = draft ? "#node/" + [last.treeId, last.nodeId].map(encodeURIComponent).join("/") : "#habit-practice";
    link.href = elements.platformEntry.href.split("#")[0] + hash;
    link.textContent = draft ? "核对上次练习「" + nodeTitle(draft) + "」" : "接着练习「" + nodeTitle(target) + "」";
    link.classList.remove("hidden");
  }

  function renderHabitPractice(habit) {
    const section = document.getElementById("habit-practice");
    if (!habit) { section.replaceChildren(); return; }
    const days = globalThis.KHTProductRules.habitWeek(habit, state.events);
    const total = days.reduce((sum, day) => sum + day.durationMs, 0);
    const count = days.reduce((sum, day) => sum + day.count, 0);
    const peak = Math.max(...days.map((day) => day.durationMs), 1);
    const bars = days.map(({ count, durationMs }, index) => {
      const day = "一二三四五六日"[index];
      const label = `周${day}，${count} 次，计时 ${formatDuration(durationMs)}`;
      const duration = durationMs >= 60000 ? Math.floor(durationMs / 60000) + "分" : durationMs > 0 ? "不到1分" : count ? "未计时" : "";
      return `<li title="${label}" aria-label="${label}"><span class="week-track"><span style="width:${100 * durationMs / peak}%"></span></span><span>周${day}</span><b>${count ? count + " 次" : "—"}</b><small>${duration}</small></li>`;
    }).join("");
    const goal = habit.practiceGoal;
    const target = goal && getNodeById(goal.treeId, goal.targetId);
    const latest = goal && state.events.find((event) => event.habitId === habit.id && globalThis.KHTProductRules.sameGoal(event.practiceGoal, goal));
    const url = elements.platformEntry.href.split("#")[0] + "#habit-practice";
    section.innerHTML = `
      <div class="practice-week-heading"><strong>本周练习 ${count} 次</strong><span>实际计时 ${formatDuration(total)}</span></div>
      <ol class="practice-week" aria-label="每天练习次数和计时时长">${bars}</ol>
      ${goal ? `<div class="habit-resume"><div><strong>${target ? escapeHtml(nodeTitle(target)) : "关联的目标目前不可查看"}</strong>
        ${latest ? `<p>上次练到「${escapeHtml(latest.nodeSnapshot?.title || latest.title)}」${latest.durationMs ? "，用时 " + formatDuration(latest.durationMs) : ""}</p>` : ""}
        </div><div class="item-actions">
          ${target ? `<a class="action-button" data-practice-return="true" href="${escapeAttribute(url)}">接着练习</a>` : ""}
          <button class="action-button" type="button" data-unpin-goal>解除关联</button></div></div>` : ""}`;
  }

  // 无瞄准且没有失效提示时隐藏整个区域。
  function renderAimLine() {
    // 先清理、再消费一次性提示；已清理过时 prune 会早退，不会误伤提示
    pruneStaleAim();
    if (lastAimNotice) {
      elements.nodeAimNotice.textContent = AIM_NOTICE_TEXT[lastAimNotice];
      elements.nodeAimNotice.classList.remove("hidden");
      lastAimNotice = null;
    }
    const context = state.timer.practiceContext;
    const node = context ? context.nodeSnapshot || getNodeById(context.treeId, context.nodeId) : resolveAimNode();
    renderPracticeBudget(node);
    renderPracticeGuide(node);
    const noticeShown = !elements.nodeAimNotice.classList.contains("hidden");
    if (!node && !noticeShown) {
      elements.nodeAimLabel.textContent = "";
      elements.nodeAimLine.classList.add("hidden");
      return;
    }
    elements.nodeAimLine.classList.remove("hidden");
    if (node) {
      const plan = state.forest.plan;
      const target = plan?.stepId === node.id && plan.treeId === (context?.treeId || getActiveTree()?.tree.id) && getNodeById(plan.treeId, plan.targetId);
      const minutes = target ? plan.minutes : node.estMinutes;
      const overMinutes = getElapsedMs() > Number(minutes) * 60000;
      elements.nodeAimLabel.textContent = `这次对着：${nodeTitle(node)} · 建议 ${node.estMinutes} 分钟${overMinutes ? " · 已超过建议时长" : ""}`;
      if (target) {
        const step = target.id === node.id ? nodeTitle(target) : nodeTitle(target) + " · 本步练习" + nodeTitle(node);
        const full = minutes < node.estMinutes ? "（完整练习约 " + node.estMinutes + " 分钟）" : "";
        elements.nodeAimLabel.textContent = `${step} · ${minutes} 分钟${full}${overMinutes ? " · 已超过计划时长" : ""}`;
      }
      const method = context ? context.tutorialSnapshot : state.forest.selectedTutorial;
      if (method) {
        elements.nodeAimLabel.textContent += ` · 方法：${method.title}`;
        if (!state.timer.running && !state.timer.sessionStartedAt && !getElapsedMs() &&
            method.startAction && method.startAction !== currentTimerAction()) {
          elements.nodeAimLabel.textContent += ` · 前五分钟：${method.startAction}`;
        }
      }
    } else {
      elements.nodeAimLabel.textContent = "";
    }
  }

  function renderBackupStatus() {
    if (!state.settings.lastBackupAt) {
      showMessage(
        elements.backupStatus,
        "还没有导出过备份。建议在形成第一轮稳定事件之后先导出一份 JSON。",
        true
      );
      return;
    }
    showMessage(
      elements.backupStatus,
      `最近一次备份时间：${formatDateTime(state.settings.lastBackupAt)}。部署前请再导出一份。`,
      true
    );
  }

  function renderBugList(bugs) {
    if (!elements.bugList) {
      return;
    }
    if (!bugs.length) {
      elements.bugList.innerHTML = createEmptyCard("还没有反馈记录。");
      return;
    }
    elements.bugList.innerHTML = bugs
      .map((bug) => {
        return `
          <article class="done-item">
            <h4>${escapeHtml(bug.title)}</h4>
            <div class="done-meta">${formatDateTime(bug.createdAt)} · 严重级别 ${escapeHtml(resolveSeverityLabel(bug.severity))}${bug.page ? ` · 页面 ${escapeHtml(bug.page)}` : ""}</div>
          </article>
        `;
      })
      .join("");
  }

  function setActivePage(page) {
    activePage = page;
    elements.pages.forEach((section) => {
      section.classList.toggle("hidden", section.dataset.page !== page);
    });
    elements.navButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.pageTarget === page);
      if (button.closest(".nav")) {
        if (button.dataset.pageTarget === page) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      }
    });
    if (page === "bug") {
      void loadRemoteBugs();
    }
  }

  function openHabitModal(habit, source) {
    modalContext = { type: "habit", id: habit.id, source };
    elements.modalTitle.textContent = "编辑习惯";
    elements.modalFields.innerHTML = `
      <label class="field">
        <span>习惯名称</span>
        <input id="modal-habit-name" type="text" maxlength="40" value="${escapeAttribute(habit.name)}" />
      </label>
      <label class="field">
        <span>目标天数</span>
        <input id="modal-habit-days" type="number" min="21" max="365" value="${habit.targetDays}" />
      </label>
      <label class="field">
        <span>重复日志</span>
        <textarea id="modal-habit-log" rows="5" maxlength="400">${escapeHtml(habit.recurringLog || "")}</textarea>
      </label>
    `;
    openModal();
  }

  function openEventModal(record) {
    modalContext = { type: "event", id: record.id };
    elements.modalTitle.textContent = "编辑事件";
    elements.modalFields.innerHTML = `
      <label class="field">
        <span>事件标题</span>
        <input id="modal-event-title" type="text" maxlength="${Math.max(80, record.title.length)}" value="${escapeAttribute(record.title)}" />
      </label>
      <label class="field">
        <span>单次日志</span>
        <textarea id="modal-event-log" rows="5" maxlength="400">${escapeHtml(record.singleLog || "")}</textarea>
      </label>
    `;
    openModal();
  }

  function openModal() {
    elements.modalRoot.classList.remove("hidden");
    elements.modalRoot.setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    modalContext = null;
    elements.modalFields.innerHTML = "";
    elements.modalRoot.classList.add("hidden");
    elements.modalRoot.setAttribute("aria-hidden", "true");
  }

  function saveModal() {
    if (!modalContext) {
      return;
    }

    if (modalContext.type === "habit") {
      const nameInput = /** @type {HTMLInputElement | null} */ (document.getElementById("modal-habit-name"));
      const daysInput = /** @type {HTMLInputElement | null} */ (document.getElementById("modal-habit-days"));
      const logInput = /** @type {HTMLTextAreaElement | null} */ (document.getElementById("modal-habit-log"));
      const name = nameInput ? nameInput.value.trim() : "";
      const targetDays = daysInput ? Number(daysInput.value) : Number.NaN;
      const recurringLog = logInput ? logInput.value.trim() : "";

      if (!name) {
        window.alert("习惯名称不能为空。");
        return;
      }
      if (!Number.isInteger(targetDays) || targetDays < 21 || targetDays > 365) {
        window.alert("目标天数需要在 21 到 365 之间。");
        return;
      }

      const record = getHabitById(modalContext.id);
      if (!record) {
        closeModal();
        return;
      }

      record.name = name;
      record.targetDays = targetDays;
      record.recurringLog = recurringLog;
      if (state.timer.selectedHabitId === record.id) {
        state.timer.selectedHabitName = record.name;
      }
      syncHabitNameToEvents(record.id, record.name);
      saveState();
      render();
      closeModal();
      return;
    }

    if (modalContext.type === "event") {
      const titleInput = /** @type {HTMLInputElement | null} */ (document.getElementById("modal-event-title"));
      const logInput = /** @type {HTMLTextAreaElement | null} */ (document.getElementById("modal-event-log"));
      const title = titleInput ? titleInput.value.trim() : "";
      if (!title) {
        window.alert("事件标题不能为空。");
        return;
      }
      const record = state.events.find((item) => item.id === modalContext.id);
      if (!record) {
        closeModal();
        return;
      }
      record.title = title;
      record.singleLog = logInput ? logInput.value.trim() : "";
      refreshEventEvidence(record);
      saveState();
      render();
      closeModal();
    }
  }

  function refreshEventEvidence(record) {
    record.report = rebuildReport(record);
    const draft = findLightUpByEventId(record.id);
    if (draft?.status === "draft") draft.evidence.detail = record.singleLog || record.title;
  }

  async function submitBugReport() {
    const session = bugSession;
    const accountId = guestMode || LOCAL_ONLY ? null : currentUser?.id;
    const payload = {
      title: elements.bugTitleInput.value.trim(),
      description: elements.bugDescriptionInput.value.trim(),
      steps: elements.bugStepsInput.value.trim(),
      expected: elements.bugExpectedInput.value.trim(),
      actual: elements.bugActualInput.value.trim(),
      severity: elements.bugSeverityInput.value,
      contact: elements.bugContactInput.value.trim(),
      page: activePage
    };
    if (!payload.title || !payload.description) {
      showMessage(elements.bugStatus, "标题和问题描述是必填项。", false);
      return;
    }
    const result = await submitBug(payload, accountId);
    if (session !== bugSession) return;
    if (!result.ok) {
      showMessage(elements.bugStatus, result.message || "提交失败，请稍后重试。", false);
      if (result.issueUrl) {
        appendIssueLink(elements.bugStatus, result.issueUrl);
      }
      return;
    }
    elements.bugForm.reset();
    showMessage(elements.bugStatus, result.message || "问题反馈已提交。", true);
    if (result.bug) {
      currentBugList = mergeBugLists([result.bug], currentBugList);
      renderBugList(currentBugList);
    }
  }

  async function submitBug(payload, accountId) {
    try {
      const response = await window.fetch("/api/bugs", {
        method: "POST",
        credentials: accountId ? "same-origin" : "omit",
        headers: {
          "Content-Type": "application/json",
          ...(accountId ? { "X-Feedback-Account": accountId } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) {
        return {
          ok: false,
          message: data.message || "提交失败。",
          issueUrl: buildIssueUrl(payload)
        };
      }
      return { ok: true, bug: data.bug || null, message: data.message || "已提交。" };
    } catch {
      return {
        ok: false,
        message: "连不上本地服务。反馈内容可以带到 GitHub issue 里继续提交。",
        issueUrl: buildIssueUrl(payload)
      };
    }
  }

  function buildIssueUrl(payload) {
    const body = [
      payload.description,
      "",
      payload.steps ? `复现步骤：${payload.steps}` : "",
      payload.expected ? `期望结果：${payload.expected}` : "",
      payload.actual ? `实际结果：${payload.actual}` : "",
      `严重级别：${payload.severity}`,
      `联系方式：${payload.contact || "未填写"}`,
      `来源页面：${payload.page || "unknown"}`,
      "",
      "---",
      "（由习惯记录器的反馈面板生成）"
    ]
      .filter((line) => line !== "")
      .join("\n")
      .slice(0, 6000);
    const params = new URLSearchParams({
      title: payload.title,
      body,
      labels: "feedback"
    });
    return `https://github.com/puppetcat-fire/knowledge-habit-tracker/issues/new?${params.toString()}`;
  }

  function appendIssueLink(container, url) {
    if (!container) {
      return;
    }
    const previous = container.querySelector(".issue-fallback-link");
    if (previous) {
      previous.remove();
    }
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.className = "issue-fallback-link";
    link.textContent = "在 GitHub 上提交这条反馈";
    container.appendChild(link);
  }

  async function loadRemoteBugs() {
    if (!currentUser || guestMode || LOCAL_ONLY) return;
    const session = bugSession;
    const accountId = currentUser.id;
    try {
      const response = await window.fetch("/api/bugs", { credentials: "same-origin", cache: "no-store" });
      if (session !== bugSession) return;
      if (!response.ok) {
        if (response.status === 401) resetBugList();
        return;
      }
      const data = await response.json();
      if (session !== bugSession) return;
      if (data.accountId !== accountId) {
        resetBugList();
        return;
      }
      currentBugList = mergeBugLists(data.bugs || [], currentBugList);
      renderBugList(currentBugList);
    } catch {
      // 保留当前会话已确认的反馈，等待下次打开时重试。
    }
  }

  function exportBackup() {
    const payload = {
      app: "knowledge-habit-tracker",
      version: defaultState.version,
      exportedAt: new Date().toISOString(),
      state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `knowledge-habit-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    state.settings.lastBackupAt = new Date().toISOString();
    saveState();
    renderBackupStatus();
  }

  function importBackup(text) {
    const parsed = JSON.parse(text);
    const incoming = parsed && parsed.state ? parsed.state : parsed;
    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming) || !["events", "habit", "forest", "timer"].some((key) => key in incoming) || (incoming.events !== undefined && (!Array.isArray(incoming.events) || incoming.events.some((event) => !event || typeof event.title !== "string" || !Number.isFinite(Date.parse(event.createdAt)))))) {
      throw new Error("文件不是有效的习惯备份，当前记录没有改变。");
    }
    const incomingVersion = Number(incoming && incoming.version) || 1;
    if (incomingVersion > STATE_VERSION) {
      throw new Error(
        `备份来自更新的版本（v${incomingVersion}），当前只支持到 v${STATE_VERSION}。请先升级页面。`
      );
    }
    if (!confirm(`恢复 ${(incoming.events || []).length} 条事件并替换当前习惯状态？建议先导出当前备份。`)) return;
    state = normalizeState(incoming);
    elements.timerPredictionInput.value = state.timer.predictedAction;
    rebuildLightUpIndex();
    saveState();
    render();
    showMessage(elements.backupStatus, "备份已导入，当前页面状态已经刷新。", true);
  }

  function ensureHabitSelection() {
    if (state.timer.selectedHabitExplicit || state.timer.selectedHabitId) {
      return;
    }
    const action = state.timer.predictedAction || getPredictionCandidates()[0] || guessPrediction();
    const habit = getAvailableHabits().find((item) => item.name === action);
    state.timer.selectedHabitId = habit?.id || null;
    state.timer.selectedHabitName = habit?.name || CUSTOM_HABIT_NAME;
  }

  function resolveSelectedHabit() {
    if (!state.timer.selectedHabitId) {
      return state.timer.selectedHabitName === CUSTOM_HABIT_NAME
        ? { id: null, name: CUSTOM_HABIT_NAME }
        : null;
    }
    return getHabitById(state.timer.selectedHabitId);
  }

  function getAvailableHabits() {
    const habits = [];
    if (state.habit && state.habit.active) {
      habits.push({ ...state.habit, active: true });
    }
    state.habitHistory.forEach((habit) => {
      habits.push({ ...habit, active: false });
    });
    return habits.concat(state.habitLibrary);
  }

  function getHabitById(id) {
    if (state.habit && state.habit.id === id) {
      return state.habit;
    }
    return state.habitHistory.find((habit) => habit.id === id) || state.habitLibrary.find((habit) => habit.id === id) || null;
  }

  function getPredictionCandidates() {
    const titles = new Map();
    const now = new Date();
    const dayMs = 86400000;
    const candidateEvents = state.events.filter((event) => event.source !== "quick-note" && Date.parse(event.createdAt) <= now.getTime()).slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const lastTitle = candidateEvents.at(-1)?.title;
    // Count and time similarity decay with age; observed predecessor transitions are optional evidence.
    candidateEvents.forEach((event, index) => {
      const time = new Date(event.startedAt || event.createdAt);
      const age = (now.getTime() - time.getTime()) / dayMs;
      if (!Number.isFinite(age) || age < 0) return;
      const recency = Math.exp(-age / 90);
      const minutes = Math.abs((now.getHours() * 60 + now.getMinutes()) - (time.getHours() * 60 + time.getMinutes()));
      const clockSimilarity = Math.exp(-Math.min(minutes, 1440 - minutes) / 90);
      const cycle = Math.exp(-Math.abs(age - 1) / 1.5) + Math.exp(-Math.abs(age - 7) / 2) + .3 * Math.exp(-Math.abs(age - 365) / 14);
      const sequence = index > 0 && candidateEvents[index - 1].title === lastTitle ? 1 : 0;
      const score = recency * (1 + clockSimilarity + cycle + sequence);
      titles.set(event.title, (titles.get(event.title) || 0) + score);
    });
    if (state.habit?.active && !titles.has(state.habit.name)) titles.set(state.habit.name, .5);
    return Array.from(titles.entries())
      .sort((left, right) => right[1] - left[1])
      .map((entry) => entry[0])
      .slice(0, 3);
  }

  function resolveSelectedAction(candidates) {
    const typedValue = elements.timerPredictionInput.value.trim();
    if (state.timer.selectedOption === "custom") {
      return typedValue || state.timer.predictedAction || candidates[0] || guessPrediction();
    }
    if (state.timer.selectedOption === "p2" && candidates[1]) {
      return candidates[1];
    }
    if (state.timer.selectedOption === "p3" && candidates[2]) {
      return candidates[2];
    }
    if (candidates[0]) {
      if (state.timer.selectedOption !== "p1") {
        state.timer.selectedOption = "p1";
      }
      return candidates[0];
    }
    return typedValue || state.timer.predictedAction || guessPrediction();
  }

  function guessPrediction() {
    if (state.habit && state.habit.active) {
      return state.habit.name;
    }
    return "未命名事件";
  }

  function resolveQuickNoteTitle(singleLog) {
    const compact = singleLog.replace(/\s+/g, " ").trim();
    if (compact.length <= 18) {
      return compact;
    }
    return `${compact.slice(0, 18)}...`;
  }

  function syncHabitNameToEvents(habitId, name) {
    state.events.forEach((event) => {
      if (event.habitId === habitId) {
        event.habitName = name;
        event.report = rebuildReport(event);
      }
    });
  }

  function rebuildReport(event) {
    const createdAt = new Date(event.createdAt);
    const habit = event.habitId ? getHabitById(event.habitId) || { id: event.habitId, name: event.habitName } : null;
    if (event.source === "timer") {
      return buildTimerReport(
        event.title,
        event.durationMs || 0,
        createdAt,
        Boolean(event.lightUp),
        habit,
        event.singleLog || ""
      );
    }
    if (event.source === "quick-note") {
      return buildQuickNoteReport(
        event.title,
        event.singleLog || "",
        createdAt,
        Boolean(event.lightUp)
      );
    }
    return buildManualReport(habit, event.title, createdAt, Boolean(event.lightUp), event.singleLog || "");
  }

  function buildManualReport(habit, title, createdAt, lightUp, singleLog) {
    const segments = [
      `${formatDateTime(createdAt.toISOString())} 完成了“${title}”`,
      habit && habit.name ? `挂靠习惯：${habit.name}` : null,
      lightUp ? "已标记为点亮事件" : null,
      singleLog ? `单次备注：${singleLog}` : null
    ].filter(Boolean);
    return segments.join(" · ");
  }

  function buildTimerReport(action, durationMs, createdAt, lightUp, habit, singleLog) {
    const segments = [
      `${formatDateTime(createdAt.toISOString())} 专注 ${formatDuration(durationMs)}`,
      `动作：${action}`,
      habit && habit.name ? `挂靠习惯：${habit.name}` : null,
      lightUp ? "已标记为点亮事件" : null,
      singleLog ? `单次备注：${singleLog}` : null
    ].filter(Boolean);
    return segments.join(" · ");
  }

  function buildQuickNoteReport(action, singleLog, createdAt, lightUp) {
    const segments = [
      `${formatDateTime(createdAt.toISOString())} 记录了一条随手记`,
      `标题：${action}`,
      lightUp ? "已标记为点亮事件" : null,
      `内容：${singleLog}`
    ].filter(Boolean);
    return segments.join(" · ");
  }

  function buildConsistencySummary(milestone) {
    const weeklyCounts = milestone.counts;
    if (milestone.achieved) {
      return "已达成连续四周、每周至少五次。愿意的话，优先把产品和理念推荐给朋友，也可自愿赞赏 2–5 元；继续使用免费。";
    }
    if (!weeklyCounts.some((count) => count > 0)) {
      return "连续四周、每周五次 · 还没有完成记录";
    }
    return weeklyCounts.map((count, index) => `${index === 3 ? "本周" : `前 ${3 - index} 周`}: ${count}/5`).join(" · ");
  }

  function buildNodeCandidates(events) {
    const groups = new Map();
    events
      .filter((event) => event.source !== "quick-note")
      .forEach((event) => {
      const key = `${event.habitId || "free"}::${event.title}`;
      if (!groups.has(key)) {
        groups.set(key, {
          title: event.title,
          habitName: event.habitName || "",
          count: 0,
          lastCreatedAt: event.createdAt,
          logs: []
        });
      }
      const group = groups.get(key);
      group.count += 1;
      if (new Date(event.createdAt).getTime() > new Date(group.lastCreatedAt).getTime()) {
        group.lastCreatedAt = event.createdAt;
      }
      if (event.singleLog) {
        group.logs.push(event.singleLog);
      }
      });
    return Array.from(groups.values())
      .filter((candidate) => candidate.count >= 2)
      .sort((left, right) => {
        if (right.count !== left.count) {
          return right.count - left.count;
        }
        return new Date(right.lastCreatedAt).getTime() - new Date(left.lastCreatedAt).getTime();
      })
      .slice(0, 8)
      .map((candidate) => ({
        ...candidate,
        summary: candidate.logs[0] || "重复动作已经足够多，适合抽成教程节点。"
      }));
  }

  function buildHabitGroups(events) {
    const groups = new Map();
    events
      .filter((event) => event.source !== "quick-note")
      .forEach((event) => {
      const key = event.habitId || `free:${event.habitName || CUSTOM_HABIT_NAME}`;
      if (!groups.has(key)) {
        groups.set(key, {
          label: (event.habitId && getHabitById(event.habitId)?.name) || event.habitName || CUSTOM_HABIT_NAME,
          events: []
        });
      }
      groups.get(key).events.push(event);
      });
    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        events: group.events.sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
      }))
      .sort((left, right) => new Date(right.events[0].createdAt).getTime() - new Date(left.events[0].createdAt).getTime());
  }

  function buildPeriodGroups(events, mode) {
    const groups = new Map();
    events.forEach((event) => {
      const key = getPeriodKey(event.createdAt, mode);
      if (!groups.has(key)) {
        groups.set(key, {
          label: formatPeriodLabel(event.createdAt, mode),
          total: 0,
          formalCount: 0,
          quickNoteCount: 0,
          totalMs: 0,
          unmeasuredCount: 0,
          titles: []
        });
      }
      const group = groups.get(key);
      group.total += 1;
      if (event.source === "timer") group.totalMs += event.durationMs || 0;
      else if (event.source !== "quick-note") group.unmeasuredCount += 1;
      if (event.source === "quick-note") {
        group.quickNoteCount += 1;
      } else {
        group.formalCount += 1;
      }
      if (group.titles.length < 4) {
        group.titles.push(event.title);
      }
    });
    return Array.from(groups.values()).map((group) => ({
      ...group,
      summary: group.titles.join(" · ")
    }));
  }

  function countHabitDays(habit, events) {
    const keys = new Set();
    events.forEach((event) => {
      if (event.habitId === habit.id) {
        keys.add(getDayKey(event.createdAt));
      }
    });
    return keys.size;
  }

  function countHabitEventsOnDate(habitId, events, date) {
    const dayKey = getDayKey(date.toISOString());
    return events.filter((event) => event.habitId === habitId && getDayKey(event.createdAt) === dayKey).length;
  }

  function countEventsOnDate(events, date) {
    const dayKey = getDayKey(date.toISOString());
    return events.filter((event) => getDayKey(event.createdAt) === dayKey).length;
  }

  function countDailyStreak(events) {
    if (!events.length) {
      return 0;
    }
    const dayKeys = Array.from(new Set(events.map((event) => getDayKey(event.createdAt)))).sort().reverse();
    let streak = 0;
    let cursor = startOfDay(new Date());

    for (const dayKey of dayKeys) {
      const cursorKey = getDayKey(cursor.toISOString());
      if (dayKey === cursorKey) {
        streak += 1;
        cursor = addDays(cursor, -1);
        continue;
      }
      if (streak === 0) {
        cursor = addDays(cursor, -1);
        if (dayKey === getDayKey(cursor.toISOString())) {
          streak += 1;
          cursor = addDays(cursor, -1);
          continue;
        }
      }
      break;
    }
    return streak;
  }

  function filterEvents(events, range, keyword) {
    const normalizedKeyword = keyword.toLowerCase();
    return events.filter((event) => {
      if (!matchesRange(event, range)) {
        return false;
      }
      if (!normalizedKeyword) {
        return true;
      }
      const haystack = [event.title, event.singleLog, event.habitName].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(normalizedKeyword);
    });
  }

  function matchesRange(event, range) {
    if (range === "all") {
      return true;
    }
    const eventTime = new Date(event.createdAt).getTime();
    const now = new Date();
    if (range === "today") {
      return eventTime >= startOfDay(now).getTime();
    }
    if (range === "week") {
      return eventTime >= addDays(startOfDay(now), -6).getTime();
    }
    if (range === "month") {
      return eventTime >= addDays(startOfDay(now), -29).getTime();
    }
    return true;
  }

  function setRecurringStatus(text, saved) {
    elements.timerRecurringStatus.textContent = text;
    elements.timerRecurringStatus.style.color = saved ? "var(--primary-strong)" : "";
  }

  function showMessage(element, message, success) {
    if (!element) {
      return;
    }
    element.classList.remove("hidden");
    element.textContent = message;
    element.classList.toggle("soft-report", Boolean(success));
  }

  function getElapsedMs() {
    if (!state.timer.running || !state.timer.startedAt) {
      return state.timer.elapsedMs;
    }
    const startedAt = Date.parse(state.timer.startedAt);
    return state.timer.elapsedMs + (Number.isFinite(startedAt) ? Math.max(0, Date.now() - startedAt) : 0);
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(guestMode ? GUEST_STATE_KEY : STORAGE_KEY);
      if (!raw) {
        return cloneDefaultState();
      }
      return normalizeState(JSON.parse(raw));
    } catch {
      return cloneDefaultState();
    }
  }

  function loadSeedTrees() {
    const bundled = window.FOREST_SEED_TREES;
    const list = Array.isArray(bundled)
      ? bundled
      : bundled && typeof bundled === "object" ? Object.values(bundled) : [];
    const trees = list.filter(
      (tree) => tree && tree.format === TREE_FORMAT && tree.tree && typeof tree.tree.id === "string"
    );
    if (!trees.length) {
      console.warn("[forest] 未加载到种子树：请确认 seed-trees/seed-trees.js 与 index.html 一起分发。");
    }
    return trees.concat((customNodeOverlay.trees || []).map((tree) => ({ format: TREE_FORMAT, tree, nodes: [], edges: [], tutorials: [] })));
  }

  function buildNodeIndex(trees) {
    const index = new Map();
    trees.forEach((tree) => {
      (Array.isArray(tree.nodes) ? tree.nodes : []).forEach((node) => {
        if (node && typeof node.id === "string" && node.id) {
          index.set(`${tree.tree.id}::${node.id}`, node);
        }
      });
    });
    return index;
  }

  // 个人节点独立存储：形状坏了就当空叠加层，绝不让种子树启动失败
  function normalizeNodeOverlay(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    return {
      confirmedNodes: Array.isArray(source.confirmedNodes) ? source.confirmedNodes : [],
      nodes: Array.isArray(source.nodes) ? source.nodes.filter((node) => node && typeof node === "object") : [],
      edges: Array.isArray(source.edges) ? source.edges.filter((edge) => edge && typeof edge === "object") : [],
      trees: Array.isArray(source.trees) ? source.trees : []
    };
  }

  function loadLocalNodeOverlay() {
    try {
      const raw = window.localStorage.getItem(CUSTOM_NODES_KEY);
      return raw ? normalizeNodeOverlay(JSON.parse(raw)) : { nodes: [], edges: [] };
    } catch {
      return { nodes: [], edges: [] };
    }
  }

  async function loadRemoteNodeOverlay() {
    const response = await window.fetch("/api/nodes", { credentials: "same-origin" });
    if (!response.ok) throw new Error("知识树暂时无法读取，请重试。当前瞄准和记录不会被清空。");
    const data = await readJsonResponse(response);
    if (!data || !Array.isArray(data.nodes)) throw new Error("知识树数据无法读取，请恢复服务后重试。");
    return normalizeNodeOverlay(data);
  }

  // 返回新树对象，不动种子数组：nodeIndex 合并后，个人节点才不算悬空
  function mergeCustomNodes(trees, overlay) {
    const nodes = overlay && Array.isArray(overlay.nodes) ? overlay.nodes : [];
    const edges = overlay && Array.isArray(overlay.edges) ? overlay.edges : [];
    return trees.map((tree) => {
      const treeId = tree.tree.id;
      const extraNodes = nodes.filter((node) => node.treeId === treeId);
      const extraIds = new Set(extraNodes.map((node) => node.id));
      const extraEdges = edges.filter((edge) => extraIds.has(edge.from) || extraIds.has(edge.to));
      return {
        ...tree,
        nodes: (Array.isArray(tree.nodes) ? tree.nodes : []).concat(extraNodes),
        edges: (Array.isArray(tree.edges) ? tree.edges : []).concat(extraEdges)
      };
    });
  }

  function nodeTitle(node) {
    return node && typeof node.title === "string" && node.title ? node.title : node && node.id ? node.id : "";
  }

  function getActiveTree() {
    return seedTrees.find((tree) => tree.tree.id === state.forest.activeTreeId) || seedTrees[0] || null;
  }

  function getNodeById(treeId, nodeId) {
    if (!treeId || !nodeId) {
      return null;
    }
    return nodeIndex.get(`${treeId}::${nodeId}`) || null;
  }

  function resolveNodeTitle(treeId, nodeId) {
    return nodeTitle(getNodeById(treeId, nodeId)) || nodeId;
  }

  // lightups 只有这一份内存索引：凡是改动 state.forest.lightups 的路径都必须重建，
  // 否则事件徽标会读到旧索引（新建草稿与级联清理两条路径都在重建）。
  function rebuildLightUpIndex() {
    lightUpByEventId = new Map();
    state.forest.lightups.forEach((lightUp) => {
      if (lightUp && typeof lightUp.eventId === "string" && lightUp.eventId) {
        lightUpByEventId.set(lightUp.eventId, lightUp);
      }
    });
  }

  function findLightUpByEventId(id) {
    return lightUpByEventId.get(id) || null;
  }

  // 「点亮」只有一个真相来源：state.forest.lightups。event.lightUp 是 v2 遗留布尔，
  // v3 起恒为 false，只用于给老数据一个诚实的旧标签。
  function resolveEventLightUpBadge(event) {
    const own = findLightUpByEventId(event.id);
    if (own && own.status === "confirmed") {
      return `已自证点亮 · ${resolveNodeTitle(own.treeId, own.nodeId)}`;
    }
    if (own) {
      return `待发出 · ${resolveNodeTitle(own.treeId, own.nodeId)}`;
    }
    if (event.lightUp) {
      return "旧标记（未确认）";
    }
    return "本地记录";
  }

  // 唯一的瞄准写入者：nodeId 为 null 即清除瞄准
  function setSelectedNode(treeId, nodeId) {
    if (!nodeId) {
      state.forest.selectedNodeId = null;
      state.forest.selectedNodeAt = null;
      state.forest.selectedTutorial = null;
    } else {
      state.forest.selectedNodeId = nodeId;
      state.forest.selectedNodeAt = new Date().toISOString();
      if (treeId) {
        state.forest.activeTreeId = treeId;
      }
    }
    clearAimNotice();
    saveState();
    // 选节点是高频动作：只重渲染瞄准行与计时读数，不跑全量 render()
    renderAimLine();
    renderTimer();
  }

  function clearAimNotice() {
    if (!elements.nodeAimNotice) {
      return;
    }
    elements.nodeAimNotice.textContent = "";
    elements.nodeAimNotice.classList.add("hidden");
  }

  // 纯查询：不写状态、不打日志；UI 只读它的返回值
  function resolveAimNode() {
    const { selectedNodeId, selectedNodeAt } = state.forest;
    if (!selectedNodeId) {
      return null;
    }
    const stamp = selectedNodeAt ? new Date(selectedNodeAt).getTime() : 0;
    if (!stamp || Date.now() - stamp > AIM_TTL_MS) {
      return null;
    }
    const tree = getActiveTree();
    return tree ? getNodeById(tree.tree.id, selectedNodeId) : null;
  }

  // 唯一的「清理 + 告知」点：启动后与每次 renderAimLine() 时调用。
  // 悬空判定独立于 TTL，否则「时间戳很旧的悬空 id」会被当成自然超时静默清掉。
  function pruneStaleAim() {
    const { selectedNodeId, selectedNodeAt } = state.forest;
    if (!selectedNodeId) {
      return null;
    }
    const stamp = selectedNodeAt ? new Date(selectedNodeAt).getTime() : 0;
    // 与 resolveAimNode() 同一条过期规则：没有时间戳（或时间戳无法解析）即视为过期
    const expired = !stamp || Date.now() - stamp > AIM_TTL_MS;
    const tree = getActiveTree();
    const treeId = tree ? tree.tree.id : null;
    const dangling = nodeIndex.size > 0 && !nodeIndex.has(`${treeId}::${selectedNodeId}`);
    if (!expired && !dangling) {
      return null;
    }
    if (dangling) {
      console.warn("[forest] 节点不在已加载的树中，已清除瞄准", treeId, selectedNodeId);
    }
    state.forest.selectedNodeId = null;
    state.forest.selectedNodeAt = null;
    state.forest.selectedTutorial = null;
    lastAimNotice = dangling ? "dangling" : "expired";
    saveState();
    return lastAimNotice;
  }

  // 追加草稿；同一 eventId 已有则返回既有记录。成功后消费瞄准（一次选择最多产出一条草稿）。
  // 节点无效时静默返回 null、不改状态：调用方只在 resolveAimNode() 有值时进来。
  function createLightUpDraft(event) {
    const existing = findLightUpByEventId(event.id);
    if (existing) {
      return existing;
    }
    const node = getNodeById(event.treeId, event.nodeId);
    if (!node) {
      return null;
    }
    const lightUp = normalizeLightUp({
      id: createId(),
      treeId: event.treeId,
      nodeId: node.id,
      status: "draft",
      evidence: {
        type: "self",
        detail: event.singleLog || event.title,
        timestamp: event.createdAt
      },
      eventId: event.id,
      tutorialId: event.tutorialSnapshot ? event.tutorialSnapshot.id : null,
      tutorialSnapshot: event.tutorialSnapshot || null,
      habitId: event.habitId,
      createdAt: event.createdAt
    });
    state.forest.lightups.unshift(lightUp);
    rebuildLightUpIndex();
    if (state.forest.activeTreeId === event.treeId && state.forest.selectedNodeId === event.nodeId) {
      state.forest.selectedNodeId = null;
      state.forest.selectedNodeAt = null;
      state.forest.selectedTutorial = null;
    }
    return lightUp;
  }

  function normalizeState(raw) {
    return globalThis.KHTProductRules.normalizeSharedState(raw, {
      version: STATE_VERSION, normalizeHabit, normalizeEvent, normalizeForest, freeHabitName: CUSTOM_HABIT_NAME
    });
  }

  function normalizeForest(raw) {
    const forest = raw && typeof raw === "object" ? raw : {};
    return {
      activeTreeId: typeof forest.activeTreeId === "string" && forest.activeTreeId ? forest.activeTreeId : null,
      selectedNodeId:
        typeof forest.selectedNodeId === "string" && forest.selectedNodeId ? forest.selectedNodeId : null,
      selectedNodeAt: typeof forest.selectedNodeAt === "string" ? forest.selectedNodeAt : null,
      selectedTutorial: globalThis.KHTProductRules.tutorialSnapshot(forest.selectedTutorial),
      ...(forest.plan ? { plan: globalThis.KHTProductRules.normalizePlan(forest.plan) } : {}),
      lightups: Array.isArray(forest.lightups) ? forest.lightups.map(normalizeLightUp).filter(Boolean) : []
    };
  }

  function normalizeLightUp(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    if (typeof raw.nodeId !== "string" || !raw.nodeId.trim()) {
      return null;
    }
    const evidence = raw.evidence && typeof raw.evidence === "object" ? raw.evidence : {};
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : createId(),
      treeId: typeof raw.treeId === "string" && raw.treeId ? raw.treeId : null,
      nodeId: raw.nodeId.trim(),
      tutorialId: typeof raw.tutorialId === "string" && raw.tutorialId ? raw.tutorialId : null,
      tutorialSnapshot: globalThis.KHTProductRules.tutorialSnapshot(raw.tutorialSnapshot),
      status: raw.status === "confirmed" ? "confirmed" : "draft",
      ...(raw.visibility === "private" ? { visibility: "private" } : {}),
      evidence: {
        type: "self",
        detail: typeof evidence.detail === "string" ? evidence.detail : "",
        timestamp: typeof evidence.timestamp === "string" ? evidence.timestamp : new Date().toISOString()
      },
      eventId: typeof raw.eventId === "string" && raw.eventId ? raw.eventId : null,
      habitId: typeof raw.habitId === "string" && raw.habitId ? raw.habitId : null,
      createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date().toISOString(),
      confirmedAt: typeof raw.confirmedAt === "string" ? raw.confirmedAt : null,
      verified: false
    };
  }

  function normalizeHabit(rawHabit, active) {
    if (!rawHabit || typeof rawHabit !== "object") {
      return null;
    }
    if (typeof rawHabit.name !== "string" || !rawHabit.name.trim()) {
      return null;
    }
    return {
      id: typeof rawHabit.id === "string" && rawHabit.id ? rawHabit.id : createId(),
      name: rawHabit.name.trim(),
      ...(rawHabit.practiceGoal ? { practiceGoal: globalThis.KHTProductRules.practiceGoal(rawHabit.practiceGoal) } : {}),
      startDate: typeof rawHabit.startDate === "string" ? rawHabit.startDate : new Date().toISOString(),
      targetDays: clampNumber(rawHabit.targetDays, 21, 365, 60),
      active,
      paused: !active && rawHabit.paused === true,
      recurringLog: typeof rawHabit.recurringLog === "string" ? rawHabit.recurringLog : "",
      completedAt: typeof rawHabit.completedAt === "string" ? rawHabit.completedAt : null,
      progressDays: Number(rawHabit.progressDays) > 0 ? Number(rawHabit.progressDays) : undefined
    };
  }

  function normalizeEvent(rawEvent) {
    if (!rawEvent || typeof rawEvent !== "object") {
      return null;
    }
    if (typeof rawEvent.title !== "string" || !rawEvent.title.trim()) {
      return null;
    }
    return {
      id: typeof rawEvent.id === "string" && rawEvent.id ? rawEvent.id : createId(),
      habitId: typeof rawEvent.habitId === "string" && rawEvent.habitId ? rawEvent.habitId : null,
      habitName: typeof rawEvent.habitName === "string" && rawEvent.habitName ? rawEvent.habitName : null,
      title: rawEvent.title.trim(),
      ...(rawEvent.practiceGoal ? { practiceGoal: globalThis.KHTProductRules.practiceGoal(rawEvent.practiceGoal) } : {}),
      nodeId: typeof rawEvent.nodeId === "string" && rawEvent.nodeId ? rawEvent.nodeId : null,
      treeId: typeof rawEvent.treeId === "string" && rawEvent.treeId ? rawEvent.treeId : null,
      tutorialSnapshot: globalThis.KHTProductRules.tutorialSnapshot(rawEvent.tutorialSnapshot),
      nodeSnapshot: rawEvent.nodeSnapshot && typeof rawEvent.nodeSnapshot === "object" ? rawEvent.nodeSnapshot : null,
      createdAt: typeof rawEvent.createdAt === "string" ? rawEvent.createdAt : new Date().toISOString(),
      startedAt: typeof rawEvent.startedAt === "string" ? rawEvent.startedAt : null,
      endedAt: typeof rawEvent.endedAt === "string" ? rawEvent.endedAt : null,
      lightUp: Boolean(rawEvent.lightUp),
      singleLog: typeof rawEvent.singleLog === "string" ? rawEvent.singleLog : "",
      ...(typeof rawEvent.todoDone === "boolean" ? { todoDone: rawEvent.todoDone } : {}),
      source:
        rawEvent.source === "timer"
          ? "timer"
          : rawEvent.source === "quick-note"
            ? "quick-note"
            : "manual",
      durationMs: Number(rawEvent.durationMs) > 0 ? Number(rawEvent.durationMs) : null,
      report: typeof rawEvent.report === "string" ? rawEvent.report : ""
    };
  }

  function saveState() {
    try {
      if (currentUser && !guestMode && !LOCAL_ONLY) {
        const { running, startedAt, elapsedMs, predictedAction } = state.timer;
        window.localStorage.setItem(OVERLAY_STATE_KEY, JSON.stringify({ timer: { running, startedAt, elapsedMs, predictedAction } }));
      } else {
        window.localStorage.setItem(guestMode ? GUEST_STATE_KEY : STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      if (!stateSync) window.alert("浏览器空间不足，记录尚未保存，请导出备份并保持页面打开。");
    }
    if (!LOCAL_ONLY && remoteSyncReady) {
      scheduleRemoteSave();
    }
  }

  function retryInitialSession() {
    if (!retrySessionOnReconnect || currentUser || guestMode || document.hidden ||
        document.getElementById("account-submit").disabled) return;
    void resolveInitialSession();
  }

  document.addEventListener("visibilitychange", retryInitialSession);
  window.addEventListener("online", () => {
    retryInitialSession();
    if (remoteSyncReady && stateSync?.pending && !stateSync.blocked) void stateSync.flush();
  });

  function renderDraftRecovery() {
    const panel = document.getElementById("draft-recovery");
    const list = document.getElementById("draft-list");
    const message = document.getElementById("draft-message");
    list.replaceChildren();
    const sync = stateSync;
    panel.hidden = !sync?.conflicts?.length;
    if (panel.hidden) return;
    panel.querySelector("summary").textContent = `本机有 ${sync.conflicts.length} 份未合并草稿，点击核对`;
    const byId = new Map(state.events.map((item) => [item.id, item]));
    const byStart = new Map();
    for (const item of state.events) {
      if (item.source !== "timer" || !item.startedAt) continue;
      byStart.set(item.startedAt, byStart.has(item.startedAt) ? null : item);
    }

    function addAction(parent, label, handler) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary";
      button.textContent = label;
      button.addEventListener("click", () => {
        if (sync === stateSync && currentUser?.id === sync.userId) handler();
      });
      parent.append(button);
    }

    function addLine(parent, text) {
      const line = document.createElement("p");
      line.textContent = text;
      parent.append(line);
      return line;
    }

    function findSession(id, start) {
      if (id) {
        if (state.timer.sessionId === id && hasUnfinishedTimer()) return state.timer;
        const match = byId.get(id);
        return match?.source === "timer" ? match : null;
      }
      // 旧版本的进行中计时没有 ID，只在首次开始时刻能唯一对应时提供追加操作。
      if (!start || !Number.isFinite(Date.parse(start))) return null;
      if (state.timer.sessionStartedAt === start) return byStart.has(start) ? null : state.timer;
      return byStart.get(start);
    }

    function showLog(card, title, log, resolve, recurring = false) {
      const field = recurring ? "recurringLog" : "singleLog";
      const containsLog = (record) => `\n${record[field] || ""}\n`.includes(`\n${log}\n`);
      const original = resolve();
      if (!log || (original && containsLog(original))) return;
      addLine(card, `${title || "本次日志"} · 本机草稿\n${log}`);
      if (!original) return;
      const prior = original[field];
      addLine(card, `当前日志\n${prior || "（空）"}`);
      const label = recurring ? "追加到习惯重复日志" : original === state.timer ? "追加到当前计时" : "追加到已结束的事件";
      addAction(card, label, () => {
        const target = resolve();
        if (original !== target || target[field] !== prior || (!recurring && target !== state.timer && !state.events.includes(target))) {
          message.textContent = "记录已变化，请重新核对后再追加。";
          renderDraftRecovery();
          return;
        }
        const merged = [prior, log].filter(Boolean).join("\n");
        if (merged.length > 400) {
          message.textContent = "合并后超过 400 字，请先复制需要的内容，手动编辑日志。";
          return;
        }
        target[field] = merged;
        if (!recurring && target !== state.timer) refreshEventEvidence(target);
        saveState();
        render();
        renderDraftRecovery();
        message.textContent = "已追加日志，原草稿仍可导出。";
      });
    }

    function showDraft(card, { draft, raw }) {
      if (!draft) {
        addLine(card, "这份本机草稿格式异常，未写入账号。请先导出原始内容留存。");
        addAction(card, "导出原始内容", () => sync.downloadDraft(raw, "点亮-异常草稿.txt"));
        return;
      }
      const local = normalizeState(draft.state);
      const heading = document.createElement("strong");
      heading.textContent = draft.savedAt ? new Date(draft.savedAt).toLocaleString("zh-CN") : "早期本机草稿";
      card.append(heading);
      showLog(card, local.timer.predictedAction, local.timer.singleLog,
        () => findSession(local.timer.sessionId, local.timer.sessionStartedAt));
      for (const habit of [local.habit, ...local.habitHistory, ...local.habitLibrary]) {
        if (habit?.recurringLog) {
          showLog(card, `${habit.name}的重复日志`, habit.recurringLog, () => getHabitById(habit.id), true);
        }
      }
      for (const event of local.events) {
        const existing = byId.get(event.id);
        if (event.source === "timer" && (!existing || existing.singleLog !== event.singleLog)) {
          showLog(card, event.title, event.singleLog, () => findSession(event.id));
        }
        if (existing || event.source !== "quick-note" || typeof event.todoDone !== "boolean") continue;
        const line = addLine(card, event.singleLog);
        addAction(line, "取回这条待办", () => {
          if (state.events.some((item) => item.id === event.id)) return;
          state.events.unshift(event);
          saveState();
          render();
          renderDraftRecovery();
          message.textContent = "已取回待办，原草稿仍可导出。";
        });
      }
      addAction(card, "导出完整草稿", () => sync.exportPending(draft));
    }

    for (const entry of sync.conflicts) {
      const card = document.createElement("article");
      showDraft(card, entry);
      addAction(card, "移除本机草稿", () => {
        if (!window.confirm("移除这份本机草稿？请先核对日志、待办和其他修改，或导出完整草稿。")) return;
        if (!sync.removeIfUnchanged(entry)) {
          message.textContent = "其他页面已更新这份草稿，请刷新后核对。";
          return;
        }
        sync.conflicts = sync.conflicts.filter((item) => item !== entry);
        renderDraftRecovery();
      });
      list.append(card);
    }
  }

  function scheduleRemoteSave() {
    stateSync.queue(state);
  }

  function resetBugList() {
    bugSession += 1;
    currentBugList = [];
    elements.bugForm?.reset();
    if (elements.bugStatus) {
      elements.bugStatus.textContent = "";
      elements.bugStatus.classList.add("hidden");
    }
    renderBugList(currentBugList);
  }

  function mergeBugLists(primary, secondary) {
    const map = new Map();
    primary.concat(secondary).forEach((bug) => {
      if (!bug || !bug.id || map.has(bug.id)) {
        return;
      }
      map.set(bug.id, bug);
    });
    return Array.from(map.values())
      .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
      .slice(0, MAX_BUG_CACHE);
  }

  function createEmptyCard(message) {
    return `<article class="done-item"><div class="done-meta">${escapeHtml(message)}</div></article>`;
  }

  function resolveSeverityLabel(severity) {
    if (severity === "high") {
      return "高";
    }
    if (severity === "low") {
      return "低";
    }
    return "中";
  }

  function cloneDefaultState() {
    return JSON.parse(JSON.stringify(defaultState));
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `id-${Math.random().toString(16).slice(2, 10)}`;
  }

  function addDays(date, days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  function startOfDay(date) {
    const next = new Date(date);
    next.setHours(0, 0, 0, 0);
    return next;
  }

  function getDayKey(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function getWeekKey(value) {
    const date = new Date(value);
    const day = date.getDay() || 7;
    const monday = new Date(date);
    monday.setDate(date.getDate() - day + 1);
    monday.setHours(0, 0, 0, 0);
    return getDayKey(monday);
  }

  function getMonthKey(value) {
    const date = new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function getPeriodKey(value, mode) {
    if (mode === "day") {
      return getDayKey(value);
    }
    if (mode === "week") {
      return getWeekKey(value);
    }
    return getMonthKey(value);
  }

  function formatDate(value) {
    return new Date(value).toLocaleDateString("zh-CN");
  }

  function formatPeriodLabel(value, mode) {
    const date = new Date(value);
    if (mode === "day") {
      return formatDate(value);
    }
    if (mode === "week") {
      return `${formatDate(getWeekKey(value))} 所在周`;
    }
    return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`;
  }

  function formatDateTime(value) {
    return new Date(value).toLocaleString("zh-CN", { hour12: false });
  }

  function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replaceAll("`", "&#96;");
  }

  function getErrorMessage(error) {
    if (error instanceof Error) {
      return error.message;
    }
    return "未知错误";
  }

  function showApp() {
    const gate = document.getElementById("account-gate");
    if (gate) {
      gate.classList.add("hidden");
    }
    const shell = document.querySelector(".app-shell");
    if (shell) {
      shell.classList.remove("hidden");
    }
  }

  function showGate() {
    const gate = document.getElementById("account-gate");
    if (gate) {
      gate.classList.remove("hidden");
    }
    const shell = document.querySelector(".app-shell");
    if (shell) {
      shell.classList.add("hidden");
    }
  }

  function readJsonResponse(response) {
    return response.json().catch(() => null);
  }

  function fallbackToLocal() {
    state = loadState();
    showApp();
    bootApp();
    appBooted = true;
  }

  async function prepareOfflinePage() {
    if (!window.isSecureContext || !("serviceWorker" in navigator) || !window.location.pathname.startsWith("/habit/")) return;
    const status = document.getElementById("guest-offline-status");
    if (guestMode) status.textContent = "正在准备离线计时页…";
    try {
      const registration = await navigator.serviceWorker.register("/habit/offline-worker.js", { updateViaCache: "none" });
      const worker = registration.installing;
      if (!registration.active && worker) {
        await new Promise((resolve, reject) => {
          const changed = () => {
            if (worker.state === "activated") resolve();
            else if (worker.state === "redundant") reject(new Error("安装未完成"));
            else return;
            worker.removeEventListener("statechange", changed);
          };
          worker.addEventListener("statechange", changed);
          changed();
        });
      }
      await navigator.serviceWorker.ready;
      if (guestMode) status.textContent = "离线已就绪，可断网后重开此页继续记录。";
    } catch {
      if (guestMode) status.textContent = "离线页面尚未就绪，联网后重新打开可重试。";
    }
  }

  // 游客模式：不建账号，直接用本机存档。注册/登录后由 enterApp() 接管并同步。
  function enterGuest(resume = false) {
    if (currentUser) return;
    window.clearTimeout(sessionRetryTimer);
    retrySessionOnReconnect = false;
    resetBugList();
    guestMode = true;
    renderDraftRecovery();
    try {
      // Older versions used one cache. Only resume it for an already active guest session.
      if (resume && !localStorage.getItem(GUEST_STATE_KEY)) {
        const legacy = localStorage.getItem(STORAGE_KEY);
        if (legacy) localStorage.setItem(GUEST_STATE_KEY, legacy);
      }
      localStorage.setItem(GUEST_KEY, "1");
    } catch { /* 本地存档不可用时忽略 */ }
    state = loadState();
    document.querySelector(".account-backup-tools").hidden = true;
    void prepareOfflinePage();
    showApp();
    if (!appBooted) {
      bootApp();
      appBooted = true;
    }
    syncGuestChrome();
  }

  function syncGuestChrome() {
    const logout = document.getElementById("account-logout");
    if (logout) {
      logout.textContent = guestMode ? "登录 / 注册" : "退出";
    }
  }

  async function enterApp() {
    resetBugList();
    document.querySelector(".account-backup-tools").hidden = false;
    remoteSyncReady = false;
    stateSync = new window.KHTStateSync(currentUser.id);
    const nextState = await stateSync.load();
    state = nextState ? normalizeState(nextState) : cloneDefaultState();
    elements.timerPredictionInput.value = state.timer.predictedAction;
    activePage = "timer";
    customNodeOverlay = await loadRemoteNodeOverlay();
    window.KHTAccountForm.showBinding(currentUser);
    showApp();
    if (!appBooted) {
      bootApp();
      appBooted = true;
    } else {
      seedTrees = mergeCustomNodes(loadSeedTrees(), customNodeOverlay);
      nodeIndex = buildNodeIndex(seedTrees);
      rebuildLightUpIndex();
      pruneStaleAim();
      render();
    }
    // 启动加载本身不写服务端，等用户第一次改动再同步
    remoteSyncReady = true;
    void prepareOfflinePage();
    renderDraftRecovery();
    if (stateSync.pending) void stateSync.flush();
    if (activePage === "bug") void loadRemoteBugs();
  }

  function returnToGate() {
    // Reload releases the old account's timer, DOM drafts and pending UI callbacks.
    try { localStorage.removeItem(OVERLAY_STATE_KEY); } catch { /* Storage may be disabled. */ }
    if (timerInterval) window.clearInterval(timerInterval);
    currentUser = null;
    stateSync = null;
    resetBugList();
    remoteSyncReady = false;
    const passwordInput = document.getElementById("account-password");
    if (passwordInput) {
      passwordInput.value = "";
    }
    showGate();
    window.location.reload();
  }

  function waitForReconnect() {
    retrySessionOnReconnect = true;
    // 网络恢复时浏览器可能没有发出 online，也可能比服务端更早恢复。
    window.clearTimeout(sessionRetryTimer);
    sessionRetryTimer = window.setTimeout(retryInitialSession, sessionRetryDelay);
    sessionRetryDelay = Math.min(sessionRetryDelay * 2, 30000);
    const errorBox = document.getElementById("account-error");
    errorBox.textContent = "暂时无法连接，联网后将自动核对账号并恢复本机草稿。也可以先用游客模式单独记录。";
    errorBox.classList.remove("hidden");
  }

  async function resolveInitialSession() {
    window.clearTimeout(sessionRetryTimer);
    retrySessionOnReconnect = false;
    let response;
    try {
      response = await window.fetch("/api/me", { credentials: "same-origin" });
    } catch {
      if (window.location.protocol === "file:") {
        fallbackToLocal();
      } else if (!guestMode && !currentUser && !document.getElementById("account-submit").disabled) {
        waitForReconnect();
      }
      return;
    }
    if (guestMode || currentUser || document.getElementById("account-submit").disabled) return;
    if (response.status >= 500) {
      waitForReconnect();
      return;
    }
    document.getElementById("account-error").classList.add("hidden");
    if (response.status === 404) {
      if (window.location.protocol === "file:") fallbackToLocal();
      return;
    }
    if (!response.ok) {
      // 401 等：留在门口等用户登录
      return;
    }
    const data = await readJsonResponse(response);
    if (guestMode || currentUser || !data?.user || document.getElementById("account-submit").disabled) return;
    currentUser = data.user;
    const submit = document.getElementById("account-submit");
    submit.disabled = true;
    try {
      await enterApp();
    } catch (error) {
      currentUser = null;
      stateSync = null;
      showGate();
      if (!navigator.onLine || error instanceof TypeError) waitForReconnect();
      else {
        const errorBox = document.getElementById("account-error");
        errorBox.textContent = error.message || "暂时无法打开账号记录，请重试。";
        errorBox.classList.remove("hidden");
      }
    } finally {
      submit.disabled = false;
    }
  }

  function setupAccountGate() {
    const form = document.getElementById("account-form");
    const gate = document.getElementById("account-gate");
    if (!gate || !form) {
      fallbackToLocal();
      return;
    }
    const logoutButton = document.getElementById("account-logout");
    document.getElementById("account-guest").addEventListener("click", () => enterGuest());
    window.KHTAccountForm.setup({
      signedIn: () => Boolean(currentUser || guestMode),
      onStart() {
        window.clearTimeout(sessionRetryTimer);
        retrySessionOnReconnect = false;
      },
      async onSignedIn(user) {
        currentUser = user;
        guestMode = false;
        try { localStorage.removeItem(GUEST_KEY); } catch { /* 本地存档不可用 */ }
        syncGuestChrome();
        await enterApp();
      },
      onFailure() {
        currentUser = null;
        stateSync = null;
      }
    });

    if (logoutButton) {
      logoutButton.addEventListener("click", async () => {
        if (guestMode) {
          guestMode = false;
          try {
            localStorage.removeItem(GUEST_KEY);
          } catch { /* 本地存档不可用时忽略 */ }
          syncGuestChrome();
          returnToGate();
          return;
        }
        if (stateSync && !(await stateSync.flush())) return;
        try {
          const response = await window.fetch("/api/logout", { method: "POST", credentials: "same-origin" });
          if (!response.ok) throw new Error("退出失败");
        } catch {
          if (stateSync) stateSync.show("退出失败，请重试。已保存的记录不受影响。", true);
          return;
        }
        returnToGate();
      });
    }

    let resumingGuest = false;
    try {
      resumingGuest = localStorage.getItem(GUEST_KEY) === "1";
    } catch { /* 本地存档不可用时忽略 */ }
    if (resumingGuest) {
      enterGuest(true);
      return;
    }
    resolveInitialSession();
  }

  if (LOCAL_ONLY) {
    state = loadState();
    showApp();
    bootApp();
    appBooted = true;
  } else {
    showGate();
    setupAccountGate();
  }
})();
