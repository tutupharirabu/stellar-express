// Landing header controls: language hand-over, contact menu and mobile burger.
export function startHomeMenu(signal: AbortSignal) {
  // Language links on the home page: remember an open burger so the next page can restore it (inline script in HeaderControls.astro).
  const root = document.documentElement;
  if (root.classList.contains('lang-changed')) setTimeout(() => root.classList.remove('lang-changed'), 1500);
  document.querySelectorAll<HTMLAnchorElement>('.lang-switch a').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // Clicking the active option must not reload the page.
      if (a.hasAttribute('aria-current')) { e.preventDefault(); return; }
      const panel = document.getElementById('home-panel');
      try { sessionStorage.setItem('se:lang', panel && !panel.hidden ? 'menu' : 'bar'); } catch { /* storage blocked */ }
    });
  });
  const btn = document.getElementById('contact-btn') as HTMLButtonElement | null;
  const menu = document.getElementById('contact-menu') as HTMLElement | null;
  const wrap = btn?.closest('.contact-wrap');
  if (btn && menu && wrap) {
    const items = () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const open = () => {
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      items()[0]?.focus();
    };
    const close = (returnFocus = false) => {
      if (menu.hidden) return;
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (returnFocus) btn.focus();
    };
    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && menu.hidden) { e.preventDefault(); open(); }
      else if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); close(); }
    });
    document.addEventListener('pointerdown', (e) => {
      if (menu.hidden) return;
      if (!wrap.contains(e.target as Node)) close();
    }, { signal });
    menu.addEventListener('keydown', (e) => {
      const list = items();
      const i = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
      else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
      else if (e.key === 'End') { e.preventDefault(); list[list.length - 1]?.focus(); }
      else if (e.key === 'Tab') close(true);
    });
    menu.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[role="menuitem"]')) close(true);
    });
  }

  // Mobile home burger: same disclosure pattern as the journey page menu.
  const homeBtn = document.getElementById('home-menu-btn') as HTMLButtonElement | null;
  const homePanel = document.getElementById('home-panel') as HTMLElement | null;
  if (homeBtn && homePanel) {
    const setHome = (open: boolean, returnFocus = false) => {
      homePanel.hidden = !open;
      homeBtn.setAttribute('aria-expanded', String(open));
      if (open) homePanel.querySelector<HTMLElement>('a, button')?.focus();
      else if (returnFocus) homeBtn.focus();
    };
    homeBtn.addEventListener('click', () => setHome(homePanel.hidden));
    homeBtn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && homePanel.hidden) { e.preventDefault(); setHome(true); }
      else if (e.key === 'Escape' && !homePanel.hidden) { e.preventDefault(); setHome(false); }
    });
    document.addEventListener('pointerdown', (e) => {
      if (homePanel.hidden) return;
      const target = e.target as Node;
      if (!homePanel.contains(target) && !homeBtn.contains(target)) setHome(false);
    }, { signal });
    homePanel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); setHome(false, true); }
    });
    homePanel.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest('a');
      if (a && !a.closest('.lang-switch')) setHome(false);
    });
    matchMedia('(max-width: 700px)').addEventListener('change', (e) => { if (!e.matches) setHome(false); }, { signal });
  }
}
