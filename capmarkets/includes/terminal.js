/* Classic / Terminal: one set of pages, two looks. Load this in <head>, before anything is drawn.
   ?view=terminal or ?view=classic opens a page that way, and the choice is remembered in this browser. */
(() => {
  const root = document.documentElement, KEY = "orion-view";
  // [code, name, page]. Type a code in the top bar to jump there.
  const PAGES = [
    ["HOME", "Home", "index.html"], ["ASK", "OrionGPT", "oriongpt/oriongpt.html"], ["DOCS", "Source Documents", "source-documents/source-documents.html"],
    ["DNA", "Deal DNA", "deal-dna/deal-dna.html"], ["NET", "Neural Network", "neural-network/neural-network.html"], ["ONTO", "Ontology", "ontology-network/ontology-network.html"],
    ["COMP", "Deal Compare", "deal-compare/deal-compare.html"], ["XRAY", "X-Ray", "x-ray/x-ray.html"], ["LIVE", "Live Comp", "live-comp/live-comp.html"],
    ["DATA", "Extracted Data", "extracted-data/extracted-data.html"], ["CO", "Companies", "companies/company.html"], ["RSCH", "Research", "research/research.html"],
    ["MCOMP", "Muni Deal Compare", "munis/deal-compare.html"], ["ISSR", "Muni Issuers", "munis/issuers.html"], ["MONTO", "Muni Ontology", "munis/ontology.html"]
  ].map(([code, name, path]) => ({ code, name, path: "/capmarkets/" + path }));
  const here = PAGES.find((page) => page.path === location.pathname) || PAGES[0];
  const saved = () => { try { return localStorage.getItem(KEY); } catch (error) { return null; } };
  const isOn = () => root.classList.contains("orion-terminal");
  const asked = new URLSearchParams(location.search).get("view");

  /* ---- Colors. Each page is written once, in Classic. Terminal colors are worked out from those, so new parts follow by themselves.
     includes/terminal.css comes after this and holds the few hand-picked exceptions. ---- */
  const read = (text) => { // "#fff", "#1f5fbf", "rgb(…)" or "rgba(…)" to [r, g, b, a]
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
    if (m) { const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1); }
    m = /^rgba?\(([^)]+)\)$/i.exec(text); if (!m) return null; const n = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return n.length < 3 || n.some(isNaN) ? null : [n[0], n[1], n[2], n[3] ?? 1];
  };
  const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2; const h = !d ? 0 : x === r ? ((g - b) / d) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: (h * 60 + 360) % 360, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l, d: d * 255 }; };
  const hueName = (h) => (h < 14 || h >= 330 ? "red" : h < 70 ? "amber" : h < 175 ? "green" : h < 245 ? "blue" : "purple");
  function swap(text, role) { // role: back, words, edge or mark (a shape in a chart)
    const tone = role === "mark" && /^hsl\(\s*([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)$/i.exec(text); if (tone) return `hsl(${tone[1]},${tone[2]}%,${Math.max(60, +tone[3])}%)`;
    const c = read(text); if (!c || c[3] === 0) return text; const { h, s, l, d } = hsl(c), out = (color) => { const k = read(color); return c[3] < 1 && k ? `rgba(${k.slice(0, 3).join(",")},${c[3]})` : color; };
    const plain = l >= 0.9 ? d < 15 : l < 0.2 ? d < 40 : s < 0.3, hue = hueName(h);
    if (role === "back" && /^(#257de0|#f47230|#d9660a|rgb\((37, ?125, ?224|244, ?114, ?48|217, ?102, ?10)\))$/i.test(text)) role = "mark"; // the two chart colors, so a legend matches its chart
    if (role === "back") {
      if (plain) return out(l > 0.985 ? "#0b0b0b" : l > 0.9 ? "#161616" : l > 0.8 ? "#2a2a2a" : l > 0.3 ? "#3a3a3a" : "#262626");
      if (l > 0.8) return out({ blue: "#2a1a00", green: "#04200f", amber: "#2b1c00", red: "#330f0f", purple: "#22123a" }[hue]);
      return out({ blue: "#ffa028", green: "#187a41", amber: "#b36200", red: "#b93434", purple: "#7a4fd0" }[hue]);
    }
    if (role === "words") return out(plain ? (l > 0.75 ? text : l < 0.32 ? "#dcdcdc" : "#a0a0a0") : l > 0.85 ? text : { blue: "#6cc9ff", green: "#2fd07f", amber: "#ffa028", red: "#ff8080", purple: "#c4a6ff" }[hue]);
    if (role === "edge") return out(plain ? (l > 0.93 ? "#242424" : l > 0.6 ? "#383838" : "#666666") : l > 0.7 ? { blue: "#6b4a14", green: "#1d6b41", amber: "#8a4b00", red: "#8a3030", purple: "#5b4390" }[hue] : { blue: "#ffa028", green: "#2fd07f", amber: "#ffa028", red: "#ff6b6b", purple: "#c4a6ff" }[hue]);
    if (plain) return out(l > 0.985 ? "#0b0b0b" : l > 0.8 ? "#2a2a2a" : l > 0.45 ? "#8f8f8f" : "#e6e6e6");
    return l >= 0.6 ? text : `hsla(${Math.round(h)},${Math.round(Math.max(s, 0.6) * 100)}%,62%,${c[3]})`;
  }
  const COLOR = /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([^)]*\)/gi, sheet = document.createElement("style"), extra = document.createElement("style");
  sheet.id = "term-colors"; extra.id = "term-marks";
  function rulesOf(list) {
    let css = "";
    for (const rule of list) {
      if (rule.cssRules && rule.conditionText !== undefined) { const inside = rulesOf(rule.cssRules); if (inside) css += `@media ${rule.conditionText}{${inside}}`; continue; }
      if (!rule.selectorText || !rule.style) continue;
      const mine = []; let loud = false; const solid = read(rule.style.backgroundColor || ""); if (solid && solid[3] && hsl(solid).l < 0.12) continue; // already dark on purpose
      for (const name of rule.style) {
        const value = rule.style.getPropertyValue(name); if (!value || /^(initial|inherit|unset|transparent|currentcolor|none)$/i.test(value) || /shadow|outline|^--/.test(name)) { if (!/^--/.test(name) || !COLOR.test(value)) { COLOR.lastIndex = 0; continue; } COLOR.lastIndex = 0; }
        if (!/color|background|^border|^fill$|^stroke$|^--/.test(name)) continue;
        const role = /^--/.test(name) ? "mark" : /background/.test(name) ? "back" : /border|column-rule/.test(name) ? "edge" : name === "fill" ? (/text|tspan/.test(rule.selectorText) ? "words" : "mark") : name === "stroke" ? "mark" : name === "accent-color" ? "back" : "words";
        const next = value.replace(COLOR, (color) => (name === "background-image" && hsl(read(color) || [0, 0, 0]).l < 0.6 ? color : swap(color, role)));
        if (name === "background-color" && next === "#ffa028") loud = true;
        if (next !== value) mine.push([name, next, rule.style.getPropertyPriority(name)]);
      }
      if (loud) mine.push(["color", "#000", ""]);
      if (mine.length) css += `${rule.selectorText.split(/,(?![^(]*\))/).map((one) => (/^\s*(:root|html)\b/.test(one) ? one.replace(/:root|html/, "html.orion-terminal") : "html.orion-terminal " + one.trim())).join(",")}{${mine.map(([n, v, p]) => `${n}:${v}${p ? "!important" : ""}`).join(";")}}`;
    }
    return css;
  }
  let seen = new Set(), marks = "";
  function translate() { // styles written in the page
    let css = ""; document.querySelectorAll("style").forEach((tag) => { if (tag === sheet || tag === extra || /--tw-|tailwindcss/.test(tag.textContent) || /plotly/i.test(tag.id) || !tag.sheet) return; try { css += rulesOf(tag.sheet.cssRules); } catch (error) { /* not ours to read */ } });
    if (sheet.textContent !== css) sheet.textContent = css;
  }
  function look(node) { // colors the page's code puts straight on charts and labels
    if (node.nodeType !== 1) return; let more = "";
    const one = (item) => {
      const words = item.tagName === "text" || item.tagName === "tspan";
      ["fill", "stroke"].forEach((name) => { const value = item.getAttribute(name); if (!value || value[0] !== "#") return; const key = name + words + value; if (seen.has(key)) return; seen.add(key);
        const next = name === "fill" && words ? (hsl(read(value) || [0, 0, 0]).l > 0.95 ? "#000" : swap(value, "words")) : swap(value, "mark"); more += `html.orion-terminal main svg ${words ? "text" : ":not(text)"}[${name}="${value}"]{${name}:${next}}`; });
      const style = item.getAttribute("style"); if (!style || !style.includes("#")) return; const key = "s" + style; if (seen.has(key) || seen.size > 1500) return; seen.add(key);
      const mine = []; for (const name of item.style) { const value = item.style.getPropertyValue(name), role = /^--/.test(name) || /background/.test(name) ? "mark" : /border/.test(name) ? "edge" : /color/.test(name) ? "words" : name === "fill" || name === "stroke" ? "mark" : ""; if (!role) continue; const next = value.trim().replace(COLOR, (color) => swap(color, role)); if (next !== value.trim()) mine.push(`${name}:${next}!important`); }
      if (mine.length) more += `html.orion-terminal main [style="${style.replace(/["\\]/g, "\\$&")}"]{${mine.join(";")}}`;
    };
    one(node); node.querySelectorAll("[fill],[stroke],[style]").forEach(one); if (more) { marks += more; extra.textContent = marks; }
  }
  const watch = new MutationObserver((changes) => { let styles = false; changes.forEach((change) => { if (change.type === "attributes") return look(change.target); change.addedNodes.forEach((node) => { if (node === sheet || node === extra || node.id === "term-font") return; if (node.tagName === "STYLE" || (node.querySelector && node.querySelector("style"))) styles = true; look(node); }); }); if (styles) translate(); });
  let watching = false;
  function colors() {
    const link = document.querySelector('link[href*="terminal.css"]'); if (link && !sheet.isConnected) link.before(sheet, extra);
    translate(); if (document.body) look(document.body); if (!watching) { watching = true; watch.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["fill", "stroke", "style"] }); }
  }
  // For drawings on a canvas: OrionView.mark("#2563eb") gives the color for the look in use.
  window.OrionView = { terminal: () => isOn(), mark: (color) => (isOn() ? swap(color, "mark") : color), font: () => (isOn() ? '"IBM Plex Mono", monospace' : "Poppins, sans-serif") };

  function set(on, keep) {
    root.classList.toggle("orion-terminal", on); if (on) colors();
    if (keep) { try { localStorage.setItem(KEY, on ? "terminal" : "classic"); } catch (error) { /* private window */ } }
    if (on && !document.getElementById("term-font")) {
      const font = document.createElement("link"); font.id = "term-font"; font.rel = "stylesheet";
      font.href = "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&display=swap"; document.head.appendChild(font);
    }
    document.querySelectorAll("[data-look]").forEach((button) => button.setAttribute("aria-pressed", String((button.dataset.look === "terminal") === on)));
    window.dispatchEvent(new CustomEvent("orion-view", { detail: { terminal: on } })); // charts listen for this
  }
  set(asked ? asked === "terminal" : saved() === "terminal", !!asked);

  /* A real check, not a label: asks the server for this person's access, which also needs its user database. Once a minute, sooner after a miss. */
  function online(light) {
    let wait, busy = false;
    const show = (state, words, more) => { light.dataset.state = state; const text = light.querySelector("em"); if (text.textContent !== words) text.textContent = words; light.title = more; };
    async function check() {
      clearTimeout(wait); if (busy || !isOn() || document.hidden) return; busy = true;
      const stop = new AbortController(), late = setTimeout(() => stop.abort(), 12000), began = performance.now(); let good = false;
      try {
        const answer = await fetch("https://api.private-credit.ai/access/check?area=capmarkets", { credentials: "include", cache: "no-store", signal: stop.signal }), took = Math.round(performance.now() - began);
        good = answer.ok; const at = new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York" }) + " ET";
        if (answer.ok) show("on", "ONLINE", `The Orion server answered in ${took} ms, at ${at}`);
        else if (answer.status === 401 || answer.status === 403) show("wait", "SIGN IN", "The Orion server is up, but you need to sign in");
        else show("off", "OFFLINE", `The Orion server had a problem (${answer.status}), at ${at}`);
      } catch (error) { show("off", "OFFLINE", "No answer from the Orion server. Trying again."); }
      clearTimeout(late); busy = false; wait = setTimeout(check, good ? 60000 : 15000);
    }
    check(); addEventListener("orion-view", check); document.addEventListener("visibilitychange", check);
  }
  function bar() {
    const top = document.createElement("div"); top.className = "term-bar";
    top.innerHTML = `<span class="term-code">${here.code}</span><form><label for="term-go">Go to</label><input id="term-go" list="term-codes" autocomplete="off" spellcheck="false" placeholder="Type a code, e.g. COMP"><datalist id="term-codes">${PAGES.map((page) => `<option value="${page.code}">${page.name}</option>`).join("")}</datalist><button>GO</button></form><span class="term-online" role="status" data-state="wait"><i></i><em>CHECKING</em></span><time></time>`;
    const input = top.querySelector("input"), clock = top.querySelector("time");
    top.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault(); const typed = input.value.trim().toUpperCase(); if (!typed) return;
      const page = PAGES.find((item) => item.code === typed) || PAGES.find((item) => item.name.toUpperCase().startsWith(typed));
      if (page) location.href = page.path; else { input.value = ""; input.placeholder = "No page called " + typed.slice(0, 12); }
    });
    const tick = () => { clock.textContent = new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour12: false }) + " ET"; }; tick(); setInterval(tick, 1000);
    document.addEventListener("keydown", (event) => { if (event.key === "/" && isOn() && !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) { event.preventDefault(); input.focus(); } });
    document.body.appendChild(top); online(top.querySelector(".term-online"));
  }
  function toggle() {
    const make = () => { const box = document.createElement("div"); box.className = "view-switch"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "How the site looks");
    box.innerHTML = `<button type="button" data-look="classic">Classic</button><button type="button" data-look="terminal">Terminal</button>`;
    box.addEventListener("click", (event) => { const button = event.target.closest("[data-look]"); if (button) set(button.dataset.look === "terminal", true); }); return box; };
    const pressed = () => document.querySelectorAll("[data-look]").forEach((button) => button.setAttribute("aria-pressed", String((button.dataset.look === "terminal") === isOn())));
    const small = make(); small.classList.add("view-switch-small"); document.body.appendChild(small); // phones, where the menu is hidden
    const host = document.getElementById("sidebar-placeholder"), place = () => { const spot = host && host.querySelector("#view-switch-spot"); if (spot && !spot.children.length) { spot.appendChild(make()); pressed(); } };
    if (host) new MutationObserver(place).observe(host, { childList: true }); place(); pressed();
  }
  function menu() { // short codes beside the menu names, shown only in Terminal
    const host = document.getElementById("sidebar-placeholder"); if (!host) return;
    const active = () => { const nav = host.querySelector("aside nav"); if (!nav || host.querySelector(".term-active")) return; const box = document.createElement("div"); box.className = "term-active"; box.innerHTML = `Active page<div>${here.name}<i>${here.code}</i></div>`; nav.before(box); };
    const mark = () => host.querySelectorAll("#capmarkets-menu a").forEach((link) => {
      const page = PAGES.find((item) => item.path === link.getAttribute("href")); if (!page || link.querySelector(".term-key")) return;
      const key = document.createElement("span"); key.className = "term-key"; key.textContent = page.code; link.appendChild(key); if (page === here) link.setAttribute("aria-current", "page");
    });
    const both = () => { active(); mark(); }; new MutationObserver(both).observe(host, { childList: true, subtree: true }); both();
  }
  document.addEventListener("DOMContentLoaded", () => { bar(); toggle(); menu(); });
})();
