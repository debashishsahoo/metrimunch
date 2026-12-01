// Captures the menu and prices GYG's ordering site has already loaded for one store.
//
// Use: open https://order.guzmanygomez.com.au, choose a store, open its menu,
// then paste this into the browser console. It copies a JSON snapshot to the
// clipboard; save it as ingestion/downloads/gyg-ordering-<store>-<date>.json and
// run `python -m metrimunch_ingest import-ordering-prices gyg <file>`.
//
// It reads only what the page stored for itself (no extra requests).
(() => {
  const state = JSON.parse(localStorage.getItem('persist:root') ?? 'null');
  if (!state) throw new Error('Open a store menu on order.guzmanygomez.com.au first.');
  const analytics = JSON.parse(state.analytics);
  const menu = analytics.menuSection;
  if (!menu?.subSections) throw new Error('No menu loaded yet: open the store menu first.');

  const product = (p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    defaultModifier: p.defaultModifier ?? [],
    addFilling: p.addFilling ?? [],
    extraFilling: p.extraFilling ?? [],
    addModifier: p.addModifier ?? [],
    extraModifier: p.extraModifier ?? [],
    removeModifier: p.removeModifier ?? [],
  });

  const sections = menu.subSections.map((section) => ({
    title: section.title,
    products: (section.products ?? []).map(product),
    categories: (section.categories ?? []).map((category) => ({
      name: category.name,
      products: (category.products ?? []).map(product),
      modifiers: (category.modifierLookup ?? []).map((m) => ({
        id: m.id,
        name: m.name,
        price: m.price,
        // Energy of the portion used in this item, in kJ, as the menu shows it.
        kJ: m.nutritionalInfo ? Number(m.nutritionalInfo) : null,
      })),
      tagMapper: category.categoryTagMapper ?? {},
    })),
  }));

  const order = JSON.parse(sessionStorage.getItem('ActiveOrderSetup') ?? '{}');
  const store = order.selectedStore ?? {};
  const snapshot = {
    chain: 'guzman-y-gomez',
    store: analytics.storeName,
    storeId: analytics.storeId,
    suburb: store.city ?? null,
    state: store.state ?? null,
    postcode: store.postCode ?? null,
    menu: menu.title,
    capturedAt: new Date().toISOString(),
    sourceUrl: location.origin,
    sections,
  };
  const text = JSON.stringify(snapshot);
  if (typeof copy === 'function') copy(text); // DevTools console helper
  return snapshot;
})();
