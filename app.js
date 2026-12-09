(() => {
  "use strict";

  // Every game in the series. A game is playable once its data file (data/<id>.js) is loaded.
  // Each data file describes its own enemies, checklists, attacks, gear and damage formula.
  const GAMES = [
    { id: "ss", title: "Superstar Saga" },
    { id: "pit", title: "Partners in Time" },
    { id: "bis", title: "Bowser's Inside Story" },
    { id: "dt", title: "Dream Team" },
    { id: "pj", title: "Paper Jam" },
    { id: "bs", title: "Brothership" },
    { id: "ssbm", title: "Superstar Saga + Bowser's Minions (3DS)" },
    { id: "bisbjj", title: "Bowser's Inside Story + Bowser Jr.'s Journey (3DS)" },
  ];

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- saved state ----------
  const KEY = "ml-tracker-v1";
  let store;
  try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { store = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
  const ui = store.ui || (store.ui = { game: "ss", tab: "enemies" });
  const checks = (game, list) => ((store[game] ||= {})[list] ||= {});

  let game = window.ML_GAMES?.[ui.game] ? ui.game : "ss";
  let data = window.ML_GAMES?.[game];

  // ---------- Japanese-version values ----------
  // Hidden unless "Show Japanese version values" is on.
  // jpE: enemy values. Only games with data.jpParens put the Japanese value in "( … )" (except "(Weakened)").
  // jpG: gear and other text, where the Japanese notes spell out "Japanese version".
  const showJP = () => !!ui.showJP;
  // Games with data.paren (e.g. Bowser's Inside Story's Challenge Medal) put an alternate value in "( … )":
  // it's used when that option is switched on in the Stats tab, otherwise hidden.
  const parenOn = () => !!data?.paren && store[game]?.stats?._opt?.[data.paren] === "On";
  const jpE = (v) => {
    if (v == null) return v;
    if (data?.paren) return parenOn() ? String(v).replace(/[^()]*\(([^()]*)\)/g, "$1").trim() : String(v).replace(/\s*\([^()]*\)/g, "").trim();
    return showJP() || !data?.jpParens ? v : String(v).replace(/\s*\((?!Weakened\))[^()]*\)/g, "").trim();
  };
  const jpG = (v) => {
    if (showJP() || v == null) return v;
    const t = String(v);
    if (/Japanese version only/i.test(t)) return "–";
    return t.replace(/\s*\([^()]*Japanese[^()]*\)/gi, "").replace(/\s*\((?:International version only|international versions)\)/gi, "").trim();
  };

  // ---------- tabs ----------
  // Built from the game's data: Enemies, Stats (if it has characters), one tab per checklist, Attacks, Gear.
  function tabsFor(d) {
    const t = [{ id: "enemies", label: "Enemies", render: renderEnemies }];
    if (d.enemies?.some((e) => /boss/i.test(e.role || ""))) t.push({ id: "bosses", label: "Bosses", render: renderBosses });
    if (d.chars) t.push({ id: "stats", label: d.chars.label || "Bros. Stats", render: renderStats });
    for (const cl of d.checklists || []) t.push({ id: "cl:" + cl.id, label: cl.label, render: (v) => renderChecklist(v, cl), list: cl.id, total: () => cl.items.length });
    if (d.attacks) t.push({ id: "attacks", label: d.attacks.label, render: renderAttacks, list: "bros",
      total: () => d.attacks.items.length * (d.attacks.advanced ? 2 : 1) });
    if (d.plugCombos) t.push({ id: "plugs", label: d.plugCombos.label || "Plug Combos", render: renderPlugs });
    if (d.badges) t.push({ id: "badges", label: d.badges.label || "Badges", render: renderBadges });
    if (d.shops) t.push({ id: "shops", label: "Shops", render: renderShops });
    if (d.gear && d.chars) t.push({ id: "build", label: "Gear Builder", render: renderBuild });
    if (d.gear) t.push({ id: "gear", label: d.gear.label || "Gear", render: renderGear, list: "gear",
      total: () => d.gear.sections.reduce((n, s) => n + s.items.length, 0) });
    return t;
  }
  let TABS = [];

  function doneCount(list) {
    return Object.values(checks(game, list)).filter(Boolean).length;
  }

  function renderTabs() {
    const nav = $("#tabs");
    if (!data) { nav.innerHTML = ""; return; }
    nav.innerHTML = TABS.map((t) => {
      const pct = t.list ? `<span class="pct">${doneCount(t.list)}/${t.total()}</span>` : "";
      return `<button role="tab" data-tab="${esc(t.id)}" aria-selected="${ui.tab === t.id}">${esc(t.label)}${pct}</button>`;
    }).join("");
  }
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    ui.tab = b.dataset.tab; save(); render();
  });

  function render() {
    const view = $("#view");
    if (!data) {
      TABS = []; renderTabs();
      const g = GAMES.find((x) => x.id === game);
      view.innerHTML = `<div class="soon"><h2>${esc(g?.title)}</h2><p>Coming soon.</p></div>`;
      return;
    }
    document.body.dataset.smooth = data.smoothImages ? "1" : "";   // 3D games: model images, not pixel art
    TABS = tabsFor(data);
    if (!TABS.some((t) => t.id === ui.tab)) ui.tab = "enemies";
    renderTabs();
    $("#src").href = data.source || "https://www.mariowiki.com";
    TABS.find((x) => x.id === ui.tab).render(view);
  }
  // Each tab replaces the view element so old listeners don't pile up.
  const freshView = (view) => { const f = view.cloneNode(false); view.replaceWith(f); return f; };

  // ---------- settings ----------
  $("#settingsBtn").addEventListener("click", () => {
    $("#detailsBody").innerHTML = `<h3 class="set-h">Settings</h3>
      <label class="setting"><input type="checkbox" id="setJP" ${showJP() ? "checked" : ""}>
        <div><b>Show Japanese version values</b><div class="note">Adds the Japanese stats, item drops, prices and names in parentheses next to the regular ones, where the wiki lists them.</div></div></label>
      <h3 class="set-h" style="margin-top:18px">Backup &amp; restore</h3>
      <p class="note">Your checkmarks, stats and settings for every game live only on this device. Make a backup code and keep it somewhere safe (a note, a message to yourself, an email). Paste it back here to restore.</p>
      <div class="backup-btns">
        <button class="btn" id="bkMake">Make backup code</button>
        <button class="btn" id="bkFile">Save as file</button>
      </div>
      <textarea id="bkText" class="backup-text" rows="5" placeholder="Your backup code shows here. To restore, paste a code here and tap Restore."></textarea>
      <div class="backup-btns">
        <button class="btn" id="bkCopy">Copy code</button>
        <button class="btn warn" id="bkRestore">Restore from code</button>
      </div>
      <div id="bkMsg" class="note"></div>`;
    openSheet();
    $("#setJP").addEventListener("change", (e) => { ui.showJP = e.target.checked; save(); render(); });
    const msg = (t, ok = true) => { $("#bkMsg").innerHTML = `<span class="${ok ? "good" : "warn"}">${esc(t)}</span>`; };
    const code = () => "MLTRACKER1:" + btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, made: new Date().toISOString(), store }))));
    const summary = (st) => GAMES.filter((g) => st[g.id]).map((g) => {
      const n = Object.entries(st[g.id]).filter(([k]) => !k.startsWith("_") && k !== "stats").reduce((a, [, l]) => a + Object.values(l || {}).filter(Boolean).length, 0);
      return n ? `${g.title}: ${n} checked` : "";
    }).filter(Boolean).join(", ");
    $("#bkMake").addEventListener("click", () => { $("#bkText").value = code(); $("#bkText").select(); msg("Backup code made (" + (summary(store) || "nothing checked yet") + "). Tap Copy code, then paste it somewhere safe."); });
    $("#bkCopy").addEventListener("click", async () => {
      const t = $("#bkText"); if (!t.value) t.value = code();
      try { await navigator.clipboard.writeText(t.value); msg("Copied. Paste it into a note or message to keep it."); }
      catch { t.select(); try { document.execCommand("copy"); msg("Copied. Paste it into a note or message to keep it."); } catch { msg("Couldn't copy automatically: press and hold the code to copy it.", false); } }
    });
    $("#bkFile").addEventListener("click", () => {
      const blob = new Blob([code()], { type: "text/plain" }), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `ml-tracker-backup-${new Date().toISOString().slice(0, 10)}.txt`;
      document.body.appendChild(a); a.click(); a.remove();
      msg("If no file was saved (the phone app can't always save files), use Make backup code and Copy code instead.");
    });
    $("#bkRestore").addEventListener("click", () => {
      const raw = $("#bkText").value.trim().replace(/\s+/g, "");
      let st;
      try {
        if (!raw.startsWith("MLTRACKER1:")) throw 0;
        st = JSON.parse(decodeURIComponent(escape(atob(raw.slice(11))))).store;
        if (!st || typeof st !== "object") throw 0;
      } catch { msg("That isn't a valid backup code. Make sure you pasted the whole thing.", false); return; }
      if (!confirm(`Restore this backup? It replaces everything on this device.

${summary(st) || "The backup has no checkmarks."}`)) return;
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { msg("Couldn't save the backup on this device.", false); return; }
      location.reload();
    });
  });

  // ---------- progress overview ----------
  // Every game's checklists (beans, cards, attacks, gear…) with a bar each, plus a total per game.
  $("#progressBtn").addEventListener("click", () => {
    const bar = (n, t) => { const p = t ? Math.round((n / t) * 100) : 0;
      return `<div class="pv-bar"><i style="width:${p}%" class="${p === 100 ? "full" : ""}"></i></div><b class="pv-num">${n}/${t}<small> ${p}%</small></b>`; };
    const rows = GAMES.filter((g) => window.ML_GAMES?.[g.id]).map((g) => {
      const tabs = tabsFor(window.ML_GAMES[g.id]).filter((t) => t.list);
      const c = (l) => Object.values(store[g.id]?.[l] || {}).filter(Boolean).length;
      const parts = tabs.map((t) => ({ label: t.label, n: Math.min(c(t.list), t.total()), t: t.total(), tab: t.id }));
      const N = parts.reduce((a, p) => a + p.n, 0), T = parts.reduce((a, p) => a + p.t, 0);
      return `<div class="pv-game"><button class="pv-head" data-g="${g.id}"><span>${esc(g.title)}</span>${bar(N, T)}</button>
        ${parts.map((p) => `<button class="pv-row" data-g="${g.id}" data-t="${esc(p.tab)}"><span>${esc(p.label)}</span>${bar(p.n, p.t)}</button>`).join("")}</div>`;
    }).join("");
    $("#detailsBody").innerHTML = `<h3 class="set-h">Progress</h3><p class="note">Tap a game or a list to jump to it.</p>${rows}`;
    openSheet();
    $("#detailsBody").querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", () => {
      game = b.dataset.g; data = window.ML_GAMES[game]; ui.game = game; sel.value = game;
      if (b.dataset.t) { ui.tab = b.dataset.t; ts.q = ""; }
      save(); history.back(); setTimeout(() => { render(); window.scrollTo(0, 0); }, 60);
    }));
  });

  // ---------- search across every game ----------
  // One box that looks through enemies, checklists (beans, cards…), attacks, gear, badges and plugs of all games.
  // Tapping a result switches to that game and tab (and opens the enemy, or filters the list to that item).
  let searchIndex = null;
  function buildSearchIndex() {
    const out = [];
    for (const g of GAMES) {
      const d = window.ML_GAMES?.[g.id]; if (!d) continue;
      for (const e of d.enemies || [])
        out.push({ g: g.id, kind: "Enemy", tab: "enemies", name: e.alt && e.alt !== e.name ? e.alt : e.name, sub: e.location, icon: e.anim || e.sprite, enemy: e.id,
          text: [e.name, e.alt, e.location, ...(e.drops || []).map((x) => x.name)].join(" ") });
      for (const cl of d.checklists || []) (cl.items || []).forEach((it, i) => {
        const nm = it.title || `${cl.itemLabel || "Item"} #${i + 1}`;
        out.push({ g: g.id, kind: cl.itemLabel || cl.label, tab: "cl:" + cl.id, name: nm, sub: [it.group, it.desc].filter(Boolean).join(" · "), icon: it.icon, q: it.title ? it.title : "",
          text: [nm, it.group, it.desc, it.when].join(" ") });
      });
      for (const a of d.attacks?.items || [])
        out.push({ g: g.id, kind: "Attack", tab: "attacks", name: a.name, sub: [a.bro, a.where].filter(Boolean).join(" · "), icon: a.icon, text: [a.name, a.where, a.desc].join(" ") });
      for (const sct of d.gear?.sections || []) for (const it of sct.items)
        out.push({ g: g.id, kind: sct.label, tab: "gear", name: it.name, sub: [it.for, it.effect].filter((x) => x && !/^[–—-]$/.test(x)).join(" · "), q: it.name,
          text: [it.name, it.effect, it.desc, it.where].join(" ") });
      if (d.badges) for (const side of ["mario", "luigi"]) for (const b of d.badges[side])
        out.push({ g: g.id, kind: "Badge", tab: "badges", name: b.name, sub: (side === "mario" ? "Mario" : "Luigi") + "'s badge", icon: b.icon, text: [b.name, b.desc].join(" ") });
    }
    return out;
  }
  $("#searchBtn").addEventListener("click", () => {
    searchIndex ||= buildSearchIndex();
    $("#detailsBody").innerHTML = `<h3 class="set-h">Search all games</h3>
      <input type="search" id="gq" class="gsearch" placeholder="Enemy, bean, card, gear, attack…" autocomplete="off">
      <div id="gres" class="note">Type at least 2 letters.</div>`;
    openSheet();
    const box = $("#gq"); setTimeout(() => box.focus(), 50);
    let found = [];
    box.addEventListener("input", () => {
      const q = box.value.trim().toLowerCase();
      if (q.length < 2) { $("#gres").innerHTML = `<span class="note">Type at least 2 letters.</span>`; return; }
      const words = q.split(/\s+/);
      found = searchIndex.filter((r) => { const t = (r.name + " " + r.text).toLowerCase(); return words.every((w) => t.includes(w)); })
        .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || (b.name.toLowerCase().includes(q) - a.name.toLowerCase().includes(q)));
      const shown = found.slice(0, 120);
      const byGame = GAMES.map((g) => [g, shown.map((r, i) => [r, i]).filter(([r]) => r.g === g.id)]).filter(([, l]) => l.length);
      $("#gres").innerHTML = !found.length ? `<div class="empty">Nothing found.</div>` :
        `<p class="note">${found.length} result${found.length === 1 ? "" : "s"}${found.length > shown.length ? ` (showing ${shown.length}, type more to narrow it down)` : ""}</p>` +
        byGame.map(([g, l]) => `<h4>${esc(g.title)}</h4>${l.map(([r, i]) => `<button class="gs-row" data-i="${i}">
          ${r.icon ? `<img src="${esc(r.icon)}" alt="" loading="lazy">` : `<span class="gs-noimg"></span>`}
          <span><b>${esc(jpG(r.name))}</b> <span class="pill">${esc(r.kind)}</span><small>${esc(jpG(r.sub || "").slice(0, 120))}</small></span></button>`).join("")}`).join("");
    });
    $("#gres").addEventListener("click", (e) => {
      const b = e.target.closest(".gs-row"); if (!b) return;
      const r = found[+b.dataset.i];
      game = r.g; data = window.ML_GAMES[game]; ui.game = game; sel.value = game;
      ui.tab = r.tab; ts.q = r.q || ""; ts.hideDone = false;
      if (r.tab === "enemies") { es.q = ""; es.role = ""; es.loc = ""; }
      save();
      history.back();   // close the search sheet
      setTimeout(() => { render(); if (r.enemy) showEnemy(r.enemy); window.scrollTo(0, 0); }, 60);
    });
  });

  // ---------- game picker ----------
  const sel = $("#game");
  sel.innerHTML = GAMES.map((g) => `<option value="${g.id}">${esc(g.title)}${window.ML_GAMES?.[g.id] ? "" : " (coming soon)"}</option>`).join("");
  sel.value = game;
  sel.addEventListener("change", () => {
    game = sel.value; data = window.ML_GAMES?.[game];
    ui.game = game; save(); render();
  });

  // ---------- bottom sheet ----------
  function openSheet() {
    if ($("#details").hidden) history.pushState({ sheet: 1 }, "");   // so the phone's Back button closes it
    $("#details").hidden = false;
    $("#detailsBody").parentElement.scrollTop = 0;
  }
  const closeSheet = () => { if (!$("#details").hidden) history.back(); };
  window.addEventListener("popstate", () => { $("#details").hidden = true; });
  $("#detailsClose").addEventListener("click", closeSheet);
  $("#details").addEventListener("click", (e) => { if (e.target.id === "details") closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

  // ---------- Enemies ----------
  // A grid of sprites, like the Dex tracker. Hold (or tap) one to see its stats.
  const es = { q: "", role: "", loc: "", sort: "game", hurt: "" };
  // Can a jump / hammer hurt this enemy? true, false, "some" (only sometimes), or null (the game's data doesn't say).
  const hurtBy = (e, how) => {
    const i = e.info || {}, t = String(i.type || "");
    if (how === "jump") {
      const j = i.jump != null ? String(i.jump) : null;
      if (/Spiny|Spiked/i.test(t)) return /Grounded \(|Normal \(/.test(t) ? "some" : false;
      if (j) return /^Spiny/.test(j) ? (/Normal|Weak|Critical/.test(j) ? "some" : false) : true;
      if (i.type == null) return null;
      return /Spiny|Spiked/i.test(t) ? false : true;
    }
    const h = i.hammer ?? i.ground;
    if (h != null && /Immune|None/.test(h)) return false;
    if (i.type != null && /Flying/.test(t)) return /Grounded|grounded/.test(t) ? "some" : false;
    if (h != null || i.type != null) return true;
    return null;
  };
  // Your level for this game: the highest Level typed in on the Stats tab.
  const myLevel = () => {
    const st = store[game]?.stats || {};
    const L = (data.chars?.list || []).map((c) => num(st[c.name]?.Level)).filter((v) => v != null);
    return L.length ? Math.max(...L) : null;
  };
  const lvlClass = (e, me) => (me == null || e.lvl == null ? "" : e.lvl - me >= 3 ? "lv-hard" : e.lvl - me <= -3 ? "lv-easy" : "lv-even");
  const roles = (e) => String(e.role || "").split(",").map((r) => r.trim()).filter(Boolean).map((r) => r[0].toUpperCase() + r.slice(1));
  const label = (e) => (e.alt && e.alt !== e.name ? e.alt : e.name);
  const locsOf = (e) => String(e.location || "").split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);   // commas inside ( ) stay
  const statText = (e, k) => jpE(e[k + "Note"] ?? e[k] ?? "–");
  const dropsOf = (e) => e.drops || [];

  function renderEnemies(view) {
    view = freshView(view);
    const locs = [...new Set(data.enemies.flatMap(locsOf))].sort();
    const roleList = [...new Set(data.enemies.flatMap(roles))];
    if (es.role && !roleList.includes(es.role)) es.role = "";
    if (es.loc && !locs.includes(es.loc)) es.loc = "";
    const sorts = [["game", "Game order"], ["name", "Name"], ...data.enemyStats.map((s) => [s.k, s.l])];
    const hasHurt = data.enemies.some((e) => hurtBy(e, "jump") != null || hurtBy(e, "hammer") != null);
    if (!hasHurt) es.hurt = "";
    const me = myLevel();
    if (!sorts.some(([k]) => k === es.sort)) es.sort = "game";
    view.innerHTML = `
      <div class="toolbar">
        <input type="search" id="eq" placeholder="Search enemies, locations, items…" value="${esc(es.q)}">
        <select id="erole"><option value="">All types</option>
          ${roleList.map((r) => `<option ${es.role === r ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>
        <select id="eloc"><option value="">All locations</option>
          ${locs.map((l) => `<option ${es.loc === l ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        ${hasHurt ? `<select id="ehurt">${[["", "Any attack"], ["jump", "Jump works"], ["hammer", "Hammer works"], ["nojump", "Can't jump on it"], ["nohammer", "Can't hammer it"]]
          .map(([k, l]) => `<option value="${k}" ${es.hurt === k ? "selected" : ""}>${l}</option>`).join("")}</select>` : ""}
        <select id="esort">${sorts.map(([k, l]) => `<option value="${k}" ${es.sort === k ? "selected" : ""}>Sort: ${esc(l)}</option>`).join("")}</select>
        <span class="count" id="ecount"></span>
      </div>
      <p class="note hint">Hold an enemy to see its stats.</p>
      ${me != null ? `<p class="note lv-legend">Compared with your level ${me}: <span class="lv-tag lv-easy">easy</span> 3+ below · <span class="lv-tag lv-even">close</span> within 2 · <span class="lv-tag lv-hard">tough</span> 3+ above</p>`
        : `<p class="note lv-legend">Enter your Level in the ${esc(data.chars?.label || "Stats")} tab to color enemies by how tough they are for you.</p>`}
      <div id="egrid"></div>`;
    $("#eq", view).addEventListener("input", (e) => { es.q = e.target.value; fillEnemies(view); });
    $("#erole", view).addEventListener("change", (e) => { es.role = e.target.value; fillEnemies(view); });
    $("#eloc", view).addEventListener("change", (e) => { es.loc = e.target.value; fillEnemies(view); });
    $("#esort", view).addEventListener("change", (e) => { es.sort = e.target.value; fillEnemies(view); });
    $("#ehurt", view)?.addEventListener("change", (e) => { es.hurt = e.target.value; fillEnemies(view); });
    wireHold($("#egrid", view));
    fillEnemies(view);
  }

  function fillEnemies(view) {
    const q = es.q.trim().toLowerCase();
    const rows = data.enemies.filter((e) => {
      if (es.role && !roles(e).includes(es.role)) return false;
      if (es.loc && !locsOf(e).includes(es.loc)) return false;
      if (es.hurt) {
        const how = es.hurt.replace("no", ""), v = hurtBy(e, how);
        if (es.hurt.startsWith("no") ? !(v === false || v === "some") : !(v === true || v === "some")) return false;
      }
      if (!q) return true;
      return [e.name, e.alt, e.location, e.role, ...dropsOf(e).map((d) => d.name)].join(" ").toLowerCase().includes(q);
    });
    const k = es.sort;
    if (k === "name") rows.sort((a, b) => label(a).localeCompare(label(b)));
    else if (k !== "game") rows.sort((a, b) => (b[k] ?? -1) - (a[k] ?? -1));
    $("#ecount", view).textContent = `${rows.length} of ${data.enemies.length}`;

    const me = myLevel();
    const slot = (e) => {
      const src = e.anim || e.sprite;
      const lc = lvlClass(e, me);
      const lv = lc ? `<span class="lv-tag ${lc}">${e.lvl}</span>` : "";
      const boss = roles(e).includes("Boss");
      const stat = k !== "game" && k !== "name" ? `<span class="val">${esc(statText(e, k))}</span>` : "";
      return `<button class="slot ${boss ? "boss" : ""}" data-id="${e.id}" title="${esc(label(e))}">
        ${src ? `<img src="${esc(src)}" alt="" loading="lazy" draggable="false">` : `<span class="noimg">?</span>`}
        ${stat}${lv}<span class="nm">${esc(label(e))}</span></button>`;
    };
    let html;
    if (!rows.length) html = `<div class="empty">No enemies match.</div>`;
    else if (k === "game") {
      // Group by the first area each enemy shows up in, in game order.
      const groups = [];
      for (const e of rows) {
        const a = locsOf(e)[0] || "Other";
        let g = groups.find((x) => x.a === a);
        if (!g) groups.push((g = { a, list: [] }));
        g.list.push(e);
      }
      html = groups.map((g) => `<section class="box"><h3>${esc(g.a)} <small>${g.list.length}</small></h3>
        <div class="grid">${g.list.map(slot).join("")}</div></section>`).join("");
    } else html = `<section class="box"><div class="grid">${rows.map(slot).join("")}</div></section>`;
    $("#egrid", view).innerHTML = html;
  }

  // Hold a sprite to open its stats (a quick tap works too).
  function wireHold(el) {
    const H = { timer: 0, fired: false, x: 0, y: 0 };
    el.addEventListener("pointerdown", (e) => {
      const s = e.target.closest(".slot[data-id]"); if (!s) return;
      H.fired = false; H.x = e.clientX; H.y = e.clientY;
      clearTimeout(H.timer);
      H.timer = setTimeout(() => {
        H.fired = true;
        if (navigator.vibrate) navigator.vibrate(25);
        showEnemy(+s.dataset.id);
      }, 400);
    });
    const cancel = () => clearTimeout(H.timer);
    el.addEventListener("pointerup", cancel);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("pointermove", (e) => { if (Math.abs(e.clientX - H.x) > 10 || Math.abs(e.clientY - H.y) > 10) cancel(); });
    el.addEventListener("contextmenu", (e) => { if (e.target.closest(".slot")) e.preventDefault(); });
    el.addEventListener("click", (e) => {
      const s = e.target.closest(".slot[data-id]"); if (!s) return;
      if (H.fired) { H.fired = false; return; }
      showEnemy(+s.dataset.id);
    });
  }

  const infoVal = (e, k) => (e.info || {})[k];
  function showEnemy(id) {
    const e = data.enemies.find((x) => x.id === id); if (!e) return;
    const gray = e.gray || [];
    const res = (f) => {
      const v = infoVal(e, f.k);
      return `<span>${esc(f.l)}</span><span class="${gray.includes(f.k) ? "gray" : ""} res-${esc(String(v).split(/[ ,]/)[0])}">${esc(jpE(v) || "–")}</span>`;
    };
    const drop = (d) => {
      const name = jpE(d.name);
      return `<span>${esc(d.l)}</span><span>${name && name !== "None" ? `${esc(name)} <span class="note">${esc(jpE(d.rate || ""))}</span>`
        : `<span class="note">None${showJP() && String(d.rate || "").includes("(") ? " " + esc(d.rate) : ""}</span>`}</span>`;
    };
    const st = (s) => `<div class="st"><small>${esc(s.l)}</small><b>${esc(statText(e, s.k))}</b></div>`;
    const groups = (data.enemyInfo || []).map((g) => {
      const fields = g.fields.filter((f) => infoVal(e, f.k) != null && infoVal(e, f.k) !== "");
      return fields.length ? `<h4>${esc(g.title)}</h4><div class="kv">${fields.map(res).join("")}</div>` : "";
    }).join("");
    const drops = dropsOf(e);
    const notes = [data.dropNote, data.jpParens && showJP() ? "Numbers in parentheses are the Japanese version's." : "", data.enemyNote].filter(Boolean).join(" ");
    $("#detailsBody").innerHTML = `
      <div class="det-head">
        ${e.anim || e.sprite ? `<img src="${esc(e.anim || e.sprite)}" alt="">` : ""}
        <div><h3>${esc(label(e))}</h3>
          <div>${roles(e).map((r) => `<span class="tag ${esc(r)}">${esc(r)}</span>`).join("")}</div>
          <div class="note">${esc(e.location)}</div></div>
      </div>
      <div class="stats">${data.enemyStats.map(st).join("")}</div>
      ${groups}
      ${drops.length ? `<h4>Item drops</h4><div class="kv">${drops.map(drop).join("")}</div>` : ""}
      ${e.note ? `<p class="note">${esc(e.note)}</p>` : ""}
      ${notes ? `<p class="note">${esc(notes)}</p>` : ""}
      ${damageHtml(e)}${tipsHtml(e)}`;
    openSheet();
  }

  // ---------- character stats + damage calculator ----------
  // You type in the characters' stats from the game's status screen (with gear on).
  // Damage ≈ base × K × (attacker POW − defFactor × defender DEF), from the game's own formula (data.damage).
  const charStats = () => {
    const g = (store[game] ||= {});
    const s = (g.stats ||= {});
    for (const c of data.chars.list) s[c.name] ||= {};
    if (s.hammer && !s._opt) { s._opt = { hammer: s.hammer }; delete s.hammer; }   // older saves
    return s;
  };
  const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);

  // ---------- badge / gear / battle effects (toggles) ----------
  // Each effect: who (characters it can apply to, or ["enemy"]), mods [{on?, dmg?, taken?, pow?, def?, spinyJump?}],
  // optional excl (only the strongest of a group counts) and shared (one switch for everyone in who).
  const fxCount = (st) => Object.values(st._fx || {}).filter((l) => l && l.length).length;
  function effectsHtml(D, st) {
    const FX = D?.effects; if (!FX?.length) return "";
    const groups = [...new Set(FX.map((f) => f.group))];
    const on = (f, w) => (st._fx?.[f.id] || []).includes(w);
    const box = (f, w, lbl) => `<label class="fx-who ${esc(w.split(" ").pop())}"><input type="checkbox" data-fx="${esc(f.id)}" data-who="${esc(w)}" ${on(f, w) ? "checked" : ""}>${esc(lbl)}</label>`;
    return `<details class="fx" ${fxCount(st) ? "open" : ""}><summary>Badges &amp; effects <span class="note">(<span id="fxcount">${fxCount(st)}</span> on)</span></summary>
      <p class="note">${esc(D.effectsNote || "")} Switch on what's active to see it in the damage you deal and take.</p>
      ${groups.map((g) => `<h4>${esc(g)}</h4>${FX.filter((f) => f.group === g).map((f) => `<div class="fx-row"><div><b>${esc(f.label)}</b>${f.note ? `<div class="note">${esc(f.note)}</div>` : ""}</div>
        <div class="fx-whos">${f.who[0] === "enemy" ? box(f, "enemy", "On") : f.shared ? box(f, f.who[0], "On") : f.who.map((w) => box(f, w, w)).join("")}</div></div>`).join("")}`).join("")}
      <button class="reset" id="fxclear">Turn all off</button></details>`;
  }
  // Active effects for a character (or "enemy"), keeping only the strongest one of each excl group.
  function activeFx(st, who) {
    const FX = data.damage?.effects || [];
    const act = FX.filter((f) => { const l = st._fx?.[f.id] || []; return f.shared ? l.includes(f.who[0]) && f.who.includes(who) : l.includes(who); });
    const best = {};
    for (const f of act) if (f.excl) {
      const v = (f.mods[0]?.dmg || f.mods[0]?.pow || 1);
      if (!best[f.excl] || v > best[f.excl].v) best[f.excl] = { f, v };
    }
    return act.filter((f) => !f.excl || best[f.excl].f === f);
  }
  // Product of one field over a character's active effects that apply to this attack.
  // kind: "jump"/"hammer"/… (solo attack name, lowercased) or "special:<attack name>".
  function fxMult(st, who, field, kind) {
    let m = 1;
    for (const f of activeFx(st, who)) for (const md of f.mods) {
      if (md[field] == null) continue;
      const sp = kind?.startsWith("special:");
      if (md.on && kind != null && !md.on.some((o) => (sp ? o === "special" || kind.slice(8).toLowerCase() === o : kind.startsWith(o)))) continue;
      if (md.on && kind == null) continue;
      m *= md[field];
    }
    return m;
  }

  function renderStats(view) {
    view = freshView(view);
    const C = data.chars, D = data.damage, st = charStats();
    const card = (c) => `<div class="bro-card ${esc(c.color || c.name)}"><div class="bro-head">
        ${c.sprite ? `<img class="bro-sprite" src="${esc(c.sprite)}" alt="">` : ""}<h3>${esc(c.name)}</h3></div><div class="bro-grid">
      ${(c.stats || C.stats).map((k) => `<label><small>${esc(k)}</small><input type="number" inputmode="numeric" min="0" max="9999"
        data-c="${esc(c.name)}" data-k="${esc(k)}" value="${esc(st[c.name][k] ?? "")}" placeholder="–"></label>`).join("")}
      </div></div>`;
    const pickers = (D?.options || data.options || []).map((o) => `<label class="setting solo" style="margin-top:12px"><div><b>${esc(o.label)}</b>
        <select data-opt="${esc(o.id)}">${o.values.map((v) => `<option ${(st._opt?.[o.id] ?? o.values[0]) === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div></label>`).join("");
    view.innerHTML = `
      <p class="note">Enter the numbers from the game's stats screen, with your gear on. They're saved on this device.
      ${D ? "Then hold an enemy in the Enemies tab to see the damage you'll deal and take." : ""}</p>
      <div class="bro-cards">${C.list.map(card).join("")}</div>
      ${pickers}
      ${effectsHtml(D, st)}
      <p class="note">${D ? `${D.formula === "mul" ? "Level, POW and DEF" : "Only POW and DEF"} are used for damage. The other stats are there so you can keep track of them.
        ${D.source ? `Formula from <a href="${esc(D.source)}" target="_blank" rel="noopener">${esc(D.sourceName || "research on the game's code")}</a>.` : ""}`
        : esc(C.noDamageNote || "This game's damage formula hasn't been published, so the app can't calculate damage for it yet. You can still keep your stats here.")}</p>`;
    view.addEventListener("input", (e) => {
      const i = e.target.closest("input[data-c]"); if (!i) return;
      st[i.dataset.c][i.dataset.k] = i.value; save();
    });
    view.addEventListener("change", (e) => {
      const f = e.target.closest("input[data-fx]");
      if (f) {
        const L = ((st._fx ||= {})[f.dataset.fx] ||= []).filter((n) => n !== f.dataset.who);
        if (f.checked) L.push(f.dataset.who);
        st._fx[f.dataset.fx] = L; save();
        const n = view.querySelector("#fxcount"); if (n) n.textContent = fxCount(st);
        return;
      }
      const s = e.target.closest("select[data-opt]"); if (!s) return;
      (st._opt ||= {})[s.dataset.opt] = s.value; save();
    });
    view.querySelector("#fxclear")?.addEventListener("click", () => { st._fx = {}; save(); renderStats(view); });
  }

  // A stat written like "19-22" is a range.
  const range = (e, k) => {
    const v = String(jpE(e[k + "Note"] ?? e[k] ?? "")).match(/\d+/g);
    return v ? [+v[0], +(v[1] ?? v[0])] : [e[k] ?? 0, e[k] ?? 0];
  };
  const span = (a, b) => (a === b ? `${a}` : `${Math.min(a, b)}–${Math.max(a, b)}`);

  const tipsHtml = (e) => (e.tips?.length ? `<h4>How to beat it</h4><ul class="tips">${e.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      ${e.wiki ? `<p class="note">From the <a href="${esc(e.wiki)}" target="_blank" rel="noopener">Super Mario Wiki</a>.</p>` : ""}` : "");

  // Boss guide: every boss in story order with the key facts and battle tips.
  const bgs = { q: "" };
  function renderBosses(view) {
    view = freshView(view);
    const me = myLevel();
    const list = data.enemies.filter((e) => roles(e).includes("Boss"));
    view.innerHTML = `<div class="toolbar"><input type="search" id="bq" placeholder="Search bosses…" value="${esc(bgs.q)}"><span class="count" id="bcount"></span></div>
      <p class="note">${me != null ? `Colors compare each boss with your level ${me}.` : `Enter your Level in the ${esc(data.chars?.label || "Stats")} tab to see which bosses are tough for you.`} Tap a boss for full stats and damage.</p>
      <div id="blist"></div>`;
    const yesNo = (v) => (v === true ? '<span class="good">✓</span>' : v === false ? '<span class="warn">✕</span>' : v === "some" ? '<span class="warn">some parts</span>' : "");
    const fill = () => {
      const q = bgs.q.trim().toLowerCase();
      const rows = list.filter((e) => !q || [e.name, e.alt, e.location, ...(e.tips || [])].join(" ").toLowerCase().includes(q));
      $("#bcount", view).textContent = `${rows.length} bosses`;
      $("#blist", view).innerHTML = rows.map((e, n) => {
        const lc = lvlClass(e, me), src = e.anim || e.sprite;
        const j = hurtBy(e, "jump"), h = hurtBy(e, "hammer");
        const stat = (k, l) => (e[k] != null ? `<span>${l} <b>${esc(jpE(String(e[k])))}</b></span>` : "");
        const drops = dropsOf(e).map((d) => jpE(d.name)).filter((x) => x && !/^(none|–|—|-)$/i.test(x));
        return `<section class="box boss-card">
          <button class="boss-head" data-id="${e.id}">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ""}
            <span class="boss-name"><b>${n + 1}. ${esc(label(e))}</b><small>${esc(locsOf(e)[0] || "")}</small></span>
            ${lc ? `<span class="lv-tag ${lc}">Lv ${e.lvl}</span>` : e.lvl != null ? `<span class="lv-tag lv-none">Lv ${e.lvl}</span>` : ""}</button>
          <div class="boss-stats">${stat("hp", "HP")}${stat("pow", "POW")}${stat("def", "DEF")}${stat("exp", "EXP")}
            ${j != null ? `<span>Jump ${yesNo(j)}</span>` : ""}${h != null ? `<span>Hammer ${yesNo(h)}</span>` : ""}</div>
          ${drops.length ? `<div class="note">Drops: ${esc(drops.join(", "))}</div>` : ""}
          ${e.tips?.length ? `<details><summary>How to beat it (${e.tips.length} tips)</summary><ul class="tips">${e.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
            ${e.wiki ? `<a class="note" href="${esc(e.wiki)}" target="_blank" rel="noopener">More on the Super Mario Wiki ↗</a>` : ""}</details>`
            : e.wiki ? `<a class="note" href="${esc(e.wiki)}" target="_blank" rel="noopener">Battle info on the Super Mario Wiki ↗</a>` : ""}
        </section>`;
      }).join("") || `<div class="empty">No bosses match.</div>`;
    };
    $("#bq", view).addEventListener("input", (e) => { bgs.q = e.target.value; fill(); });
    $("#blist", view).addEventListener("click", (e) => { const b = e.target.closest(".boss-head"); if (b) showEnemy(+b.dataset.id); });
    fill();
  }

  function damageHtml(e) {
    const D = data.damage; if (!D || !data.chars) return "";
    const st = charStats();
    // "sub" (Superstar Saga): base × K × (POW − defFactor × DEF)
    // "mul" (Partners in Time): K × POW × attacker Level ÷ DEF
    const mul = D.formula === "mul";
    if (e.noDamage) return `<h4>Damage</h4><p class="note">${esc(e.noDamage)}</p>`;
    const names = data.chars.list.filter((c) => !c.noDamage && (!e.fightBy || e.fightBy.includes(c.name))).map((c) => c.name);
    const bonus = Object.fromEntries(data.chars.list.map((c) => [c.name, c.levelBonus || 0]));
    const L = Object.fromEntries(names.map((n) => [n, num(st[n].Level) == null ? null : num(st[n].Level) + bonus[n]]));
    const calcAs = (lvl) => (pow, def, k) => Math.max(1, Math.round(mul ? (k * pow * (lvl ?? 1)) / Math.max(1, def) : D.base * k * (pow - D.defFactor * def)));
    // POW / DEF after "while active" effects (badges, conditional gear, buffs)
    const P = Object.fromEntries(names.map((n) => [n, num(st[n].POW) == null ? null : num(st[n].POW) * fxMult(st, n, "pow")]));
    const F = Object.fromEntries(names.map((n) => [n, num(st[n].DEF) == null ? null : num(st[n].DEF) * fxMult(st, n, "def")]));
    const ePowM = fxMult(st, "enemy", "pow"), eDefM = fxMult(st, "enemy", "def");
    const fxDeal = (who, kind) => fxMult(st, who, "dmg", kind);
    const scale = (v, m) => (m === 1 ? v : Math.max(1, Math.round(v * m)));
    const anyFx = fxCount(st) > 0;
    const lvlMissing = mul && names.some((n) => P[n] != null && L[n] == null);
    if (names.every((n) => P[n] == null && F[n] == null))
      return `<h4>Damage</h4><p class="note">Enter ${esc(names.join(" / "))}'s ${mul ? "Level, " : ""}POW and DEF in the <b>${esc(data.chars.label || "Bros. Stats")}</b> tab to see the damage you'll deal and take here.</p>`;
    let [eDef] = range(e, "def"), [pLo, pHi] = range(e, "pow"), hp = e.hp || 0;
    eDef *= eDefM; pLo *= ePowM; pHi *= ePowM;
    const first = (k) => ((e.gray || []).includes(k) ? "Normal" : String(infoVal(e, k) || "Normal").split(/[ ,]/)[0]);
    const hits = (d) => (hp && d > 0 ? `<span class="note">${Math.ceil(hp / d)} hit${Math.ceil(hp / d) === 1 ? "" : "s"} to defeat</span>` : "");
    const row = (lbl, val, extra = "") => `<div class="dmg-row"><span>${lbl}</span><b>${val}</b>${extra}</div>`;
    const opt = (id) => st._opt?.[id] ?? (D.options || []).find((o) => o.id === id)?.values[0];

    let out = "";
    for (const who of names) {
      if (P[who] == null) continue;
      let rows = "";
      for (const a of (D.solo || []).filter((x) => x.by === who)) {
        const ks = Array.isArray(a.k) ? a.k : a.k[opt(a.option)] || Object.values(a.k)[0];
        const calc = calcAs(L[who]), kind = a.name.toLowerCase(), fm = fxDeal(who, kind);
        const lo = scale(calc(P[who], eDef, Math.min(...ks)), fm), hi = scale(calc(P[who], eDef, Math.max(...ks)), fm);
        const name = a.option ? `${esc(a.name)} <span class="note">(${esc(opt(a.option))})</span>` : esc(a.name);
        const r = a.res ? first(a.res) : "Normal", el = a.elem ? first(a.elem) : "Normal";
        const m = D.elemMult?.[el];
        if (m && r === "Normal") {
          const lo2 = Math.max(1, Math.round(lo * m)), hi2 = Math.max(1, Math.round(hi * m));
          rows += row(name, span(lo2, hi2), (m > 1 ? `<span class="good">${esc(el)}: ×${m}</span>` : `<span class="warn">Resists it: ×${m}</span>`) + hits(lo2));
          continue;
        }
        const sk = fxMult(st, who, "spinyJump", kind);
        if (r === "Spiny" && sk !== 1) rows += row(name, span(scale(lo, sk), scale(hi, sk)), `<span class="good">Spiny-Killer: ×${sk}</span>` + hits(scale(lo, sk)));
        else if (r === "Spiny") rows += row(name, "✕", `<span class="warn">Spiny: you take damage instead</span>`);
        else if (r === "Immune" || r === "None") rows += row(name, "✕", `<span class="warn">Can't hurt it</span>`);
        else if (r === "Weak") rows += row(name, "1", `<span class="warn">Barely hurts it</span>`);
        else if (el === "Heal") rows += row(name, "✕", `<span class="warn">Heals it</span>`);
        else {
          const lk = a.lucky ? scale(calc(P[who], eDef, a.lucky), fm) : D.luckyMult ? Math.round(hi * D.luckyMult) : null;
          rows += row(name, span(lo, hi), (lk ? `<span class="note">Lucky ${lk}</span>` : "") + (el === "Critical" ? `<span class="good">Critical: extra damage</span>` : "") + hits(lo));
        }
      }
      if (rows) out += `<div class="dmg-block ${esc(who.split(" ").pop())}"><h5>${esc(who)} deals</h5>${rows}</div>`;
    }
    let rows = "";
    for (const b of D.special || []) {
      const one = (k, by) => (k == null ? NaN : by.reduce((sum, w) => sum + (P[w] == null ? NaN : scale(calcAs(L[w])(P[w], eDef, k), fxDeal(w, "special:" + b.name))), 0));
      const n = one(b.k, b.by), adv = one(b.adv, b.advBy || b.by);
      if (isNaN(n)) continue;
      const el = b.elem ? first(b.elem) : "Normal";
      const br = b.res ? first(b.res) : "Normal";
      if (br !== "Normal") { rows += row(esc(b.name), "✕", `<span class="warn">${br === "Spiny" ? "Spiny: can't jump on it" : "Can't reach it"}</span>`); continue; }
      const tag = el === "Heal" ? `<span class="warn">Heals it</span>` : el === "Critical" ? `<span class="good">Critical</span>` : "";
      const val = el === "Heal" ? "✕" : `${n}${b.adv != null ? ` <span class="note">/ ${esc(D.advLabel || "Adv")} ${isNaN(adv) ? "?" : adv}</span>` : ""}`;
      rows += row(`${esc(b.name)}${b.note ? ` <span class="note">${esc(b.note)}</span>` : ""}`, val, tag + (el === "Heal" ? "" : hits(n)));
    }
    if (rows) out += `<div class="dmg-block"><h5>${esc(D.specialLabel || "Bros. Attacks")} <span class="note">(${esc(D.specialNote || "all commands Excellent")})</span></h5>${rows}</div>`;
    let take = "";
    for (const who of names) {
      if (F[who] == null) continue;
      const ek = e.enemyK || [].concat(D.enemyK ?? 1), calc = calcAs(e.lvl);
      const tm = fxMult(st, who, "taken");
      const lo = scale(calc(pLo, F[who], Math.min(...ek)), tm), hi = scale(calc(pHi, F[who], Math.max(...ek)), tm), myHp = num(st[who].HP);
      take += row(esc(who), span(lo, hi), myHp ? `<span class="note">${Math.ceil(myHp / Math.max(lo, hi))} hits to KO you</span>` : "");
    }
    if (take) out += `<div class="dmg-block take"><h5>You take <span class="note">(per hit, no dodge${data.damage.formula === "mul" ? ", weakest–strongest attack" : ""})</span></h5>${take}</div>`;
    if (anyFx) out = `<p class="good">Badges &amp; effects on: ${esc((data.damage.effects || []).filter((f) => (st._fx?.[f.id] || []).length).map((f) => f.label).join(", "))}</p>` + out;
    if (lvlMissing) out = `<p class="warn">Enter each character's Level too: this game's damage depends on it.</p>` + out;
    return `<h4>Damage</h4>${out}<p class="note">${esc(D.note || "Estimates from the game's damage formula, rounded. Badges, POW/DEF Up effects and Lucky hits aren't included. Some enemy attacks can hit harder or softer than the basic formula.")}</p>`;
  }

  // ---------- generic check list helpers ----------
  function progress(list, total) {
    const n = doneCount(list);
    const pct = total ? Math.round((n / total) * 100) : 0;
    return `<div class="progress"><div class="bar"><i style="width:${pct}%"></i></div><b>${n} / ${total} · ${pct}%</b>
      <button class="reset" data-reset="${esc(list)}">Reset</button></div>`;
  }
  function wireChecks(view, list, rerender) {
    view.addEventListener("change", (e) => {
      const cb = e.target.closest("input[data-key]"); if (!cb) return;
      checks(game, list)[cb.dataset.key] = cb.checked; save();
      rerender();
    });
    view.addEventListener("click", (e) => {
      const r = e.target.closest("[data-reset]");
      if (!r) return;
      if (confirm("Clear all checkmarks on this tab?")) { store[game][list] = {}; save(); rerender(); }
    });
  }
  const ts = { q: "", hideDone: false, reach: false };
  const itemRow = (key, done, title, sub) =>
    `<label class="item ${done ? "done" : ""}"><input type="checkbox" data-key="${esc(key)}" ${done ? "checked" : ""}>
      <div><div class="t">${title}</div>${sub ? `<div class="s">${sub}</div>` : ""}</div></label>`;

  // ---------- checklists (beans, attack pieces, cards…) ----------
  // Items can list moves they need (req). Tick the moves you have in "Moves you have", then
  // "Only ones I can get" hides items that still need something you don't have.
  function renderChecklist(view, cl) {
    view = freshView(view);
    const c = checks(game, cl.id);
    const have = checks(game, "moves");
    const moves = cl.moves || [];
    const keyed = cl.items.map((b, i) => ({ ...b, key: String(i) }));
    view.innerHTML = `<div id="bprog"></div>
      ${cl.intro ? `<p class="note">${cl.intro}</p>` : ""}
      ${moves.length ? `<div class="moves">
        <div class="moves-h"><b>Moves you have</b><span class="note">Tap to turn on</span></div>
        <div class="move-chips">${moves.map((m) => `<button class="mchip" data-move="${esc(m)}" aria-pressed="${!!have[m]}">${esc(m)}</button>`).join("")}</div>
      </div>` : ""}
      <div class="toolbar">
        <input type="search" id="tq" placeholder="Search ${esc(cl.label.toLowerCase())}…" value="${esc(ts.q)}">
        ${moves.length ? `<label class="chip"><input type="checkbox" id="breach" ${ts.reach ? "checked" : ""}> Only ones I can get</label>` : ""}
        <label class="chip"><input type="checkbox" id="thide" ${ts.hideDone ? "checked" : ""}> Hide collected</label>
      </div>
      <div id="blist"></div>
      ${cl.note ? `<p class="note">${cl.note}</p>` : ""}`;
    const missing = (b) => (b.req || []).filter((m) => !have[m]);
    const fill = () => {
      $("#bprog", view).innerHTML = progress(cl.id, cl.items.length);
      const q = ts.q.toLowerCase();
      const areas = [...new Set(keyed.map((b) => b.group || ""))];
      $("#blist", view).innerHTML = areas.map((a) => {
        const all = keyed.filter((b) => (b.group || "") === a);
        const got = all.filter((b) => c[b.key]).length;
        const shown = all.filter((b) => (!ts.hideDone || !c[b.key]) && (!ts.reach || !moves.length || !missing(b).length) &&
          (!q || [a, b.title, b.desc, ...(b.req || [])].join(" ").toLowerCase().includes(q)));
        if (!shown.length) return "";
        return `<div class="group">${a ? `<h3>${esc(a)} <small>${got}/${all.length}</small></h3>` : ""}<div class="list">
          ${shown.map((b) => {
            const miss = missing(b);
            const reqs = !moves.length ? "" : (b.req || []).length ? `<div class="reqs">${b.req.map((m) =>
              `<span class="req ${have[m] ? "ok" : "no"}">${have[m] ? "✓ " : ""}${esc(m === cl.findMove && b.hidden ? `${m} (to find it)` : m)}</span>`).join("")}</div>`
              : `<div class="reqs"><span class="req none">No special moves</span></div>`;
            const when = (b.when ? `<div class="when">⏱ ${esc(b.when)}</div>` : "") + (b.missable ? `<div class="miss-why">⚠ ${esc(b.missable)}</div>` : "");
            const title = `${b.icon ? `<img class="cl-icon" src="${esc(b.icon)}" alt="" loading="lazy">` : ""}${esc(b.title || `${cl.itemLabel || "Item"} #${+b.key + 1}`)}${b.hidden ? '<span class="pill hidden">Hidden</span>' : ""}${b.missable ? '<span class="pill miss">Missable</span>' : ""}${moves.length && miss.length && !c[b.key] ? '<span class="pill lock">Needs moves</span>' : ""}`;
            return itemRow(b.key, c[b.key], title, reqs + when + esc(jpG(b.desc || "")));
          }).join("")}
        </div></div>`;
      }).join("") || `<div class="empty">Nothing to show.</div>`;
      renderTabs();
    };
    wireChecks(view, cl.id, fill);
    $("#tq", view).addEventListener("input", (e) => { ts.q = e.target.value; fill(); });
    $("#thide", view).addEventListener("change", (e) => { ts.hideDone = e.target.checked; fill(); });
    $("#breach", view)?.addEventListener("change", (e) => { ts.reach = e.target.checked; fill(); });
    view.querySelector(".move-chips")?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-move]"); if (!b) return;
      have[b.dataset.move] = !have[b.dataset.move]; save();
      b.setAttribute("aria-pressed", !!have[b.dataset.move]);
      fill();
    });
    fill();
  }

  // ---------- attacks (Bros. Attacks, Special Attacks, Bros. Moves…) ----------
  function renderAttacks(view) {
    view = freshView(view);
    const A = data.attacks, c = checks(game, "bros");
    const fill = () => {
      view.innerHTML = progress("bros", A.items.length * (A.advanced ? 2 : 1)) +
        `<p class="note">${esc(A.note || `Check off each attack when you learn it${A.advanced ? `, and again when you unlock its ${A.advanced} version` : ""}.`)}</p>
        <div class="attacks">${A.items.map((a, i) => {
          const kv = [["How to get", a.where], [A.advanced || "Advanced", a.adv], ["Bonus", a.advNote], ["What it does", a.desc]]
            .filter(([, v]) => v && !/^[–—-]$/.test(v)).map(([k, v]) => `<span>${esc(k)}</span><span>${esc(jpG(v))}</span>`).join("");
          const meta = [a.cost ? `${A.costLabel || "BP"} ${a.cost}` : "", a.target ? `Target: ${a.target}` : ""].filter(Boolean).join(" · ");
          return `<div class="atk ${esc(a.color || a.bro || "")}">
            ${a.icon ? `<img class="atk-icon" src="${esc(a.icon)}" alt="">` : ""}
            <h3>${esc(a.name)} ${a.bro ? `<span class="pill ${esc(a.color || a.bro)}">${esc(a.bro)}</span>` : ""}</h3>
            ${meta ? `<div class="s">${esc(jpG(meta))}</div>` : ""}
            <div class="kv">${kv}</div>
            <div class="checks">
              <label><input type="checkbox" data-key="${i}" ${c[i] ? "checked" : ""}> ${esc(A.learnedLabel || "Learned")}</label>
              ${A.advanced ? `<label><input type="checkbox" data-key="${i}a" ${c[i + "a"] ? "checked" : ""}> ${esc(A.advanced)}</label>` : ""}
            </div>
          </div>`;
        }).join("")}</div>`;
      renderTabs();
    };
    wireChecks(view, "bros", fill); fill();
  }

  // ---------- gear (clothing, badges, accessories…) ----------
  const gs = { kind: "all" };
  // Shop lists: what each shop sells, with a coin budget and a mark on gear you already own.
  const shs = { q: "", area: "" };
  function renderShops(view) {
    view = freshView(view);
    const S = data.shops.sections, st = (store[game] ||= {});
    const areas = [...new Set(S.map((x) => x.area))];
    if (shs.area && !areas.includes(shs.area)) shs.area = "";
    const owned = new Set();
    const gc = checks(game, "gear");
    for (const sec of data.gear?.sections || []) sec.items.forEach((g, i) => { if (gc[sec.key + i]) owned.add(g.name.toLowerCase()); });
    view.innerHTML = `<div class="toolbar">
        <input type="search" id="shq" placeholder="Search shop items…" value="${esc(shs.q)}">
        ${areas.length > 1 ? `<select id="sharea"><option value="">All places</option>${areas.map((a) => `<option ${shs.area === a ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>` : ""}
        <label class="chip coins">🪙 I have <input type="number" id="shcoins" inputmode="numeric" min="0" placeholder="coins" value="${esc(st._coins ?? "")}"></label>
      </div><div id="shlist"></div>
      <p class="note">Prices in coins. Gear you've checked off on the Gear tab shows <span class="pill owned">Have</span>. Source: <a href="${esc(data.shops.source)}" target="_blank" rel="noopener">Super Mario Wiki</a>.</p>`;
    const fill = () => {
      const q = shs.q.trim().toLowerCase(), cash = num(st._coins);
      $("#shlist", view).innerHTML = S.filter((x) => !shs.area || x.area === shs.area).map((x) => {
        const rows = x.items.filter((it) => !q || [it.name, it.desc, it.when, it.type, x.shop, x.area].join(" ").toLowerCase().includes(q));
        if (!rows.length) return "";
        const title = x.area && x.area !== x.shop ? `${esc(x.area)} <small>· ${esc(x.shop)}</small>` : esc(x.shop);
        return `<section class="box shop"><h3>${title} <small>${rows.length}</small></h3>${rows.map((it) => {
          const p = num(String(it.price).replace(/,/g, "")), poor = cash != null && p != null && p > cash;
          return `<div class="shop-row ${poor ? "poor" : ""}"><div><b>${esc(it.name)}</b>${owned.has(it.name.toLowerCase()) ? '<span class="pill owned">Have</span>' : ""}${it.type ? `<span class="pill">${esc(it.type)}</span>` : ""}
            ${it.desc ? `<div class="sub">${esc(it.desc)}</div>` : ""}${it.when ? `<div class="sub">⏱ ${esc(it.when)}</div>` : ""}</div>
            <span class="price">${esc(it.price)}</span></div>`;
        }).join("")}</section>`;
      }).join("") || `<div class="empty">Nothing matches.</div>`;
    };
    $("#shq", view).addEventListener("input", (e) => { shs.q = e.target.value; fill(); });
    $("#sharea", view)?.addEventListener("change", (e) => { shs.area = e.target.value; fill(); });
    $("#shcoins", view).addEventListener("input", (e) => { st._coins = e.target.value; save(); fill(); });
    fill();
  }

  // Gear builder: pick one piece of each kind per character and see what the set adds up to.
  const gearFor = (g, who, chars) => {
    const f = g.for || "";
    if (!f || f === "Both" || f === "Bros." || f === "Adults") return who === "Mario" || who === "Luigi";
    if (f === "Babies") return who.startsWith("Baby");
    return f === who || (f === "Bowser" && who === "Bowser");
  };
  // "+20%", "35 (45 in the Japanese version)", "–"  →  { v: 20, pct: true } | null
  const gearNum = (v) => {
    const t = String(jpG(v) ?? "").trim();
    const m = t.match(/^([+-]?\d+(?:\.\d+)?)(%?)/);
    return m && +m[1] ? { v: +m[1], pct: !!m[2] } : null;
  };
  function gearTotals(items) {
    const flat = {}, pct = {}, fx = [];
    for (const g of items) {
      for (const [k, v] of Object.entries(g.stats || {})) {
        const n = gearNum(v); if (!n) continue;
        (n.pct ? pct : flat)[k] = ((n.pct ? pct : flat)[k] || 0) + n.v;
      }
      for (const m of String(g.desc || "").matchAll(/(\d+)% (POW|HP|DEF|SPEED|SP|BP|STACHE) Booster/gi)) pct[m[2].toUpperCase()] = (pct[m[2].toUpperCase()] || 0) + +m[1];
      const e = jpG(g.effect);
      if (e && !/^[–—-]+$/.test(e)) fx.push(`${g.name}: ${e}`);
      else if (g.desc && !/No special effect/i.test(g.desc) && !/^\d+% \w+ Booster/i.test(g.desc)) fx.push(`${g.name}: ${jpG(g.desc)}`);
    }
    return { flat, pct, fx };
  }
  function renderBuild(view) {
    view = freshView(view);
    const G = data.gear, st = (store[game] ||= {}), B = (st._build ||= {});
    const who = data.chars.list.map((c) => c.name).filter((n) => G.sections.some((sec) => sec.items.some((g) => gearFor(g, n))));
    const gc = checks(game, "gear");
    view.innerHTML = `<p class="note">Pick one piece of each kind for each character to see what the whole set adds. Your choices are saved.</p>
      <div class="toolbar"><label class="chip"><input type="checkbox" id="bown" ${st._buildOwned ? "checked" : ""}> Only gear I've collected</label></div>
      <div id="blist"></div>`;
    const fill = () => {
      $("#blist", view).innerHTML = who.map((n) => {
        const mine = (B[n] ||= {});
        const picks = [];
        const rows = G.sections.map((sec) => {
          const opts = sec.items.map((g, i) => ({ g, i })).filter(({ g, i }) => gearFor(g, n) && (!st._buildOwned || gc[sec.key + i] || mine[sec.key] === i));
          if (!opts.length) return "";
          const cur = mine[sec.key];
          if (cur != null && sec.items[cur]) picks.push(sec.items[cur]);
          return `<label class="build-slot"><span>${esc(sec.label)}</span><select data-who="${esc(n)}" data-sec="${esc(sec.key)}"><option value="">— none —</option>
            ${opts.map(({ g, i }) => `<option value="${i}" ${cur === i ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label>`;
        }).join("");
        const T = gearTotals(picks);
        const stat = (o, pc) => Object.entries(o).map(([k, v]) => `<span class="build-stat">${esc(k)} <b>${v > 0 ? "+" : ""}${v}${pc ? "%" : ""}</b></span>`).join("");
        const tot = stat(T.flat) + stat(T.pct, true);
        return `<section class="box build ${esc(n.split(" ").pop())}"><h3>${esc(n)} <small>${picks.length} equipped</small></h3>${rows}
          <div class="build-tot">${tot || '<span class="note">Pick gear to see the totals.</span>'}</div>
          ${T.fx.length ? `<ul class="build-fx">${T.fx.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
          ${picks.length ? `<button class="btn small" data-clear="${esc(n)}">Clear ${esc(n)}</button>` : ""}</section>`;
      }).join("");
    };
    $("#blist", view).addEventListener("change", (e) => {
      const sel = e.target.closest("select[data-sec]"); if (!sel) return;
      const m = (B[sel.dataset.who] ||= {});
      if (sel.value === "") delete m[sel.dataset.sec]; else m[sel.dataset.sec] = +sel.value;
      save(); fill();
    });
    $("#blist", view).addEventListener("click", (e) => {
      const b = e.target.closest("[data-clear]"); if (!b) return;
      B[b.dataset.clear] = {}; save(); fill();
    });
    $("#bown", view).addEventListener("change", (e) => { st._buildOwned = e.target.checked; save(); fill(); });
    fill();
  }

  function renderGear(view) {
    view = freshView(view);
    const G = data.gear, c = checks(game, "gear");
    const total = G.sections.reduce((n, s) => n + s.items.length, 0);
    if (gs.kind !== "all" && !G.sections.some((s) => s.key === gs.kind)) gs.kind = "all";
    view.innerHTML = `<div id="gprog"></div>
      <div class="toolbar">
        <input type="search" id="tq" placeholder="Search gear, effects, where to get…" value="${esc(ts.q)}">
        ${G.sections.length > 1 ? `<select id="gkind"><option value="all">All gear</option>
          ${G.sections.map((s) => `<option value="${esc(s.key)}" ${gs.kind === s.key ? "selected" : ""}>${esc(s.label)} only</option>`).join("")}</select>` : ""}
        <label class="chip"><input type="checkbox" id="thide" ${ts.hideDone ? "checked" : ""}> Hide collected</label>
      </div><div id="glist"></div>${G.note ? `<p class="note">${esc(G.note)}</p>` : ""}`;
    const fill = () => {
      $("#gprog", view).innerHTML = progress("gear", total);
      const q = ts.q.toLowerCase();
      const sub = (g) => {
        const stats = Object.entries(g.stats || {}).map(([k, v]) => [k, jpG(v)]).filter(([, v]) => v && !/^[–—-]$/.test(v) && v !== "0")
          .map(([k, v]) => `${esc(k)} ${/^[+-]/.test(v) ? "" : "+"}${esc(v)}`).join(" · ");
        const price = jpG(g.price);
        return [stats, g.effect && !/^[–—-]$/.test(g.effect) ? `Effect: ${esc(jpG(g.effect))}` : "", g.desc ? esc(jpG(g.desc)) : "",
          g.where ? `Get it: ${esc(jpG(g.where))}` : "", price && !/^[–—-]$/.test(price) ? `${esc(price)} coins` : ""].filter(Boolean).join("<br>");
      };
      $("#glist", view).innerHTML = G.sections.filter((s) => gs.kind === "all" || gs.kind === s.key).map((s) => {
        const shown = s.items.map((g, i) => ({ g, key: s.key + i }))
          .filter(({ g, key }) => (!ts.hideDone || !c[key]) && (!q || JSON.stringify(g).toLowerCase().includes(q)));
        const got = s.items.filter((_, i) => c[s.key + i]).length;
        return shown.length ? `<div class="group"><h3>${esc(s.label)} <small>${got}/${s.items.length}</small></h3><div class="list">${shown.map(({ g, key }) =>
          itemRow(key, c[key], `${esc(g.name)}${g.for ? `<span class="pill ${esc(g.for.split(" ")[0])}">${esc(g.for)}</span>` : ""}${g.missable ? '<span class="pill miss">Missable</span>' : ""}`,
            (g.missable ? `<div class="miss-why">⚠ ${esc(g.missable)}</div>` : "") + sub(g))).join("")}</div></div>` : "";
      }).join("") || `<div class="empty">Nothing to show.</div>`;
      renderTabs();
    };
    wireChecks(view, "gear", fill);
    $("#tq", view).addEventListener("input", (e) => { ts.q = e.target.value; fill(); });
    $("#thide", view).addEventListener("change", (e) => { ts.hideDone = e.target.checked; fill(); });
    $("#gkind", view)?.addEventListener("change", (e) => { gs.kind = e.target.value; fill(); });
    fill();
  }

  // ---------- Battle Plug combo finder (Brothership) ----------
  // Put up to maxSlots plugs in the Power Taps; shows combos that are on, and ones that need one more plug.
  function renderPlugs(view) {
    view = freshView(view);
    const PC = data.plugCombos, st = (store[game] ||= {});
    const sel = (st._plugs ||= []);
    const byName = Object.fromEntries(PC.plugs.map((p) => [p.name, p]));
    const icon = (n) => (byName[n]?.icon ? `<img src="${esc(byName[n].icon)}" alt="">` : "");
    // How many slots of a combo the current plugs fill (each plug used once).
    const filled = (c) => {
      let best = 0; const used = new Array(sel.length).fill(false);
      const go = (i, n) => {
        if (i === c.slots.length) { best = Math.max(best, n); return; }
        go(i + 1, n);
        sel.forEach((p, j) => { if (!used[j] && c.slots[i].includes(p)) { used[j] = true; go(i + 1, n + 1); used[j] = false; } });
      };
      go(0, 0); return best;
    };
    const comboCard = (c, cls) => `<div class="plug-combo ${cls}"><div class="t">${c.name ? esc(c.name) : "Combo"}${c.official ? "" : ' <span class="pill">Quirk</span>'}</div>
      <div class="plug-req">${c.slots.map((s) => s.map((n) => `<span class="plug-chip ${sel.includes(n) ? "have" : ""}">${icon(n)}${esc(n)}</span>`).join('<span class="note"> or </span>')).join('<span class="plus">+</span>')}</div>
      <div class="note">${esc(c.effect)}</div></div>`;
    view.innerHTML = `<p class="note">${esc(PC.intro || "")}</p>
      <div class="plug-slots" id="pslots"></div>
      <div id="pres"></div>
      <div class="toolbar"><input type="search" id="pq" placeholder="Search plugs…"></div>
      <div class="plug-grid" id="pgrid"></div>
      <details class="badge-chart"><summary>All combos (${PC.combos.length})</summary><div id="pall"></div></details>
      ${PC.note ? `<p class="note">${esc(PC.note)}</p>` : ""}
      <p class="note">Source: <a href="${esc(PC.source)}" target="_blank" rel="noopener">Super Mario Wiki</a></p>`;
    let q = "";
    const fill = () => {
      $("#pslots", view).innerHTML = Array.from({ length: PC.maxSlots }, (_, i) => sel[i]
        ? `<button class="plug-slot full" data-rm="${i}" title="Take out">${icon(sel[i])}<span>${esc(sel[i])}</span></button>`
        : `<div class="plug-slot"><span class="note">Power Tap ${i + 1}</span></div>`).join("");
      const on = PC.combos.filter((c) => filled(c) === c.slots.length);
      const near = PC.combos.filter((c) => sel.length < PC.maxSlots && filled(c) === c.slots.length - 1 && filled(c) > 0);
      $("#pres", view).innerHTML = !sel.length ? `<div class="empty">Tap plugs below to plug them in.</div>`
        : `<h4>Combos on (${on.length})</h4>${on.map((c) => comboCard(c, "on")).join("") || `<p class="note">None yet with these plugs.</p>`}
           ${near.length ? `<h4>One plug away</h4>${near.map((c) => comboCard(c, "near")).join("")}` : ""}`;
      const ql = q.toLowerCase();
      $("#pgrid", view).innerHTML = PC.plugs.filter((p) => !ql || (p.name + " " + p.effect).toLowerCase().includes(ql)).map((p) => {
        const n = sel.filter((x) => x === p.name).length;
        return `<button class="plug-btn ${n ? "on" : ""}" data-add="${esc(p.name)}">${icon(p.name)}<span><b>${esc(p.name)}${n > 1 ? ` ×${n}` : ""}</b><small>${esc(p.effect)}</small></span></button>`;
      }).join("");
      $("#pall", view).innerHTML = PC.combos.map((c) => comboCard(c, filled(c) === c.slots.length ? "on" : "")).join("");
    };
    view.addEventListener("click", (e) => {
      const a = e.target.closest("[data-add]"), r = e.target.closest("[data-rm]");
      if (a) { if (sel.length >= PC.maxSlots) { const i = sel.indexOf(a.dataset.add); if (i < 0) return; } else { sel.push(a.dataset.add); save(); fill(); return; } }
      if (r) { sel.splice(+r.dataset.rm, 1); save(); fill(); }
    });
    $("#pq", view).addEventListener("input", (e) => { q = e.target.value; fill(); });
    fill();
  }

  // ---------- badge calculator ----------
  // Pick one of Mario's badges and one of Luigi's; shows what that pair does (from the game's combo chart).
  function renderBadges(view) {
    view = freshView(view);
    const B = data.badges, st = (store[game] ||= {});
    const sel = (st._badges ||= { mario: B.mario[0].name, luigi: B.luigi[0].name });
    if (!B.mario.some((b) => b.name === sel.mario)) sel.mario = B.mario[0].name;
    if (!B.luigi.some((b) => b.name === sel.luigi)) sel.luigi = B.luigi[0].name;
    const icon = (b) => (b.icon ? `<img src="${esc(b.icon)}" alt="">` : "");
    const picker = (side, who) => `<div class="bro-card ${who}"><h3>${who}'s badge</h3><div class="badge-pick">${B[side].map((b) =>
      `<button class="badge-btn ${sel[side] === b.name ? "on" : ""}" data-side="${side}" data-name="${esc(b.name)}">${icon(b)}<span>${esc(b.name.replace(/ Badge$/, ""))}</span></button>`).join("")}</div>
      <div class="badge-info" id="info-${side}"></div></div>`;
    const info = (b) => [b.desc ? esc(b.desc) : "", b.where ? `Get it: ${esc(b.where)}` : "", b.price ? `${esc(b.price)} coins` : ""].filter(Boolean).join("<br>");
    view.innerHTML = `${B.intro ? `<p class="note">${esc(B.intro)}</p>` : ""}
      <div class="badge-result" id="bres"></div>
      <div class="bros">${picker("mario", "Mario")}${picker("luigi", "Luigi")}</div>
      <details class="badge-chart"><summary>All combinations</summary><div class="tablewrap"><table><tr><th></th>${B.mario.map((m) => `<th>${icon(m)}<br>${esc(m.name.replace(/ Badge$/, ""))}</th>`).join("")}</tr>
        ${B.luigi.map((l) => `<tr><th>${icon(l)}<br>${esc(l.name.replace(/ Badge$/, ""))}</th>${B.mario.map((m) => `<td data-m="${esc(m.name)}" data-l="${esc(l.name)}">${esc(B.combos[m.name + "|" + l.name] || "")}</td>`).join("")}</tr>`).join("")}
      </table></div><p class="note">Columns are Mario's badges, rows are Luigi's. Tap a cell to pick that pair.</p></details>
      ${B.note ? `<p class="note">${esc(B.note)}</p>` : ""}
      <p class="note">Source: <a href="${esc(B.source)}" target="_blank" rel="noopener">Super Mario Wiki</a></p>`;
    const fill = () => {
      const m = B.mario.find((b) => b.name === sel.mario), l = B.luigi.find((b) => b.name === sel.luigi);
      $("#bres", view).innerHTML = `<div class="badge-pair">${icon(m)}<span>+</span>${icon(l)}</div>
        <div class="badge-names"><b class="m">${esc(m.name)}</b> + <b class="l">${esc(l.name)}</b></div>
        <div class="badge-effect">${esc(B.combos[m.name + "|" + l.name] || "No effect listed.")}</div>`;
      view.querySelectorAll(".badge-btn").forEach((b) => b.classList.toggle("on", sel[b.dataset.side] === b.dataset.name));
      view.querySelectorAll(".badge-chart td").forEach((td) => td.classList.toggle("on", td.dataset.m === sel.mario && td.dataset.l === sel.luigi));
      $("#info-mario", view).innerHTML = info(m);
      $("#info-luigi", view).innerHTML = info(l);
    };
    view.addEventListener("click", (e) => {
      const b = e.target.closest(".badge-btn"), td = e.target.closest(".badge-chart td");
      if (b) sel[b.dataset.side] = b.dataset.name;
      else if (td) { sel.mario = td.dataset.m; sel.luigi = td.dataset.l; $("#bres", view).scrollIntoView({ behavior: "smooth", block: "start" }); }
      else return;
      save(); fill();
    });
    fill();
  }

  render();
})();
