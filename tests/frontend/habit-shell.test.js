const { loadApp } = require("./harness");

const PLATFORM_PATH = "/platform/";

describe("the habit page is habit-only", () => {
  it("separates timer, habits and review while keeping account tools reachable", () => {
    loadApp();

    expect(Array.from(document.querySelectorAll(".nav button[data-page-target]"), (button) => button.dataset.pageTarget)).toEqual(["timer", "habit", "review", "overview"]);
  });

  it("carries the site brand as the way back to the homepage", () => {
    loadApp();

    const brand = document.querySelector(".app-bar .app-brand");

    expect(brand).not.toBeNull();
    expect(brand.tagName).toBe("A");
    expect(brand.getAttribute("href")).toBe("/");
    expect(brand.textContent).toContain("humansneeds.com");
    expect(document.querySelector(".app-bar .app-title").textContent).toContain("习惯记录器");
  });

  it("offers a local guest mode on the account gate", () => {
    loadApp();

    const gate = document.getElementById("account-gate");
    const guest = document.getElementById("account-guest");

    expect(gate).not.toBeNull();
    expect(guest).not.toBeNull();
    expect(guest.tagName).toBe("BUTTON");
    expect(gate.contains(guest)).toBe(true);
  });

  it("does not embed the platform shell", () => {
    loadApp();

    expect(document.getElementById("platform-shell")).toBeNull();
    expect(document.getElementById("platform-feed")).toBeNull();
    expect(document.getElementById("platform-mine")).toBeNull();
  });

  it("links every platform entry to the same-origin knowledge page", () => {
    loadApp();

    const entry = document.getElementById("platform-entry");
    const overview = document.getElementById("overview-platform-entry");
    const change = document.getElementById("node-aim-change");

    [entry, overview, change, document.getElementById("sidebar-platform-entry")].forEach((element) => {
      expect(element.tagName).toBe("A");
      expect(element.getAttribute("href")).toBe(PLATFORM_PATH);
    });

    expect(entry.textContent).toContain("知识共建共享平台");
  });

  it("leaves the timer page in place instead of replacing it with the platform", () => {
    loadApp();

    expect(document.querySelector(".nav-button[data-page-target='timer']").textContent).toContain("专注计时");
    expect(document.querySelector(".page[data-page='timer']")).not.toBeNull();
  });
});
