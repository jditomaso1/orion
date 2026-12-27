/* The second step of signing in: after the email is sent, a box for the 6-digit code. Shared by the sign-in pages.
   SignInCode.start({ api, next, email, button, message, place }) */
window.SignInCode = {
  start({ api, next, email, button, message, place }) {
    const say = (text, tone) => { message.textContent = text; message.dataset.tone = tone || "plain"; };
    const box = document.createElement("form"); box.hidden = true; box.noValidate = true; box.id = "codeStep";
    box.innerHTML = `<style>[data-tone=plain]{color:#52657d}[data-tone=good]{color:#17623a}[data-tone=bad]{color:#a3261f}#codeStep{margin-top:18px;padding-top:18px;border-top:1px solid #e6e6e6}#codeStep label{display:block;font-size:14px;font-weight:500}#codeStep p{margin:2px 0 0;font-size:13px;color:#52657d;overflow-wrap:anywhere}
      #codeStep input{width:100%;margin-top:10px;padding:10px;border:1px solid #d5dde7;border-radius:10px;background:#fff;text-align:center;font:600 24px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.3em;color:#172033}#codeStep input:focus{outline:2px solid #1f5fbf;outline-offset:0}
      #codeStep .go{width:100%;min-height:42px;margin-top:12px;border:0;border-radius:10px;background:#1f5fbf;color:#fff;font-weight:600;cursor:pointer}#codeStep .go:disabled{opacity:.6}#codeStep .more{display:flex;justify-content:space-between;gap:12px;margin-top:12px}#codeStep .more button{border:0;background:none;padding:4px 0;color:#1f5fbf;font-size:13px;cursor:pointer}#codeStep .more button:disabled{color:#64748b;cursor:default}</style>
      <label for="code">Enter your 6-digit code</label><p id="codeWhere"></p><input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000000" aria-describedby="codeWhere"><button class="go" type="submit">Sign in</button>
      <div class="more"><button type="button" data-do="again">Send a new code</button><button type="button" data-do="other">Use a different email</button></div>`;
    place.before(box);
    const field = box.querySelector("#code"), go = box.querySelector(".go"), again = box.querySelector("[data-do=again]"); let sentTo = "", busy = false, clock;
    const post = (path, body) => fetch(api + path, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(body) });
    const digits = () => field.value.replace(/\D/g, "").slice(0, 6);

    function rest() { let left = 30; clearInterval(clock); again.disabled = true; const tick = () => { again.textContent = left ? `Send a new code (${left}s)` : "Send a new code"; if (!left) { again.disabled = false; clearInterval(clock); } left -= 1; }; tick(); clock = setInterval(tick, 1000); }
    async function send() {
      const address = email.value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { say("Enter a valid email.", "bad"); email.focus(); return; }
      if (busy) return; busy = true; button.disabled = true; again.disabled = true; say("Sending your link and code…");
      try {
        const answer = await post("/auth/request-link", { email: address, next: next(), code: true });
        if (answer.status === 429) { say("Too many codes for this email. Please try again in an hour.", "bad"); button.disabled = false; return; }
        if (!answer.ok) throw new Error();
        sentTo = address; email.readOnly = true; button.hidden = true; box.hidden = false; field.value = ""; field.focus(); rest();
        box.querySelector("#codeWhere").textContent = `We sent it to ${address}. Type it here, or click the link in the email.`; say("It can take a minute to arrive. Check your junk folder too.");
      } catch (error) { button.disabled = false; again.disabled = false; say("Orion could not send the email. Please try again in a minute.", "bad"); }
      finally { busy = false; }
    }
    async function enter() {
      const code = digits(); if (busy) return; if (code.length !== 6) { say("Enter all 6 digits.", "bad"); field.focus(); return; }
      busy = true; go.disabled = true; say("Signing you in…");
      try {
        const answer = await post("/auth/verify-code", { email: sentTo, code });
        if (answer.ok) { say("You're in.", "good"); location.replace(next()); return; }
        say(answer.status === 401 ? "That code is wrong or has expired. Check the newest email, or send a new code." : "Orion could not check the code. Please try again in a minute.", "bad"); field.select();
      } catch (error) { say("Orion could not check the code. Please try again in a minute.", "bad"); }
      busy = false; go.disabled = false;
    }
    button.addEventListener("click", send); email.addEventListener("keydown", (event) => { if (event.key === "Enter" && !button.hidden) { event.preventDefault(); send(); } });
    box.addEventListener("submit", (event) => { event.preventDefault(); enter(); });
    let last = ""; field.addEventListener("input", () => { const code = digits(); if (code.length === 6 && code !== last) enter(); last = code; });
    box.addEventListener("click", (event) => {
      const what = event.target.dataset.do; if (what === "again") send();
      if (what === "other") { clearInterval(clock); box.hidden = true; button.hidden = false; button.disabled = false; email.readOnly = false; email.value = ""; say(""); email.focus(); }
    });
  }
};
