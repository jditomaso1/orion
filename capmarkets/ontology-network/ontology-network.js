/* The live ontology network. Data: GET /capmarkets/ontology-network
   The Munis page uses this same file with its own data: see ORION_ONTOLOGY in munis/ontology.html. */
(function () {
  const PAGE = window.ORION_ONTOLOGY || {};
  const ONE = PAGE.one || "deal", MANY = PAGE.many || "deals";
  const API = PAGE.api || "https://api.private-credit.ai/capmarkets/ontology-network";
  const KINDS = {
    company: { color: "#e11d48", size: 12, name: PAGE.company || "Company" },
    topic: { color: "#ea580c", size: 8, name: "Topic" },
    term: { color: "#eab308", size: 4.6, name: PAGE.term || "Credit term" },
    section: { color: "#16a34a", size: 4, name: "Section it came from" },
    answer: { color: "#2563eb", size: 2.3, name: "Answer" }
  };
  const DRAW_ORDER = ["answer", "section", "term", "topic", "company"];
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const count = value => Number(value || 0).toLocaleString();
  const short = (text, size) => (text.length > size ? text.slice(0, size - 1).trimEnd() + "…" : text);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = $("plot"), ctx = canvas.getContext("2d");

  let network = null, nodes = [], links = [], near = new Map(), byId = new Map(), simulation = null;
  let deal = "", topic = "", sharedOnly = !!PAGE.shared, names = true, selected = null, hits = null, hovered = null;
  let yaw = 0, pitch = 0, spinning = false, center = [0, 0, 0], reach3d = 1, lastFrame = 0;
  let zoom = 1, panX = 0, panY = 0, touched = false, timer = null, epoch = 0, fresh = new Set(), queued = false;

  let layout = "branches"; try { if (localStorage.getItem((PAGE.memory || "orion-ontology-layout")) === "circles") layout = "circles"; } catch (error) { /* private window */ }

  /* ---------- what to show ---------- */

  const isShared = node => node.kind !== "answer" || (node.where || []).length > 1;

  function choose() {
    const all = network.nodes, joined = all.map(() => []);
    network.edges.forEach(([a, b]) => { joined[a].push(b); joined[b].push(a); });
    let keep = new Set(all.keys());
    if (topic) {
      const start = all.findIndex(node => node.kind === "topic" && node.label === topic);
      keep = new Set([start]);
      joined[start]?.forEach(term => { keep.add(term); joined[term].forEach(answer => { if (all[answer].kind === "answer") { keep.add(answer); joined[answer].forEach(i => { if (all[i].kind === "section") keep.add(i); }); } }); });
      all.forEach((node, i) => { if (node.kind === "company" && joined[i].some(j => keep.has(j))) keep.add(i); });
    }
    if (sharedOnly && !deal) {
      keep = new Set([...keep].filter(i => isShared(all[i])));
      const used = i => joined[i].some(j => keep.has(j) && all[j].kind === "answer");
      keep = new Set([...keep].filter(i => all[i].kind !== "term" || used(i)));
      keep = new Set([...keep].filter(i => all[i].kind !== "topic" || joined[i].some(j => keep.has(j))));
    }
    const old = new Map(nodes.map(node => [node.id, node]));
    const position = new Map();
    nodes = [...keep].map(i => { const node = { ...all[i] }, before = old.get(node.id); if (before) Object.assign(node, { x: before.x, y: before.y, z: before.z }); position.set(i, node); return node; });
    links = network.edges.filter(([a, b]) => keep.has(a) && keep.has(b)).map(([a, b]) => ({ source: position.get(a), target: position.get(b) }));
    byId = new Map(nodes.map(node => [node.id, node]));
    near = new Map(nodes.map(node => [node, []]));
    links.forEach(link => { near.get(link.source).push(link.target); near.get(link.target).push(link.source); });
    nodes.forEach(node => { node.r = KINDS[node.kind].size * (node.kind === "answer" && (node.where || []).length > 1 ? 1.2 + Math.min(node.where.length, 12) * 0.06 : 1); });
    // A new dot starts beside something it is joined to, so the picture grows instead of jumping.
    nodes.forEach((node, i) => {
      if (node.x !== undefined) return;
      const neighbor = near.get(node).find(other => other.x !== undefined);
      const angle = i * 2.399963, reach = neighbor ? 12 : 14 * Math.sqrt(i + 1);
      node.x = (neighbor?.x || 0) + Math.cos(angle) * reach; node.y = (neighbor?.y || 0) + Math.sin(angle) * reach; node.z = (neighbor?.z || 0) + Math.sin(i * 1.7) * reach;
    });
    const kept = nodes.filter(node => old.has(node.id)).length;
    return kept > nodes.length * 0.6;
  }

  // The heavy arithmetic runs in layout-worker.js. If a browser cannot start it, the page does the work itself, as before.
  let worker, job = 0, glide = null;
  function helper() {
    if (worker !== undefined) return worker;
    try {
      worker = new Worker(window.ORION_LAYOUT_WORKER || "/capmarkets/ontology-network/layout-worker.js");
      worker.onerror = () => { worker = null; if (nodes.length) settle(false); };
      worker.onmessage = ({ data }) => {
        if (data.job !== job || data.spots.length !== nodes.length * 3) return;
        glide = data; if (calm && !data.done) return; draw();
      };
    } catch (error) { worker = null; }
    return worker;
  }
  function halt() { job++; glide = null; simulation?.stop(); }
  // Dots ease toward their newest positions rather than jumping.
  function ease() {
    if (!glide) return false;
    const { spots, done } = glide, step = calm ? 1 : 0.35; let furthest = 0;
    nodes.forEach((node, i) => {
      const x = spots[i * 3] - node.x, y = spots[i * 3 + 1] - node.y, z = spots[i * 3 + 2] - node.z; furthest = Math.max(furthest, Math.abs(x), Math.abs(y), Math.abs(z));
      node.x += x * step; node.y += y * step; node.z += z * step;
    });
    if (furthest < 0.4 || calm) glide = null;
    fit(); return Boolean(glide);
  }
  function settle(gentle) {
    halt();
    const degree = node => near.get(node).length;
    const companyLine = link => link.source.kind === "company" || link.target.kind === "company";
    const sharedLine = link => (link.source.where || link.target.where || []).length > 1;
    const topicLine = link => link.source.kind === "topic" || link.target.kind === "topic";
    const fewest = link => Math.min(degree(link.source), degree(link.target));
    // Branches: the tree (topic, term, answer) sets the shape, and a company pulls mostly on the answers it shares.
    // Circles: every company pulls on all of its answers, so shared ones gather in the middle.
    const shape = layout === "branches" ? {
      push: { company: -5000, topic: -900, term: -190, section: -40, answer: -24 },
      length: link => (companyLine(link) ? 90 : topicLine(link) ? 46 : 15),
      pull: link => (companyLine(link) ? (deal ? 0.012 : sharedLine(link) ? 0.05 : 0.0012) : topicLine(link) ? 0.75 : 0.8 / Math.max(1, Math.min(fewest(link), 2))),
      x: node => (node.kind === "company" ? 0.11 : 0.03), y: node => (node.kind === "company" ? 0.09 : 0.04)
    } : {
      push: { company: -5200, topic: -420, term: -75, section: -40, answer: -16 },
      length: link => (companyLine(link) ? 110 : topicLine(link) ? 42 : 18),
      pull: link => (companyLine(link) ? 0.1 : 0.8 / Math.max(1, fewest(link))),
      x: () => 0.035, y: () => 0.045
    };
    if (helper()) {
      const list = value => Float32Array.from(nodes, value), wires = value => Float32Array.from(links, value); nodes.forEach((node, i) => { node.place = i; });
      const place = end => (typeof end === "object" ? end : byId.get(end)).place;
      worker.postMessage({
        job, alpha: gentle ? 0.25 : 1, libs: [...document.querySelectorAll('script[src*="/d3-"]')].map(script => script.src),
        x: list(n => n.x), y: list(n => n.y), z: list(n => n.z), r: list(n => n.r), push: list(n => shape.push[n.kind]), pullX: list(shape.x), pullY: list(shape.y),
        from: Uint32Array.from(links, l => place(l.source)), to: Uint32Array.from(links, l => place(l.target)), length: wires(shape.length), pull: wires(shape.pull)
      });
      fit(); draw(); return;
    }
    simulation = d3.forceSimulation(nodes, 3)
      .force("link", d3.forceLink(links).distance(shape.length).strength(shape.pull))
      .force("push", d3.forceManyBody().strength(node => shape.push[node.kind]).theta(0.8).distanceMax(1100))
      .force("space", d3.forceCollide(node => node.r + 1.2).iterations(1))
      .force("x", d3.forceX().strength(shape.x)).force("y", d3.forceY().strength(shape.y)).force("z", d3.forceZ().strength(shape.x))
      .alpha(gentle ? 0.25 : 1).alphaDecay(0.03).stop();
    if (calm) { simulation.tick(gentle ? 60 : 220); fit(); draw(); return; }
    if (!gentle) simulation.tick(nodes.length > 2500 ? 40 : 60);
    fit(); draw();
    simulation.on("tick", () => { fit(); draw(); }).restart();
  }

  /* ---------- drawing ---------- */

  // Everything turns around the middle of the network. The size stays the same while it turns.
  function measure() {
    const middle = key => nodes.reduce((sum, node) => sum + node[key], 0) / Math.max(1, nodes.length);
    center = [middle("x"), middle("y"), middle("z")];
    const away = nodes.map(node => Math.hypot(node.x - center[0], node.y - center[1], node.z - center[2])).sort((a, b) => a - b);
    reach3d = Math.max(60, away[Math.floor((away.length - 1) * 0.995)] || 60);
  }
  function fit() {
    if (!nodes.length) return;
    measure(); if (touched) return;
    zoom = Math.min((canvas.clientWidth - 40) / (2 * reach3d), (canvas.clientHeight - 30) / (2 * reach3d), 3);
    panX = canvas.clientWidth / 2; panY = canvas.clientHeight / 2;
  }
  function project() {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), far = reach3d * 3.4;
    nodes.forEach(node => {
      const x = node.x - center[0], y = node.y - center[1], z = node.z - center[2];
      const side = x * cy + z * sy, back = z * cy - x * sy, up = y * cp - back * sp, depth = y * sp + back * cp;
      node.f = far / (far + depth); node.near = Math.max(0, Math.min(1, 0.5 - depth / (2 * reach3d)));
      node.sx = panX + side * node.f * zoom; node.sy = panY + up * node.f * zoom;
    });
  }
  const at = node => [node.sx, node.sy];
  const grow = () => Math.max(0.55, Math.min(2.2, 0.85 * Math.sqrt(zoom / 0.55)));
  /* ---------- similar answers: the same thing said in different words ---------- */

  let similar = false, groups = [];
  const companies = dot => near.get(dot).filter(n => n.kind === "company");
  function fingerprint(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, "0"); }
  function gather() {
    const found = new Map(nodes.filter(n => n.kind === "answer").map(n => [fingerprint(n.id), n]));
    groups = (window.ORION_SIMILAR || []).map(g => ({ ...g, dots: g.same.map(id => found.get(id)).filter(Boolean), other: found.get(g.close) })).filter(g => g.dots.length > 1);
  }
  const groupOf = node => (similar && node ? groups.find(g => g.dots.includes(node)) : null);
  const spread = (list, lit) => { list.forEach(g => g.dots.forEach(dot => { lit.add(dot); near.get(dot).forEach(n => lit.add(n)); })); return lit; };
  function matchList() {
    if (!groups.length) return `<div class="placeholder">No similar answers in this view yet. Try all deals and all topics.</div>`;
    return `<div class="placeholder"><strong>${groups.length} matches so far,</strong> picked by AI from the first ten deals. Click one to compare the wording.</div>` + groups.map(g => `<button class="linked" type="button" data-id="${esc(g.dots[0].id)}">${esc(g.say)}<br><small>${new Set(g.dots.flatMap(companies)).size} deals</small></button>`).join("");
  }
  function compare(group) {
    const quote = dot => `<div class="found"><span class="k">${esc(companies(dot).map(n => n.label).join(" and "))}</span><br><span class="v">${esc(dot.label)}</span></div>`;
    const term = near.get(group.dots[0]).find(n => n.kind === "term");
    return `<div class="detail-title">${esc(group.say)}</div><div class="detail-sub">${esc(term?.label || "")}</div><div class="found-head" style="color:#6d28d9">Means the same thing</div>${group.dots.map(quote).join("")}`
      + (group.other ? `<div class="found-head" style="color:#b45309">Close, but not a match</div>${quote(group.other)}<div class="placeholder" style="margin-top:4px"><strong>Why not:</strong> ${esc(group.why)}</div>` : "")
      + `<div class="tags"><button class="view-button" type="button" data-matches>Back to all matches</button></div>`;
  }
  function join() {
    const chosen = groupOf(selected), list = selected ? (chosen ? [chosen] : []) : hits ? [] : groups;
    ctx.strokeStyle = OrionView.mark("#7c3aed"); ctx.globalAlpha = chosen ? 0.55 : 0.16; ctx.lineWidth = 1; ctx.beginPath();
    list.forEach(g => g.dots.forEach(dot => companies(dot).forEach(n => { ctx.moveTo(dot.sx, dot.sy); ctx.lineTo(n.sx, n.sy); }))); ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.setLineDash([2, 4]); ctx.lineCap = "round"; ctx.beginPath();
    list.forEach(g => g.dots.forEach((a, i) => g.dots.slice(i + 1).forEach(b => { ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); }))); ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = "butt";
  }

  // What stays bright: the chosen dot and everything it connects to.
  function around() {
    const lit = new Set([selected, ...near.get(selected)]);
    // An answer lights up its companies and its term; the term then shows its topic.
    if (selected.kind === "answer") near.get(selected).filter(n => n.kind === "term").forEach(term => near.get(term).forEach(n => { if (n.kind === "topic") lit.add(n); }));
    const group = groupOf(selected); if (group) spread([group], lit);
    return lit;
  }

  addEventListener("orion-view", () => draw());
  function draw() { if (!queued) { queued = true; requestAnimationFrame(paint); } }

  function paint() {
    queued = false;
    const width = canvas.clientWidth, height = canvas.clientHeight, ratio = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, width, height);
    if (spinning && !drag && !selected && !hovered) { const now = performance.now(); yaw += Math.min(now - lastFrame, 60) * 0.00008; lastFrame = now; } else lastFrame = performance.now();
    const moving = ease();
    project();
    const lit = selected ? around() : hits || (similar && groups.length ? spread(groups, new Set()) : null), scale = grow();
    // While a dot is chosen, the other dots found by Find stay half bright, so the next one can be clicked.
    const level = node => (!lit || lit.has(node) ? 2 : hits?.has(node) ? 1 : 0);
    ctx.strokeStyle = OrionView.terminal() ? "#8f8f8f" : "#475569"; ctx.lineWidth = 0.6;
    // Lines to a company are fainter than the branches, and lines at the back are fainter than those in front.
    const bands = [[], [], [], [], [], []];
    links.forEach(link => { const toCompany = link.source.kind === "company" || link.target.kind === "company", front = (link.source.near + link.target.near) / 2; bands[(toCompany ? 0 : 3) + (front > 0.6 ? 2 : front > 0.4 ? 1 : 0)].push(link); });
    bands.forEach((band, i) => {
      const toCompany = i < 3, base = layout === "circles" ? (links.length > 4000 ? 0.13 : 0.26) : toCompany ? (links.length > 4000 ? 0.05 : 0.16) : 0.55;
      ctx.globalAlpha = lit ? 0.012 : base * [0.35, 0.65, 1][i % 3]; ctx.beginPath();
      band.forEach(link => { ctx.moveTo(link.source.sx, link.source.sy); ctx.lineTo(link.target.sx, link.target.sy); }); ctx.stroke();
    });
    if (selected) { ctx.globalAlpha = 0.75; ctx.lineWidth = 1.2; ctx.beginPath(); near.get(selected).forEach(other => { const a = at(selected), b = at(other); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }); ctx.stroke(); }
    if (similar) join();
    [0, 1, 2].forEach(layer => DRAW_ORDER.forEach(kind => {
      ctx.fillStyle = OrionView.mark(KINDS[kind].color);
      [0, 1, 2].forEach(bright => {
        ctx.globalAlpha = lit ? [0.1, 0.5, 1][bright] : [0.38, 0.72, 1][layer]; ctx.beginPath();
        nodes.forEach(node => {
          if (node.kind !== kind || (node.near > 0.6 ? 2 : node.near > 0.4 ? 1 : 0) !== layer || level(node) !== bright) return;
          const x = node.sx, y = node.sy, r = node.r * scale * node.f * (lit && bright && kind === "answer" ? 1.5 : 1); if (x < -20 || y < -20 || x > width + 20 || y > height + 20) return;
          ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
        });
        ctx.fill();
      });
    }));
    ctx.globalAlpha = 1;
    nodes.forEach(node => { if (fresh.has(node.file_id)) { const [x, y] = at(node); ctx.strokeStyle = OrionView.mark("#16a34a"); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, node.r * scale + 6, 0, 6.2832); ctx.stroke(); } });
    if (names || lit || hovered) label(lit, scale, width);
    if ((spinning || moving) && !document.hidden) draw();
  }

  const title = node => (node.kind === "answer" ? `${near.get(node)?.find(n => n.kind === "term")?.label || "Answer"}: ${node.label}` : node.label);

  function label(lit, scale, width) {
    const wanted = nodes.filter(node => node === hovered || node === selected || (lit ? lit.has(node) && (node.kind !== "answer" || lit.size < 16) : names && (node.kind === "company" || node.kind === "topic" || (node.kind === "term" && zoom > 1.5))));
    const rank = node => (node === hovered ? 0 : node === selected ? 1 : node.kind === "company" ? 2 : node.kind === "topic" ? 3 : node.kind === "term" ? 4 : 5);
    wanted.sort((a, b) => rank(a) - rank(b) || b.near - a.near); const used = [];
    ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    wanted.forEach(node => {
      const [x, y] = at(node), text = short(title(node), node === hovered || node === selected ? 90 : 42), gap = node.r * scale * node.f + 5;
      if (x < 0 || x > width || y < 0 || y > canvas.clientHeight || (!lit && node !== hovered && node.kind !== "company" && node.near < 0.42)) return;
      ctx.font = `${node.kind === "company" ? "600 13px" : "500 11.5px"} ${OrionView.font()}`;
      const wide = ctx.measureText(text).width; let left = x + gap; if (left + wide > width - 6) left = Math.max(6, x - gap - wide);
      const box = [left - 3, y - 8, left + wide + 3, y + 8];
      if (node !== hovered && node !== selected && used.some(u => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) return;
      used.push(box); ctx.lineWidth = 4; ctx.globalAlpha = 0.9; ctx.strokeStyle = OrionView.terminal() ? "rgba(0,0,0,.9)" : "rgba(251,252,254,.95)"; ctx.strokeText(text, left, y); ctx.fillStyle = OrionView.terminal() ? "#ffffff" : "#172033"; ctx.globalAlpha = lit || node === hovered ? 1 : 0.45 + 0.55 * node.near; ctx.fillText(text, left, y); ctx.globalAlpha = 1;
    });
  }

  /* ---------- the side panel ---------- */

  function linkedList(list, limit) {
    const shown = list.slice(0, limit).map(node => `<button class="linked" type="button" data-id="${esc(node.id)}">${esc(short(title(node), 110))}</button>`).join("");
    return shown + (list.length > limit ? `<div class="placeholder">+${count(list.length - limit)} more</div>` : "");
  }

  function detail() {
    const box = $("nodeDetail");
    if (similar && !selected && !hits) { box.className = ""; box.innerHTML = matchList(); return; }
    if (groupOf(selected)) { box.className = ""; box.innerHTML = compare(groupOf(selected)); return; }
    if (!selected) { box.className = "placeholder"; box.textContent = hits ? (hits.size ? `${count(hits.size)} dots match. Click one to see what it connects to.` : "Nothing matches. Try another word.") : `Click a dot to see what it is, where it came from and which ${MANY} share it.`; return; }
    const around = near.get(selected), of = kind => around.filter(node => node.kind === kind).sort((a, b) => (b.where?.length || 0) - (a.where?.length || 0) || a.label.localeCompare(b.label));
    let html = `<div class="detail-title">${esc(title(selected))}</div><div class="detail-sub">${KINDS[selected.kind].name}</div>`;
    const block = (name, body) => { if (body) html += `<div class="found-head">${name}</div>${body}`; };
    if (selected.kind === "answer") {
      const deals = new Map((network.deals || []).map(d => [d.file_id, d.name]));
      block((selected.where || []).length > 1 ? `Shared by ${selected.where.length} ${MANY}` : `Given by one ${ONE}`, (selected.where || []).map(place =>
        `<button class="linked" type="button" data-id="c:${esc(place.deal)}">${esc(deals.get(place.deal) || place.deal)}${place.check ? ` <span class="check-this">Double-check</span>` : ""}<br><small>${esc([place.item, place.section, place.page && `page ${place.page}`].filter(Boolean).join(" · "))}</small></button>`).join(""));
      const term = of("term")[0];
      if (term) block("Other answers to this term", linkedList(near.get(term).filter(n => n.kind === "answer" && n !== selected).sort((a, b) => (b.where?.length || 0) - (a.where?.length || 0)), 6));
    } else {
      const answers = of("answer"), shared = answers.filter(node => (node.where || []).length > 1);
      if (selected.kind === "company") {
        html += `<div class="kv"><div class="k">Answers</div><div class="v">${count(answers.length)}</div>${deal ? "" : `<div class="k">Shared</div><div class="v">${count(shared.length)}</div>`}</div>`;
        if (!deal) html += `<div class="tags"><button class="view-button" type="button" data-open="${esc(selected.file_id)}">Open this ${ONE}</button></div>`;
        block(deal ? "Its answers" : `Shared with other ${MANY}`, linkedList(deal ? answers : shared, 14));
      } else { block("Topic", linkedList(of("topic"), 3)); block("Credit terms", linkedList(of("term"), 30)); block("Answers, most shared first", linkedList(answers, 14)); }
    }
    box.className = ""; box.innerHTML = html;
  }

  function pick(node) { selected = node === selected ? null : node; detail(); draw(); }

  /* ---------- numbers, menus and status ---------- */

  const when = iso => new Date(iso);
  function summary() {
    const stats = network.stats || {}, deals = [...(network.deals || [])].reverse(), last = deals[0];
    if (!deal) { $("statTerms").textContent = count(stats.terms); $("statAnswers").textContent = count(stats.answers); $("statShared").textContent = count(stats.shared_answers); }
    $("statDeals").textContent = count(deals.length);
    $("statLast").textContent = last?.created_at ? when(last.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—";
    $("statLastName").textContent = last ? last.name : "newest agreement";
    const sorted = [...deals].sort((a, b) => a.name.localeCompare(b.name));
    $("dealFilter").innerHTML = `<option value="">All ${MANY}</option>` + sorted.map(d => `<option value="${esc(d.file_id)}">${esc(d.name)}</option>`).join(""); $("dealFilter").value = deal;
    const topics = network.nodes.filter(n => n.kind === "topic").map(n => n.label).sort();
    if (topic && !topics.includes(topic)) topic = "";
    $("topicFilter").innerHTML = `<option value="">All topics</option>` + topics.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join(""); $("topicFilter").value = topic;
    $("dealList").innerHTML = deals.length ? deals.slice(0, 12).map(d => `<button class="deal" type="button" data-open="${esc(d.file_id)}" style="--deal-color:${fresh.has(d.file_id) ? "#16a34a" : KINDS.company.color}"><div class="deal-name">${esc(d.name)}${fresh.has(d.file_id) ? " · just added" : ""}</div><div class="deal-meta">${d.created_at ? esc(when(d.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) : ""}</div></button>`).join("") + (deals.length > 12 ? `<div class="placeholder">+${count(deals.length - 12)} more in the menu</div>` : "") : `<div class="placeholder">No agreements have been read yet. Run one on the Distiller page.</div>`;
    const source = network.source || {}; $("sourceNote").innerHTML = `<strong>${esc(source.database)}</strong><br>${esc((source.tables || []).join(" · "))}`;
    const used = new Set(network.nodes.map(n => n.kind)); $("legend").innerHTML = Object.entries(KINDS).filter(([kind]) => used.has(kind)).map(([, k]) => `<span class="legend-item"><i class="legend-dot" style="background:${k.color}"></i>${k.name}</span>`).join("");
  }

  function status(note) {
    const stats = network?.stats || {}, part = stats.answers_shown < stats.answers ? ` · ${count(stats.answers_shown)} of ${count(stats.answers)} answers drawn` : "";
    $("status").textContent = `${note ? `${note} · ` : ""}${count(nodes.length)} dots · ${count(links.length)} lines${part} · checked ${new Date().toLocaleTimeString()}`;
  }

  function show(refreshing) {
    const chosen = selected?.id, gentle = choose();
    selected = chosen ? byId.get(chosen) || null : null; hovered = null; gather(); find(true);
    const name = (network.deals || []).find(d => d.file_id === deal)?.name;
    $("mapTitle").textContent = [deal ? name || "One deal" : `All ${MANY}`, topic].filter(Boolean).join(" · ");
    $("mapSubtitle").textContent = deal ? `One ${ONE}, with the section each answer came from.` : "Click a dot to light up everything it connects to.";
    const message = $("plotMessage"), empty = !nodes.length; message.textContent = empty ? "No agreements have been read yet." : ""; message.classList.toggle("show", empty);
    canvas.setAttribute("aria-label", `Network of ${nodes.length} dots and ${links.length} lines for ${$("mapTitle").textContent}`);
    detail(); if (!empty) settle(refreshing || gentle); else { halt(); draw(); }
  }

  /* ---------- live data ---------- */

  async function load({ quiet = false } = {}) {
    const mine = ++epoch, button = $("refreshBtn"); button.disabled = true; if (!quiet) $("status").textContent = "Loading live network…";
    try {
      const query = new URLSearchParams(); if (deal) query.set("file_id", deal); if (quiet && network?.edition) query.set("known", network.edition);
      const response = await fetch(`${API}?${query}`, { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
      if (response.status === 401 || response.status === 403) { location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname)}`); return; }
      if (!response.ok) throw new Error(`The network could not be loaded (${response.status})`);
      const result = await response.json(); if (mine !== epoch) return;
      if (result.unchanged) { status(); return; }
      const before = network && new Map((network.deals || []).map(d => [d.file_id, d.created_at]));
      const added = before ? (result.deals || []).filter(d => before.get(d.file_id) !== d.created_at) : [];
      if (added.length) fresh = new Set(added.map(d => d.file_id));
      network = result; PAGE.ready?.(network); summary(); show(quiet); status(added.length ? `Added ${added.map(d => d.name).join(", ")}` : "");
    } catch (error) {
      if (mine !== epoch) return; console.error(error);
      $("status").innerHTML = `<span class="error">${esc(error.message)}. ${network ? "Showing the last version." : "Orion may be waking up; try Refresh network."}</span>`;
      if (!network) { $("plotMessage").textContent = "The live network is temporarily unavailable."; $("plotMessage").classList.add("show"); }
    } finally { if (mine === epoch) button.disabled = false; }
  }

  function open(fileId) { deal = fileId; topic = ""; selected = null; hits = null; $("find").value = ""; touched = false; nodes = []; $("dealFilter").value = deal; load(); }
  function find(silent) {
    const words = $("find").value.trim().toLowerCase();
    hits = words ? new Set(nodes.filter(node => title(node).toLowerCase().includes(words))) : null;
    if (!silent) { selected = null; detail(); draw(); }
  }
  function configure() { clearInterval(timer); timer = $("autoRefresh").checked ? setInterval(() => { if (!document.hidden) load({ quiet: true }); }, 60000) : null; }

  /* ---------- mouse, touch and buttons ---------- */

  function under(event) {
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top, scale = grow(); let best = null, reach = event.pointerType === "touch" ? 20 : 11;
    // During a search the faded dots count as empty space, so a click there goes back to the matches.
    const lit = selected && hits?.size ? around() : null, live = hits?.size ? node => hits.has(node) || lit?.has(node) : () => true;
    nodes.forEach(node => { if (!live(node)) return; const [a, b] = at(node), gap = Math.hypot(a - x, b - y) - node.r * scale * node.f * 0.7 + (1 - node.near) * 5; if (gap < reach) { reach = gap; best = node; } }); return best;
  }
  function zoomBy(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) { touched = true; const next = Math.max(0.05, Math.min(12, zoom * factor)), k = next / zoom; panX = x - (x - panX) * k; panY = y - (y - panY) * k; zoom = next; draw(); }
  const fingers = new Map(); let drag = null, pinch = 0;
  canvas.addEventListener("pointerdown", event => { canvas.setPointerCapture(event.pointerId); fingers.set(event.pointerId, [event.clientX, event.clientY]); drag = { x: event.clientX, y: event.clientY, panX, panY, yaw, pitch, slide: event.shiftKey || event.button === 2, moved: fingers.size > 1 }; pinch = 0; });
  canvas.addEventListener("pointermove", event => {
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]), box = canvas.getBoundingClientRect(); if (pinch) zoomBy(gap / pinch, (a[0] + b[0]) / 2 - box.left, (a[1] + b[1]) / 2 - box.top); pinch = gap; if (drag) drag.moved = true; return; }
    if (drag) { const dx = event.clientX - drag.x, dy = event.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; if (drag.moved) { if (drag.slide) { touched = true; panX = drag.panX + dx; panY = drag.panY + dy; } else { yaw = drag.yaw - dx * 0.006; pitch = Math.max(-1.45, Math.min(1.45, drag.pitch - dy * 0.006)); } canvas.style.cursor = "grabbing"; draw(); } return; }
    const node = under(event); if (node !== hovered) { hovered = node; canvas.style.cursor = node ? "pointer" : "grab"; draw(); }
  });
  const lift = event => { fingers.delete(event.pointerId); if (drag && !drag.moved && event.type === "pointerup") { const node = under(event); if (node || selected) pick(node); } if (fingers.size === 1) { const [x, y] = [...fingers.values()][0]; drag = { x, y, panX, panY, yaw, pitch, moved: true }; } else drag = null; pinch = 0; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointerleave", () => { if (hovered && !drag) { hovered = null; draw(); } });
  canvas.addEventListener("wheel", event => { event.preventDefault(); const box = canvas.getBoundingClientRect(); zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), event.clientX - box.left, event.clientY - box.top); }, { passive: false });
  canvas.addEventListener("keydown", event => { const step = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[event.key]; if (step) { event.preventDefault(); yaw += step[0]; pitch = Math.max(-1.45, Math.min(1.45, pitch + step[1])); draw(); } else if (event.key === "+" || event.key === "=") zoomBy(1.3); else if (event.key === "-") zoomBy(1 / 1.3); else if (event.key === "Escape" && selected) pick(null); });
  document.querySelector(".layout").addEventListener("click", event => { if (event.target.closest("[data-matches]")) { pick(null); return; } const openDeal = event.target.closest("[data-open]"), dot = event.target.closest("[data-id]"); if (openDeal) open(openDeal.dataset.open); else if (dot && byId.has(dot.dataset.id)) { selected = null; pick(byId.get(dot.dataset.id)); } });
  $("dealFilter").addEventListener("change", event => open(event.target.value));
  $("topicFilter").addEventListener("change", event => { topic = event.target.value; selected = null; touched = false; show(false); status(); });
  $("find").addEventListener("input", () => find());
  $("find").addEventListener("keydown", event => { if (event.key === "Enter") find(); });
  $("sharedBtn").addEventListener("click", () => { sharedOnly = !sharedOnly; $("sharedBtn").setAttribute("aria-pressed", String(sharedOnly)); $("sharedBtn").textContent = `Shared answers only: ${sharedOnly ? "On" : "Off"}`; if (!network) return; touched = false; if (deal) { deal = ""; open(""); } else { show(false); status(); } });
  const markLayout = () => document.querySelectorAll("[data-layout]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.layout === layout)));
  document.querySelectorAll("[data-layout]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.layout === layout) return;
    layout = button.dataset.layout; markLayout(); try { localStorage.setItem((PAGE.memory || "orion-ontology-layout"), layout); } catch (error) { /* private window */ }
    touched = false; nodes.forEach(node => { delete node.x; delete node.y; delete node.vx; delete node.vy; }); if (network && nodes.length) { nodes = []; show(false); status(); }
  }));
  markLayout();
  $("namesBtn").addEventListener("click", () => { names = !names; $("namesBtn").setAttribute("aria-pressed", String(names)); $("namesBtn").textContent = `Names: ${names ? "On" : "Off"}`; draw(); });
  canvas.addEventListener("contextmenu", event => event.preventDefault());
  $("spinBtn").addEventListener("click", () => { spinning = !spinning; $("spinBtn").setAttribute("aria-pressed", String(spinning)); $("spinBtn").textContent = `Auto rotate: ${spinning ? "On" : "Off"}`; lastFrame = performance.now(); draw(); });
  $("similarBtn")?.addEventListener("click", () => { similar = !similar; $("similarBtn").setAttribute("aria-pressed", String(similar)); $("similarBtn").textContent = `Similar answers: ${similar ? "On" : "Off"}`; selected = null; if (similar) { hits = null; $("find").value = ""; } detail(); draw(); });
  $("zoomIn").addEventListener("click", () => zoomBy(1.4)); $("zoomOut").addEventListener("click", () => zoomBy(1 / 1.4));
  $("resetBtn").addEventListener("click", () => { touched = false; yaw = pitch = 0; selected = null; hits = null; $("find").value = ""; detail(); fit(); draw(); });
  $("refreshBtn").addEventListener("click", () => load()); $("autoRefresh").addEventListener("change", configure);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) draw(); if (!document.hidden && timer && network) load({ quiet: true }); });
  new ResizeObserver(() => { fit(); draw(); }).observe(canvas); document.fonts?.ready.then(draw);
  configure(); load();
})();
