// Opens the dialog named by a .site-info button's aria-controls, and closes it
// on a click outside the box. Esc and the Close button are handled natively by <dialog>.
document.addEventListener('click', function (event) {
  var button = event.target.closest && event.target.closest('.site-info');
  if (button) {
    var dialog = document.getElementById(button.getAttribute('aria-controls'));
    if (!dialog || typeof dialog.showModal !== 'function') return;
    dialog.showModal();
    button.setAttribute('aria-expanded', 'true');
    dialog.addEventListener('close', function () {
      button.setAttribute('aria-expanded', 'false');
    }, { once: true });
    return;
  }
  if (event.target.classList && event.target.classList.contains('site-info-dialog')) {
    var box = event.target.getBoundingClientRect();
    var inside = event.clientX >= box.left && event.clientX <= box.right &&
                 event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) event.target.close();
  }
});
