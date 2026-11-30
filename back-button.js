// Makes every .site-back link return to the previous page when that page was on
// this site. Otherwise the link's own href is followed as a normal link.
document.addEventListener('click', function (event) {
  var link = event.target.closest && event.target.closest('a.site-back');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (document.referrer.indexOf(location.origin + '/') === 0 && history.length > 1) {
    event.preventDefault();
    history.back();
  }
});
