/* Seasonal overlays for the portfolio pages.
   Load this from <head> (not deferred) so the overlay styles apply before first paint:
     <script src="seasonal/seasonal.js"></script>   (path relative to the page)

   Each overlay lives in its own folder: seasonal/<name>/overlay.css and seasonal/<name>/overlay.js.
   Overlays are purely decorative: aria-hidden, pointer-events: none, and they respect
   prefers-reduced-motion.

   To switch overlays:
   - Edit SCHEDULE below to change when an overlay runs automatically, or
   - Set FORCE to an overlay name to show it all the time, or to 'none' to turn all overlays off.
   - Preview any overlay with ?overlay=<name> on the URL (or ?overlay=none to hide it,
     ?overlay=auto to go back to the schedule). The choice lasts for the browser tab session. */
(function () {
  'use strict';

  // null = follow SCHEDULE; 'none' = no overlay; '<name>' = always show that overlay.
  var FORCE = null;

  // Dates are inclusive, as 'MM-DD'. A range may wrap over the new year.
  var SCHEDULE = [
    { overlay: 'christmas', from: '12-01', to: '01-06' }
  ];

  var STORAGE_KEY = 'consult-ant-overlay';
  var NAME_PATTERN = /^[a-z0-9-]+$/;

  var script = document.currentScript;
  if (!script) return;
  var base = script.src.replace(/[^/]*$/, '');

  function monthDay(date) {
    return (date.getMonth() + 1) * 100 + date.getDate();
  }

  function parseMonthDay(value) {
    var parts = value.split('-');
    return Number(parts[0]) * 100 + Number(parts[1]);
  }

  function scheduledOverlay(date) {
    var today = monthDay(date);
    for (var i = 0; i < SCHEDULE.length; i++) {
      var from = parseMonthDay(SCHEDULE[i].from);
      var to = parseMonthDay(SCHEDULE[i].to);
      var active = from <= to ? today >= from && today <= to : today >= from || today <= to;
      if (active) return SCHEDULE[i].overlay;
    }
    return 'none';
  }

  function previewOverlay() {
    var requested = null;
    try {
      requested = new URLSearchParams(window.location.search).get('overlay');
      if (requested === 'auto') {
        window.sessionStorage.removeItem(STORAGE_KEY);
        return null;
      }
      if (requested && NAME_PATTERN.test(requested)) {
        window.sessionStorage.setItem(STORAGE_KEY, requested);
        return requested;
      }
      return window.sessionStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return requested && NAME_PATTERN.test(requested) ? requested : null;
    }
  }

  var overlay = previewOverlay() || FORCE || scheduledOverlay(new Date());
  if (!overlay || overlay === 'none' || !NAME_PATTERN.test(overlay)) return;

  document.documentElement.setAttribute('data-overlay', overlay);

  var stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = base + overlay + '/overlay.css';
  document.head.appendChild(stylesheet);

  var behaviour = document.createElement('script');
  behaviour.src = base + overlay + '/overlay.js';
  behaviour.defer = true;
  document.head.appendChild(behaviour);
})();
