(async function () {
  const mount = document.getElementById('footer-mount');
  if (!mount) return;

  try {
    const res = await fetch('components/footer.html');
    if (!res.ok) return;
    mount.outerHTML = await res.text();
  } catch { /* silently skip */ }
})();
