(async function () {
  const mount = document.getElementById('footer-mount');
  if (!mount) return;

  try {
    const res = await fetch('footer.html');
    if (!res.ok) return;
    mount.outerHTML = await res.text();
  } catch { /* silently skip */ }
})();
