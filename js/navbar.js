window.navbarReady = (async function () {
  const mount = document.getElementById('navbar-mount');
  if (!mount) return;

  try {
    const res = await fetch('components/navbar.html');
    if (!res.ok) return;
    mount.outerHTML = await res.text();
  } catch { return; }

  // Set active link based on current filename
  const current = location.pathname.split('/').pop() || 'home.html';
  document.querySelectorAll(`a[href="${current}"]`).forEach(a => a.classList.add('active'));

  // Hamburger toggle
  const menu    = document.getElementById('navMobile');
  const overlay = document.getElementById('navOverlay');
  const toggle  = document.getElementById('navToggle');
  const close   = document.getElementById('navClose');
  if (!toggle || !menu) return;

  const openMenu  = () => {
    menu.classList.add('open');
    menu.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };
  const closeMenu = () => {
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };

  toggle.addEventListener('click', openMenu);
  close.addEventListener('click', closeMenu);
  overlay.addEventListener('click', closeMenu);
})();
