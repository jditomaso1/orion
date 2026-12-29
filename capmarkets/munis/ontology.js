/* Munis Ontology: the strongest links between issuers, how the pieces of a GO bond feed each other, and which issuers are alike. */
(() => {
  const API = "https://api.private-credit.ai/data/munis", $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const usd = (n) => { if (n == null) return ""; const a = Math.abs(n), s = n < 0 ? "−" : ""; return s + "$" + (a >= 1e12 ? (a / 1e12).toFixed(2) + "T" : a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : Math.round(a).toLocaleString("en-US")); };
  const pct = (n, d = 1) => (n == null || !isFinite(n) ? "" : (n * 100).toFixed(d) + "%"), last = (rows) => (rows?.length ? rows.reduce((a, b) => (b[0] > a[0] ? b : a)) : null), v = (f) => (f ? f.v : null);
  const get = (path) => fetch(API + path, { credentials: "include", cache: "no-store" }).then((r) => { if (!r.ok) throw 0; return r.json(); });

  /* ---- Strongest links: real names and laws first, since a shared range is a weaker tie ---- */
  const SAY = { "m:taxpayer": "a top ten taxpayer in", "m:overlap": "taxes the same property as", "m:counsel": "", "m:municipal_advisor": "advises", "m:bond_counsel": "bond counsel to", "m:underwriter_or_purchaser": "bought bonds from", "m:pension": "the pension system for", "m:law": "governs" };
  let shared = [], names = new Map(), whole = null;
  window.OrionMuniLinks = (network) => {
    names = new Map(network.deals.map((d) => [d.file_id, d.name.replace(/^(City|Town|Village|County) of /, "")])); const order = ["m:overlap", "m:taxpayer", "m:municipal_advisor", "m:bond_counsel", "m:underwriter_or_purchaser", "m:law", "m:pension"];
    if (network.deals.length < 2 || network.nodes.filter((n) => n.kind === "company").length < 2) return;
    whole = network; if (!$("part-patterns").hidden) patterns();
    shared = network.nodes.filter((n) => n.kind === "answer" && n.where.length > 1);
    const field = (n) => n.id.split(":").slice(1, 3).join(":"), rows = network.nodes.filter((n) => n.kind === "answer" && order.includes(field(n)) && new Set(n.where.map((w) => w.deal)).size > 1);
    const best = order.flatMap((id) => rows.filter((n) => field(n) === id).sort((a, b) => b.where.length - a.where.length).slice(0, id === "m:law" || id === "m:pension" ? 1 : 2));
    $("strongest").innerHTML = best.map((n) => { const who = n.where.filter((w) => w.item !== "This issuer").map((w) => names.get(w.deal)), all = n.where.length; return `<button class="strong" type="button" data-id="${esc(n.id)}">${esc(n.label)}<small>${esc(SAY[field(n)])} ${esc(all > 5 ? `${all} issuers` : who.length > 1 ? who.slice(0, -1).join(", ") + " and " + who[who.length - 1] : who[0])}</small></button>`; }).join("") || '<div class="placeholder">No shared names yet.</div>';
  };

  /* ---- How a bond works ---- */
  // Row by row. `to` is the arrow out of the block, `terms` are the stored answers shown when it is chosen.
  const BLOCKS = [
    { id: "economy", share: "pop household jobless", name: "Economy", to: ["down", "supports", "Tax base"], big: (d) => usd(v(d.household) ?? v(d.income)), small: (d) => (d.household ? "Median household income" : d.income ? "Income per person" : "Income not in document"), story: "Jobs and incomes decide what property is worth and whether owners can pay their taxes.", terms: ["population", "median_household_income", "per_capita_income", "unemployment_rate", "largest_employers"] },
    { id: "cap", share: "pledge_type law", name: "Limit on raising taxes", to: ["down", "caps", "Property tax"], big: (d) => (/unlimited/i.test(d.pledge?.t) ? "Bonds unlimited" : d.pledge ? "Limited" : ""), small: (d) => d.pledge?.t || "Pledge not in document", story: "The law may cap how fast the levy can grow. What matters most is whether that cap also applies to the tax that pays these bonds.", terms: ["pledge_type", "general_tax_limits", "pledged_tax_rate_limit", "levy_outside_general_limits", "unused_tax_capacity"] },
    { id: "aid", share: "oversight", name: "State aid and oversight", to: ["down", "adds to", "General fund"], big: (d, t) => (t.state_and_federal_aid ? "Receives aid" : ""), small: (d, t) => (/comptroller|control board|fiscal stress/i.test(t.state_oversight?.answers?.[0].v) ? "State watches its finances" : "Also covers state oversight"), story: "State money adds to the budget, and a late state budget can delay it. The state also watches the finances.", terms: ["state_and_federal_aid", "state_oversight", "state_support", "one_time_measures"] },
    { id: "limit", share: "limit", name: "Legal debt limit", to: ["down", "caps", "Debt"], big: (d) => (d.limit && d.room ? pct(1 - d.room.v / d.limit.v) + " used" : ""), small: (d) => (d.room ? usd(d.room.v) + " of room left" : "Limit not in document"), story: "The law caps how much can be borrowed. Room left shows how much more debt could come.", terms: ["legal_debt_limit", "legal_debt_margin", "debt_limit_exemptions", "authorized_unissued_debt", "future_borrowing_plans"] },
    { id: "rights", share: "priority remedies bankruptcy defaults", name: "Legal protection", to: ["down", "protects", "Bondholder"], big: (d) => (/first revenue/i.test(d.priority?.t) ? "First claim" : /no statutory/i.test(d.priority?.t) ? "No priority" : d.priority ? "See terms" : ""), small: (d) => (/first revenue/i.test(d.priority?.t) ? "On revenues, by law" : d.priority ? "Payment priority" : "Priority not in document"), story: "What the law gives a bondholder if a payment is missed: who gets paid first, whether they can sue, and whether the issuer can file for bankruptcy.", terms: ["payment_priority", "lien_on_taxes", "bondholder_remedies", "bankruptcy_access", "acceleration_right", "past_defaults"] },
    { id: "base", share: "wealth", name: "Tax base", main: 1, to: ["right", "feeds", "Property tax"], big: (d) => usd(v(d.full_value)), small: () => "Full market value", story: "Everything starts here: the value of the homes, stores, offices and land that can be taxed.", terms: ["full_market_value", "taxable_assessed_value", "assessed_value_history", "tax_base_mix", "tax_exempt_or_abated"] },
    { id: "tax", share: "collect", name: "Property tax", main: 1, to: ["right", "fills", "General fund"], big: (d) => (d.collect ? d.collect.v.toFixed(1) + "%" : ""), small: () => "Collected in the year", story: "The issuer sets a rate and sends the bills. The share collected on time is one of the clearest signs of health.", terms: ["total_tax_rate", "overlapping_tax_rate", "current_collection_rate", "collection_history", "delinquency_process", "tax_levy_covenant"] },
    { id: "fund", share: "reserves result", name: "General fund", main: 1, to: ["right", "pays", "Debt"], big: (d) => usd(last(d.revenues)?.[1]), small: (d) => (d.unassigned && last(d.revenues) ? pct(d.unassigned.v / last(d.revenues)[1]) + " held in reserve" : "A year of revenue"), story: "Taxes and other income land here and pay for police, roads and debt. Reserves are the cushion for a bad year.", terms: ["general_fund_revenues", "general_fund_expenditures", "general_fund_result", "general_fund_balance", "unassigned_fund_balance", "fund_balance_policy", "current_budget"] },
    { id: "debt", share: "burden", name: "Debt", main: 1, to: ["right", "repays", "Bondholder"], big: (d) => usd(v(d.net)), small: (d) => (d.net && d.full_value ? pct(d.net.v / d.full_value.v, 2) + " of full value" : "Net direct debt"), story: "Everything already borrowed, plus this sale. It is paid from the general fund, or from a tax raised for it.", terms: ["net_direct_debt", "direct_go_debt", "total_direct_and_overlapping_debt", "total_annual_debt_service", "debt_service_by_year", "short_term_debt"] },
    { id: "holder", share: "final first_call", name: "Bondholder", main: 1, big: (d) => (d.final ? "Paid by " + d.final.t.slice(0, 4) : ""), small: (d) => (d.maturities.length ? `${d.maturities.length} payment${d.maturities.length > 1 ? "s" : ""} of principal` : "Final maturity"), story: "The investor. Principal comes back on a schedule, and some bonds can be paid off early.", terms: ["maturity_schedule", "final_maturity_date", "interest_payment_schedule", "optional_redemption", "federal_tax_status", "annual_disclosure_deadline"] },
    { id: "neighbors", share: "overlap", name: "Other governments", to: ["up", "also tax", "Tax base"], big: (d) => usd(v(d.overlap)), small: (d) => (d.overlap ? "Their debt, same taxpayers" : "Not in document"), story: "Counties, schools and districts borrow against the same property. Their debt lands on the same owners.", terms: ["overlapping_debt", "overlapping_debt_detail", "overlapping_tax_rate"] },
    { id: "payers", share: "taxpayer top10", name: "Largest taxpayers", to: ["up", "pay", "Property tax"], big: (d) => (d.top10 ? d.top10.v.toFixed(1) + "%" : ""), small: (d) => (d.top10 ? "Of the base, top ten" : "Not in document"), story: "If a few owners hold much of the base, one closing or one appeal can hurt.", terms: ["top_ten_taxpayer_share", "top_taxpayers", "valuation_appeals"] },
    { id: "retire", share: "pension opeb opeb_size", name: "Pensions and retiree health", to: ["up", "draw on", "General fund"], big: (d) => usd(v(d.opeb)), small: (d) => (d.opeb ? "Owed for retiree health" : "Not in document"), story: "Promises to workers compete with bondholders for the same general fund money.", terms: ["pension_plans", "net_pension_liability", "pension_funded_ratio", "pension_contribution", "net_opeb_liability", "opeb_funding"] },
    { id: "sale", share: "par underwriter_or_purchaser municipal_advisor bond_counsel", name: "This sale", to: ["up", "adds to", "Debt"], big: (d) => usd(v(d.par)), small: (d) => d.purpose?.t || "Amount offered", story: "The new bonds: how much, what they pay for, and who brought them to market.", terms: ["total_par_offered", "use_of_proceeds", "new_money_or_refunding", "underwriter_or_purchaser", "municipal_advisor", "bond_counsel", "voter_approval"] },
    { id: "rating", share: "rating", name: "Rating", to: ["up", "informs", "Bondholder"], big: (d) => d.rating[0], small: (d) => d.rating[1] || (d.rating[0] ? "On these bonds" : "Not in document"), story: "The rating agencies’ view of all of the above, and any insurance that stands behind the bonds.", terms: ["bond_rating", "rating_outlook", "recent_rating_change", "credit_enhancement"] }
  ];
  let all = [], who = "", chosen = "base", kept = {};
  const terms = (id) => (kept[id] ??= get("/" + encodeURIComponent(id)).then((r) => Object.fromEntries(r.groups.flatMap((g) => g.terms).filter((t) => t.answers || t.table).map((t) => [t.id, t]))).catch((e) => { delete kept[id]; throw e; }));
  const brief = (t) => (t.length > 260 ? t.slice(0, 260).replace(/\s+\S*$/, "") + "…" : t);
  function facts(block, t) {
    const rows = block.terms.filter((id) => t[id]).map((id) => {
      const x = t[id], list = x.table ? null : x.answers.slice(0, 5), more = x.table ? 0 : x.answers.length - list.length;
      const text = x.table ? `${x.table.rows.length} years, ${esc(x.table.rows[0][0])} to ${esc(x.table.rows[x.table.rows.length - 1][0])}` : ["list", "money", "percent"].includes(x.kind) && list.length > 1 && x.answers.every((a) => a.n) ? list.map((a) => `${esc(a.n)}: ${esc(brief(a.v))}`).join("<br>") + (more ? `<br>and ${more} more` : "") : esc(brief(list[0].v));
      const p = x.table ? x.table.rows[0][x.table.rows[0].length - 1] : list[0].p; return `<tr><th scope="row">${esc(x.name)}</th><td>${text}</td><td>${p ? "p. " + p : ""}</td></tr>`;
    });
    return rows.length ? `<table class="facts"><tbody>${rows.join("")}</tbody></table>` : `<p>This statement has nothing on it.</p>`;
  }
  // The same piece in other issuers: a real name, a law, or a figure in the same range.
  function others(block, id) {
    const want = block.share.split(" ").flatMap((x) => [`a:m:${x}:`, `a:${x}:`]), found = shared.filter((n) => want.some((w) => n.id.startsWith(w)) && n.where.some((w) => w.deal === id));
    return found.map((n) => { const rest = [...new Set(n.where.map((w) => w.deal))].filter((d) => d !== id).map((d) => names.get(d)); return `<tr><th scope="row">${esc(n.label)}</th><td colspan="2" style="white-space:normal">${esc(rest.length > 4 ? rest.slice(0, 4).join(", ") + ` and ${rest.length - 4} more` : rest.join(", "))}</td></tr>`; }).join("");
  }
  async function draw() {
    const d = all.find((x) => x.id === who); let t = {}, failed = false;
    try { t = await terms(who); } catch (e) { failed = true; } if (d.id !== who) return;
    const cell = (b) => { let big = ""; try { big = b.big(d, t) || ""; } catch (e) { /* not stored for this issuer */ } return `<button type="button" class="piece${b.main ? " main" : ""}" data-block="${b.id}" aria-pressed="${b.id === chosen}"><b>${b.name}</b><strong>${esc(big || "—")}</strong><span>${esc(b.small(d, t))}</span>${b.to ? `<i class="${b.to[0]}"><u data-to="${b.to[2]}">${b.to[1]}</u></i>` : ""}</button>`; };
    $("flow").innerHTML = BLOCKS.map(cell).join("");
    $("flow").querySelectorAll("button").forEach((b) => (b.onclick = () => { chosen = b.dataset.block; draw().then(() => $("flow").querySelector(`[data-block="${chosen}"]`).focus({ preventScroll: true })); }));
    const b = BLOCKS.find((x) => x.id === chosen), into = BLOCKS.filter((x) => x.to?.[2] === b.name), line = (x) => `<tr><th scope="row">${x.name}</th><td>${x.to[1]} the ${x.to[2].toLowerCase()}</td><td>${esc((() => { try { return x.big(d, t) || "—"; } catch (e) { return "—"; } })())}</td></tr>`;
    $("story").innerHTML = `<section class="panel"><h3>${b.name}, ${esc(d.full.split(",")[0])}</h3><p>${b.story}</p>${failed ? "<p>The terms did not load. Please refresh.</p>" : facts(b, t)}<p style="margin:12px 0 0"><a style="color:#1f5fbf" href="/capmarkets/munis/issuers.html?id=${encodeURIComponent(d.id)}">Open the full issuer page</a></p></section>
      <section class="panel"><h3>What it connects to</h3><p>${into.length ? (b.to ? "What feeds into it, and what it does next." : "What feeds into it.") : "What it does next."}</p><table class="facts"><tbody>${into.map(line).join("")}${b.to ? line(b) : ""}</tbody></table>${others(b, d.id) ? `<h3 style="margin:22px 0 4px">Who else has the same</h3><table class="facts"><tbody>${others(b, d.id)}</tbody></table>` : ""}</section>`;
  }
  async function works() {
    const box = $("part-works"); if (all.length) return;
    box.innerHTML = '<p class="placeholder">Loading issuers…</p>';
    try { all = (await get("")).deals; } catch (e) { box.innerHTML = '<p class="placeholder">The muni data did not load. Please refresh.</p>'; return; }
    if (!all.length) { box.innerHTML = '<p class="placeholder">No muni deals have been processed yet.</p>'; return; }
    who = all[0].id;
    box.innerHTML = `<section class="panel works"><h2>How a general obligation bond gets paid</h2><p class="lead">The middle row follows the money from property to bondholder. Above and below are the things that hold it up or pull on it. Select a box to see what the statement says.</p>
      <label class="pick">Issuer<select id="bondIssuer">${all.map((d) => `<option value="${esc(d.id)}">${esc(d.full)}</option>`).join("")}</select></label><div class="flow" id="flow"></div></section><div class="story" id="story"></div>`;
    $("bondIssuer").onchange = (e) => { who = e.target.value; draw(); }; draw();
  }
  /* ---- Patterns: how alike the issuers are, by law and by credit ---- */
  // Terms with ranges are listed low to high, so the next range over counts as half a match.
  const LAW = { "m:state": 0, "m:law": 0, "m:priority": 0, "m:remedies": 0, "m:bankruptcy": 0, "pledge_type": 0, "m:oversight": 0 };
  const CREDIT = {
    "m:rating": ["Aaa / AAA", "Aa1 / AA+", "Aa2 / AA", "Aa3 / AA-", "A1 / A+", "A2 / A", "A3 / A-"], "m:burden": ["Under 0.5%", "0.5% to 1%", "1% to 2%", "2% or more"], "m:limit": ["Under 5%", "5% to 15%", "15% or more"],
    "m:reserves": ["Under 15%", "15% to 30%", "30% to 50%", "50% or more"], "m:result": 0, "m:opeb_size": 0, "m:collect": ["Under 95%", "95% to 99%", "99% or more"], "m:top10": ["Under 5%", "5% to 10%", "10% or more"],
    "m:wealth": ["Under $200,000", "$200,000 to $300,000", "Over $300,000"], "m:household": ["Under $100,000", "$100,000 to $125,000", "Over $125,000"], "m:jobless": ["Under 3.5%", "3.5% to 5%", "5% or more"]
  };
  const TINT = (x) => `rgba(31,95,191,${(0.05 + 0.5 * Math.max(0, (x - 0.15) / 0.85)).toFixed(2)})`;
  let looked = "";
  function table() { // term -> issuer -> its answers, with the figure behind a range
    const at = {}, title = {}, nodes = whole.nodes;
    whole.edges.forEach(([a, b]) => [[a, b], [b, a]].forEach(([t, x]) => { if (nodes[t].kind === "term" && nodes[x].kind === "answer") { const id = nodes[t].id.slice(2); title[id] = nodes[t].label; nodes[x].where.forEach((w) => { ((at[id] ??= {})[w.deal] ??= new Map()).set(nodes[x].label, w); }); } }));
    return { at, title };
  }
  function alike(at, terms, a, b) {
    let sum = 0, n = 0;
    for (const [id, order] of Object.entries(terms)) {
      const x = at[id]?.[a], y = at[id]?.[b]; if (!x || !y) continue; n++;
      if (order) { const gap = Math.abs(order.indexOf([...x.keys()][0]) - order.indexOf([...y.keys()][0])); const known = order.includes([...x.keys()][0]) && order.includes([...y.keys()][0]); sum += !known ? 0 : gap === 0 ? 1 : gap === 1 ? 0.5 : 0; }
      else { const both = [...x.keys()].filter((k) => y.has(k)).length; sum += both / new Set([...x.keys(), ...y.keys()]).size; }
    }
    return n ? sum / n : 0;
  }
  function grid(at, terms, bar) {
    const ids = whole.deals.map((d) => d.file_id), score = (a, b) => (a === b ? 1 : alike(at, terms, a, b)), mean = (A, B) => { let t = 0; A.forEach((a) => B.forEach((b) => (t += score(a, b)))); return t / A.length / B.length; };
    let sets = ids.map((x) => [x]), groups = null;
    while (sets.length > 1) { let best = [-1]; sets.forEach((A, i) => sets.slice(i + 1).forEach((B, j) => { const m = mean(A, B); if (m > best[0]) best = [m, i, i + 1 + j]; })); if (best[0] < bar && !groups) groups = sets.map((x) => [...x]); sets[best[1]] = [...sets[best[1]], ...sets[best[2]]]; sets.splice(best[2], 1); }
    const order = (groups || sets).sort((a, b) => b.length - a.length).flat(), average = Object.fromEntries(ids.map((a) => [a, ids.filter((b) => b !== a).reduce((t, b) => t + score(a, b), 0) / (ids.length - 1)]));
    return { order, score, groups: (groups || sets), average };
  }
  const and = (list) => (list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0] || "");
  function patterns() {
    const box = $("part-patterns"); if (!whole) { box.innerHTML = '<p class="placeholder">Loading patterns…</p>'; return; }
    if (whole.deals.length < 3) { box.innerHTML = '<p class="placeholder">Patterns need at least three issuers.</p>'; return; }
    const { at, title } = table(), law = grid(at, LAW, 0.6), credit = grid(at, CREDIT, 0.6), ids = whole.deals.map((d) => d.file_id); if (!ids.includes(looked)) looked = [...ids].sort((a, b) => law.average[a] - law.average[b])[0];
    const card = (name, lead, g) => {
      const low = [...ids].sort((a, b) => g.average[a] - g.average[b]), all = ids.map((x) => g.average[x]), mid = all.reduce((a, b) => a + b, 0) / all.length, gap = Math.sqrt(all.reduce((t, x) => t + (x - mid) ** 2, 0) / all.length), out = low.filter((x) => g.average[x] < mid - gap);
      const sets = g.groups.filter((x) => x.length > 1);
      return `<section class="panel lens"><h2>${name}</h2><p class="lead">${lead}</p>
        <div class="heat-wrap"><table class="heat"><thead><tr><th scope="col"><span class="sr">Issuer</span></th>${g.order.map((x, i) => `<th scope="col" title="${esc(names.get(x))}">${i + 1}</th>`).join("")}</tr></thead><tbody>${g.order.map((a, i) => `<tr${a === looked ? ' class="on"' : ""}><th scope="row"><button type="button" data-look="${esc(a)}"><em>${i + 1}</em>${esc(names.get(a))}</button></th>${g.order.map((b) => { const x = g.score(a, b); return a === b ? '<td class="self"></td>' : `<td style="--t:${TINT(x)}" title="${esc(names.get(a))} and ${esc(names.get(b))}: ${Math.round(x * 100)}% alike">${Math.round(x * 100)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
        <dl class="reads"><dt>Most alike</dt><dd>${sets.length ? sets.map((x) => esc(and(x.map((i) => names.get(i))))).join("<br>") : "No clear groups"}</dd><dt>Stands apart</dt><dd>${out.length ? esc(and(out.map((x) => names.get(x)))) : "Nobody by much"}</dd></dl></section>`;
    };
    const others = ids.filter((x) => x !== looked), apart = (terms) => Object.keys(terms).flatMap((id) => {
      const mine = at[id]?.[looked], theirs = others.filter((x) => at[id]?.[x]); if (theirs.length < 3) return [];
      const tally = {}; theirs.forEach((x) => at[id][x].forEach((w, label) => (tally[label] = (tally[label] || 0) + 1)));
      const usual = Object.entries(tally).filter(([label, n]) => n > theirs.length / 2 && !mine?.has(label)).sort((a, b) => b[1] - a[1]); if (!usual.length || (!mine && !(id in LAW))) return [];
      const said = mine ? [...mine].map(([label, w]) => esc(label) + (terms[id] && w.item && w.item !== label ? ` <small>(${esc(w.item)})</small>` : "")).join("<br>") : '<span class="none">Not in its statement</span>';
      return [[usual[0][1] / theirs.length, `<tr><th scope="row">${esc(title[id])}</th><td>${said}</td><td>${usual.map(([label, n]) => `${esc(label)} <small>(${n} of ${theirs.length})</small>`).join("<br>")}</td></tr>`]];
    }).sort((a, b) => b[0] - a[0]).map((x) => x[1]).join("");
    const part = (name, rows) => `<h3>${name}</h3>${rows ? `<table class="facts apart"><thead><tr><th scope="col">Term</th><th scope="col">${esc(names.get(looked))}</th><th scope="col">Most others</th></tr></thead><tbody>${rows}</tbody></table>` : `<p>Nothing. It matches what most others have.</p>`}`;
    box.innerHTML = `<div class="lenses">${card("By law", "How the bonds are protected: state, governing laws, tax pledge, payment priority, remedies, bankruptcy and state oversight.", law)}${card("By credit strength", "How the issuer is doing: rating, debt, reserves, tax collections, tax base, incomes and retiree health.", credit)}</div>
      <p class="scale">Each number is how alike two issuers are, out of 100. Stronger color means more alike. Figures in the next range over count as half a match. Terms that all issuers share are left out.</p>
      <section class="panel lens"><label class="pick">What sets this issuer apart<select id="lookAt">${[...ids].sort((a, b) => names.get(a).localeCompare(names.get(b))).map((x) => `<option value="${esc(x)}"${x === looked ? " selected" : ""}>${esc(names.get(x))}</option>`).join("")}</select></label><div class="lenses">${`<div>${part("By law", apart(LAW))}</div><div>${part("By credit strength", apart(CREDIT))}</div>`}</div></section>`;
    $("lookAt").onchange = (e) => { looked = e.target.value; patterns(); $("lookAt").focus(); };
    box.querySelectorAll("[data-look]").forEach((b) => (b.onclick = () => { looked = b.dataset.look; patterns(); $("lookAt").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }));
  }
  document.querySelectorAll("[data-part]").forEach((b) => (b.onclick = () => { document.querySelectorAll("[data-part]").forEach((o) => { o.setAttribute("aria-pressed", o === b); $("part-" + o.dataset.part).hidden = o !== b; }); if (b.dataset.part === "works") works(); if (b.dataset.part === "patterns") patterns(); }));
})();
