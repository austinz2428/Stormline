/* Light or dark. It follows the device until someone switches, and again once they switch back to what the device uses. */
(() => {
  const root = document.documentElement, KEY = 'stormline.theme', btn = document.getElementById('theme'), wheel = btn.querySelector('.wheel');
  const device = matchMedia('(prefers-color-scheme: light)'), deviceTheme = () => device.matches ? 'light' : 'dark';
  let now = root.dataset.theme, turn = now === 'dark' ? 180 : 0;

  function label() { btn.setAttribute('aria-checked', now === 'dark'); btn.title = `Switch to ${now === 'dark' ? 'light' : 'dark'} mode`; }
  function paint(t) {
    root.dataset.theme = t;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
    turn += 180; wheel.style.setProperty('--turn', `${turn}deg`); SL.emit('theme');
  }
  function toggle() {
    const t = now = now === 'dark' ? 'light' : 'dark'; label();
    try { t === deviceTheme() ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, t); } catch { }
    if (!document.startViewTransition || SL.reduced.matches) return paint(t);
    const b = btn.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(() => paint(t)).ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 480, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' }), () => { });
  }
  btn.onclick = toggle; label();
  device.addEventListener('change', () => { let kept = null; try { kept = localStorage.getItem(KEY); } catch { } if (!kept && now !== deviceTheme()) { now = deviceTheme(); label(); paint(now); } });
})();
