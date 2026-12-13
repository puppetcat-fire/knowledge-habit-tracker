(function exposeStateSync(root) {
  // 每个页面只写自己的副本，保存回执不能清掉其他窗口后来排队的编辑。
  class StateSync {
    constructor(userId) {
      this.userId = userId;
      this.prefix = `knowledge-habit-pending:${userId}`;
      const token = root.crypto.getRandomValues(new Uint32Array(4)).join("-");
      this.key = `${this.prefix}:${token}`;
      this.recovered = null;
      this.conflicts = [];
      this.revision = null;
      this.pending = null;
      this.attemptedState = null;
      this.saving = null;
      this.blocked = false;
      this.timer = null;
      this.status = document.getElementById("save-status");
      this.message = document.getElementById("save-status-message");
      this.retry = document.getElementById("save-retry");
      this.exportButton = document.getElementById("save-export");
      this.reloadButton = document.getElementById("save-reload");
      if (this.retry) this.retry.onclick = () => { void this.flush(); };
      if (this.exportButton) this.exportButton.onclick = () => this.exportPending();
      if (this.reloadButton) this.reloadButton.onclick = () => {
        if (!this.storePending()) return;
        root.location.reload();
      };
    }

    readDrafts() {
      const drafts = [];
      for (const key of Object.keys(root.localStorage)) {
        if (key !== this.prefix && !key.startsWith(this.prefix + ":")) continue;
        const raw = root.localStorage.getItem(key);
        if (raw === null) continue;
        let draft = null;
        try {
          const parsed = JSON.parse(raw);
          const isState = (value) => value && typeof value === "object" && !Array.isArray(value);
          if (typeof parsed?.revision === "string" && isState(parsed.state) &&
              (parsed.priorState == null || isState(parsed.priorState))) draft = parsed;
        } catch {
          // 单独保留无法解析的原文，不阻塞账号读取或其他草稿的恢复。
        }
        drafts.push({ key, raw, draft });
      }
      return drafts;
    }

    removeIfUnchanged(entry) {
      if (root.localStorage.getItem(entry.key) !== entry.raw) return false;
      root.localStorage.removeItem(entry.key);
      return true;
    }

    storePending() {
      if (!this.pending) return true;
      try {
        root.localStorage.setItem(this.key, JSON.stringify(this.pending));
        if (this.recovered) {
          this.removeIfUnchanged(this.recovered);
          this.recovered = null;
        }
        return true;
      } catch {
        this.show("浏览器空间不足，记录尚未安全保存。请保持页面打开并导出备份。", true);
        return false;
      }
    }

    show(message, problem = false) {
      if (!this.status) return;
      if (!problem) {
        // 正常读写不占用注意力；失败后的重试保留提示，直到真正保存成功。
        if (this.pending && this.status.classList.contains("save-problem")) return;
        this.status.classList.add("hidden");
        this.status.classList.remove("save-problem");
        this.message.textContent = "";
        this.retry.hidden = true;
        this.exportButton.hidden = true;
        this.reloadButton.hidden = true;
        return;
      }
      this.status.classList.remove("hidden");
      this.status.classList.toggle("save-problem", problem);
      this.message.textContent = message;
      this.retry.hidden = !this.pending || this.blocked;
      this.exportButton.hidden = !this.pending;
      this.reloadButton.hidden = !this.blocked;
    }

    async read() {
      const response = await root.fetch("/api/state", { credentials: "same-origin", cache: "no-store", headers: { "X-Action-Account": this.userId } });
      const data = await response.json();
      if (!response.ok || !data || data.ok !== true || typeof data.revision !== "string") {
        throw new Error((data && data.message) || "账号记录读取失败，请重试；原记录不会被覆盖。");
      }
      return data;
    }

    async load() {
      try {
        const data = await this.read();
        this.revision = data.revision;
        const saved = JSON.stringify(data.state);
        const drafts = this.readDrafts().filter((entry) => {
          if (!entry.draft || JSON.stringify(entry.draft.state) !== saved) return true;
          this.removeIfUnchanged(entry);
          return false;
        });
        // 只有一个可安全续写的版本才自动恢复，冲突副本留待本人查看。
        const resumable = drafts.filter(({ draft }) => draft && (draft.revision === data.revision ||
          (draft.priorState && JSON.stringify(draft.priorState) === saved)));
        this.recovered = resumable.length === 1 ? resumable[0] : null;
        this.conflicts = drafts.filter((entry) => entry !== this.recovered);
        if (this.recovered) {
          this.pending = this.recovered.draft;
          if (this.pending.priorState && JSON.stringify(this.pending.priorState) === saved) {
            this.pending.revision = data.revision;
            delete this.pending.priorState;
          }
          this.show("已恢复上次未保存的记录，正在重试保存。", true);
          return JSON.parse(JSON.stringify(this.pending.state));
        }
        this.show("账号记录已读取");
        return data.state;
      } catch (error) {
        this.show(error.message || "读取失败，请稍后重试。", true);
        throw error;
      }
    }

    queue(state) {
      // 把快照连同其基线保存，重开页面仍能恢复；不使用其他账号的缓存。
      const priorState = this.attemptedState || this.pending?.priorState;
      this.pending = { revision: this.revision, state: JSON.parse(JSON.stringify(state)), savedAt: Date.now() };
      if (priorState) this.pending.priorState = priorState;
      if (this.storePending()) {
        this.show("记录已保留在此浏览器，等待写入账号。");
        if (this.blocked) this.show("其他窗口有更新。本页改动已单独保存在浏览器里。", true);
      }
      if (this.blocked) return;
      root.clearTimeout(this.timer);
      this.timer = root.setTimeout(() => { void this.flush(); }, 400);
    }

    async flush() {
      root.clearTimeout(this.timer);
      if (this.saving) {
        await this.saving;
        if (this.pending && !this.blocked) return this.flush();
        return !this.pending;
      }
      if (!this.pending) return true;
      if (this.blocked) return false;
      // 先核对未收到回执的快照，再用其已确认的版本保存后来排队的改动。
      const snapshot = this.pending.priorState || this.pending.state;
      this.attemptedState = snapshot;
      this.show("正在保存账号记录…");
      this.saving = (async () => {
        try {
          const response = await root.fetch("/api/state", {
            method: "PUT", credentials: "same-origin",
            headers: { "Content-Type": "application/json", "If-Match": this.revision, "X-Action-Account": this.userId },
            body: JSON.stringify(snapshot)
          });
          const data = await response.json();
          if (!response.ok || !data || data.ok !== true || typeof data.revision !== "string") {
            this.blocked = response.status === 409;
            if (data?.code === "STATE_CONFLICT") {
              throw new Error("其他窗口有更新。打开账号版本后，可以查看本机草稿并取回日志和待办。");
            }
            throw new Error((data && data.message) || "保存失败，记录仍在此浏览器，请重试。");
          }
          this.revision = data.revision;
          this.attemptedState = null;
          if (this.pending.state === snapshot) {
            this.pending = null;
            if (this.recovered) {
              this.removeIfUnchanged(this.recovered);
              this.recovered = null;
            } else {
              root.localStorage.removeItem(this.key);
            }
            this.show("已保存到本机账号");
          } else {
            this.pending.revision = this.revision;
            delete this.pending.priorState;
            this.storePending();
          }
          return true;
        } catch (error) {
          this.show(error.message || "连接中断，记录仍在此浏览器，请重试。", true);
          return false;
        }
      })();
      const saved = await this.saving;
      this.saving = null;
      if (saved && this.pending) return this.flush();
      return saved;
    }

    async update(transform) {
      if (!(await this.flush())) return false;
      try {
        const data = await this.read();
        this.revision = data.revision;
        this.queue(transform(data.state));
        return await this.flush();
      } catch (error) {
        this.show(error.message || "读取失败，原记录不会被覆盖。", true);
        return false;
      }
    }

    exportPending(draft = this.pending) {
      if (!draft) return;
      this.downloadDraft(JSON.stringify(draft.state, null, 2), "点亮-未保存记录.json", "application/json");
    }

    downloadDraft(raw, filename, type = "text/plain") {
      const blob = new root.Blob([raw], { type });
      const url = root.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      root.setTimeout(() => root.URL.revokeObjectURL(url), 1000);
    }
  }
  root.KHTStateSync = StateSync;
})(typeof window !== "undefined" ? window : globalThis);
