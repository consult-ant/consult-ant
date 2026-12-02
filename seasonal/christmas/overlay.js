/* Christmas overlay: falling snow and a string of fairy lights under the site header.
   Loaded by seasonal/seasonal.js. Everything here is decorative and hidden from assistive tech. */
(function () {
  'use strict';

  var LIGHT_COLORS = ['red', 'gold', 'green', 'blue'];

  function addLights() {
    var header = document.querySelector('.site-header');
    if (!header || header.querySelector('.xmas-lights')) return;

    var lights = document.createElement('div');
    lights.className = 'xmas-lights';
    lights.setAttribute('aria-hidden', 'true');

    var count = Math.max(10, Math.round(window.innerWidth / 56));
    for (var i = 0; i < count; i++) {
      var bulb = document.createElement('span');
      bulb.className = 'xmas-bulb xmas-bulb--' + LIGHT_COLORS[i % LIGHT_COLORS.length];
      bulb.style.setProperty('--bulb-delay', (-(i * 0.37) % 2.4).toFixed(2) + 's');
      lights.appendChild(bulb);
    }
    header.appendChild(lights);
  }

  function addSnow() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (document.querySelector('.xmas-snow')) return;

    var snow = document.createElement('div');
    snow.className = 'xmas-snow';
    snow.setAttribute('aria-hidden', 'true');

    var count = window.innerWidth < 650 ? 22 : 45;
    for (var i = 0; i < count; i++) {
      var flake = document.createElement('span');
      var size = 3 + Math.random() * 5;
      flake.className = 'xmas-flake';
      flake.style.setProperty('--flake-left', (Math.random() * 100).toFixed(2) + 'vw');
      flake.style.setProperty('--flake-size', size.toFixed(1) + 'px');
      flake.style.setProperty('--flake-opacity', (0.35 + Math.random() * 0.5).toFixed(2));
      flake.style.setProperty('--flake-drift', ((Math.random() - 0.5) * 12).toFixed(1) + 'vw');
      flake.style.setProperty('--flake-duration', (9 + Math.random() * 10).toFixed(1) + 's');
      flake.style.setProperty('--flake-delay', (-Math.random() * 19).toFixed(1) + 's');
      snow.appendChild(flake);
    }
    document.body.appendChild(snow);
  }

  function start() {
    addLights();
    addSnow();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
