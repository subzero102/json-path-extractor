const VIEWS = ['home', 'compare'];

const META = {
  home: {
    title: 'JSONPath Extractor & Tester – Extract JSON Data Online',
    description:
      'Free JSONPath extractor and tester. Extract data from JSON, generate JSONPath expressions, and test queries instantly. Your JSON stays in your browser.',
  },
  compare: {
    title: 'Compare JSON Files Side by Side – JSON Path Extract',
    description:
      'Compare two JSON documents in your browser. Keys are normalized and sorted before diffing, so only real changes appear in a git-style side-by-side view.',
  },
};

export function initRouter() {
  const sections = [...document.querySelectorAll('[data-view]')];
  const links = [...document.querySelectorAll('[data-nav]')];
  const metaDescription = document.querySelector('meta[name="description"]');

  function showView(view, options = {}) {
    const { scroll = true } = options;
    for (const section of sections) {
      section.hidden = section.dataset.view !== view;
    }
    for (const link of links) {
      const active = link.dataset.nav === view;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const meta = META[view];
    if (meta) {
      document.title = meta.title;
      if (metaDescription) metaDescription.setAttribute('content', meta.description);
    }
    document.body.dataset.view = view;
    if (scroll) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function viewFromHash() {
    if (!location.hash.startsWith('#/')) return null;
    const name = location.hash.slice(2).replace(/\/+$/, '').split('?')[0];
    return VIEWS.includes(name) ? name : 'home';
  }

  function apply() {
    const view = viewFromHash();
    if (!view) return;
    showView(view);
  }

  window.addEventListener('hashchange', () => {
    if (location.hash && !location.hash.startsWith('#/')) {
      showView('home', { scroll: false });
      const target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    apply();
  });

  showView(viewFromHash() || 'home', { scroll: false });
}
