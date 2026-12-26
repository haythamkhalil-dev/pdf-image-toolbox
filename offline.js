// PDF & Image Toolbox: using the app without internet, and installing it. The browser's own part of this
// is in sw.js, which keeps a copy of the app.
//
// 1. New version  offering it, but never while the user has files open. The page isn't left by accident then either
// 2. Installing   the button for it
// 3. Start

(function () {
  "use strict";

  // tests.html has no footer, so nothing starts there.
  if (!document.getElementById("update")) return;

  const App = window.Toolbox;
  const say = App.say;
  const { make } = App.shared;
  const find = function (id) { return document.getElementById(id); };

  // ---------------------------------------------------------------------------
  // 1. New version
  // ---------------------------------------------------------------------------

  let next = null;         // the service worker of a new version that is ready
  const inUse = new Set(), unsaved = new Set(); // names of the tools that have files open, and of those with unsaved work

  // Tools say here whether they have files open. Reloading would lose those, so the new version
  // isn't offered then. It starts by itself once the app was closed everywhere. On phones, pulling the page down reloads it
  // too, and style.css switches that off.
  // "hasWork" says that there is something the user would have to do again, such as pages that were moved but not saved yet.
  App.setInUse = function (tool, yes, hasWork) {
    mark(unsaved, tool, yes && hasWork);
    // Only while it's needed: with it, some browsers can't keep the page for the way back.
    if (unsaved.size) window.addEventListener("beforeunload", askFirst);
    else window.removeEventListener("beforeunload", askFirst);

    if (yes === inUse.has(tool)) return;
    mark(inUse, tool, yes);
    document.documentElement.classList.toggle("in-use", inUse.size > 0);
    drawUpdate();
  };
  function mark(tools, tool, yes) {
    if (yes) tools.add(tool);
    else tools.delete(tool);
  }
  // The browser asks in its own words whether to leave the page.
  function askFirst(event) { event.preventDefault(); }

  function drawUpdate() {
    const update = find("update");
    update.replaceChildren();
    if (!next || inUse.size) return;
    const button = make("button", "link", say("reload"));
    button.type = "button";
    button.addEventListener("click", useNewVersion);
    update.append(say("newVersion") + " ", button);
  }

  function useNewVersion() {
    const worker = next;
    const reload = function () { if (worker.state === "activated") location.reload(); };
    worker.addEventListener("statechange", reload);
    worker.postMessage("use the new version"); // to sw.js
    reload(); // when it already took over, because of a click in another tab
  }

  // ---------------------------------------------------------------------------
  // 2. Installing
  // ---------------------------------------------------------------------------

  // Only Chromium browsers tell the page that it can be installed. In others it's in their menu.
  const install = find("install");
  let invitation = null;
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault(); // no banner over the page: the button is enough
    invitation = event;
    install.hidden = false;
  });
  install.addEventListener("click", function () {
    install.hidden = true; // an invitation works once
    invitation.prompt();
  });
  window.addEventListener("appinstalled", function () { install.hidden = true; });

  // ---------------------------------------------------------------------------
  // 3. Start
  // ---------------------------------------------------------------------------

  async function start() {
    const registration = await navigator.serviceWorker.register("sw.js");
    const look = function () {
      // Without an active one, this is the first visit and not a new version.
      if (!registration.waiting || !registration.active) return;
      next = registration.waiting;
      drawUpdate();
    };
    const watch = function () {
      if (registration.installing) registration.installing.addEventListener("statechange", look);
    };
    registration.addEventListener("updatefound", watch);
    watch();
    look();

    await navigator.serviceWorker.ready; // the whole copy is saved
    find("offline-ready").hidden = false;
  }

  App.onLang.push(drawUpdate);

  // Files opened from disk need no copy, and browsers don't allow one there. localhost has none
  // either, so that a change in a file shows right away: http://127.0.0.1 is for testing this.
  // In a frame, the page is being tested.
  const wanted = location.protocol.startsWith("http") && location.hostname !== "localhost" && window === window.top;
  if (wanted && "serviceWorker" in navigator) {
    // After the page has loaded, so that the copy doesn't slow down the first screen.
    window.addEventListener("load", function () {
      start().catch(function () { /* blocked, or no connection: the app works without it */ });
    });
  }
})();
