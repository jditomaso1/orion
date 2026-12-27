/* Live Comp: one agreement against the rest.
   Code does the comparing. The AI, when asked, only words the memo, and the server
   throws out any sentence with a number that is not in the facts sent to it. */
(function () {
  "use strict";
  const API = "https://api.private-credit.ai", DATA = `${API}/data/agreements`, LIVE = `${API}/capmarkets/live-comp`, TICKS = "orion-live-comp-ticks", CHOICE = "orion-live-comp-choice";
  const $ = id => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

  /* ---------- names and answers (same rules as X-Ray) ---------- */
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
  const ROLES = {
    lender: { name: "Private credit lender", push: "What to push for", keep: "What is already strong", line: "You are making the loan, so this lists where the draft is looser than comparable deals." },
    buyer: { name: "Buyer of the loan", push: "What to price in", keep: "What protects you", line: "The terms are set, so this lists the risks to weigh against the price." },
    banker: { name: "Banker for the borrower", push: "Where lenders may push back", keep: "Where you could ask for more room", line: "You are taking this to market, so this covers both sides of the negotiation." },
    lawyer: { name: "Lawyer", push: "Missing or looser than usual", keep: "Tighter than usual", line: "This is a checklist to review against the document. It is not a guarantee that nothing was missed." }
  };


  let deals = [], others = [], deal = null, role = "lender", set = "priced", mine = new Set(), done = new Set(), open = "", canUpload = false, timer = 0, sure = "", writing = false, auto = false, want = "auto", wanted = new Set(), started = "", file = null;
  const memos = new Map();
  const pricey = d => { const m = margin(d); return secured(d) && ((m && m.n >= 4) || fixed(d) >= 8); };
  const SETS = { priced: ["Closest to private credit", "secured, priced at 4% or more", pricey], secured: ["All secured deals", "any price", secured], unsecured: ["All unsecured deals", "mostly larger public companies", d => /^unsecured/i.test(String((rec(d, "secured_or_unsecured")[0] || {}).value || ""))], all: ["Whole market", "every other deal in Orion", () => true], mine: ["My own set", "pick the deals", d => mine.has(d.id)] };

  const middle = list => { const s = [...list].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  /* Code does the comparing. Better + half of the ties, out of all the deals that state the term. */
  function compare(t, comps) {
    const own = t.read(deal), rows = comps.map(d => ({ d, v: t.read(d) })).filter(x => x.v), n = rows.length, out = { t, own, rows, n };
    if (!own) return { ...out, verdict: none(deal, t.field) || (t.id === "leverage" && rec(deal, "covenant_type").length && !rec(deal, "covenant_type").some(r => /leverage/i.test(`${r.item} ${r.value}`))) ? "absent" : "unclear" };
    if (t.yes) { const have = rows.filter(x => x.v.n).length; out.have = have; if (n < 5) return { ...out, verdict: "few" }; return { ...out, verdict: own.n ? (have / n < 0.5 ? "tighter" : "line") : have / n >= 0.3 ? "looser" : "line", gap: Math.abs(own.n - have / n) }; }
    if (n < 5) return { ...out, verdict: "few", mid: n ? middle(rows.map(x => x.v.n)) : null };
    const beats = rows.filter(x => (t.up ? own.n > x.v.n : own.n < x.v.n) && Math.abs(own.n - x.v.n) > 1e-9).length, same = rows.filter(x => Math.abs(own.n - x.v.n) < 1e-9).length, place = (beats + same / 2) / n;
    const mid = middle(rows.map(x => x.v.n)); return { ...out, mid, beats, loses: n - beats - same, verdict: Math.abs(own.n - mid) < 1e-9 ? "line" : place >= 2 / 3 ? "tighter" : place <= 1 / 3 ? "looser" : "line", gap: Math.abs(place - 0.5) };
  }
  const WORD = { tighter: ["Tighter", "good"], looser: ["Looser", "loose"], line: ["In line", "fair"], few: ["Too few deals", "plain"], unclear: ["Not clear", "plain"], absent: ["None found", "plain"] };

  function strip(x) {
    const t = x.t; if (t.yes) { const w = x.n ? (100 * x.have) / x.n : 0; return `<div class="share" role="img" aria-label="${x.have} of ${x.n} comparable deals have it"><b style="width:${w}%"></b></div>`; }
    const all = [...x.rows.map(r => r.v.n), x.own ? x.own.n : null].filter(v => v != null), lo = Math.min(...all), hi = Math.max(...all), at = v => { const p = hi === lo ? 0.5 : (v - lo) / (hi - lo); return 3 + 94 * (t.up ? p : 1 - p); };
    return `<div class="strip" role="img" aria-label="${esc(t.show(x.own.n))}, against a typical ${esc(t.show(x.mid))}">${x.rows.map(r => `<i style="left:${at(r.v.n)}%" title="${esc(r.d.label)}: ${esc(t.show(r.v.n))}"></i>`).join("")}<u style="left:${at(x.mid)}%"></u><b style="left:${at(x.own.n)}%"></b></div>`;
  }
  const mineSay = x => (x.t.yes ? (x.own.n ? "Yes" : "Not found") : x.t.show(x.own.n) + (x.own.text ? ` <small>${x.own.text}</small>` : ""));
  const theirs = x => (x.t.yes ? `${x.have} of ${x.n} have it` : x.mid == null ? "–" : `${x.t.show(x.mid)} <small>${x.n} ${x.n === 1 ? "deal" : "deals"}</small>`);


  function because(x) {
    if (x.t.yes) return x.own.n ? `This deal has it. ${x.have} of ${x.n} comparable deals do.` : `Not found in this deal. ${x.have} of ${x.n} comparable deals have it.`;
    const who = x.verdict === "looser" ? x.loses : x.beats, start = `${x.t.show(x.own.n)} here, against a typical ${x.t.show(x.mid)}.`; return x.verdict === "line" ? start : `${start} ${who} of ${x.n} comparable deals are ${x.verdict === "looser" ? "tighter" : "looser"}.`;
  }
  const comps = () => others.filter(SETS[set][2]);
  const results = () => { const list = comps(); return TERMS.map(t => compare(t, list)); };
  const memoKey = () => [deal.id, role, set, set === "mine" ? [...mine].sort().join() : ""].join("|");
  const clauseOf = x => { const all = rec(deal, x.t.field), r = all.find(y => x.own && y.page === x.own.page && y.clause) || all.find(y => y.clause); return r ? { text: String(r.clause), page: r.page, section: r.section } : null; };

  /* The memo as plain data, so the page and the copied text always match. */
  function memo(rows) {
    const by = v => rows.filter(x => x.verdict === v).sort((a, b) => b.gap - a.gap), loose = by("looser"), tight = by("tighter"), line = by("line"), R = ROLES[role], ai = memos.get(memoKey());
    const head = (x, side) => (side === "push" ? (role === "lender" ? x.t.lender : x.t.low) : role === "banker" ? x.t.easy : x.t.name);
    const own = (x, side) => ({ x, head: head(x, side), text: because(x) });
    const mix = (list, said, side) => { const worded = (said || []).map(p => { const x = list.find(y => y.t.id === p.id); return x && { x, head: p.heading, text: p.text }; }).filter(Boolean); return [...worded, ...list.filter(x => !worded.some(w => w.x === x)).map(x => own(x, side))]; };
    return { R, ai: Boolean(ai), count: [loose.length, line.length, tight.length], lead: `On ${loose.length + line.length + tight.length} terms, this agreement is looser than comparable deals on ${loose.length}, in line on ${line.length} and tighter on ${tight.length}.`, summary: ai ? ai.summary : "",
      push: ai ? mix(loose, ai.points, "push") : loose.slice(0, 5).map(x => own(x, "push")), keep: ai ? mix(tight, ai.strengths, "keep") : tight.slice(0, 4).map(x => own(x, "keep")),
      gaps: rows.filter(x => ["absent", "unclear", "few"].includes(x.verdict)).map(x => x.t.name) };
  }
  const draft = () => (done.size >= TERMS.length ? "All terms checked by you" : `Draft: ${done.size} of ${TERMS.length} terms checked by you`);

  const checklist = (list, on) => `<p class="desc">Pick at least five.</p><div class="picks">${list.map(d => `<label><input type="checkbox" value="${esc(d.id)}"${on.has(d.id) ? " checked" : ""}> ${esc(d.label)}</label>`).join("")}</div>`;
  /* Asked before the upload. "auto" waits until the agreement is read, then Orion picks the closest group. */
  function drawWant() {
    $("want").innerHTML = `<option value="auto">Let Orion pick the closest deals</option>` + Object.entries(SETS).map(([k, x]) => (k === "mine" ? `<option value="mine">I’ll pick the deals myself</option>` : `<option value="${k}">${x[0]} (${deals.filter(x[2]).length} deals, ${x[1]})</option>`)).join("");
    $("want").value = want; $("wantBox").hidden = want !== "mine"; $("wantBox").innerHTML = want === "mine" ? checklist(deals, wanted) : "";
  }

  function draw() {
    const list = comps(), rows = results(), m = memo(rows);
    document.querySelectorAll("[data-role]").forEach(b => { b.classList.toggle("on", b.dataset.role === role); b.setAttribute("aria-pressed", b.dataset.role === role); });
    $("set").innerHTML = Object.entries(SETS).map(([k, s]) => `<option value="${k}">${s[0]} (${k === "mine" ? s[1] : `${others.filter(s[2]).length} deals, ${s[1]}`})</option>`).join(""); $("set").value = set; $("mineBox").hidden = set !== "mine";
    $("mineBox").innerHTML = checklist(others, mine);
    $("who").textContent = `${list.length} comparable ${list.length === 1 ? "deal" : "deals"}${auto ? ", picked by Orion" : ""}`;
    $("tally").innerHTML = [["Looser than market", m.count[0], "loose"], ["In line", m.count[1], "fair"], ["Tighter than market", m.count[2], "good"]].map(([a, n, c]) => `<div class="${c}"><strong>${n}</strong><span>${a}</span></div>`).join("");
    $("rows").innerHTML = rows.map(x => { const [w, c] = WORD[x.verdict], t = x.t, q = x.verdict === "absent" ? null : clauseOf(x), unsure = CHECK.has((deal.answers[t.field] || {}).status); return `<div class="term"><label class="ok"><input type="checkbox" data-done="${t.id}"${done.has(t.id) ? " checked" : ""} aria-label="I checked ${esc(t.name)}"></label><div class="tname"><b>${esc(t.name)}</b>${t.note ? `<small>${t.note}</small>` : ""}${unsure ? `<small class="flag">Orion was not sure. Check this one.</small>` : ""}</div><div class="own">${x.own ? mineSay(x) : "–"}</div><div class="viz">${x.own && x.n && (t.yes || x.mid != null) ? strip(x) : ""}</div><div class="typ">${x.own ? theirs(x) : "–"}</div><span class="badge ${c}">${w}</span>${q ? `<button class="mini" data-open="${t.id}" aria-expanded="${open === t.id}">Clause</button>` : "<span></span>"}${open === t.id && q ? `<blockquote>${esc(cut(q.text, 900))}<small>${[q.section, q.page && `page ${q.page}`].filter(Boolean).map(esc).join(" · ")}</small></blockquote>` : ""}</div>`; }).join("");
    const item = p => `<li><b>${esc(p.head)}</b><span>${esc(p.text)}${p.x.own && p.x.own.page && clauseOf(p.x) ? ` <button class="cite" data-open="${p.x.t.id}">p. ${esc(p.x.own.page)}</button>` : ""}</span></li>`;
    $("memo").innerHTML = `<p class="lead">${m.lead}</p>${m.summary ? `<p class="lead">${esc(m.summary)}</p>` : ""}<p class="desc">${m.R.line}</p><h3>${m.R.push}</h3>${m.push.length ? `<ol>${m.push.map(item).join("")}</ol>` : `<p class="desc">Nothing here is looser than these deals.</p>`}<h3>${m.R.keep}</h3>${m.keep.length ? `<ul>${m.keep.map(item).join("")}</ul>` : `<p class="desc">Nothing here is tighter than these deals.</p>`}${m.gaps.length ? `<h3>Not compared</h3><p class="desc">${esc(m.gaps.join(", "))}. Check these by hand.</p>` : ""}`;
    $("checked").textContent = draft(); $("checked").className = `badge ${done.size >= TERMS.length ? "good" : "loose"}`;
    $("write").disabled = writing || !(m.push.length + m.keep.length); $("write").textContent = writing ? "Writing…" : m.ai ? "Write it again" : "Write it with AI";
    if (!writing) $("memoSay").textContent = m.ai ? "Worded by AI from the comparisons on this page. Check it against the clauses." : "This version fills in fixed sentences. AI can word it from the same comparisons and the clauses.";
  }

  /* ---------- talking to Orion ---------- */
  async function call(url, options = {}) {
    const res = await fetch(url, { credentials: "include", cache: "no-store", ...options });
    if (res.status === 401) { location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname)}`); throw new Error("Signed out"); }
    const body = await res.json().catch(() => null);
    if (!res.ok) { const e = new Error(body && typeof body.detail === "string" ? body.detail : "Orion could not be reached. Please try again in a moment."); e.shown = true; throw e; }
    return body;
  }
  const words = e => (e.shown ? e.message : "Orion could not be reached. Please try again in a moment.");
  function say(text, bad) { $("say").hidden = !text; $("say").textContent = text || ""; $("say").className = `say${bad ? " bad" : ""}`; }

  function drawSaved(all) {
    const now = all.find(u => ["waiting", "reading"].includes(u.status)), list = all.filter(u => u !== now); if (now) started = now.id;
    $("now").hidden = !now; if (now) { heard = { id: now.id, at: performance.now(), u: now, top: heard.id === now.id ? heard.top : 0 }; drawNow(); $("nowStop").textContent = sure === now.id ? "Stop and delete?" : "Cancel"; }
    $("savedBox").hidden = !list.length;
    $("saved").innerHTML = list.map(u => { const busy = ["waiting", "reading"].includes(u.status), when = new Date(u.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      return `<li><div><b>${esc(u.status === "done" && u.company ? tidyName(u.company) : u.file_name)}</b><small${u.status === "failed" ? ' class="flag"' : ""}>${esc(u.status === "failed" ? u.message : busy ? u.step : `${u.pages} pages · read ${when}`)}</small></div><div class="row">${u.status === "done" ? `<button class="btn primary" data-see="${esc(u.id)}">Open</button>` : ""}<button class="btn" data-drop="${esc(u.id)}">${sure === u.id ? "Delete for good?" : busy ? "Cancel" : "Delete"}</button></div></li>`; }).join("");
  }
  /* The page counts the seconds itself between updates, so the clock never sits still. */
  let heard = {};
  const STEPS = [["pages", "Reading the pages"], ["first", "Finding the answers"], ["second", "Looking again for anything missed"], ["check", "Checking every answer against its clause"], ["compare", "Comparing with your comps"]];
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function drawNow() {
    const u = heard.u; if (!u || $("now").hidden) return; const p = u.progress, since = (performance.now() - heard.at) / 1000, spent = (u.elapsed || 0) + since, left = p ? p.left - since : null;
    heard.top = Math.max(heard.top || 0, p ? p.percent : 0);  // the bar never goes backwards
    $("nowName").textContent = `Processing ${u.file_name}`; $("nowPct").textContent = `${heard.top}%`; $("nowBar").firstElementChild.style.width = `${heard.top}%`; $("nowBar").setAttribute("aria-valuenow", heard.top); $("nowTime").textContent = clock(spent);
    $("nowLeft").textContent = u.status === "waiting" && !p ? "Waiting for the agreement ahead of it to finish" : !p ? "Working out the time left" : spent > 900 ? "Taking longer than usual" : left < 45 ? "Less than a minute left" : `About ${Math.max(1, Math.round(left / 60))} ${Math.round(left / 60) <= 1 ? "minute" : "minutes"} left`;
    const at = STEPS.findIndex(s => s[0] === (p ? p.stage : "pages")), found = p && p.found ? `${p.found} answers found so far` : "";
    const say = !p ? "Starting" : p.stage === "pages" ? (p.pages ? `Page ${p.page} of ${p.pages}` : "Opening the PDF") : p.stage === "check" ? [found, "a second, stronger AI is reviewing each one"].filter(Boolean).join(" · ") : [p.topic && `Now on ${p.topic.name.toLowerCase()}, pages ${p.topic.first} to ${p.topic.last}`, found].filter(Boolean).join(" · ") || "Sorting the agreement into sections";
    const html = STEPS.map((s, i) => `<li class="${i < at ? "did" : i === at ? "now" : ""}"><span>${s[1]}</span>${i === at ? `<small>${esc(say)}</small>` : ""}</li>`).join(""); if ($("nowSteps").innerHTML !== html) $("nowSteps").innerHTML = html;
  }
  setInterval(drawNow, 1000);

  let uploads = [], asking = false;
  async function refresh() {
    if (asking) return; asking = true; clearTimeout(timer);
    try { const got = await call(LIVE); canUpload = got.can_upload; uploads = got.uploads; drawSaved(uploads); $("choose").disabled = !canUpload; $("upFine").hidden = !canUpload; if (!canUpload) $("upSay").textContent = "Uploading is not turned on for your account."; }
    catch (error) { console.error(error); if (!uploads.length) { $("choose").disabled = true; $("upSay").textContent = "Uploading is not available just now. Please try again in a moment."; } }
    finally { asking = false; if (started || uploads.some(u => ["waiting", "reading"].includes(u.status))) timer = setTimeout(refresh, 4000); }
    const mineNow = uploads.find(u => u.id === started); if (mineNow && mineNow.status === "failed") { started = ""; say(`${mineNow.file_name}: ${mineNow.message}`, true); } else if (mineNow && mineNow.status === "done" && !$("start").hidden) { started = ""; show(mineNow.id); }
  }
  function choose(next) {
    $("file").value = "";  // so the same file can be chosen again
    if (!next || !canUpload) return;
    if (!/\.pdf$/i.test(next.name) && next.type !== "application/pdf") return say("Please choose a PDF.", true);
    if (next.size > 30 * 1024 * 1024) return say("This file is over 30 MB.", true);
    file = next; say(""); drawFile(); $("process").focus();
  }
  function drawFile() { $("choose").hidden = $("upSay").hidden = Boolean(file); $("ready").hidden = !file; $("fileName").textContent = file ? file.name : ""; }
  async function process() {
    if (!file || $("process").disabled) return; if (want === "mine" && wanted.size < 5) return say("Pick at least five deals to compare with first.", true);
    $("process").disabled = $("other").disabled = true; $("process").textContent = "Sending…"; say("");
    try { const got = await call(LIVE, { method: "POST", headers: { "Content-Type": "application/pdf", "X-File-Name": encodeURIComponent(file.name) }, body: file }); started = got.id; store(CHOICE, got.id, { set: want, mine: [...wanted] }); uploads = [{ id: got.id, file_name: file.name, status: "waiting", step: "Starting", elapsed: 0, created_at: new Date().toISOString() }, ...uploads]; file = null; drawFile(); drawSaved(uploads); $("now").scrollIntoView({ block: "nearest" }); }
    catch (error) { console.error(error); say(words(error), true); }
    finally { $("process").textContent = "Process"; $("process").disabled = $("other").disabled = false; await refresh(); }
  }

  const date = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || "")); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" }) : ""; };
  async function show(id) {
    say("Opening…");
    try {
      const got = await call(`${LIVE}/${encodeURIComponent(id)}`); if (!got.result) throw new Error("not ready");
      deal = { id, answers: got.result.answers }; open = "";
      const missed = got.result.missed || [], name = tidyName((got.result.tags || {}).company || got.file_name.replace(/\.pdf$/i, "")), short = shortName(name).toLowerCase();
      others = deals.filter(d => d.label.toLowerCase() !== short);  // never compare a company with itself
      const asked = read(CHOICE)[id] || {}, picks = (asked.mine || []).filter(x => others.some(d => d.id === x)), near = others.filter(pricey);
      auto = !SETS[asked.set] || (asked.set === "mine" && picks.length < 5); mine = new Set(picks.length ? picks : near.slice(0, 5).map(d => d.id));
      set = !auto ? asked.set : secured(deal) ? (pricey(deal) && near.length >= 5 ? "priced" : "secured") : SETS.unsecured[2](deal) ? "unsecured" : "all";
      done = new Set((read(TICKS)[id] || []).filter(t => TERMS.some(x => x.id === t)));
      const s = sizeOf(deal), one = f => (rec(deal, f)[0] || {}).value, agent = one("administrative_agent"), signed = date(one("agreement_date") || one("closing_date"));
      $("newName").textContent = name; $("newSay").textContent = [s && `${s.upTo ? "up to " : ""}${money(s.n, s.c)}`, one("secured_or_unsecured") && (secured(deal) ? "secured" : "not secured"), signed && `dated ${signed}`, typeof agent === "string" && `agent: ${cut(agent, 60)}`].filter(Boolean).join(" · ");
      $("missed").hidden = !missed.length; $("missed").textContent = missed.length ? `Part of the reading failed (${missed.length} ${missed.length === 1 ? "section" : "sections"}), so some terms may be missing. Uploading it again usually fixes this.` : "";
      say(""); $("start").hidden = true; $("result").hidden = false; draw(); $("newName").focus(); scrollTo(0, 0);
    } catch (error) { console.error(error); say(words(error), true); }
  }
  async function drop(id) {
    if (!id) return; if (sure !== id) { sure = id; drawSaved(uploads); const b = document.querySelector(`[data-drop="${CSS.escape(id)}"]`); if (b) b.focus(); return; }
    sure = ""; if (started === id) started = "";
    try { await call(`${LIVE}/${encodeURIComponent(id)}`, { method: "DELETE" }); uploads = uploads.filter(u => u.id !== id); drawSaved(uploads); say(""); } catch (error) { say(words(error), true); }
    return refresh();
  }
  /* Small notes kept in this browser only: ticks, and the comps chosen for each upload. */
  function read(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (error) { return {}; } }
  function store(key, id, value) { try { localStorage.setItem(key, JSON.stringify({ ...read(key), [id]: value })); } catch (error) { /* works until the page closes */ } }
  const keepTicks = () => store(TICKS, deal.id, [...done]), keepChoice = () => { auto = false; store(CHOICE, deal.id, { set, mine: [...mine] }); };

  async function write() {
    const key = memoKey(), now = deal, rows = results().filter(x => ["looser", "tighter", "line"].includes(x.verdict)); writing = true; $("memoSay").textContent = "The AI is writing. This takes a few seconds."; draw();
    let problem = "";
    try {
      const got = await call(`${LIVE}/memo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: "upload", id: deal.id, role, compared_with: `${comps().length} comparable deals (${SETS[set][0].toLowerCase()})`, rows: rows.map(x => ({ id: x.t.id, name: x.t.name, field: x.t.field, verdict: x.verdict, facts: because(x) + (x.own.text ? ` ${x.t.id === "amort" ? "Later steps" : "In money"}: ${x.own.text}.` : ""), page: (x.own && x.own.page) || null })) }) });
      memos.set(key, got);
    } catch (error) { console.error(error); problem = words(error); }
    writing = false; if (deal === now) { draw(); if (problem) $("memoSay").textContent = problem; }
  }
  async function copy() {
    const m = memo(results()), line = p => `- ${p.head}: ${p.text}${p.x.own && p.x.own.page ? ` (p. ${p.x.own.page})` : ""}`;
    const text = [`Live Comp: ${$("newName").textContent}`, $("newSay").textContent, `Compared with ${comps().length} deals: ${SETS[set][0].toLowerCase()}`, draft(), "", m.lead, m.summary, "", m.R.push, ...(m.push.length ? m.push.map(line) : ["Nothing looser."]), "", m.R.keep, ...(m.keep.length ? m.keep.map(line) : ["Nothing tighter."]), ...(m.gaps.length ? ["", `Not compared, check by hand: ${m.gaps.join(", ")}`] : [])].filter((l, i, a) => l || a[i - 1]).join("\n");
    try { await navigator.clipboard.writeText(text); $("copy").textContent = "Copied"; } catch (error) { $("copy").textContent = "Copy was blocked"; } setTimeout(() => ($("copy").textContent = "Copy memo"), 2000);
  }

  /* ---------- the page ---------- */
  $("roles").innerHTML = Object.entries(ROLES).map(([k, r]) => `<button class="btn" data-role="${k}">${r.name}</button>`).join("");
  $("set").onchange = e => { set = e.target.value; keepChoice(); draw(); };
  $("want").onchange = e => { want = e.target.value; if (want === "mine" && !wanted.size) wanted = new Set(deals.filter(pricey).slice(0, 5).map(d => d.id)); drawWant(); };
  $("choose").onclick = () => $("file").click(); $("file").onchange = e => choose(e.target.files[0]); $("other").onclick = () => $("file").click(); $("process").onclick = process; $("nowStop").onclick = () => drop(started); $("write").onclick = write; $("copy").onclick = copy;
  $("again").onclick = () => { $("result").hidden = true; $("start").hidden = false; refresh(); $("want").focus(); };
  ["dragover", "dragleave", "drop"].forEach(n => $("drop").addEventListener(n, e => { e.preventDefault(); $("drop").classList.toggle("over", n === "dragover"); if (n === "drop") choose(e.dataTransfer.files[0]); }));
  document.addEventListener("click", async e => {
    const r = e.target.closest("[data-role]"); if (r) { role = r.dataset.role; return draw(); }
    const see = e.target.closest("[data-see]"); if (see) return show(see.dataset.see);
    const gone = e.target.closest("[data-drop]"); if (gone) return drop(gone.dataset.drop);
    const o = e.target.closest("[data-open]"); if (o) { const cited = o.classList.contains("cite"), id = o.dataset.open; open = open === id && !cited ? "" : id; draw(); const b = document.querySelector(`.mini[data-open="${id}"]`); if (b && cited) b.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" }); else if (b) b.focus(); }
  });
  document.addEventListener("change", e => { const t = e.target; if (t.dataset.done) { t.checked ? done.add(t.dataset.done) : done.delete(t.dataset.done); keepTicks(); draw(); document.querySelector(`[data-done="${t.dataset.done}"]`).focus(); } else if (t.closest("#wantBox")) { t.checked ? wanted.add(t.value) : wanted.delete(t.value); } else if (t.closest("#mineBox")) { t.checked ? mine.add(t.value) : mine.delete(t.value); keepChoice(); draw(); document.querySelector(`#mineBox [value="${CSS.escape(t.value)}"]`).focus(); } });

  call(DATA).then(got => {
    deals = (got.agreements || []).map(row => { const name = nameOf(row); return { id: row.file_id, answers: row.answers || {}, name, label: shortName(name) }; }).sort((a, b) => a.label.localeCompare(b.label));
    drawWant(); say(""); $("start").hidden = false; refresh();
  }).catch(error => { console.error(error); say(words(error), true); });
})();
