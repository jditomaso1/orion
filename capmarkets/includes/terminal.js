/* Classic / Terminal: one set of pages, two looks. Load this in <head>, before anything is drawn.
   ?view=terminal or ?view=classic opens a page that way, and the choice is remembered in this browser. */
(() => {
  const root = document.documentElement, KEY = "orion-view";
  // [code, name, page]. Type a code in the top bar to jump there.
  const PAGES = [
    ["HOME", "Home", "index.html"], ["ASK", "OrionGPT", "oriongpt/oriongpt.html"], ["DOCS", "Source Documents", "source-documents/source-documents.html"],
    ["DNA", "Deal DNA", "deal-dna/deal-dna.html"], ["NET", "Neural Network", "neural-network/neural-network.html"], ["ONTO", "Ontology", "ontology-network/ontology-network.html"],
    ["COMP", "Deal Compare", "deal-compare/deal-compare.html"], ["XRAY", "X-Ray", "x-ray/x-ray.html"], ["LIVE", "Live Comp", "live-comp/live-comp.html"],
    ["DATA", "Extracted Data", "extracted-data/extracted-data.html"], ["CO", "Companies", "companies/company.html"], ["RSCH", "Research", "research/research.html"]
  ].map(([code, name, path]) => ({ code, name, path: "/capmarkets/" + path }));
  const here = PAGES.find((page) => page.path === location.pathname) || PAGES[0];
  const saved = () => { try { return localStorage.getItem(KEY); } catch (error) { return null; } };
  const isOn = () => root.classList.contains("term");
  const asked = new URLSearchParams(location.search).get("view");

  function set(on, keep) {
    root.classList.toggle("term", on);
    if (keep) { try { localStorage.setItem(KEY, on ? "terminal" : "classic"); } catch (error) { /* private window */ } }
    if (on && !document.getElementById("term-font")) {
      const font = document.createElement("link"); font.id = "term-font"; font.rel = "stylesheet";
      font.href = "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&display=swap"; document.head.appendChild(font);
    }
    document.querySelectorAll("[data-view]").forEach((button) => button.setAttribute("aria-pressed", String((button.dataset.view === "terminal") === on)));
    window.dispatchEvent(new CustomEvent("orion-view", { detail: { terminal: on } })); // charts listen for this
  }
  set(asked ? asked === "terminal" : saved() === "terminal", !!asked);

  function bar() {
    const top = document.createElement("div"); top.className = "term-bar";
    top.innerHTML = `<b>ORION</b><span class="term-code">${here.code}</span><form><label for="term-go">Go to</label><input id="term-go" list="term-codes" autocomplete="off" spellcheck="false" placeholder="Type a code, e.g. COMP"><datalist id="term-codes">${PAGES.map((page) => `<option value="${page.code}">${page.name}</option>`).join("")}</datalist><button>GO</button></form><time></time>`;
    const input = top.querySelector("input"), clock = top.querySelector("time");
    top.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault(); const typed = input.value.trim().toUpperCase(); if (!typed) return;
      const page = PAGES.find((item) => item.code === typed) || PAGES.find((item) => item.name.toUpperCase().startsWith(typed));
      if (page) location.href = page.path; else { input.value = ""; input.placeholder = "No page called " + typed.slice(0, 12); }
    });
    const tick = () => { clock.textContent = new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour12: false }) + " ET"; }; tick(); setInterval(tick, 1000);
    document.addEventListener("keydown", (event) => { if (event.key === "/" && isOn() && !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) { event.preventDefault(); input.focus(); } });
    document.body.appendChild(top);
  }
  function toggle() {
    const box = document.createElement("div"); box.className = "view-switch"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "How the site looks");
    box.innerHTML = `<button type="button" data-view="classic">Classic</button><button type="button" data-view="terminal">Terminal</button>`;
    box.addEventListener("click", (event) => { const button = event.target.closest("[data-view]"); if (button) set(button.dataset.view === "terminal", true); });
    document.body.appendChild(box); set(isOn(), false);
  }
  function menu() { // short codes beside the menu names, shown only in Terminal
    const host = document.getElementById("sidebar-placeholder"); if (!host) return;
    const mark = () => host.querySelectorAll("#capmarkets-menu a").forEach((link) => {
      const page = PAGES.find((item) => item.path === link.getAttribute("href")); if (!page || link.querySelector(".term-key")) return;
      const key = document.createElement("span"); key.className = "term-key"; key.textContent = page.code; link.appendChild(key); if (page === here) link.setAttribute("aria-current", "page");
    });
    new MutationObserver(mark).observe(host, { childList: true, subtree: true }); mark();
  }
  document.addEventListener("DOMContentLoaded", () => { bar(); toggle(); menu(); });
})();
