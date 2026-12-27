/* Ask Orion: one way to ask, shared by the side panel and the OrionGPT page. */
(() => {
  if (window.OrionAsk) return;
  const API = "https://api.private-credit.ai/capmarkets/ask-orion";
  const escape = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const style = document.createElement("style");
  style.textContent = `.orion-text p{margin:0 0 8px}.orion-text p:last-child,.orion-text ul:last-child{margin-bottom:0}.orion-text ul{margin:0 0 8px;padding-left:18px;list-style:disc}.orion-text li{margin:0 0 4px}.orion-tag{font-size:.82em;color:#2563eb;white-space:nowrap}
.orion-src{margin-top:10px;padding-top:9px;border-top:1px solid #e5e7eb;color:#5b6472;font-size:11.5px;line-height:1.55}.orion-src strong{font-weight:600;color:#374151}.orion-src summary{cursor:pointer;margin-top:3px}.orion-src a{color:#2563eb;text-decoration:underline;text-underline-offset:2px}`;
  document.head.appendChild(style);

  /* Paragraphs, lists, bold and source tags. Everything else is shown as plain text. */
  function text(value) {
    const inline = (line) => escape(line).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\[((?:[DS]\d+)(?:\s*[,;]\s*[DS]\d+)*)\]/g, '<span class="orion-tag">[$1]</span>');
    let html = "", list = false;
    String(value || "").split("\n").forEach((raw) => {
      const line = raw.replace(/^#+\s+/, "").trimEnd(), item = line.match(/^\s*[-•*]\s+(.*)$/);
      if (item) { if (!list) html += "<ul>"; list = true; html += `<li>${inline(item[1])}</li>`; return; }
      if (list) { html += "</ul>"; list = false; }
      if (line.trim()) html += `<p>${inline(line)}</p>`;
    });
    return `<div class="orion-text">${html}${list ? "</ul>" : ""}</div>`;
  }

  /* What was read, then each deal and passage the answer points to, opening the agreement. */
  function sources(result) {
    const link = (id, label) => (id ? `<a href="https://drive.google.com/file/d/${encodeURIComponent(id)}/view" target="_blank" rel="noopener">${escape(label)}</a>` : escape(label));
    const deals = (Array.isArray(result.deals) ? result.deals : []).map((deal) => {
      const seen = (deal.fields || []).slice(0, 4).map((field) => `${escape(field.name)}, p. ${escape(field.page)}`).join("; ");
      return `<div>[${escape(deal.tag)}] ${link(deal.file_id, deal.company_name)} · saved answers${seen ? ` (${seen})` : ""}</div>`;
    });
    const passages = (Array.isArray(result.matches) ? result.matches : []).map((match, index) => {
      const about = (match && match.metadata) || {}, label = about.company_name || about.deal_title || about.file_name || match.id || `Source ${index + 1}`;
      const where = [about.heading, about.page && `p. ${about.page}`].filter(Boolean).map(escape).join(", ");
      return `<div>[${escape(match.tag || `Source ${index + 1}`)}] ${link(about.file_id, label)}${where ? ` · ${where}` : ""}</div>`;
    });
    const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`, read = Number(result.deals_read) || 0, near = Number(result.passages_read) || 0;
    const checked = [read ? `saved answers from ${count(read, "deal")}` : "", near ? `${count(near, "passage")} of agreement text` : ""].filter(Boolean).join(" and ");
    const lines = [...deals, ...passages], shown = lines.slice(0, 8), rest = lines.slice(8);
    if (!lines.length && !checked) return "";
    return `<div class="orion-src">${checked ? `<div>Checked ${checked}.</div>` : ""}${lines.length ? "<strong>Sources</strong>" : ""}${shown.join("")}${rest.length ? `<details><summary>${rest.length} more</summary>${rest.join("")}</details>` : ""}</div>`;
  }

  function send(path, question, history) {
    return fetch(API + path, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, top_k: 10, history: (history || []).slice(-3) }) });
  }

  /* Calls on.step(text) while Orion looks things up and on.words(textSoFar) as it writes. Resolves with the finished result. */
  async function ask(question, history, on = {}) {
    let response = await send("/stream", question, history);
    if (response.status === 404 || response.status === 405) response = await send("", question, history); // a server without streaming
    if (response.status === 401 || response.status === 403) {
      location.replace(`/capmarkets/signin/signin.html?next=${encodeURIComponent(location.pathname)}`);
      throw new Error("Please sign in to use Ask Orion.");
    }
    if (!response.ok) {
      let message = "Ask Orion is temporarily unavailable. Please try again.";
      try { const body = await response.json(); if (typeof body.detail === "string") message = body.detail; } catch (_) {}
      throw new Error(message);
    }
    if (!/ndjson/.test(response.headers.get("content-type") || "") || !response.body) return response.json();
    const reader = response.body.getReader(), decoder = new TextDecoder(); let kept = "", said = "", result = null;
    const take = (line) => {
      if (!line.trim()) return; const event = JSON.parse(line);
      if (event.type === "step" && on.step) on.step(event.text);
      else if (event.type === "words") { said += event.text; if (on.words) on.words(said); }
      else if (event.type === "done") result = event.result;
      else if (event.type === "error") throw new Error(event.text);
    };
    for (;;) {
      const { done, value } = await reader.read(); kept += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = kept.split("\n"); kept = lines.pop(); lines.forEach(take); if (done) break;
    }
    take(kept);
    if (!result) throw new Error("The answer was cut off. Please ask again.");
    return result;
  }

  window.OrionAsk = { ask, text, sources, escape };
})();
