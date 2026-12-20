/*! Analytics Hub SDK 1.0.0 — collecte respectueuse de la vie privée : sans cookie, sans empreinte,
 *  sans valeurs de formulaire. File d'attente locale + renvoi différé + déduplication côté serveur.
 *  Documentation : docs/INTEGRATION.md */
(function (window, document) {
  'use strict';
  if (window.AnalyticsHub && window.AnalyticsHub.__loaded) return;

  var VERSION = '1.0.0';
  var SESSION_TIMEOUT = 30 * 60 * 1000;
  var DOWNLOAD_RE = /\.(pdf|zip|rar|7z|gz|tar|dmg|exe|msi|apk|ipa|docx?|xlsx?|pptx?|csv|odt|ods|mp3|mp4|mov|avi|mkv|epub|iso)$/i;
  var CLICKABLE = 'a,button,[role="button"],input[type="submit"],input[type="button"],[data-ah-event]';

  var cfg = null;
  var mem = {}; // stockage de repli (navigation privée, consentement non donné, stockage bloqué)
  var persistAllowed = false;
  var enabled = false;
  var timer = null;
  var flushing = false;
  var failures = 0;
  var nextTryAt = 0;
  var lastPath = null;
  var firstSessionOfPage = true;
  var pending = []; // appels effectués avant init()
  var errorsThisPage = 0;
  var seenErrors = {};
  var startedForms = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
  var visibleSince = Date.now();
  var engagedMs = 0;
  var listenersInstalled = false;

  function log() {
    if (cfg && cfg.debug && window.console) console.debug.apply(console, ['[AnalyticsHub]'].concat([].slice.call(arguments)));
  }

  // ---------------------------------------------------------------- stockage
  function sGet(k) {
    if (persistAllowed) {
      try {
        return window.sessionStorage.getItem(k);
      } catch (e) {
        /* stockage indisponible */
      }
    }
    return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
  }
  function sSet(k, v) {
    mem[k] = v;
    if (!persistAllowed) return;
    try {
      window.sessionStorage.setItem(k, v);
    } catch (e) {
      /* quota ou stockage bloqué : on garde la copie mémoire */
    }
  }
  function sDel(k) {
    delete mem[k];
    try {
      window.sessionStorage.removeItem(k);
    } catch (e) {
      /* ignore */
    }
  }

  function uid() {
    try {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID().replace(/-/g, '');
      if (window.crypto && window.crypto.getRandomValues) {
        var a = new Uint8Array(16);
        window.crypto.getRandomValues(a);
        return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }
    } catch (e) {
      /* repli ci-dessous */
    }
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }

  function qKey() {
    return 'ah_q_' + cfg.key;
  }
  function loadQueue() {
    try {
      var q = JSON.parse(sGet(qKey()) || '[]');
      return Array.isArray(q) ? q : [];
    } catch (e) {
      return [];
    }
  }
  function saveQueue(q) {
    var maxAge = Date.now() - cfg.maxAgeDays * 86400000;
    q = q.filter(function (e) { return e && e.ts > maxAge; });
    if (q.length > cfg.maxQueue) q = q.slice(q.length - cfg.maxQueue); // on abandonne les plus anciens
    sSet(qKey(), JSON.stringify(q));
    return q;
  }

  // ---------------------------------------------------------------- identité pseudonyme
  function visitorId() {
    var v = sGet('ah_vid');
    if (!v || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) {
      v = uid();
      sSet('ah_vid', v);
    }
    return v;
  }

  function session(now) {
    var s = null;
    try {
      s = JSON.parse(sGet('ah_sess') || 'null');
    } catch (e) {
      s = null;
    }
    var isNew = false;
    if (!s || !s.id || now - s.last > SESSION_TIMEOUT) {
      s = { id: uid(), start: now };
      isNew = true;
    }
    s.last = now;
    sSet('ah_sess', JSON.stringify(s));
    return { id: s.id, isNew: isNew };
  }

  function currentPath() {
    if (window.cheminBoutique) return window.cheminBoutique();
    var p = window.location.pathname || '/';
    var h = window.location.hash || '';
    if (h.indexOf('#/') === 0) p += h.split('?')[0];
    return p;
  }

  function utm() {
    var out = {};
    try {
      var sp = new URLSearchParams(window.location.search);
      ['source', 'medium', 'campaign'].forEach(function (k) {
        var v = sp.get('utm_' + k);
        if (v) out[k] = v.slice(0, 100);
      });
    } catch (e) {
      /* navigateur ancien */
    }
    return out;
  }

  // ---------------------------------------------------------------- envoi
  function enqueue(evt) {
    if (!enabled) {
      if (!cfg) pending.push(['_raw', evt]);
      return;
    }
    var now = Date.now();
    var s = session(now);
    evt.event_id = uid();
    evt.ts = now;
    evt.visitor_id = visitorId();
    evt.session_id = s.id;
    var userId = sGet('ah_uid');
    if (userId) evt.user_id = userId;
    if (s.isNew) {
      evt.context = {
        referrer: firstSessionOfPage ? document.referrer || '' : '',
        utm: firstSessionOfPage ? utm() : {},
        screen_width: window.screen ? window.screen.width : null,
        lang: (navigator.language || '').slice(0, 12),
      };
      firstSessionOfPage = false;
    }
    var q = loadQueue();
    q.push(evt);
    q = saveQueue(q);
    log('événement en file', evt.type, evt.name, '(file : ' + q.length + ')');
    if (q.length >= cfg.batchSize) flush();
    else schedule(cfg.flushInterval);
  }

  function schedule(ms) {
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      flush();
    }, ms);
  }

  function removeSent(ids) {
    var set = {};
    ids.forEach(function (id) { set[id] = 1; });
    saveQueue(loadQueue().filter(function (e) { return !set[e.event_id]; }));
  }

  function retryLater() {
    failures++;
    var delay = Math.min(5 * 60 * 1000, 2000 * Math.pow(2, failures - 1)) + Math.floor(Math.random() * 1000);
    nextTryAt = Date.now() + delay;
    log('collecteur injoignable, nouvel essai dans ' + Math.round(delay / 1000) + ' s');
    schedule(delay);
  }

  function flush(useBeacon) {
    if (!enabled) return;
    var q = loadQueue();
    if (!q.length) return;
    if (navigator.onLine === false) {
      log('hors ligne : ' + q.length + ' événement(s) conservé(s)');
      return;
    }
    var batch = q.slice(0, cfg.batchSize);
    var ids = batch.map(function (e) { return e.event_id; });
    var payload = JSON.stringify({ key: cfg.key, sent_at: Date.now(), sdk: VERSION, events: batch });
    if (useBeacon) {
      // Fermeture de page : sendBeacon. Si le navigateur accepte, on considère l'envoi fait ;
      // un renvoi éventuel serait de toute façon dédupliqué par le serveur grâce à event_id.
      if (navigator.sendBeacon && payload.length < 60000) {
        try {
          if (navigator.sendBeacon(cfg.endpoint, new Blob([payload], { type: 'text/plain' }))) removeSent(ids);
        } catch (e) {
          /* le prochain chargement renverra la file */
        }
      }
      return;
    }
    if (flushing || Date.now() < nextTryAt) return;
    flushing = true;
    var done = function () {
      flushing = false;
    };
    try {
      window
        .fetch(cfg.endpoint, {
          method: 'POST',
          body: payload,
          // text/plain évite la pré-requête CORS ; le collecteur lit le JSON quel que soit le Content-Type.
          headers: { 'Content-Type': 'text/plain' },
          keepalive: payload.length < 60000,
          credentials: 'omit',
          mode: 'cors',
        })
        .then(function (res) {
          done();
          if (res.ok) {
            failures = 0;
            nextTryAt = 0;
            removeSent(ids);
            log('lot envoyé', ids.length);
            if (loadQueue().length) schedule(50);
          } else if (res.status === 429 || res.status >= 500) {
            retryLater();
          } else {
            // 4xx : clé invalide, origine refusée, lot malformé… le renvoyer ne changerait rien.
            removeSent(ids);
            log('lot refusé par le collecteur (HTTP ' + res.status + ')');
            if (window.console) console.warn('[AnalyticsHub] Événements refusés (HTTP ' + res.status + '). Vérifiez la clé et les origines autorisées.');
          }
        })
        ['catch'](function () {
          done();
          retryLater();
        });
    } catch (e) {
      done();
      retryLater();
    }
  }

  // ---------------------------------------------------------------- API publique
  function cleanProps(props) {
    if (!props || typeof props !== 'object') return undefined;
    var out = {};
    var n = 0;
    for (var k in props) {
      if (!Object.prototype.hasOwnProperty.call(props, k) || n >= 25) continue;
      var v = props[k];
      if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
        out[k] = typeof v === 'string' ? v.slice(0, 200) : v;
        n++;
      }
    }
    return n ? out : undefined;
  }

  function track(name, props, opts) {
    opts = opts || {};
    enqueue({
      type: opts.type || 'custom',
      name: String(name).slice(0, 120),
      category: opts.category,
      value: typeof opts.value === 'number' ? opts.value : undefined,
      path: currentPath(),
      props: cleanProps(props),
    });
  }

  function pageview(path) {
    var p = path || currentPath();
    lastPath = p;
    enqueue({ type: 'pageview', name: p, path: p });
  }

  function screen(name, props) {
    enqueue({ type: 'screen_view', name: String(name).slice(0, 120), props: cleanProps(props) });
  }

  function identify(id) {
    if (id === null || id === undefined || id === '') {
      sDel('ah_uid');
      return;
    }
    id = String(id);
    if (id.indexOf('@') >= 0 || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      if (window.console) console.warn('[AnalyticsHub] identify() attend un identifiant pseudonyme (8–64 caractères, sans e-mail).');
      return;
    }
    sSet('ah_uid', id);
  }

  function consent(granted) {
    if (!cfg) {
      pending.push(['consent', granted]);
      return;
    }
    if (granted) {
      persistAllowed = cfg.persist !== false;
      // Recopie dans le stockage persistant ce qui était en mémoire.
      for (var k in mem) if (Object.prototype.hasOwnProperty.call(mem, k)) sSet(k, mem[k]);
      if (!enabled) start();
    } else {
      enabled = false;
      ['ah_vid', 'ah_sess', 'ah_uid', qKey()].forEach(sDel);
      mem = {};
      persistAllowed = false;
    }
  }

  // ---------------------------------------------------------------- capture automatique
  // Libellé lisible de l'élément cliqué : ce que le visiteur voit, sinon une description technique.
  function label(el, fallback) {
    var t = el.getAttribute('data-ah-event');
    if (t) return t.slice(0, 80);
    t = el.getAttribute('aria-label') || el.getAttribute('title');
    if (t) return t.trim().slice(0, 60);
    if (cfg.clickText !== false) {
      // Carte cliquable : son titre ; sinon la première ligne de texte visible (pas tout le contenu).
      var heading = el.querySelector && el.querySelector('h1,h2,h3,h4,h5,h6');
      var raw = (heading && (heading.innerText || heading.textContent)) || el.innerText || el.textContent || el.value || '';
      var lines = String(raw).split(/\n/);
      for (var i = 0; i < lines.length; i++) {
        t = lines[i].replace(/\s+/g, ' ').trim();
        if (t) return t.slice(0, 60);
      }
      var img = el.querySelector && el.querySelector('img[alt]');
      if (img && img.getAttribute('alt')) return img.getAttribute('alt').trim().slice(0, 60);
    }
    if (el.id) return '#' + el.id;
    return fallback || el.tagName.toLowerCase();
  }

  function dataProps(el) {
    var out = {};
    var n = 0;
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      if (a.name.indexOf('data-ah-prop-') === 0) {
        out[a.name.slice(13)] = a.value;
        n++;
      }
    }
    return n ? out : undefined;
  }

  function onClick(e) {
    var el = e.target && e.target.closest ? e.target.closest(CLICKABLE) : null;
    if (!el || el.closest('[data-ah-ignore]')) return;
    var cat = el.getAttribute('data-ah-category') || undefined;
    if (el.tagName === 'A' && el.getAttribute('href')) {
      var url;
      try {
        url = new URL(el.getAttribute('href'), window.location.href);
      } catch (err) {
        return;
      }
      if (!/^https?:$/.test(url.protocol)) return;
      if (el.hasAttribute('download') || DOWNLOAD_RE.test(url.pathname)) {
        var file = url.pathname.split('/').pop() || url.pathname;
        enqueue({ type: 'download', name: file.slice(0, 120), path: currentPath(), category: cat, props: { extension: (file.split('.').pop() || '').toLowerCase() } });
        return;
      }
      var outbound = url.host !== window.location.host;
      // Cible du lien : domaine + chemin pour un lien sortant, chemin + ancre (#section) pour un lien interne.
      var target = outbound ? url.hostname + url.pathname.slice(0, 150) : url.pathname.slice(0, 150) + (url.hash || '').slice(0, 60);
      enqueue({
        type: 'link_click',
        name: label(el, target),
        path: currentPath(),
        category: cat,
        props: { outbound: outbound, target: target },
      });
      return;
    }
    enqueue({ type: 'click', name: label(el), path: currentPath(), category: cat, props: dataProps(el) });
  }

  function formName(f) {
    return (f.getAttribute('data-ah-form') || f.id || f.getAttribute('name') || (f.getAttribute('action') || '').split('?')[0] || 'formulaire').slice(0, 80);
  }

  function onFormStart(e) {
    var f = e.target && e.target.form;
    if (!f || !startedForms || startedForms.has(f) || f.closest('[data-ah-ignore]')) return;
    startedForms.add(f);
    enqueue({ type: 'form_start', name: formName(f), path: currentPath() });
  }

  function onSubmit(e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM' || f.closest('[data-ah-ignore]')) return;
    // Seul le nom du formulaire est envoyé : JAMAIS les valeurs saisies.
    enqueue({ type: 'form_submit', name: formName(f), path: currentPath() });
  }

  function onError(msg, source, line, col) {
    if (errorsThisPage >= 10) return;
    var m = String(msg || 'Erreur inconnue').slice(0, 200);
    if (seenErrors[m]) return;
    seenErrors[m] = 1;
    errorsThisPage++;
    var src = '';
    try {
      src = source ? new URL(source, window.location.href).pathname.slice(0, 150) : '';
    } catch (e) {
      src = '';
    }
    enqueue({ type: 'error', name: m, category: 'js', path: currentPath(), props: { source: src, line: line || null, col: col || null } });
  }

  function sendPerformance() {
    try {
      var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (!nav || !nav.loadEventEnd) return;
      enqueue({
        type: 'performance',
        name: 'page_load',
        path: currentPath(),
        value: Math.round(nav.loadEventEnd - nav.startTime),
        props: {
          ttfb: Math.round(nav.responseStart - nav.startTime),
          dom_interactive: Math.round(nav.domInteractive - nav.startTime),
          dom_content_loaded: Math.round(nav.domContentLoadedEventEnd - nav.startTime),
          transfer_kb: Math.round((nav.transferSize || 0) / 1024),
        },
      });
    } catch (e) {
      /* API non disponible */
    }
  }

  var lcp = 0;
  var cls = 0;
  var vitalsSent = false;
  function observeVitals() {
    if (!window.PerformanceObserver) return;
    try {
      new PerformanceObserver(function (list) {
        var entries = list.getEntries();
        var last = entries[entries.length - 1];
        if (last) lcp = Math.round(last.startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (en) {
          if (!en.hadRecentInput) cls += en.value;
        });
      }).observe({ type: 'layout-shift', buffered: true });
    } catch (e) {
      /* navigateur sans ces métriques */
    }
  }

  function onHidden() {
    if (!enabled) return;
    engagedMs += Date.now() - visibleSince;
    if (cfg.autoPerformance && !vitalsSent) {
      vitalsSent = true;
      if (lcp) enqueue({ type: 'performance', name: 'lcp', path: currentPath(), value: lcp });
      enqueue({ type: 'performance', name: 'cls', path: currentPath(), value: Math.round(cls * 1000) / 1000 });
    }
    if (cfg.trackEngagement && engagedMs > 1000) {
      enqueue({ type: 'engagement', name: 'page_leave', path: currentPath(), value: engagedMs });
      engagedMs = 0;
    }
    flush(true);
  }

  function patchHistory() {
    var fire = function () {
      setTimeout(function () {
        var p = currentPath();
        if (p !== lastPath) pageview(p);
      }, 0);
    };
    ['pushState', 'replaceState'].forEach(function (m) {
      var orig = history[m];
      if (!orig) return;
      history[m] = function () {
        var r = orig.apply(this, arguments);
        fire();
        return r;
      };
    });
    window.addEventListener('popstate', fire);
    window.addEventListener('hashchange', fire);
  }

  function installListeners() {
    if (listenersInstalled) return;
    listenersInstalled = true;
    if (cfg.autoClicks) document.addEventListener('click', onClick, true);
    if (cfg.autoForms) {
      document.addEventListener('focusin', onFormStart, true);
      document.addEventListener('submit', onSubmit, true);
    }
    if (cfg.autoErrors) {
      window.addEventListener('error', function (e) {
        if (e && e.message) onError(e.message, e.filename, e.lineno, e.colno);
      });
      window.addEventListener('unhandledrejection', function (e) {
        var r = e && e.reason;
        onError('Promesse rejetée : ' + (r && r.message ? r.message : String(r)).slice(0, 180));
      });
    }
    if (cfg.autoPerformance) {
      observeVitals();
      if (document.readyState === 'complete') setTimeout(sendPerformance, 0);
      else window.addEventListener('load', function () { setTimeout(sendPerformance, 0); });
    }
    if (cfg.spa) patchHistory();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') onHidden();
      else visibleSince = Date.now();
    });
    window.addEventListener('pagehide', onHidden);
    window.addEventListener('online', function () {
      nextTryAt = 0;
      flush();
    });
  }

  function start() {
    enabled = true;
    installListeners();
    if (cfg.autoPageviews && lastPath === null) pageview();
    var queued = pending;
    pending = [];
    queued.forEach(function (c) {
      if (c[0] === '_raw') enqueue(c[1]);
      else if (api[c[0]]) api[c[0]].apply(null, c[1]);
    });
    // Renvoie ce qui est resté en file lors d'une visite précédente (collecteur alors injoignable).
    if (loadQueue().length) schedule(1000);
  }

  function init(options) {
    if (cfg) return api;
    options = options || {};
    if (!options.key) {
      if (window.console) console.error('[AnalyticsHub] Clé publique manquante (option "key").');
      return api;
    }
    cfg = {
      key: options.key,
      endpoint: options.endpoint || 'http://127.0.0.1:8788/collect',
      autoPageviews: options.autoPageviews !== false,
      autoClicks: options.autoClicks !== false,
      autoForms: options.autoForms !== false,
      autoErrors: options.autoErrors !== false,
      autoPerformance: options.autoPerformance !== false,
      trackEngagement: options.trackEngagement !== false,
      spa: options.spa !== false,
      clickText: options.clickText !== false,
      requireConsent: Boolean(options.requireConsent),
      respectDoNotTrack: options.respectDoNotTrack !== false,
      persist: options.persist !== false,
      batchSize: Math.min(100, options.batchSize || 20),
      flushInterval: options.flushInterval || 4000,
      maxQueue: options.maxQueue || 500,
      maxAgeDays: Math.min(7, options.maxAgeDays || 7),
      debug: Boolean(options.debug),
    };
    var dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
    if (cfg.respectDoNotTrack && dnt) {
      log('Do Not Track / Global Privacy Control actif : aucune collecte.');
      return api;
    }
    if (cfg.requireConsent) {
      log('En attente du consentement (AnalyticsHub.consent(true)).');
      var replay = pending.filter(function (c) { return c[0] === 'consent'; });
      pending = pending.filter(function (c) { return c[0] !== 'consent'; });
      replay.forEach(function (c) { consent(c[1]); });
      return api;
    }
    persistAllowed = cfg.persist;
    start();
    return api;
  }

  // ---------------------------------------------------------------- aides pour les jeux (Three.js, Canvas…)
  var game = (function () {
    var frames = [];
    var lastFrame = 0;
    var windowStart = 0;
    var pings = [];
    var latencies = [];
    var interval = 10000;

    function report() {
      if (frames.length >= 10 && document.visibilityState !== 'hidden') {
        var total = frames.reduce(function (a, b) { return a + b; }, 0);
        var sorted = frames.slice().sort(function (a, b) { return a - b; });
        var fps = Math.round((frames.length / (total / 1000)) * 10) / 10;
        var p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
        enqueue({ type: 'game_metric', name: 'fps', value: fps, props: { samples: frames.length } });
        enqueue({ type: 'game_metric', name: 'frame_time_ms', value: Math.round(p95 * 10) / 10, props: { stat: 'p95' } });
      }
      [['ping_ms', pings], ['latency_ms', latencies]].forEach(function (m) {
        if (!m[1].length) return;
        var avg = m[1].reduce(function (a, b) { return a + b; }, 0) / m[1].length;
        enqueue({ type: 'game_metric', name: m[0], value: Math.round(avg * 10) / 10, props: { samples: m[1].length } });
        m[1].length = 0;
      });
      frames = [];
    }

    return {
      /** À appeler une fois par image dans la boucle de rendu (ex. renderer.setAnimationLoop). */
      frame: function (now) {
        if (!enabled) return;
        now = typeof now === 'number' ? now : performance.now();
        if (lastFrame) {
          var dt = now - lastFrame;
          if (dt > 0 && dt < 1000) frames.push(dt); // ignore les pauses (onglet masqué)
        }
        lastFrame = now;
        if (!windowStart) windowStart = now;
        if (now - windowStart >= interval) {
          windowStart = now;
          report();
        }
      },
      setReportInterval: function (ms) {
        interval = Math.max(2000, ms);
      },
      ping: function (ms) {
        if (typeof ms === 'number' && ms >= 0) pings.push(ms);
      },
      latency: function (ms) {
        if (typeof ms === 'number' && ms >= 0) latencies.push(ms);
      },
      scene: function (name, props) {
        screen(name, props);
      },
      level: function (name, status, props) {
        var map = { start: 'level_start', complete: 'level_complete', fail: 'level_failed' };
        var p = cleanProps(props) || {};
        p.level = String(name).slice(0, 60);
        enqueue({ type: 'custom', name: map[status] || 'level_' + status, category: 'gameplay', props: p, value: props && typeof props.score === 'number' ? props.score : undefined });
      },
      disconnect: function (reason) {
        enqueue({ type: 'error', name: 'disconnect', category: 'network', props: { reason: String(reason || '').slice(0, 100) } });
      },
      connectionError: function (message) {
        enqueue({ type: 'error', name: String(message || 'connection_error').slice(0, 200), category: 'network' });
      },
      flushMetrics: report,
    };
  })();

  var api = {
    __loaded: true,
    version: VERSION,
    init: init,
    track: function (name, props, opts) {
      if (!cfg) return void pending.push(['track', [name, props, opts]]);
      track(name, props, opts);
    },
    pageview: function (path) {
      if (!cfg) return void pending.push(['pageview', [path]]);
      pageview(path);
    },
    screen: screen,
    identify: function (id) {
      if (!cfg) return void pending.push(['identify', [id]]);
      identify(id);
    },
    consent: consent,
    flush: function () {
      nextTryAt = 0;
      flush();
    },
    error: function (message, props) {
      enqueue({ type: 'error', name: String(message).slice(0, 200), category: 'app', path: currentPath(), props: cleanProps(props) });
    },
    metric: function (name, value, props) {
      enqueue({ type: 'game_metric', name: String(name).slice(0, 60), value: value, props: cleanProps(props) });
    },
    game: game,
    /** Nombre d'événements en attente d'envoi (utile pour le diagnostic). */
    queueSize: function () {
      return cfg ? loadQueue().length : 0;
    },
  };

  window.AnalyticsHub = api;

  // Initialisation automatique depuis la balise <script data-key="pk_...">.
  var script = document.currentScript;
  if (script && script.getAttribute('data-key')) {
    var src = script.getAttribute('src') || '';
    var endpoint = script.getAttribute('data-endpoint');
    if (!endpoint && src) {
      try {
        endpoint = new URL(src, window.location.href).origin + '/collect';
      } catch (e) {
        endpoint = undefined;
      }
    }
    var flag = function (name, def) {
      var v = script.getAttribute(name);
      return v === null ? def : v !== 'false';
    };
    init({
      key: script.getAttribute('data-key'),
      endpoint: endpoint,
      autoPageviews: flag('data-auto-pageviews', true),
      autoClicks: flag('data-auto-clicks', true),
      autoForms: flag('data-auto-forms', true),
      spa: flag('data-spa', true),
      requireConsent: flag('data-require-consent', false),
      debug: flag('data-debug', false),
    });
  }
})(window, document);
