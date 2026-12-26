/* Runs several credit agreements one after another from the Distiller page.

   Only one agreement is ever running. The list is kept in this browser, so a
   closed tab or a reload can pick up where it stopped. Before anything is run
   again, the page checks whether the earlier run was saved after all, so a
   dropped connection does not lead to paying twice. */
(function () {
  const API = window.ORION_AUTH_API_BASE;
  const TYPE = "credit_agreement";
  const SAVED = "orion-run-list-v1";
  const MINUTE = 60000;
  const LONGEST_RUN = 45 * MINUTE;
  const pause = ms => new Promise(done => setTimeout(done, ms));
  const $ = id => document.getElementById(id);
  const TEXT = {
    waiting: "Waiting", running: "Running", checking: "Checking whether it was saved", done: "Done",
    failed: "Failed", skipped: "Skipped"
  };
  let items = [], working = false, stopping = false, note = "", wake = null, ticker = null;

  const make = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    children.forEach(child => node.append(child));
    return node;
  };

  function save() {
    try { items.length ? localStorage.setItem(SAVED, JSON.stringify(items)) : localStorage.removeItem(SAVED); } catch (e) { /* the list still works, it just is not kept */ }
  }
  function restore() {
    try {
      const kept = JSON.parse(localStorage.getItem(SAVED) || "[]");
      return Array.isArray(kept) ? kept.filter(i => i && i.fileId && TEXT[i.status]) : [];
    } catch (e) { return []; }
  }

  async function get(path) {
    const response = await fetch(`${API}${path}`, { credentials: "include", cache: "no-store" });
    if (response.status === 404) return null;
    if (!response.ok) throw Object.assign(new Error(`Orion returned ${response.status}`), { status: response.status });
    return response.json();
  }

  /* The saved result for one file, if it was saved after a given time. */
  async function savedSince(fileId, since) {
    const result = await get(`/data/agreements/${encodeURIComponent(fileId)}`);
    return result && Date.parse(result.created_at) >= since ? result : null;
  }
  function finish(item, result) {
    const answers = Object.values(result.answers || {});
    item.status = "done";
    item.found = answers.filter(a => (a.records || []).length).length;
    item.check = answers.filter(a => ["not_found", "conflicting", "needs_review", "failed"].includes(a.status)).length;
    item.partial = String(result.template_version || "").endsWith("-incomplete");
    item.savedAt = result.created_at;
  }

  /* ---- choosing ---- */
  function companies() {
    return [...$("companyFolder").options].filter(o => o.value).map(o => ({ id: o.value, name: o.textContent }));
  }
  const picked = new Set();
  function drawCompanies() {
    const find = $("rlFind").value.trim().toLowerCase(), all = companies(), box = $("rlCompanies");
    const shown = all.filter(c => c.name.toLowerCase().includes(find));
    box.replaceChildren(...(shown.length ? shown.map(c => {
      const tick = make("input", { type: "checkbox", checked: picked.has(c.id) });
      tick.addEventListener("change", () => { tick.checked ? picked.add(c.id) : picked.delete(c.id); drawPicked(); });
      return make("label", { className: "rl-company" }, tick, make("span", { textContent: c.name }));
    }) : [make("p", { className: "rl-quiet", textContent: all.length ? "No company matches." : "Companies are still loading." })]));
    drawPicked();
  }
  function drawPicked() {
    const n = picked.size;
    $("rlAdd").textContent = n ? `Add ${n} ${n === 1 ? "company" : "companies"} to the list` : "Add to the list";
  }

  async function addPicked() {
    if (!picked.size) { say("Tick at least one company first."); return; }
    const button = $("rlAdd"), chosen = companies().filter(c => picked.has(c.id));
    button.disabled = true;
    let current = new Map(), problems = 0;
    try {
      button.textContent = "Checking what is already done…";
      const saved = await get("/data/agreements");
      const newest = (saved?.agreements || []).map(a => String(a.template_version)).filter(v => !v.endsWith("-incomplete")).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
      current = new Map((saved?.agreements || []).filter(a => a.template_version === newest).map(a => [a.file_id, a.created_at]));
    } catch (e) { console.error("Could not read saved results", e); }
    for (const [n, company] of chosen.entries()) {
      button.textContent = `Finding files, ${n + 1} of ${chosen.length}…`;
      try {
        const files = await get(`/capmarkets/company-files/${encodeURIComponent(company.id)}`) || [];
        files.filter(f => !items.some(i => i.fileId === f.id)).forEach(f => items.push({
          fileId: f.id, file: f.name, company: company.name, status: "waiting",
          doneBefore: current.get(f.id) || null, on: !current.has(f.id)
        }));
        picked.delete(company.id);
      } catch (e) { problems += 1; console.error("Could not list files", company.name, e); }
    }
    button.disabled = false;
    say(problems ? `${problems} ${problems === 1 ? "company" : "companies"} could not be read. They are still ticked, so you can try again.` : "");
    save(); drawCompanies(); drawList();
  }

  /* ---- running ---- */
  const toRun = () => items.filter(i => i.on && i.status === "waiting");

  async function waitForSave(item) {
    item.status = "checking"; save(); drawList();
    const giveUp = item.startedAt + LONGEST_RUN;
    for (;;) {
      try {
        const result = await savedSince(item.fileId, item.startedAt);
        if (result) { finish(item, result); return true; }
      } catch (e) { if (e.status === 401 || e.status === 403) throw e; }
      if (Date.now() >= giveUp) return false;
      await pause(20000);
    }
  }

  /* Returns "ok", "file" for a problem with this file only, or "system" for anything else. */
  async function runOne(item) {
    item.status = "running"; item.startedAt = Date.now(); item.why = ""; save(); drawList();
    let response;
    try {
      response = await fetch(`${API}/capmarkets/distiller/summarize-file`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_id: item.fileId, prompt_type: TYPE })
      });
    } catch (e) { response = null; }
    if (response?.ok) {
      await response.text();
      const result = await get(`/data/agreements/${encodeURIComponent(item.fileId)}`).catch(() => null);
      result ? finish(item, result) : Object.assign(item, { status: "done", found: null });
      return "ok";
    }
    if (response && (response.status === 401 || response.status === 403)) throw Object.assign(new Error("signed out"), { status: response.status });
    const detail = response ? (await response.json().catch(() => ({}))).detail : "";
    if (response && (response.status === 400 || response.status === 404)) {
      Object.assign(item, { status: "skipped", why: typeof detail === "string" && detail ? detail : "Orion could not open this file" });
      return "file";
    }
    // No answer, or the connection gave up. The server may still be working on it.
    const lost = !response || response.status === 503 || response.status === 504;
    if (lost && Date.now() - item.startedAt > MINUTE && await waitForSave(item)) return "ok";
    Object.assign(item, { status: "failed", why: lost ? "Lost the connection to Orion, and no result was saved" : "Orion hit an error while reading it" });
    return "system";
  }

  async function run() {
    if (working) return;
    const mine = await holdTab();
    if (!mine) { say("Another Orion tab is already running a list."); return; }
    working = true; stopping = false; note = ""; $("rlConfirm").hidden = true;
    const summarize = $("summarize"); summarize.disabled = true; summarize.classList.add("opacity-50");
    ticker = setInterval(drawProgress, 1000);
    await stayAwake();
    let inARow = 0;
    try {
      const cut = items.find(i => i.status === "running" || i.status === "checking");
      if (cut && !await waitForSave(cut)) Object.assign(cut, { status: "failed", why: "It was interrupted, and no result was saved" });
      for (let item; !stopping && (item = toRun()[0]);) {
        const outcome = await runOne(item);
        inARow = outcome === "system" ? inARow + 1 : 0;
        save(); drawList();
        if (inARow >= 2) { note = "Stopped: two in a row failed, so something is probably wrong with Orion itself. Nothing else was started."; break; }
      }
      if (!note) note = stopping ? "Stopped as you asked. Press Run to carry on." : "Finished.";
    } catch (e) {
      const item = items.find(i => i.status === "running" || i.status === "checking");
      if (item && item.status === "running" && Date.now() - item.startedAt < MINUTE) item.status = "waiting";
      note = e.status === 401 || e.status === 403 ? "You have been signed out. Sign in again in this browser, come back to this page and press Run." : "Something went wrong on this page. Reload it and press Run to carry on.";
      console.error("Run list stopped", e);
    } finally {
      working = false; clearInterval(ticker); mine.release();
      summarize.disabled = false; summarize.classList.remove("opacity-50");
      try { await wake?.release(); } catch (e) { /* already released */ }
      wake = null; save(); drawList();
    }
  }

  /* Only one tab may run a list at a time. */
  function holdTab() {
    if (!navigator.locks) return Promise.resolve({ release() {} });
    return new Promise(answer => {
      navigator.locks.request("orion-run-list", { ifAvailable: true }, lock => {
        if (!lock) { answer(null); return; }
        return new Promise(release => answer({ release }));
      });
    });
  }
  async function stayAwake() {
    try { wake = await navigator.wakeLock?.request("screen"); } catch (e) { wake = null; }
  }
  document.addEventListener("visibilitychange", () => { if (working && document.visibilityState === "visible") stayAwake(); });
  window.addEventListener("beforeunload", event => { if (working) { event.preventDefault(); event.returnValue = ""; } });

  /* ---- drawing ---- */
  function say(text) { $("rlSay").textContent = text; }
  const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  function drawProgress() {
    const active = items.find(i => i.status === "running" || i.status === "checking");
    const finished = items.filter(i => ["done", "failed", "skipped"].includes(i.status)).length, left = toRun().length;
    $("rlProgress").textContent = working && active
      ? `${active.status === "checking" ? "Checking" : "Running"} ${active.company} · ${clock(Date.now() - active.startedAt)} · ${finished} finished, ${left} still to go${stopping ? " · stopping after this one" : ""}`
      : note;
  }
  function describe(item) {
    if (item.status === "done") return [item.partial ? "Done, but part was not read" : "Done", item.found != null ? `${item.found} terms found, ${item.check} to double-check` : ""];
    if (item.status === "waiting" && item.doneBefore) return ["Already done", `Last run ${new Date(item.doneBefore).toLocaleDateString()}`];
    if (item.status === "waiting" && !item.on) return ["Not selected", ""];
    return [TEXT[item.status], item.why || ""];
  }
  function drawList() {
    const cut = items.some(i => i.status === "running" || i.status === "checking");
    $("rlTable").hidden = !items.length;
    $("rlRows").replaceChildren(...items.map(item => {
      const tick = make("input", { type: "checkbox", checked: Boolean(item.on), disabled: item.status !== "waiting" });
      tick.setAttribute("aria-label", `Run ${item.file}`);
      tick.addEventListener("change", () => { item.on = tick.checked; save(); drawList(); });
      const [head, more] = describe(item), cell = make("td", {}, make("span", { className: `rl-pill ${item.status}`, textContent: head }));
      if (more) cell.append(make("div", { className: "rl-quiet", textContent: more }));
      if (item.status === "failed") {
        const again = make("button", { type: "button", className: "rl-link", textContent: "Try again" });
        again.addEventListener("click", () => { Object.assign(item, { status: "waiting", on: true, why: "" }); save(); drawList(); });
        cell.append(again);
      }
      return make("tr", {}, make("td", {}, tick), make("td", {}, make("div", { textContent: item.company }), make("div", { className: "rl-quiet", textContent: item.file })), cell);
    }));
    const n = toRun().length, go = $("rlRun");
    go.hidden = working || (!n && !cut);
    go.textContent = cut && !working ? `Carry on (${n + 1} left)` : `Run ${n} in a row`;
    $("rlStop").hidden = !working; $("rlStop").disabled = stopping;
    $("rlClear").hidden = working || !items.length;
    if (working || !n) $("rlConfirm").hidden = true;
    drawProgress();
  }
  function askFirst() {
    const n = toRun().length;
    if (!n) { run(); return; }
    const hours = m => m < 90 ? `${m} minutes` : `${Math.round(m / 30) / 2} hours`;
    $("rlAsk").textContent = `Run ${n} ${n === 1 ? "agreement" : "agreements"} as Credit Agreement, one at a time? Expect about $${n} to $${n * 4} in OpenAI charges and ${hours(n * 5)} to ${hours(n * 20)}. Keep this tab open and your computer awake.`;
    $("rlConfirm").hidden = false;
    $("rlYes").focus();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("runList")) return;
    items = restore();
    new MutationObserver(drawCompanies).observe($("companyFolder"), { childList: true });
    $("rlFind").addEventListener("input", drawCompanies);
    $("rlAdd").addEventListener("click", addPicked);
    $("rlRun").addEventListener("click", askFirst);
    $("rlYes").addEventListener("click", run);
    $("rlNo").addEventListener("click", () => { $("rlConfirm").hidden = true; });
    $("rlStop").addEventListener("click", () => { stopping = true; drawList(); });
    $("rlClear").addEventListener("click", () => { items = []; note = ""; save(); drawList(); });
    if (items.some(i => i.status === "running" || i.status === "checking")) note = "This list was interrupted. Press Carry on: Orion checks whether the last one was saved before running anything.";
    if (items.length) $("runList").open = true;
    drawCompanies(); drawList();
  });
})();
