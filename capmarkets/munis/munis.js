/* Munis: Deal Compare and Issuers. Reads muni data only. */
(() => {
  const $ = (id) => document.getElementById(id), esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (f) => (f ? f.v : null), ratio = (a, b) => (a != null && b ? a / b : null);
  const usd = (n) => { if (n == null) return ""; const a = Math.abs(n), s = n < 0 ? "−" : ""; return s + "$" + (a >= 1e12 ? (a / 1e12).toFixed(2) + "T" : a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : Math.round(a).toLocaleString("en-US")); };
  const pct = (n, d = 1) => (n == null ? "" : (n * 100).toFixed(d) + "%"), day = (t) => new Date(t + "T12:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const last = (rows) => (rows.length ? rows.reduce((a, b) => (b[0] > a[0] ? b : a)) : null), NONE = '<span class="none">Not in document</span>', show = (text) => text || NONE;
  const work = (d) => { d.sold_on = d.date ? { t: d.date } : null; const rev = last(d.revenues), res = last(d.result); return { ...d, rev, res, burden: ratio(num(d.net), num(d.full_value)), each: ratio(num(d.net), num(d.pop)), allBurden: ratio(num(d.all), num(d.full_value)), reserve: ratio(num(d.unassigned), rev && rev[1]),
    used: d.limit && d.room ? 1 - d.room.v / d.limit.v : null, tax: (d.pledge?.t || "").replace(/ tax GO/, "") }; };

  /* ---- Matrix. "Worse" says which end is weaker, so shading marks the weakest one, not just any extreme. ---- */
  const ISSUER = ["Issuer", (d) => d.name, (d) => `<a class="link" href="issuers.html?id=${esc(d.id)}">${esc(d.name)}</a><small>${esc(d.kind)}, pop. ${num(d.pop)?.toLocaleString("en-US") ?? "not given"}</small>`];
  const money = (name, get, worse) => [name, get, (d) => usd(get(d)), worse], share = (name, get, places, worse) => [name, get, (d) => pct(get(d), places), worse];
  const say = (name, key) => [name, (d) => d[key]?.t, (d) => esc(d[key]?.t)], on = (name, key) => [name, (d) => d[key]?.t, (d) => (d[key] ? (/^\d{4}-\d\d-\d\d$/.test(d[key].t) ? day(d[key].t) : esc(d[key].t)) : "")];
  const OWES = share("Net debt to full value", (d) => d.burden, 2, "high"), EACH = money("Net debt per person", (d) => d.each, "high"), HOLDS = share("Reserves to revenue", (d) => d.reserve, 1, "low");
  const RESULT = ["Latest general fund result", (d) => d.res && d.res[1], (d) => (d.res ? (d.res[1] > 0 ? "+" : "") + usd(d.res[1]) + `<small>Fiscal ${esc(d.res[0])}</small>` : ""), ""], TAXES = ["Taxes collected", (d) => num(d.collect), (d) => (d.collect ? d.collect.v.toFixed(1) + "%" + (d.collect.calc ? "<small>Calculated</small>" : "") : ""), "low"];
  const SETS = {
    Snapshot: [ISSUER, ["Tax pledge", (d) => d.tax, (d) => esc(d.tax)], ["Rating", (d) => d.rating[0], (d) => esc(d.rating[0]) + (d.rating[1] ? `<small>${esc(d.rating[1])}</small>` : "")], money("Offered", (d) => num(d.par)), OWES, EACH, HOLDS, RESULT, TAXES],
    Debt: [ISSUER, money("Net direct debt", (d) => num(d.net)), OWES, money("With overlapping debt", (d) => num(d.all)), share("Overall debt to full value", (d) => d.allBurden, 2, "high"), share("Debt limit used", (d) => d.used, 1, "high"), money("Room under the limit", (d) => num(d.room)), money("Approved, not issued", (d) => num(d.unissued)), money("Yearly debt service", (d) => num(d.yearly)), money("Retiree health liability", (d) => num(d.opeb))],
    "Finances": [ISSUER, ["General fund revenue", (d) => d.rev && d.rev[1], (d) => (d.rev ? usd(d.rev[1]) + `<small>Fiscal ${esc(d.rev[0])}</small>` : "")], RESULT, ["Fund balance", (d) => last(d.balance)?.[1], (d) => { const b = last(d.balance); return b ? usd(b[1]) + `<small>Fiscal ${esc(b[0])}</small>` : ""; }], money("Unassigned reserves", (d) => num(d.unassigned)), HOLDS, TAXES],
    "Tax base": [ISSUER, money("Full market value", (d) => num(d.full_value)), money("Full value per person", (d) => ratio(num(d.full_value), num(d.pop)), "low"), money("Taxable value", (d) => num(d.assessed)), ["Top ten taxpayers", (d) => num(d.top10), (d) => (d.top10 ? d.top10.v.toFixed(1) + "%" : ""), "high"], say("Tax rate", "tax_rate")],
    Economy: [ISSUER, ["Population", (d) => num(d.pop), (d) => num(d.pop)?.toLocaleString("en-US")], money("Median household income", (d) => num(d.household), "low"), money("Income per person", (d) => num(d.income), "low"), ["Unemployment", (d) => num(d.jobless), (d) => (d.jobless ? d.jobless.v.toFixed(1) + "%" : ""), "high"]],
    "Bond terms": [ISSUER, money("Offered", (d) => num(d.par)), on("Statement date", "sold_on"), on("Final maturity", "final"), on("First call date", "first_call"), say("Purpose", "purpose"), say("Tax status", "tax_status"), say("How it was sold", "sold")],
    "Who’s involved": [ISSUER, say("Underwriter or buyer", "underwriter"), say("Municipal advisor", "advisor"), say("Bond counsel", "counsel")]
  };
  let COLS = SETS.Snapshot, sorted = [3, -1];
  function matrix(all) {
    const [c, way] = sorted, rows = [...all].sort((a, b) => { const x = COLS[c][1](a), y = COLS[c][1](b); return x == null ? 1 : y == null ? -1 : (x < y ? -1 : x > y ? 1 : 0) * way; });
    const weakest = COLS.map(([, get, , worse]) => { const v = all.map(get).filter((x) => x != null); return worse && v.length > 2 ? Math[worse === "high" ? "max" : "min"](...v) : null; });
    $("sets").innerHTML = Object.keys(SETS).map((n) => `<button class="tab${SETS[n] === COLS ? " active" : ""}" aria-pressed="${SETS[n] === COLS}">${n}</button>`).join("");
    $("sets").querySelectorAll("button").forEach((b) => (b.onclick = () => { COLS = SETS[b.textContent]; sorted = b.textContent === "Snapshot" ? [3, -1] : [0, 1]; matrix(all); $("sets").querySelector(".active").focus(); }));
    $("matrix").innerHTML = `<table><thead><tr>${COLS.map(([t], i) => `<th scope="col" aria-sort="${i === c ? (way > 0 ? "ascending" : "descending") : "none"}"><button class="sort" data-c="${i}">${t}${i === c ? (way > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead><tbody>${rows.map((d) =>
      `<tr>${COLS.map(([, get, draw], i) => { const odd = weakest[i] != null && get(d) === weakest[i] ? ' class="odd"' : ""; return i ? `<td${odd}>${show(draw(d))}</td>` : `<th scope="row">${draw(d)}</th>`; }).join("")}</tr>`).join("")}</tbody></table>`;
    $("matrix").querySelectorAll(".sort").forEach((b) => (b.onclick = () => { const i = +b.dataset.c; sorted = [i, i === sorted[0] ? -sorted[1] : typeof all.map(COLS[i][1]).find((x) => x != null) === "number" ? -1 : 1]; matrix(all); $("matrix").querySelector(`[data-c="${i}"]`).focus(); }));
  }

  /* ---- Every stored term of a deal ---- */
  const API = "https://api.private-credit.ai/data/munis", kept = {};
  const details = (id) => (kept[id] ??= fetch(API + "/" + encodeURIComponent(id), { credentials: "include", cache: "no-store" }).then((r) => { if (!r.ok) throw 0; return r.json(); }).catch((e) => { delete kept[id]; throw e; }));
  const has = (t) => !!(t.table || t.answers), FLAGS = { conflicting: "Sources differ", needs_review: "Needs a check", calculated: "Calculated", referenced_but_not_filed: "In another document" };
  const flag = (t) => (FLAGS[t.status] ? ` <span class="flag">${FLAGS[t.status]}</span>` : ""), page = (p) => (p ? `<span class="page">p. ${p}</span>` : ""), FEW = 5;
  const more = (n, what) => (n > FEW ? `<button class="more" aria-expanded="false" data-all="Show all ${n} ${what}">Show all ${n} ${what}</button>` : "");
  function drawn(t, quotes = true) {
    if (t.table) return `<div class="table-wrap slim"><table><thead><tr>${t.table.head.map((h) => `<th scope="col">${h}</th>`).join("")}${quotes ? '<th scope="col">Page</th>' : ""}</tr></thead><tbody>${t.table.rows.map((r, i) => `<tr${i >= FEW ? ' class="extra" hidden' : ""}>${r.slice(0, -1).map((c) => `<td>${esc(c)}</td>`).join("")}${quotes ? `<td>${page(r[r.length - 1])}</td>` : ""}</tr>`).join("")}</tbody></table></div>${more(t.table.rows.length, "rows")}`;
    if (!t.answers) return `<span class="none">${t.status === "not_found" ? "Not found" : "Not in document"}</span>`;
    return `<ul class="answers">${t.answers.map((a, i) => `<li${i >= FEW ? ' class="extra" hidden' : ""}>${a.n && t.answers.length > 1 ? `<b>${esc(a.n)}</b> ` : ""}<span>${esc(a.v)}</span>${quotes ? ` ${page(a.p)}${a.q ? `<details><summary>Quote</summary><blockquote>${esc(a.q)}</blockquote></details>` : ""}` : ""}</li>`).join("")}</ul>${more(t.answers.length, "answers")}`;
  }
  const opens = (box) => box.querySelectorAll(".more").forEach((b) => (b.onclick = () => { const open = b.getAttribute("aria-expanded") !== "true"; b.parentElement.querySelectorAll(".extra").forEach((e) => (e.hidden = !open)); b.setAttribute("aria-expanded", open); b.textContent = open ? "Show fewer" : b.dataset.all; }));

  /* ---- Side by side ---- */
  const far = (a, b, by) => a != null && b != null && Math.abs(a - b) >= by;
  const PARTS = [
    ["What backs the bonds", [["Tax pledge", (d) => esc(d.pledge?.t), (a, b) => a.tax !== b.tax], ["Rating", (d) => esc(d.rating.filter(Boolean).join(", ")), (a, b) => a.rating[0] !== b.rating[0]], ["Bond insurance", (d) => (insured(d) ? "Yes" : "None stated"), (a, b) => insured(a) !== insured(b)]]],
    ["What it owes", [["Net direct debt", (d) => usd(num(d.net))], ["Net debt to full value", (d) => pct(d.burden, 2), (a, b) => far(a.burden, b.burden, 0.005)], ["Net debt per person", (d) => usd(d.each), (a, b) => far(a.each, b.each, 500)], ["Debt limit used", (d) => pct(d.used), (a, b) => far(a.used, b.used, 0.1)], ["Retiree health liability", (d) => usd(num(d.opeb))]]],
    ["What it has", [["General fund revenue", (d) => (d.rev ? `${usd(d.rev[1])} (${esc(d.rev[0])})` : "")], ["Unassigned reserves", (d) => usd(num(d.unassigned))], ["Reserves to revenue", (d) => pct(d.reserve), (a, b) => far(a.reserve, b.reserve, 0.1)], ["General fund result", (d) => (d.res ? `${d.res[1] > 0 ? "+" : ""}${usd(d.res[1])} (${esc(d.res[0])})` : ""), (a, b) => a.res && b.res && a.res[1] > 0 !== b.res[1] > 0],
      ["Top ten taxpayers", (d) => (d.top10 ? d.top10.v.toFixed(1) + "% of tax base" : ""), (a, b) => far(num(a.top10), num(b.top10), 5)], ["Taxes collected", (d) => (d.collect ? d.collect.v.toFixed(1) + "%" : ""), (a, b) => far(num(a.collect), num(b.collect), 2)]]],
    ["Bond terms", [["Total offered", (d) => usd(num(d.par))], ["Final maturity", (d) => (d.final ? day(d.final.t) : "")]]]
  ];
  const insured = (d) => !!d.insurance && !/^(?:no|none|not insured)\b/i.test(d.insurance.t);
  function sides(all) {
    const a = all.find((d) => d.id === $("a").value), b = all.find((d) => d.id === $("b").value);
    $("sides").innerHTML = PARTS.map(([t, rows]) => `<h2 style="font-size:15px;margin:16px 0 6px">${t}</h2><div class="table-wrap"><table><tbody>${rows.map(([n, draw, apart]) => { const c = apart && a !== b && apart(a, b) ? ' class="diff"' : ""; return `<tr><th scope="row" style="width:34%;font-weight:500;color:#52657d">${n}</th><td${c} style="width:33%">${show(draw(a))}</td><td${c}>${show(draw(b))}</td></tr>`; }).join("")}</tbody></table></div>`).join("");
  }

  async function allSides(all) {
    const a = all.find((d) => d.id === $("a").value), b = all.find((d) => d.id === $("b").value), box = $("every");
    box.innerHTML = '<p class="desc">Loading every term…</p>';
    let x, y; try { [x, y] = await Promise.all([details(a.id), details(b.id)]); } catch (e) { box.innerHTML = '<p class="banner">The terms did not load. Please try again.</p>'; return; }
    if (a.id !== $("a").value || b.id !== $("b").value) return;
    const other = Object.fromEntries(y.groups.flatMap((g) => g.terms).map((t) => [t.id, t])), short = (t) => (t && t.answers && ["yes_no", "choice"].includes(t.kind) ? t.answers.map((r) => r.v).sort().join("|") : null);
    box.innerHTML = x.groups.map((g) => { const rows = g.terms.map((t) => [t, other[t.id]]).filter(([t, u]) => has(t) || (u && has(u))); return rows.length ? `<h3 class="topic">${esc(g.name)}</h3><div class="table-wrap"><table class="pair"><thead><tr><th scope="col">Term</th><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th></tr></thead><tbody>${rows.map(([t, u]) => { const d = short(t) && short(u) && short(t) !== short(u) ? ' class="diff"' : ""; return `<tr><th scope="row">${esc(t.name)}</th><td${d}>${drawn(t, false)}</td><td${d}>${u ? drawn(u, false) : NONE}</td></tr>`; }).join("")}</tbody></table></div>` : ""; }).join(""); opens(box);
  }

  /* ---- One issuer ---- */
  const top5 = (t) => (t && t.answers ? t.answers.slice(0, 5) : []);
  const brief = (t) => (t.length > 180 ? t.slice(0, 180).replace(t.slice(60, 180).includes(",") ? /,[^,]*$/ : /\s+\S*$/, "") + "…" : t);
  function extras(d, found) {
    const T = Object.fromEntries(found.groups.flatMap((g) => g.terms).map((t) => [t.id, t])), text = (id) => T[id]?.answers?.[0], pages = (id) => text(id)?.p;
    const list = (title, id, note) => { const t = T[id], rows = top5(t).filter((r) => r.n); return rows.length ? `<section class="panel"><h2>${title}</h2><p class="desc">${note}</p><div class="table-wrap"><table><tbody>${rows.map((r) => `<tr><th scope="row" style="width:56%;font-weight:500">${esc(r.n)}</th><td>${esc(r.v)}</td><td class="page">${r.p ? "p. " + r.p : ""}</td></tr>`).join("")}</tbody></table></div></section>` : ""; };
    const facts = (title, rows) => { const on = rows.filter(([, id]) => text(id)); return on.length ? `<section class="panel"><h2>${title}</h2><div class="table-wrap" style="margin-top:10px"><table><tbody>${on.map(([n, id]) => `<tr><th scope="row" style="width:38%;font-weight:500;color:#52657d">${n}</th><td>${esc(brief(text(id).v))}</td><td class="page">${pages(id) ? "p. " + pages(id) : ""}</td></tr>`).join("")}</tbody></table></div></section>` : ""; };
    const cards = [facts("This sale", [["What it pays for", "use_of_proceeds"], ["Purpose", "new_money_or_refunding"], ["Interest paid", "interest_payment_schedule"], ["First call date", "first_call_date"], ["Federal tax status", "federal_tax_status"], ["Bank qualified", "bank_qualified"], ["Delivery date", "delivery_date"]]),
      facts("Tax base and economy", [["Full market value", "full_market_value"], ["Taxable value", "taxable_assessed_value"], ["Tax rate", "total_tax_rate"], ["Top ten taxpayers", "top_ten_taxpayer_share"], ["Median household income", "median_household_income"], ["Income per person", "per_capita_income"], ["Unemployment", "unemployment_rate"]]),
      list("Largest taxpayers", "top_taxpayers", "Taxable value, or share of the tax base."), list("Largest employers", "largest_employers", "Type of employer and number of jobs."),
      facts("Debt and retirement costs", [["Direct and overlapping debt", "total_direct_and_overlapping_debt"], ["Approved, not issued", "authorized_unissued_debt"], ["Yearly debt service", "total_annual_debt_service"], ["Retiree health liability", "net_opeb_liability"], ["Retiree health funding", "opeb_funding"], ["Pension liability", "net_pension_liability"]]),
      facts("Who’s involved", [["Underwriter or buyer", "underwriter_or_purchaser"], ["Municipal advisor", "municipal_advisor"], ["Bond counsel", "bond_counsel"], ["Paying agent", "paying_agent"], ["Government", "form_of_government"]])].filter(Boolean);
    // Each card goes to the shorter column. Heights are estimated from the text, since this tab may be hidden while it loads.
    const tall = (el) => [...el.querySelectorAll("tr")].reduce((n, r) => n + 40 + Math.floor((r.cells[1]?.textContent.length || 0) / 42) * 18, 0) + el.querySelectorAll(".bars, .years").length * 190, sides = [$("left"), $("right")], heights = sides.map(tall);
    cards.forEach((c) => { const n = heights[0] <= heights[1] ? 0 : 1, box = document.createElement("div"); box.className = "extra-card"; box.innerHTML = c; sides[n].append(box); heights[n] += tall(box) + 90; });
  }
  function terms(found) {
    const all = found.groups.flatMap((g) => g.terms), full = all.filter(has).length, box = $("p-terms");
    box.innerHTML = `<section class="panel"><div class="head" style="margin:0 0 12px"><div><h2 style="font-size:17px">All terms</h2><p class="desc" style="margin:0">${full} of ${all.length} terms have an answer from this statement, each with its page and the words it came from.</p></div>
      <div class="row" style="margin:0"><label>Search<input id="find" type="search" placeholder="Taxpayers, call price, litigation"></label><label class="check"><input id="gone" type="checkbox"> Show the ${all.length - full} without an answer</label></div></div>
      <nav class="topics" aria-label="Topics">${found.groups.map((g) => { const n = g.terms.filter(has).length; return `<a href="#t-${g.id}" data-g="${g.id}">${esc(g.name)} <span>${n}</span></a>`; }).join("")}</nav></section><p class="desc" id="nothing" hidden>No terms match that search.</p>
      ${found.groups.map((g) => `<section class="panel" id="t-${g.id}"><h2>${esc(g.name)}</h2><div class="table-wrap" style="margin-top:10px"><table class="terms"><tbody>${g.terms.map((t) => `<tr data-has="${has(t) ? 1 : 0}"><th scope="row">${esc(t.name)}${flag(t)}</th><td>${drawn(t)}</td></tr>`).join("")}</tbody></table></div></section>`).join("")}`;
    const words = new Map([...box.querySelectorAll(".terms tr")].map((r) => [r, (r.closest("section").querySelector("h2").textContent + " " + r.textContent).toLowerCase()]));
    const sift = () => { const want = $("find").value.toLowerCase().split(/\s+/).filter(Boolean); let any = false;
      box.querySelectorAll("section[id]").forEach((s) => { let left = 0; s.querySelectorAll(".terms > tbody > tr").forEach((r) => { const on = (r.dataset.has === "1" || $("gone").checked) && want.every((w) => words.get(r).includes(w)); r.hidden = !on; left += on; }); s.hidden = !left; any ||= !!left; const link = box.querySelector(`[data-g="${s.id.slice(2)}"]`); link.hidden = !left; }); $("nothing").hidden = any; };
    $("find").oninput = $("gone").onchange = sift; sift(); opens(box);
    box.querySelectorAll(".topics a").forEach((a) => (a.onclick = (e) => { e.preventDefault(); $("t-" + a.dataset.g).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }));
  }
  let tab = "overview";
  async function fill(d) {
    $("extras").innerHTML = '<p class="desc">Loading more…</p>'; $("p-terms").innerHTML = '<p class="desc">Loading every term…</p>';
    let found; try { found = await details(d.id); } catch (e) { if ($("who").value === d.id) { $("extras").innerHTML = ""; $("p-terms").innerHTML = '<p class="banner">The terms did not load. Please refresh.</p>'; } return; }
    if ($("who").value !== d.id) return; // another issuer was picked while this one loaded
    $("extras").innerHTML = ""; extras(d, found); terms(found);
  }
  function issuer(d) {
    const top = Math.max(1, ...d.balance.map((r) => r[1])), byYear = {}; d.maturities.forEach(([t, n]) => (byYear[t.slice(0, 4)] = (byYear[t.slice(0, 4)] || 0) + n));
    const ys = Object.entries(byYear).sort(), peak = ys.reduce((m, y) => (y[1] > m[1] ? y : m), ["", 0]), terms = [["Pledge", d.pledge], ["Promise to levy", d.covenant], ["Limit on raising the levy", d.levy], ["Payment priority", d.priority], ["Insurance", insured(d) ? d.insurance : null], ["Early redemption", d.call], ["If it doesn’t pay", d.remedies], ["Bankruptcy", d.bankruptcy], ["Past defaults", d.defaults]];
    const stat = (n, v, s) => `<div><span>${n}</span><strong>${v || "—"}</strong><span>${v ? s : "Not in document"}</span></div>`;
    const tabs = [["overview", "Overview"], ["terms", `All terms (${d.found})`]];
    $("issuer").innerHTML = `<section class="panel"><div class="head"><div><h2>${esc(d.full)}</h2><p class="sub" style="margin:2px 0 0">${usd(num(d.par))} offered. Official statement dated ${day(d.date)}.</p></div><div class="chips"><span class="chip">${esc(d.pledge?.t)}</span><span class="chip${/cut|negative/i.test(d.rating[1]) ? " warn" : ""}">${esc(d.rating.filter(Boolean).join(". "))}</span>${insured(d) ? '<span class="chip">Some bonds insured</span>' : ""}</div></div>
      <div class="glance">${stat("Net direct debt", usd(num(d.net)), pct(d.burden, 2) + " of full value")}${stat("Debt limit used", pct(d.used), usd(num(d.room)) + " of room left")}${stat("Unassigned reserves", usd(num(d.unassigned)), pct(d.reserve) + " of revenue")}${stat("Latest result", d.res && usd(d.res[1]), "General fund, fiscal " + (d.res && d.res[0]))}${stat("Taxes collected", d.collect && d.collect.v.toFixed(1) + "%", d.collect?.calc ? "Calculated from the levy" : "Latest full year")}</div></section>
      <div class="tabs" role="group" aria-label="View">${tabs.map(([id, n]) => `<button class="tab${id === tab ? " active" : ""}" aria-pressed="${id === tab}" data-tab="${id}">${n}</button>`).join("")}</div>
      <div id="p-overview"${tab === "overview" ? "" : " hidden"}><div class="two"><div id="left"><section class="panel"><h2>What backs the bonds</h2><p class="desc">Page numbers are for the official statement file.</p><div class="table-wrap"><table><tbody>${terms.map(([n, t]) => `<tr><th scope="row" style="width:26%;font-weight:500;color:#52657d">${n}</th><td>${t ? esc(t.t[0].toUpperCase() + t.t.slice(1)) : NONE}</td><td class="page">${t ? "p. " + t.p : ""}</td></tr>`).join("")}</tbody></table></div></section></div>
      <div id="right"><section class="panel"><h2>General fund balance</h2>${d.balance.length ? `<div class="bars">${[...d.balance].sort().map(([y, n]) => `<div><b style="font-weight:500">${usd(n)}</b><i style="height:${Math.max(2, Math.round((n / top) * 110))}px"></i><span>${esc(y)}</span></div>`).join("")}</div>` : `<p class="desc">Not in the document.</p>`}</section>
      <section class="panel"><h2>Bond repayment by year</h2>${ys.length ? `<div class="years" role="img" aria-label="Principal due each year from ${ys[0][0]} to ${ys[ys.length - 1][0]}, highest in ${peak[0]} at ${usd(peak[1])}">${ys.map(([y, n]) => `<i title="${y}: ${usd(n)}" style="height:${Math.max(2, Math.round((n / peak[1]) * 108))}px"></i>`).join("")}</div><p class="ends"><span>${ys[0][0]}</span><span>Most in ${peak[0]}: ${usd(peak[1])}</span><span>${ys[ys.length - 1][0]}</span></p>` : `<p class="desc">No long-term bonds in this sale. The notes are due ${d.final ? day(d.final.t) : "within a year"}.</p>`}</section></div></div><div id="extras"></div></div><div id="p-terms"${tab === "terms" ? "" : " hidden"}></div>`;
    $("issuer").querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; $("issuer").querySelectorAll("[data-tab]").forEach((o) => { o.classList.toggle("active", o === b); o.setAttribute("aria-pressed", o === b); $("p-" + o.dataset.tab).hidden = o !== b; }); }));
    fill(d);
  }

  async function start() {
    fetch("/capmarkets/munis/sidebar.html").then((r) => r.text()).then((t) => ($("sidebar-placeholder").innerHTML = t));
    let all; try { const r = await fetch(API, { credentials: "include", cache: "no-store" }); if (!r.ok) throw 0; all = (await r.json()).deals.map(work); if (!all.length) { $("banner").textContent = "No muni deals have been processed yet."; $("banner").hidden = false; return; } } catch (e) { $("banner").textContent = "The muni data did not load. Please refresh."; $("banner").hidden = false; return; }
    const pick = (id, on) => { $(id).innerHTML = all.map((d) => `<option value="${esc(d.id)}"${d.id === on ? " selected" : ""}>${esc(d.full)}</option>`).join(""); };
    if ($("matrix")) {
      matrix(all); pick("a", all[0].id); pick("b", (all[1] || all[0]).id); sides(all); let every = false; const both = () => { sides(all); if (every) allSides(all); }; $("a").onchange = $("b").onchange = both;
      $("show-every").onclick = () => { every = !every; $("show-every").setAttribute("aria-expanded", every); $("show-every").textContent = every ? "Hide all terms" : "Show all terms"; $("every").hidden = !every; if (every) allSides(all); };
      document.querySelectorAll(".tab[data-view]").forEach((t) => (t.onclick = () => document.querySelectorAll(".tab[data-view]").forEach((o) => { const on = o === t; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on); $(o.dataset.view).hidden = !on; })));
    } else {
      const asked = new URLSearchParams(location.search).get("id"), first = all.find((d) => d.id === asked) || all[0]; pick("who", first.id); issuer(first);
      $("who").onchange = () => { issuer(all.find((d) => d.id === $("who").value)); history.replaceState(null, "", "?id=" + $("who").value); };
    }
  }
  document.addEventListener("DOMContentLoaded", start);
})();
