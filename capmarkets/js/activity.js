/* Tells Orion which tab is open, for how long it is really used, and which buttons are clicked. Loaded by guard.js once access is confirmed.
   Never sends what people type, or the names of files they upload. */
(function () {
  if (window.OrionActivity) return; window.OrionActivity = true;
  const URL_ = "https://api.private-credit.ai/capmarkets/activity", IDLE = 60000, NEW_VISIT = 30 * 60000;
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
  const page = location.pathname, view = id(), live = page.includes("/live-comp/");
  let seconds = 0, clicks = [], used = Date.now(), sentAt = -1, visit = id();
  function keep() { // one visit lasts until 30 quiet minutes, across tabs
    try {
      const old = JSON.parse(localStorage.getItem("orion-visit") || "null"); if (old && old.id && Date.now() - old.at < NEW_VISIT) visit = old.id;
      localStorage.setItem("orion-visit", JSON.stringify({ id: visit, at: Date.now() }));
    } catch (error) { /* private window: this page is its own visit */ }
  }
  function send() {
    if (seconds === sentAt && !clicks.length) return;
    const body = JSON.stringify({ view, visit, page, seconds, clicks: clicks.splice(0, 50) }); sentAt = seconds;
    fetch(URL_, { method: "POST", credentials: "include", keepalive: true, headers: { "Content-Type": "text/plain" }, body }).catch(() => {});
  }
  function label(node) {
    const d = node.dataset;
    if ("private" in d) return d.private;
    if (d.saved !== undefined && d.chart === undefined && page.includes("/research/")) return "My saved chart";
    if (d.forget !== undefined) return "Delete a saved chart";
    if (page.includes("/oriongpt/") && node.classList.contains("pill")) return "Suggested question";
    const words = String(node.innerText || "").split("\n").map(x => x.trim()).find(x => /[A-Za-z0-9]/.test(x)) || "";
    return (live ? words : node.getAttribute("aria-label") || words || node.title || "").trim().slice(0, 60);
  }
  document.addEventListener("click", event => {
    const node = event.target.closest && event.target.closest("button,a[href],summary,[role=button],[role=tab]");
    if (!node || !event.isTrusted || node.closest("#sidebar-placeholder")) return; // the menu shows up as the next tab opened
    const name = label(node); if (name) clicks.push(name); if (clicks.length >= 20) send();
  }, true);
  for (const kind of ["pointerdown", "pointermove", "keydown", "scroll", "wheel", "touchstart"]) addEventListener(kind, () => { used = Date.now(); }, { passive: true, capture: true });
  setInterval(() => { if (!document.hidden && Date.now() - used < IDLE) { seconds += 1; if (seconds % 30 === 0) { keep(); send(); } } }, 1000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) send(); else used = Date.now(); });
  addEventListener("pagehide", send);
  keep(); send();
})();
