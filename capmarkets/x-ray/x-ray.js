/* X-Ray: one fixed scoring function for every agreement.
   Score = each category's points (0 to 100) x its weight, added up.
   Points come only from the saved answers and the rules below: no AI, no
   comparison with other deals, so a score never moves when deals are added. */
(function () {
  "use strict";
  const DATA = "https://api.private-credit.ai/data/agreements", LINKS = "https://api.private-credit.ai/capmarkets/agreement-links", SAVED = "orion-xray-weights-2";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
  const CHECK = new Set(["not_found", "conflicting", "needs_review", "failed"]);
  let deals = [], links = {}, raw = "", picked = new URLSearchParams(location.search).get("deal") || "", group = "", weakFirst = true, words = "", busy = false, open = "", openFor = "";
  const clauses = new Map();

  /* ---------- names and answers (same rules as Deal Compare and Deal DNA) ---------- */

  const STATES = /^(?:an? )?(?:[A-Z][a-z]+ ){1,2}(?:corporation|limited liability company|limited partnership|company)$/;
  const KEEP = new Set(["NNN", "REIT", "XPO", "SBA", "PVH", "LSI", "FTAI", "QVC", "CVR", "SL", "GE", "LP", "LLC", "USA", "US", "II", "III", "IV"]);
  function tidyName(text) {
    let name = String(text || "").replace(/\s*\((?:formerly|f\/k\/a)[^)]*\)/i, "").replace(/,?\s+as\s+(?:the\s+)?borrower.*$/i, "").trim();
    if (name === name.toUpperCase()) name = name.replace(/[A-Z][A-Z’']*/g, w => (KEEP.has(w) ? w : w[0] + w.slice(1).toLowerCase()));
    return name.replace(/\.com\b/i, ".com").replace(/\bFirstenergy\b/, "FirstEnergy").replace(/\bRidenow\b/, "RideNow").replace(/\bAdvansix\b/, "AdvanSix").replace(/[\s,.]+$/, "").replace(/\b(Inc|Corp|Co|Ltd|L\.P)$/, "$1.");
  }
  const fileTitle = row => String(row.file_name || "").replace(/(?:\.(?:pdf|htm|html))+$/i, "");
  function nameOf(row) { const saved = (row.tags || {}).company; return tidyName(saved && !STATES.test(saved) ? saved : fileTitle(row).split(" - ")[0] || row.file_id); }
  const trim0 = n => String(+Number(n).toFixed(3));
  const SIGN = { USD: "$", EUR: "€", GBP: "£" };
  function money(amount, currency) {
    const n = Number(amount), code = String(currency || "USD").toUpperCase(), text = n >= 1e9 ? `${trim0((n / 1e9).toFixed(2))} billion` : n >= 1e6 ? `${trim0((n / 1e6).toFixed(1))} million` : n.toLocaleString("en-US");
    return SIGN[code] ? SIGN[code] + text : /^[A-Z]{3}$/.test(code) ? `${code} ${text}` : text;
  }
  function moneyText(v) {
    const has = v.amount != null && Number(v.amount) > 0;
    if (/^percent/i.test(v.currency || "") && has) return `${trim0(v.amount)}% ${String(v.currency).replace(/^percent\s*/i, "")}`;
    if (has && v.grower) return `${v.greater_of ? "Greater of " : ""}${money(v.amount, v.currency)} ${v.greater_of ? "and" : "or"} ${v.grower}`;
    return has ? money(v.amount, v.currency) : v.grower || "";
  }
  function showDate(text) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) : text; }
  function plain(record, field) {
    const v = record.value;
    if (v == null) return record.summary || "";
    if (v === true || v === false) return v ? "Yes" : "No";
    if (Array.isArray(v)) return v.map(x => (x && typeof x === "object" ? plain({ value: x }, field) : String(x))).join(", ");
    if (typeof v === "object") return "amount" in v || "grower" in v ? moneyText(v) : Object.values(v).filter(x => x != null && typeof x !== "object").join(", ");
    if (typeof v === "number") return field.id === "required_lenders" && v === 50 ? "More than 50%" : field.type === "percent" ? `${trim0(v)}%` : field.type === "ratio" ? (v <= 1 ? `${trim0(v * 100)}%` : `${trim0(v)}x`) : `${trim0(v)}${field.unit ? " " + field.unit : ""}`;
    return showDate(String(v));
  }

  const answerOf = (row, id) => (row.answers || {})[id];
  const records = (row, id) => (answerOf(row, id) || {}).records || [];
  const first = (row, id) => { const r = records(row, id)[0]; return r ? r.value ?? r.summary ?? "" : ""; };
  const ENDING = /,?\s+(?:Inc|Corp|Corporation|Company|LLC|L\.P|LP|Holdings?|Group|Operating|Operating Partnership|International|Industries|Technologies|Communications)\.?$/i;
  function shortName(name) { let out = name; while (ENDING.test(out) && out.replace(ENDING, "").length > 3) out = out.replace(ENDING, "").replace(/[\s,.]+$/, ""); return out; }
  function sizeOf(row) {
    const seen = new Map();
    for (const id of ["total_commitments", "tranche_amount"]) {
      records(row, id).forEach(r => { const v = r.value; if (v && typeof v === "object" && Number(v.amount) > 0) { const code = String(v.currency || "USD").toUpperCase(); if (!seen.has(code)) seen.set(code, Number(v.amount)); } });
      if (seen.size) break;
    }
    return { text: [...seen].map(([code, n]) => money(n, code)).join(" + "), dollars: seen.get("USD") || null };
  }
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

  /* ---------- the rules ----------
     Each variable reads saved answers and returns { points, say }, or null when the
     answer is unknown or does not apply. A null is skipped and the rest fill in. */

  const absent = (row, id) => ["not_in_the_agreement", "not_applicable"].includes((answerOf(row, id) || {}).status);
  const has = (row, id) => records(row, id).length > 0;
  const words1 = (row, id) => records(row, id).map(r => `${r.value ?? ""} ${r.summary ?? ""}`).join(" ");
  const step = (n, table) => table.find(([top]) => n <= top)[1];
  const number = (row, id) => { const v = first(row, id); return typeof v === "number" ? v : null; };

  /* Two answers can disagree on security. If the loans themselves carry a lien, the deal is secured. */
  function lienOf(row) { const r = records(row, "lien_ranking").filter(x => /loan|tranche|facilit|commitment/i.test(x.item || "") && !/hedge|floor plan/i.test(x.item || "")).find(x => /^(first|second) lien|^unsecured/i.test(String(x.value))); return r ? String(r.value) : ""; }
  function security(row) {
    const said = String(first(row, "secured_or_unsecured")), lien = lienOf(row), torn = (answerOf(row, "secured_or_unsecured") || {}).status === "conflicting";
    const secured = /^secured/i.test(said) || (torn && /lien/i.test(lien)); return { secured, known: Boolean(said), lien, said };
  }
  /* A basket is judged by what it is measured against: assets, EBITDA, or the size of the deal. */
  function basket(d, id, name) { const got = measure(d, id); return got && { ...got, say: `${name}: ${got.say}` }; }
  function measure(d, id) {
    const r = records(d.row, id).find(x => x.value && typeof x.value === "object") ; if (!r) return null;
    const v = r.value, grower = String(v.grower || ""), text = moneyText(v), share = /([\d.]+)\s*%/.exec(grower), times = /([\d.]+)\s*(?:times|x)\b/i.exec(grower);
    const n = share ? +share[1] : times ? +times[1] * 100 : /ten percent/i.test(grower) ? 10 : null;
    if (n != null && /ebitda/i.test(grower)) return { points: step(n, [[25, 90], [50, 70], [100, 50], [Infinity, 20]]), say: text || grower };
    if (n != null) return { points: step(n, [[5, 100], [10, 80], [15, 60], [Infinity, 40]]), say: text || grower };
    const amount = Number(v.amount); if (!(amount > 0)) return null;
    if (amount <= 100) return { points: step(amount, [[5, 100], [10, 80], [15, 60], [Infinity, 40]]), say: `${trim0(amount)}% of the company’s assets or worth` };
    if (!d.size.dollars || !/^(USD)?$/i.test(v.currency || "")) return null; const ratio = amount / d.size.dollars;
    return { points: step(ratio, [[0.05, 100], [0.15, 80], [0.3, 60], [0.6, 40], [Infinity, 20]]), say: `${text}, or ${Math.round(ratio * 100)}% of the deal’s size` };
  }
  const covenants = row => [...new Set(records(row, "covenant_type").map(r => r.item || r.value).filter(Boolean))];
  const synergy = row => has(row, "synergy_and_cost_saving_addback");

  const RULES = [
    { id: "maintenance", name: "Maintenance covenants", about: "Financial tests the borrower must keep meeting.", vars: [
      { id: "covenant_type", name: "Number of covenants", part: 60, rule: "Two or more = 100, one = 60, none = 0", read: d => { const c = covenants(d.row), lite = String(first(d.row, "covenant_lite")); return c.length ? { points: c.length > 1 ? 100 : 60, say: c.length > 1 ? `${c.length}${answerOf(d.row, "covenant_type").count > records(d.row, "covenant_type").length ? " or more" : ""} financial covenants` : `One financial covenant (${cut(c[0], 48)})` } : absent(d.row, "covenant_type") || /^(yes|true)$/i.test(lite) ? { points: 0, say: "No financial covenant" } : null; } },
      { id: "test_frequency", name: "How often tested", part: 20, rule: "Quarterly or more often = 100, less often = 60, no covenant = 0", read: d => { if (!covenants(d.row).length) return absent(d.row, "covenant_type") || /^(yes|true)$/i.test(String(first(d.row, "covenant_lite"))) ? { points: 0, say: "Nothing to test" } : null; const t = records(d.row, "test_frequency").map(r => String(r.value)); return t.length ? { points: t.every(x => /quarter|month|all times/i.test(x)) ? 100 : 60, say: `Tested: ${[...new Set(t)].join(", ").toLowerCase()}` } : null; } },
      { id: "equity_cure_right", name: "Equity cure right", part: 20, rule: "No cure right = 100, cure right = 50, no covenant = 0", read: d => { if (!covenants(d.row).length) return absent(d.row, "covenant_type") || /^(yes|true)$/i.test(String(first(d.row, "covenant_lite"))) ? { points: 0, say: "Nothing to cure" } : null; const v = first(d.row, "equity_cure_right"); return /^(yes|true)$/i.test(String(v)) ? { points: 50, say: "Owners can cure a covenant breach with new equity" } : absent(d.row, "equity_cure_right") || /^(no|false)$/i.test(String(v)) ? { points: 100, say: "No equity cure right" } : null; } }
    ] },
    { id: "collateral", name: "Collateral", about: "Whether the loan is secured, and where it ranks.", vars: [
      { id: "secured_or_unsecured", name: "Security and ranking", part: 100, rule: "First lien = 100, secured with ranking unclear = 70, second lien = 60, may become secured = 40, unsecured = 20", read: d => { const s = security(d.row); if (!s.known) return null; if (s.secured) return /^first/i.test(s.lien) ? { points: 100, say: "Secured, first lien" } : /^second/i.test(s.lien) ? { points: 60, say: "Secured, second lien" } : { points: 70, say: "Secured, ranking unclear" }; return /may become/i.test(s.said) ? { points: 40, say: "Unsecured now, may become secured" } : { points: 20, say: "Unsecured" }; } }
    ] },
    { id: "ebitda", name: "EBITDA definition", about: "How much the borrower can add back.", skip: d => (has(d.row, "ebitda_definition") || has(d.row, "ebitda_addbacks") ? "" : "No EBITDA definition in this agreement"), vars: [
      { id: "addback_cap", name: "Add-back cap", part: 60, rule: "Cap of 10% or less = 100, 15% = 90, 20% = 80, 25% = 60, higher = 40. No cap = 30, or 90 if there is no cost-savings add-back to cap", read: d => { const n = number(d.row, "addback_cap"); if (n != null) return { points: step(n, [[10, 100], [15, 90], [20, 80], [25, 60], [Infinity, 40]]), say: `Add-backs capped at ${trim0(n)}%` }; if (!absent(d.row, "addback_cap")) return null; return synergy(d.row) ? { points: 30, say: "Cost-savings add-back with no cap found" } : { points: 90, say: "No cost-savings add-back found" }; } },
      { id: "synergy_look_forward_period", name: "Look-forward period", part: 40, rule: "12 months or less = 100, 18 = 70, 24 = 40, longer = 20. No limit = 30, or 100 if there is no cost-savings add-back", read: d => { const n = number(d.row, "synergy_look_forward_period"); if (n != null) return { points: step(n, [[12, 100], [18, 70], [24, 40], [Infinity, 20]]), say: `Future savings counted ${trim0(n)} months ahead` }; if (!absent(d.row, "synergy_look_forward_period")) return null; return synergy(d.row) ? { points: 30, say: "No time limit found on future savings" } : { points: 100, say: "No future savings counted" }; } }
    ] },
    { id: "debt", name: "Debt and lien limits", about: "How much more debt can be added, and how much can rank ahead.", vars: [
      { id: "general_debt_basket", name: "General debt basket", part: 40, rule: "Share of assets or net worth: 5% = 100, 10% = 80, 15% = 60, higher = 40. Share of EBITDA: 25% = 90, 50% = 70, 100% = 50, higher = 20. Fixed dollars against deal size: 5% = 100, 15% = 80, 30% = 60, 60% = 40, higher = 20", read: d => basket(d, "general_debt_basket", "Debt basket") },
      { id: "general_lien_basket", name: "General lien basket", part: 40, rule: "Same steps as the general debt basket", read: d => basket(d, "general_lien_basket", "Lien basket") },
      { id: "incremental_fixed_amount", name: "Room to add to this loan", part: 20, rule: "None allowed = 100. Against deal size: 25% = 80, 50% = 60, 100% = 40, higher = 20", read: d => { const v = first(d.row, "incremental_fixed_amount"); if (v && Number(v.amount) > 0 && d.size.dollars && /^(USD)?$/i.test(v.currency || "")) { const x = v.amount / d.size.dollars; return { points: step(x, [[0.25, 80], [0.5, 60], [1, 40], [Infinity, 20]]), say: `Can add ${money(v.amount)}, or ${Math.round(x * 100)}% of the deal’s size` }; } return absent(d.row, "incremental_permitted") ? { points: 100, say: "No right to add to this loan" } : null; } }
    ] },
    { id: "payments", name: "Restricted payments", about: "Limits on dividends and buybacks.", vars: [
      { id: "restricted_payments_covenant", name: "Limit on payments to owners", part: 50, rule: "Limit = 100, none = 0", read: d => (has(d.row, "restricted_payments_covenant") ? { points: 100, say: "Dividends and buybacks are limited" } : absent(d.row, "restricted_payments_covenant") ? { points: 0, say: "No limit on dividends" } : null) },
      { id: "builder_basket_formula", name: "Builder basket", part: 25, rule: "None = 100, builder basket = 40, no limit at all = 0", read: d => (absent(d.row, "restricted_payments_covenant") ? { points: 0, say: "No limit to build on" } : has(d.row, "builder_basket_formula") ? { points: 40, say: "Dividend room grows with earnings" } : absent(d.row, "builder_basket_formula") ? { points: 100, say: "No builder basket" } : null) },
      { id: "general_restricted_payment_basket", name: "General dividend basket", part: 25, rule: "None = 100. Against deal size: 5% = 90, 15% = 70, 30% = 50, higher = 30. No limit at all = 0", read: d => { if (absent(d.row, "restricted_payments_covenant")) return { points: 0, say: "Dividends are open-ended" }; const all = records(d.row, "general_restricted_payment_basket").map(r => r.value).filter(v => v && Number(v.amount) > 1000 && /^(USD)?$/i.test(v.currency || "")).map(v => Number(v.amount)); if (all.length && d.size.dollars) { const top = Math.max(...all), x = top / d.size.dollars; return { points: step(x, [[0.05, 90], [0.15, 70], [0.3, 50], [Infinity, 30]]), say: `Largest dividend basket ${money(top)}, or ${Math.round(x * 100)}% of the deal’s size` }; } return absent(d.row, "general_restricted_payment_basket") ? { points: 100, say: "No general dividend basket" } : null; } }
    ] },
    { id: "protections", name: "Lender protections", about: "Blockers against moving assets, stripping guarantees or jumping the line, plus MFN.", skip: d => (security(d.row).secured ? "" : "Skipped for unsecured loans, where these are rarely used"), vars: [
      { id: "j_crew_blocker", name: "J.Crew blocker", part: 25, rule: "Present, or no unrestricted subsidiaries allowed = 100, missing = 0", read: d => (/^(no|false)$/i.test(String(first(d.row, "unrestricted_subsidiaries_allowed"))) ? { points: 100, say: "No unrestricted subsidiaries allowed" } : blocker(d.row, "j_crew_blocker", "J.Crew")) },
      { id: "chewy_blocker", name: "Chewy blocker", part: 25, rule: "Present = 100, partly present = 50, missing = 0", read: d => blocker(d.row, "chewy_blocker", "Chewy") },
      { id: "serta_blocker", name: "Serta blocker", part: 25, rule: "Present = 100, partly present = 50, missing = 0", read: d => blocker(d.row, "serta_blocker", "Serta") },
      { id: "most_favored_nation_spread", name: "MFN on new loans", part: 25, rule: "0.50% or tighter = 100, up to 1% = 60, missing = 0. Skipped if no loans can be added", read: d => { if (absent(d.row, "incremental_permitted")) return null; const n = number(d.row, "most_favored_nation_spread"); return n != null ? { points: n <= 0.5 ? 100 : 60, say: `MFN at ${trim0(n)}%` } : absent(d.row, "most_favored_nation_spread") ? { points: 0, say: "No MFN protection" } : null; } }
    ] },
    { id: "reporting", name: "Reporting", about: "How soon and how fully the borrower reports.", vars: [
      { id: "annual_financials_deadline", name: "Annual financials", part: 30, rule: "90 days = 100, 105 = 80, 120 = 60, longer = 40, none = 0", read: d => due(d.row, "annual_financials_deadline", "Annuals", [[90, 100], [105, 80], [120, 60], [Infinity, 40]]) },
      { id: "quarterly_financials_deadline", name: "Quarterly financials", part: 30, rule: "45 days = 100, 50 = 90, 60 = 70, longer = 40, none = 0", read: d => due(d.row, "quarterly_financials_deadline", "Quarterlies", [[45, 100], [50, 90], [60, 70], [Infinity, 40]]) },
      { id: "compliance_certificate", name: "Compliance certificate", part: 20, rule: "Required = 100, none = 0", read: d => yes(d.row, "compliance_certificate", "Compliance certificate required", "No compliance certificate") },
      { id: "inspection_rights", name: "Inspection rights", part: 20, rule: "Present = 100, none = 0", read: d => { const t = words1(d.row, "inspection_rights"); return /register shall be available/i.test(t) && !/propert|books/i.test(t) ? null : yes(d.row, "inspection_rights", "Lenders can inspect the books", "No inspection rights"); } }
    ] },
    { id: "control", name: "Control and voting", about: "What happens on a change of control, and who can change the deal.", vars: [
      { id: "change_of_control_result", name: "Change of control", part: 40, rule: "Default = 100, must repay = 90, other = 50, nothing = 0", read: d => { const t = String(first(d.row, "change_of_control_result")); return t ? (/default/i.test(t) ? { points: 100, say: "Change of control is a default" } : /prepay/i.test(t) ? { points: 90, say: "Change of control forces repayment" } : { points: 50, say: "Weaker change of control result" }) : absent(d.row, "change_of_control_result") ? { points: 0, say: "No change of control protection" } : null; } },
      { id: "pro_rata_sharing_vote", name: "Vote to change equal sharing", part: 35, rule: "Every affected lender = 100, majority = 30", read: d => { const t = words1(d.row, "pro_rata_sharing_vote"); return /\b(each|all|every)\b[^.]{0,40}lender/i.test(t) ? { points: 100, say: "Every affected lender must agree to change equal sharing" } : /required lenders|more than 50|majority/i.test(t) ? { points: 30, say: "A majority can change equal sharing" } : null; } },
      { id: "required_lenders", name: "Lenders needed to amend", part: 25, rule: "Two-thirds or more = 100, more than half = 70", read: d => { const n = number(d.row, "required_lenders"); return n == null ? null : { points: n >= 66 ? 100 : 70, say: n === 50 ? "More than 50% needed to amend" : `${trim0(n)}% needed to amend` }; } }
    ] }
  ];
  function blocker(row, id, name) { const t = words1(row, id); if (has(row, id)) return /no explicit|there is no exp|not present/i.test(t) ? { points: 0, say: `No ${name} blocker` } : /^\s*partial/i.test(t) ? { points: 50, say: `Partial ${name} blocker` } : { points: 100, say: `${name} blocker` }; return absent(row, id) ? { points: 0, say: `No ${name} blocker` } : null; }
  function due(row, id, name, table) { const n = number(row, id); return n != null ? { points: step(n, table), say: `${name} due in ${trim0(n)} days` } : absent(row, id) ? { points: 0, say: `No deadline found for ${name.toLowerCase()}` } : null; }
  function yes(row, id, good, bad) { return has(row, id) ? { points: 100, say: good } : absent(row, id) ? { points: 0, say: bad } : null; }

  /* The function. Category points never depend on the weights, or on any other deal. */
  function points(d) {
    return RULES.map(rule => {
      const why = rule.skip ? rule.skip(d) : ""; if (why) return { rule, points: null, why, vars: [] };
      const vars = rule.vars.map(v => { const got = v.read(d); return { v, ...(got || { points: null, say: "Not clear from the saved answers" }), check: Boolean(got) && CHECK.has((answerOf(d.row, v.id) || {}).status) }; }), used = vars.filter(x => x.points != null), known = used.reduce((n, x) => n + x.v.part, 0);
      return known < 40 ? { rule, points: null, why: "Not enough clear answers to score", vars } : { rule, points: used.reduce((n, x) => n + x.points * x.v.part, 0) / known, vars };
    });
  }
  const SUGGESTED = { maintenance: 80, collateral: 80, debt: 60, payments: 60, protections: 40, ebitda: 40, control: 20, reporting: 20 }; // 20, 20, 15, 15, 10, 10, 5 and 5%
  const STARTS = { suggested: () => ({ ...SUGGESTED }), equal: () => Object.fromEntries(RULES.map(r => [r.id, 50])) }; let weights = STARTS.suggested();
  try { const kept = JSON.parse(localStorage.getItem(SAVED)); if (kept && RULES.every(r => Number.isFinite(kept[r.id]) && kept[r.id] >= 0 && kept[r.id] <= 100)) weights = Object.fromEntries(RULES.map(r => [r.id, kept[r.id]])); } catch (error) { /* start with the suggested weights */ }
  function score(d) { const used = d.cats.filter(c => c.points != null && weights[c.rule.id] > 0), total = used.reduce((n, c) => n + weights[c.rule.id], 0); return total ? used.reduce((n, c) => n + c.points * weights[c.rule.id], 0) / total : null; }
  const LABELS = [[80, "Lender-protective", "good"], [65, "Balanced", "fair"], [50, "Loose", "loose"], [0, "Aggressive", "weak"]];
  const labelOf = s => LABELS.find(l => Math.round(s) >= l[0]);
  /* What moved the score most: the variables furthest above or below 60, by their share of it. */
  function drivers(d, most = 3) {
    const all = d.cats.filter(c => c.points != null && weights[c.rule.id] > 0).flatMap(c => c.vars.filter(x => x.points != null).map(x => ({ say: x.say, up: x.points >= 60, pull: (x.points - 60) * x.v.part * weights[c.rule.id] }))), seen = new Set();
    const take = list => list.filter(x => { const root = x.say.split(" ").slice(0, 3).join(" "); if (seen.has(root)) return false; seen.add(root); return true; });
    const low = take(all.filter(x => x.pull < 0).sort((a, b) => a.pull - b.pull)), high = take(all.filter(x => x.pull > 0).sort((a, b) => b.pull - a.pull)); const few = Math.floor(most / 3), many = most - few; return score(d) >= 65 ? [...high.slice(0, many), ...low.slice(0, few)] : [...low.slice(0, many), ...high.slice(0, few)];
  }
  const styleOf = d => (security(d.row).secured || (d.margin && d.margin.mid >= 3) ? "Leveraged style" : "Investment-grade style");

  /* ---------- the page ---------- */

  function shown() { return deals.filter(d => (!group || d.style === group) && (!words || d.name.toLowerCase().includes(words))).map(d => ({ d, s: score(d) })).sort((a, b) => (a.s == null) - (b.s == null) || (weakFirst ? a.s - b.s : b.s - a.s) || a.d.name.localeCompare(b.d.name)); }
  function drawWeights() {
    const total = RULES.reduce((n, r) => n + weights[r.id], 0);
    if (!$("weights").children.length) $("weights").innerHTML = RULES.map(r => `<label for="w-${r.id}"><span>${r.name}<output id="o-${r.id}"></output></span><input type="range" id="w-${r.id}" data-id="${r.id}" min="0" max="100" step="5"></label>`).join("");
    RULES.forEach(r => { $(`w-${r.id}`).value = weights[r.id]; $(`o-${r.id}`).textContent = total ? `${(weights[r.id] / total * 100).toFixed(1).replace(".0", "")}%` : "0%"; });
    const now = RULES.every(r => weights[r.id] === SUGGESTED[r.id]) ? "suggested" : total && new Set(Object.values(weights)).size === 1 ? "equal" : "";
    document.querySelectorAll("[data-start]").forEach(b => { b.classList.toggle("on", b.dataset.start === now); b.setAttribute("aria-pressed", b.dataset.start === now); });
    $("weightsSay").textContent = !total ? "Move at least one slider up to get a score." : now === "suggested" ? "Suggested weights: the most on what protects a lender when a deal goes bad. The shares always add up to 100%." : now === "equal" ? "All eight count the same. The shares always add up to 100%." : "Your own weights. The shares always add up to 100%.";
  }
  const badge = s => { const l = labelOf(s); return `<span class="badge ${l[2]}">${l[1]}</span>`; };
  function drawList() {
    const list = shown(), real = list.filter(x => x.s != null), styles = ["Leveraged style", "Investment-grade style"].filter(g => deals.some(d => d.style === g));
    $("group").innerHTML = `<option value="">All deals (${deals.length})</option>` + styles.map(g => `<option${g === group ? " selected" : ""} value="${g}">${g} (${deals.filter(d => d.style === g).length})</option>`).join("");
    const mean = real.length ? Math.round(real.reduce((n, x) => n + x.s, 0) / real.length) : null, sorted = [...real].sort((a, b) => a.s - b.s);
    $("stats").innerHTML = real.length ? `<span>Deals <b>${list.length}</b></span><span>Average <b>${mean}</b></span><span>Strongest <b>${Math.round(sorted[sorted.length - 1].s)}</b> ${esc(sorted[sorted.length - 1].d.short)}</span><span>Weakest <b>${Math.round(sorted[0].s)}</b> ${esc(sorted[0].d.short)}</span>` : "";
    $("list").innerHTML = list.map(({ d, s }, i) => `<li><button data-id="${esc(d.id)}" class="${d.id === picked ? "on" : ""}" aria-pressed="${d.id === picked}"><span class="rank">${i + 1}</span><span class="who"><b>${esc(d.short)}</b><span class="chips">${s == null ? "" : drivers(d).map(x => `<i class="${x.up ? "up" : "down"}">${esc(cut(x.say, 46))}</i>`).join("")}</span></span><span class="num"><strong>${s == null ? "–" : Math.round(s)}</strong>${s == null ? "" : badge(s)}</span></button></li>`).join("") || `<li class="desc">No deals match.</li>`;
    $("order").textContent = weakFirst ? "Weakest first" : "Strongest first"; $("listTitle").textContent = weakFirst ? "Ranked list (weakest → strongest)" : "Ranked list (strongest → weakest)"; $("listSay").textContent = `${list.length} ${list.length === 1 ? "deal" : "deals"}`;
  }
  /* One category's findings. The chosen category comes first; on a phone only that one shows. */
  function part(c, i) {
    const d = deals.find(x => x.id === picked);
    return `<section${i ? ' class="more"' : ""}><h4>${c.rule.name}<span>${c.points == null ? "Skip" : Math.round(c.points)}</span></h4><p class="desc">${esc(c.why ? `${c.why}. The other categories fill in for it.` : c.rule.about)}</p>${c.vars.map(x => `<div class="var"><div><b>${esc(x.say)}</b><small>${esc(x.v.name)}${x.check ? ` <em>Check this answer</em>` : ""}</small></div>${records(d.row, x.v.id).length ? `<button class="mini" data-clause="${esc(x.v.id)}">Clause</button>` : "<span></span>"}<strong>${x.points == null ? "–" : x.points}</strong><div class="clause" hidden></div></div>`).join("")}</section>`;
  }
  function drawDetail() {
    const d = deals.find(x => x.id === picked), box = $("detail"); if (!d) { box.dataset.id = ""; box.innerHTML = `<p class="desc">Pick a deal to see how its score is built.</p>`; return; }
    const s = score(d), url = links[d.row.file_name], sec = typeof url === "string" && url.startsWith("https://www.sec.gov/"), total = d.cats.filter(c => c.points != null).reduce((n, c) => n + weights[c.rule.id], 0), checks = d.cats.flatMap(c => c.vars).filter(x => x.check).length;
    const signed = String(first(d.row, "agreement_date") || d.row.tags.agreement_date || ""), facts = [d.size.text, d.margin && `${d.margin.text} margin`, /^\d{4}-\d{2}-\d{2}$/.test(signed) && `signed ${showDate(signed)}`, d.style].filter(Boolean);
    /* A new deal opens on the category that costs it the most points. */
    if (openFor !== d.id) { openFor = d.id; open = ([...d.cats].filter(c => c.points != null && weights[c.rule.id] > 0).sort((a, b) => (100 - b.points) * weights[b.rule.id] - (100 - a.points) * weights[a.rule.id])[0] || d.cats[0]).rule.id; }
    const c = d.cats.find(x => x.rule.id === open), at = $("found") ? $("found").scrollTop : 0, key = `${d.id}/${open}`, stay = box.dataset.key === key;
    box.dataset.key = key;
    box.innerHTML = `<div class="top"><div><h3>${esc(d.name)}</h3><p class="desc" style="margin:0">${esc(facts.join(" · "))} · <a class="link" target="_blank" rel="noopener" href="${esc(sec ? url : `https://drive.google.com/file/d/${encodeURIComponent(d.id)}/view`)}">Agreement ↗</a></p></div><div class="big"><strong>${s == null ? "–" : Math.round(s)}</strong>${s == null ? "" : badge(s)}</div></div>
      ${checks ? `<p class="note">${checks} ${checks === 1 ? "answer" : "answers"} behind this score ${checks === 1 ? "is" : "are"} marked for a check.</p>` : ""}
      <div class="tiles">${d.cats.map(x => { const w = total && x.points != null ? weights[x.rule.id] / total : 0; return `<button class="tile${x === c ? " on" : ""}" data-cat="${x.rule.id}" aria-pressed="${x === c}"><span>${x.rule.name}</span><strong>${x.points == null ? "Skip" : Math.round(x.points)}<small>${x.points == null ? "" : `adds ${(x.points * w).toFixed(1)}`}</small></strong><i class="track"><b style="width:${x.points ?? 0}%"></b></i></button>`; }).join("")}</div>
      ${s == null ? "" : `<h4>Top drivers</h4><div class="chips">${drivers(d, 5).map(x => `<i class="${x.up ? "up" : "down"}">${esc(cut(x.say, 70))}</i>`).join("")}</div>`}
      <div id="found" tabindex="0" role="region" aria-label="What Orion found">${[c, ...d.cats.filter(x => x !== c)].map(part).join("")}</div>`;
    if (stay) $("found").scrollTop = at;
  }
  async function clause(button) {
    const id = picked, box = button.parentElement.querySelector(".clause"), field = button.dataset.clause; if (!box.hidden) { box.hidden = true; return; } box.hidden = false; box.textContent = "Loading the clause…";
    try {
      if (!clauses.has(id)) { const res = await fetch(`${DATA}/${encodeURIComponent(id)}`, { credentials: "include", cache: "no-store" }); if (!res.ok) throw new Error(res.status); clauses.set(id, await res.json()); }
      const found = ((clauses.get(id).answers || {})[field] || {}).records || []; box.innerHTML = found.slice(0, 3).map(r => `<blockquote>${esc(cut(String(r.clause || r.summary || "No clause saved."), 700))}<small>${[r.section, r.page && `page ${r.page}`].filter(Boolean).map(esc).join(" · ")}</small></blockquote>`).join("") || "No clause saved for this one.";
    } catch (error) { console.error(error); box.textContent = "The clause could not be loaded. Please try again."; }
  }
  function drawRules() { $("rules").innerHTML = RULES.map(r => `<h4>${r.name}</h4><p class="desc">${r.about}</p><table><thead><tr><th scope="col">What it looks at</th><th scope="col">Share</th><th scope="col">Points</th></tr></thead><tbody>${r.vars.map(v => `<tr><td>${v.name}</td><td>${v.part}%</td><td>${v.rule}</td></tr>`).join("")}</tbody></table>`).join(""); }
  function draw() { drawWeights(); drawList(); drawDetail(); }

  function banner(text, bad) { $("banner").textContent = text; $("banner").className = "banner" + (bad ? " bad" : ""); }
  async function load(quiet) {
    if (busy) return; busy = true; $("refresh").disabled = true; if (!quiet) banner("Loading live data…");
    try {
      const res = await fetch(DATA, { credentials: "include", cache: "no-store" }); if (res.status === 401 || res.status === 403) { location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname)}`); return; } if (!res.ok) throw new Error(res.status);
      const text = await res.text();
      if (text !== raw) { raw = text; clauses.clear(); deals = (JSON.parse(text).agreements || []).map(row => { row.tags = row.tags || {}; const name = nameOf(row), d = { id: row.file_id, row, name, short: shortName(name), size: sizeOf(row), margin: marginOf(row) }; d.style = styleOf(d); d.cats = points(d); return d; }); if (!deals.some(d => d.id === picked)) picked = ((shown()[0] || {}).d || {}).id || ""; draw(); }
      banner(`Live data: ${deals.length} deals, checked at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
    } catch (error) { console.error(error); banner(deals.length ? "The database could not be reached just now. Showing the last data." : "The database could not be reached. Orion may be waking up; try Refresh in a moment.", true); }
    finally { busy = false; $("refresh").disabled = false; }
  }
  $("weights").addEventListener("input", e => { weights[e.target.dataset.id] = Number(e.target.value); try { localStorage.setItem(SAVED, JSON.stringify(weights)); } catch (error) { /* not needed */ } draw(); });
  document.querySelectorAll("[data-start]").forEach(b => b.addEventListener("click", () => { weights = STARTS[b.dataset.start](); try { localStorage.setItem(SAVED, JSON.stringify(weights)); } catch (error) { /* not needed */ } draw(); }));
  $("group").addEventListener("change", e => { group = e.target.value; drawList(); }); $("find").addEventListener("input", e => { words = e.target.value.trim().toLowerCase(); drawList(); });
  $("order").addEventListener("click", () => { weakFirst = !weakFirst; drawList(); }); $("refresh").addEventListener("click", () => load());
  $("list").addEventListener("click", e => { const b = e.target.closest("button[data-id]"); if (!b) return; picked = b.dataset.id; drawList(); drawDetail(); if (innerWidth < 1100) $("detailPanel").scrollIntoView({ block: "start", behavior: "smooth" }); });
  $("detail").addEventListener("click", e => { const t = e.target.closest("[data-cat]"); if (t) { open = t.dataset.cat; drawDetail(); document.querySelector(`#detail [data-cat="${open}"]`).focus(); return; } const b = e.target.closest("[data-clause]"); if (b) clause(b); });
  setInterval(() => { if (!document.hidden) load(true); }, 180000);
  fetch(LINKS, { credentials: "include" }).then(r => (r.ok ? r.json() : {})).then(found => { links = found || {}; drawDetail(); }).catch(() => {});
  drawRules(); drawWeights(); load();
})();
