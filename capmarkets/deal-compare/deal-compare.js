/* Deal Compare: Matrix, Deal Map, Fingerprint, Similarity and Portfolio Holes.
   Everything is read from the live database through /data/agreements, which
   returns the newest saved run of every agreement. Nothing here is typed in. */
(function () {
  "use strict";
  const API = "https://api.private-credit.ai/data/agreements";
  const LINKS = "https://api.private-credit.ai/capmarkets/agreement-links"; // file title -> SEC filing
  const CHECK_EVERY = 180000; // three minutes
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

  const STATUS = {
    not_in_the_agreement: "Not in the agreement", not_applicable: "Doesn’t apply",
    referenced_but_not_filed: "In a document not filed", redacted: "Redacted",
    not_found: "No clear answer", conflicting: "Clauses disagree", needs_review: "Needs a check", failed: "Could not be read"
  };
  const CHECK = new Set(["not_found", "conflicting", "needs_review", "failed"]);
  const COLOR = { Secured: "#d9660a", Unsecured: "#1f5fbf", other: "#9aa5b1" };

  let fields = [], byId = new Map(), deals = [], raw = "", loading = false, checkedAt = null;
  let kind = "", hidden = new Set(), section = "", picked = null, pair = ["", ""], showAverage = true, fresh = new Set();
  let links = {}, alike = null, simDeal = "", simPair = null, cutRow = "type", cutCol = "size", hole = null;
  const clauses = new Map();

  /* ---------- names ---------- */

  const STATES = /^(?:an? )?(?:[A-Z][a-z]+ ){1,2}(?:corporation|limited liability company|limited partnership|company)$/;
  const KEEP = new Set(["NNN", "REIT", "XPO", "SBA", "PVH", "LSI", "FTAI", "QVC", "CVR", "SL", "GE", "LP", "LLC", "USA", "US", "II", "III", "IV"]);
  function tidyName(text) {
    let name = String(text || "").replace(/\s*\((?:formerly|f\/k\/a)[^)]*\)/i, "").replace(/,?\s+as\s+(?:the\s+)?borrower.*$/i, "").trim();
    if (name === name.toUpperCase()) name = name.replace(/[A-Z][A-Z’']*/g, w => (KEEP.has(w) ? w : w[0] + w.slice(1).toLowerCase()));
    name = name.replace(/\.com\b/i, ".com").replace(/\bFirstenergy\b/, "FirstEnergy").replace(/\bRidenow\b/, "RideNow").replace(/[\s,.]+$/, "");
    return name.replace(/\b(Inc|Corp|Co|Ltd|L\.P)$/, "$1.");
  }
  const ENDING = /,?\s+(?:Inc|Corp|Corporation|Company|LLC|L\.P|LP|Holdings?|Group|Operating|Operating Partnership|International|Industries|Technologies|Communications)\.?$/i;
  function shortName(name) { let out = name; while (ENDING.test(out) && out.replace(ENDING, "").length > 3) out = out.replace(ENDING, "").replace(/[\s,.]+$/, ""); return out; }
  function nameOf(row) {
    const saved = (row.tags || {}).company, file = String(row.file_name || "").replace(/(?:\.(?:pdf|htm|html))+$/i, "").split(" - ")[0];
    if (saved && !STATES.test(saved)) return tidyName(saved);
    return tidyName(file || first(row, "borrower") || row.file_id);
  }

  /* ---------- reading an answer ---------- */

  const answerOf = (row, id) => (row.answers || {})[id];
  const records = (row, id) => (answerOf(row, id) || {}).records || [];
  const first = (row, id) => { const r = records(row, id)[0]; return r ? r.value ?? r.summary ?? "" : ""; };
  const flagged = (row, id) => CHECK.has((answerOf(row, id) || {}).status);
  const span = n => `${trim0(n)} year${n === 1 ? "" : "s"}`;
  const trim0 = n => String(+Number(n).toFixed(3));
  const SIGN = { USD: "$", EUR: "€", GBP: "£" };
  function money(amount, currency) {
    const n = Number(amount), code = String(currency || "USD").toUpperCase();
    const text = n >= 1e9 ? `${trim0((n / 1e9).toFixed(2))} billion` : n >= 1e6 ? `${trim0((n / 1e6).toFixed(1))} million` : n.toLocaleString("en-US");
    return SIGN[code] ? SIGN[code] + text : /^[A-Z]{3}$/.test(code) ? `${code} ${text}` : text;
  }
  function moneyText(v) {
    const share = /^percent/i.test(v.currency || ""), has = v.amount != null && Number(v.amount) > 0;
    if (share && has) return `${trim0(v.amount)}% ${String(v.currency).replace(/^percent\s*/i, "")}`;
    if (has && v.grower) return `${v.greater_of ? "Greater of " : ""}${money(v.amount, v.currency)} ${v.greater_of ? "and" : "or"} ${v.grower}`;
    return has ? money(v.amount, v.currency) : v.grower || "";
  }
  function showDate(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) : text;
  }
  function plain(record, field) {
    const v = record.value;
    if (v == null) return record.summary || "";
    if (v === true || v === false) return v ? "Yes" : "No";
    if (Array.isArray(v)) return v.map(x => (x && typeof x === "object" ? plain({ value: x }, field) : String(x))).join(", ");
    if (typeof v === "object") return "amount" in v || "grower" in v ? moneyText(v) : Object.values(v).filter(x => x != null && typeof x !== "object").join(", ");
    if (typeof v === "number") {
      if (field.type === "percent") return `${trim0(v)}%`;
      if (field.type === "ratio") return v <= 1 ? `${trim0(v * 100)}%` : `${trim0(v)}x`;
      return `${trim0(v)}${field.unit ? " " + field.unit : ""}`;
    }
    return showDate(String(v));
  }

  /* ---------- the numbers the map uses ---------- */

  function sizeOf(row) {
    const seen = new Map();
    for (const id of ["total_commitments", "tranche_amount"]) {
      records(row, id).forEach(r => { const v = r.value; if (v && typeof v === "object" && Number(v.amount) > 0) { const code = String(v.currency || "USD").toUpperCase(); if (!seen.has(code)) seen.set(code, Number(v.amount)); } });
      if (seen.size) break;
    }
    return { text: [...seen].map(([code, n]) => money(n, code)).join(" + "), dollars: seen.get("USD") || null };
  }
  const iso = text => (/^\d{4}-\d{2}-\d{2}$/.test(String(text)) ? new Date(text + "T00:00:00Z") : null);
  function yearsOf(row) {
    const said = records(row, "tenor").map(r => r.value).filter(v => typeof v === "number" && v > 0 && v < 60);
    if (said.length) return Math.max(...said);
    const end = records(row, "maturity_date").map(r => iso(r.value)).filter(Boolean), start = iso(first(row, "closing_date")) || iso(first(row, "agreement_date")) || iso((row.tags || {}).agreement_date);
    return end.length && start ? Math.round((Math.max(...end) - start) / 3155760000) / 10 : null;
  }
  /* A margin is one number, or a range when it moves with the rating or leverage. */
  function marginOf(row) {
    let low = null, high = null, range = false;
    const add = n => { if (n >= 0 && n < 30) { low = low == null ? n : Math.min(low, n); high = high == null ? n : Math.max(high, n); } };
    records(row, "benchmark_margin").forEach(r => {
      if (/base rate|\bABR\b|prime/i.test(r.item || "") && !/SOFR|EURIBOR|benchmark/i.test(r.item || "")) return;
      if (typeof r.value === "number") return add(r.value);
      const m = /(\d+(?:\.\d+)?)%\s+to\s+(\d+(?:\.\d+)?)%/.exec(String(r.value ?? r.summary ?? ""));
      if (m) { range = true; add(+m[1]); add(+m[2]); }
    });
    if (low == null) return null;
    return { low, high, mid: (low + high) / 2, range, text: low === high ? `${trim0(low)}%` : `${trim0(low)}% to ${trim0(high)}%` };
  }
  const securityOf = row => { const t = String(first(row, "secured_or_unsecured")); return /^secured/i.test(t) ? "Secured" : /^unsecured$/i.test(t) ? "Unsecured" : t || "Not stated"; };
  function benchmarkOf(row) {
    const text = records(row, "benchmark").map(r => `${[].concat(r.value ?? r.summary ?? "").join(", ")}`).join(" ; ");
    const fixed = /fixed rate: ([\d.]+%)/i.exec(text); if (fixed) return `Fixed rate, ${fixed[1]}`;
    const list = [["Term SOFR", /term sofr/i], ["Daily SOFR", /daily (?:simple )?sofr/i], ["EURIBOR", /euribor/i], ["€STR", /\b[e€]str\b/i], ["CNH HIBOR", /cnh hibor/i], ["Eurocurrency", /eurocurrency/i]].filter(([, p]) => p.test(text)).map(([n]) => n);
    if (!list.length && /sofr/i.test(text)) list.push("SOFR");
    return list.join(", ") || cut(text, 80);
  }
  function floorOf(row) { const r = records(row, "benchmark_floor").find(x => typeof x.value === "number" && !/base rate|\bABR\b/i.test(x.item || "")); return r ? r.value : null; }
  function covenantsOf(row) {
    const seen = new Set(), way = records(row, "direction"), levels = records(row, "covenant_level");
    return levels.map(r => {
      const name = String(r.item || "Covenant").replace(/\s*\((?:step|for|from|through|until)[^)]*\)?.*$/i, "").replace(/^(?:Maximum|Minimum) /, "").replace(/^Consolidated /, "").trim();
      if (typeof r.value !== "number" || seen.has(name)) return ""; seen.add(name);
      const said = (way.find(w => w.item && String(w.item).replace(/^(?:Maximum|Minimum) /, "").replace(/^Consolidated /, "").startsWith(name.slice(0, 24))) || {}).value;
      const side = /max/i.test(said) ? "no more than" : /min/i.test(said) ? "at least" : /coverage|fixed charge/i.test(name) && !/debt coverage/i.test(name) ? "at least" : "no more than";
      const show = v => (v <= 1 ? trim0(v * 100) + "%" : trim0(v) + "x"), later = unique(levels.filter(x => String(x.item || "").replace(/^(?:Maximum|Minimum) /, "").replace(/^Consolidated /, "").startsWith(name)).map(x => x.value)).filter(v => typeof v === "number" && v !== r.value);
      return `${name} ${side} ${show(r.value)}${later.length ? `, later ${later.map(show).join(", ")}` : ""}`;
    }).filter(Boolean);
  }
  function lawOf(row) { const t = String(first(row, "governing_law")), m = /[Ss]tate of ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/.exec(t); return m ? m[1] : cut(t, 60); }
  const unique = list => [...new Set(list)];

  /* Key terms. `same` is what is compared when looking for deals that stand out. */
  const KEY = [
    { id: "facility_type", name: "Facility", text: d => unique(records(d.row, "facility_type").map(r => plain(r, {}))).join(", ") },
    { id: "total_commitments", name: "Size", text: d => d.size.text, number: d => d.size.dollars && Math.log10(d.size.dollars) },
    { id: "tenor", name: "Length", text: d => (d.years ? span(d.years) : ""), number: d => d.years },
    { id: "maturity_date", name: "Maturity", text: d => { const r = records(d.row, "maturity_date"), x = r.find(y => iso(y.value)) || r[0]; return x ? cut(plain(x, {}), 110) : ""; } },
    { id: "benchmark", name: "Benchmark", text: d => benchmarkOf(d.row), same: d => { const t = benchmarkOf(d.row); return /fixed/i.test(t) ? "fixed" : /SOFR/.test(t) ? "sofr" : t; } },
    { id: "benchmark_margin", name: "Margin over the benchmark", text: d => (d.margin ? d.margin.text : ""), number: d => d.margin && d.margin.mid },
    { id: "benchmark_floor", name: "Benchmark floor", text: d => { const v = floorOf(d.row); return v == null ? "" : `${trim0(v)}%`; }, same: d => floorOf(d.row) },
    { id: "pricing_grid_basis", name: "Pricing moves with", text: d => unique(records(d.row, "pricing_grid_basis").map(r => plain(r, {}))).map(t => (t === "Fixed" ? "Nothing (fixed)" : t)).join(", ") },
    { id: "secured_or_unsecured", name: "Security", text: d => (d.security === "Not stated" ? "" : d.security), same: d => d.security },
    { id: "covenant_level", name: "Financial covenants", list: d => covenantsOf(d.row), text: d => covenantsOf(d.row).join("; ") },
    { id: "general_lien_basket", name: "General lien basket" },
    { id: "incremental_fixed_amount", name: "Room to add debt", text: d => { const r = records(d.row, "incremental_fixed_amount")[0]; return r ? `Up to ${plain(r, {})}`.replace("Up to Up", "Up").replace(/^Up to (The|In)\b/, "$1") : ""; } },
    { id: "cross_default_threshold", name: "Cross-default amount", number: d => { const v = first(d.row, "cross_default_threshold"); return v && Number(v.amount) > 0 && /^(USD)?$/i.test(v.currency || "") ? Math.log10(v.amount) : null; } },
    { id: "change_of_control_result", name: "Change of control", same: d => String(first(d.row, "change_of_control_result")) },
    { id: "required_lenders", name: "Lenders needed to amend", text: d => { const v = first(d.row, "required_lenders"); return v === 50 ? "More than 50%" : typeof v === "number" ? `${trim0(v)}%` : String(v); }, same: d => (typeof first(d.row, "required_lenders") === "number" ? first(d.row, "required_lenders") : null) },
    { id: "default_interest_rate", name: "Extra interest on default", same: d => first(d.row, "default_interest_rate") },
    { id: "governing_law", name: "Governing law", text: d => lawOf(d.row), same: d => lawOf(d.row) }
  ];

  /* ---------- which boxes stand out ---------- */

  const median = list => { const s = [...list].sort((a, b) => a - b), at = p => { const i = (s.length - 1) * p, k = Math.floor(i); return s[k] + (s[Math.min(k + 1, s.length - 1)] - s[k]) * (i - k); }; return [at(0.25), at(0.75)]; };
  function standouts(term, list) {
    const out = new Set();
    if (term.number) {
      const have = list.map(d => [d.id, term.number(d)]).filter(x => x[1] != null && isFinite(x[1])); if (have.length < 6) return out;
      const [low, high] = median(have.map(x => x[1])), gap = 1.5 * (high - low);
      have.forEach(([id, v]) => { if (v < low - gap - 1e-9 || v > high + gap + 1e-9) out.add(id); });
    } else if (term.same) {
      const have = list.map(d => [d.id, term.same(d)]).filter(x => x[1] !== "" && x[1] != null && x[1] !== "Not stated"); if (have.length < 6) return out;
      const count = new Map(); have.forEach(([, v]) => count.set(v, (count.get(v) || 0) + 1));
      const [common, n] = [...count].sort((a, b) => b[1] - a[1])[0];
      if (n / have.length >= 0.7) have.forEach(([id, v]) => { if (v !== common) out.add(id); });
    }
    return out;
  }

  /* ---------- filters ---------- */

  const tagged = (d, t) => (t === "Secured" || t === "Unsecured" ? d.security === t : (d.row.tags.deal_types || []).includes(t));
  const inKind = () => deals.filter(d => !kind || tagged(d, kind));
  const shown = () => inKind().filter(d => !hidden.has(d.id));
  function drawFilters() {
    const kinds = ["Secured", "Unsecured", "REIT", "Utility", "Energy"].filter(t => deals.some(d => tagged(d, t)));
    if (kind && !kinds.includes(kind)) kind = "";
    $("kind").innerHTML = `<option value="">All deals (${deals.length})</option>` + kinds.map(t => `<option value="${t}"${t === kind ? " selected" : ""}>${t} (${deals.filter(d => tagged(d, t)).length})</option>`).join("");
    $("companyList").innerHTML = inKind().map(d => `<label><input type="checkbox" value="${esc(d.id)}"${hidden.has(d.id) ? "" : " checked"}> ${esc(d.short)}</label>`).join("");
    const n = shown().length; $("companySummary").textContent = `Choose companies (${n} of ${inKind().length} showing)`;
  }

  /* ---------- 1. deal map ---------- */

  function drawMap() {
    const svg = $("map"), W = Math.max(320, svg.clientWidth || 900), small = W < 620, H = small ? 460 : 560, L = 54, R = 18, T = 16, B = 52;
    const list = shown().filter(d => d.margin && d.years), missing = shown().filter(d => !d.margin || !d.years);
    if (!list.length) { svg.innerHTML = ""; svg.setAttribute("height", 10); $("mapNote").textContent = "None of the chosen deals state both a length and a margin."; drawCard(); return; }
    const right = Math.max(8, Math.ceil(Math.max(...list.map(d => d.years)) + 1)), values = list.flatMap(d => [d.margin.low, d.margin.high]).filter(v => v > 0);
    const low = Math.min(0.5, Math.min(...values) * 0.9), high = Math.max(4, Math.max(...values) * 1.25), x = v => L + (v / right) * (W - L - R), y = v => H - B - (Math.log(Math.max(v, low) / low) / Math.log(high / low)) * (H - B - T);
    const radius = d => (d.size.dollars ? Math.max(6, Math.min(small ? 24 : 34, Math.sqrt(d.size.dollars / 1e6) * (small ? 0.24 : 0.34))) : 7), color = d => COLOR[d.security] || COLOR.other;
    let out = [0.25, 0.5, 1, 2, 4, 8, 16].filter(v => v >= low * 0.999 && v <= high).map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 9}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join("");
    const step = right > 14 ? 2 : 1; for (let v = 0; v <= right; v += step) out += `<text x="${x(v)}" y="${H - B + 20}" text-anchor="middle">${v}</text>`;
    out += `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="axis"/><text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle" class="title">Length in years</text>`;
    const order = [...list].sort((a, b) => radius(b) - radius(a)), boxes = [], dots = order.map(d => ({ d, cx: x(d.years), cy: y(d.margin.mid), r: radius(d) }));
    /* Deals of the same length and price would hide each other, so slide them a little sideways. */
    const room = ((W - L - R) / right) * 0.42;
    dots.forEach((e, i) => {
      const home = e.cx, free = at => !dots.slice(0, i).some(o => Math.hypot(o.cx - at, o.cy - e.cy) < o.r + e.r + 1);
      for (let k = 0; k <= room; k += 3) { const at = [home + k, home - k].find(free); if (at !== undefined) { e.cx = at; return; } }
    });
    dots.forEach(({ d, cx }) => { if (d.margin.low !== d.margin.high) out += `<line x1="${cx}" x2="${cx}" y1="${y(d.margin.low)}" y2="${y(d.margin.high)}" stroke="${color(d)}" stroke-width="2" stroke-opacity=".55" stroke-linecap="round"/>`; });
    dots.forEach(({ d, cx, cy, r }) => { out += `<g class="dot${picked === d.id ? " on" : ""}" data-id="${esc(d.id)}" tabindex="0" role="button" aria-label="${esc(`${d.name}: ${span(d.years)}, ${d.margin.text}, ${d.size.text || "size not stated"}, ${d.security}`)}"><circle cx="${cx}" cy="${cy}" r="${Math.max(r, 13)}" fill="transparent"/><circle class="mark" cx="${cx}" cy="${cy}" r="${r}" fill="${color(d)}" fill-opacity="${d.size.dollars ? 0.62 : 0.12}" stroke="${d.size.dollars ? "#fff" : color(d)}" stroke-width="2"${d.size.dollars ? "" : ' stroke-dasharray="3 2"'}/></g>`; });
    /* Name as many as fit without touching; the rest show on hover. */
    const clash = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) || dots.some(o => { const nx = Math.max(b[0], Math.min(o.cx, b[2])), ny = Math.max(b[1], Math.min(o.cy, b[3])); return Math.hypot(nx - o.cx, ny - o.cy) < Math.min(o.r, 14); });
    const crowd = e => dots.filter(o => Math.hypot(o.cx - e.cx, o.cy - e.cy) < 60).length;
    [...dots].sort((a, b) => (b.d.id === picked) - (a.d.id === picked) || crowd(a) - crowd(b)).forEach(({ d, cx, cy, r }) => {
      const text = cut(d.short, 24), w = text.length * 6.5 + 4, g = r + 5;
      for (const [bx, by] of [[cx + g, cy - 7], [cx - g - w, cy - 7], [cx - w / 2, cy - g - 14], [cx - w / 2, cy + g], [cx + g * 0.8, cy - g - 8], [cx + g * 0.8, cy + g - 6], [cx - g * 0.8 - w, cy - g - 8], [cx - g * 0.8 - w, cy + g - 6]]) {
        const box = [bx, by, bx + w, by + 14]; if (bx < L + 2 || bx + w > W - 2 || by < 2 || by + 14 > H - B - 2 || clash(box)) continue;
        boxes.push(box); out += `<text x="${bx + 2}" y="${by + 11}" class="name">${esc(text)}</text>`; break;
      }
    });
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("height", H); svg.innerHTML = out;
    const present = unique(list.map(d => (COLOR[d.security] ? d.security : "other")));
    $("mapKey").innerHTML = [["Unsecured", "Unsecured"], ["Secured", "Secured"], ["other", "Other or not stated"]].filter(k => present.includes(k[0])).map(([k, t]) => `<span><i style="background:${COLOR[k]}"></i>${t}</span>`).join("") + `<span><i class="bar"></i>Range, when pricing moves with ratings or leverage</span>` + (list.some(d => !d.size.dollars) ? `<span><i class="hollow"></i>No US dollar amount</span>` : "");
    $("mapNote").innerHTML = `Bubbles that would cover each other are moved slightly sideways; hover or click for the exact length. ` + (missing.length ? `<b>Not on the map:</b> ${missing.map(d => `${esc(d.short)} (${/^Fixed/.test(benchmarkOf(d.row)) ? esc(benchmarkOf(d.row).toLowerCase()) : !d.margin ? "no margin stated" : "no length stated"})`).join(", ")}.` : "");
    drawCard();
  }
  function tip(event, id) {
    const d = deals.find(z => z.id === id), box = $("tip"); if (!d) { box.hidden = true; return; }
    box.innerHTML = `<b>${esc(d.name)}</b><span>${span(d.years)} · ${esc(d.margin.text)}</span><span>${esc(d.size.text || "Size not stated")} · ${esc(d.security)}</span>`; box.hidden = false;
    const frame = $("mapWrap").getBoundingClientRect(), left = event.clientX - frame.left, top = event.clientY - frame.top;
    box.style.left = Math.max(4, Math.min(left + 14, frame.width - box.offsetWidth - 4)) + "px"; box.style.top = Math.max(4, top - box.offsetHeight - 12) + "px";
  }
  function drawCard() {
    const d = shown().find(z => z.id === picked), box = $("card");
    if (!d) { box.innerHTML = `<p class="desc">Click a bubble to see the deal and compare it.</p>`; return; }
    const facts = [["Size", d.size.text], ["Length", d.years && span(d.years)], ["Margin", d.margin && d.margin.text], ["Security", d.security], ["Benchmark", benchmarkOf(d.row)], ["Financial covenants", covenantsOf(d.row).join("; ")]];
    box.innerHTML = `<div class="top"><h3>${esc(d.name)}</h3>${linkOf(d)}</div><dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || "Not stated")}</dd></div>`).join("")}</dl><div class="row"><button class="btn" data-go="matrix">See it in the Matrix</button><button class="btn" data-go="print">See its Fingerprint</button></div>`;
  }

  /* ---------- 2. matrix ---------- */

  function cellText(term, d) {
    const answer = answerOf(d.row, term.id), field = byId.get(term.id) || {}; let text = term.text ? term.text(d) : "";
    if (!term.text && answer && answer.records.length) text = plain(answer.records[0], field);
    return { text, status: (answer || {}).status, more: !answer ? 0 : !term.text ? answer.count - 1 : term.list ? answer.count - answer.records.length : 0 };
  }
  function drawMatrix() {
    const list = shown(), terms = section ? fields.filter(f => f.group === section).map(f => ({ id: f.id, name: f.name, same: ["choice", "yes_no"].includes(f.type) ? d => { const v = records(d.row, f.id)[0]; return v && v.value != null ? plain(v, f) : ""; } : null })) : KEY;
    if (!list.length) { $("matrix").innerHTML = `<tbody><tr><td>No companies chosen.</td></tr></tbody>`; return; }
    let marked = 0;
    const body = terms.map(term => {
      const odd = standouts(term, list); marked += odd.size;
      return `<tr><th scope="row">${esc(term.name)}</th>${list.map(d => {
        const c = cellText(term, d), empty = !c.text, lines = term.list ? term.list(d) : null;
        const say = empty ? `<span class="quiet">${esc(STATUS[c.status] || (c.status ? "Not stated" : "Not asked yet"))}</span>` : lines && lines.length > 1 ? lines.map(t => `<div>${esc(t)}</div>`).join("") : esc(cut(c.text, 130));
        return `<td class="${odd.has(d.id) ? "odd" : ""}"><button data-deal="${esc(d.id)}" data-term="${esc(term.id)}">${say}${c.more > 0 ? `<small>+${c.more} more</small>` : ""}${CHECK.has(c.status) && !empty ? `<small class="check">Check: ${esc(STATUS[c.status].toLowerCase())}</small>` : ""}</button></td>`;
      }).join("")}</tr>`;
    }).join("");
    $("matrix").innerHTML = `<thead><tr><th scope="col">${esc(section || "Key terms")}</th>${list.map(d => `<th scope="col">${esc(d.short)}${fresh.has(d.id) ? ' <em>New</em>' : ""}<div>${linkOf(d)}</div></th>`).join("")}</tr></thead><tbody>${body}</tbody>`;
    $("matrix").style.width = `${170 + list.length * 172}px`;
    $("matrixNote").innerHTML = `${marked ? `<span class="odd">This color</span> means the answer stands out: at least 7 in 10 of the deals showing share a different answer, or the number is far from the middle of the group.` : "Nothing in this group stands out by Orion’s test."} Click any box to read the clause.`;
  }
  async function openClause(id, termId) {
    const d = deals.find(z => z.id === id), panel = $("clause"), title = (KEY.find(k => k.id === termId) || {}).name || (byId.get(termId) || {}).name || termId; if (!d) return;
    panel.hidden = false; panel.dataset.want = id + termId;
    const head = `<div class="top"><h3>${esc(d.name)}: ${esc(title)}</h3><span class="row tight">${linkOf(d)}<button class="btn" id="clauseClose">Close</button></span></div>`;
    panel.innerHTML = head + `<p class="desc">Loading the clause…</p>`; panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    try {
      if (!clauses.has(id)) { const res = await fetch(`${API}/${encodeURIComponent(id)}`, { credentials: "include", cache: "no-store" }); if (!res.ok) throw new Error(res.status); clauses.set(id, await res.json()); }
      if (panel.dataset.want !== id + termId) return;
      const answer = clauses.get(id).answers[termId] || {}, field = byId.get(termId) || {}, found = answer.records || [];
      panel.innerHTML = head + (answer.status && answer.status !== "found" ? `<p class="desc">${esc(STATUS[answer.status] || answer.status)}${answer.reason ? `. ${esc(answer.reason)}` : ""}</p>` : "") + (found.length ? found.slice(0, 12).map(r => `<div class="quote"><b>${r.item ? esc(r.item) + ": " : ""}${esc(plain(r, field))}</b>${r.clause ? `<blockquote>${esc(cut(String(r.clause), 900))}</blockquote>` : ""}<small>${[r.section, r.page && `page ${r.page}`].filter(Boolean).map(esc).join(" · ")}</small></div>`).join("") : `<p class="desc">There is no clause to show for this one.</p>`) + (found.length > 12 ? `<p class="desc">${found.length - 12} more are on the Extracted Data page.</p>` : "");
    } catch (error) { console.error(error); if (panel.dataset.want === id + termId) panel.innerHTML = head + `<p class="desc">The clause could not be loaded. Please try again.</p>`; }
  }

  /* The SEC filing when it is known, otherwise the PDF in Google Drive. */
  function linkOf(d) {
    const url = links[d.row.file_name], sec = typeof url === "string" && url.startsWith("https://www.sec.gov/");
    return `<a class="link" target="_blank" rel="noopener" href="${esc(sec ? url : `https://drive.google.com/file/d/${encodeURIComponent(d.id)}/view`)}" title="${esc(d.name)}: open the agreement ${sec ? "on the SEC site" : "in Google Drive"}">Agreement ↗</a>`;
  }

  /* ---------- 3. fingerprint ---------- */

  const TOPICS = [["Pricing", "Pricing"], ["Fees", "Fees"], ["Amortization and prepayment", "Prepayment"], ["Facilities and tranches", "Facilities"], ["Incremental and new facilities", "Incremental"], ["Guarantees and collateral", "Collateral"], ["Financial definitions", "Definitions"], ["Financial covenants", "Covenants"], ["Debt limits", "Debt limits"], ["Lien limits", "Lien limits"], ["Restricted payments", "Restricted payments"], ["Investments and acquisitions", "Investments"], ["Asset sales and fundamental changes", "Asset sales"], ["Liability management protections", "Liability mgmt"], ["Events of default", "Defaults"], ["Voting and amendments", "Voting"]];
  function measure(row) {
    return TOPICS.map(([group]) => {
      let found = 0, asked = 0;
      fields.forEach(f => { if (f.group !== group) return; const a = answerOf(row, f.id); if (!a || a.status === "not_applicable") return; asked++; if (a.count > 0) found++; });
      return { found, asked, share: asked ? found / asked : 0 };
    });
  }
  function drawPrint() {
    const list = [...deals], ok = id => list.some(d => d.id === id);
    if (list.length < 2) { $("print").innerHTML = ""; return; }
    const total = d => d.print.reduce((n, t) => n + t.share, 0), ranked = [...list].sort((a, b) => total(b) - total(a));
    if (!ok(pair[0])) pair[0] = ranked[0].id;
    if (!ok(pair[1]) || pair[1] === pair[0]) pair[1] = [...ranked].reverse().find(d => d.id !== pair[0]).id;
    ["dealA", "dealB"].forEach((id, k) => { $(id).innerHTML = list.map(d => `<option value="${esc(d.id)}"${d.id === pair[k] ? " selected" : ""}${d.id === pair[1 - k] ? " disabled" : ""}>${esc(d.name)}</option>`).join(""); });
    const A = list.find(d => d.id === pair[0]), D = list.find(d => d.id === pair[1]), mean = TOPICS.map((_, i) => list.reduce((n, d) => n + d.print[i].share, 0) / list.length);
    const svg = $("print"), W = Math.max(320, svg.clientWidth || 620), small = W < 520, r = Math.min(230, W / 2 - (small ? 84 : 130)), H = 2 * r + 80, cx = W / 2, cy = H / 2, n = TOPICS.length;
    const ang = i => (i / n) * 2 * Math.PI - Math.PI / 2, at = (i, v) => [cx + Math.cos(ang(i)) * r * v, cy + Math.sin(ang(i)) * r * v], ring = f => TOPICS.map((_, i) => at(i, f(i)).map(z => z.toFixed(1)).join(",")).join(" ");
    let out = [0.25, 0.5, 0.75, 1].map(v => `<polygon points="${ring(() => v)}" class="ring"/>`).join("") + TOPICS.map((t, i) => { const [ex, ey] = at(i, 1), c = Math.cos(ang(i)); return `<line x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}" class="ring"/><text x="${ex + c * 10}" y="${ey + Math.sin(ang(i)) * 14 + 4}" text-anchor="${Math.abs(c) < 0.15 ? "middle" : c > 0 ? "start" : "end"}">${t[1]}</text>`; }).join("");
    if (showAverage) out += `<polygon points="${ring(i => mean[i])}" fill="none" stroke="#6b7a8c" stroke-width="1.5" stroke-dasharray="4 4"/>`;
    [[A, "#1f5fbf"], [D, "#d9660a"]].forEach(([d, c]) => { out += `<polygon points="${ring(i => d.print[i].share)}" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>` + d.print.map((t, i) => { const p = at(i, t.share); return `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${c}" stroke="#fff" stroke-width="1.5"><title>${esc(d.short)}, ${TOPICS[i][1]}: ${t.found} of ${t.asked}</title></circle>`; }).join(""); });
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("height", H); svg.innerHTML = out;
    svg.setAttribute("aria-label", `How much detail Orion found by topic for ${A.name} and ${D.name}. The same numbers are in the table.`);
    $("printKey").innerHTML = `<span><i style="background:#1f5fbf"></i>${esc(A.short)}</span><span><i style="background:#d9660a"></i>${esc(D.short)}</span>` + (showAverage ? `<span><i class="dash"></i>Average of all ${list.length} deals</span>` : "");
    $("printTable").innerHTML = `<thead><tr><th scope="col">Topic</th><th scope="col">${esc(A.short)}</th><th scope="col">${esc(D.short)}</th></tr></thead><tbody>${TOPICS.map((t, i) => { const a = A.print[i], b = D.print[i], wide = Math.abs(a.share - b.share) >= 0.35; return `<tr><th scope="row"><button data-topic="${esc(t[0])}">${esc(t[1])}</button></th><td>${a.found} of ${a.asked}</td><td>${b.found} of ${b.asked}${wide ? ' <small class="gap">big gap</small>' : ""}</td></tr>`; }).join("")}</tbody>`;
  }

  /* ---------- 4. similarity ---------- */

  const near = (a, b, reach) => (a == null || b == null ? null : Math.max(0, 1 - Math.abs(a - b) / reach));
  const same = (a, b) => (a === "" || a == null || b === "" || b == null ? null : a === b ? 1 : 0);
  const overlap = (a, b) => { if (!a.length || !b.length) return null; const all = unique([...a, ...b]); return all.filter(x => a.includes(x) && b.includes(x)).length / all.length; };
  const FAMILY = [["Revolver", /revolver/i], ["Bridge", /bridge/i], ["Asset-based loan", /^ABL$|first-in/i], ["Term loan B", /loan B/], ["Delayed-draw term loan", /delayed/i], ["Term loan", /term loan/i]];
  const familyOf = d => unique(records(d.row, "facility_type").map(r => plain(r, {})).filter(Boolean).map(t => (FAMILY.find(f => f[1].test(t)) || [t])[0]));
  const stated = (row, id) => { const s = (answerOf(row, id) || {}).status; return s && !CHECK.has(s) && s !== "referenced_but_not_filed"; };
  function covenantKinds(d) {
    const kinds = unique(records(d.row, "covenant_type").map(r => plain(r, {})).filter(Boolean).map(t => (/debt to cap/i.test(t) ? "Debt to capital" : /secured|first lien/i.test(t) ? "Secured leverage" : /leverage/i.test(t) ? "Leverage" : /interest|fixed charge/i.test(t) ? "Coverage" : t)));
    return kinds.length ? kinds : stated(d.row, "covenant_type") ? ["None"] : [];
  }
  const logOf = v => (v && Number(v.amount) > 0 && /^(USD)?$/i.test(v.currency || "") ? Math.log10(v.amount) : null);
  const voteOf = d => { const v = first(d.row, "required_lenders"); return typeof v === "number" ? (v === 50 ? "More than 50%" : `${trim0(v)}%`) : ""; };
  const basisOf = d => unique(records(d.row, "pricing_grid_basis").map(r => plain(r, {}))).map(t => (t === "Fixed" ? "Nothing (fixed)" : t)).join(", ");
  const benchKind = d => { const t = benchmarkOf(d.row); return /fixed/i.test(t) ? "Fixed rate" : /SOFR/.test(t) ? "SOFR" : t; };
  const TERMS = [
    ["Security", d => (d.security === "Not stated" ? "" : d.security), (a, b, f) => same(f(a), f(b))],
    ["Facility", d => familyOf(d).join(", "), (a, b) => overlap(familyOf(a), familyOf(b))],
    ["Size", d => d.size.text, (a, b) => (a.size.dollars && b.size.dollars ? near(Math.log10(a.size.dollars), Math.log10(b.size.dollars), 1.5) : null)],
    ["Length", d => (d.years ? span(d.years) : ""), (a, b) => near(a.years, b.years, 5)],
    ["Margin", d => (d.margin ? d.margin.text : ""), (a, b) => (a.margin && b.margin && a.margin.mid > 0 && b.margin.mid > 0 ? near(Math.log2(a.margin.mid), Math.log2(b.margin.mid), 2.5) : null)],
    ["Benchmark", benchKind, (a, b, f) => same(f(a), f(b))],
    ["Benchmark floor", d => { const v = floorOf(d.row); return v == null ? "" : `${trim0(v)}%`; }, (a, b, f) => same(f(a), f(b))],
    ["Pricing moves with", basisOf, (a, b, f) => same(f(a), f(b))],
    ["Financial covenants", d => covenantKinds(d).join(", "), (a, b) => overlap(covenantKinds(a), covenantKinds(b))],
    ["Lenders needed to amend", voteOf, (a, b, f) => same(f(a), f(b))],
    ["Change of control", d => String(first(d.row, "change_of_control_result")), (a, b, f) => same(f(a), f(b))],
    ["Cross-default amount", d => { const v = first(d.row, "cross_default_threshold"); return v && v.amount ? moneyText(v) : ""; }, (a, b) => near(logOf(first(a.row, "cross_default_threshold")), logOf(first(b.row, "cross_default_threshold")), 1.5)]
  ];
  /* Half the score is the headline terms; half is whether both agreements contain
     the same provisions, using only provisions that some deals have and others lack. */
  function provisions() {
    const list = fields.filter(f => { const asked = deals.filter(d => stated(d.row, f.id) && answerOf(d.row, f.id).status !== "not_applicable"), have = asked.filter(d => answerOf(d.row, f.id).count > 0).length / (asked.length || 1); return asked.length >= deals.length * 0.5 && have >= 0.1 && have <= 0.9; });
    return { list, rows: new Map(deals.map(d => [d.id, list.map(f => (!stated(d.row, f.id) || answerOf(d.row, f.id).status === "not_applicable" ? null : answerOf(d.row, f.id).count > 0))])) };
  }
  function compare(a, b) {
    const terms = TERMS.map(([name, show, how]) => ({ name, a: show(a), b: show(b), v: how(a, b, show) })).filter(t => t.v != null);
    const p = alike.rows.get(a.id), q = alike.rows.get(b.id); let both = 0, match = 0; p.forEach((v, i) => { if (v == null || q[i] == null) return; both++; if (v === q[i]) match++; });
    const one = terms.length ? terms.reduce((n, t) => n + t.v, 0) / terms.length : 0, two = both ? match / both : 0;
    return { score: Math.round(50 * one + 50 * two), terms, both, match };
  }
  function scores() {
    if (alike) return alike; alike = provisions(); const table = new Map();
    deals.forEach((a, i) => deals.slice(i + 1).forEach(b => { const s = compare(a, b).score; table.set(a.id + "|" + b.id, s); table.set(b.id + "|" + a.id, s); }));
    alike.of = (a, b) => table.get(a.id + "|" + b.id); return alike;
  }
  /* Puts deals that read alike next to each other. */
  function arrange(list, of) {
    let groups = list.map(d => [d]); const gap = (g, h) => { let n = 0; g.forEach(a => h.forEach(b => { n += of(a, b); })); return n / g.length / h.length; };
    while (groups.length > 1) {
      let best = -1, at = [0, 1]; for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const v = gap(groups[i], groups[j]); if (v > best) { best = v; at = [i, j]; } }
      const [g, h] = [groups[at[0]], groups[at[1]]], back = l => [...l].reverse(), last = l => l[l.length - 1];
      const joined = [[g, h], [back(g), h], [g, back(h)], [back(g), back(h)]].sort((x, y) => of(last(y[0]), y[1][0]) - of(last(x[0]), x[1][0]))[0];
      groups = groups.filter((_, i) => !at.includes(i)); groups.push([...joined[0], ...joined[1]]);
    }
    return groups[0] || [];
  }
  const LIGHT = [[238, 244, 251], [183, 208, 238], [104, 154, 214], [31, 95, 191], [18, 58, 122]];
  const EMBERS = [[24, 24, 24], [74, 46, 8], [138, 84, 14], [204, 126, 28], [255, 176, 72]], dark = () => OrionView.terminal(); // the same scale, for a black page
  const overShade = t => (dark() ? (t > 0.55 ? "rgb(0,0,0)" : "rgb(236,236,236)") : t > 0.55 ? "#fff" : "#172033");
  addEventListener("orion-view", () => { if (checkedAt) draw(); });
  const shade = t => { const BLUES = dark() ? EMBERS : LIGHT; const x = Math.max(0, Math.min(1, t)) * (BLUES.length - 1), i = Math.min(BLUES.length - 2, Math.floor(x)); return `rgb(${BLUES[i].map((v, k) => Math.round(v + (BLUES[i + 1][k] - v) * (x - i))).join(",")})`; };
  function drawSimilar() {
    const list = shown(), { of } = scores();
    if (list.length < 2) { $("simTop").innerHTML = "<li>Choose at least two companies.</li>"; $("simGrid").innerHTML = ""; $("simPair").innerHTML = ""; $("simDeal").innerHTML = ""; $("simWords").textContent = ""; return; }
    if (!list.some(d => d.id === simDeal)) simDeal = list[0].id;
    if (simPair && !simPair.every(id => list.some(d => d.id === id))) simPair = null;
    const me = list.find(d => d.id === simDeal), others = list.filter(d => d !== me).sort((a, b) => of(me, b) - of(me, a));
    if (!simPair) simPair = [me.id, others[0].id];
    $("simDeal").innerHTML = list.map(d => `<option value="${esc(d.id)}"${d === me ? " selected" : ""}>${esc(d.name)}</option>`).join("");
    $("simTop").innerHTML = others.slice(0, 8).map(d => `<li><button data-with="${esc(d.id)}" class="${simPair.includes(d.id) && simPair.includes(me.id) ? "on" : ""}"><span>${esc(d.short)}</span><i><b style="width:${of(me, d)}%"></b></i><strong>${of(me, d)}</strong></button></li>`).join("");
    let top = null; list.forEach((a, i) => list.slice(i + 1).forEach(b => { const v = of(a, b); if (!top || v > top[2]) top = [a, b, v]; }));
    const lone = list.length > 3 ? list.map(d => [d, list.filter(x => x !== d).reduce((n, x) => n + of(d, x), 0) / (list.length - 1)]).sort((a, b) => a[1] - b[1])[0] : null;
    $("simWords").innerHTML = `<b>Most alike:</b> ${esc(top[0].short)} and ${esc(top[1].short)}, at ${top[2]}.${lone ? ` <b>Least like the rest:</b> ${esc(lone[0].short)}, averaging ${Math.round(lone[1])}.` : ""}`;
    /* pair */
    const [A, D] = simPair.map(id => list.find(d => d.id === id)), c = compare(A, D), close = c.terms.filter(t => t.v >= 0.85), far = c.terms.filter(t => t.v <= 0.4);
    $("simPair").innerHTML = `<div class="top"><h3>${esc(A.short)} and ${esc(D.short)}: ${c.score} out of 100</h3><button class="btn" id="simPrint">Compare Fingerprints</button></div><div class="halves"><div><h4>Where they match</h4>${close.length ? `<ul>${close.map(t => `<li><b>${esc(t.name)}:</b> ${esc(t.a === t.b ? t.a : `${t.a} and ${t.b}`)}</li>`).join("")}</ul>` : `<p class="desc">No headline term is a close match.</p>`}</div><div><h4>Where they differ</h4>${far.length ? `<ul>${far.map(t => `<li><b>${esc(t.name)}:</b> ${esc(t.a)} against ${esc(t.b)}</li>`).join("")}</ul>` : `<p class="desc">No headline term is far apart.</p>`}</div></div><p class="desc">Of ${c.both} provisions that some deals have and others lack, these two line up on ${c.match}. ${linkOf(A)} ${esc(A.short)} · ${linkOf(D)} ${esc(D.short)}</p>`;
    /* grid */
    const order = arrange(list, of), n = order.length, left = 170, topH = 150, wide = $("simWrap").clientWidth || 900, cell = Math.max(24, Math.min(46, (wide - left - 86) / n)), W = left + n * cell + 84, H = topH + n * cell + 4, values = []; order.forEach((a, i) => order.slice(i + 1).forEach(b => values.push(of(a, b))));
    const lo = Math.min(...values), hi = Math.max(...values), t = v => (hi === lo ? 0.5 : (v - lo) / (hi - lo)); let out = "";
    order.forEach((a, i) => {
      out += `<text x="${left - 8}" y="${topH + (i + 0.5) * cell + 4}" text-anchor="end">${esc(cut(a.short, 24))}</text><text transform="translate(${left + (i + 0.5) * cell + 4},${topH - 8}) rotate(-60)">${esc(cut(a.short, 22))}</text>`;
      order.forEach((b, j) => { if (i === j) { out += `<rect x="${left + j * cell + 1}" y="${topH + i * cell + 1}" width="${cell - 2}" height="${cell - 2}" fill="#eef1f5"/>`; return; } const v = of(a, b), on = simPair.includes(a.id) && simPair.includes(b.id); out += `<g class="cell" data-a="${esc(a.id)}" data-b="${esc(b.id)}"><title>${esc(a.short)} and ${esc(b.short)}: ${v}</title><rect x="${left + j * cell + 1}" y="${topH + i * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="2" fill="${shade(t(v))}"${on ? ' stroke="#d9660a" stroke-width="3"' : ""}/><text x="${left + (j + 0.5) * cell}" y="${topH + (i + 0.5) * cell + 4}" text-anchor="middle" style="fill:${overShade(t(v))};font-size:11px">${v}</text></g>`; });
    });
    const svg = $("simGrid"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.style.width = W + "px"; svg.setAttribute("height", H); svg.innerHTML = out;
    $("simKey").innerHTML = `<span>${lo}</span><i class="ramp"></i><span>${hi}</span><span>${dark() ? "Brighter" : "Darker"} means more alike</span>`;
  }

  /* ---------- 5. portfolio holes ---------- */

  const bucket = (v, list) => (v == null ? "Not stated" : list.find(x => v <= x[1])[0]);
  const SIZE = [["Under $250 million", 249999999.99], ["$250 million to $1 billion", 1e9], ["$1 billion to $5 billion", 5e9], ["Over $5 billion", Infinity]], YEARS = [["1 year or less", 1], ["1 to 3 years", 3], ["3 to 5 years", 5], ["Over 5 years", Infinity]], MARGIN = [["1% or less", 1], ["1% to 2%", 2], ["2% to 4%", 4], ["Over 4%", Infinity]];
  const TYPES = ["Revolver", "Term loan", "Term loan B", "Delayed-draw term loan", "Bridge", "Asset-based loan"];
  const CUTS = {
    type: { name: "Facility type", want: TYPES, of: d => { const f = familyOf(d); return f.length ? f : ["Not stated"]; }, many: true },
    security: { name: "Security", want: ["Secured", "Unsecured"], of: d => [d.security] },
    size: { name: "Deal size", want: SIZE.map(x => x[0]), of: d => [bucket(d.size.dollars, SIZE)] },
    length: { name: "Length", want: YEARS.map(x => x[0]), of: d => [bucket(d.years, YEARS)] },
    margin: { name: "Margin", want: MARGIN.map(x => x[0]), of: d => [d.margin ? bucket(d.margin.mid, MARGIN) : /^Fixed/.test(benchmarkOf(d.row)) ? "Fixed rate" : "Not stated"] },
    pricing: { name: "Pricing moves with", want: ["Credit ratings", "Leverage", "Nothing (fixed)"], of: d => { const t = basisOf(d); return t ? t.split(", ") : ["Not stated"]; }, many: true },
    covenants: { name: "Financial covenants", want: ["None", "One", "Two or more"], of: d => { const n = unique(records(d.row, "covenant_type").map(r => r.item || plain(r, {}))).length; return [n ? (n === 1 ? "One" : "Two or more") : stated(d.row, "covenant_type") ? "None" : "Not stated"]; } }
  };
  function count(key, list) {
    const c = CUTS[key], got = new Map(c.want.map(w => [w, []])); list.forEach(d => unique(c.of(d)).forEach(v => { if (!got.has(v)) got.set(v, []); got.get(v).push(d); }));
    const tail = v => (v === "Not stated" ? 2 : c.want.includes(v) ? 0 : 1); return [...got].sort((a, b) => tail(a[0]) - tail(b[0]));
  }
  const share = (n, all) => `${n} of ${all} (${Math.round((n / all) * 100)}%)`;
  function drawHoles() {
    const list = shown(), n = list.length;
    if (!n) { $("holeWords").innerHTML = "<li>No companies chosen.</li>"; $("holeMix").innerHTML = ""; $("holeGrid").innerHTML = ""; $("holeList").innerHTML = ""; return; }
    const missing = [], thin = [], heavy = [];
    Object.keys(CUTS).forEach(key => count(key, list).forEach(([v, ds]) => {
      if (v === "Not stated") return; const wanted = CUTS[key].want.includes(v), label = `${esc(v)} (${CUTS[key].name.toLowerCase()})`;
      if (!ds.length && wanted) missing.push(label); else if (wanted && ds.length / n <= 0.08) thin.push(`${label}: only ${ds.map(d => esc(d.short)).join(" and ")}`); if (ds.length / n >= 0.6) heavy.push(`${label}, ${share(ds.length, n)}`);
    }));
    const say = (title, items, none) => `<li><b>${title}:</b> ${items.length ? items.join("; ") : none}.</li>`;
    $("holeWords").innerHTML = say("Missing", missing, "Nothing on the checklist is completely absent") + say("Thin", thin, "Nothing is down to just a few deals") + say("Heavy", heavy, "No single type makes up 60% or more");
    $("holeMix").innerHTML = Object.keys(CUTS).map(key => `<div><h4>${CUTS[key].name}</h4>${count(key, list).filter(([v, ds]) => ds.length || CUTS[key].want.includes(v)).map(([v, ds]) => `<button class="mix${ds.length ? "" : " none"}" data-key="${key}" data-value="${esc(v)}"${ds.length ? "" : " disabled"}><span>${esc(v)}</span><i><b style="width:${(ds.length / n) * 100}%"></b></i><strong>${ds.length}</strong></button>`).join("")}</div>`).join("");
    ["cutRow", "cutCol"].forEach((id, k) => { const now = k ? cutCol : cutRow, other = k ? cutRow : cutCol; $(id).innerHTML = Object.keys(CUTS).map(key => `<option value="${key}"${key === now ? " selected" : ""}${key === other ? " disabled" : ""}>${CUTS[key].name}</option>`).join(""); });
    const rows = count(cutRow, list).filter(([v, ds]) => ds.length || CUTS[cutRow].want.includes(v)), cols = count(cutCol, list).filter(([v, ds]) => ds.length || CUTS[cutCol].want.includes(v)), cells = rows.map(([, a]) => cols.map(([, b]) => a.filter(d => b.includes(d)))), most = Math.max(1, ...cells.flat().map(c => c.length));
    $("holeGrid").innerHTML = `<thead><tr><th scope="col"></th>${cols.map(([v]) => `<th scope="col">${esc(v)}</th>`).join("")}</tr></thead><tbody>${rows.map(([v], i) => `<tr><th scope="row">${esc(v)}</th>${cols.map(([w], j) => { const c = cells[i][j].length, gap = !c && v !== "Not stated" && w !== "Not stated"; return `<td>${c ? `<button data-i="${i}" data-j="${j}" style="background:${shade((c / most) * 0.85)};color:${overShade((c / most) * 0.85)}">${c}</button>` : `<span class="${gap ? "empty" : "blank"}">${gap ? "None" : ""}</span>`}</td>`; }).join("")}</tr>`).join("")}</tbody>`;
    $("holeGrid").cells = { rows, cols, cells }; listHole();
  }
  function listHole() {
    const box = $("holeList"), ds = hole ? shown().filter(d => hole.ids.includes(d.id)) : [];
    box.innerHTML = ds.length ? `<h3>${esc(hole.title)}: ${ds.length} ${ds.length === 1 ? "deal" : "deals"}</h3><ul>${ds.map(d => `<li><b>${esc(d.short)}</b> · ${esc(d.size.text || "size not stated")} · ${d.years ? span(d.years) : "length not stated"} · ${esc(d.margin ? d.margin.text : benchKind(d) === "Fixed rate" ? benchmarkOf(d.row).toLowerCase() : "margin not stated")} · ${linkOf(d)}</li>`).join("")}</ul>` : `<p class="desc">Click a bar or a number to see which deals are in it.</p>`;
  }

  /* ---------- page ---------- */

  function go(view) {
    document.querySelectorAll(".tab").forEach(t => { const on = t.dataset.view === view; t.classList.toggle("active", on); t.setAttribute("aria-selected", on); });
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "v-" + view));
    $("filters").hidden = view === "print"; draw(); try { history.replaceState(null, "", "#" + view); } catch (error) { /* not needed */ }
  }
  const current = () => document.querySelector(".tab.active").dataset.view;
  function draw() { if (!deals.length) return; drawFilters(); ({ map: drawMap, matrix: drawMatrix, print: drawPrint, similar: drawSimilar, holes: drawHoles })[current()](); }
  function banner(text, bad) { $("banner").textContent = text; $("banner").className = "banner" + (bad ? " bad" : ""); }
  const clock = () => checkedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  async function load(quiet) {
    if (loading) return; loading = true; $("refresh").disabled = true; if (!quiet) banner("Loading live data…");
    try {
      const res = await fetch(API, { credentials: "include", cache: "no-store" });
      if (res.status === 401 || res.status === 403) { location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname)}`); return; }
      if (!res.ok) throw new Error(res.status);
      const text = await res.text(); checkedAt = new Date(); let news = [];
      if (text !== raw) {
        const data = JSON.parse(text), before = new Map(deals.map(d => [d.id, d.saved]));
        fields = data.fields || []; byId = new Map(fields.map(f => [f.id, f]));
        deals = (data.agreements || []).map(row => { row.tags = row.tags || {}; const name = nameOf(row); return { id: row.file_id, row, saved: row.created_at, name, short: shortName(name), size: sizeOf(row), years: yearsOf(row), margin: marginOf(row), security: securityOf(row), print: measure(row) }; }).sort((a, b) => a.name.localeCompare(b.name));
        news = raw ? deals.filter(d => before.get(d.id) !== d.saved) : []; if (news.length) fresh = new Set(news.map(d => d.id));
        raw = text; alike = null; clauses.clear(); draw();
      }
      banner(`Live data: ${deals.length} deals, checked at ${clock()}${news.length ? `. Added ${news.map(d => d.short).join(", ")}` : ""}`);
      if (!deals.length) banner("The database has no saved agreements yet.", true);
    } catch (error) {
      console.error(error); banner(deals.length ? `The database could not be reached just now. Showing the data from ${checkedAt ? clock() : "earlier"}.` : "The database could not be reached. Orion may be waking up; try Refresh in a moment.", true);
    } finally { loading = false; $("refresh").disabled = false; }
  }

  document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => go(t.dataset.view)));
  $("refresh").addEventListener("click", () => load());
  $("kind").addEventListener("change", e => { kind = e.target.value; hidden.clear(); picked = null; draw(); });
  $("companyList").addEventListener("change", e => { if (e.target.checked) hidden.delete(e.target.value); else hidden.add(e.target.value); draw(); });
  $("allOn").addEventListener("click", () => { hidden.clear(); draw(); });
  $("allOff").addEventListener("click", () => { inKind().forEach(d => hidden.add(d.id)); draw(); });
  const map = $("map"), bubble = e => e.target.closest(".dot");
  const pick = id => { picked = picked === id ? null : id; drawMap(); };
  map.addEventListener("click", e => { const g = bubble(e); if (g) pick(g.dataset.id); });
  map.addEventListener("keydown", e => { const g = bubble(e); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const id = g.dataset.id; pick(id); [...map.querySelectorAll(".dot")].find(x => x.dataset.id === id)?.focus(); } });
  map.addEventListener("pointermove", e => { const g = bubble(e); if (g) tip(e, g.dataset.id); else $("tip").hidden = true; });
  map.addEventListener("pointerleave", () => { $("tip").hidden = true; });
  $("card").addEventListener("click", e => {
    const to = e.target.dataset.go; if (!to) return;
    if (to === "print") { if (pair[1] === picked) pair[1] = pair[0]; pair[0] = picked; go("print"); return; }
    go("matrix"); const wrap = $("matrixWrap"), i = shown().findIndex(d => d.id === picked), head = $("matrix").querySelectorAll("thead th"); wrap.scrollLeft = head[i + 1].offsetLeft - head[0].offsetWidth;
    $("matrix").querySelectorAll("tr").forEach(tr => tr.children[i + 1]?.classList.add("here"));
  });
  $("section").addEventListener("change", e => { section = e.target.value; $("clause").hidden = true; drawMatrix(); });
  $("matrix").addEventListener("click", e => { const b = e.target.closest("button[data-deal]"); if (b) openClause(b.dataset.deal, b.dataset.term); });
  $("clause").addEventListener("click", e => { if (e.target.id === "clauseClose") { $("clause").hidden = true; $("clause").dataset.want = ""; } });
  ["dealA", "dealB"].forEach((id, k) => $(id).addEventListener("change", e => { pair[k] = e.target.value; drawPrint(); }));
  $("average").addEventListener("change", e => { showAverage = e.target.checked; drawPrint(); });
  $("printTable").addEventListener("click", e => { const t = e.target.dataset.topic; if (!t) return; kind = ""; hidden = new Set(deals.map(d => d.id).filter(id => !pair.includes(id))); section = t; $("section").value = t; go("matrix"); });
  $("simDeal").addEventListener("change", e => { simDeal = e.target.value; simPair = null; drawSimilar(); });
  $("simTop").addEventListener("click", e => { const b = e.target.closest("[data-with]"); if (b) { simPair = [simDeal, b.dataset.with]; drawSimilar(); } });
  $("simGrid").addEventListener("click", e => { const g = e.target.closest(".cell"); if (g) { simDeal = g.dataset.a; simPair = [g.dataset.a, g.dataset.b]; drawSimilar(); $("simPair").scrollIntoView({ block: "nearest", behavior: "smooth" }); } });
  $("simPair").addEventListener("click", e => { if (e.target.id === "simPrint") { pair = [...simPair]; go("print"); } });
  $("cutRow").addEventListener("change", e => { cutRow = e.target.value; hole = null; drawHoles(); });
  $("cutCol").addEventListener("change", e => { cutCol = e.target.value; hole = null; drawHoles(); });
  $("holeMix").addEventListener("click", e => { const b = e.target.closest(".mix"); if (!b) return; const found = count(b.dataset.key, shown()).find(x => x[0] === b.dataset.value); hole = { title: `${CUTS[b.dataset.key].name}, ${b.dataset.value}`, ids: found[1].map(d => d.id) }; listHole(); $("holeList").scrollIntoView({ block: "nearest", behavior: "smooth" }); });
  $("holeGrid").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (!b) return; const { rows, cols, cells } = $("holeGrid").cells, i = +b.dataset.i, j = +b.dataset.j; hole = { title: `${rows[i][0]}, ${cols[j][0]}`, ids: cells[i][j].map(d => d.id) }; listHole(); });
  fetch(LINKS, { credentials: "include" }).then(r => (r.ok ? r.json() : {})).then(found => { links = found || {}; draw(); }).catch(() => {});
  let wait; addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(() => { if (current() !== "matrix") draw(); }, 120); });
  setInterval(() => { if (!document.hidden) load(true); }, CHECK_EVERY);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && checkedAt && Date.now() - checkedAt > 60000) load(true); });

  const wanted = location.hash.slice(1); if (["map", "matrix", "print", "similar", "holes"].includes(wanted)) go(wanted);
  load().then(() => { $("section").innerHTML = `<option value="">Key terms</option>` + unique(fields.map(f => f.group)).map(g => `<option>${esc(g)}</option>`).join(""); });
})();
