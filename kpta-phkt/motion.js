(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  // angka berputar seperti odometer; hasil akhir sama dengan teks asli
  function buildOdometer(el) {
    var text = el.textContent;
    if (!/\d/.test(text)) return null;
    var k = 0;
    el.setAttribute('aria-label', text);
    el.innerHTML =
      '<span aria-hidden="true">' +
      text.replace(/\d/g, function (d) {
        var n = Number(d);
        var col = '';
        for (var i = 0; i <= n; i++) col += '<i>' + i + '</i>';
        return (
          '<span class="odo"><span class="odo-col" style="--n:' + n + ';--k:' + k++ + '">' + col + '</span></span>'
        );
      }) +
      '</span>';
    return el;
  }

  function run(el) {
    el.classList.add('odo-go');
  }

  function init() {
    // hero: tombol dan kartu masuk lewat CSS saat dimuat; angka menyusul
    var heroNums = document.querySelectorAll('.hero-tile-meta');
    heroNums.forEach(function (el, i) {
      if (buildOdometer(el)) setTimeout(function () { run(el); }, 1000 + i * 120);
    });

    // kartu skema: muncul saat tergulir ke dalam layar, hanya sekali
    var cards = document.querySelectorAll('.program-grid .program-card');
    cards.forEach(function (card, i) {
      card.classList.add('reveal');
      card.style.setProperty('--reveal-delay', i * 0.16 + 's');
      var val = card.querySelector('.spec-val');
      if (val) buildOdometer(val);
    });

    if (!('IntersectionObserver' in window)) {
      cards.forEach(function (c) { c.classList.add('reveal-in'); });
      document.querySelectorAll('.program-card .spec-val').forEach(run);
      return;
    }

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var card = entry.target;
          io.unobserve(card);
          card.classList.add('reveal-in');
          var val = card.querySelector('.spec-val');
          if (val) setTimeout(function () { run(val); }, 500 + parseFloat(card.style.getPropertyValue('--reveal-delay')) * 1000);
          // setelah selesai, lepas kelas agar efek hover kartu normal kembali
          setTimeout(function () {
            card.classList.remove('reveal', 'reveal-in');
          }, 1800);
        });
      },
      { threshold: 0.2 }
    );
    cards.forEach(function (c) { io.observe(c); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
