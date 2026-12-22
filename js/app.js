(function () {
  "use strict";

  const icon = (name) => `icons/${name}.svg`;

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v == null ? fallback : JSON.parse(v);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {}
    }
  };

  const BIZ = [
    { id: "restaurant", name: "Εστίαση", icon: "restaurant-outline" },
    { id: "hotel", name: "Ξενοδοχείο", icon: "bed-outline" },
    { id: "retail", name: "Λιανική", icon: "storefront-outline" },
    { id: "wholesale", name: "Χονδρική και αποθήκη", icon: "cube-outline" },
    { id: "accounting", name: "Λογιστήριο", icon: "calculator-outline" }
  ];

  const CAT_ICON = {
    pelates: "people-outline", lista: "list-outline", apothiki: "cube-outline", kostos: "calculator-outline",
    crm: "calendar-outline", rythmiseis: "mail-outline", periferiaka: "card-outline", aade: "shield-checkmark-outline",
    deltio: "car-outline", logistiki: "document-text-outline", "kal-setup": "construct-outline",
    "kal-recipes": "restaurant-outline", "kal-stock": "clipboard-outline", "kal-fb": "pie-chart-outline",
    "kal-production": "flame-outline", "kal-daily": "today-outline", "kal-b": "qr-code-outline",
    "kal-fb2": "stats-chart-outline", "kal-pos": "wallet-outline", "kal-support": "help-buoy-outline",
    "hot-hotel": "sparkles-outline", "hot-docs": "receipt-outline", "hot-cm": "swap-horizontal-outline",
    "hot-contracts": "briefcase-outline", "hot-prices": "pricetags-outline", "hot-pricing": "people-circle-outline",
    "hot-res": "bed-outline"
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  function normChar(c) {
    let n = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (n === "ς") n = "σ";
    return n.length === 1 ? n : c.toLowerCase().charAt(0) || c;
  }

  function norm(s) {
    let out = "";
    for (const c of s) out += normChar(c);
    return out;
  }

  function toTerms(query) {
    return norm(query)
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (/^[α-ω]+$/.test(w) && w.length >= 5 ? w.replace(/[αεηιουωσ]{1,2}$/, "") : w));
  }

  function highlight(el, words) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const text = node.nodeValue;
      const n = norm(text);
      const ranges = [];
      words.forEach((w) => {
        let from = 0;
        let pos;
        while ((pos = n.indexOf(w, from)) !== -1) {
          ranges.push([pos, pos + w.length]);
          from = pos + w.length;
        }
      });
      if (!ranges.length) return;
      ranges.sort((a, b) => a[0] - b[0]);
      const merged = [ranges[0]];
      for (const r of ranges.slice(1)) {
        const last = merged[merged.length - 1];
        if (r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
        else merged.push(r);
      }
      const frag = document.createDocumentFragment();
      let cur = 0;
      merged.forEach(([a, b]) => {
        if (a > cur) frag.append(text.slice(cur, a));
        const mark = document.createElement("mark");
        mark.textContent = text.slice(a, b);
        frag.append(mark);
        cur = b;
      });
      if (cur < text.length) frag.append(text.slice(cur));
      node.replaceWith(frag);
    });
  }

  const sections = [...document.querySelectorAll("#content [data-manual]")].map((sec) => ({
    title: sec.querySelector("h2").textContent.trim(),
    cats: [...sec.querySelectorAll("[data-cat]")].map((c) => {
      const intro = c.querySelector(".acc-body > p");
      const cat = {
        id: c.id,
        title: c.querySelector(".acc-btn .min-w-0").textContent.trim(),
        icon: CAT_ICON[c.id] || "document-text-outline",
        biz: (c.dataset.biz || "").split(/\s+/).filter(Boolean),
        intro: intro ? intro.innerHTML : "",
        tasks: []
      };
      cat.tasks = [...c.querySelectorAll("[data-task]")].map((a, i) => ({
        id: `${c.id}-${i + 1}`,
        cat,
        title: a.querySelector("h3").textContent.trim(),
        html: a.innerHTML,
        text: norm(a.textContent.replace(/\s+/g, " "))
      }));
      return cat;
    })
  }));
  const catById = new Map();
  const taskById = new Map();
  sections.forEach((s) => s.cats.forEach((c) => {
    catById.set(c.id, c);
    c.tasks.forEach((t) => taskById.set(t.id, t));
  }));

  let biz = store.get("biz", null);
  if (!Array.isArray(biz) || !biz.length) biz = null;
  let theme = store.get("theme", "dark");
  let recents = store.get("recents", []).filter((id) => taskById.has(id));
  let saved = store.get("saved", []).filter((id) => taskById.has(id));

  const allowed = (cat) => !!biz && cat.biz.some((b) => biz.includes(b));
  const visibleSections = () =>
    sections.map((s) => ({ title: s.title, cats: s.cats.filter(allowed) })).filter((s) => s.cats.length);
  const visibleTasks = (ids) => ids.map((id) => taskById.get(id)).filter((t) => t && allowed(t.cat));

  function applyTheme() {
    document.documentElement.classList.toggle("dark", theme !== "light");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme !== "light" ? "#0a0c09" : "#ffffff";
  }

  const snackEl = document.createElement("div");
  snackEl.id = "snack";
  snackEl.setAttribute("role", "status");
  document.body.append(snackEl);
  let snackTimer;
  function hideSnack() {
    clearTimeout(snackTimer);
    snackEl.classList.remove("show");
  }
  function snack(message, action) {
    clearTimeout(snackTimer);
    snackEl.innerHTML = `<span>${esc(message)}</span>${action ? `<button type="button" class="snack-act ion-activatable">${esc(action.label)}<ion-ripple-effect></ion-ripple-effect></button>` : ""}`;
    snackEl.classList.toggle("above-tabs", !document.getElementById("tabs").hidden);
    void snackEl.offsetWidth;
    snackEl.classList.add("show");
    if (action) snackEl.querySelector(".snack-act").addEventListener("click", () => {
      hideSnack();
      action.run();
    });
    snackTimer = setTimeout(hideSnack, action ? 5000 : 3000);
  }

  const nav = document.getElementById("nav");
  const tabBar = document.getElementById("tabs");
  let tab = "home";
  let depth = 0;
  let ignorePops = 0;

  function header(title, { back = false, end = "" } = {}) {
    return `
      <ion-header>
        <ion-toolbar>
          ${back ? `<ion-buttons slot="start"><ion-button class="go-back" aria-label="Πίσω"><ion-icon slot="icon-only" src="${icon("arrow-back-outline")}"></ion-icon></ion-button></ion-buttons>` : ""}
          <ion-title>${esc(title)}</ion-title>
          ${end}
        </ion-toolbar>
      </ion-header>`;
  }

  function item({ attr, iconName, label, end = "" }) {
    return `<ion-item button detail="false" lines="none" ${attr}><ion-icon slot="start" src="${icon(iconName)}" aria-hidden="true"></ion-icon><ion-label>${esc(label)}</ion-label>${end}<span slot="end" class="go"><ion-icon src="${icon("chevron-forward-outline")}" aria-hidden="true"></ion-icon></span></ion-item>`;
  }

  function taskList(tasks, extra = "") {
    return `<div class="rows">${tasks.map((t) => item({ attr: `data-open="${t.id}" ${extra}`, iconName: t.cat.icon, label: t.title })).join("")}</div>`;
  }

  function emptyState(iconName, title) {
    return `<div class="empty"><ion-icon src="${icon(iconName)}" aria-hidden="true"></ion-icon><b>${esc(title)}</b></div>`;
  }

  function watchTitle(page) {
    const content = page.querySelector("ion-content");
    const big = page.querySelector(".big");
    const head = page.querySelector("ion-header");
    const fab = page.querySelector(".fab");
    if (!content) return;
    if (head) head.classList.toggle("fade", !!big);
    content.scrollEvents = true;
    content.addEventListener("ionScroll", (e) => {
      const y = e.detail.scrollTop;
      if (head) {
        head.classList.toggle("scrolled", y > 4);
        if (big) head.classList.toggle("show-title", y > big.offsetTop + big.offsetHeight - 8);
      }
      if (fab) fab.classList.toggle("small", y > 60);
    });
  }

  function push(component, props) {
    depth++;
    history.pushState({ depth }, "");
    nav.push(component, props);
  }

  function goBack() {
    if (depth > 0) history.back();
  }

  window.addEventListener("popstate", async () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    if (document.getElementById("shot-modal").open) document.getElementById("shot-modal").close();
    if (await nav.canGoBack()) {
      depth = Math.max(0, depth - 1);
      nav.pop();
    }
  });

  nav.addEventListener("ionNavDidChange", async () => {
    const d = (await nav.getLength()) - 1;
    if (d < depth) {
      const diff = depth - d;
      depth = d;
      ignorePops++;
      history.go(-diff);
    }
  });

  function selectTab(name) {
    if (depth > 0) {
      ignorePops++;
      history.go(-depth);
      depth = 0;
    }
    tab = name;
    tabBar.selectedTab = name;
    nav.setRoot(`page-${name}`, {}, { animated: false });
  }

  tabBar.addEventListener("ionTabButtonClick", (e) => {
    e.preventDefault && e.preventDefault();
    selectTab(e.detail.tab);
  });

  class Page extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.ready = true;
      this.render();
      this.addEventListener("click", (e) => {
        if (e.target.closest(".go-back")) return goBack();
        const open = e.target.closest("[data-open]");
        if (open) return push("page-task", { taskId: open.dataset.open, hl: open.dataset.hl || "" });
        const cat = e.target.closest("[data-cat-open]");
        if (cat) return push("page-category", { catId: cat.dataset.catOpen });
        if (this.onClick) this.onClick(e);
      });
    }
  }

  customElements.define("page-setup", class extends Page {
    render() {
      let picked = biz ? [...biz] : [];
      this.innerHTML = `
        <ion-content class="pg titled">
          <div class="wrap">
            <div class="setup-head"><img src="img/logo.png" alt=""><h1>Τι επιχείρηση έχετε;</h1></div>
            <div class="bpills">
              ${BIZ.map((b) => `<button type="button" class="bp ion-activatable" data-biz="${b.id}" aria-pressed="${picked.includes(b.id)}"><ion-icon src="${icon(b.icon)}" aria-hidden="true"></ion-icon>${esc(b.name)}<ion-ripple-effect></ion-ripple-effect></button>`).join("")}
            </div>
          </div>
        </ion-content>
        <ion-footer class="ft"><ion-toolbar><ion-button class="cta" expand="block" ${picked.length ? "" : "disabled"}>Συνέχεια</ion-button></ion-toolbar></ion-footer>`;
      const cta = this.querySelector(".cta");
      this.querySelectorAll(".bp").forEach((btn) => btn.addEventListener("click", () => {
        const id = btn.dataset.biz;
        picked = picked.includes(id) ? picked.filter((x) => x !== id) : picked.concat(id);
        btn.setAttribute("aria-pressed", String(picked.includes(id)));
        cta.disabled = !picked.length;
      }));
      cta.addEventListener("click", () => {
        if (!picked.length) return;
        biz = BIZ.map((b) => b.id).filter((id) => picked.includes(id));
        store.set("biz", biz);
        tabBar.hidden = false;
        selectTab("home");
      });
    }
  });

  const SEC_ICON = ["grid-outline", "document-text-outline", "restaurant-outline", "bed-outline"];
  const secIcon = (title) => ({ "Εμπορική διαχείριση": "grid-outline", "myDATA & Λογιστική": "document-text-outline", "Kalypso": "restaurant-outline", "Ξενοδοχειακό": "bed-outline" })[title] || SEC_ICON[0];

  customElements.define("page-home", class extends Page {
    render() {
      const secs = visibleSections();
      this.innerHTML = `
        ${header("Manual")}
        <ion-content class="pg">
          <button type="button" slot="fixed" class="fab to-search ion-activatable" aria-label="Αναζήτηση"><ion-icon src="${icon("search-outline")}" aria-hidden="true"></ion-icon><span>Αναζήτηση</span><ion-ripple-effect></ion-ripple-effect></button>
          <div class="wrap">
            <div class="hero hero-car">
              <div class="carousel" aria-label="Ενότητες">
                ${secs.map((s) => `
                  <div class="slide" data-sec-open="${esc(s.title)}">
                    <span class="hero-chip"><ion-icon src="${icon(secIcon(s.title))}" aria-hidden="true"></ion-icon>${s.cats.length} ${s.cats.length === 1 ? "κατηγορία" : "κατηγορίες"}</span>
                    <h2>${esc(s.title)}</h2>
                    <button type="button" class="hero-btn ion-activatable" data-sec-open="${esc(s.title)}">Άνοιγμα<ion-icon src="${icon("arrow-forward-outline")}" aria-hidden="true"></ion-icon><ion-ripple-effect></ion-ripple-effect></button>
                  </div>`).join("")}
              </div>
              ${secs.length > 1 ? `<div class="dots">${secs.map((s, i) => `<button type="button" class="dot" data-dot="${i}" aria-label="${esc(s.title)}" aria-current="${i === 0}"></button>`).join("")}</div>` : ""}
            </div>
            ${secs.length > 1 ? `<div class="pills" role="group" aria-label="Ενότητες"><button type="button" class="pill ion-activatable" aria-pressed="true" data-filter="all">Όλα<ion-ripple-effect></ion-ripple-effect></button>${secs.map((s, i) => `<button type="button" class="pill ion-activatable" aria-pressed="false" data-filter="${i}">${esc(s.title)}<ion-ripple-effect></ion-ripple-effect></button>`).join("")}</div>` : ""}
            <div class="recent"></div>
            ${secs.map((s, i) => `
              <section data-sec="${i}">
                <h2 class="sec-h">${esc(s.title)}</h2>
                <div class="rows">
                  ${s.cats.map((c) => item({ attr: `data-cat-open="${c.id}"`, iconName: c.icon, label: c.title, end: `<ion-badge slot="end">${c.tasks.length}</ion-badge>` })).join("")}
                </div>
              </section>`).join("")}
          </div>
        </ion-content>`;
      const track = this.querySelector(".carousel");
      const dots = [...this.querySelectorAll(".dot")];
      track.addEventListener("scroll", () => {
        const best = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        dots.forEach((d, i) => d.setAttribute("aria-current", String(i === best)));
      }, { passive: true });
      this.drawRecent();
      watchTitle(this);
      this.addEventListener("ionViewWillEnter", () => this.drawRecent());
    }
    drawRecent() {
      const list = visibleTasks(recents).slice(0, 3);
      this.querySelector(".recent").innerHTML = list.length ? `<h2 class="sec-h">Πρόσφατα</h2>${taskList(list)}` : "";
    }
    onClick(e) {
      if (e.target.closest(".to-search")) return selectTab("search");
      const dot = e.target.closest("[data-dot]");
      if (dot) {
        const track = this.querySelector(".carousel");
        track.scrollTo({ left: Number(dot.dataset.dot) * track.clientWidth, behavior: "smooth" });
        return;
      }
      const sec = e.target.closest("[data-sec-open]");
      if (sec) return push("page-section", { secTitle: sec.dataset.secOpen });
      const f = e.target.closest("[data-filter]");
      if (!f) return;
      this.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b === f)));
      this.querySelectorAll("[data-sec]").forEach((s) => { s.hidden = f.dataset.filter !== "all" && s.dataset.sec !== f.dataset.filter; });
      this.querySelector(".recent").hidden = f.dataset.filter !== "all";
    }
  });

  customElements.define("page-section", class extends Page {
    render() {
      const sec = visibleSections().find((s) => s.title === this.secTitle) || visibleSections()[0];
      this.innerHTML = `
        ${header(sec.title, { back: true })}
        <ion-content class="pg">
          <div class="wrap">
            <h1 class="big">${esc(sec.title)}</h1>
            <div class="rows">
              ${sec.cats.map((c) => item({ attr: `data-cat-open="${c.id}"`, iconName: c.icon, label: c.title, end: `<ion-badge slot="end">${c.tasks.length}</ion-badge>` })).join("")}
            </div>
          </div>
        </ion-content>`;
      watchTitle(this);
    }
  });

  customElements.define("page-category", class extends Page {
    render() {
      const cat = catById.get(this.catId);
      this.innerHTML = `
        ${header(cat.title, { back: true })}
        <ion-content class="pg">
          <div class="wrap">
            <h1 class="big">${esc(cat.title)}</h1>
            ${cat.intro ? `<p class="intro">${cat.intro}</p>` : ""}
            ${taskList(cat.tasks)}
          </div>
        </ion-content>`;
      watchTitle(this);
    }
  });

  customElements.define("page-task", class extends Page {
    render() {
      const task = taskById.get(this.taskId);
      const cat = task.cat;
      const i = cat.tasks.indexOf(task);
      const prev = cat.tasks[i - 1];
      const next = cat.tasks[i + 1];
      const on = saved.includes(task.id);
      this.innerHTML = `
        ${header(cat.title, { back: true, end: `<ion-buttons slot="end"><ion-button class="save" aria-label="${on ? "Αφαίρεση από τα αποθηκευμένα" : "Αποθήκευση οδηγού"}"><ion-icon slot="icon-only" src="${icon(on ? "bookmark" : "bookmark-outline")}"></ion-icon></ion-button></ion-buttons>` })}
        <ion-content class="pg titled">
          <div class="wrap">
            <article class="task-card">${task.html}</article>
            <div class="pager">
              ${prev ? `<button type="button" class="btn btn-outlined ion-activatable" data-go="${prev.id}"><ion-icon src="${icon("arrow-back-outline")}" aria-hidden="true"></ion-icon>Προηγούμενη<ion-ripple-effect></ion-ripple-effect></button>` : "<span></span>"}
              ${next ? `<button type="button" class="btn btn-filled ion-activatable" data-go="${next.id}">Επόμενη<ion-icon src="${icon("arrow-forward-outline")}" aria-hidden="true"></ion-icon><ion-ripple-effect></ion-ripple-effect></button>` : ""}
            </div>
          </div>
        </ion-content>`;
      if (this.hl) highlight(this.querySelector(".task-card"), toTerms(this.hl));
      watchTitle(this);
      recents = [task.id].concat(recents.filter((id) => id !== task.id)).slice(0, 10);
      store.set("recents", recents);
    }
    onClick(e) {
      const go = e.target.closest("[data-go]");
      if (go) {
        this.taskId = go.dataset.go;
        this.hl = "";
        this.render();
        const content = this.querySelector("ion-content");
        if (content && content.scrollToTop) content.scrollToTop(0);
        return;
      }
      if (e.target.closest(".save")) {
        const id = this.taskId;
        const setSaved = (want) => {
          saved = want ? [id].concat(saved.filter((x) => x !== id)) : saved.filter((x) => x !== id);
          store.set("saved", saved);
          const btn = this.querySelector(".save");
          if (!btn || this.taskId !== id) return;
          btn.querySelector("ion-icon").src = icon(want ? "bookmark" : "bookmark-outline");
          btn.setAttribute("aria-label", want ? "Αφαίρεση από τα αποθηκευμένα" : "Αποθήκευση οδηγού");
        };
        if (saved.includes(id)) {
          setSaved(false);
          snack("Αφαιρέθηκε από τα αποθηκευμένα", { label: "Αναίρεση", run: () => setSaved(true) });
        } else {
          setSaved(true);
          snack("Αποθηκεύτηκε", { label: "Προβολή", run: () => selectTab("saved") });
        }
      }
    }
  });

  customElements.define("page-search", class extends Page {
    render() {
      this.innerHTML = `
        ${header("Αναζήτηση")}
        <ion-content class="pg titled">
          <div class="wrap">
            <ion-searchbar class="sb" placeholder="" debounce="150" show-clear-button="focus" search-icon="${icon("search-outline")}" aria-label="Αναζήτηση"></ion-searchbar>
            <div class="results"></div>
          </div>
        </ion-content>`;
      const bar = this.querySelector("ion-searchbar");
      const results = this.querySelector(".results");
      const run = () => {
        const raw = (bar.value || "").trim();
        if (!raw) {
          results.innerHTML = emptyState("search-outline", "Τι ψάχνετε;");
          return;
        }
        const words = toTerms(raw);
        const hits = [];
        visibleSections().forEach((s) => s.cats.forEach((c) => c.tasks.forEach((t) => {
          if (words.every((w) => t.text.includes(w))) hits.push(t);
        })));
        results.innerHTML = hits.length ? taskList(hits, `data-hl="${esc(raw)}"`) : emptyState("search-outline", "Δεν βρέθηκε τίποτα");
        results.querySelectorAll("ion-label").forEach((el) => highlight(el, words));
      };
      bar.addEventListener("ionInput", run);
      run();
      this.addEventListener("ionViewDidEnter", () => bar.setFocus && bar.setFocus());
    }
  });

  customElements.define("page-saved", class extends Page {
    render() {
      this.innerHTML = `
        ${header("Αποθηκευμένα")}
        <ion-content class="pg">
          <div class="wrap">
            <h1 class="big">Αποθηκευμένα</h1>
            <div class="list"></div>
          </div>
        </ion-content>`;
      this.draw();
      watchTitle(this);
      this.addEventListener("ionViewWillEnter", () => this.draw());
    }
    draw() {
      const list = visibleTasks(saved);
      this.querySelector(".list").innerHTML = list.length ? taskList(list) : emptyState("bookmark-outline", "Δεν έχετε αποθηκευμένους οδηγούς");
    }
  });

  customElements.define("page-settings", class extends Page {
    render() {
      this.innerHTML = `
        ${header("Ρυθμίσεις")}
        <ion-content class="pg">
          <div class="wrap">
            <h1 class="big">Ρυθμίσεις</h1>
            <h2 class="sec-h">Η επιχείρησή μου</h2>
            <div class="rows">
              ${BIZ.map((b) => `
                <ion-item>
                  <ion-icon slot="start" src="${icon(b.icon)}" aria-hidden="true"></ion-icon>
                  <ion-toggle justify="space-between" data-biz="${b.id}" ${biz.includes(b.id) ? "checked" : ""}>${esc(b.name)}</ion-toggle>
                </ion-item>`).join("")}
            </div>
            <h2 class="sec-h">Εμφάνιση</h2>
            <ion-segment value="${theme === "light" ? "light" : "dark"}">
              <ion-segment-button value="dark" layout="icon-start"><ion-icon src="${icon("moon-outline")}"></ion-icon><ion-label>Σκοτεινό</ion-label></ion-segment-button>
              <ion-segment-button value="light" layout="icon-start"><ion-icon src="${icon("sunny-outline")}"></ion-icon><ion-label>Φωτεινό</ion-label></ion-segment-button>
            </ion-segment>
            <h2 class="sec-h">Δεδομένα</h2>
            <div class="rows">
              <ion-item button="true" class="clear-recent"><ion-icon slot="start" src="${icon("time-outline")}" aria-hidden="true"></ion-icon><ion-label>Καθαρισμός πρόσφατων</ion-label></ion-item>
              <ion-item button="true" class="clear-saved"><ion-icon slot="start" src="${icon("trash-outline")}" aria-hidden="true"></ion-icon><ion-label>Διαγραφή αποθηκευμένων</ion-label></ion-item>
            </div>
          </div>
        </ion-content>`;
      watchTitle(this);
      const toggles = [...this.querySelectorAll("ion-toggle")];
      toggles.forEach((tg) => tg.addEventListener("ionChange", () => {
        const on = toggles.filter((x) => x.checked).map((x) => x.dataset.biz);
        if (!on.length) {
          tg.checked = true;
          snack("Κρατήστε τουλάχιστον μία επιχείρηση");
          return;
        }
        biz = on;
        store.set("biz", biz);
      }));
      this.querySelector("ion-segment").addEventListener("ionChange", (e) => {
        theme = e.detail.value === "light" ? "light" : "dark";
        store.set("theme", theme);
        applyTheme();
      });
    }
    onClick(e) {
      if (e.target.closest(".clear-recent")) {
        const before = recents;
        recents = [];
        store.set("recents", recents);
        snack("Τα πρόσφατα καθαρίστηκαν", { label: "Αναίρεση", run: () => { recents = before; store.set("recents", recents); } });
      } else if (e.target.closest(".clear-saved")) {
        const before = saved;
        saved = [];
        store.set("saved", saved);
        snack("Τα αποθηκευμένα διαγράφηκαν", { label: "Αναίρεση", run: () => { saved = before; store.set("saved", saved); } });
      }
    }
  });

  const dialog = document.getElementById("shot-modal");
  const shotImg = document.getElementById("shot-img");
  const shotCap = document.getElementById("shot-cap");
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-shot]");
    if (!btn) return;
    const img = btn.querySelector("img");
    shotImg.src = btn.dataset.shot;
    shotImg.alt = img ? img.alt : "";
    shotCap.textContent = btn.dataset.cap || "";
    dialog.showModal();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  const haptics = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
  if (haptics) {
    document.addEventListener("click", (e) => {
      if (e.target.closest("ion-item[button], ion-tab-button, ion-button, .pg-btn, ion-toggle, .bp, .pill, .hero-btn, .btn, .fab, .snack-act, ion-segment-button")) {
        haptics.impact({ style: "LIGHT" }).catch(() => {});
      }
    });
  }

  const appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (appPlugin) {
    appPlugin.addListener("backButton", async () => {
      if (dialog.open) return dialog.close();
      if (snackEl.classList.contains("show")) return hideSnack();
      if (depth > 0) return goBack();
      if (biz && tab !== "home") return selectTab("home");
      appPlugin.exitApp();
    });
  }

  async function start() {
    applyTheme();
    await customElements.whenDefined("ion-nav");
    nav.swipeGesture = true;
    history.replaceState({ depth: 0 }, "");
    if (biz) {
      tabBar.hidden = false;
      tabBar.selectedTab = "home";
      nav.setRoot("page-home", {}, { animated: false });
    } else {
      tabBar.hidden = true;
      nav.setRoot("page-setup", {}, { animated: false });
    }
  }

  start();
})();
