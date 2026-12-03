/* Kettenhof NRW: Verhalten des Prototyps. Kein Framework, keine externen Anfragen. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const MWST = 0.19;
  const euro = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const speicher = {
    lesen(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    schreiben(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privat */ } },
  };
  const daten = (() => { try { return JSON.parse($('#vorschlaege')?.textContent || '{}'); } catch { return {}; } })();
  const zuPfad = (route) => {
    const basis = daten.basis || '';
    if (route === '') return basis + 'index.html';
    return basis + ((daten.gebaut || []).includes(route) ? route + '.html' : '404.html');
  };

  /* ---------- Hinweis unten (Toast) ---------- */
  const meldung = (() => {
    const el = document.createElement('div');
    el.className = 'meldung';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
    let t;
    return (text) => {
      el.textContent = text;
      el.classList.add('ist-sichtbar');
      clearTimeout(t);
      t = setTimeout(() => el.classList.remove('ist-sichtbar'), 3200);
    };
  })();

  /* ---------- Preise: Privat (inkl. MwSt.) oder Gewerbe (netto) ---------- */
  function preiseSetzen(modus) {
    $$('[data-netto]').forEach((el) => {
      const netto = parseFloat(el.dataset.netto) * (parseFloat(el.dataset.faktor || '1'));
      el.textContent = euro(modus === 'gewerbe' ? netto : Math.round(netto * (1 + MWST) * 100) / 100);
    });
    $$('[data-steuer]').forEach((el) => { el.textContent = modus === 'gewerbe' ? 'zzgl. MwSt.' : 'inkl. MwSt.'; });
    $$('[data-preismodus]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preismodus === modus)));
    document.documentElement.dataset.preise = modus;
  }
  let preismodus = speicher.lesen('kh-preise', 'privat');
  preiseSetzen(preismodus);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-preismodus]');
    if (!b) return;
    preismodus = b.dataset.preismodus;
    speicher.schreiben('kh-preise', preismodus);
    preiseSetzen(preismodus);
    rechnen();
    meldung(preismodus === 'gewerbe' ? 'Preise jetzt netto für Gewerbekunden' : 'Preise jetzt inkl. MwSt. für Privatkunden');
  });

  /* ---------- Kopf: Scrollen, Mega-Menü, Suche ---------- */
  const kopf = $('[data-kopf]');
  /* ---------- Startseite: Einblenden, Bühne, Wort fliegt in die Ecke ---------- */
  const hero = $('[data-hero]');
  if (hero && kopf) {
    const root = document.documentElement;
    const inhalt = $('[data-hero-inhalt]', hero);
    const logo = $('[data-logo]', kopf);
    const ebenen = $$('.hero__bild, .hero__bagger', hero);
    const ebenenBox = $('.hero__ebenen', hero);
    const TIEFE = 0.45; // Anteil, um den das Bild beim Wegscrollen zurückbleibt

    // 1. Einblenden, sobald die beiden Hero-Bilder fertig sind (spätestens nach 2,5 s)
    let gestartet = false;
    const starten = () => { if (!gestartet) { gestartet = true; requestAnimationFrame(() => root.classList.add('hero-bereit')); } };
    Promise.all(ebenen.map((i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()))).then(starten);
    setTimeout(starten, 2500);

    // 2. Scrollen: KETTENHOF bleibt hinter dem Bagger stehen (kein Flug mehr ins Logo, Wunsch Jonas).
    //    Bild und Wort scrollen gemeinsam etwas langsamer als die Seite (Tiefe), das Logo oben links
    //    blendet ein, sobald der Hero zur Hälfte weg ist. Pro Bild nur ein Transform, kein Glätten mehr.
    const wort = $('[data-wort] span', hero); // Span, weil der Rahmen selbst die Einblend-Transition trägt
    const scrollAnimation = window.CSS && CSS.supports('animation-timeline: view()');
    let geplant = false;
    function zeichnen() {
      geplant = false;
      const sy = window.scrollY;
      const h = hero.offsetHeight;
      const tief = Math.min(Math.max(sy, 0), h) * TIEFE;
      const t = tief > 0 ? 'translate3d(0, ' + tief.toFixed(1) + 'px, 0)' : '';
      if (!scrollAnimation) { ebenenBox.style.transform = t; wort.style.transform = t; }
      inhalt.style.opacity = (1 - Math.min(1, sy / (window.innerHeight * 0.28))).toFixed(3);
      const logoAn = sy > h * 0.45;
      logo.classList.toggle('ist-da', logoAn);
      kopf.classList.toggle('ist-gescrollt', sy > h - window.innerHeight * 0.15);
    }
    const anstossen = () => { if (!geplant) { geplant = true; requestAnimationFrame(zeichnen); } };
    zeichnen();
    window.addEventListener('scroll', anstossen, { passive: true });
    window.addEventListener('resize', anstossen);
  }

  const offenesPanel = { knopf: null };
  function panelZu(zurueck = false) {
    const k = offenesPanel.knopf;
    if (!k) return;
    k.setAttribute('aria-expanded', 'false');
    const p = document.getElementById(k.getAttribute('aria-controls'));
    if (p) p.hidden = true;
    kopf?.classList.remove('ist-offen');
    if (zurueck) k.focus();
    offenesPanel.knopf = null;
  }
  function panelAuf(k) {
    panelZu();
    k.setAttribute('aria-expanded', 'true');
    const p = document.getElementById(k.getAttribute('aria-controls'));
    if (p) p.hidden = false;
    kopf?.classList.add('ist-offen');
    offenesPanel.knopf = k;
    return p;
  }
  $$('[data-mega], [data-suche-knopf]').forEach((k) => {
    k.addEventListener('click', () => {
      if (k.getAttribute('aria-expanded') === 'true') { panelZu(); return; }
      const p = panelAuf(k);
      if (k.hasAttribute('data-suche-knopf')) $('input', p)?.focus();
    });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && offenesPanel.knopf) panelZu(true); });
  document.addEventListener('click', (e) => {
    if (offenesPanel.knopf && !e.target.closest('[data-kopf]')) panelZu();
  });
  kopf?.addEventListener('focusout', (e) => {
    if (offenesPanel.knopf && e.relatedTarget && !kopf.contains(e.relatedTarget)) panelZu();
  });

  /* ---------- Mobile Navigation ---------- */
  const burger = $('[data-burger]');
  const mobil = $('#mobilmenue');
  function mobilAuf() {
    mobil.hidden = false;
    burger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menue-offen');
    $('[data-burger-zu]', mobil).focus();
  }
  function mobilZu() {
    mobil.hidden = true;
    burger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menue-offen');
    burger.focus();
  }
  if (burger && mobil) {
    burger.addEventListener('click', mobilAuf);
    $('[data-burger-zu]', mobil).addEventListener('click', mobilZu);
    mobil.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') mobilZu();
      if (e.key !== 'Tab') return;
      const f = $$('a, button, summary, input', mobil).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    window.matchMedia('(min-width: 1100px)').addEventListener('change', (m) => { if (m.matches && !mobil.hidden) mobilZu(); });
  }

  /* ---------- Kombifeld mit Vorschlägen (Combobox) ---------- */
  const norm = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  $$('[data-kombi]').forEach((box) => {
    const input = $('input', box);
    const liste = $('[role="listbox"]', box);
    const quelle = box.dataset.quelle === 'alle' ? [...(daten.mieten || []), ...(daten.shop || [])] : (daten[box.dataset.quelle] || []);
    let treffer = [];
    let aktiv = -1;
    const zeichnen = () => {
      const q = norm(input.value);
      treffer = q ? quelle.filter((v) => norm(v.t).includes(q)).slice(0, 8) : quelle.filter((v) => v.art === 'Produktlinie').slice(0, 7);
      aktiv = -1;
      liste.innerHTML = treffer.length
        ? treffer.map((v, i) => `<li class="kombi__option" role="option" id="${liste.id}-${i}" aria-selected="false" data-i="${i}">${v.t}<span>${v.art}</span></li>`).join('')
        : '<li class="kombi__leer" role="option" aria-disabled="true">Nichts gefunden. Versuchen Sie es mit einem anderen Wort oder rufen Sie uns an.</li>';
      liste.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };
    const zu = () => { liste.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const markieren = (i) => {
      $$('.kombi__option', liste).forEach((o, j) => o.setAttribute('aria-selected', String(j === i)));
      aktiv = i;
      const o = $(`#${liste.id}-${i}`);
      if (o) { input.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }); }
    };
    const waehlen = (i) => {
      const v = treffer[i];
      if (!v) return;
      input.value = v.t;
      input.dataset.route = v.r;
      zu();
      if (box.closest('.suche')) window.location.href = zuPfad(v.r);
    };
    input.addEventListener('input', () => { delete input.dataset.route; zeichnen(); });
    input.addEventListener('focus', zeichnen);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (liste.hidden) zeichnen(); markieren(Math.min(aktiv + 1, treffer.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); markieren(Math.max(aktiv - 1, 0)); }
      else if (e.key === 'Enter' && !liste.hidden && aktiv >= 0) { e.preventDefault(); waehlen(aktiv); }
      else if (e.key === 'Escape' && !liste.hidden) { e.stopPropagation(); zu(); }
    });
    liste.addEventListener('mousedown', (e) => { const o = e.target.closest('[data-i]'); if (o) { e.preventDefault(); waehlen(+o.dataset.i); } });
    input.addEventListener('blur', () => setTimeout(zu, 120));
  });

  // Suchformular im Kopf
  $$('.suche__form').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const i = $('input', f);
    const q = norm(i.value);
    const v = i.dataset.route ? { r: i.dataset.route } : [...(daten.mieten || []), ...(daten.shop || [])].find((x) => norm(x.t).includes(q));
    window.location.href = zuPfad(v ? v.r : 'mieten/erdbewegung');
  }));

  /* ---------- Mietsuche ---------- */
  const heute = new Date();
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $$('input[data-heute]').forEach((i) => { i.min = iso(heute); if (!i.value) i.value = iso(heute); });
  $$('input[data-morgen]').forEach((i) => { const m = new Date(heute); m.setDate(m.getDate() + 1); i.min = iso(heute); if (!i.value) i.value = iso(m); });

  const FILIALEN = [
    { ort: 'Duisburg', lat: 51.434, lon: 6.762 },
    { ort: 'Düsseldorf', lat: 51.227, lon: 6.773 },
    { ort: 'Köln', lat: 50.938, lon: 6.960 },
  ];
  const km = (a, b) => {
    const r = Math.PI / 180;
    const d = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(d));
  };
  $$('[data-standort]').forEach((b) => b.addEventListener('click', () => {
    const form = b.closest('form');
    const status = $('.mietsuche__status', form);
    const feld = $('input[name="wo"]', form);
    if (!('geolocation' in navigator)) { status.textContent = 'Ihr Browser gibt keinen Standort frei. Bitte Filiale oder PLZ eingeben.'; return; }
    status.textContent = 'Standort wird abgefragt…';
    navigator.geolocation.getCurrentPosition((pos) => {
      const ich = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const naechste = FILIALEN.map((f) => ({ ...f, d: km(ich, f) })).sort((x, y) => x.d - y.d)[0];
      feld.value = naechste.ort;
      status.textContent = `Nächste Filiale: ${naechste.ort}, etwa ${Math.round(naechste.d)} km entfernt. Ihr Standort wird nicht gespeichert.`;
    }, () => { status.textContent = 'Standort nicht verfügbar. Bitte Filiale oder PLZ eingeben.'; }, { timeout: 8000, maximumAge: 600000 });
  }));

  $$('[data-mietsuche]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const was = $('input[name="was"]', f);
    const fehler = $('#' + was.getAttribute('aria-describedby'));
    if (!was.value.trim()) {
      fehler.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-warnung"/></svg><span>Bitte geben Sie ein, welches Gerät Sie suchen.</span>';
      fehler.hidden = false;
      was.setAttribute('aria-invalid', 'true');
      was.focus();
      return;
    }
    fehler.hidden = true;
    was.removeAttribute('aria-invalid');
    const q = norm(was.value);
    const v = was.dataset.route ? { r: was.dataset.route } : (daten.mieten || []).find((x) => norm(x.t).includes(q));
    let ziel = v ? v.r : 'mieten/erdbewegung';
    if (!(daten.gebaut || []).includes(ziel)) ziel = 'mieten/erdbewegung';
    window.location.href = zuPfad(ziel);
  }));

  /* ---------- Cookie-Banner ---------- */
  const banner = $('#cookie');
  const einwilligung = speicher.lesen('kh-einwilligung', null);
  function bannerAuf() {
    if (!banner) return;
    banner.hidden = false;
    const e = speicher.lesen('kh-einwilligung', {});
    $$('[data-kategorie]', banner).forEach((c) => { if (!c.disabled) c.checked = !!e[c.dataset.kategorie]; });
    document.body.style.paddingBottom = banner.offsetHeight + 'px';
    banner.focus();
  }
  function bannerZu(wahl) {
    speicher.schreiben('kh-einwilligung', { ...wahl, zeit: new Date().toISOString(), version: 1 });
    banner.hidden = true;
    document.body.style.paddingBottom = '';
    if (wahl.extern) $$('[data-zweiklick]').forEach(zweiklickLaden);
    meldung('Ihre Auswahl ist gespeichert. Ändern können Sie sie in der Datenschutzerklärung.');
  }
  if (banner) {
    if (!einwilligung) setTimeout(bannerAuf, 400);
    banner.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cookie]');
      if (b) {
        const art = b.dataset.cookie;
        if (art === 'akzeptieren') bannerZu({ statistik: true, marketing: true, extern: true });
        else if (art === 'ablehnen') bannerZu({ statistik: false, marketing: false, extern: false });
        else {
          const w = {};
          $$('[data-kategorie]', banner).forEach((c) => { if (!c.disabled) w[c.dataset.kategorie] = c.checked; });
          bannerZu(w);
        }
      }
      const s = e.target.closest('[data-cookie-einstellungen]');
      if (s) {
        const p = $('#cookie-einstellungen');
        p.hidden = !p.hidden;
        s.setAttribute('aria-expanded', String(!p.hidden));
        document.body.style.paddingBottom = banner.offsetHeight + 'px';
      }
    });
    document.addEventListener('click', (e) => { if (e.target.closest('[data-cookie-oeffnen]')) { e.preventDefault(); bannerAuf(); } });
  }

  /* ---------- Zwei-Klick-Lösung ---------- */
  function zweiklickLaden(box) {
    if (box.classList.contains('ist-geladen')) return;
    box.classList.add('ist-geladen');
    const karte = box.dataset.zweiklick === 'karte';
    box.innerHTML = `<div class="zweiklick__inhalt"><p class="zweiklick__titel">${karte ? 'Hier lädt im echten Betrieb Google Maps' : 'Hier lädt im echten Betrieb das Video von YouTube'}</p><p class="klein">Der Prototyp stellt keine Verbindung zu Google her.</p></div>`;
  }
  const extern = () => !!speicher.lesen('kh-einwilligung', {})?.extern;
  $$('[data-zweiklick]').forEach((box) => {
    if (extern()) { zweiklickLaden(box); return; }
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-datenschutz-link]')) { e.preventDefault(); window.location.href = zuPfad('datenschutz'); return; }
      if (!e.target.closest('[data-zweiklick-laden]')) return;
      if ($('[data-zweiklick-immer]', box)?.checked) {
        const w = speicher.lesen('kh-einwilligung', {}) || {};
        speicher.schreiben('kh-einwilligung', { ...w, extern: true, zeit: new Date().toISOString(), version: 1 });
        $$('[data-zweiklick]').forEach(zweiklickLaden);
      } else zweiklickLaden(box);
    });
  });

  /* ---------- Standorte: Stadt auf der Karte und Eintrag in der Liste gemeinsam hervorheben ---------- */
  const standort = (slug, an) => {
    $$('[data-filiale-punkt="' + slug + '"], [data-filiale="' + slug + '"]').forEach((el) => el.classList.toggle('ist-aktiv', an));
  };
  $$('[data-filiale-punkt], [data-filiale]').forEach((el) => {
    const slug = el.dataset.filialePunkt || el.dataset.filiale;
    el.addEventListener('mouseenter', () => standort(slug, true));
    el.addEventListener('mouseleave', () => standort(slug, false));
    el.addEventListener('focusin', () => standort(slug, true));
    el.addEventListener('focusout', () => standort(slug, false));
  });

  /* ---------- Formulare: Prüfen am Feld, Eingaben behalten ---------- */
  const PRUEF = {
    email: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Die E-Mail-Adresse ist unvollständig. Beispiel: name@firma.de'],
    plz: [/^\d{5}$/, 'Die Postleitzahl hat 5 Ziffern.'],
    tel: [/^[\d\s+/()-]{6,}$/, 'Bitte geben Sie eine Telefonnummer mit Vorwahl ein.'],
  };
  function feldPruefen(i) {
    const feld = i.closest('.feld');
    if (!feld) return true;
    const out = $('.feld__fehler', feld);
    let text = '';
    if (i.type === 'checkbox' || i.type === 'radio') {
      if (i.required && !$$(`input[name="${i.name}"]`).some((x) => x.checked)) text = i.dataset.fehler || 'Bitte wählen Sie eine Möglichkeit.';
    } else if (i.required && !i.value.trim()) text = i.dataset.fehler || 'Bitte füllen Sie dieses Feld aus.';
    else if (i.value && PRUEF[i.dataset.pruefen || i.type]) {
      const [re, msg] = PRUEF[i.dataset.pruefen || i.type];
      if (!re.test(i.value.trim())) text = msg;
    }
    feld.classList.toggle('feld--fehler', !!text);
    if (text) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
    if (out) {
      out.hidden = !text;
      out.innerHTML = text ? `<svg class="icon" aria-hidden="true"><use href="#i-warnung"/></svg><span>${text}</span>` : '';
    }
    return !text;
  }
  $$('form[data-formular]').forEach((f) => {
    const schluessel = f.dataset.speichern ? 'kh-form-' + f.dataset.speichern : null;
    const felder = () => $$('input, select, textarea', f).filter((i) => i.name && i.type !== 'submit');
    if (schluessel) {
      let w = {};
      try { w = JSON.parse(sessionStorage.getItem(schluessel) || '{}'); } catch { /* leer */ }
      felder().forEach((i) => {
        if (!(i.name in w)) return;
        if (i.type === 'checkbox') i.checked = !!w[i.name];
        else if (i.type === 'radio') i.checked = w[i.name] === i.value;
        else i.value = w[i.name];
      });
      const sichern = () => {
        const o = {};
        felder().forEach((i) => {
          if (i.type === 'checkbox') o[i.name] = i.checked;
          else if (i.type === 'radio') { if (i.checked) o[i.name] = i.value; }
          else o[i.name] = i.value;
        });
        try { sessionStorage.setItem(schluessel, JSON.stringify(o)); } catch { /* privat */ }
      };
      f.addEventListener('input', sichern);
      f.addEventListener('change', sichern);
    }
    $$('input, select, textarea', f).forEach((i) => i.addEventListener('blur', () => { if (i.value || i.getAttribute('aria-invalid')) feldPruefen(i); }));
    f.addEventListener('submit', (e) => {
      const sichtbar = felder().filter((i) => !i.closest('[hidden]') && !i.disabled);
      const falsch = sichtbar.filter((i) => !feldPruefen(i));
      if (falsch.length) {
        e.preventDefault();
        falsch[0].focus();
        meldung(falsch.length === 1 ? 'Ein Feld ist noch nicht richtig ausgefüllt.' : `${falsch.length} Felder sind noch nicht richtig ausgefüllt.`);
        return;
      }
      if (f.dataset.ziel) { e.preventDefault(); window.location.href = f.dataset.ziel; }
    });
  });

  // Felder, die nur bei einer Auswahl erscheinen (Gewerbe, Gast, Lieferung)
  function abhaengig() {
    $$('[data-zeigen-wenn]').forEach((el) => {
      const [name, wert] = el.dataset.zeigenWenn.split('=');
      const gewaehlt = $(`input[name="${name}"]:checked`);
      el.hidden = !(gewaehlt && gewaehlt.value === wert);
    });
  }
  document.addEventListener('change', (e) => { if (e.target.matches('input[type="radio"], input[type="checkbox"]')) { abhaengig(); rechnen(); } });
  abhaengig();

  /* ---------- Kontaktformular: Versand über Web3Forms ---------- */
  $$('form[data-kontakt]').forEach((form) => {
    const status = $('.kontakt__status', form);
    const knopf = $('button[type="submit"]', form);
    const zeigen = (text, fehler) => {
      status.hidden = false;
      status.textContent = text;
      status.classList.toggle('ist-fehler', !!fehler);
    };
    form.addEventListener('submit', async (e) => {
      if (e.defaultPrevented) return; // Feldprüfung hat Fehler gefunden
      e.preventDefault();
      const daten = new FormData(form);
      if (daten.get('botcheck')) return;
      knopf.disabled = true;
      knopf.firstElementChild.textContent = 'Wird gesendet …';
      const abbruch = new AbortController();
      const uhr = setTimeout(() => abbruch.abort(), 15000);
      try {
        const felder = {
          access_key: form.dataset.schluessel,
          subject: 'Neue Anfrage über die Website von Kettenhof NRW',
          from_name: (daten.get('vorname') + ' ' + daten.get('nachname')).trim(),
          Vorname: daten.get('vorname'),
          Nachname: daten.get('nachname'),
          email: daten.get('email'),
          Telefon: daten.get('telefon') || 'keine Angabe',
          Nachricht: daten.get('nachricht'),
        };
        if (location.protocol === 'file:') {
          // Web3Forms nimmt von Dateien, die per Doppelklick geöffnet sind, nichts an (Herkunft null).
          // Deshalb ehrlich melden statt einen Erfolg vorzutäuschen. Zum Testen: Website starten.bat
          throw new Error('lokal');
        } else {
          const antwort = await fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ ...felder, botcheck: false }),
            signal: abbruch.signal,
          });
          const json = await antwort.json().catch(() => ({}));
          if (!antwort.ok || json.success === false) throw new Error(json.message || antwort.status);
        }
        form.reset();
        zeigen('Danke, Ihre Nachricht wurde erfolgreich versendet.', false);
      } catch (fehler) {
        zeigen(fehler.message === 'lokal'
          ? 'Die Seite ist als Datei geöffnet, so kann das Formular nicht senden. Bitte über „Website starten.bat“ öffnen.'
          : fehler.name === 'AbortError'
          ? 'Das Senden dauert zu lange. Bitte versuchen Sie es noch einmal oder schreiben Sie direkt an ' + (form.closest('.kontakt').querySelector('a[href^="mailto:"]').textContent) + '.'
          : 'Die Nachricht konnte nicht gesendet werden. Bitte versuchen Sie es noch einmal oder schreiben Sie uns direkt per E-Mail.', true);
      } finally {
        clearTimeout(uhr);
        knopf.disabled = false;
        knopf.firstElementChild.textContent = 'Senden';
        status.focus && status.setAttribute('tabindex', '-1');
      }
    });
  });

  // Mobiles Menü schließt, wenn ein Sprungziel auf der Startseite angetippt wird
  $$('[data-burger-schliessen]').forEach((a) => a.addEventListener('click', () => {
    if (mobil && !mobil.hidden && a.getAttribute('href').startsWith('#')) {
      mobil.hidden = true;
      burger.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('menue-offen');
    }
  }));

  /* ---------- Kennung (///) erscheint beim Hineinscrollen ---------- */
  const kennungen = $$('[data-kennung]:not(.hero__info)');
  if ('IntersectionObserver' in window) {
    const beob = new IntersectionObserver((eintraege) => {
      eintraege.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('ist-sichtbar'); beob.unobserve(x.target); } });
    }, { rootMargin: '0px 0px -12% 0px' });
    const beobFuss = new IntersectionObserver((eintraege) => {
      eintraege.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('ist-sichtbar'); beobFuss.unobserve(x.target); } });
    });
    // im Footer ohne Rand, sonst erscheint die Kennung ganz unten nie
    kennungen.forEach((k) => (k.closest('[data-fuss]') ? beobFuss : beob).observe(k));
  } else kennungen.forEach((k) => k.classList.add('ist-sichtbar'));

  const fussEl = $('[data-fuss]');
  /* ---------- Footer als Vorhang ---------- */
  const hauptEl = $('main');
  if (fussEl && hauptEl) {
    const fussOben = $('.fuss__oben', fussEl), fussUnten = $('.fuss__unten', fussEl);
    let vorhangAn = false;
    const pruefen = () => {
      // passt Inhalt plus etwas Logo in den Bildschirm? Sonst normaler Footer
      const noetig = fussOben.offsetHeight + fussUnten.offsetHeight + parseFloat(getComputedStyle(fussEl).paddingTop) + 160;
      vorhangAn = window.innerWidth >= 768 && noetig <= window.innerHeight;
      document.documentElement.classList.toggle('mit-vorhang', vorhangAn);
      lage();
    };
    const lage = () => {
      const vh = window.innerHeight;
      const unten = hauptEl.getBoundingClientRect().bottom; // Unterkante des Vorhangs
      const p = Math.min(1, Math.max(0, (vh - unten) / vh));
      fussEl.style.setProperty('--vorhang', vorhangAn ? p.toFixed(3) : '1');
      // Kennung im Footer erscheint, wenn der Vorhang fast offen ist
      const fk = $('[data-kennung]', fussEl);
      if (vorhangAn && fk) { if (p > 0.7) fk.classList.add('ist-sichtbar'); else if (p < 0.05) fk.classList.remove('ist-sichtbar'); }
      // Kopf erst ausblenden, wenn der Vorhang fast ganz oben ist
      if (kopf) kopf.classList.toggle('ist-aus', unten < vh * 0.12 && !offenesPanel.knopf);
    };
    // Tastatur: springt der Fokus in den Footer, Vorhang ganz öffnen, sonst liegt das Feld verdeckt darunter
    fussEl.addEventListener('focusin', () => {
      if (vorhangAn && hauptEl.getBoundingClientRect().bottom > 1) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    });
    pruefen();
    window.addEventListener('scroll', lage, { passive: true });
    window.addEventListener('resize', pruefen);
    if (document.fonts) document.fonts.ready.then(pruefen);
  }

  /* ---------- Warenkorb und Miete: rechnen ---------- */
  function rechnen() {
    $$('[data-rechnen]').forEach((box) => {
      let netto = 0;
      $$('[data-posten]', box).forEach((p) => {
        const m = $('[data-menge]', p);
        const anzahl = m ? Math.max(1, parseInt(m.value, 10) || 1) : 1;
        const summe = parseFloat(p.dataset.einzel) * anzahl;
        const z = $('[data-summe-zeile]', p);
        if (z) z.dataset.netto = summe.toFixed(2);
        netto += summe;
      });
      $$('input[data-aufpreis]:checked', box).forEach((i) => { netto += parseFloat(i.dataset.aufpreis); });
      $$('[data-haftung]', box).forEach((i) => {
        const basis = $$('[data-posten][data-miete]', box).reduce((s, p) => s + parseFloat(p.dataset.einzel), 0);
        const wert = Math.round(basis * 0.1 * 100) / 100;
        i.dataset.aufpreis = wert;
        const anzeige = $('[data-haftung-preis]', box);
        if (anzeige) anzeige.dataset.netto = wert.toFixed(2);
        if (i.checked) netto += wert;
      });
      const mwst = Math.round(netto * MWST * 100) / 100;
      const setzen = (k, v) => $$(`[data-summe="${k}"]`, box).forEach((el) => { el.textContent = euro(v); });
      setzen('netto', netto);
      setzen('mwst', mwst);
      setzen('brutto', netto + mwst);
    });
    preiseSetzen(preismodus);
  }
  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-schritt]');
    if (s) {
      const i = $('[data-menge]', s.closest('[data-posten]'));
      i.value = Math.min(99, Math.max(1, (parseInt(i.value, 10) || 1) + (+s.dataset.schritt)));
      rechnen();
    }
    const weg = e.target.closest('[data-entfernen]');
    if (weg) {
      const p = weg.closest('[data-posten]');
      const name = p.dataset.name || 'Artikel';
      p.remove();
      korbZaehler(-1);
      rechnen();
      meldung(`${name} entfernt.`);
    }
    const rein = e.target.closest('[data-in-korb]');
    if (rein) {
      korbZaehler(1);
      meldung(`${rein.dataset.inKorb} liegt im Warenkorb.`);
    }
  });
  document.addEventListener('input', (e) => { if (e.target.matches('[data-menge]')) rechnen(); });
  function korbZaehler(d) {
    $$('[data-korb-anzahl]').forEach((z) => {
      const n = Math.max(0, (parseInt(z.textContent, 10) || 0) + d);
      z.textContent = n;
      $$('[data-korb-sr]').forEach((s) => { s.textContent = `, ${n} Artikel`; });
    });
  }
  rechnen();

  /* ---------- Filter: auf großen Bildschirmen immer offen ---------- */
  const filterDetails = $('.filter-mobil');
  if (filterDetails) {
    const mq = window.matchMedia('(min-width: 1024px)');
    const setzen = () => { filterDetails.open = mq.matches; };
    setzen();
    mq.addEventListener('change', setzen);
  }

  /* ---------- Geräteseite: Vorschaubilder ---------- */
  $$('.vorschau').forEach((v) => v.addEventListener('click', () => {
    $$('.vorschau').forEach((x) => { x.classList.toggle('ist-aktiv', x === v); x.setAttribute('aria-pressed', String(x === v)); });
    const haupt = $('.geraet__hauptfoto');
    if (haupt && v.dataset.bild) { haupt.src = v.dataset.bild; haupt.style.objectPosition = v.dataset.pos; }
  }));

  /* ---------- Geräteseite: Tarif wählen ---------- */
  $$('[data-tarife]').forEach((box) => {
    const ausgabe = $('[data-tarif-preis]', box);
    const setzen = () => {
      const t = $('input[name="tarif"]:checked', box);
      if (t && ausgabe) { ausgabe.dataset.netto = t.dataset.netto; preiseSetzen(preismodus); }
    };
    box.addEventListener('change', setzen);
    setzen();
  });
})();
