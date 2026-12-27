/* Deal DNA: everything Orion holds on one agreement.
   Read-only. Deals and answers come from the live database (/data/agreements),
   the vector from Pinecone through the same gateway the Distiller uses. */
(function () {
  "use strict";
  const BASE = "https://api.private-credit.ai", DATA = `${BASE}/data/agreements`, VECTOR = `${BASE}/capmarkets/distiller/vector-visualization`, LINKS = "https://api.private-credit.ai/capmarkets/agreement-links";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
  const STATUS = { not_in_the_agreement: "Not in the agreement", not_applicable: "Doesn’t apply", referenced_but_not_filed: "In a document not filed", redacted: "Redacted", not_found: "No clear answer", conflicting: "Clauses disagree", needs_review: "Needs a check", failed: "Could not be read" };
  const CHECK = new Set(["not_found", "conflicting", "needs_review", "failed"]);

  let fields = [], deals = [], links = {}, raw = "", current = "", turn = 0, busy = false, vector = [], answers = null, full = false;

  /* ---------- names and answers (same rules as Deal Compare) ---------- */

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

  /* ---------- the vector genome (the Distiller's own drawing) ---------- */

  const vectorGenomeState = {
    values: [],
    rotationX: -0.28,
    rotationY: 0.52,
    zoom: 1,
    dragging: false,
    pointerX: 0,
    pointerY: 0,
    motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    animationFrame: null,
    lastFrame: 0,
    screenPoints: []
  };

  function vectorGenomeElements() {
    return {
      canvas: document.getElementById("vectorGenomeCanvas"),
      strip: document.getElementById("vectorGenomeStrip"),
      empty: document.getElementById("vectorGenomeEmpty"),
      tooltip: document.getElementById("vectorGenomeTooltip"),
      mode: document.getElementById("vectorGenomeMode"),
      slice: document.getElementById("vectorGenomeSlice")
    };
  }

  function setVectorGenomeEmpty(title, message) {
    const { empty } = vectorGenomeElements();
    if (!empty) return;
    empty.classList.remove("hidden");
    const paragraphs = empty.querySelectorAll("p");
    if (paragraphs[0]) paragraphs[0].textContent = title;
    if (paragraphs[1]) paragraphs[1].textContent = message;
  }

  function clearVectorGenome(title, message) {
    vectorGenomeState.values = [];
    vectorGenomeState.screenPoints = [];
    ["vectorStatCoordinates", "vectorStatMean", "vectorStatPeak", "vectorStatNorm"].forEach(id => { document.getElementById(id).textContent = "—"; });
    setVectorGenomeEmpty(title, message);
    drawVectorGenome();
    drawVectorGenomeStrip();
  }

  function showVectorGenome(values) {
    vectorGenomeState.values = values;
    document.getElementById("vectorGenomeDimensions").textContent = `${values.length.toLocaleString()} numbers`;
    document.getElementById("vectorGenomeEmpty").classList.add("hidden");
    resetVectorGenomeView();
    updateVectorGenomeStats();
    drawVectorGenomeStrip();
  }

  function currentVectorGenomeRange() {
    const values = vectorGenomeState.values;
    const sliceValue = document.getElementById("vectorGenomeSlice")?.value || "all";
    if (sliceValue === "all" || !values.length) return [0, values.length];
    const [start, end] = sliceValue.split(":").map(Number);
    return [Math.max(0, start), Math.min(values.length, end)];
  }

  function updateVectorGenomeStats() {
    const values = vectorGenomeState.values;
    if (!values.length) return;
    const [start, end] = currentVectorGenomeRange();
    const active = values.slice(start, end);
    const sum = active.reduce((total, value) => total + value, 0);
    const peak = active.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 0);
    const norm = Math.sqrt(active.reduce((total, value) => total + value * value, 0));
    document.getElementById("vectorStatCoordinates").textContent = `${active.length.toLocaleString()} / ${values.length.toLocaleString()}`;
    document.getElementById("vectorStatMean").textContent = (sum / active.length).toFixed(6);
    document.getElementById("vectorStatPeak").textContent = peak.toFixed(6);
    document.getElementById("vectorStatNorm").textContent = norm.toFixed(6);
    document.getElementById("vectorGenomeRange").textContent = `${(start + 1).toLocaleString()}–${end.toLocaleString()}`;
  }

  function genomeColor(value, maxAbs, alpha = 1) {
    const strength = Math.min(1, Math.abs(value) / (maxAbs || 1));
    if (value >= 0) {
      return `hsla(${304 + strength * 18}, ${74 + strength * 18}%, ${62 + strength * 12}%, ${alpha})`;
    }
    return `hsla(${190 - strength * 12}, ${76 + strength * 18}%, ${58 + strength * 15}%, ${alpha})`;
  }

  function buildVectorGenomePoints() {
    const values = vectorGenomeState.values;
    const [start, end] = currentVectorGenomeRange();
    const active = values.slice(start, end);
    const count = active.length;
    if (!count) return { points: [], cols: 0 };
    const maxAbs = values.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 0) || 1;
    const mode = document.getElementById("vectorGenomeMode")?.value || "helix";
    const points = [];
    const terrainCols = count > 512 ? 48 : 16;
    const terrainRows = Math.ceil(count / terrainCols);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    active.forEach((value, localIndex) => {
      const index = start + localIndex;
      const magnitude = Math.abs(value) / maxAbs;
      let x;
      let y;
      let z;

      if (mode === "sphere") {
        const normalizedIndex = (localIndex + 0.5) / count;
        const polar = Math.acos(1 - 2 * normalizedIndex);
        const azimuth = index * goldenAngle;
        const radius = 3.15 + magnitude * 1.35 + (value >= 0 ? 0.12 : -0.08);
        x = radius * Math.sin(polar) * Math.cos(azimuth);
        y = radius * Math.cos(polar);
        z = radius * Math.sin(polar) * Math.sin(azimuth);
      } else if (mode === "terrain") {
        const col = localIndex % terrainCols;
        const row = Math.floor(localIndex / terrainCols);
        x = (col - (terrainCols - 1) / 2) * (count > 512 ? 0.245 : 0.46);
        y = ((terrainRows - 1) / 2 - row) * (count > 512 ? 0.245 : 0.46);
        z = (value / maxAbs) * 3.4;
      } else {
        const progress = count > 1 ? localIndex / (count - 1) : 0;
        const angle = index * 0.205;
        const radius = 1.55 + magnitude * 2.15;
        x = (progress - 0.5) * 10.8;
        y = Math.cos(angle) * radius;
        z = Math.sin(angle) * radius;
      }

      points.push({ x, y, z, value, index, localIndex, maxAbs });
    });
    return { points, cols: terrainCols };
  }

  function resizeVectorCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * pixelRatio);
    const height = Math.round(rect.height * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    return { context, width: rect.width, height: rect.height };
  }

  function projectVectorGenomePoint(point, width, height) {
    const cosY = Math.cos(vectorGenomeState.rotationY);
    const sinY = Math.sin(vectorGenomeState.rotationY);
    const cosX = Math.cos(vectorGenomeState.rotationX);
    const sinX = Math.sin(vectorGenomeState.rotationX);
    const rotatedX = point.x * cosY - point.z * sinY;
    const intermediateZ = point.x * sinY + point.z * cosY;
    const rotatedY = point.y * cosX - intermediateZ * sinX;
    const rotatedZ = point.y * sinX + intermediateZ * cosX;
    const camera = 12;
    const perspective = camera / Math.max(4, camera - rotatedZ);
    const scale = Math.min(width / 13.5, height / 10.5) * vectorGenomeState.zoom;
    return {
      ...point,
      screenX: width / 2 + rotatedX * scale * perspective,
      screenY: height / 2 - rotatedY * scale * perspective,
      depth: rotatedZ,
      perspective
    };
  }

  function drawGenomeConnection(context, a, b, alpha = 0.18) {
    const average = (a.value + b.value) / 2;
    const maxAbs = Math.max(a.maxAbs, b.maxAbs);
    context.strokeStyle = genomeColor(average, maxAbs, alpha);
    context.beginPath();
    context.moveTo(a.screenX, a.screenY);
    context.lineTo(b.screenX, b.screenY);
    context.stroke();
  }

  function drawVectorGenome() {
    const { canvas } = vectorGenomeElements();
    const resized = resizeVectorCanvas(canvas);
    if (!resized) return;
    const { context, width, height } = resized;
    context.clearRect(0, 0, width, height);

    context.save();
    context.strokeStyle = "rgba(148, 163, 184, 0.055)";
    context.lineWidth = 1;
    for (let x = 0; x < width; x += 42) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    }
    for (let y = 0; y < height; y += 42) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    context.restore();

    const { points, cols } = buildVectorGenomePoints();
    if (!points.length) {
      vectorGenomeState.screenPoints = [];
      return;
    }

    const projected = points.map(point => projectVectorGenomePoint(point, width, height));
    const mode = document.getElementById("vectorGenomeMode")?.value || "helix";
    context.lineWidth = mode === "terrain" ? 0.55 : 0.75;

    if (mode === "terrain") {
      projected.forEach((point, index) => {
        const nextCol = projected[index + 1];
        const nextRow = projected[index + cols];
        if (nextCol && point.localIndex % cols !== cols - 1) {
          drawGenomeConnection(context, point, nextCol, 0.13);
        }
        if (nextRow) drawGenomeConnection(context, point, nextRow, 0.1);
      });
    } else if (mode === "sphere") {
      const stride = Math.max(5, Math.floor(Math.sqrt(projected.length)));
      projected.forEach((point, index) => {
        if (projected[index + 1]) drawGenomeConnection(context, point, projected[index + 1], 0.09);
        if (projected[index + stride] && index % 2 === 0) {
          drawGenomeConnection(context, point, projected[index + stride], 0.11);
        }
      });
    } else {
      for (let index = 1; index < projected.length; index += 1) {
        drawGenomeConnection(context, projected[index - 1], projected[index], 0.28);
      }
    }

    const sorted = [...projected].sort((a, b) => a.depth - b.depth);
    sorted.forEach(point => {
      const magnitude = Math.abs(point.value) / point.maxAbs;
      const radius = (0.9 + magnitude * 2.4) * Math.max(0.7, point.perspective);
      context.shadowBlur = 4 + magnitude * 10;
      context.shadowColor = genomeColor(point.value, point.maxAbs, 0.5);
      context.fillStyle = genomeColor(point.value, point.maxAbs, 0.55 + magnitude * 0.4);
      context.beginPath();
      context.arc(point.screenX, point.screenY, radius, 0, Math.PI * 2);
      context.fill();
    });
    context.shadowBlur = 0;
    vectorGenomeState.screenPoints = projected;
  }

  function drawVectorGenomeStrip() {
    const { strip } = vectorGenomeElements();
    const resized = resizeVectorCanvas(strip);
    if (!resized) return;
    const { context, width, height } = resized;
    context.clearRect(0, 0, width, height);
    context.fillStyle = OrionView.terminal() ? "#111111" : "#f8fafc";
    context.fillRect(0, 0, width, height);
    const values = vectorGenomeState.values;
    if (!values.length) return;
    const maxAbs = values.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 0) || 1;
    const center = height / 2;
    context.fillStyle = "rgba(148, 163, 184, 0.35)";
    context.fillRect(0, center, width, 1);
    values.forEach((value, index) => {
      const x = (index / values.length) * width;
      const barHeight = (Math.abs(value) / maxAbs) * (height * 0.43);
      context.fillStyle = genomeColor(value, maxAbs, 0.78);
      context.fillRect(x, value >= 0 ? center - barHeight : center, Math.max(0.7, width / values.length + 0.35), barHeight);
    });
    const [start, end] = currentVectorGenomeRange();
    if (end - start < values.length) {
      const highlightX = (start / values.length) * width;
      const highlightWidth = ((end - start) / values.length) * width;
      context.strokeStyle = OrionView.terminal() ? "#ffa028" : "rgba(37, 99, 235, 0.85)";
      context.lineWidth = 2;
      context.strokeRect(highlightX + 1, 1, Math.max(1, highlightWidth - 2), height - 2);
    }
  }

  addEventListener("orion-view", () => drawVectorGenomeStrip());

  function resetVectorGenomeView() {
    const mode = document.getElementById("vectorGenomeMode")?.value || "helix";
    vectorGenomeState.rotationX = mode === "terrain" ? -0.72 : -0.28;
    vectorGenomeState.rotationY = mode === "terrain" ? 0.36 : 0.52;
    vectorGenomeState.zoom = 1;
    drawVectorGenome();
  }

  function startVectorGenomeAnimation() {
    if (vectorGenomeState.animationFrame) return;
    const animate = timestamp => {
      if (timestamp - vectorGenomeState.lastFrame > 33) {
        const mode = document.getElementById("vectorGenomeMode")?.value || "helix";
        if (vectorGenomeState.values.length && vectorGenomeState.motion && !vectorGenomeState.dragging && mode !== "terrain") {
          vectorGenomeState.rotationY += 0.0024;
        }
        drawVectorGenome();
        vectorGenomeState.lastFrame = timestamp;
      }
      vectorGenomeState.animationFrame = requestAnimationFrame(animate);
    };
    vectorGenomeState.animationFrame = requestAnimationFrame(animate);
  }

  function initializeVectorGenome() {
    const { canvas, mode, slice, tooltip } = vectorGenomeElements();
    if (!canvas) return;

    mode.addEventListener("change", () => {
      resetVectorGenomeView();
      drawVectorGenomeStrip();
    });
    slice.addEventListener("change", () => {
      updateVectorGenomeStats();
      drawVectorGenome();
      drawVectorGenomeStrip();
    });
    document.getElementById("vectorGenomeReset").addEventListener("click", resetVectorGenomeView);
    document.getElementById("vectorGenomeMotion").addEventListener("click", event => {
      vectorGenomeState.motion = !vectorGenomeState.motion;
      event.currentTarget.textContent = vectorGenomeState.motion ? "Pause motion" : "Resume motion";
      event.currentTarget.setAttribute("aria-pressed", String(vectorGenomeState.motion));
    });

    canvas.addEventListener("pointerdown", event => {
      vectorGenomeState.dragging = true;
      vectorGenomeState.pointerX = event.clientX;
      vectorGenomeState.pointerY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
      tooltip.classList.add("hidden");
    });
    canvas.addEventListener("pointermove", event => {
      if (vectorGenomeState.dragging) {
        const dx = event.clientX - vectorGenomeState.pointerX;
        const dy = event.clientY - vectorGenomeState.pointerY;
        vectorGenomeState.rotationY += dx * 0.008;
        vectorGenomeState.rotationX += dy * 0.008;
        vectorGenomeState.pointerX = event.clientX;
        vectorGenomeState.pointerY = event.clientY;
        drawVectorGenome();
        return;
      }
      if (!vectorGenomeState.screenPoints.length) return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      let closest = null;
      let closestDistance = 81;
      vectorGenomeState.screenPoints.forEach(point => {
        const distance = (point.screenX - x) ** 2 + (point.screenY - y) ** 2;
        if (distance < closestDistance) {
          closest = point;
          closestDistance = distance;
        }
      });
      if (!closest) {
        tooltip.classList.add("hidden");
        return;
      }
      tooltip.innerHTML = `<span class="text-slate-400">dimension</span> ${closest.index + 1}<br><span class="text-slate-400">value</span> ${closest.value.toFixed(9)}`;
      tooltip.style.left = `${Math.min(rect.width - 140, x + 12)}px`;
      tooltip.style.top = `${Math.max(8, y - 42)}px`;
      tooltip.classList.remove("hidden");
    });
    canvas.addEventListener("pointerup", event => {
      vectorGenomeState.dragging = false;
      canvas.releasePointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointercancel", () => {
      vectorGenomeState.dragging = false;
    });
    canvas.addEventListener("pointerleave", () => {
      if (!vectorGenomeState.dragging) tooltip.classList.add("hidden");
    });
    canvas.addEventListener("wheel", event => {
      if (!event.ctrlKey && !event.metaKey) return; // plain scrolling moves the page
      event.preventDefault();
      vectorGenomeState.zoom = Math.min(2.2, Math.max(0.55, vectorGenomeState.zoom * Math.exp(-event.deltaY * 0.001)));
      drawVectorGenome();
    }, { passive: false });

    new ResizeObserver(() => {
      drawVectorGenome();
      drawVectorGenomeStrip();
    }).observe(canvas.parentElement);
    clearVectorGenome("Loading…", "Reading the saved vector.");
    startVectorGenomeAnimation();
  }


  /* ---------- the two codes ----------
     Both are made from the deal's own vector, so they change when its terms change,
     and deals with similar terms tend to get similar codes. Neighboring numbers are added up
     in 256 groups of six. Hex: is each group above or below zero (256 yes/no answers,
     written as 64 characters). DNA: which quarter of this deal's range it falls in. */

  function groupsOf(values, count = 256) { const size = Math.floor(values.length / count); return Array.from({ length: count }, (_, i) => values.slice(i * size, (i + 1) * size).reduce((n, v) => n + v, 0)); }
  function hexOf(values) { const g = groupsOf(values); let out = ""; for (let i = 0; i < 256; i += 4) out += (((g[i] >= 0) << 3) | ((g[i + 1] >= 0) << 2) | ((g[i + 2] >= 0) << 1) | (g[i + 3] >= 0)).toString(16); return out; }
  function strandOf(values) { const g = groupsOf(values), s = [...g].sort((a, b) => a - b), cuts = [64, 128, 192].map(i => s[i]); return g.map(v => "░▒▓█"[cuts.filter(c => v >= c).length]).join(""); }
  const lines = (text, n) => text.match(new RegExp(`.{1,${n}}`, "gu")).join("\n");

  function showCodes() {
    const ok = vector.length >= 256; $("hex").innerHTML = ok ? hexOf(vector).match(/.{8}/g).map(row => `<div>${[...row].map(c => `<span>${c}</span>`).join("")}</div>`).join("") : ""; $("strand").textContent = ok ? lines(strandOf(vector), 16) : "";
    $("codes").classList.toggle("empty", !ok); showNumbers();
  }
  function showNumbers() {
    const shown = full ? vector : vector.slice(0, 128);
    $("numbers").textContent = shown.map(v => (v < 0 ? "" : " ") + v.toFixed(6)).join("  ");
    $("numbersSay").textContent = vector.length ? `Showing ${shown.length.toLocaleString()} of ${vector.length.toLocaleString()}` : "No vector to show"; $("numbersMore").hidden = !vector.length; $("numbersCopy").hidden = !vector.length; $("numbersMore").textContent = full ? "Show fewer" : "Show all";
  }

  /* ---------- extracted fields ---------- */

  function showFields() {
    const box = $("fields"); if (!answers) { box.innerHTML = ""; return; }
    const words = $("find").value.trim().toLowerCase(), group = $("group").value, show = $("show").value; let count = 0, out = "", last = "";
    fields.forEach(field => {
      const answer = answers[field.id]; if (!answer || (group && field.group !== group)) return;
      const found = answer.records || [], check = CHECK.has(answer.status), text = found.map(r => `${r.item ? r.item + " " : ""}${plain(r, field)}`).join(" ");
      if (show === "found" && !found.length) return; if (show === "check" && !check) return;
      if (words && !`${field.name} ${field.group} ${text}`.toLowerCase().includes(words)) return;
      count++; if (field.group !== last) { out += `${last ? "</div>" : ""}<h3>${esc(field.group)}</h3><div class="list">`; last = field.group; }
      const lead = found[0] ? plain(found[0], field) : "", say = found.length ? `${esc(cut(lead, 240))}${found.length > 1 ? `<small>+${found.length - 1} more</small>` : ""}` : `<span class="quiet">${esc(STATUS[answer.status] || "Not stated")}</span>`, mark = check && found.length ? `<small class="check">Check: ${esc(STATUS[answer.status].toLowerCase())}</small>` : "";
      out += found.length ? `<details data-field="${esc(field.id)}"><summary><b>${esc(field.name)}</b><span>${say}${mark}</span></summary><div class="clauses"></div></details>` : `<div class="none"><b>${esc(field.name)}</b><span>${say}</span></div>`;
    });
    box.innerHTML = out ? out + "</div>" : `<p class="desc">Nothing matches.</p>`;
    const all = fields.filter(f => answers[f.id]), got = all.filter(f => (answers[f.id].records || []).length).length;
    $("fieldsSay").textContent = `${got} of ${all.length} questions have an answer in this agreement. Showing ${count}.`;
  }
  $("fields").addEventListener("toggle", event => {
    const row = event.target; if (!row.open || !row.dataset.field) return; const field = fields.find(f => f.id === row.dataset.field), box = row.querySelector(".clauses"); if (box.childElementCount) return;
    box.innerHTML = answers[field.id].records.slice(0, 15).map(r => `<div class="quote"><b>${r.item ? esc(r.item) + ": " : ""}${esc(plain(r, field))}</b>${r.clause ? `<blockquote>${esc(cut(String(r.clause), 1200))}</blockquote>` : ""}<small>${[r.section, r.page && `page ${r.page}`].filter(Boolean).map(esc).join(" · ")}</small></div>`).join("");
  }, true);

  /* ---------- choosing a deal ---------- */

  function banner(text, bad) { $("banner").textContent = text; $("banner").className = "banner" + (bad ? " bad" : ""); }
  async function get(url) {
    const res = await fetch(url, { credentials: "include", cache: "no-store" });
    if (res.status === 401 || res.status === 403) { location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname + location.search)}`); throw new Error("sign in"); }
    if (!res.ok) { const error = new Error(res.status); error.status = res.status; throw error; } return res;
  }
  function header() {
    const d = deals.find(x => x.id === current); if (!d) return;
    const url = links[d.row.file_name], sec = typeof url === "string" && url.startsWith("https://www.sec.gov/");
    $("dealName").textContent = d.name; $("dealFile").textContent = tidyName(fileTitle(d.row).split(" - ").slice(1).join(", ")) || "Credit agreement";
    $("dealLink").href = sec ? url : `https://drive.google.com/file/d/${encodeURIComponent(d.id)}/view`; $("dealLink").textContent = "Agreement ↗"; $("dealLink").hidden = false;
  }
  async function choose(id) {
    const mine = ++turn; current = id; vector = []; answers = null; header(); showCodes(); showFields(); $("fieldsSay").textContent = "Loading the answers…";
    clearVectorGenome("Loading the vector…", "Reading every saved number for this deal.");
    try { history.replaceState(null, "", `?deal=${encodeURIComponent(id)}`); } catch (error) { /* not needed */ }
    const wantVector = get(`${VECTOR}/${encodeURIComponent(id)}`).then(r => r.json()).then(data => {
      if (mine !== turn) return; const values = (data.values || []).map(Number); if (!values.length || values.length !== data.dimensions || !values.every(Number.isFinite)) throw new Error("incomplete");
      vector = values; showVectorGenome(values); showCodes();
    }).catch(error => { if (mine !== turn) return; console.error(error); clearVectorGenome(error.status === 404 ? "No vector saved for this deal" : "The vector could not be loaded", error.status === 404 ? "It is made the next time the agreement is run." : "Press Refresh to try again."); });
    const wantAnswers = get(`${DATA}/${encodeURIComponent(id)}`).then(r => r.json()).then(data => { if (mine !== turn) return; answers = data.answers || {}; showFields(); })
      .catch(error => { if (mine !== turn) return; console.error(error); $("fieldsSay").textContent = "The answers could not be loaded. Press Refresh to try again."; });
    await Promise.all([wantVector, wantAnswers]);
  }
  async function load(quiet) {
    if (busy) return; busy = true; $("refresh").disabled = true; if (!quiet) banner("Loading live data…");
    try {
      const text = await (await get(DATA)).text(), time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      if (text !== raw || !quiet) {
        const data = JSON.parse(text), before = deals.find(d => d.id === current); fields = data.fields || [];
        deals = (data.agreements || []).map(row => ({ id: row.file_id, row, saved: JSON.stringify([row.created_at, row.answers]), name: nameOf(row) })); const names = deals.map(d => d.name);
        deals.forEach(d => { d.label = names.filter(n => n === d.name).length > 1 ? `${d.name}, ${tidyName(fileTitle(d.row).split(" - ").slice(1).join(", ")) || d.id.slice(0, 5)}` : d.name; }); deals.sort((a, b) => a.label.localeCompare(b.label)); raw = text;
        const asked = new URLSearchParams(location.search).get("deal"), newest = [...deals].sort((a, b) => String(b.row.created_at).localeCompare(String(a.row.created_at)))[0], pick = [current, asked].find(id => deals.some(d => d.id === id)) || (newest || {}).id;
        $("deal").innerHTML = deals.map(d => `<option value="${esc(d.id)}"${d.id === pick ? " selected" : ""}>${esc(d.label)}</option>`).join("");
        const group = $("group").value; $("group").innerHTML = `<option value="">All sections</option>` + [...new Set(fields.map(f => f.group))].map(g => `<option${g === group ? " selected" : ""}>${esc(g)}</option>`).join("");
        const now = deals.find(d => d.id === pick); if (now && (!quiet || !before || before.id !== now.id || before.saved !== now.saved)) choose(pick);
      }
      banner(deals.length ? `Live data: ${deals.length} deals, checked at ${time}` : "The database has no saved agreements yet.", !deals.length);
    } catch (error) { console.error(error); banner(deals.length ? "The database could not be reached just now. Showing the last data." : "The database could not be reached. Orion may be waking up; try Refresh in a moment.", true); }
    finally { busy = false; $("refresh").disabled = false; }
  }

  $("deal").addEventListener("change", e => choose(e.target.value)); $("refresh").addEventListener("click", () => load());
  ["group", "show"].forEach(id => $(id).addEventListener("change", showFields)); $("find").addEventListener("input", showFields);
  $("numbersMore").addEventListener("click", () => { full = !full; showNumbers(); });
  $("numbersCopy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(JSON.stringify(vector)); $("numbersCopy").textContent = "Copied"; } catch (error) { $("numbersCopy").textContent = "Could not copy"; } setTimeout(() => { $("numbersCopy").textContent = "Copy all"; }, 1500); });
  const zoom = by => { vectorGenomeState.zoom = Math.min(2.2, Math.max(0.55, vectorGenomeState.zoom * by)); drawVectorGenome(); }; $("zoomIn").addEventListener("click", () => zoom(1.25)); $("zoomOut").addEventListener("click", () => zoom(0.8));
  setInterval(() => { if (!document.hidden) load(true); }, 180000);
  if (!vectorGenomeState.motion) { $("vectorGenomeMotion").textContent = "Resume motion"; $("vectorGenomeMotion").setAttribute("aria-pressed", "false"); }
  initializeVectorGenome();
  fetch(LINKS, { credentials: "include" }).then(r => (r.ok ? r.json() : {})).then(found => { links = found || {}; header(); }).catch(() => {});
  load();
})();
