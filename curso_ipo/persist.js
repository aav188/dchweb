/* Sesión simulada (prototipo sin backend): usuario activo y progreso POR USUARIO.
   - ipo_session  → usuario activo {uid, name, email, guest, since}
   - ipo_users    → cuentas que han iniciado sesión en este navegador
   - ipo_u:<uid>:<clave> → espacio de claves de cada usuario (copia de sus claves ipo_*)
   Las claves "vivas" (ipo_visited, ipo_last_page, ipo_modules_completed...) contienen siempre los datos del
   usuario activo, así los scripts propios de cada página siguen funcionando igual. Al cambiar de usuario se
   guardan en el espacio del usuario saliente y se cargan las del entrante. Cualquier clave nueva ipo_*
   (p. ej. resultados de tests) pasa a ser por usuario automáticamente, salvo las globales de GLOBAL. */
(function () {
  var K_SESSION = 'ipo_session', K_USERS = 'ipo_users', NS = 'ipo_u:', GUEST = 'invitado';
  var GLOBAL = { ipo_theme: 1, ipo_session: 1, ipo_users: 1, ipo_scroll: 1, ipo_page_titles: 1 };
  function ls() { try { return window.localStorage; } catch (e) { return null; } }
  function rj(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function wj(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function parse(v, d) { try { return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function isUserKey(k) { return !!k && k.indexOf('ipo_') === 0 && k.indexOf(NS) !== 0 && !GLOBAL[k]; }
  function liveKeys() { var s = ls(), o = []; if (!s) return o; for (var i = 0; i < s.length; i++) { var k = s.key(i); if (isUserKey(k)) o.push(k); } return o; }
  function nsKeys(uid) { var s = ls(), o = [], p = NS + uid + ':'; if (!s) return o; for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && k.indexOf(p) === 0) o.push(k.slice(p.length)); } return o; }
  function nsGet(uid, k) { try { return localStorage.getItem(NS + uid + ':' + k); } catch (e) { return null; } }
  function nsSet(uid, k, v) { try { if (v == null) localStorage.removeItem(NS + uid + ':' + k); else localStorage.setItem(NS + uid + ':' + k, v); } catch (e) {} }

  // claves vivas → espacio del usuario (refleja también los borrados, p. ej. «Reiniciar progreso»)
  function save(uid) {
    if (!ls()) return;
    var live = liveKeys();
    nsKeys(uid).forEach(function (k) { if (live.indexOf(k) === -1) nsSet(uid, k, null); });
    live.forEach(function (k) { nsSet(uid, k, localStorage.getItem(k)); });
  }
  // espacio del usuario → claves vivas
  function load(uid) {
    if (!ls()) return;
    liveKeys().forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    nsKeys(uid).forEach(function (k) { try { localStorage.setItem(k, nsGet(uid, k)); } catch (e) {} });
  }
  function clearNs(uid) { nsKeys(uid).forEach(function (k) { nsSet(uid, k, null); }); }

  // añade el progreso de un usuario al de otro (unión de páginas y módulos; el resto de claves, solo si faltan)
  function merge(from, to) {
    var vf = parse(nsGet(from, 'ipo_visited'), {}), vt = parse(nsGet(to, 'ipo_visited'), {});
    Object.keys(vf).forEach(function (p) { vt[p] = Math.max(vt[p] || 0, vf[p] || 0); });
    nsSet(to, 'ipo_visited', JSON.stringify(vt));
    var mf = parse(nsGet(from, 'ipo_modules_completed'), []), mt = parse(nsGet(to, 'ipo_modules_completed'), []);
    mf.forEach(function (m) { if (mt.indexOf(m) === -1) mt.push(m); });
    if (mt.length) nsSet(to, 'ipo_modules_completed', JSON.stringify(mt));
    var lf = parse(nsGet(from, 'ipo_last_page'), null), lt = parse(nsGet(to, 'ipo_last_page'), null);
    if (lf && (!lt || (vf[lf] || 0) > (vt[lt] || 0))) nsSet(to, 'ipo_last_page', JSON.stringify(lf));
    nsKeys(from).forEach(function (k) {
      if (['ipo_visited', 'ipo_modules_completed', 'ipo_last_page', 'ipo_user_progress'].indexOf(k) === -1 && nsGet(to, k) == null) nsSet(to, k, nsGet(from, k));
    });
  }

  function guestSession() { return { uid: GUEST, name: 'Invitado', guest: true, since: Date.now() }; }
  function session() { return rj(K_SESSION, null) || guestSession(); }
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  // progreso guardado de un usuario, sin cargarlo
  function stats(uid) {
    var v = parse(nsGet(uid, 'ipo_visited'), {}), pages = window.IPO_PAGES || [];
    var n = pages.length ? pages.filter(function (p) { return v[p]; }).length : Object.keys(v).length;
    var mods = parse(nsGet(uid, 'ipo_modules_completed'), []);
    return { pages: n, total: pages.length, percent: pages.length ? Math.round(n / pages.length * 100) : 0, modules: mods.length, empty: !n && !mods.length };
  }
  function toast(msg) { try { sessionStorage.setItem('ipo_toast', msg); } catch (e) {} }

  // 1.ª vez con la sesión simulada: el progreso anónimo que ya hubiera pasa a ser el del invitado
  if (!rj(K_SESSION, null)) { wj(K_SESSION, guestSession()); save(GUEST); }

  window.IPO = {
    GUEST: GUEST,
    session: session,
    isGuest: function () { return !!session().guest; },
    initials: initials,
    users: function () { return rj(K_USERS, {}); },
    stats: stats,
    save: function () { save(session().uid); },
    // cambia a la cuenta acct = {uid, name, email}; importGuest: añade a la cuenta el progreso de invitado
    login: function (acct, importGuest) {
      var cur = session(); save(cur.uid);
      if (importGuest && acct.uid !== GUEST) { merge(GUEST, acct.uid); clearNs(GUEST); }
      load(acct.uid);
      var users = rj(K_USERS, {}); users[acct.uid] = { name: acct.name, email: acct.email, last: Date.now() }; wj(K_USERS, users);
      wj(K_SESSION, { uid: acct.uid, name: acct.name, email: acct.email, guest: false, since: Date.now() });
      toast(importGuest ? 'Sesión iniciada. Hemos añadido a tu cuenta el progreso que tenías como invitado.' : 'Sesión iniciada como ' + acct.name + '.');
    },
    logout: function () {
      var cur = session(); save(cur.uid);
      load(GUEST);
      wj(K_SESSION, guestSession());
      toast('Has cerrado sesión. Tu progreso queda guardado en tu cuenta.');
      try { sessionStorage.removeItem('ipo_guest_notice_closed'); } catch (e) {}
    }
  };
  // al salir de la página, las claves vivas se copian al espacio del usuario (recoge lo que cambien los scripts de cada página)
  window.addEventListener('pagehide', function () { window.IPO.save(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') window.IPO.save(); });
})();

/* Persistencia del curso IPO (localStorage): páginas visitadas, progreso global,
   y última página. Compartido por todas las pantallas. */
(function () {
  var PAGES = ["accesibilidad-01-interfaces.html", "accesibilidad-01-practica.html", "accesibilidad-02-necesidad-general.html", "accesibilidad-02-practica.html", "accesibilidad-03-internet.html", "accesibilidad-03-practica.html", "accesibilidad-04-motivos.html", "accesibilidad-04-practica.html", "accesibilidad.html", "accesibilidad-practica.html", "modulo-2-01-practica.html", "modulo-2-02-percepcion.html", "modulo-2-02-practica.html", "modulo-2-03-memoria.html", "modulo-2-03-practica.html", "modulo-2.html", "modulo-3-02-1-normativa.html", "modulo-3-02-1-practica.html", "modulo-3-02-2-contextual.html", "modulo-3-02-2-practica.html", "modulo-3-02-3-enfoques.html", "modulo-3-02-3-practica.html", "modulo-3-02-teoria.html", "modulo-3-02-practica.html", "modulo-3-03-modelo-mpiua.html", "modulo-3-03-practica.html", "modulo-3-fase-diseno-01-objetivos.html", "modulo-3-fase-diseno-01-practica.html", "modulo-3-fase-diseno-02-factores-humanos.html", "modulo-3-fase-diseno-02-practica.html", "modulo-3-fase-diseno-03-modelo-mental.html", "modulo-3-fase-diseno-03-practica.html", "modulo-3-fase-diseno.html", "modulo-3-fase-diseno-practica.html", "modulo-3-fase-implementacion.html", "modulo-3-fase-implementacion-practica.html", "modulo-3-fase-lanzamiento.html", "modulo-3-fase-lanzamiento-practica.html", "modulo-3.html", "modulo-3-01-practica.html", "pilares.html", "pilares-practica.html", "usabilidad-01-definicion.html", "usabilidad-01-practica.html", "usabilidad-02-importancia.html", "usabilidad-02-practica.html", "usabilidad-03-beneficios.html", "usabilidad-03-practica.html", "usabilidad-04-atributos.html", "usabilidad-04-practica.html", "usabilidad-05-calidad-software.html", "usabilidad-05-practica.html", "usabilidad-06-practica.html", "usabilidad-06-usabilidad-web.html", "usabilidad.html", "usabilidad-practica.html", "ux-practica.html", "ux.html", "modulo-4-01-introduccion-etnografico.html", "modulo-4-01-practica.html", "modulo-4-02-stakeholders-usuarios.html", "modulo-4-02-practica.html", "modulo-4-03-objetos-objetivos.html", "modulo-4-03-practica.html", "modulo-4-04-plataforma-reflexion.html", "modulo-4-04-practica.html", "modulo-4.html", "modulo-5-01-introduccion-prototipo.html", "modulo-5-01-practica.html", "modulo-5-02-fidelidad-dimensiones.html", "modulo-5-02-practica.html", "modulo-5-03-contextual-tecnicas.html", "modulo-5-03-practica.html", "modulo-5-04-alternativas.html", "modulo-5-04-practica.html", "modulo-5.html", "modulo-6-01-introduccion-objetivos.html", "modulo-6-01-practica.html", "modulo-6-02-lugar-clasificacion.html", "modulo-6-02-practica.html", "modulo-6-03-plan-metodos.html", "modulo-6-03-practica.html", "modulo-6-04-metricas-accesibilidad.html", "modulo-6-04-practica.html", "modulo-6-05-documentar.html", "modulo-6-05-practica.html", "modulo-6.html", "pilares-apartados-practica.html", "usabilidad-apartados-practica.html", "usabilidad-01-definicion-apartados-practica.html", "usabilidad-02-importancia-apartados-practica.html", "usabilidad-03-beneficios-apartados-practica.html", "usabilidad-04-atributos-apartados-practica.html", "usabilidad-05-calidad-software-apartados-practica.html", "usabilidad-06-usabilidad-web-apartados-practica.html", "ux-apartados-practica.html", "accesibilidad-apartados-practica.html", "accesibilidad-01-interfaces-apartados-practica.html", "accesibilidad-02-necesidad-general-apartados-practica.html", "accesibilidad-03-internet-apartados-practica.html", "accesibilidad-04-motivos-apartados-practica.html", "modulo-2-apartados-practica.html", "modulo-2-02-percepcion-apartados-practica.html", "modulo-2-03-memoria-apartados-practica.html", "modulo-3-apartados-practica.html", "modulo-3-02-teoria-apartados-practica.html", "modulo-3-02-1-normativa-apartados-practica.html", "modulo-3-02-2-contextual-apartados-practica.html", "modulo-3-02-3-enfoques-apartados-practica.html", "modulo-3-03-modelo-mpiua-apartados-practica.html", "modulo-3-fase-diseno-apartados-practica.html", "modulo-3-fase-diseno-01-objetivos-apartados-practica.html", "modulo-3-fase-diseno-02-factores-humanos-apartados-practica.html", "modulo-3-fase-diseno-03-modelo-mental-apartados-practica.html", "modulo-3-fase-implementacion-apartados-practica.html", "modulo-3-fase-lanzamiento-apartados-practica.html"];           // páginas que cuentan para el progreso (sin la home)
  var K_VISITED = 'ipo_visited', K_LAST = 'ipo_last_page', K_SCROLL = 'ipo_scroll', K_PROG = 'ipo_user_progress';
  window.IPO_PAGES = PAGES;

  function read(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }


  // 0) la cabecera fija nunca debe tapar el contenido: si es más alta que el relleno superior del <main>, se amplía
  function fixTopPadding() {
    var h = document.querySelector('body > header'), m = document.querySelector('main');
    if (!h || !m || getComputedStyle(h).position !== 'fixed') return;
    var hh = h.getBoundingClientRect().height, cur = parseFloat(getComputedStyle(m).paddingTop) || 0;
    if (cur < hh) m.style.paddingTop = Math.ceil(hh) + 'px';
  }
  window.addEventListener('load', fixTopPadding);
  window.addEventListener('resize', fixTopPadding);
  fixTopPadding();
  var page = (location.pathname.split('/').pop() || 'index.html');

  function percent() {
    var v = read(K_VISITED, {});
    var n = PAGES.filter(function (p) { return v[p]; }).length;
    return Math.round(n / PAGES.length * 100);
  }
  function paintProgress() {
    var p = percent();
    try { localStorage.setItem(K_PROG, String(p)); } catch (e) {}
    var el = document.getElementById('global-progress-value');
    if (el) el.textContent = p + '%';
  }

  // 1) registrar visita (la home no cuenta como lección, pero sí como "última")
  var visited = read(K_VISITED, {});
  if (PAGES.indexOf(page) !== -1) {
    visited[page] = Date.now(); write(K_VISITED, visited);
    // título legible de la página (para «Mi progreso»): el primer <h1>
    var h1 = document.querySelector('main h1, h1'), titles = read('ipo_page_titles', {});
    if (h1 && h1.textContent.trim()) { titles[page] = h1.textContent.replace(/\s+/g, ' ').trim().slice(0, 90); write('ipo_page_titles', titles); }
  }
  if (PAGES.indexOf(page) !== -1) write(K_LAST, page);   // login y «Mi progreso» no cuentan como última página
  paintProgress();
  if (window.IPO) window.IPO.save();

  // 2) el scroll NO se guarda: cada página se abre siempre arriba del todo
  try { localStorage.removeItem(K_SCROLL); } catch (e) {}          // borra posiciones guardadas antes
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  if (!location.hash) window.addEventListener('load', function () { window.scrollTo(0, 0); });

  // 3) marca ✓ en los enlaces a páginas ya visitadas (solo en las listas de lecciones)
  document.querySelectorAll('a[href$=".html"]').forEach(function (a) {
    var h = a.getAttribute('href');
    if (visited[h] && /^\s*0\d\b|^\s*3\.2\.\d/.test(a.textContent)) {
      a.setAttribute('title', 'Visitada');
      a.style.setProperty('box-shadow', 'inset 3px 0 0 #C8102A');
    }
  });

  // 4) home: botón "Continuar donde lo dejaste" y reinicio del progreso
  if (page === 'index.html') {
    var last = read(K_LAST, null);
    if (last && PAGES.indexOf(last) !== -1) {
      var b = document.createElement('a');
      b.href = last;
      b.textContent = 'Continuar donde lo dejaste →';
      b.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:9999;background:#C8102A;color:#fff;' +
        'padding:10px 16px;border-radius:9999px;font:600 14px Inter,system-ui,sans-serif;text-decoration:none;' +
        'box-shadow:0 4px 14px rgba(0,0,0,.25)';
      document.body.appendChild(b);
    }
    var reset = document.getElementById('btn-reset-progress');
    if (reset) reset.addEventListener('click', function () {
      if (!window.confirm('¿Seguro que quieres reiniciar todo tu progreso en el curso? Esta acción no se puede deshacer.')) return;
      [K_VISITED, K_LAST, K_SCROLL, 'ipo_modules_completed', 'ipo_quiz_scores'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
      visited = {}; paintProgress();
      if (window.IPO) window.IPO.save();
      var c = document.querySelector('a[href][style*="Continuar"]'); if (c) c.remove();
      if (b && b.parentNode) b.remove();
      window.dispatchEvent(new CustomEvent('ipo:progress-reset'));
    });
  }
})();

/* Accesibilidad compartida por todas las pantallas:
   1) enlace "Saltar al contenido", 2) foco de teclado siempre visible,
   3) botón de menú cuando la barra de navegación se oculta (pantallas estrechas / zoom alto). */
(function () {
  function init() {
    var css = document.createElement('style');
    css.id = 'ipo-a11y';
    css.textContent =
      'html{scroll-padding-top:176px}' +
      '.ipo-skip{position:fixed;left:8px;top:-100px;z-index:10000;background:#C8102A;color:#fff;padding:12px 20px;border-radius:8px;font:600 15px Inter,system-ui,sans-serif;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.3)}' +
      '.ipo-skip:focus{top:8px;outline:3px solid #fff;outline-offset:2px}' +
      'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:3px solid #C8102A !important;outline-offset:3px !important;box-shadow:0 0 0 6px #fff !important;border-radius:6px}' +
      'main:focus{outline:none}' +
      '.ipo-top .ipo-burger{display:none}' +
      '@media(max-width:1279.98px){' +
        '.ipo-top{position:relative}' +
        '.ipo-top .ipo-burger{display:flex}' +
        '.ipo-top .ipo-nav.ipo-open{display:flex;flex-direction:column;align-items:stretch;gap:0;position:absolute;left:0;right:0;top:calc(100% + 4px);background:#fff;border:1px solid #E8DCC9;border-radius:16px;box-shadow:0 12px 32px -4px rgba(0,0,0,.18);padding:8px;z-index:200;max-height:70vh;overflow-y:auto}' +
        '.ipo-top .ipo-nav.ipo-open>a,.ipo-top .ipo-nav.ipo-open .ipo-ddb{padding:12px 8px;font-size:15px}' +
        '.ipo-top .ipo-nav.ipo-open .ipo-dd{display:block;align-self:auto}' +
        '.ipo-top .ipo-nav.ipo-open .ipo-ddb svg{display:none}' +
        '.ipo-top .ipo-nav.ipo-open .ipo-menu{display:block;position:static;width:auto;border:0;box-shadow:none;padding:0 0 0 12px}' +
        '.ipo-top .ipo-nav.ipo-open .ipo-ml{max-height:none;overflow:visible}' +
      '}' +
      '@media(max-width:767px){.ipo-top .ipo-ic,.ipo-top .ipo-burger,.ipo-top .ipo-av-btn{width:40px;height:40px}.ipo-top .ipo-btn{height:40px}.ipo-top a.ipo-login{height:40px}}' +
      '@media(max-width:520px){.ipo-top{gap:8px}.ipo-top .ipo-right{gap:8px}.ipo-top .ipo-av:not(.ipo-av-btn){display:none}.ipo-top a.ipo-login{width:40px}}' +
      '@media(max-width:420px){.ipo-top .ipo-bt{display:none}.ipo-top .ipo-brand{gap:0}}';
    document.head.appendChild(css);

    // 1) saltar al contenido
    var target = document.querySelector('main') || document.querySelector('h1');
    if (target) {
      if (!target.id) target.id = 'contenido-principal';
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      var skip = document.createElement('a');
      skip.className = 'ipo-skip';
      skip.href = '#' + target.id;
      skip.textContent = 'Saltar al contenido';
      skip.addEventListener('click', function (e) { e.preventDefault(); target.focus(); target.scrollIntoView(); });
      document.body.insertBefore(skip, document.body.firstChild);
    }

    // 3) botón de menú
    var nav = document.querySelector('.ipo-top .ipo-nav'), right = document.querySelector('.ipo-top .ipo-right');
    if (nav && right) {
      if (!nav.id) nav.id = 'ipo-nav-principal';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ipo-ic ipo-burger';
      b.setAttribute('aria-label', 'Abrir menú de navegación');
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', nav.id);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"></path></svg>';
      right.insertBefore(b, right.firstChild);
      var set = function (open) {
        nav.classList.toggle('ipo-open', open);
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
        b.setAttribute('aria-label', open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
      };
      b.addEventListener('click', function () { set(!nav.classList.contains('ipo-open')); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('ipo-open')) { set(false); b.focus(); }
      });
      document.addEventListener('click', function (e) {
        if (nav.classList.contains('ipo-open') && !nav.contains(e.target) && !b.contains(e.target)) set(false);
      });
      window.addEventListener('resize', function () { if (window.innerWidth >= 1280) set(false); });
    }

    // 4) menús deshabilitados, cierre con Escape del desplegable y separadores decorativos
    document.addEventListener('click', function (e) {
      var dis = e.target.closest && e.target.closest('a.ipo-mi.off[aria-disabled="true"]');
      if (dis) e.preventDefault();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.activeElement && document.activeElement.closest) {
        var dd = document.activeElement.closest('.ipo-dd');
        if (dd) { document.activeElement.blur(); }
      }
    });
    [].forEach.call(document.querySelectorAll('span'), function (sp) {
      var t = (sp.textContent || '').trim();
      if ((t === '/' || t === '•') && !sp.hasAttribute('aria-hidden') && !sp.children.length) {
        sp.setAttribute('aria-hidden', 'true');
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Modo noche: botón de la luna en todas las pantallas. Guarda la preferencia (ipo_theme) y carga dark.css. */
(function () {
  var KEY = 'ipo_theme', root = document.documentElement;
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"></path></svg>';
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>';
  if (!document.querySelector('link[href^="dark.css"]')) {
    var link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = 'dark.css?v=3';
    document.head.appendChild(link);
  }
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function paint() {
    var dark = root.classList.contains('dark');
    var b = document.getElementById('theme-toggle-btn');
    if (!b) return;
    b.innerHTML = dark ? SUN : MOON;
    b.setAttribute('aria-pressed', dark ? 'true' : 'false');
    b.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo noche');
    b.setAttribute('title', dark ? 'Modo claro' : 'Modo noche');
  }
  if (saved() === 'dark') root.classList.add('dark');
  // captura: sustituye el manejador antiguo que tenían algunas páginas, para que no se invierta dos veces
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#theme-toggle-btn');
    if (!b) return;
    e.stopImmediatePropagation(); e.preventDefault();
    var dark = root.classList.toggle('dark');
    try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch (err) {}
    paint();
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
})();

/* Barra de tarjetas de unidad (nav.ipo-units, igual en todos los módulos):
   - centra la unidad actual (aria-current="page") sin mover la página en vertical;
   - flechas anterior/siguiente: solo se muestran si hay más tarjetas de las que caben;
     se marcan aria-disabled al llegar a un extremo (no pierden el foco);
   - teclado: ←/→/Inicio/Fin mueven el foco entre tarjetas; el navegador desplaza la fila al enfocar;
   - degradado en el borde que tiene más tarjetas ocultas. */
(function () {
  var reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function setup(nav) {
    if (nav.getAttribute('data-ipo-ready')) return;
    nav.setAttribute('data-ipo-ready', '1');
    var track = nav.querySelector('.ipo-units-track');
    if (!track) return;
    var ctrl = nav.querySelector('.ipo-units-ctrl');
    var prev = nav.querySelector('.ipo-units-btn[data-dir="-1"]');
    var next = nav.querySelector('.ipo-units-btn[data-dir="1"]');
    var links = [].slice.call(track.querySelectorAll('a[href]'));

    function update() {
      var max = track.scrollWidth - track.clientWidth;
      var ovf = max > 2;
      var l = ovf && track.scrollLeft > 2, r = ovf && track.scrollLeft < max - 2;
      if (ctrl) ctrl.hidden = !ovf;
      nav.classList.toggle('ipo-can-l', l);
      nav.classList.toggle('ipo-can-r', r);
      if (prev) prev.setAttribute('aria-disabled', l ? 'false' : 'true');
      if (next) next.setAttribute('aria-disabled', r ? 'false' : 'true');
    }
    function center() {
      var cur = track.querySelector('[aria-current="page"]');
      if (cur) {
        var item = cur.closest('li') || cur;
        var prevBehavior = track.style.scrollBehavior;
        track.style.scrollBehavior = 'auto';
        track.scrollLeft = Math.max(0, item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2);
        track.style.scrollBehavior = prevBehavior;
      }
      update();
    }
    [prev, next].forEach(function (b) {
      if (!b) return;
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-disabled') === 'true') return;
        var dir = +b.getAttribute('data-dir');
        track.scrollBy({ left: dir * Math.max(track.clientWidth * 0.8, 200), behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    track.addEventListener('keydown', function (e) {
      var i = links.indexOf(document.activeElement);
      if (i === -1) return;
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? links.length - 1 : null;
      if (j === null) return;
      e.preventDefault();
      links[Math.max(0, Math.min(links.length - 1, j))].focus();
    });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    center();
    window.addEventListener('load', center);
  }

  function go() { [].forEach.call(document.querySelectorAll('nav.ipo-units'), setup); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* Barra de desplazamiento horizontal visible en las tarjetas de unidades */
(function(){try{var st=document.createElement('style');st.textContent='.ipo-hscroll{scrollbar-width:thin;scrollbar-color:#F0122D rgba(128,128,128,.25)}.ipo-hscroll::-webkit-scrollbar{height:10px}.ipo-hscroll::-webkit-scrollbar-track{background:rgba(128,128,128,.25);border-radius:6px}.ipo-hscroll::-webkit-scrollbar-thumb{background:#F0122D;border-radius:6px}';document.head.appendChild(st);}catch(e){}})();

/* Cuenta en la cabecera (sustituye el avatar estático .ipo-av), aviso del modo invitado y avisos breves.
   - Con sesión: botón con iniciales → menú con nombre, «Mi progreso» y «Cerrar sesión».
   - Invitado: botón «Iniciar sesión» y un aviso descartable de que el progreso solo se guarda en este navegador. */
(function () {
  if (!window.IPO) return;
  var page = (location.pathname.split('/').pop() || 'index.html');
  var ICON_LOGIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4"></path><path d="M10 17l5-5-5-5"></path><path d="M15 12H3"></path></svg>';
  var ICON_CHART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"></path></svg>';
  var ICON_OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path></svg>';
  var ICON_INFO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function loginHref() { return 'login.html' + (page !== 'login.html' ? '?next=' + encodeURIComponent(page + (location.hash || '')) : ''); }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }

  function css() {
    if (document.getElementById('ipo-acct-css')) return;
    var st = document.createElement('style');
    st.id = 'ipo-acct-css';
    st.textContent =
      '.ipo-acct{position:relative;display:flex;align-items:center;flex:none}' +
      '.ipo-top .ipo-av-btn{border:0;padding:0;cursor:pointer;font:700 13px/1 Inter,system-ui,sans-serif;letter-spacing:.02em;color:#fff;transition:box-shadow .15s}' +
      '.ipo-top .ipo-av-btn:hover,.ipo-top .ipo-av-btn[aria-expanded="true"]{box-shadow:0 0 0 3px rgba(200,16,42,.25)}' +
      '.ipo-top a.ipo-login{display:flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:9999px;background:#C8102A;color:#fff;font:600 13px Inter,system-ui,sans-serif;white-space:nowrap}' +
      '.ipo-top a.ipo-login:hover{background:#9E0C20}' +
      '.ipo-top .ipo-login svg{width:16px;height:16px}' +
      '.ipo-acct-menu{position:absolute;right:0;top:calc(100% + 10px);width:288px;background:#fff;border:1px solid #E8DCC9;border-radius:16px;box-shadow:0 12px 32px -4px rgba(0,0,0,.18);padding:8px;z-index:300;font-family:Inter,system-ui,sans-serif;text-align:left}' +
      '.ipo-acct-menu[hidden]{display:none}' +
      '.ipo-acct-h{display:flex;align-items:center;gap:12px;padding:8px 8px 12px;margin-bottom:6px;border-bottom:1px solid #EEE3D2}' +
      '.ipo-acct-h .ipo-av{width:40px;height:40px;flex:none;font:700 15px/1 Inter,system-ui,sans-serif}' +
      '.ipo-acct-h b{display:block;font-size:15px;font-weight:600;color:#5C3317;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.ipo-acct-h small{display:block;font-size:12px;color:#73665A;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}' +
      '.ipo-acct-h>div{min-width:0}' +
      '.ipo-top .ipo-acct-it{display:flex;align-items:center;gap:10px;width:100%;padding:10px 8px;border:0;border-radius:10px;background:none;font:500 14px Inter,system-ui,sans-serif;color:#5C3317;cursor:pointer;text-align:left}' +
      '.ipo-top .ipo-acct-it:hover,.ipo-top .ipo-acct-it:focus-visible{background:#F3E9DA}' +
      '.ipo-acct-it em{margin-left:auto;font-style:normal;font-size:12px;font-weight:700;color:#C8102A;background:#FDE0E4;padding:2px 8px;border-radius:9999px}' +
      '.ipo-top .ipo-acct-it.out{color:#ba1a1a}' +
      '.ipo-acct-note{margin:6px 8px 4px;padding-top:8px;border-top:1px solid #EEE3D2;font-size:11px;line-height:1.4;color:#73665A}' +
      '.ipo-guest{position:fixed;right:16px;bottom:16px;z-index:9998;width:min(368px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#5C3317;border:1px solid #D9CCB8;border-radius:14px;box-shadow:0 12px 32px -6px rgba(0,0,0,.18);padding:12px 38px 12px 14px;font:400 14px/1.45 Inter,system-ui,sans-serif;display:flex;gap:10px}' +
      '.ipo-guest svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '.ipo-guest>svg{width:20px;height:20px;flex:none;margin-top:1px;color:#C8102A}' +
      '.ipo-guest h2{margin:0 0 2px;font-size:14px;font-weight:700;line-height:1.3}' +
      '.ipo-guest p{margin:0;color:#4A3F35;font-size:13px}' +
      '.ipo-guest-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}' +
      '.ipo-guest-a a,.ipo-guest-a button{font:600 13px Inter,system-ui,sans-serif;border-radius:9999px;padding:7px 14px;cursor:pointer;text-decoration:none;border:1px solid transparent}' +
      '.ipo-guest-a a{background:#C8102A;color:#fff}.ipo-guest-a a:hover{background:#9E0C20}' +
      '.ipo-guest-a button{background:transparent;color:#C8102A;border-color:#D9CCB8}.ipo-guest-a button:hover{background:#F8F0E3}' +
      '.ipo-guest-x{position:absolute;top:6px;right:6px;width:36px;height:36px;border:0;border-radius:8px;background:none;color:#73665A;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}' +
      '.ipo-guest-x:hover{background:#F8F0E3}' +
      '.ipo-guest-x svg{width:16px;height:16px}' +
      '.ipo-toast{position:fixed;left:50%;top:80px;transform:translateX(-50%);z-index:10001;background:#5C3317;color:#fff;padding:10px 18px;border-radius:9999px;font:500 14px Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.25);max-width:calc(100vw - 32px);text-align:center;transition:opacity .3s}' +
      '@media(max-width:640px){.ipo-guest{right:12px;left:12px;width:auto;bottom:12px;padding:10px 36px 10px 12px}.ipo-guest.ipo-guest-lift{bottom:68px}}' +
      '@media(max-width:520px){.ipo-top .ipo-login span{display:none}.ipo-top a.ipo-login{width:32px;padding:0;justify-content:center}}' +
      'html.dark .ipo-acct-menu{background:#231E1B;border-color:#4A413A;box-shadow:0 12px 32px -4px rgba(0,0,0,.6)}' +
      'html.dark .ipo-acct-h,html.dark .ipo-acct-note{border-color:#4A413A}' +
      'html.dark .ipo-acct-h b,html.dark .ipo-top .ipo-acct-it{color:#EBE9E7}' +
      'html.dark .ipo-acct-h small,html.dark .ipo-acct-note{color:#AEA39C}' +
      'html.dark .ipo-top .ipo-acct-it:hover,html.dark .ipo-top .ipo-acct-it:focus-visible{background:#322C27}' +
      'html.dark .ipo-acct-it em{background:#3A1218;color:#FF8A98}' +
      'html.dark .ipo-top .ipo-acct-it.out{color:#ffb4ab}' +
      'html.dark .ipo-top .ipo-av,html.dark .ipo-top a.ipo-login,html.dark .ipo-guest-a a{background:#FF8A98;color:#3A0008}' +
      'html.dark .ipo-guest{background:#231E1B;color:#EBE9E7;border-color:#4A413A}' +
      'html.dark .ipo-guest>svg{color:#FF8A98}html.dark .ipo-guest p{color:#C9C1BC}' +
      'html.dark .ipo-guest-a button{color:#FF8A98;border-color:#574B42}html.dark .ipo-guest-a button:hover,html.dark .ipo-guest-x:hover{background:#322C27}' +
      'html.dark .ipo-guest-x{color:#C9C1BC}' +
      'html.dark .ipo-toast{background:#EBE9E7;color:#5C3317}';
    document.head.appendChild(st);
  }

  function header() {
    var av = document.querySelector('.ipo-top .ipo-av');
    if (!av || av.closest('.ipo-acct')) return;
    var s = window.IPO.session();
    var wrap = document.createElement('div');
    wrap.className = 'ipo-acct';
    if (s.guest) {
      wrap.innerHTML = '<a class="ipo-login" href="' + esc(loginHref()) + '" title="Estás como invitado: inicia sesión para guardar tu progreso">' + ICON_LOGIN + '<span>Iniciar sesión</span></a>';
      av.parentNode.replaceChild(wrap, av);
      var prog = document.querySelector('.ipo-top .ipo-prog');
      if (prog) prog.title = 'Modo invitado: el progreso se guarda solo en este navegador';
      return;
    }
    var ini = window.IPO.initials(s.name), pct = (document.getElementById('global-progress-value') || {}).textContent || '';
    wrap.innerHTML =
      '<button type="button" class="ipo-av ipo-av-btn" id="ipo-acct-btn" aria-haspopup="true" aria-expanded="false" aria-controls="ipo-acct-menu" aria-label="Cuenta de ' + esc(s.name) + '" title="' + esc(s.name) + '">' + esc(ini) + '</button>' +
      '<div class="ipo-acct-menu" id="ipo-acct-menu" hidden>' +
        '<div class="ipo-acct-h"><span class="ipo-av" aria-hidden="true">' + esc(ini) + '</span><div><b>' + esc(s.name) + '</b><small>' + esc(s.email || '') + '</small></div></div>' +
        '<a class="ipo-acct-it" href="mi-progreso.html">' + ICON_CHART + 'Mi progreso' + (pct ? '<em>' + esc(pct) + '</em>' : '') + '</a>' +
        '<button type="button" class="ipo-acct-it out" id="ipo-logout">' + ICON_OUT + 'Cerrar sesión</button>' +
        '<p class="ipo-acct-note">Prototipo: la sesión se simula en este navegador.</p>' +
      '</div>';
    av.parentNode.replaceChild(wrap, av);
    var btn = wrap.querySelector('#ipo-acct-btn'), menu = wrap.querySelector('#ipo-acct-menu');
    function items() { return Array.prototype.slice.call(menu.querySelectorAll('.ipo-acct-it')); }
    function set(open, focusFirst) {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && focusFirst) items()[0].focus();
    }
    // abierto con teclado (Enter/Espacio → detail 0): el foco pasa a la primera opción
    btn.addEventListener('click', function (e) { set(menu.hidden, e.detail === 0); });
    btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); set(true, true); } });
    menu.addEventListener('keydown', function (e) {
      var it = items(), i = it.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); it[(i + 1) % it.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); it[(i - 1 + it.length) % it.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); it[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); it[it.length - 1].focus(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
    document.addEventListener('click', function (e) { if (!menu.hidden && !wrap.contains(e.target)) set(false); });
    wrap.addEventListener('focusout', function (e) { if (!menu.hidden && e.relatedTarget && !wrap.contains(e.relatedTarget)) set(false); });
    wrap.querySelector('#ipo-logout').addEventListener('click', function () { window.IPO.logout(); location.reload(); });
  }

  function guestNotice() {
    if (!window.IPO.isGuest() || page === 'login.html' || page === 'mi-progreso.html' || document.getElementById('lg-form') || ss('ipo_guest_notice_closed')) return;
    var box = document.createElement('section');
    box.className = 'ipo-guest' + (document.querySelector('a[style*="position:fixed"][style*="bottom"]') ? ' ipo-guest-lift' : '');
    box.setAttribute('aria-labelledby', 'ipo-guest-t');
    box.innerHTML = ICON_INFO +
      '<div><h2 id="ipo-guest-t">Estás navegando como invitado</h2>' +
      '<p>Puedes ver todo el curso, pero tu progreso solo se guarda en este navegador y podría perderse. Inicia sesión para guardarlo junto con los resultados de tus tests.</p>' +
      '<div class="ipo-guest-a"><a href="' + esc(loginHref()) + '">Iniciar sesión</a><button type="button" data-close>Seguir como invitado</button></div></div>' +
      '<button type="button" class="ipo-guest-x" aria-label="Cerrar aviso" data-close>' + ICON_X + '</button>';
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { ss('ipo_guest_notice_closed', '1'); box.remove(); }
    });
    document.body.appendChild(box);
  }

  function toastMsg() {
    var m = ss('ipo_toast'); if (!m) return;
    ss('ipo_toast', null);
    var t = document.createElement('div');
    t.className = 'ipo-toast'; t.setAttribute('role', 'status'); t.textContent = m;
    document.body.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; }, 4000);
    setTimeout(function () { t.remove(); }, 4400);
  }

  function init() { css(); header(); guestNotice(); toastMsg(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();


/* Buscador rápido global (⌘K / Ctrl+K y botón #cmd-search-btn en todas las pantallas) */
(function () {
  var INDEX = [
    {"k": 0, "t": "M1 · Fundamentos de IPO", "c": "Módulo 1", "d": "Pilares de la Interacción Persona-Ordenador: usabilidad, UX y accesibilidad.", "href": "pilares.html", "kw": "m1 modulo 1 módulo 1 mod1 fundamentos pilares ipo hci"},
    {"k": 0, "t": "M2 · El Factor Humano", "c": "Módulo 2", "d": "Percepción visual, Gestalt, memoria y cognición.", "href": "modulo-2.html", "kw": "m2 modulo 2 módulo 2 mod2 factor humano psicologia"},
    {"k": 0, "t": "M3 · Diseño Centrado en el Usuario (DCU)", "c": "Módulo 3", "d": "ISO 9241-210, diseño contextual, enfoques y fases del DCU.", "href": "modulo-3.html", "kw": "m3 modulo 3 módulo 3 mod3 dcu ucd centrado usuario"},
    {"k": 0, "t": "M4 · Análisis de Requisitos", "c": "Módulo 4", "d": "Análisis etnográfico, stakeholders, perfiles de usuario, objetos y plataforma.", "href": "modulo-4.html", "kw": "m4 modulo 4 módulo 4 mod4 requisitos analisis"},
    {"k": 0, "t": "M5 · Prototipado", "c": "Módulo 5", "d": "Fidelidad, dimensiones, prototipado contextual, técnicas y alternativas de diseño.", "href": "modulo-5.html", "kw": "m5 modulo 5 módulo 5 mod5 prototipo prototipos"},
    {"k": 0, "t": "M6 · Evaluación de Usabilidad y UX", "c": "Módulo 6", "d": "Plan de evaluación, heurísticas, métricas y documentación.", "href": "modulo-6.html", "kw": "m6 modulo 6 módulo 6 mod6 evaluacion test usuarios"},
    {"k": 0, "t": "M7 · Accesibilidad (WCAG)", "c": "Módulo 7", "d": "Interfaces accesibles, tecnologías de apoyo, Internet inclusivo y principios POUR.", "href": "accesibilidad.html", "kw": "m7 modulo 7 módulo 7 mod7 accesibilidad wcag a11y pour"},
    {"k": 1, "t": "Usabilidad (ISO 9241-11)", "c": "M1 · Fundamentos", "d": "Definición, importancia, beneficios, atributos y usabilidad web.", "href": "usabilidad.html", "kw": "m1 modulo 1 pilar 1 usabilidad iso 9241"},
    {"k": 1, "t": "Definición de Usabilidad", "c": "M1 · Usabilidad 01", "d": "Qué es la usabilidad según la ISO 9241-11.", "href": "usabilidad-01-definicion.html", "kw": "m1 modulo 1 definicion eficacia eficiencia satisfaccion"},
    {"k": 1, "t": "Importancia de la Usabilidad", "c": "M1 · Usabilidad 02", "d": "Por qué importa la usabilidad.", "href": "usabilidad-02-importancia.html", "kw": "m1 modulo 1"},
    {"k": 1, "t": "Beneficios de la Usabilidad", "c": "M1 · Usabilidad 03", "d": "Beneficios para usuarios y organizaciones.", "href": "usabilidad-03-beneficios.html", "kw": "m1 modulo 1 roi"},
    {"k": 1, "t": "Atributos de Usabilidad", "c": "M1 · Usabilidad 04", "d": "Facilidad de aprendizaje, eficiencia, memorabilidad, errores y satisfacción.", "href": "usabilidad-04-atributos.html", "kw": "m1 modulo 1 nielsen atributos"},
    {"k": 1, "t": "Calidad de Software y Usabilidad", "c": "M1 · Usabilidad 05", "d": "Usabilidad dentro de la calidad del software.", "href": "usabilidad-05-calidad-software.html", "kw": "m1 modulo 1 iso 25010"},
    {"k": 1, "t": "La Usabilidad en la Web", "c": "M1 · Usabilidad 06", "d": "Usabilidad web y paradigma de la inmediatez.", "href": "usabilidad-06-usabilidad-web.html", "kw": "m1 modulo 1 web krug"},
    {"k": 1, "t": "Experiencia de Usuario (UX)", "c": "M1 · Fundamentos", "d": "Factores emocionales y perceptivos; diferencia con usabilidad.", "href": "ux.html", "kw": "m1 modulo 1 pilar 2 ux user experience"},
    {"k": 1, "t": "Test y flashcards · Fundamentos de IPO", "c": "M1 · Práctica", "d": "Test, flashcards y huecos del módulo 1.", "href": "pilares-practica.html", "kw": "m1 modulo 1 practica test flashcards"},
    {"k": 1, "t": "01 El Factor Humano: Introducción", "c": "M2 · Unidad 01", "d": "Bases y conceptos clave del factor humano.", "href": "modulo-2.html", "kw": "m2 modulo 2 introduccion"},
    {"k": 1, "t": "02 Percepción visual y Gestalt", "c": "M2 · Unidad 02", "d": "Sistemas visual, auditivo y háptico; proximidad, semejanza, cierre, continuidad y figura-fondo.", "href": "modulo-2-02-percepcion.html", "kw": "m2 modulo 2 gestalt percepcion vision color contraste"},
    {"k": 1, "t": "03 Memoria humana y carga cognitiva", "c": "M2 · Unidad 03", "d": "MHP, MCP, MLP, ley de Miller y carga cognitiva.", "href": "modulo-2-03-memoria.html", "kw": "m2 modulo 2 memoria miller cognitiva"},
    {"k": 1, "t": "01 Diseño Centrado en el Usuario: Fundamentos", "c": "M3 · Unidad 01", "d": "Qué significa diseñar para el usuario.", "href": "modulo-3.html", "kw": "m3 modulo 3 dcu fundamentos"},
    {"k": 1, "t": "02 Teoría del DCU", "c": "M3 · Unidad 02", "d": "Normativa, principios y enfoques del DCU.", "href": "modulo-3-02-teoria.html", "kw": "m3 modulo 3 dcu teoria"},
    {"k": 1, "t": "Normativa ISO 9241-210", "c": "M3 · Unidad 02.1", "d": "Norma ISO sobre diseño centrado en las personas.", "href": "modulo-3-02-1-normativa.html", "kw": "m3 modulo 3 iso 9241 normativa"},
    {"k": 1, "t": "Diseño contextual", "c": "M3 · Unidad 02.2", "d": "Diseño contextual y participación de usuarios.", "href": "modulo-3-02-2-contextual.html", "kw": "m3 modulo 3 contextual participativo"},
    {"k": 1, "t": "Diferencias entre enfoques de diseño", "c": "M3 · Unidad 02.3", "d": "Diseño centrado en el sistema, el usuario y la actividad.", "href": "modulo-3-02-3-enfoques.html", "kw": "m3 modulo 3 enfoques"},
    {"k": 1, "t": "03 Modelo de proceso MPIu+a", "c": "M3 · Unidad 03", "d": "Ingeniería de la Usabilidad y la Accesibilidad (Dr. Toni Granollers).", "href": "modulo-3-03-modelo-mpiua.html", "kw": "m3 modulo 3 mpiua mpiu+a modelo proceso"},
    {"k": 1, "t": "Fase de diseño", "c": "M3 · MPIu+a", "d": "Fase de diseño del modelo MPIu+a.", "href": "modulo-3-fase-diseno.html", "kw": "m3 modulo 3 mpiua diseño"},
    {"k": 1, "t": "Objetivos del diseño", "c": "M3 · Fase de diseño 01", "d": "Objetivos del diseño en MPIu+a.", "href": "modulo-3-fase-diseno-01-objetivos.html", "kw": "m3 modulo 3 mpiua"},
    {"k": 1, "t": "Factores humanos en el diseño", "c": "M3 · Fase de diseño 02", "d": "Factores humanos en la fase de diseño.", "href": "modulo-3-fase-diseno-02-factores-humanos.html", "kw": "m3 modulo 3 mpiua"},
    {"k": 1, "t": "Modelo mental y Affordance", "c": "M3 · Fase de diseño 03", "d": "Asequibilidad, modelos conceptuales y modelo mental.", "href": "modulo-3-fase-diseno-03-modelo-mental.html", "kw": "m3 modulo 3 mpiua affordance norman"},
    {"k": 1, "t": "Fase de implementación", "c": "M3 · MPIu+a", "d": "Fase de implementación del modelo MPIu+a.", "href": "modulo-3-fase-implementacion.html", "kw": "m3 modulo 3 mpiua aria"},
    {"k": 1, "t": "Fase de lanzamiento", "c": "M3 · MPIu+a", "d": "Fase de lanzamiento del modelo MPIu+a.", "href": "modulo-3-fase-lanzamiento.html", "kw": "m3 modulo 3 mpiua"},
    {"k": 1, "t": "01 Introducción y análisis etnográfico", "c": "M4 · Unidad 01", "d": "Observación y análisis etnográfico.", "href": "modulo-4-01-introduccion-etnografico.html", "kw": "m4 modulo 4 etnografia etnografico"},
    {"k": 1, "t": "02 Implicados y clasificar usuarios", "c": "M4 · Unidad 02", "d": "Stakeholders, usuarios y perfiles.", "href": "modulo-4-02-stakeholders-usuarios.html", "kw": "m4 modulo 4 stakeholders persona perfiles"},
    {"k": 1, "t": "03 Objetos y objetivos", "c": "M4 · Unidad 03", "d": "Objetos y objetivos de usuario.", "href": "modulo-4-03-objetos-objetivos.html", "kw": "m4 modulo 4"},
    {"k": 1, "t": "04 Plataforma y reflexión", "c": "M4 · Unidad 04", "d": "Plataforma y reflexión final.", "href": "modulo-4-04-plataforma-reflexion.html", "kw": "m4 modulo 4"},
    {"k": 1, "t": "01 Introducción y qué es un prototipo", "c": "M5 · Unidad 01", "d": "Para qué sirve prototipar.", "href": "modulo-5-01-introduccion-prototipo.html", "kw": "m5 modulo 5 prototipo"},
    {"k": 1, "t": "02 Fidelidad y dimensiones", "c": "M5 · Unidad 02", "d": "Baja/alta fidelidad y horizontal/vertical.", "href": "modulo-5-02-fidelidad-dimensiones.html", "kw": "m5 modulo 5 fidelidad wireframe figma"},
    {"k": 1, "t": "03 Prototipado contextual y técnicas", "c": "M5 · Unidad 03", "d": "TADEUS y técnicas de prototipado.", "href": "modulo-5-03-contextual-tecnicas.html", "kw": "m5 modulo 5 tadeus papel storyboard"},
    {"k": 1, "t": "04 Alternativas de diseño", "c": "M5 · Unidad 04", "d": "Explorar y comparar opciones.", "href": "modulo-5-04-alternativas.html", "kw": "m5 modulo 5"},
    {"k": 1, "t": "01 Introducción y objetivos", "c": "M6 · Unidad 01", "d": "Introducción a la evaluación.", "href": "modulo-6-01-introduccion-objetivos.html", "kw": "m6 modulo 6 evaluacion"},
    {"k": 1, "t": "02 Dónde se evalúa y clasificación", "c": "M6 · Unidad 02", "d": "Lugar y clasificación de la evaluación.", "href": "modulo-6-02-lugar-clasificacion.html", "kw": "m6 modulo 6 laboratorio campo"},
    {"k": 1, "t": "03 Plan y métodos de usabilidad", "c": "M6 · Unidad 03", "d": "Heurísticas de Nielsen, card sorting y pruebas con usuarios.", "href": "modulo-6-03-plan-metodos.html", "kw": "m6 modulo 6 nielsen heuristicas card sorting test usuarios"},
    {"k": 1, "t": "04 Métricas y accesibilidad", "c": "M6 · Unidad 04", "d": "Métricas SUS, SEQ, NASA-TLX y accesibilidad.", "href": "modulo-6-04-metricas-accesibilidad.html", "kw": "m6 modulo 6 sus seq nasa tlx wcag wave lighthouse"},
    {"k": 1, "t": "05 Documentar la evaluación", "c": "M6 · Unidad 05", "d": "Informe de evaluación.", "href": "modulo-6-05-documentar.html", "kw": "m6 modulo 6 informe"},
    {"k": 1, "t": "01 Accesibilidad de las interfaces", "c": "M7 · Unidad 01", "d": "Interfaces accesibles y tecnologías de apoyo.", "href": "accesibilidad-01-interfaces.html", "kw": "m7 modulo 7 a11y interfaces"},
    {"k": 1, "t": "02 Una necesidad general", "c": "M7 · Unidad 02", "d": "La accesibilidad como necesidad de todos.", "href": "accesibilidad-02-necesidad-general.html", "kw": "m7 modulo 7 a11y discapacidad"},
    {"k": 1, "t": "03 Accesibilidad en Internet", "c": "M7 · Unidad 03", "d": "WCAG 2.2, POUR y Web inclusiva.", "href": "accesibilidad-03-internet.html", "kw": "m7 modulo 7 wcag pour w3c"},
    {"k": 1, "t": "04 Motivos para ser accesible", "c": "M7 · Unidad 04", "d": "Motivos legales, éticos y de negocio.", "href": "accesibilidad-04-motivos.html", "kw": "m7 modulo 7 roi ley"},
    {"k": 2, "t": "Explorar Conceptos (Glosario IPO)", "c": "Glosario", "d": "44 conceptos clave con definiciones y enlaces a cada módulo.", "href": "conceptos.html", "kw": "glosario conceptos terminos fitts hick gestalt"},
    {"k": 2, "t": "Guía MPIu+a", "c": "Metodología", "d": "Fases, iteraciones y artefactos de MPIu+a.", "href": "mpiua.html", "kw": "mpiua mpiu+a modelo proceso"},
    {"k": 2, "t": "Recursos y bibliografía", "c": "Recursos", "d": "Libros, normas ISO/WCAG, herramientas, plantillas y enlaces.", "href": "recursos.html", "kw": "recursos bibliografia libros herramientas plantillas normas"},
    {"k": 2, "t": "Blog IPO", "c": "Blog", "d": "Artículos de divulgación y casos prácticos sobre HCI y UX.", "href": "blog.html", "kw": "blog articulos"},
    {"k": 2, "t": "Mi progreso", "c": "Cuenta", "d": "Páginas vistas, prácticas completadas y última lección.", "href": "mi-progreso.html", "kw": "progreso cuenta perfil"},
    {"k": 2, "t": "Inicio", "c": "Curso IPO", "d": "Página principal del curso y mapa de módulos.", "href": "index.html", "kw": "inicio home portada"}
  ];

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var HAY = INDEX.map(function (it) {
    var key = norm(it.kw);
    return { it: it, t: norm(it.t), c: norm(it.c), d: norm(it.d), kw: key, kws: key.split(/\s+/) };
  });
  /* Cada palabra de la búsqueda debe aparecer (por inicio de palabra o dentro del texto).
     Orden: coincidencia exacta con alias (m1, módulo 1…) > inicio de palabra en título/alias > resto.
     Con «m» salen M1…M7; con «m3», el módulo 3 y luego sus unidades. */
  function rank(toks) {
    if (!toks.length) return INDEX.filter(function (it) { return it.k === 0 || it.href === 'conceptos.html' || it.href === 'recursos.html'; });
    var res = [];
    HAY.forEach(function (h, i) {
      var score = 0, ok = true;
      toks.forEach(function (tk) {
        var words = (h.t + ' ' + h.c + ' ' + h.kw).split(/\s+/);
        var s = 0;
        if (h.kws.indexOf(tk) !== -1) s = 60;
        else if (h.kws.some(function (w) { return w.indexOf(tk) === 0; })) s = 45;
        else if (words.some(function (w) { return w.indexOf(tk) === 0; })) s = 35;
        else if (h.t.indexOf(tk) !== -1) s = 20;
        else if (h.c.indexOf(tk) !== -1 || h.kw.indexOf(tk) !== -1) s = 12;
        else if (h.d.indexOf(tk) !== -1) s = 6;
        if (!s) ok = false; score += s;
      });
      if (ok) res.push({ it: h.it, s: score - h.it.k * 8, i: i });
    });
    res.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    return res.map(function (r) { return r.it; });
  }

  function initSearch() {
    var openBtn = document.getElementById('cmd-search-btn');
    if (!openBtn) return;
    if (!openBtn.getAttribute('aria-label')) openBtn.setAttribute('aria-label', 'Buscar en el curso');
    if (!openBtn.getAttribute('title')) openBtn.setAttribute('title', 'Buscar en el curso (Ctrl+K)');

    if (!document.getElementById('ipo-search-css')) {
      var st = document.createElement('style');
      st.id = 'ipo-search-css';
      st.textContent =
        '.ipo-s-bd{position:fixed;inset:0;z-index:10002;background:rgba(31,28,26,.45);backdrop-filter:blur(4px);display:flex;align-items:flex-start;justify-content:center;padding:88px 16px 16px}' +
        '.ipo-s-bd[hidden]{display:none}' +
        '.ipo-s-box{width:100%;max-width:640px;background:#fff;color:#5C3317;border:1px solid #E8DCC9;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.22);overflow:hidden;font-family:Inter,system-ui,sans-serif}' +
        '.ipo-s-head{display:flex;align-items:center;gap:10px;padding:14px 16px;background:#F8F0E3;border-bottom:1px solid #E8DCC9}' +
        '.ipo-s-head svg{width:20px;height:20px;flex:none;color:#6B5E4E;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
        '.ipo-s-in{width:100%;border:0;background:transparent;font:400 16px/24px Inter,system-ui,sans-serif;color:#5C3317;outline:none}' +
        '.ipo-s-in::placeholder{color:#6B5E4E}' +
        '.ipo-s-esc{border:0;background:#E8DCC9;color:#4A3F35;border-radius:6px;padding:3px 7px;font:600 11px "JetBrains Mono",monospace;cursor:pointer}' +
        '.ipo-s-list{max-height:380px;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:2px}' +
        '.ipo-s-it{display:flex;flex-direction:column;gap:2px;padding:10px 12px;border-radius:12px;text-decoration:none;color:#5C3317;transition:background .12s}' +
        '.ipo-s-it:hover,.ipo-s-it.active{background:#F3E9DA}' +
        '.ipo-s-it-top{display:flex;align-items:center;justify-content:space-between;gap:12px}' +
        '.ipo-s-it b{font-size:14px;font-weight:600;color:#5C3317}' +
        '.ipo-s-it:hover b,.ipo-s-it.active b{color:#C8102A}' +
        '.ipo-s-it em{font-style:normal;font-size:11px;font-weight:600;color:#4A3F35;background:#EEE3D2;padding:2px 8px;border-radius:9999px;white-space:nowrap}' +
        '.ipo-s-it p{margin:0;font-size:13px;color:#4A3F35;line-height:1.4}' +
        '.ipo-s-empty{padding:24px;text-align:center;font-size:14px;color:#6B5E4E}' +
        '.ipo-s-foot{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#F8F0E3;border-top:1px solid #E8DCC9;font:500 12px "JetBrains Mono",monospace;color:#6B5E4E}' +
        'html.dark .ipo-s-box{background:#231E1B;color:#EBE9E7;border-color:#4A413A}' +
        'html.dark .ipo-s-head,html.dark .ipo-s-foot{background:#2B2521;border-color:#4A413A;color:#AEA39C}' +
        'html.dark .ipo-s-head svg{color:#AEA39C}' +
        'html.dark .ipo-s-in{color:#EBE9E7}html.dark .ipo-s-in::placeholder{color:#AEA39C}' +
        'html.dark .ipo-s-esc{background:#3D3530;color:#D9CCB8}' +
        'html.dark .ipo-s-it{color:#EBE9E7}html.dark .ipo-s-it b{color:#EBE9E7}' +
        'html.dark .ipo-s-it:hover,html.dark .ipo-s-it.active{background:#322C27}' +
        'html.dark .ipo-s-it:hover b,html.dark .ipo-s-it.active b{color:#FF8A98}' +
        'html.dark .ipo-s-it em{background:#3D3530;color:#D9CCB8}html.dark .ipo-s-it p{color:#C9C1BC}';
      document.head.appendChild(st);
    }

    var old = document.getElementById('cmd-modal-backdrop');
    if (old) old.remove();

    var bd = document.createElement('div');
    bd.id = 'ipo-search-backdrop';
    bd.className = 'ipo-s-bd';
    bd.setAttribute('role', 'dialog');
    bd.setAttribute('aria-modal', 'true');
    bd.setAttribute('aria-label', 'Buscador rápido del curso');
    bd.hidden = true;
    bd.innerHTML =
      '<div class="ipo-s-box">' +
        '<div class="ipo-s-head">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4.3-4.3"></path></svg>' +
          '<input type="search" id="ipo-search-input" class="ipo-s-in" placeholder="Buscar: M1, M2, Gestalt, Nielsen, WCAG, MPIu+a…" autocomplete="off" aria-label="Buscar en el curso">' +
          '<button type="button" class="ipo-s-esc" id="ipo-search-close" aria-label="Cerrar buscador">ESC</button>' +
        '</div>' +
        '<div class="ipo-s-list" id="ipo-search-list" role="listbox"></div>' +
        '<div class="ipo-s-foot"><span>↑↓ Navegar · Enter Abrir</span><span>Curso IPO · UdL</span></div>' +
      '</div>';
    document.body.appendChild(bd);

    var input = bd.querySelector('#ipo-search-input');
    var list = bd.querySelector('#ipo-search-list');
    var closeBtn = bd.querySelector('#ipo-search-close');
    var activeIdx = 0;
    var lastFocus = null;

    function render(q) {
      var toks = norm(q.trim()).replace(/\b(?:m|mod|modulo)\s*(\d)\b/g, 'm$1').replace(/[^a-z0-9+.\s]/g, ' ').split(/\s+/).filter(Boolean);
      var items = rank(toks);
      activeIdx = 0;
      if (!items.length) {
        input.removeAttribute('aria-activedescendant');
        list.innerHTML = '<div class="ipo-s-empty">No se encontraron resultados para «' + esc(q) + '». Prueba con «M3», «Gestalt», «Nielsen», «WCAG» o «MPIu+a».</div>';
        return;
      }
      list.innerHTML = items.map(function (it, i) {
        return '<a id="ipo-s-opt-' + i + '" class="ipo-s-it' + (i === 0 ? ' active' : '') + '" href="' + esc(it.href) + '" role="option" aria-selected="' + (i === 0 ? 'true' : 'false') + '">' +
          '<div class="ipo-s-it-top"><b>' + esc(it.t) + '</b><em>' + esc(it.c) + '</em></div>' +
          '<p>' + esc(it.d) + '</p></a>';
      }).join('');
      input.setAttribute('aria-activedescendant', 'ipo-s-opt-0');
    }

    function setActive(next) {
      var links = list.querySelectorAll('.ipo-s-it');
      if (!links.length) return;
      activeIdx = (next + links.length) % links.length;
      links.forEach(function (a, i) {
        var on = i === activeIdx;
        a.classList.toggle('active', on);
        a.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      input.setAttribute('aria-activedescendant', links[activeIdx].id);
      links[activeIdx].scrollIntoView({ block: 'nearest' });
    }

    function open() {
      lastFocus = document.activeElement;
      bd.hidden = false;
      input.value = '';
      render('');
      input.focus();
    }
    function close() {
      if (bd.hidden) return;
      bd.hidden = true;
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    openBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopImmediatePropagation(); open(); }, true);
    closeBtn.addEventListener('click', close);
    bd.addEventListener('click', function (e) { if (e.target === bd) close(); });
    input.addEventListener('input', function () { render(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIdx + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIdx - 1); }
      else if (e.key === 'Enter') {
        var links = list.querySelectorAll('.ipo-s-it');
        if (links[activeIdx]) { e.preventDefault(); location.href = links[activeIdx].getAttribute('href'); }
      }
    });
    window.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (bd.hidden) open(); else close();
      } else if (e.key === 'Escape' && !bd.hidden) {
        e.preventDefault(); close();
      }
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initSearch); else initSearch();
})();
