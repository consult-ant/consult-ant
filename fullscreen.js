// Runs every [data-fullscreen] button. Buttons start hidden and only appear where
// the browser can show a page full screen. The whole page goes full screen, so
// dialogs and overlays stay visible. data-fullscreen="landscape" also asks phones
// to turn sideways. A button holding an icon keeps it and has its label switched
// instead; text inside it marked data-fullscreen-text is switched too.
(function () {
  var doc = document, root = doc.documentElement;
  var request = root.requestFullscreen || root.webkitRequestFullscreen;
  var exit = doc.exitFullscreen || doc.webkitExitFullscreen;
  var buttons = doc.querySelectorAll('[data-fullscreen]');
  if (!request || !exit || !(doc.fullscreenEnabled || doc.webkitFullscreenEnabled)) return;

  function active() { return doc.fullscreenElement || doc.webkitFullscreenElement; }
  function ignore() { /* refused by the browser: carry on as before */ }

  function update() {
    buttons.forEach(function (button) {
      var label = active() ? 'Exit full screen' : 'Full screen';
      var text = button.querySelector('[data-fullscreen-text]');
      if (!button.children.length) { button.textContent = label; return; }
      if (text) text.textContent = label;
      button.setAttribute('aria-label', label);
      button.title = label;
    });
  }

  function turn() {
    try { screen.orientation.lock('landscape').catch(ignore); } catch (e) { ignore(); }
  }

  buttons.forEach(function (button) {
    button.hidden = false;
    button.addEventListener('click', function (event) {
      // After a mouse or touch press, let go of focus so Space goes back to the game.
      if (event.detail) button.blur();
      var leaving = active();
      // Older Safari returns nothing here instead of a promise.
      Promise.resolve(leaving ? exit.call(doc) : request.call(root)).then(function () {
        if (!leaving && active() && button.getAttribute('data-fullscreen') === 'landscape') turn();
      }).catch(ignore);
    });
  });
  doc.addEventListener('fullscreenchange', update);
  doc.addEventListener('webkitfullscreenchange', update);
  update();
})();
