// The Urban Sophisticate Collective: the menu button, the photograph viewer, the consultation form, the desktop-view switch.
(() => {
  // menu: a real button that says whether the menu is open; Escape closes it
  const btn = document.querySelector(".menu-btn"), nav = document.getElementById("site-nav");
  if (btn && nav) {
    const set = (open) => { btn.setAttribute("aria-expanded", String(open)); nav.classList.toggle("is-open", open); };
    btn.addEventListener("click", () => set(btn.getAttribute("aria-expanded") !== "true"));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") { set(false); btn.focus(); } });
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  }

  // lookbook: photographs open in a viewer with their caption and credits, arrows and swipe to move between them
  const dlg = document.getElementById("viewer"), links = [...document.querySelectorAll("a[data-look]")];
  if (dlg && dlg.showModal && links.length) {
    const img = dlg.querySelector("#viewer-img"), cap = dlg.querySelector("#viewer-cap"); let at = 0;
    const line = (cls, text) => { const el = document.createElement("span"); el.className = cls; el.textContent = text; return el; };
    const show = (i) => { at = (i + links.length) % links.length; const a = links[at]; img.src = a.href; img.alt = a.querySelector("img")?.alt || ""; cap.textContent = "";
      if (a.dataset.title) cap.append(line("cap-note", a.dataset.title)); if (a.dataset.credits) cap.append(line("viewer-credits", a.dataset.credits)); };
    links.forEach((a, i) => a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); show(i); dlg.showModal(); }));
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close]")) dlg.close(); else if (e.target.closest("[data-prev]")) show(at - 1); else if (e.target.closest("[data-next]")) show(at + 1); });
    dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") show(at - 1); else if (e.key === "ArrowRight") show(at + 1); });
    let x0 = null; dlg.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    dlg.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1)); });
    dlg.addEventListener("close", () => links[at]?.focus());
  }

  // consultation form without a sending service: it writes the email in the visitor's own mail app
  const mf = document.querySelector("form[data-mailto]");
  if (mf) mf.addEventListener("submit", (e) => {
    e.preventDefault(); const d = new FormData(mf), lines = [];
    for (const [k, v] of d) if (v && k !== "subject") lines.push(`${k}: ${v}`);
    location.href = `mailto:${mf.dataset.mailto}?subject=${encodeURIComponent(d.get("subject") || "Consultation request")}&body=${encodeURIComponent(lines.join("\n\n"))}`;
    const note = mf.querySelector("[data-sent]"); if (note) note.hidden = false;
  });
  // with a sending service: send in place and say plainly whether it worked
  const wf = document.querySelector("form[data-web3]");
  if (wf) wf.addEventListener("submit", async (e) => {
    e.preventDefault(); const out = wf.querySelector("[data-result]"), b = wf.querySelector("button[type=submit]"); b.disabled = true; out.hidden = false; out.textContent = "Sending…";
    try { const r = await fetch(wf.action, { method: "POST", body: new FormData(wf), headers: { Accept: "application/json" } }); const j = await r.json();
      if (j.success) { wf.reset(); out.textContent = "Thank you. Your message has reached Halie, and she will reply by email."; } else throw new Error(j.message); }
    catch { out.textContent = "That did not send. Please email " + wf.dataset.email + " instead."; }
    b.disabled = false;
  });

  const k = "uscDesktopView", t = document.getElementById("viewToggle");
  if (t) { try { if (localStorage.getItem(k) === "1") t.textContent = "View mobile version"; } catch {} t.addEventListener("click", () => { try { localStorage.setItem(k, localStorage.getItem(k) === "1" ? "0" : "1"); } catch {} location.reload(); }); }
})();

// The Edit: show one category at a time
(() => {
  const bar = document.querySelector(".cats"); if (!bar) return;
  const cards = [...document.querySelectorAll("[data-kicker]")];
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cat]"); if (!b) return;
    bar.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    cards.forEach((c) => { c.hidden = !!b.dataset.cat && c.dataset.kicker !== b.dataset.cat; });
  });
})();
