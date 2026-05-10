(function () {
  'use strict';

  // --- Menu hamburguer ---
  var menuToggle = document.getElementById('menu-toggle');
  var menuNav = document.getElementById('menu-nav');

  if (!menuToggle || !menuNav) return;

  menuToggle.addEventListener('click', function () {
    var aberto = menuNav.classList.toggle('aberto');
    menuToggle.setAttribute('aria-expanded', String(aberto));
    menuToggle.setAttribute(
      'aria-label',
      aberto ? 'Fechar menu de navegação' : 'Abrir menu de navegação'
    );
  });

  // Fecha menu ao clicar fora (mobile)
  document.addEventListener('click', function (e) {
    if (!menuNav.contains(e.target) && !menuToggle.contains(e.target)) {
      if (menuNav.classList.contains('aberto')) {
        menuNav.classList.remove('aberto');
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    }
  });

  // Fecha com Escape
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuNav.classList.contains('aberto')) {
      menuNav.classList.remove('aberto');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.focus();
    }
  });
})();
