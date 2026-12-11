/* =====================================================================
   Fenrac's Library · script.js
   Hyllan, boken som öppnas, bläddring och "Kopiera kod".
   Själva designerna behöver ingen JS.
   ===================================================================== */
(() => {
  const DATA = JSON.parse(document.getElementById("bibData").textContent);
  const $ = s => document.querySelector(s);

  const lasare = $("#lasare");
  const uppslag = $("#uppslag");
  const sidaV = $("#sidaV");
  const sidaH = $("#sidaH");
  const omslag = $("#omslag");
  const bak = $("#bak");
  const fram = $("#fram");
  const raknare = $("#raknare");
  const smal = matchMedia("(max-width: 860px)");

  let bok = null;      // aktuell bok
  let sidor = [];      // ["titel", design, design, ...]
  let vy = 0;          // index för sidan längst till vänster
  let animerar = false;
  let senastBok = null;

  const per = () => (smal.matches ? 1 : 2);

  /* ---------- favoriter: stjärnmärkta designer samlas i en egen bok ---------- */
  const stjarnIkon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.87l-5.5 2.88 1.05-6.12L3.1 9.3l6.15-.9z"/></svg>';
  const designKalla = {}; // design-id → { design, bok }
  DATA.bocker.forEach(b => {
    if (b.id === "roots" || b.id === "favoriter") return;
    b.sidor.forEach(d => { designKalla[d.id] = { design: d, bok: b }; });
  });
  let favoriter = [];
  try { favoriter = JSON.parse(localStorage.getItem("bib-favoriter")) || []; } catch (e) {}
  favoriter = favoriter.filter(id => designKalla[id]);
  const arFavorit = id => favoriter.includes(id);
  function sparaFavoriter() {
    try { localStorage.setItem("bib-favoriter", JSON.stringify(favoriter)); } catch (e) {}
    const antal = document.getElementById("favAntal");
    if (antal) antal.textContent = favoriter.length + " st";
    document.querySelector(".bok--favoriter")?.classList.toggle("har-favoriter", favoriter.length > 0);
  }
  function favoritSidor() {
    return favoriter.map(id => {
      const { design, bok: b } = designKalla[id];
      return { ...design, kalla: b.id, kallaTitel: b.titel };
    });
  }
  function vaxlaFavorit(id) {
    const pa = !arFavorit(id);
    favoriter = pa ? [...favoriter, id] : favoriter.filter(x => x !== id);
    sparaFavoriter();
    document.querySelectorAll(`[data-stjarna="${id}"]`).forEach(k => {
      k.classList.toggle("pa", pa);
      k.setAttribute("aria-pressed", pa);
      k.setAttribute("aria-label", pa ? "Ta bort från favoriter" : "Lägg till i favoriter");
      k.title = pa ? "Ta bort från favoriter" : "Spara i Favoriter";
    });
    return pa;
  }

  /* ---------- roots ---------- */
  const lageVal = $("#lageVal");
  let aktivRoot = null; // { id, lage }
  try { aktivRoot = JSON.parse(localStorage.getItem("bib-root")); } catch (e) {}
  let rotLage = (aktivRoot && aktivRoot.lage) || "ljus";
  const rotMed = id => DATA.roots.find(r => r.id === id);
  const arStandard = () => !aktivRoot || (aktivRoot.id === "standard" && aktivRoot.lage === "ljus");

  function rotCss(r, lage) {
    const v = r[lage];
    return `/* Root: ${r.namn} (${lage === "mork" ? "mörkt" : "ljust"}) */\n:root {\n` +
      Object.entries(v).map(([k, x]) => `  ${k}: ${x};`).join("\n") + "\n}\n";
  }

  function tillampaRoot() {
    const html = document.documentElement;
    DATA.roots[0] && Object.keys(DATA.roots[0].ljus).forEach(k => html.style.removeProperty(k));
    if (!arStandard()) {
      const r = rotMed(aktivRoot.id);
      Object.entries(r[aktivRoot.lage]).forEach(([k, x]) => html.style.setProperty(k, x));
    }
    try { localStorage.setItem("bib-root", JSON.stringify(aktivRoot)); } catch (e) {}
  }

  function aktivera(id) {
    const sammaRoot = aktivRoot && aktivRoot.id === id && aktivRoot.lage === rotLage;
    aktivRoot = sammaRoot ? null : { id, lage: rotLage };
    tillampaRoot();
    ritaVy();
  }

  function provHtml(r, lage) {
    const v = r[lage];
    const stil = Object.entries(v).map(([k, x]) => `${k}:${x}`).join(";");
    const farger = [["Bakgrund", "--bg-main"], ["Alt", "--bg-alt"], ["Accent", "--accent-main"], ["Hover", "--accent-hover"], ["Ljus", "--accent-light"], ["Pop", "--accent-pop"]]
      .map(([n, k]) => `<div><span style="background:${v[k]}"></span>${n}<br>${v[k].slice(0, 7)}</div>`).join("");
    return `<div class="rot-prov" style="${stil}">
      <div class="rot-farger">${farger}</div>
      <div class="rot-exempel">
        <div><button class="k k--svart" type="button">Kom igång</button><button class="k k--ram" type="button">Läs mer</button><button class="k k--post" type="button">Kontakt</button></div>
        <article class="kk kk--horn"><span class="kk-etikett">Kategori</span><div><h3 class="kk-titel">Rubrik på kortet</h3><p class="kk-text">Så här ser ett kort ut med den här rooten.</p></div><a href="#" class="kk-lank">Läs mer <span>→</span></a></article>
      </div>
    </div>`;
  }

  lageVal.addEventListener("click", e => {
    const b = e.target.closest("[data-lage]");
    if (!b) return;
    rotLage = b.dataset.lage;
    lageVal.querySelectorAll("button").forEach(x => x.classList.toggle("vald", x === b));
    ritaVy();
  });
  tillampaRoot();
  const pad = n => String(n).padStart(2, "0");
  const ikon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

  /* ---------- kopiera ---------- */
  async function kopiera(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.append(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
  }

  /* ---------- skala förhandsvisningen så att den får plats ---------- */
  function anpassa(scen) {
    const skala = scen.querySelector(".skala");
    if (!skala) return;
    skala.style.transform = "translate(-50%, -50%)";
    const bredd = skala.offsetWidth;
    const hojd = skala.offsetHeight;
    const s = Math.min(1, (scen.clientWidth - 32) / bredd, (scen.clientHeight - 32) / hojd);
    skala.style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  const observerare = new ResizeObserver(poster => poster.forEach(p => anpassa(p.target)));

  /* ---------- rita en sida ---------- */
  function rita(el, i) {
    el.className = el.className.replace(/\b(ut|in|m-ut|m-in)-\S+/g, "").trim();
    el.classList.remove("sida--tom");
    el.querySelectorAll(".sida-scen").forEach(s => observerare.unobserve(s));

    if (bok.id === "favoriter" && !bok.sidor.length && i === 1) {
      el.classList.add("sida--tom");
      el.innerHTML = `<div class="slutsida fav-tom"><div><span class="fav-tom-stjarna">${stjarnIkon}</span><b>Inga stjärnor än</b>Öppna en bok och tryck på stjärnan bredvid Kopiera kod. Designen hamnar då här.<br><button type="button" data-hylla>Tillbaka till hyllan</button></div></div>`;
      return;
    }
    if (i >= sidor.length) {
      el.classList.add("sida--tom");
      el.innerHTML = `<div class="slutsida"><div><b>Slut</b>Det var alla ${bok.sidor.length} designer.<br><button type="button" data-hylla>Tillbaka till hyllan</button></div></div>`;
      return;
    }

    if (i === 0) {
      const rader = bok.sidor.map((s, n) =>
        `<li><button type="button" data-ga="${n + 1}">${s.namn}${s.kallaTitel ? `<em>${s.kallaTitel}</em>` : ""}<span>${pad(n + 1)}</span></button></li>`).join("");
      el.innerHTML = `
        <div class="titelsida">
          <div class="sida-topp"><span>Bok ${bok.nr}</span><span>Fenrac's Library</span></div>
          <h2>${bok.titel}</h2>
          <p>${bok.under} · ${bok.sidor.length} ${bok.sidor.length === 1 ? "design" : "designer"}</p>
          <div class="innehall"><ol>${rader}</ol></div>
          <div class="titel-tips">Bläddra med pilarna, eller klicka på en design</div>
        </div>`;
      return;
    }

    const d = bok.sidor[i - 1];
    if (bok.id === "roots") {
      const r = DATA.roots[i - 1];
      const aktiv = !arStandard() && aktivRoot.id === r.id && aktivRoot.lage === rotLage
        || arStandard() && r.id === "standard" && rotLage === "ljus";
      el.innerHTML = `
        <div class="sida-topp"><span>Roots · ${rotLage === "mork" ? "mörkt" : "ljust"}</span><span>Sida ${pad(i)}</span></div>
        <h2 class="sida-namn">${r.namn}</h2>
        <p class="sida-text">${r.text}</p>
        <div class="sida-scen"><div class="skala">${provHtml(r, rotLage)}</div></div>
        <div class="sida-fot">
          <div class="rot-fot-knappar">
            <button type="button" class="kopiera" data-rotkod="${r.id}">${ikon}<span>Kopiera kod</span></button>
            <button type="button" class="aktivera${aktiv ? " aktiv" : ""}" data-aktivera="${r.id}">${aktiv ? "Aktiv ✓" : "Aktivera"}</button>
          </div>
          <span class="sida-sidnr">${pad(i)} / ${pad(bok.sidor.length)}</span>
        </div>`;
      const scen = el.querySelector(".sida-scen");
      requestAnimationFrame(() => anpassa(scen));
      observerare.observe(scen);
      return;
    }
    el.innerHTML = `
      <div class="sida-topp"><span>${d.kallaTitel ? "★ Favoriter · " + d.kallaTitel : bok.titel}</span><span>Sida ${pad(i)}</span></div>
      <h2 class="sida-namn">${d.namn}</h2>
      <p class="sida-text">${d.text}</p>
      <div class="sida-scen"><div class="skala"></div></div>
      <div class="sida-fot">
        <div class="fot-knappar">
          <button type="button" class="kopiera" data-kod="${d.id}">${ikon}<span>Kopiera kod</span></button>
          <button type="button" class="stjarna${arFavorit(d.id) ? " pa" : ""}" data-stjarna="${d.id}" aria-pressed="${arFavorit(d.id)}" aria-label="${arFavorit(d.id) ? "Ta bort från favoriter" : "Lägg till i favoriter"}" title="${arFavorit(d.id) ? "Ta bort från favoriter" : "Spara i Favoriter"}">${stjarnIkon}</button>
          ${["sektioner", "navbar"].includes(d.kalla || bok.id) ? `<button type="button" class="forhand-knapp" data-forhand="${d.id}" title="Förhandsgranska i helskärm" aria-label="Förhandsgranska i helskärm">${helIkon}</button>` : ""}
        </div>
        <span class="sida-sidnr">${pad(i)} / ${pad(bok.sidor.length)}</span>
      </div>`;
    const mall = document.getElementById("t-" + d.id);
    const skala = el.querySelector(".skala");
    skala.append(mall.content.cloneNode(true));
    const typ = d.kalla || bok.id;
    if (typ === "sektioner" || typ === "navbar") {
      skala.style.width = typ === "navbar" ? "1100px" : "960px";
      el.querySelector(".sida-scen").classList.add("sida-scen--sektioner");
    }
    const scen = el.querySelector(".sida-scen");
    requestAnimationFrame(() => anpassa(scen));
    observerare.observe(scen);
  }

  function ritaKnappar() {
    const sista = sidor.length - 1;
    bak.disabled = vy === 0;
    fram.disabled = vy + per() > sista;
    const nr = [vy, vy + per() - 1].filter(n => n >= 1 && n <= sista);
    raknare.textContent = nr.length
      ? `Sida ${[...new Set(nr)].map(pad).join("–")} av ${pad(sista)}`
      : `Innehåll · ${sista} designer`;
  }

  function ritaVy() {
    if (per() === 2) {
      rita(sidaV, vy);
      rita(sidaH, vy + 1);
    } else {
      rita(sidaH, vy);
    }
    ritaKnappar();
  }

  /* ---------- bläddra: ett riktigt blad som viks över ryggen ---------- */
  let ko = 0; // ett klick i kö om man bläddrar snabbt
  const MJUK = "cubic-bezier(.42, 0, .18, 1)";

  function sidyta(klass, i) {
    const el = document.createElement("section");
    el.className = klass;
    rita(el, i);
    el.classList.add(...klass.split(" "));
    const ton = document.createElement("div");
    ton.className = "blad-ton";
    el.append(ton);
    return el;
  }

  // flyttar färdigt innehåll från bladet till sidan, så att inget behöver byggas om
  function flytta(fran, till) {
    till.querySelectorAll(".sida-scen").forEach(s => observerare.unobserve(s));
    fran.querySelectorAll(".sida-scen").forEach(s => observerare.unobserve(s));
    const ton = fran.querySelector(".blad-ton");
    if (ton) ton.remove();
    till.replaceChildren(...fran.childNodes);
    till.classList.toggle("sida--tom", fran.classList.contains("sida--tom"));
    till.querySelectorAll(".sida-scen").forEach(s => observerare.observe(s));
  }

  function skugga(sida) {
    const el = document.createElement("div");
    el.className = "blad-kast blad-kast--" + sida;
    uppslag.append(el);
    return el;
  }

  function bladdra(steg) {
    if (animerar) { ko = steg; return; }
    const ny = vy + steg * per();
    if (ny < 0 || ny > sidor.length - 1) return;
    animerar = true;
    stoppaSpok();

    const fardig = (stada, sist) => {
      sist();
      stada.forEach(el => {
        el.querySelectorAll(".sida-scen").forEach(s => observerare.unobserve(s));
        el.remove();
      });
      vy = ny;
      ritaKnappar();
      animerar = false;
      if (ko) { const k = ko; ko = 0; bladdra(k); }
      else spoka();
    };

    /* mobil: en sida, bladet viks bort åt vänster eller tillbaka in */
    if (per() === 1) {
      const lov = document.createElement("div");
      lov.className = "blad-lov blad-lov--hel";
      const tid = 600;
      setTimeout(() => rygglinje(7), tid * .3);
      if (steg > 0) {
        const fram = sidyta("sida sida--h", vy);
        lov.append(fram);
        uppslag.append(lov);
        rita(sidaH, ny);
        lov.animate(
          [{ transform: "rotateY(0deg)", opacity: 1 }, { transform: "rotateY(-70deg)", opacity: 1, offset: .6 }, { transform: "rotateY(-105deg)", opacity: 0 }],
          { duration: tid, easing: MJUK, fill: "forwards" });
        fram.querySelector(".blad-ton").animate([{ opacity: 0 }, { opacity: .45 }], { duration: tid, easing: MJUK, fill: "forwards" })
          .finished.then(() => fardig([lov], () => {}));
      } else {
        const fram = sidyta("sida sida--h", ny);
        lov.append(fram);
        uppslag.append(lov);
        lov.animate(
          [{ transform: "rotateY(-105deg)", opacity: 0 }, { transform: "rotateY(-70deg)", opacity: 1, offset: .4 }, { transform: "rotateY(0deg)", opacity: 1 }],
          { duration: tid, easing: MJUK, fill: "forwards" });
        fram.querySelector(".blad-ton").animate([{ opacity: .45 }, { opacity: 0 }], { duration: tid, easing: MJUK, fill: "forwards" })
          .finished.then(() => fardig([lov], () => flytta(fram, sidaH)));
      }
      return;
    }

    /* dator: två sidor, bladet viks över ryggen */
    const tid = 820;
    const framat = steg > 0;
    const lov = document.createElement("div");
    lov.className = "blad-lov " + (framat ? "blad-lov--h" : "blad-lov--v");

    const framsida = framat ? sidyta("sida sida--h", vy + 1) : sidyta("sida sida--v", vy);
    const baksida = framat ? sidyta("sida sida--v blad-bak", ny) : sidyta("sida sida--h blad-bak", ny + 1);
    lov.append(framsida, baksida);
    uppslag.append(lov);

    // sidan under bladet syns direkt
    if (framat) rita(sidaH, ny + 1); else rita(sidaV, ny);

    setTimeout(() => rygglinje(10), tid * .45);
    const vinkel = framat ? -180 : 180;
    lov.animate(
      [
        { transform: "rotateY(0deg) translateZ(0)" },
        { transform: `rotateY(${vinkel / 2}deg) translateZ(18px)`, offset: .5 },
        { transform: `rotateY(${vinkel}deg) translateZ(0)` },
      ],
      { duration: tid, easing: MJUK, fill: "forwards" });

    // framsidan mörknar när den reser sig, baksidan ljusnar när den landar
    framsida.querySelector(".blad-ton").animate([{ opacity: 0 }, { opacity: .5, offset: .5 }, { opacity: .5 }], { duration: tid, easing: MJUK, fill: "forwards" });
    baksida.querySelector(".blad-ton").animate([{ opacity: .5 }, { opacity: .5, offset: .5 }, { opacity: 0 }], { duration: tid, easing: MJUK, fill: "forwards" });

    // skuggan bladet kastar på sidan det lämnar och sidan det landar på
    const fran = skugga(framat ? "h" : "v");
    const till = skugga(framat ? "v" : "h");
    fran.animate([{ opacity: .55 }, { opacity: 0, offset: .55 }, { opacity: 0 }], { duration: tid, easing: MJUK, fill: "forwards" });
    till.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: .5, offset: .85 }, { opacity: 0 }], { duration: tid, easing: MJUK, fill: "forwards" })
      .finished.then(() => fardig([lov, fran, till], () => {
        if (framat) flytta(baksida, sidaV); else flytta(baksida, sidaH);
      }));
  }

  function gaTill(i) {
    stoppaSpok();
    vy = per() === 2 ? i - (i % 2) : i;
    ritaVy();
    spoka();
  }


  /* ---------- spökmusen: visar designens hover eller fokus av sig själv ---------- */
  const spokIkon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 2.8l13.2 8.1-5.9 1.3-3.3 5.6z"/></svg>';
  let spokTimer = [], spokAktiva = [];
  function stoppaSpok() {
    spokTimer.forEach(clearTimeout);
    spokTimer = [];
    spokAktiva.forEach(sp => { sp.mal.classList.remove("spokhover"); sp.el.remove(); });
    spokAktiva = [];
  }
  function spokaPa(sida, fordrojning) {
    const scen = sida.querySelector(".sida-scen");
    const skala = scen && scen.querySelector(".skala");
    if (!skala || !skala.firstElementChild) return;
    const mal = [...skala.querySelectorAll("*")].find(el =>
      DATA.hover.some(bas => { try { return el.matches(bas); } catch (e) { return false; } }));
    if (!mal) return;
    const t = (f, ms) => spokTimer.push(setTimeout(f, ms));
    t(() => {
      if (!scen.isConnected) return;
      const S = scen.getBoundingClientRect(), M = mal.getBoundingClientRect();
      const el = document.createElement("div");
      el.className = "spokmus";
      el.innerHTML = spokIkon;
      scen.append(el);
      const sp = { el, mal };
      spokAktiva.push(sp);
      const sx = S.width - 34, sy = S.height - 30;
      const mx = M.left - S.left + M.width * .62, my = M.top - S.top + M.height * .55;
      const pos = (x, y, extra = "") => `translate(${x}px, ${y}px)${extra}`;
      el.animate([
        { transform: pos(sx, sy), opacity: 0 },
        { transform: pos(sx - 10, sy - 8), opacity: .9, offset: .15 },
        { transform: pos(mx, my), opacity: .9 },
      ], { duration: 1000, easing: "cubic-bezier(.45, 0, .2, 1)", fill: "forwards" });
      t(() => {
        mal.classList.add("spokhover");
        el.classList.add("trycker");
        const r = el.getBoundingClientRect();
        emit(r.left + 4, r.top + 4, 9, { fart: .6, spridning: 6.28, liv: 1000, storlek: 1, lyser: false });
        el.animate([
          { transform: pos(mx, my) },
          { transform: pos(mx + 7, my + 3) },
          { transform: pos(mx - 4, my + 1) },
          { transform: pos(mx, my) },
        ], { duration: 1500, easing: "ease-in-out", fill: "forwards" });
      }, 950);
      t(() => {
        mal.classList.remove("spokhover");
        el.classList.remove("trycker");
        el.animate([
          { transform: pos(mx, my), opacity: .9 },
          { transform: pos(mx + 46, my + 54), opacity: 0 },
        ], { duration: 650, easing: "cubic-bezier(.5, 0, .75, 0)", fill: "forwards" });
      }, 2700);
      t(() => { el.remove(); spokAktiva = spokAktiva.filter(x => x !== sp); }, 3400);
    }, fordrojning);
  }
  function spoka() {
    stoppaSpok();
    if (!bok || bok.id === "roots" || !lasare.classList.contains("oppen")) return;
    const synliga = per() === 2 ? [sidaV, sidaH] : [sidaH];
    synliga.forEach((sd, n) => spokaPa(sd, 300 + n * 1500));
  }
  // rör man musen själv tar man över, och spöket försvinner
  uppslag.addEventListener("pointermove", e => { if (spokAktiva.length && e.pointerType === "mouse") stoppaSpok(); });


  /* ---------- förhandsgranska en sektion i helskärm ---------- */
  const helIkon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const forhand = $("#forhand");
  const forhandYta = $("#forhandYta");
  let forhandFran = null;
  function visaForhand(id) {
    stoppaSpok();
    forhandFran = document.activeElement;
    $("#forhandNamn").textContent = designKalla[id] ? designKalla[id].design.namn : "";
    forhandYta.innerHTML = "";
    forhandYta.append(document.getElementById("t-" + id).content.cloneNode(true));
    forhandYta.scrollTop = 0;
    forhand.classList.add("oppen");
    forhand.setAttribute("aria-hidden", "false");
    forhand.querySelector("[data-forhand-stang]").focus({ preventScroll: true });
    if (forhand.requestFullscreen) forhand.requestFullscreen().catch(() => {});
  }
  function stangForhand() {
    if (!forhand.classList.contains("oppen")) return;
    forhand.classList.remove("oppen");
    forhand.setAttribute("aria-hidden", "true");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setTimeout(() => { if (!forhand.classList.contains("oppen")) forhandYta.innerHTML = ""; }, 400);
    if (forhandFran) forhandFran.focus({ preventScroll: true });
  }
  forhand.addEventListener("click", e => {
    if (e.target.closest("[data-forhand-stang]")) return stangForhand();
    if (e.target.closest('a[href="#"]')) e.preventDefault();
  });
  // Esc i helskärm lämnar helskärmen: då stängs förhandsvisningen också
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) stangForhand(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && forhand.classList.contains("oppen")) { e.stopImmediatePropagation(); stangForhand(); }
  }, true);

  /* ---------- Claude-knappen: hela biblioteket som text att klistra in i Claude ---------- */
  const claudeKnapp = $("#claudeKnapp");
  if (claudeKnapp) claudeKnapp.addEventListener("click", async () => {
    let text = DATA.claude;
    if (!arStandard()) {
      const r = rotMed(aktivRoot.id);
      text = `Användarens valda root: \`${r.id}\` (${r.namn}, ${aktivRoot.lage === "mork" ? "mörkt" : "ljust"} läge). Använd den om användaren inte säger något annat.\n\n` + text;
    }
    await kopiera(text);
    claudeKnapp.classList.add("kopierad");
    claudeKnapp.querySelector("span").textContent = "Kopierat";
    visaNotis("Biblioteket är kopierat. Klistra in det i en chatt med din AI.");
    const r = claudeKnapp.getBoundingClientRect();
    emit(r.left + r.width / 2, r.top + r.height / 2, 18, { bredd: r.width * .6, fart: 1, spridning: 6.28, lyser: true, liv: 1200, storlek: 1.2 });
    setTimeout(() => { claudeKnapp.classList.remove("kopierad"); claudeKnapp.querySelector("span").textContent = "AI LLM"; }, 2200);
  });
  function visaNotis(t) {
    let n = document.getElementById("notis");
    if (!n) { n = document.createElement("div"); n.id = "notis"; n.className = "notis"; n.setAttribute("role", "status"); document.body.append(n); }
    n.textContent = t;
    n.classList.add("syns");
    clearTimeout(visaNotis.t);
    visaNotis.t = setTimeout(() => n.classList.remove("syns"), 3200);
  }

  /* ---------- magi: stoft, ljus och boken som lyfts ur hyllan ---------- */
  const lugn = { matches: false }; // magin visas alltid
  const kanHovra = matchMedia("(hover: hover)");
  const duk = document.createElement("canvas");
  duk.className = "stoft";
  duk.setAttribute("aria-hidden", "true");
  document.body.append(duk);
  const ctx = duk.getContext("2d");
  let dW = 0, dH = 0;
  function dukStorlek() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    dW = innerWidth; dH = innerHeight;
    duk.width = dW * dpr; duk.height = dH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  dukStorlek();
  addEventListener("resize", dukStorlek);

  // stoftets färger läses från CSS, så att de följer den aktiva rooten
  const prov = document.createElement("span");
  prov.style.display = "none";
  document.body.append(prov);
  const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  let guld = "rgb(184,149,79)", glod = "rgb(255,241,210)", fargNyckel = null;
  function fargAv(css, reserv) {
    prov.style.color = css;
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = reserv;
    pixel.fillStyle = getComputedStyle(prov).color;
    pixel.fillRect(0, 0, 1, 1);
    const d = pixel.getImageData(0, 0, 1, 1).data;
    return `rgb(${d[0]},${d[1]},${d[2]})`;
  }
  function lasFarger() {
    const nyckel = document.documentElement.style.cssText + document.documentElement.className + document.body.className;
    if (nyckel === fargNyckel) return;
    fargNyckel = nyckel;
    guld = fargAv("var(--stoft)", "#b8954f");
    // ljus eller mörk bakgrund styr hur ljuset i rummet blandas
    const [r, g, b] = fargAv("var(--rum)", "#efe7d9").match(/\d+/g).map(Number);
    document.documentElement.dataset.ljushet = (.299 * r + .587 * g + .114 * b) / 255 > .5 ? "ljus" : "mork";
    glod = fargAv("var(--glod)", "#fff1d2");
  }

  const stoft = [];
  let loop = 0, senast = 0, ambient = false, nastaAmb = 0, nastaHylla = 0, ritat = false;

  function emit(x, y, n, o = {}) {
    if (lugn.matches) return;
    lasFarger();
    for (let i = 0; i < n; i++) {
      const v = (o.vinkel ?? -Math.PI / 2) + (Math.random() - .5) * (o.spridning ?? 1.2);
      const f = (o.fart ?? .5) * (.4 + Math.random() * .9);
      stoft.push({
        x: x + (Math.random() - .5) * (o.bredd || 0),
        y: y + (Math.random() - .5) * (o.hojd || 0),
        vx: Math.cos(v) * f,
        vy: Math.sin(v) * f,
        r: (o.storlek ?? 1.2) * (.5 + Math.random()),
        liv: 0,
        max: (o.liv ?? 1400) * (.6 + Math.random() * .7),
        a: o.alfa ?? .9,
        fas: Math.random() * 6.283,
        farg: o.lyser ? glod : guld,
        lyser: !!o.lyser,
      });
    }
    if (!loop) { senast = performance.now(); loop = requestAnimationFrame(tick); }
  }

  function tick(nu) {
    const dt = Math.min(nu - senast, 50);
    senast = nu;
    const k = dt / 16.7;
    if (stoft.length || ritat) ctx.clearRect(0, 0, dW, dH);
    ritat = stoft.length > 0;
    // stoft som svävar i ljusstrålen över hyllan
    if (!ambient && nu > nastaHylla && !document.documentElement.classList.contains("laddar")) {
      nastaHylla = nu + 160 + Math.random() * 200;
      const s = (.22 + Math.random() * .72) * 1.6 * dH;
      const tvar = (Math.random() + Math.random() - 1) * .16 * dW;
      emit(.25 * dW + .469 * s + .883 * tvar, -.3 * dH + .883 * s - .469 * tvar, 1,
        { fart: .1, spridning: 6.28, storlek: 1.2, liv: 9000, alfa: .75, lyser: true });
    }
    if (ambient && nu > nastaAmb) {
      nastaAmb = nu + 260 + Math.random() * 320;
      emit(Math.random() * dW, dH + 6, 1, { lyser: true, fart: .38, spridning: .5, storlek: 1, liv: 10000, alfa: .4 });
    }
    for (let i = stoft.length - 1; i >= 0; i--) {
      const p = stoft[i];
      p.liv += dt;
      if (p.liv >= p.max) { stoft.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(p.liv / 900 + p.fas) * .12) * k;
      p.y += p.vy * k;
      p.vx *= Math.pow(.985, k);
      p.vy = p.vy * Math.pow(.985, k) - .004 * k;
      const t = p.liv / p.max;
      const al = p.a * Math.sin(Math.PI * t) * (.65 + .35 * Math.sin(p.fas + p.liv / 140));
      ctx.globalCompositeOperation = p.lyser ? "lighter" : "source-over";
      ctx.fillStyle = p.farg;
      ctx.globalAlpha = al * .22;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.2, 0, 6.283); ctx.fill();
      ctx.globalAlpha = al;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    loop = requestAnimationFrame(tick); // rummet har alltid lite stoft i luften
  }

  emit(0, 0, 0);


  /* ---------- uppstarten: kärnan laddar, loggen skrivs och skärmen glider isär ---------- */
  (function starta() {
    const valv = document.getElementById("valv");
    if (!valv) return;
    const vanta = ms => new Promise(r => setTimeout(r, ms));
    const laddad = new Promise(r => (document.readyState === "complete" ? r() : addEventListener("load", r, { once: true })));
    const typsnitt = document.fonts ? Promise.race([document.fonts.ready, vanta(2500)]) : Promise.resolve();
    const tal = document.getElementById("lasaTal"), bage = document.getElementById("startBage"), logg = document.getElementById("startLogg");
    const antal = DATA.bocker.reduce((s, b) => s + (b.id === "roots" || b.id === "favoriter" ? 0 : b.sidor.length), 0);
    const rader = [
      [250, "initierar kärnan"],
      [700, `indexerar komponenter · ${antal}`],
      [1150, `laddar roots · ${DATA.roots.length}`],
      [1600, "synkar favoriter · ok"],
      [2100, "kalibrerar hyllan · ok"],
    ];
    rader.forEach(([ms, t]) => setTimeout(() => {
      const li = document.createElement("li");
      li.textContent = t;
      logg.append(li);
    }, ms));
    const start = performance.now(), TID = 2500;
    let senastTal = -1;
    (function rakna(nu) {
      const t = Math.min((nu - start) / TID, 1);
      const e = 1 - Math.pow(1 - t, 3);
      const v = Math.round(e * 100);
      if (v !== senastTal) {
        senastTal = v;
        tal.textContent = String(v).padStart(3, "0");
        bage.style.strokeDashoffset = 100 - v;
      }
      if (t < 1) requestAnimationFrame(rakna);
    })(start);
    Promise.all([vanta(2650), laddad, typsnitt]).then(async () => {
      const li = document.createElement("li");
      li.className = "klar";
      li.textContent = "Fenrac's Library · online";
      logg.append(li);
      valv.classList.add("olast");
      document.documentElement.classList.add("visas");
      await vanta(520);
      emit(innerWidth / 2, innerHeight / 2, 50, { bredd: innerWidth * .8, hojd: 4, fart: 1.2, spridning: 6.28, lyser: true, liv: 900, storlek: 1.1 });
      document.documentElement.classList.add("oppnas");
      valv.classList.add("oppnar");
      await vanta(1000);
      valv.remove();
      document.documentElement.classList.remove("laddar", "visas");
      setTimeout(() => document.documentElement.classList.remove("oppnas"), 1200);
    });
  })();


  /* ---------- biblioteket lever ---------- */
  (function bibliotekLever() {
    const LADER = ["#0c1220", "#101a2e", "#151032", "#0a1a22", "#121826", "#1a1430", "#0e1628", "#0b1f2a", "#13132a", "#0d1824"];
    let fro = 11;
    const slump = () => { fro = (fro * 9301 + 49297) % 233280; return fro / 233280; };
    const val = a => a[Math.floor(slump() * a.length)];
    const fargBlandad = (f, andel) => `color-mix(in srgb, ${f} ${andel}%, var(--rum))`;

    // fler böcker som fyller ut huvudhyllan, lika mycket på båda sidor om de riktiga böckerna
    const fyllV = document.getElementById("pyntFyllV"), fyllH = document.getElementById("pyntFyll");
    function fyllSida(el, fran, bredd) {
      fro = fran;
      const bocker = [];
      let x = 0;
      while (x < bredd) {
        const w = 22 + Math.floor(slump() * 26), h = 210 + Math.floor(slump() * 120);
        bocker.push({ w, h, f: val(LADER) });
        x += w + 3;
      }
      // sista boken anpassas så att sidan fylls exakt
      let over = x - 3 - bredd;
      while (bocker.length && bocker[bocker.length - 1].w - over < 14) { const b = bocker.pop(); over -= b.w + 3; }
      if (bocker.length) bocker[bocker.length - 1].w -= over;
      el.innerHTML = bocker.map(b => `<i class="fyll-bok" style="width:${b.w}px;height:${b.h}px;background-color:${b.f}"></i>`).join("");
    }
    function fyllHyllan() {
      [fyllV, fyllH].forEach(el => { el.innerHTML = ""; el.style.flex = ""; });
      // båda sidor får exakt lika mycket plats och fylls ända fram till bokstöden
      const plats = Math.floor(Math.min(fyllV.clientWidth, fyllH.clientWidth));
      [fyllV, fyllH].forEach(el => { el.style.flex = `0 0 ${plats}px`; });
      fyllSida(fyllV, 17, plats);
      fyllSida(fyllH, 29, plats);
    }

    // hyllan krymper så att allt ryms på en skärm utan scroll
    const hyllaEl = document.querySelector(".hylla"), vaggEl = document.querySelector(".hylla-vagg");
    function anpassaHyllan() {
      hyllaEl.style.zoom = 1;
      const cs = getComputedStyle(vaggEl);
      const plats = vaggEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const naturlig = hyllaEl.offsetHeight;
      const s = naturlig > 0 ? Math.max(.45, Math.min(1, plats / naturlig)) : 1;
      hyllaEl.style.zoom = s.toFixed(3);
    }
    function ordnaHyllan() { anpassaHyllan(); fyllHyllan(); }
    ordnaHyllan();
    if (document.fonts) document.fonts.ready.then(ordnaHyllan);
    let rt = 0;
    addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(ordnaHyllan, 150); });

    // lyktan följer musen; står musen still vandrar den sakta av sig själv
    const lykta = document.getElementById("lykta"), lyktaSken = document.getElementById("lyktaSken");
    let mx = innerWidth * .5, my = innerHeight * .62, ax = mx, ay = my, senastRord = -1e9;
    addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      mx = e.clientX; my = e.clientY; senastRord = performance.now();
    });
    (function steg(nu) {
      if (document.documentElement.classList.contains("laddar") && !document.documentElement.classList.contains("visas")) return requestAnimationFrame(steg);
      let tx = mx, ty = my;
      if (nu - senastRord > 3500) {
        const t = nu / 1000;
        tx = innerWidth * (.5 + .3 * Math.sin(t * .23)); ty = innerHeight * (.6 + .12 * Math.sin(t * .37 + 1));
      }
      ax += (tx - ax) * .07; ay += (ty - ay) * .07;
      const p = `translate3d(${ax.toFixed(1)}px, ${ay.toFixed(1)}px, 0)`;
      lykta.style.transform = p; lyktaSken.style.transform = p;
      requestAnimationFrame(steg);
    })(performance.now());

    // då och då vill en bok bli vald
    const riktiga = [...document.querySelectorAll(".hylla-mitt .bok")];
    function puffa() {
      setTimeout(puffa, 5000 + Math.random() * 4000);
      if (document.hidden || lasare.classList.contains("oppen") || document.documentElement.classList.contains("laddar")) return;
      const kandidater = riktiga.filter(b => !b.matches(":hover") && b.style.visibility !== "hidden");
      const b = kandidater[Math.floor(Math.random() * kandidater.length)];
      if (!b) return;
      b.classList.remove("puffar");
      void b.offsetWidth;
      b.classList.add("puffar");
      b.addEventListener("animationend", () => b.classList.remove("puffar"), { once: true });
      const r = b.getBoundingClientRect();
      setTimeout(() => emit(r.left + r.width / 2, r.top - 6, 8, { bredd: r.width * .8, fart: .45, spridning: 1.6, liv: 1500, storlek: 1.1 }), 280);
    }
    setTimeout(puffa, 6500);
  })();

  // stoft längs bokens rygg när ett blad vänds
  function rygglinje(n) {
    const R = uppslag.getBoundingClientRect();
    const x = per() === 2 ? R.left + R.width / 2 : R.right - 6;
    emit(x, R.top + R.height / 2, n, { hojd: R.height * .8, fart: .45, spridning: 2.6, storlek: 1, liv: 1400, alfa: .75 });
  }

  // ljuset som slår upp ur boken när pärmen öppnas
  function ljusUr() {
    const l = document.createElement("div");
    l.className = "ljus";
    uppslag.append(l);
    l.animate(
      [
        { opacity: 0, transform: "translateX(-50%) scaleX(.25)" },
        { opacity: 1, transform: "translateX(-50%) scaleX(1)", offset: .35 },
        { opacity: 0, transform: "translateX(-50%) scaleX(1.3)" },
      ],
      { duration: 1400, easing: "cubic-bezier(.3, 0, .3, 1)" }).finished.then(() => l.remove());
    const R = uppslag.getBoundingClientRect();
    const x = per() === 2 ? R.left + R.width / 2 : R.left + 8;
    emit(x, R.top + R.height / 2, 44, { hojd: R.height * .85, fart: 1, spridning: 3, lyser: true, liv: 2000, storlek: 1.3 });
    emit(x, R.top + R.height / 2, 22, { hojd: R.height * .85, fart: .7, spridning: 3, liv: 1700, storlek: 1.1 });
  }

  // en bok i 3D: ryggen från hyllan och pärmen, som vänder sig mot läsaren
  function flygBok(knapp, S, R) {
    const W = R.width, H = R.height, s0 = S.height / H;
    const D = Math.min(S.width / s0, W * .32);
    const el = document.createElement("div");
    el.className = "flyg";
    el.style.width = W + "px";
    el.style.height = H + "px";

    const fram = document.createElement("div");
    fram.className = "flyg-fram";
    fram.innerHTML = omslag.innerHTML;
    fram.style.transform = `translateZ(${D / 2}px)`;
    const tonF = document.createElement("i");
    tonF.className = "flyg-ton";
    fram.append(tonF);

    const rygg = knapp.cloneNode(true);
    rygg.removeAttribute("id");
    rygg.classList.add("flyg-rygg");
    rygg.setAttribute("aria-hidden", "true");
    rygg.tabIndex = -1;
    rygg.style.visibility = "visible";
    Object.assign(rygg.style, {
      width: S.width + "px",
      height: S.height + "px",
      left: (W - S.width) / 2 + "px",
      top: (H - S.height) / 2 + "px",
      transform: `rotateY(-90deg) translateZ(${W / 2}px) scale(${D / S.width}, ${1 / s0})`,
    });
    const tonR = document.createElement("i");
    tonR.className = "flyg-ton";
    rygg.append(tonR);

    el.append(rygg, fram);
    document.body.append(el);

    const P = "perspective(2600px)";
    const inre = `translate3d(${W / 2}px, 0, ${-D / 2}px)`;
    const X0 = S.left + S.width / 2 - W / 2 + s0 * D / 2, Y0 = S.top + S.height / 2 - H / 2;
    const X1 = R.left + R.width / 2 - W, Y1 = R.top + R.height / 2 - H / 2;
    const lyft = Math.min(48, S.height * .14);
    const lagen = [
      `translate(${X0}px, ${Y0}px) ${P} scale(${s0}) rotateY(90deg) ${inre}`,
      `translate(${X0}px, ${Y0 - lyft}px) ${P} scale(${s0}) rotateY(90deg) ${inre}`,
      `translate(${X1}px, ${Y1}px) ${P} scale(1) rotateY(0deg) ${inre}`,
    ];

    return {
      el,
      flyg(oppnar) {
        const steg = oppnar ? lagen : [...lagen].reverse();
        const off = oppnar ? [0, .2, 1] : [0, .8, 1];
        const eas = oppnar
          ? ["cubic-bezier(.3, 0, .3, 1)", "cubic-bezier(.55, 0, .15, 1)", "linear"]
          : ["cubic-bezier(.55, 0, .4, 1)", "cubic-bezier(.3, 0, .25, 1)", "linear"];
        const tid = oppnar ? 980 : 860;
        const anim = el.animate(steg.map((t, i) => ({ transform: t, offset: off[i], easing: eas[i] })), { duration: tid, fill: "forwards" });
        const rT = [0, 0, .6], fT = [.75, .75, 0];
        const tona = (n, v) => n.animate((oppnar ? v : [...v].reverse()).map((o, i) => ({ opacity: o, offset: off[i], easing: eas[i] })), { duration: tid, fill: "forwards" });
        tona(tonR, rT);
        tona(tonF, fT);
        if (oppnar) {
          // ett svagt spår av ljus efter boken
          const spar = setInterval(() => {
            const b = el.getBoundingClientRect();
            emit(b.left + b.width / 2, b.top + b.height / 2, 2, { bredd: b.width * .6, hojd: b.height * .6, lyser: true, fart: .3, spridning: 6, liv: 1100, storlek: 1 });
          }, 45);
          anim.finished.then(() => clearInterval(spar));
        }
        return anim.finished;
      },
    };
  }

  // lite stoft från boken man håller musen över
  document.querySelectorAll(".bok").forEach(b => {
    let t = 0;
    b.addEventListener("pointerenter", () => {
      if (!kanHovra.matches || lugn.matches || flyger) return;
      const sprut = () => {
        const r = b.getBoundingClientRect();
        emit(r.left + r.width / 2, r.top + 2, 1, { bredd: r.width * .8, fart: .3, spridning: .7, storlek: 1.05, liv: 2000, alfa: .8 });
      };
      setTimeout(sprut, 140);
      t = setInterval(sprut, 240);
    });
    b.addEventListener("pointerleave", () => clearInterval(t));
    b.addEventListener("click", () => clearInterval(t));
  });

  /* ---------- öppna och stänga ---------- */
  let flyger = false;

  function oppna(id, knapp) {
    if (flyger) return;
    bok = DATA.bocker.find(b => b.id === id);
    if (bok.id === "favoriter") bok.sidor = favoritSidor();
    stoppaSpok();
    sidor = ["titel", ...bok.sidor];
    vy = 0;
    senastBok = knapp;
    $("#lasareTitel").textContent = bok.titel;
    lageVal.hidden = bok.id !== "roots";
    lageVal.querySelectorAll("button").forEach(x => x.classList.toggle("vald", x.dataset.lage === rotLage));
    ritaVy();
    omslag.querySelector("span").textContent = bok.titel;
    // pärmen och brädan i uppslaget får bokens läder
    if (knapp) {
      const st = getComputedStyle(knapp);
      document.documentElement.style.setProperty("--parm", st.getPropertyValue("--lader").trim());
      document.documentElement.style.setProperty("--omslag-text", st.getPropertyValue("--titeltext").trim());
    }
    omslag.classList.remove("oppnad", "borta", "glans", "dold");
    const S = knapp ? knapp.getBoundingClientRect() : null;
    document.body.classList.add("laser");
    lasare.classList.add("oppen");
    lasare.setAttribute("aria-hidden", "false");

    if (lugn.matches || !S) {
      setTimeout(() => omslag.classList.add("oppnad"), 260);
      setTimeout(() => omslag.classList.add("borta"), 1150);
      setTimeout(() => fram.focus(), 300);
      return;
    }

    flyger = true;
    ambient = true;
    emit(0, 0, 0);
    uppslag.classList.add("stangd", "tom");
    omslag.classList.add("dold");
    const R = omslag.getBoundingClientRect();
    const f = flygBok(knapp, S, R);
    knapp.style.visibility = "hidden";
    f.flyg(true).then(() => {
      f.el.remove();
      uppslag.classList.remove("tom");
      if (per() === 2) return oppnaParm();

      // mobil: en sida, pärmen viks bort åt vänster
      omslag.classList.remove("dold");
      omslag.classList.add("glans");
      uppslag.style.perspective = "5200px";
      omslag.style.transition = "transform .95s cubic-bezier(.45, .05, .2, 1)";
      setTimeout(() => {
        omslag.classList.add("oppnad");
        uppslag.classList.remove("stangd");
        ljusUr();
      }, 60);
      setTimeout(() => {
        omslag.classList.add("borta");
        omslag.classList.remove("glans");
        omslag.style.transition = "";
        uppslag.style.perspective = "";
        flyger = false;
        fram.focus({ preventScroll: true });
        spoka();
      }, 1100);
    });
  }

  // dator: pärmen och vänstersidan är två sidor av samma blad.
  // Vänstersidan syns först när pärmen har vänts över och landat.
  function oppnaParm() {
    const tid = 1050;
    const EASE = "cubic-bezier(.45, .05, .2, 1)";
    const lov = document.createElement("div");
    lov.className = "blad-lov blad-lov--h parm-lov";
    const yta = document.createElement("div");
    yta.className = "omslag lov-omslag glans";
    yta.innerHTML = omslag.innerHTML;
    const tonY = document.createElement("i");
    tonY.className = "flyg-ton";
    yta.append(tonY);
    const insida = sidyta("sida sida--v blad-bak", vy);
    lov.append(yta, insida);
    uppslag.classList.add("vdold");
    uppslag.append(lov);
    uppslag.style.perspective = "5200px";

    const vand = lov.animate(
      [
        { transform: "rotateY(0deg) translateZ(0)" },
        { transform: "rotateY(-90deg) translateZ(14px)", offset: .5 },
        { transform: "rotateY(-180deg) translateZ(0)" },
      ],
      { duration: tid, easing: EASE, fill: "forwards" });
    tonY.animate([{ opacity: 0 }, { opacity: .55, offset: .5 }, { opacity: .55 }], { duration: tid, easing: EASE, fill: "forwards" });
    insida.querySelector(".blad-ton").animate([{ opacity: .5 }, { opacity: .5, offset: .5 }, { opacity: 0 }], { duration: tid, easing: EASE, fill: "forwards" });
    const fran = skugga("h");
    const till = skugga("v");
    fran.animate([{ opacity: .55 }, { opacity: 0, offset: .55 }, { opacity: 0 }], { duration: tid, easing: EASE, fill: "forwards" });
    till.animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: .5, offset: .85 }, { opacity: 0 }], { duration: tid, easing: EASE, fill: "forwards" });

    ljusUr();
    // bokens bräda växer fram på vänster sida när pärmen passerat ryggen
    setTimeout(() => uppslag.classList.remove("stangd"), tid * .45);

    vand.finished.then(() => {
      sidaV.style.transition = "none";
      uppslag.classList.remove("vdold", "stangd");
      void sidaV.offsetWidth;
      sidaV.style.transition = "";
      lov.querySelectorAll(".sida-scen").forEach(sc => observerare.unobserve(sc));
      lov.remove();
      fran.remove();
      till.remove();
      uppslag.style.perspective = "";
      omslag.classList.remove("dold", "glans");
      omslag.classList.add("oppnad", "borta");
      flyger = false;
      fram.focus({ preventScroll: true });
      spoka();
    });
  }

  function stang() {
    if (flyger || !lasare.classList.contains("oppen")) return;
    stoppaSpok();
    const knapp = senastBok;
    const sluta = () => {
      lasare.classList.remove("oppen");
      lasare.setAttribute("aria-hidden", "true");
      document.body.classList.remove("laser");
    };

    if (lugn.matches || !knapp) {
      sluta();
      if (knapp) { knapp.style.visibility = ""; knapp.focus(); }
      return;
    }

    flyger = true;
    // pärmen slår igen
    omslag.style.transition = "none";
    omslag.classList.remove("borta", "glans", "dold");
    omslag.classList.add("oppnad");
    void omslag.offsetWidth;
    omslag.style.transition = "";
    omslag.style.transitionDuration = ".7s";
    omslag.classList.remove("oppnad");
    uppslag.classList.add("stangd");

    setTimeout(() => {
      omslag.style.transitionDuration = "";
      const R = omslag.getBoundingClientRect();
      document.body.classList.remove("laser");
      const S = knapp.getBoundingClientRect();
      const f = flygBok(knapp, S, R);
      omslag.classList.add("dold");
      uppslag.classList.add("tom");
      sluta();
      ambient = false;
      f.flyg(false).then(() => {
        knapp.style.visibility = "";
        f.el.remove();
        uppslag.classList.remove("stangd", "tom");
        flyger = false;
        knapp.focus({ preventScroll: true });
        const r = knapp.getBoundingClientRect();
        emit(r.left + r.width / 2, r.top + 4, 8, { bredd: r.width, fart: .35, spridning: 1.4, liv: 1500, storlek: 1 });
      });
    }, 720);
  }

  /* ---------- händelser ---------- */
  document.querySelectorAll(".bok").forEach(b => b.addEventListener("click", () => oppna(b.dataset.bok, b)));
  $("#stang").addEventListener("click", stang);
  bak.addEventListener("click", () => bladdra(-1));
  fram.addEventListener("click", () => bladdra(1));
  lasare.addEventListener("click", e => { if (e.target === lasare) stang(); });

  uppslag.addEventListener("click", async e => {
    const ga = e.target.closest("[data-ga]");
    if (ga) return gaTill(+ga.dataset.ga);
    if (e.target.closest("[data-hylla]")) return stang();
    const akt = e.target.closest("[data-aktivera]");
    if (akt) return aktivera(akt.dataset.aktivera);
    const fh = e.target.closest("[data-forhand]");
    if (fh) return visaForhand(fh.dataset.forhand);
    const stj = e.target.closest("[data-stjarna]");
    if (stj) {
      const pa = vaxlaFavorit(stj.dataset.stjarna);
      if (pa) {
        const r = stj.getBoundingClientRect();
        stj.animate([{ transform: "scale(1)" }, { transform: "scale(1.28) rotate(-12deg)" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.3, 1.6, .5, 1)" });
        emit(r.left + r.width / 2, r.top + r.height / 2, 22, { bredd: r.width * .5, hojd: r.height * .5, fart: 1.2, spridning: 6.28, liv: 1300, storlek: 1.3 });
      }
      return;
    }
    const k = e.target.closest("[data-kod], [data-rotkod]");
    if (k) {
      let text;
      if (k.dataset.rotkod) {
        text = rotCss(rotMed(k.dataset.rotkod), rotLage);
      } else {
        text = DATA.kod[k.dataset.kod];
        // med en aktiv root följer rooten med i koden
        if (!arStandard()) text = text.replace("<style>\n", "<style>\n" + rotCss(rotMed(aktivRoot.id), aktivRoot.lage) + "\n");
      }
      await kopiera(text);
      const kr = k.getBoundingClientRect();
      emit(kr.left + kr.width / 2, kr.top + kr.height / 2, 14, { bredd: kr.width * .7, hojd: kr.height * .4, fart: .9, spridning: 2.4, liv: 1200, storlek: 1.2 });
      const span = k.querySelector("span");
      k.classList.add("klar");
      span.textContent = "Kopierad ✓";
      setTimeout(() => { k.classList.remove("klar"); span.textContent = "Kopiera kod"; }, 1600);
      return;
    }
    // klick på en demolänk ska inte hoppa någonstans
    if (e.target.closest('.skala a[href="#"]')) e.preventDefault();
  });

  // pilarna väljer bok på hyllan, Enter öppnar den
  document.addEventListener("keydown", e => {
    if (lasare.classList.contains("oppen") || forhand.classList.contains("oppen")) return;
    if (document.documentElement.classList.contains("laddar") || flyger) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const hyllBocker = [...document.querySelectorAll(".hylla-mitt .bok")].filter(b => b.style.visibility !== "hidden");
    if (!hyllBocker.length) return;
    e.preventDefault();
    const nu = hyllBocker.indexOf(document.activeElement);
    const steg = e.key === "ArrowRight" ? 1 : -1;
    const nasta = nu < 0 ? (steg > 0 ? 0 : hyllBocker.length - 1) : (nu + steg + hyllBocker.length) % hyllBocker.length;
    const b = hyllBocker[nasta];
    b.focus({ preventScroll: true, focusVisible: true });
    const r = b.getBoundingClientRect();
    emit(r.left + r.width / 2, r.top - 4, 6, { bredd: r.width * .8, fart: .4, spridning: 1.4, liv: 1200, storlek: 1 });
  });

  document.addEventListener("keydown", e => {
    if (!lasare.classList.contains("oppen")) return;
    if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === "ArrowRight") bladdra(1);
    if (e.key === "ArrowLeft") bladdra(-1);
    if (e.key === "Escape") stang();
  });

  // svep på mobil
  let startX = null;
  uppslag.addEventListener("touchstart", e => { startX = e.touches[0].clientX; }, { passive: true });
  uppslag.addEventListener("touchend", e => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) bladdra(dx < 0 ? 1 : -1);
    startX = null;
  });

  smal.addEventListener("change", () => { if (bok) gaTill(vy); });
  sparaFavoriter();
})();
