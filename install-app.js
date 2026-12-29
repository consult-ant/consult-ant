// Makes a game or app installable: registers install-sw.js for the page's own folder and adds an
// "Install on your phone" section to the info dialog, or to [data-install-app] on a page without one.
// The manifest and the tags this reads are written by tools/installable.mjs.
(function () {
  var script = document.currentScript;
  var title = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  var dialog = document.getElementById('site-info-dialog');
  var slot = document.querySelector('[data-install-app]');
  var installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // Full screen changes the display mode, so remember how the page was opened.
  if (installed) document.documentElement.classList.add('site-installed');

  function addSection() {
    if (installed || !title || !(slot || dialog)) return;
    var section = document.createElement('section');
    section.className = 'site-install';
    section.innerHTML =
      '<h3>Install on your phone</h3>' +
      '<p>Adds <span data-name></span> to your home screen, where it opens like an app. After you have used it online once, it also opens without a connection.</p>' +
      '<button type="button" class="site-install__button" hidden>Install</button>' +
      '<details><summary>Show me how</summary>' +
      '<h4>Android, in Chrome</h4><ol><li>Tap the ⋮ menu.</li><li>Tap Add to Home screen or Install app.</li><li>Tap Install.</li></ol>' +
      '<h4>iPhone, in Safari</h4><ol><li>Tap Share, the square with an arrow. It may be in the ⋯ menu.</li><li>Tap Add to Home Screen.</li><li>If you see Open as Web App, leave it on. Tap Add.</li></ol>' +
      (script.hasAttribute('data-saves') ? '<p>On iPhone the installed app keeps its own saves, separate from Safari.</p>' : '') +
      '</details>';
    section.querySelector('[data-name]').textContent = title.content;
    if (slot) slot.appendChild(section);
    else dialog.insertBefore(section, dialog.querySelector('form[method="dialog"]'));

    // Games listen for these keys across the whole page, which would stop them working the controls here.
    section.addEventListener('keydown', function (event) {
      if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
    });

    // Only some browsers offer this event. The written steps cover the rest.
    var button = section.querySelector('.site-install__button'), offer = null;
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      offer = event;
      button.hidden = false;
    });
    button.addEventListener('click', function () {
      if (!offer) return;
      offer.prompt();
      offer = null; // an offer can only be used once; the browser sends another if it is turned down
      button.hidden = true;
    });
    window.addEventListener('appinstalled', function () { section.hidden = true; });
  }

  function keepForOffline() {
    var workers = navigator.serviceWorker;
    if (!workers || !/^https?:$/.test(location.protocol)) return;
    var firstVisit = !workers.controller;
    // Files the page only loads later on, so they are there offline even if nobody got that far.
    var later = (script.getAttribute('data-later') || '').split(' ').filter(Boolean);
    workers.register(new URL('install-sw.js', script.src).href, { scope: './' }).then(function () {
      return workers.ready;
    }).then(function (registration) {
      var send = function (urls) { registration.active.postMessage({ save: urls }); };
      send(later.map(function (file) { return new URL(file, location.href).href; }));
      if (!firstVisit || !window.PerformanceObserver) return;
      send([location.origin + location.pathname.replace(/index\.html$/, '')]);
      new PerformanceObserver(function (list) {
        send(list.getEntries().map(function (entry) { return entry.name; }).filter(function (name) { return /^https?:/.test(name); }));
      }).observe({ type: 'resource', buffered: true });
    }).catch(function () { /* the page still works, just not offline */ });
  }

  addSection();
  keepForOffline();
})();
