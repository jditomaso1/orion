/* Companies: a deep dive into one agreement at a time, and the banks behind them. Reads the live database. */
(function () {
  "use strict";
  const API = "https://api.private-credit.ai", LINKS = "https://api.private-credit.ai/capmarkets/agreement-links", $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
  const STATES = /^(?:an? )?(?:[A-Z][a-z]+ ){1,2}(?:corporation|limited liability company|limited partnership|company)$/;
  const KEEP = new Set(["NNN", "REIT", "XPO", "SBA", "PVH", "LSI", "FTAI", "QVC", "CVR", "SL", "GE", "LP", "LLC", "USA", "US", "II", "III", "IV"]);
  function tidyName(text) {
    let name = String(text || "").replace(/\s*\((?:formerly|f\/k\/a)[^)]*\)/i, "").replace(/,?\s+as\s+(?:the\s+)?borrower.*$/i, "").trim();
    if (name === name.toUpperCase()) name = name.replace(/[A-Z][A-Z’']*/g, w => (KEEP.has(w) ? w : w[0] + w.slice(1).toLowerCase()));
    return name.replace(/\.com\b/i, ".com").replace(/\bFirstenergy\b/, "FirstEnergy").replace(/\bRidenow\b/, "RideNow").replace(/\bAdvansix\b/, "AdvanSix").replace(/[\s,.]+$/, "").replace(/\b(Inc|Corp|Co|Ltd|L\.P)$/, "$1.");
  }
  const fileTitle = row => String(row.file_name || "").replace(/(?:\.(?:pdf|htm|html))+$/i, "");
  function nameOf(row) { const saved = (row.tags || {}).company; return tidyName(saved && !STATES.test(saved) ? saved : fileTitle(row).split(" - ")[0] || row.file_id); }
  const ENDING = /,?\s+(?:Inc|Corp|Corporation|Company|LLC|L\.P|LP|Holdings?|Group|Operating|Operating Partnership|International|Industries|Technologies|Communications)\.?$/i;
  function shortName(name) { let out = name; while (ENDING.test(out) && out.replace(ENDING, "").length > 3) out = out.replace(ENDING, "").replace(/[\s,.]+$/, ""); return out; }
  const rec = (d, id) => (d.answers[id] || {}).records || [], none = (d, id) => ["not_in_the_agreement", "not_applicable"].includes((d.answers[id] || {}).status);
  const CHECK = new Set(["not_found", "conflicting", "needs_review", "failed"]);
  const trim = n => String(+Number(n).toFixed(2)), pct = n => `${trim(n)}%`, times = n => `${Number(n).toFixed(2)}x`;
  const SIGN = { USD: "$", EUR: "€", GBP: "£" }, code = v => String(v.currency || "USD").toUpperCase();
  const money = (n, c = "USD") => (SIGN[c] || c + " ") + (n >= 1e9 ? `${trim(n / 1e9)} billion` : n >= 1e6 ? `${trim(n / 1e6)} million` : Number(n).toLocaleString("en-US"));
  /* No saved total and several different loans: the size is unknown, not the size of the first loan. */
  const sizeOf = d => { for (const id of ["total_commitments", "tranche_amount"]) { const all = rec(d, id).filter(x => x.value && x.value.amount > 0); if (all.length) return new Set(all.map(x => `${x.value.amount} ${code(x.value)}`)).size > 1 && id === "tranche_amount" ? null : { n: Number(all[0].value.amount), c: code(all[0].value), upTo: /up to/i.test(all[0].summary || "") }; } return null; };
  const secured = d => /^secured/i.test(String((rec(d, "secured_or_unsecured")[0] || {}).value || ""));
  const fixed = d => { const m = /fixed rate: ([\d.]+)%/i.exec(JSON.stringify(rec(d, "benchmark"))); return m ? +m[1] : null; };
  const got = (n, r) => (n == null || !Number.isFinite(Number(n)) ? null : { n: Number(n), page: r && r.page });
  const share = id => d => { const s = sizeOf(d), r = s && rec(d, id).find(x => x.value && x.value.amount > 1000 && code(x.value) === s.c); return r ? { ...got(100 * r.value.amount / s.n, r), text: money(r.value.amount, s.c) } : null; };
  const present = id => d => { const r = rec(d, id)[0]; if (!r) return none(d, id) ? { n: 0 } : null; return r.value === false || /no explicit|there is no|not present/i.test(`${r.value ?? ""} ${r.summary ?? ""}`) ? { n: 0, page: r.page } : { n: 1, page: r.page }; };
  function margin(d) {
    const all = rec(d, "benchmark_margin").filter(r => !/base rate|\bABR\b|prime/i.test(r.item || "") || /SOFR|EURIBOR|benchmark/i.test(r.item || "")), r = all.find(x => typeof x.value === "number") || all[0]; if (!r) return null;
    if (typeof r.value === "number") return got(r.value, r);
    const m = /([\d.]+)% to ([\d.]+)%/.exec(String(r.value ?? r.summary)); return m ? got((+m[1] + +m[2]) / 2, r) : null;
  }

  /* One row per term. "up" means a higher number protects the lender more. The words are what the memo says. */
  const TERMS = [
    { id: "margin", field: "benchmark_margin", name: "Margin over SOFR", up: 1, read: margin, show: pct, low: "Pricing is thin", lender: "Ask for a higher margin", easy: "Ask for a lower margin" },
    { id: "floor", field: "benchmark_floor", name: "SOFR floor", up: 1, read: d => { const r = rec(d, "benchmark_floor").filter(x => typeof x.value === "number" && !/base rate|\bABR\b|alternate/i.test(x.item || ""))[0]; return got(r && r.value, r); }, show: pct, low: "The rate floor is low", lender: "Ask for a higher floor", easy: "Ask to lower or drop the floor" },
    { id: "leverage", field: "covenant_level", name: "Leverage covenant", note: "maximum", up: 0, read: d => { const r = rec(d, "covenant_level").find(x => typeof x.value === "number" && x.value > 1 && x.value < 15 && /leverage|debt to ebitda/i.test(x.item || "")); return got(r && r.value, r); }, show: times, low: "The leverage test is loose", lender: "Push for a tighter leverage test", easy: "Ask for more room on leverage" },
    { id: "covenants", field: "covenant_type", name: "Financial covenants", note: "how many", up: 1, read: d => { const r = rec(d, "covenant_type"); return r.length ? got(Math.min(3, new Set(r.map(x => x.item || x.value)).size), r[0]) : none(d, "covenant_type") ? { n: 0 } : null; }, show: n => (n >= 3 ? "3 or more" : n % 1 ? `${Math.floor(n)} to ${Math.ceil(n)}` : trim(n)), low: "There are few financial tests", lender: "Ask for a second financial covenant", easy: "Ask to drop one of the covenants" },
    { id: "addback", field: "addback_cap", name: "Add-back cap", note: "share of EBITDA", up: 0, read: d => { const r = rec(d, "addback_cap")[0]; return got(r && typeof r.value === "number" ? r.value : null, r); }, show: pct, low: "The borrower can add back a lot to EBITDA", lender: "Bring down the cap on EBITDA add-backs", easy: "Ask for a higher cap on add-backs" },
    { id: "incremental", field: "incremental_fixed_amount", name: "Room to add debt to this loan", note: "share of deal size", up: 0, read: share("incremental_fixed_amount"), show: pct, low: "A lot more debt can be added to this loan", lender: "Cut the room to add more debt", easy: "Ask for more room to add debt" },
    { id: "amort", field: "annual_amortization_rate", name: "Yearly amortization", up: 1, read: d => { const r = rec(d, "annual_amortization_rate").filter(x => typeof x.value === "number").sort((a, b) => b.value - a.value)[0], v = got(r && r.value, r), later = /at first, (then .+)$/.exec((r && r.summary) || ""); return v && later ? { ...v, text: later[1] } : v; }, show: pct, low: "Little is repaid before maturity", lender: "Ask for more yearly repayment", easy: "Ask for lower yearly repayment" },
    { id: "crossdefault", field: "cross_default_threshold", name: "Cross-default trigger", note: "share of deal size", up: 0, read: share("cross_default_threshold"), show: pct, low: "Trouble elsewhere has to be large before it counts here", lender: "Lower the cross-default trigger", easy: "Ask for a higher cross-default trigger" },
    { id: "annuals", field: "annual_financials_deadline", name: "Annual financials due", up: 0, read: d => { const r = rec(d, "annual_financials_deadline")[0]; return got(r && typeof r.value === "number" ? r.value : null, r); }, show: n => `${trim(n)} days`, low: "Annual financials arrive late", lender: "Ask for annual financials sooner", easy: "Ask for more time on annual financials" },
    { id: "mfn", field: "most_favored_nation_spread", name: "MFN on added loans", yes: 1, up: 1, read: present("most_favored_nation_spread"), low: "No MFN: later loans could be priced better than this one", lender: "Add MFN protection", easy: "Ask to remove the MFN" },
    { id: "jcrew", field: "j_crew_blocker", name: "J.Crew blocker", yes: 1, up: 1, read: present("j_crew_blocker"), low: "No J.Crew blocker: key assets could be moved out of reach", lender: "Add a J.Crew blocker", easy: "Ask to soften the J.Crew blocker" },
    { id: "chewy", field: "chewy_blocker", name: "Chewy blocker", yes: 1, up: 1, read: present("chewy_blocker"), low: "No Chewy blocker: a guarantor could be released by selling a small stake", lender: "Add a Chewy blocker", easy: "Ask to soften the Chewy blocker" },
    { id: "serta", field: "serta_blocker", name: "Serta blocker", yes: 1, up: 1, read: present("serta_blocker"), low: "No Serta blocker: other lenders could jump ahead", lender: "Add a Serta blocker", easy: "Ask to soften the Serta blocker" }
  ];
  const middle = list => { const s = [...list].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  let deal = null;
  function compare(t, comps) {
    const own = t.read(deal), rows = comps.map(d => ({ d, v: t.read(d) })).filter(x => x.v), n = rows.length, out = { t, own, rows, n };
    if (!own) return { ...out, verdict: none(deal, t.field) || (t.id === "leverage" && rec(deal, "covenant_type").length && !rec(deal, "covenant_type").some(r => /leverage/i.test(`${r.item} ${r.value}`))) ? "absent" : "unclear" };
    if (t.yes) { const have = rows.filter(x => x.v.n).length; out.have = have; if (n < 5) return { ...out, verdict: "few" }; return { ...out, verdict: own.n ? (have / n < 0.5 ? "tighter" : "line") : have / n >= 0.3 ? "looser" : "line", gap: Math.abs(own.n - have / n) }; }
    if (n < 5) return { ...out, verdict: "few", mid: n ? middle(rows.map(x => x.v.n)) : null };
    const beats = rows.filter(x => (t.up ? own.n > x.v.n : own.n < x.v.n) && Math.abs(own.n - x.v.n) > 1e-9).length, same = rows.filter(x => Math.abs(own.n - x.v.n) < 1e-9).length, place = (beats + same / 2) / n;
    const mid = middle(rows.map(x => x.v.n)); return { ...out, mid, beats, loses: n - beats - same, verdict: Math.abs(own.n - mid) < 1e-9 ? "line" : place >= 2 / 3 ? "tighter" : place <= 1 / 3 ? "looser" : "line", gap: Math.abs(place - 0.5) };
  }
  /* ---------- banks: one name for each, however the agreement writes it ---------- */
  const BANKS = [[/jp ?morgan/i, "JPMorgan"], [/bank of america|bofa|merrill/i, "Bank of America"], [/wells fargo|wf securities/i, "Wells Fargo"], [/citi(?:bank|group|corp)\b/i, "Citi"], [/pnc/i, "PNC"], [/u\.?s\.? bank/i, "U.S. Bank"], [/truist/i, "Truist"], [/mufg/i, "MUFG"], [/mizuho/i, "Mizuho"], [/goldman/i, "Goldman Sachs"], [/morgan stanley/i, "Morgan Stanley"], [/barclays/i, "Barclays"], [/royal bank of canada|rbc/i, "RBC"], [/bnp/i, "BNP Paribas"], [/toronto.dominion|\btd (?:bank|securities)/i, "TD"], [/hsbc/i, "HSBC"], [/keyb(?:ank|anc)/i, "KeyBank"], [/regions/i, "Regions"], [/fifth third/i, "Fifth Third"], [/sumitomo mitsui|smbc/i, "SMBC"], [/scotia/i, "Scotiabank"], [/citizens/i, "Citizens"], [/huntington/i, "Huntington"], [/capital one/i, "Capital One"], [/deutsche|\bdbny\b/i, "Deutsche Bank"], [/sixth street/i, "Sixth Street"], [/\beoc partners/i, "EOC Partners"], [/\bslr\b|crystal financial/i, "SLR Credit"], [/acquiom/i, "Acquiom"], [/seaport/i, "Seaport"], [/bank of montreal|\bbmo\b/i, "BMO"], [/cr[eé]dit agricole/i, "Crédit Agricole"], [/santander/i, "Santander"], [/bilbao|bbva/i, "BBVA"], [/bank of china/i, "Bank of China"], [/standard chartered/i, "Standard Chartered"], [/\bubs\b/i, "UBS"], [/imperial bank|cibc/i, "CIBC"], [/new york mellon/i, "BNY"], [/ing bank|ing capital/i, "ING"], [/cobank/i, "CoBank"], [/commerzbank/i, "Commerzbank"], [/soci[eé]t[eé] g[eé]n[eé]rale/i, "Société Générale"], [/fortress|drawbridge/i, "Fortress"], [/alter domus/i, "Alter Domus"], [/apollo/i, "Apollo"], [/first.citizens|silicon valley/i, "First Citizens"], [/m&t|manufacturers and traders/i, "M&T"], [/bank ozk/i, "Bank OZK"], [/northern trust/i, "Northern Trust"], [/rabobank/i, "Rabobank"], [/lloyds/i, "Lloyds"], [/natixis/i, "Natixis"], [/zions/i, "Zions"], [/flagstar/i, "Flagstar"], [/synovus/i, "Synovus"], [/first horizon/i, "First Horizon"], [/webster/i, "Webster"], [/intesa/i, "Intesa Sanpaolo"], [/agricultural bank of china/i, "Agricultural Bank of China"], [/nomura/i, "Nomura"], [/jefferies/i, "Jefferies"], [/exxon/i, "ExxonMobil"], [/state street/i, "State Street"], [/comerica/i, "Comerica"], [/associated bank/i, "Associated Bank"]];
  const NOT_A_NAME = /lenders? (?:party|signatory|listed|from time)|other lender|each lender|persons? listed|schedule|hereto|^lenders?$|institutions/i;
  function banksIn(text) { const t = String(text || ""), found = BANKS.filter(([re]) => re.test(t)).map(b => b[1]); return found.length ? found : []; }
  function banksOf(d) {
    const out = new Map(), add = (f, part) => (d.names[f] || []).forEach(text => { banksIn(text).forEach(b => { if (!out.has(b)) out.set(b, new Set()); out.get(b).add(part); }); });
    add("administrative_agent", "Agent"); add("lead_arrangers_and_bookrunners", "Arranger"); add("lenders", "Lender"); return out;
  }
  const others = d => { const known = new Set(); return (d.names.lenders || []).map(t => t.split(" | ")[0]).filter(t => t && t !== "null" && !NOT_A_NAME.test(t) && !banksIn(t).length && t.length < 80 && !known.has(t.toLowerCase()) && known.add(t.toLowerCase())); };

  let deals = [], banks = [], byBank = new Map(), groups = [], links = {}, busy = 0;
  const TABS = [["profile", "Profile"], ["overview", "Credit overview"], ["data", "Extracted data"], ["source", "Source & storage"]], full = new Map(), stored = new Map(), problems = new Map(), shownPieces = 40;
  let tab = "profile", hunt = "", view = "company", pick = "", bank = "", find = "", kind = "all", sort = "name", open = "";
  const sizeText = d => (d.size ? `${d.size.upTo ? "up to " : ""}${money(d.size.n, d.size.c)}` : "Size not stated");
  const marginText = d => (d.margin ? pct(d.margin.n) : fixed(d) ? `${pct(fixed(d))} fixed` : "–");
  const val = (d, f) => { const r = rec(d, f)[0]; return r ? r.value ?? r.summary ?? "" : ""; };
  const date = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || "")); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) : ""; };
  const sentence = (s, n) => esc(cut(String(s || ""), n));
  const clauseButton = (d, f, r) => (r && r.clause ? `<button class="mini" data-clause="${f}#${rec(d, f).indexOf(r)}" aria-expanded="${open === `${f}#${rec(d, f).indexOf(r)}`}">Clause</button>` : "");
  const clauseText = (d, f, r) => (r && open === `${f}#${rec(d, f).indexOf(r)}` ? `<blockquote>${esc(r.clause)}<small>${[r.section, r.page && `page ${r.page}`].filter(Boolean).map(esc).join(" · ")}</small></blockquote>` : "");
  const row = (d, name, text, f, r) => `<div class="line"><span>${name}</span><b>${text}</b>${clauseButton(d, f, r)}${clauseText(d, f, r)}</div>`;

  /* ---------- the left side ---------- */
  function drawList() {
    document.querySelectorAll("[data-view]").forEach(b => { b.classList.toggle("on", b.dataset.view === view); b.setAttribute("aria-pressed", b.dataset.view === view); }); $("companyTools").hidden = view !== "company"; $("find").placeholder = view === "company" ? "Find a company" : "Find a bank";
    const words = find.toLowerCase();
    if (view === "company") {
      const list = deals.filter(d => d.name.toLowerCase().includes(words) && (kind === "all" || (kind === "secured") === d.sec)).sort((a, b) => (sort === "size" ? ((b.size || {}).n || 0) - ((a.size || {}).n || 0) : sort === "margin" ? ((b.margin || {}).n ?? -1) - ((a.margin || {}).n ?? -1) : a.label.localeCompare(b.label)));
      $("count").textContent = `${list.length} ${list.length === 1 ? "company" : "companies"}`;
      $("list").innerHTML = list.map(d => `<li><button data-id="${d.id}" class="${d.id === pick ? "on" : ""}" aria-current="${d.id === pick}"><b>${esc(d.label)}</b><span>${sizeText(d)} · ${d.sec ? "secured" : "unsecured"}</span><em>${marginText(d)}</em></button></li>`).join("") || `<li class="none">Nothing matches.</li>`;
    } else {
      const list = banks.filter(b => b.name.toLowerCase().includes(words)); $("count").textContent = `${list.length} banks and lenders`;
      $("list").innerHTML = list.map(b => `<li><button data-bank="${esc(b.name)}" class="${b.name === bank ? "on" : ""}" aria-current="${b.name === bank}"><b>${esc(b.name)}</b><span>${b.agent ? `Agent on ${b.agent}` : "Lender or arranger"}</span><em>${b.list.length}</em></button></li>`).join("") || `<li class="none">Nothing matches.</li>`;
    }
  }

  /* ---------- a company ---------- */
  function closest(d) {
    return deals.filter(x => x !== d && x.size && d.size && x.size.c === d.size.c).map(x => ({ x, far: (x.sec === d.sec ? 0 : 3) + Math.abs(Math.log2(x.size.n / d.size.n)) + (x.margin && d.margin ? Math.abs(x.margin.n - d.margin.n) : 1) })).sort((a, b) => a.far - b.far).slice(0, 4).map(o => o.x);
  }
  function stands(d) {
    deal = d; const comps = deals.filter(x => x !== d && x.sec === d.sec), all = TERMS.map(t => compare(t, comps)).filter(x => ["looser", "tighter"].includes(x.verdict)).sort((a, b) => b.gap - a.gap);
    const say = x => (x.t.yes ? `${x.own.n ? "Has it" : "Not found"}; ${x.have} of ${x.n} peers have it` : `${x.t.show(x.own.n)}, against a typical ${x.t.show(x.mid)}`);
    return { n: comps.length, all: all.slice(0, 6).map(x => ({ name: x.t.name, verdict: x.verdict, text: say(x) })) };
  }
  function company(d) {
    const loans = [], seen = new Set(); rec(d, "tranche_amount").forEach(r => { if (!r.value || !(r.value.amount > 0) || /swing|letter|sublimit|each lender|bank,|n\.a\./i.test(r.item || "")) return; const name = String(r.item || ""), key = `${r.value.amount} ${/revolv/i.test(name) ? "r" : (/(?:term loan|tranche|term)\s+([a-d])\b/i.exec(name) || ["", ""])[1].toLowerCase() || "t"}`; if (seen.has(key)) return; seen.add(key); loans.push(r); });
    const cov = rec(d, "covenant_type"), level = c => rec(d, "covenant_level").find(l => String(l.item || "").toLowerCase() === String(c.item || "").toLowerCase()) || rec(d, "covenant_level").find(l => String(l.clause || "") && l.clause === c.clause) || (/net worth/i.test(`${c.item} ${c.value}`) && rec(d, "covenant_level").find(l => /net worth/i.test(l.item || ""))), way = c => { const w = rec(d, "direction").find(x => String(x.item || "").toLowerCase() === String(c.item || "").toLowerCase()); return w && /min/i.test(w.value) ? "At least" : w && /max/i.test(w.value) ? "No more than" : /coverage|liquidity|worth|availab/i.test(`${c.item} ${c.value}`) ? "At least" : "No more than"; };
    const levelText = c => { const l = level(c); if (!l || l.value == null) return l && l.summary ? cut(l.summary, 70) : "See clause"; if (typeof l.value !== "number") return cut(String(l.value), 60); return `${way(c)} ${l.value > 1000 ? money(l.value) : l.value <= 1 || /capital ratio/i.test(c.item || "") ? pct(l.value * 100) : times(l.value)}`; };
    const yes = (f, name) => { const r = rec(d, f)[0], has = r && r.value !== false && !/no explicit|there is no|not present/i.test(`${r.value ?? ""} ${r.summary ?? ""}`); return `<div class="line"><span>${name}</span><b class="${has ? "yes" : "no"}">${has ? (f === "most_favored_nation_spread" && typeof r.value === "number" ? `Yes, ${pct(r.value)}` : "Yes") : "Not found"}</b>${has ? clauseButton(d, f, r) + clauseText(d, f, r) : ""}</div>`; };
    const days = f => { const r = rec(d, f)[0]; return row(d, f[0] === "a" ? "Annual financials" : "Quarterly financials", r && typeof r.value === "number" ? `Within ${trim(r.value)} days` : "Not found", f, r); };
    const use = rec(d, "use_of_proceeds")[0], col = rec(d, "collateral_description")[0], s = stands(d), xd = rec(d, "cross_default_threshold")[0], inc = rec(d, "incremental_fixed_amount")[0], am = rec(d, "annual_amortization_rate").filter(r => typeof r.value === "number").sort((a, b) => b.value - a.value)[0], floor = rec(d, "benchmark_floor").find(r => typeof r.value === "number"), fee = rec(d, "commitment_or_facility_fee_rate").find(r => typeof r.value === "number"), ten = rec(d, "tenor").filter(r => typeof r.value === "number").sort((a, b) => b.value - a.value)[0], mr = rec(d, "benchmark_margin").find(r => typeof r.value === "number") || rec(d, "benchmark_margin")[0];
    const names = [...d.banks].sort((a, b) => (b[1].has("Agent") - a[1].has("Agent")) || (b[1].has("Arranger") - a[1].has("Arranger")) || byBank.get(b[0]).length - byBank.get(a[0]).length), rest = others(d);
    $("detail").innerHTML = `
      <section class="panel"><div class="top"><div class="mark" aria-hidden="true">${esc(d.label[0])}</div><div class="who"><h2 id="title" tabindex="-1">${esc(d.name)}</h2><p>${[sizeText(d), d.sec ? "secured" : "unsecured", date(val(d, "agreement_date")) && `dated ${date(val(d, "agreement_date"))}`].filter(Boolean).join(" · ")}</p></div><div class="row"><a class="btn" href="${esc(d.link)}"${d.link ? "" : " hidden"} target="_blank" rel="noopener">Agreement ↗</a></div></div>
        <div class="tabs" role="tablist" aria-label="About this company">${TABS.map(([k, n]) => `<button role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${tab === k}" tabindex="${tab === k ? 0 : -1}">${n}</button>`).join("")}</div></section>
      <div role="tabpanel" aria-labelledby="tab-${tab}">${!full.has(d.id) ? `<section class="panel"><p class="desc" role="status">${problems.has(d.id) ? `${esc(problems.get(d.id))} <button class="mini" data-retry>Try again</button>` : "Opening the agreement…"}</p></section>` : tab === "overview" ? overview(d) : tab === "data" ? allData(d) : tab === "source" ? source(d) : `
      <section class="panel">${use ? `<p class="why"><b>What the money is for.</b> ${sentence(typeof use.value === "string" && use.value.length > 40 ? use.value : use.summary || use.value, 240)}</p>` : ""}
        <div class="glance">${[["Margin over SOFR", marginText(d)], ["SOFR floor", floor ? pct(floor.value) : "–"], ["Term", ten ? `${trim(ten.value)} years` : "–"], ["Covenants", cov.length || "None"]].map(([k, v]) => `<div><strong>${v}</strong><span>${k}</span></div>`).join("")}</div></section>
      <div class="two">
        <section class="panel"><h3>The loan</h3>${loans.map(r => row(d, sentence(r.item || "Loan", 46), money(r.value.amount, code(r.value)), "tranche_amount", r)).join("") || `<p class="desc">No loan sizes found.</p>`}
          ${row(d, "Margin over SOFR", marginText(d), "benchmark_margin", mr)}${fee ? row(d, "Unused or facility fee", pct(fee.value), "commitment_or_facility_fee_rate", fee) : ""}${row(d, "Yearly repayment", am ? (am.value ? pct(am.value) + (/at first, (then .+)$/.test(am.summary || "") ? `, ${/at first, (then .+)$/.exec(am.summary)[1]}` : "") : "None before maturity") : "Not found", "annual_amortization_rate", am)}${row(d, "Matures", date(val(d, "maturity_date")) || sentence(val(d, "maturity_date"), 90) || "Not found", "maturity_date", rec(d, "maturity_date")[0])}${col && d.sec ? row(d, "Collateral", sentence(col.summary || col.value, 130), "collateral_description", col) : ""}</section>
        <section class="panel"><h3>Financial covenants</h3>${cov.map(c => row(d, sentence(c.item || c.value, 60), esc(levelText(c)), "covenant_type", c)).join("") || `<p class="desc">None found.</p>`}
          <h3 class="next">Limits and reporting</h3>${row(d, "Cross-default", xd && xd.value && xd.value.amount ? `Above ${money(xd.value.amount, code(xd.value))}` : "Not found", "cross_default_threshold", xd)}${row(d, "Room to add debt", inc && inc.value && inc.value.amount ? money(inc.value.amount, code(inc.value)) : inc ? sentence((inc.value || {}).grower || inc.summary, 60) : "None found", "incremental_fixed_amount", inc)}${days("annual_financials_deadline")}${days("quarterly_financials_deadline")}</section>
        <section class="panel"><h3>Lender protections</h3>${yes("most_favored_nation_spread", "MFN on added loans")}${yes("j_crew_blocker", "J.Crew blocker")}${yes("chewy_blocker", "Chewy blocker")}${yes("serta_blocker", "Serta blocker")}${yes("call_protection", "Call protection")}${d.sec ? "" : `<p class="desc small">These are rarely used in unsecured loans.</p>`}</section>
        <section class="panel"><h3>Where it stands out</h3><p class="desc small">Against ${s.n} other ${d.sec ? "secured" : "unsecured"} deals in Orion.</p>${s.all.map(x => `<div class="line stand"><span>${esc(x.name)}<small>${esc(x.text)}</small></span><i class="badge ${x.verdict === "looser" ? "loose" : "good"}">${x.verdict === "looser" ? "Looser" : "Tighter"}</i></div>`).join("") || `<p class="desc">In line on every term compared.</p>`}</section>
      </div>
      <section class="panel"><h3>Who is on the deal</h3><p class="desc small">Select a bank to see its other deals.</p><div class="chips">${names.map(([b, parts]) => `<button class="chip${parts.has("Agent") ? " lead" : ""}" data-bank="${esc(b)}"><b>${esc(b)}</b><span>${[...parts].join(", ").toLowerCase()} · ${byBank.get(b).length} ${byBank.get(b).length === 1 ? "deal" : "deals"}</span></button>`).join("") || `<p class="desc">No bank names found.</p>`}</div>${rest.length ? `<p class="desc small rest">Also named: ${esc(rest.slice(0, 14).map(t => (t === t.toUpperCase() ? tidyName(t) : t)).join("; "))}${rest.length > 14 ? `; and ${rest.length - 14} more` : ""}</p>` : ""}</section>
      <section class="panel"><h3>Most similar deals</h3><p class="desc small">Closest in security, size and pricing.</p><div class="chips">${closest(d).map(x => `<button class="chip" data-id="${x.id}"><b>${esc(x.label)}</b><span>${sizeText(x)} · ${marginText(x)}</span></button>`).join("")}</div><h3 class="next">See this company in</h3><div class="row"><a class="btn" href="/capmarkets/deal-dna/deal-dna.html?deal=${encodeURIComponent(d.id)}">Deal DNA</a><a class="btn" href="/capmarkets/x-ray/x-ray.html?deal=${encodeURIComponent(d.id)}">X-Ray</a></div></section>`}</div>`;
  }

  /* ---------- the detail behind the profile ---------- */
  const info = f => { for (const [, list] of groups) { const x = list.find(y => y[0] === f); if (x) return x; } return [f, f, "text", null]; };
  function plain(v, type) {
    if (v === true || v === false) return v ? "Yes" : "No"; if (v == null) return "";
    if (Array.isArray(v)) return v.map(x => plain(x, type)).join(", ");
    if (typeof v === "object") return v.amount > 0 ? `${v.greater_of ? "Greater of " : ""}${money(v.amount, code(v))}${v.grower ? ` ${v.greater_of ? "and" : "or"} ${v.grower}` : ""}` : v.grower || Object.entries(v).filter(([, x]) => x != null && typeof x !== "object").map(([n, x]) => `${n}: ${x}`).join(", ");
    if (typeof v === "number") return type === "percent" ? pct(v) : type === "ratio" ? (v > 1000 ? money(v) : v <= 1 ? pct(v * 100) : times(v)) : trim(v);
    if (/^\s*[[{]/.test(v)) { try { const x = JSON.parse(v); return (Array.isArray(x) ? x : [x]).map(y => Object.entries(y).map(([n, z]) => `${n} ${z}`).join(", ")).join("; "); } catch (error) { return String(v).replace(/[[\]{}"]/g, ""); } }
    return date(v) || String(v);
  }
  const STATUS = { not_in_the_agreement: "Not in the agreement", not_applicable: "Does not apply", not_found: "Not found", referenced_but_not_filed: "Mentioned, but not filed", conflicting: "Two answers disagree", needs_review: "Needs review" };
  const items = (d, f) => { const a = d.answers[f], x = info(f); return ((a && a.records) || []).map(r => { const v = r.value ?? r.summary ?? ""; return { item: typeof r.item === "string" ? r.item : "", text: plain(v, x[2]) + (typeof v === "number" && x[3] ? ` ${x[3]}` : ""), page: r.page, r }; }).filter(y => y.text); };
  const OVERVIEW = [["Deal", ["borrower", "deal_title", "facility_type", "total_commitments", "use_of_proceeds", "agreement_date", "closing_date", "maturity_date"]], ["Pricing and fees", ["benchmark", "benchmark_margin", "base_rate_margin", "benchmark_floor", "pricing_grid_basis", "opening_grid_level", "commitment_or_facility_fee_rate", "default_interest_rate"]], ["Repayment", ["amortization_schedule", "optional_prepayment", "call_protection", "order_of_prepayments"]], ["Covenants", ["covenant_type", "covenant_level", "test_frequency", "covenant_step_downs", "acquisition_holiday", "equity_cure_right"]], ["Limits", ["general_debt_basket", "general_lien_basket", "restricted_payments_covenant", "general_investment_basket", "incremental_fixed_amount", "asset_sale_conditions"]], ["Security and guarantees", ["secured_or_unsecured", "lien_ranking", "collateral_description", "guarantors", "guarantee_structure"]], ["Defaults and control", ["cross_default_threshold", "judgment_default_threshold", "change_of_control_result", "required_lenders", "borrower_consent_to_assignment"]], ["Reporting and law", ["annual_financials_deadline", "quarterly_financials_deadline", "compliance_certificate", "governing_law"]]];
  function overview(d) {
    return `<section class="panel">${OVERVIEW.map(([name, list]) => { const cards = list.map(f => { const x = items(d, f); if (!x.length) return ""; return `<div class="card"><span>${esc(info(f)[1])}</span><p>${x.slice(0, 3).map(y => `${y.item && x.length > 1 && !y.text.toLowerCase().includes(y.item.toLowerCase()) ? `<i>${esc(y.item)}:</i> ` : ""}${esc(cut(y.text, 170))}`).join("<br>")}</p>${x[0].page ? `<small>Page ${x[0].page}</small>` : ""}</div>`; }).join(""); return cards ? `<h3 class="next">${name}</h3><div class="cards">${cards}</div>` : ""; }).join("")}</section>`;
  }
  /* Extracted data and Source & storage hold everything Orion saved. Long parts are folded, never dropped. */
  const folded = new Map(), unfolded = new Set(), LONG = 420, FEW = 6; let everything = false;
  const has = key => everything !== unfolded.has(key), toggle = (key, on, off, what) => `<button class="mini" data-fold="${esc(key)}" aria-expanded="${has(key)}"${what ? ` aria-label="${esc(`${has(key) ? off : on}: ${what}`)}"` : ""}>${has(key) ? off : on}</button>`;
  const fact = (name, text) => (text ? `<div><dt>${name}</dt><dd>${text}</dd></div>` : "");
  const SURE = { high: "High", medium: "Medium", low: "Low" }, words1 = f => String(f).replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
  const label = f => { const x = info(f); return x[1] === f ? words1(f) : x[1]; };
  const whole = v => (v && typeof v === "object" ? Object.entries(v).filter(([, x]) => x != null && x !== false).map(([k, x]) => `${words1(k)}: ${typeof x === "object" ? JSON.stringify(x) : x === true ? "yes" : typeof x === "number" ? x.toLocaleString() : x}`).join(" · ") : "");
  const both = (o, type) => [...new Set([plain(o.value, type), String(o.summary || "")].filter(Boolean))].join(" · ") || "No text saved";
  function details(y, type) {
    const r = y.r, checked = [r.exact_quote === true ? "The quote matches the agreement word for word" : r.exact_quote === false ? "The quote is close to the agreement’s wording, but not word for word" : "", r.checked === true ? "passed the final check" : r.checked === false ? "did not go through the final check" : "", r.calculated ? "worked out by Orion from other figures" : ""].filter(Boolean).join("; ");
    return `<div class="full">${r.clause ? `<blockquote>${esc(r.clause)}</blockquote>` : ""}<dl>${fact("Where", [r.section, r.page && `page ${r.page}`].filter(Boolean).map(esc).join(" · "))}${fact("Short version", r.summary && String(r.summary) !== y.text ? esc(r.summary) : "")}${fact("Figures saved", esc(whole(r.value)))}${fact("How it was checked", esc(checked))}${fact("Confidence", SURE[r.confidence] || "")}${fact("Note", r.status && r.status !== "found" ? STATUS[r.status] || esc(words1(r.status)) : "")}</dl>${(r.alternatives || []).length ? `<p class="also"><b>Other ${r.alternatives.length === 1 ? "reading" : "readings"} found</b></p>${r.alternatives.map(o => `<div class="other"><p>${esc(both(o, type))}</p>${o.clause ? `<blockquote>${esc(o.clause)}<small>${[o.section, o.page && `page ${o.page}`].filter(Boolean).map(esc).join(" · ")}</small></blockquote>` : ""}</div>`).join("")}` : ""}</div>`;
  }
  function question(d, f, name, words) {
    const a = d.answers[f], x = info(f), list = (a.records || []).map((r, n) => { const y = items(d, f).find(z => z.r === r); return y ? { ...y, n } : { item: typeof r.item === "string" ? r.item : "", text: r.clause ? "See the wording" : "No text saved", page: r.page, r, n }; });
    const seen = `${name} ${list.map(y => `${y.item} ${y.text}`).join(" ")}`.toLowerCase(), wording = list.map(y => `${y.r.clause || ""} ${y.r.summary || ""} ${y.r.section || ""}`).join(" ").toLowerCase(), only = words && !seen.includes(words);
    if (words && only && !wording.includes(words)) return "";
    const key = `q:${f}`, hits = words ? list.filter(y => `${y.item} ${y.text} ${y.r.clause || ""}`.toLowerCase().includes(words)) : [], some = hits.length && list.length > FEW ? hits : list, shown = has(key) ? list : some.slice(0, FEW), hidden = list.length - shown.length;
    const rows = shown.map(y => { const id = `a:${f}#${y.n}`, long = y.text.length > LONG && !has(id); return `<div class="ans"><span>${y.item && list.length > 1 ? `<i>${esc(y.item)}:</i> ` : ""}${esc(long ? cut(y.text, LONG) : y.text)}</span>${toggle(id, "Details", "Hide", name)}</div>${has(id) ? details(y, x[2]) : ""}`; }).join("");
    const unproven = a.unproven || [], u = `u:${f}`;
    return `<tr><th scope="row">${esc(name)}</th><td>${rows || `<span class="mute">${STATUS[a.status] || esc(words1(a.status || "Not found"))}</span>`}${a.reason ? `<div class="mute">${esc(a.reason)}</div>` : ""}${only ? `<div class="mute">Your words are in the agreement’s wording. Open Details to see them.</div>` : ""}${hidden > 0 || (list.length > FEW && has(key)) ? `<div>${toggle(key, `Show all ${list.length}`, "Show fewer", name)}</div>` : ""}${list.length && ["conflicting", "needs_review", "referenced_but_not_filed"].includes(a.status) ? `<div class="flag">${STATUS[a.status]}</div>` : ""}${unproven.length ? `<div class="rest">${toggle(u, `${unproven.length} unproven ${unproven.length === 1 ? "answer" : "answers"}`, "Hide unproven", name)}</div>${has(u) ? `<div class="full"><p class="mute">The AI gave ${unproven.length === 1 ? "this answer" : "these answers"}, but Orion could not match the quote to the agreement, so it is not used.</p>${unproven.map(o => `<p>${esc(both(o, x[2]))}</p>${o.clause ? `<blockquote>${esc(o.clause)}</blockquote>` : ""}`).join("")}</div>` : ""}` : ""}</td><td data-name="Page ">${[...new Set(list.map(y => y.page).filter(Boolean))].slice(0, has(key) ? 99 : 3).join(", ")}</td></tr>`;
  }
  const allButton = () => `<button class="btn" data-everything aria-pressed="${everything}">${everything ? "Fold it back up" : "Open everything"}</button>`;
  function allData(d) {
    const words = hunt.toLowerCase(), listed = groups.map(([name, list]) => [name, list.filter(([f]) => d.answers[f])]), known = new Set(groups.flatMap(g => g[1].map(x => x[0]))), extra = Object.keys(d.answers).filter(f => !known.has(f)); if (extra.length) listed.push(["Other", extra.map(f => [f, words1(f)])]);
    const all = Object.values(d.answers), found = all.filter(a => (a.records || []).length).length, total = all.reduce((n, a) => n + (a.records || []).length, 0);
    const body = listed.map(([name, list], n) => {
      const rows = list.map(([f, label]) => question(d, f, label, words)).filter(Boolean); if (!rows.length) return "";
      const isOpen = words || everything ? true : folded.has(name) ? folded.get(name) : n === 0;
      return `<details data-topic="${esc(name)}"${isOpen ? " open" : ""}><summary><b>${esc(name)}</b><span>${words ? `${rows.length} ${rows.length === 1 ? "match" : "matches"}` : `${list.filter(([f]) => rec(d, f).length).length} of ${list.length} answered`}</span></summary><div class="table"><table><thead><tr><th scope="col">Question</th><th scope="col">Answer</th><th scope="col">Page</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></details>`;
    }).join("");
    return `<section class="panel"><div class="databar"><p class="desc"><b>${found} of ${all.length}</b> questions have an answer, with <b>${total.toLocaleString()}</b> answers in all. Press Details on any answer for the full wording, the section, and how it was checked.</p><div class="row"><input id="hunt" type="search" placeholder="Search answers and wording" aria-label="Search answers and wording" value="${esc(hunt)}">${allButton()}</div></div>${body || `<p class="desc">Nothing matches.</p>`}</section>`;
  }
  let pieces = shownPieces, pieceWords = "";
  const KINDS = { section: "Section", definition: "Definition", contents: "Table of contents", other: "Other" }, WHY = { "not a real answer": "Not a real answer", "final check: wrong": "Failed the final check", "final check: absent": "Final check could not find it in the agreement", "quoted clause is not in the document": "The quote is not in the agreement" };
  const TAGS = [["company", "Company"], ["document_type", "Document type"], ["deal_types", "Deal types"], ["agreement_date", "Agreement date"], ["maturity_date", "Maturity date"], ["maturity_formula", "Maturity"], ["total_commitments", "Total commitments"], ["currency", "Currency"], ["administrative_agent", "Administrative agent"], ["governing_law", "Governing law"]];
  function source(d) {
    const s = stored.get(d.id); if (!s) { loadSource(d); return `<section class="panel"><p class="desc" role="status">${problems.has(`${d.id}#source`) ? `${esc(problems.get(`${d.id}#source`))} <button class="mini" data-retry>Try again</button>` : "Loading the stored chunks…"}</p></section>`; }
    const c = s.counts || {}, when = s.created_at ? new Date(s.created_at).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Not recorded", line = (n, v, mono) => `<div class="line plainline"><span>${n}</span><b${mono ? ' class="codeline"' : ""}>${esc(v)}</b></div>`, num = v => (v == null ? "–" : Number(v).toLocaleString());
    const words = pieceWords.toLowerCase(), list = s.chunks.filter(k => !words || `${k.heading} ${k.text} ${(k.tags || []).join(" ")}`.toLowerCase().includes(words)), most = everything ? list.length : pieces, t = s.tags || {}, tag = (k, v) => (k === "total_commitments" && typeof v === "number" ? money(v, t.currency || "USD") : Array.isArray(v) ? v.join(", ") : date(v) || String(v)), known = new Set(TAGS.map(x => x[0]));
    const labels = [...TAGS, ...Object.keys(t).filter(k => !known.has(k)).map(k => [k, words1(k)])].filter(([k]) => t[k] != null && t[k] !== "" && String(t[k])).map(([k, n]) => line(n, tag(k, t[k]))).join("");
    const rejected = s.rejected || [], reasons = [...new Set(rejected.map(x => x.why))];
    const chunk = k => { const id = `c:${k.id}`, on = has(id), flat = k.text.replace(/\s+/g, " ").trim(), at = words ? flat.toLowerCase().indexOf(words) : -1, from = at > 200 ? at - 80 : 0, short = `${from ? "…" : ""}${cut(flat.slice(from), 240)}`;
      return `<tr><th scope="row">${esc(k.heading || "Untitled")}<div class="mute">Chunk ${k.id}</div></th><td>${on ? `<div class="chunk">${esc(k.text)}</div><dl>${fact("Kind", esc(KINDS[k.kind] || words1(k.kind || "")))}${fact("Main topic", esc(k.topic || ""))}${fact("Pages", esc(k.page_end && k.page_end !== k.page ? `${k.page} to ${k.page_end}` : k.page ?? ""))}${fact("Length", `${num(k.text.length)} characters`)}${fact("Has a vector", k.embedded ? "Yes" : "No")}${fact("Answers these questions", esc((k.answers || []).map(label).join(", ")))}</dl>` : esc(short)}<div>${toggle(id, "Read it all", "Fold", k.heading || "chunk")}</div></td><td>${(k.tags || []).map(x => `<span class="topic">${esc(/_/.test(x) ? label(x) : x)}</span>`).join(" ")}</td><td data-name="Page ">${esc(k.page ?? "")}</td></tr>`; };
    return `<section class="panel"><div class="databar"><h3>How this page was made</h3>${allButton()}</div><div class="glance">${[[c.pages, "Pages read"], [s.chunks.length, "Chunks stored"], [s.embedded, "Chunks with a vector"], [c.ai_calls, "AI requests sent"]].map(([v, k]) => `<div><strong>${num(v)}</strong><span>${k}</span></div>`).join("")}</div><div class="rest">${line("Document", s.file_name || "Not recorded")}${line("Read on", when)}${line("Question set", `Version ${s.template_version}`)}${line("File ID", s.file_id, 1)}${line("Vector ID", s.vector_id || "None", 1)}${line("Vector size", s.dimensions ? `${num(s.dimensions)} numbers for each chunk` : "None")}${c.second_look_calls != null ? line("Second-look requests", num(c.second_look_calls)) : ""}${c.check_calls != null ? line("Final-check requests", num(c.check_calls)) : ""}${c.characters_sent != null ? line("Text sent to the AI", `${num(c.characters_sent)} characters`) : ""}</div></section>
      ${labels ? `<section class="panel"><h3>Labels on this deal</h3><p class="desc small">Saved with every chunk, so Orion can filter by them.</p><div class="rest">${labels}</div></section>` : ""}
      <section class="panel"><div class="databar"><h3>Stored chunks</h3><input id="hunt" type="search" placeholder="Search the full text" aria-label="Search the full text" value="${esc(pieceWords)}"></div><p class="desc small">The full agreement, cut into chunks by section and definition so Orion can find the right wording. Showing ${num(Math.min(most, list.length))} of ${num(list.length)}.</p><div class="table"><table><thead><tr><th scope="col">Section</th><th scope="col">Text</th><th scope="col">Topics</th><th scope="col">Page</th></tr></thead><tbody>${list.slice(0, most).map(chunk).join("")}</tbody></table></div>${list.length > most ? `<div class="row rest"><button class="btn" data-morepieces="100">Show 100 more</button><button class="btn" data-morepieces="100000">List all ${num(list.length)}</button></div>` : ""}</section>
      <section class="panel"><details data-topic="thrown-out"${everything || folded.get("thrown-out") ? " open" : ""}><summary><b>Answers Orion threw out</b><span>${num(rejected.length)}</span></summary><p class="desc small">The AI suggested these, but they failed Orion’s checks. They are not used anywhere. ${reasons.map(w => `${WHY[w] || esc(words1(w))}: ${rejected.filter(x => x.why === w).length}`).join(". ")}${reasons.length ? "." : ""}</p><div class="table"><table><thead><tr><th scope="col">Question</th><th scope="col">What the AI said</th><th scope="col">Why it was thrown out</th></tr></thead><tbody>${rejected.map(x => `<tr><th scope="row">${esc(label(x.field_id))}</th><td>${esc(plain(x.value, info(x.field_id)[2])) || `<span class="mute">Nothing</span>`}${x.clause ? `<blockquote>${esc(x.clause)}</blockquote>` : ""}</td><td>${WHY[x.why] || esc(words1(x.why || ""))}${x.note ? `<div class="mute">${esc(x.note)}</div>` : ""}</td></tr>`).join("")}</tbody></table></div></details></section>`;
  }

  /* ---------- a bank ---------- */
  function bankPage(b) {
    const usd = b.list.filter(x => x.d.size && x.d.size.c === "USD"), total = usd.reduce((n, x) => n + x.d.size.n, 0), ms = b.list.map(x => x.d.margin).filter(Boolean).map(m => m.n), partners = new Map(); b.list.forEach(x => x.d.banks.forEach((_, o) => { if (o !== b.name) partners.set(o, (partners.get(o) || 0) + 1); }));
    $("detail").innerHTML = `
      <section class="panel"><div class="top"><div class="mark" aria-hidden="true">${esc(b.name[0])}</div><div class="who"><h2 id="title" tabindex="-1">${esc(b.name)}</h2><p>Named on ${b.list.length} of ${deals.length} deals in Orion</p></div></div>
        <div class="glance">${[["Deals as agent", b.agent], ["Size of those deals, in total", total ? money(total) : "–"], ["Secured deals", b.list.filter(x => x.d.sec).length], ["Typical margin", ms.length ? pct(middle(ms)) : "–"]].map(([k, v]) => `<div><strong>${v}</strong><span>${k}</span></div>`).join("")}</div><p class="desc small rest">The total is the full size of every deal it is on, not how much this bank lent. Most agreements leave each bank’s share in a schedule that is not filed.</p></section>
      <section class="panel"><h3>Its deals</h3><div class="table"><div class="trow head"><span>Company</span><span>Part</span><span>Size</span><span>Margin</span><span>Security</span></div>${b.list.slice().sort((x, y) => ((y.d.size || {}).n || 0) - ((x.d.size || {}).n || 0)).map(x => `<button class="trow" data-id="${x.d.id}"><b>${esc(x.d.label)}</b><span>${[...x.parts].join(", ")}</span><span>${sizeText(x.d)}</span><span>${marginText(x.d)}</span><span>${x.d.sec ? "Secured" : "Unsecured"}</span></button>`).join("")}</div></section>
      <section class="panel"><h3>Banks it appears with most</h3><div class="chips">${[...partners].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([o, n]) => `<button class="chip" data-bank="${esc(o)}"><b>${esc(o)}</b><span>${n} ${n === 1 ? "deal" : "deals"} together</span></button>`).join("")}</div></section>`;
  }
  function draw(focus) { drawList(); if (!deals.length) return; if (view === "bank") bankPage(byBank.has(bank) ? banks.find(b => b.name === bank) : banks[0]); else { const d = deals.find(x => x.id === pick); company(d); openDeal(d); } if (focus) { $("title").focus({ preventScroll: true }); const top = $("detail").getBoundingClientRect().top; if (innerWidth < 1000 || top < 0) $("detail").scrollIntoView({ block: "start" }); const on = document.querySelector("#list .on"); if (on) { const l = $("list"); if (on.offsetTop < l.scrollTop || on.offsetTop + 50 > l.scrollTop + l.clientHeight) l.scrollTop = on.offsetTop - 80; } } }
  document.addEventListener("click", e => {
    const tb = e.target.closest("[data-tab]"); if (tb) { tab = tb.dataset.tab; hunt = ""; pieceWords = ""; open = ""; const y = scrollY; draw(); $(`tab-${tab}`).focus({ preventScroll: true }); scrollTo(0, y); return; }
    if (e.target.closest("[data-retry]")) { problems.clear(); return draw(); }
    const more = e.target.closest("[data-morepieces]"); if (more) { pieces += +more.dataset.morepieces; const y = scrollY; draw(); return scrollTo(0, y); }
    const fold = e.target.closest("[data-fold]"); if (fold) {
      const key = fold.dataset.fold; unfolded.has(key) ? unfolded.delete(key) : unfolded.add(key); const y = scrollY; draw(); scrollTo(0, y); const again = document.querySelector(`[data-fold="${CSS.escape(key)}"]`); if (again) again.focus({ preventScroll: true }); return;
    }
    if (e.target.closest("[data-everything]")) { everything = !everything; unfolded.clear(); folded.clear(); draw(); document.querySelector("[data-everything]").focus({ preventScroll: true }); return; }
    const v = e.target.closest("[data-view]"); if (v) { view = v.dataset.view; find = $("find").value = ""; if (view === "bank" && !bank) bank = banks[0].name; return draw(); }
    const c = e.target.closest("[data-id]"); if (c) { pick = c.dataset.id; hunt = pieceWords = ""; pieces = shownPieces; everything = false; unfolded.clear(); view = "company"; open = ""; address(); find = $("find").value = c.closest("#list") ? $("find").value : ""; if (!c.closest("#list")) kind = $("kind").value = "all"; else find = $("find").value; return draw(true); }
    const b = e.target.closest("[data-bank]"); if (b) { bank = b.dataset.bank; view = "bank"; if (!b.closest("#list")) $("find").value = ""; find = $("find").value; return draw(true); }
    const q = e.target.closest("[data-clause]"); if (q) { open = open === q.dataset.clause ? "" : q.dataset.clause; const id = q.dataset.clause, y = scrollY; draw(); scrollTo(0, y); const again = document.querySelector(`[data-clause="${CSS.escape(id)}"]`); if (again) again.focus({ preventScroll: true }); }
  });
  $("detail").addEventListener("keydown", e => { if (!e.target.dataset.tab || !["ArrowRight", "ArrowLeft"].includes(e.key)) return; const n = TABS.findIndex(t => t[0] === tab), next = TABS[(n + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length][0]; $(`tab-${next}`).click(); });
  $("detail").addEventListener("input", e => { if (e.target.id !== "hunt") return; if (tab === "source") { pieceWords = e.target.value.trim(); pieces = shownPieces; } else hunt = e.target.value.trim(); const at = e.target.selectionStart, typed = e.target.value; draw(); $("hunt").value = typed; $("hunt").focus({ preventScroll: true }); $("hunt").setSelectionRange(at, at); });
  $("find").oninput = e => { find = e.target.value.trim(); drawList(); }; $("kind").onchange = e => { kind = e.target.value; drawList(); }; $("sort").onchange = e => { sort = e.target.value; drawList(); };
  $("detail").addEventListener("toggle", e => { const t = e.target.dataset && e.target.dataset.topic; if (t && !hunt && !everything) folded.set(t, e.target.open); }, true);
  $("refresh").onclick = () => load();

  /* ---------- the live data ---------- */
  function banner(text, bad) { $("banner").textContent = text; $("banner").className = "banner" + (bad ? " bad" : ""); }
  async function get(path) {
    const res = await fetch(`${API}${path}`, { credentials: "include", cache: "no-store" });
    if (res.status === 401 || res.status === 403) { location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname + location.search)}`); throw new Error("Signed out"); }
    if (!res.ok) throw new Error(String(res.status)); return res.json();
  }
  /* The list holds a short form of each answer. The full agreement, with its clauses, is read when it is opened. */
  async function openDeal(d) {
    if (full.has(d.id) || problems.has(d.id) || d.opening) return; d.opening = true;
    try { const got = await get(`/data/agreements/${encodeURIComponent(d.id)}`); d.answers = got.answers; full.set(d.id, true); } catch (error) { console.error(error); problems.set(d.id, "This agreement could not be loaded."); }
    d.opening = false; if (pick === d.id && view === "company") draw();
  }
  async function loadSource(d) {
    const key = `${d.id}#source`; if (stored.has(d.id) || problems.has(key) || d.fetching) return; d.fetching = true;
    try { stored.set(d.id, await get(`/data/agreements/${encodeURIComponent(d.id)}/source`)); } catch (error) { console.error(error); problems.set(key, "The stored chunks could not be loaded."); }
    d.fetching = false; if (pick === d.id && view === "company" && tab === "source") draw();
  }
  const address = () => { try { history.replaceState(null, "", `${location.pathname}?deal=${encodeURIComponent(pick)}`); } catch (error) { /* the page works without it */ } };
  const OLD = { "dave-busters": "dave & buster", epo: "enterprise products" };  // links from before this page listed every company
  function chosen() {
    const asked = new URLSearchParams(location.search), id = asked.get("deal"), name = (asked.get("company") || "").toLowerCase(), words = OLD[name] || name.replace(/[-_]+/g, " ");
    return (deals.find(d => d.id === (pick || id)) || (words && deals.find(d => d.name.toLowerCase().includes(words))) || deals[0] || {}).id || "";
  }
  async function load() {
    if (busy) return; busy = 1; $("refresh").disabled = true; banner("Loading live data…");
    try {
      const [list, names] = await Promise.all([get("/data/agreements"), get("/data/deal-names")]), byFile = new Map(names.map(n => [n.file_id, n])), seen = new Map();
      list.fields.forEach(f => { if (!seen.has(f.group)) seen.set(f.group, []); seen.get(f.group).push([f.id, f.name, f.type, f.unit]); }); groups = [...seen];
      full.clear(); stored.clear(); problems.clear();
      deals = list.agreements.map(row => { const name = nameOf(row), d = { id: row.file_id, name, label: shortName(name).replace(/^The /, ""), answers: row.answers || {}, names: byFile.get(row.file_id) || {}, link: links[row.file_name] || "" }; d.size = sizeOf(d); d.margin = margin(d); d.sec = secured(d); d.banks = banksOf(d); return d; }).sort((a, b) => a.label.localeCompare(b.label));
      byBank = new Map(); deals.forEach(d => d.banks.forEach((parts, b) => { if (!byBank.has(b)) byBank.set(b, []); byBank.get(b).push({ d, parts }); }));
      banks = [...byBank].map(([name, of]) => ({ name, list: of, agent: of.filter(x => x.parts.has("Agent")).length })).sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name));
      const first = !pick; pick = chosen(); draw(); if (first) { const on = document.querySelector("#list .on"); if (on) $("list").scrollTop = on.offsetTop - 80; }
      banner(`Live data: ${deals.length} companies, ${banks.length} banks and lenders, checked at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
    } catch (error) { console.error(error); banner(deals.length ? "The database could not be reached just now. Showing the last data." : "The database could not be reached. Orion may be waking up; try Refresh in a moment.", true); }
    finally { busy = 0; $("refresh").disabled = false; }
  }
  fetch(LINKS, { credentials: "include" }).then(x => (x.ok ? x.json() : {})).catch(() => ({})).then(found => { links = found || {}; load(); });
})();
