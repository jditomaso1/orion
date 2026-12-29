/* Munis: Deal Compare and Issuers. Reads muni data only. */
(() => {
  const $ = (id) => document.getElementById(id), esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (f) => (f ? f.v : null), ratio = (a, b) => (a != null && b ? a / b : null);
  const usd = (n) => { if (n == null) return ""; const a = Math.abs(n), s = n < 0 ? "−" : ""; return s + "$" + (a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : Math.round(a).toLocaleString("en-US")); };
  const pct = (n, d = 1) => (n == null ? "" : (n * 100).toFixed(d) + "%"), day = (t) => new Date(t + "T12:00:00").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const last = (rows) => (rows.length ? rows.reduce((a, b) => (b[0] > a[0] ? b : a)) : null), NONE = '<span class="none">Not in document</span>', show = (text) => text || NONE;
  const work = (d) => { const rev = last(d.revenues), res = last(d.result); return { ...d, rev, res, burden: ratio(num(d.net), num(d.full_value)), each: ratio(num(d.net), num(d.pop)), allBurden: ratio(num(d.all), num(d.full_value)), reserve: ratio(num(d.unassigned), rev && rev[1]),
    used: d.limit && d.room ? 1 - d.room.v / d.limit.v : null, tax: (d.pledge?.t || "").replace(/ tax GO/, "") }; };

  /* ---- Matrix. "Worse" says which end is weaker, so shading marks the weakest one, not just any extreme. ---- */
  const COLS = [
    ["Issuer", (d) => d.name, (d) => `<a class="link" href="issuers.html?id=${esc(d.id)}">${esc(d.name)}</a><small>${esc(d.kind)}, pop. ${num(d.pop)?.toLocaleString("en-US") ?? "not given"}</small>`],
    ["Tax pledge", (d) => d.tax, (d) => esc(d.tax)],
    ["Rating", (d) => d.rating[0], (d) => esc(d.rating[0]) + (d.rating[1] ? `<small>${esc(d.rating[1])}</small>` : "")],
    ["Offered", (d) => num(d.par), (d) => usd(num(d.par))],
    ["Net debt to full value", (d) => d.burden, (d) => pct(d.burden, 2), "high"],
    ["Net debt per person", (d) => d.each, (d) => usd(d.each), "high"],
    ["Reserves to revenue", (d) => d.reserve, (d) => pct(d.reserve), "low"],
    ["Latest general fund result", (d) => d.res && d.res[1], (d) => (d.res ? (d.res[1] > 0 ? "+" : "") + usd(d.res[1]) + `<small>Fiscal ${esc(d.res[0])}</small>` : ""), ""],
    ["Taxes collected", (d) => num(d.collect), (d) => (d.collect ? d.collect.v.toFixed(1) + "%" + (d.collect.calc ? "<small>Calculated</small>" : "") : ""), "low"]
  ];
  let sorted = [3, -1];
  function matrix(all) {
    const [c, way] = sorted, rows = [...all].sort((a, b) => { const x = COLS[c][1](a), y = COLS[c][1](b); return x == null ? 1 : y == null ? -1 : (x < y ? -1 : x > y ? 1 : 0) * way; });
    const weakest = COLS.map(([, get, , worse]) => { const v = all.map(get).filter((x) => x != null); return worse && v.length > 2 ? Math[worse === "high" ? "max" : "min"](...v) : null; });
    $("matrix").innerHTML = `<table><thead><tr>${COLS.map(([t], i) => `<th scope="col" aria-sort="${i === c ? (way > 0 ? "ascending" : "descending") : "none"}"><button class="sort" data-c="${i}">${t}${i === c ? (way > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead><tbody>${rows.map((d) =>
      `<tr>${COLS.map(([, get, draw], i) => { const odd = weakest[i] != null && get(d) === weakest[i] ? ' class="odd"' : ""; return i ? `<td${odd}>${show(draw(d))}</td>` : `<th scope="row">${draw(d)}</th>`; }).join("")}</tr>`).join("")}</tbody></table>`;
    $("matrix").querySelectorAll(".sort").forEach((b) => (b.onclick = () => { const i = +b.dataset.c; sorted = [i, i === sorted[0] ? -sorted[1] : i < 3 ? 1 : -1]; matrix(all); $("matrix").querySelector(`[data-c="${i}"]`).focus(); }));
  }

  /* ---- Side by side ---- */
  const far = (a, b, by) => a != null && b != null && Math.abs(a - b) >= by;
  const PARTS = [
    ["What backs the bonds", [["Tax pledge", (d) => esc(d.pledge?.t), (a, b) => a.tax !== b.tax], ["Rating", (d) => esc(d.rating.filter(Boolean).join(", ")), (a, b) => a.rating[0] !== b.rating[0]], ["Bond insurance", (d) => (insured(d) ? "Yes" : "None stated"), (a, b) => insured(a) !== insured(b)]]],
    ["What it owes", [["Net direct debt", (d) => usd(num(d.net))], ["Net debt to full value", (d) => pct(d.burden, 2), (a, b) => far(a.burden, b.burden, 0.005)], ["Net debt per person", (d) => usd(d.each), (a, b) => far(a.each, b.each, 500)], ["Debt limit used", (d) => pct(d.used), (a, b) => far(a.used, b.used, 0.1)], ["Retiree health liability", (d) => usd(num(d.opeb))]]],
    ["What it has", [["General fund revenue", (d) => (d.rev ? `${usd(d.rev[1])} (${esc(d.rev[0])})` : "")], ["Unassigned reserves", (d) => usd(num(d.unassigned))], ["Reserves to revenue", (d) => pct(d.reserve), (a, b) => far(a.reserve, b.reserve, 0.1)], ["General fund result", (d) => (d.res ? `${d.res[1] > 0 ? "+" : ""}${usd(d.res[1])} (${esc(d.res[0])})` : ""), (a, b) => a.res && b.res && a.res[1] > 0 !== b.res[1] > 0],
      ["Top ten taxpayers", (d) => (d.top10 ? d.top10.v.toFixed(1) + "% of tax base" : ""), (a, b) => far(num(a.top10), num(b.top10), 5)], ["Taxes collected", (d) => (d.collect ? d.collect.v.toFixed(1) + "%" : ""), (a, b) => far(num(a.collect), num(b.collect), 2)]]],
    ["Bond terms", [["Total offered", (d) => usd(num(d.par))], ["Final maturity", (d) => (d.final ? day(d.final.t) : "")]]]
  ];
  const insured = (d) => !!d.insurance && !/none/i.test(d.insurance.t);
  function sides(all) {
    const a = all.find((d) => d.id === $("a").value), b = all.find((d) => d.id === $("b").value);
    $("sides").innerHTML = PARTS.map(([t, rows]) => `<h2 style="font-size:15px;margin:16px 0 6px">${t}</h2><div class="table-wrap"><table><tbody>${rows.map(([n, draw, apart]) => { const c = apart && a !== b && apart(a, b) ? ' class="diff"' : ""; return `<tr><th scope="row" style="width:34%;font-weight:500;color:#52657d">${n}</th><td${c} style="width:33%">${show(draw(a))}</td><td${c}>${show(draw(b))}</td></tr>`; }).join("")}</tbody></table></div>`).join("");
  }

  /* ---- One issuer ---- */
  function issuer(d) {
    const top = Math.max(1, ...d.balance.map((r) => r[1])), byYear = {}; d.maturities.forEach(([t, n]) => (byYear[t.slice(0, 4)] = (byYear[t.slice(0, 4)] || 0) + n));
    const ys = Object.entries(byYear).sort(), peak = ys.reduce((m, y) => (y[1] > m[1] ? y : m), ["", 0]), terms = [["Pledge", d.pledge], ["Promise to levy", d.covenant], ["Limit on raising the levy", d.levy], ["Payment priority", d.priority], ["Insurance", insured(d) ? d.insurance : null], ["Early redemption", d.call], ["If it doesn’t pay", d.remedies], ["Bankruptcy", d.bankruptcy], ["Past defaults", d.defaults]];
    const stat = (n, v, s) => `<div><span>${n}</span><strong>${v || "—"}</strong><span>${v ? s : "Not in document"}</span></div>`;
    $("issuer").innerHTML = `<section class="panel"><div class="head"><div><h2>${esc(d.full)}</h2><p class="sub" style="margin:2px 0 0">${usd(num(d.par))} offered. Official statement dated ${day(d.date)}.</p></div><div class="chips"><span class="chip">${esc(d.pledge?.t)}</span><span class="chip${/cut|negative/i.test(d.rating[1]) ? " warn" : ""}">${esc(d.rating.filter(Boolean).join(". "))}</span>${insured(d) ? '<span class="chip">Some bonds insured</span>' : ""}</div></div>
      <div class="glance">${stat("Net direct debt", usd(num(d.net)), pct(d.burden, 2) + " of full value")}${stat("Debt limit used", pct(d.used), usd(num(d.room)) + " of room left")}${stat("Unassigned reserves", usd(num(d.unassigned)), pct(d.reserve) + " of revenue")}${stat("Latest result", d.res && usd(d.res[1]), "General fund, fiscal " + (d.res && d.res[0]))}${stat("Taxes collected", d.collect && d.collect.v.toFixed(1) + "%", d.collect?.calc ? "Calculated from the levy" : "Latest full year")}</div></section>
      <div class="two"><section class="panel"><h2>What backs the bonds</h2><p class="desc">Page numbers are for the official statement file.</p><div class="table-wrap"><table><tbody>${terms.map(([n, t]) => `<tr><th scope="row" style="width:26%;font-weight:500;color:#52657d">${n}</th><td>${t ? esc(t.t) : NONE}</td><td class="page">${t ? "p. " + t.p : ""}</td></tr>`).join("")}</tbody></table></div></section>
      <div><section class="panel"><h2>General fund balance</h2>${d.balance.length ? `<div class="bars">${[...d.balance].sort().map(([y, n]) => `<div><b style="font-weight:500">${usd(n)}</b><i style="height:${Math.max(2, Math.round((n / top) * 110))}px"></i><span>${esc(y)}</span></div>`).join("")}</div>` : `<p class="desc">Not in the document.</p>`}</section>
      <section class="panel"><h2>Bond repayment by year</h2>${ys.length ? `<div class="years" role="img" aria-label="Principal due each year from ${ys[0][0]} to ${ys[ys.length - 1][0]}, highest in ${peak[0]} at ${usd(peak[1])}">${ys.map(([y, n]) => `<i title="${y}: ${usd(n)}" style="height:${Math.max(2, Math.round((n / peak[1]) * 108))}px"></i>`).join("")}</div><p class="ends"><span>${ys[0][0]}</span><span>Most in ${peak[0]}: ${usd(peak[1])}</span><span>${ys[ys.length - 1][0]}</span></p>` : `<p class="desc">No long-term bonds in this sale. The notes are due ${d.final ? day(d.final.t) : "within a year"}.</p>`}</section></div></div>`;
  }

  async function start() {
    fetch("/capmarkets/munis/sidebar.html").then((r) => r.text()).then((t) => ($("sidebar-placeholder").innerHTML = t));
    let all; try { const r = await fetch("https://api.private-credit.ai/data/munis", { credentials: "include", cache: "no-store" }); if (!r.ok) throw 0; all = (await r.json()).deals.map(work); if (!all.length) { $("banner").textContent = "No muni deals have been processed yet."; $("banner").hidden = false; return; } } catch (e) { $("banner").textContent = "The muni data did not load. Please refresh."; $("banner").hidden = false; return; }
    const pick = (id, on) => { $(id).innerHTML = all.map((d) => `<option value="${esc(d.id)}"${d.id === on ? " selected" : ""}>${esc(d.full)}</option>`).join(""); };
    if ($("matrix")) {
      matrix(all); pick("a", all[0].id); pick("b", (all[1] || all[0]).id); sides(all); $("a").onchange = $("b").onchange = () => sides(all);
      document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => document.querySelectorAll(".tab").forEach((o) => { const on = o === t; o.classList.toggle("active", on); o.setAttribute("aria-pressed", on); $(o.dataset.view).hidden = !on; })));
    } else {
      const asked = new URLSearchParams(location.search).get("id"), first = all.find((d) => d.id === asked) || all[0]; pick("who", first.id); issuer(first);
      $("who").onchange = () => { issuer(all.find((d) => d.id === $("who").value)); history.replaceState(null, "", "?id=" + $("who").value); };
    }
  }
  document.addEventListener("DOMContentLoaded", start);
})();
