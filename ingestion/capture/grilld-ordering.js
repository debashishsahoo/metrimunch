// Captures one Grill'd restaurant's menu: each item's nutrition table, price,
// bun choices (each with the whole burger's nutrition) and the extras,
// additions and removals the app offers.
//
// Use: open https://ordering.digital.grilld.com.au, choose a restaurant and
// "Pick Up", then paste this into the browser console. It opens each product
// in the app in turn (a second apart, as if tapping through the menu) and
// reads what the app loaded. It copies a JSON snapshot to the clipboard; save it
// as ingestion/downloads/grilld-ordering-<restaurant>-<date>.json.
(async () => {
  const app = document.querySelector('#app').__vue_app__;
  const { $router: router, $pinia: pinia } = app.config.globalProperties;
  const menu = JSON.parse(localStorage.getItem('menu')).menu;
  const { restaurant } = JSON.parse(localStorage.getItem('restaurant'));
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const nutrition = (n) => (n?.tableRows?.length ? n.tableRows : null);
  const option = (o) => ({ id: o.id, title: o.title, priceInCents: o.priceInCents, kilojoules: o.kilojoules, table: nutrition(o.nutrition) });

  const listed = new Map();
  for (const category of menu.categories) {
    for (const item of category.items) {
      if (!listed.has(item.id)) listed.set(item.id, { ...item, category: category.title });
    }
  }

  const items = [];
  for (const item of listed.values()) {
    let detail = null;
    if (item.isCustomisable) {
      await router.push(`/menu/product/${item.id}`);
      for (let waited = 0; waited < 8000; waited += 250) {
        await pause(250);
        if (pinia.state.value.product?.product?.id === item.id) break;
      }
      const product = pinia.state.value.product?.product;
      if (product?.id === item.id) {
        detail = {
          choices: (product.multiChoices ?? []).map((choice) => ({
            title: choice.title,
            min: choice.minItemCount,
            max: choice.maxItemCount,
            items: choice.items.map(option),
          })),
          extras: (product.extras ?? []).map(option),
          additions: (product.additions ?? []).map(option),
          subtractions: (product.subtractions ?? []).map(option),
        };
      }
      await pause(1000);
    }
    items.push({
      id: item.id,
      title: item.title,
      category: item.category,
      description: item.shortDescription ?? item.description,
      priceInCents: item.priceInCents,
      kilojoules: item.kilojoules,
      table: nutrition(item.nutrition),
      detail,
    });
  }

  const snapshot = {
    chain: 'grilld',
    store: restaurant.name,
    storeId: restaurant.id,
    address: restaurant.address,
    capturedAt: new Date().toISOString(),
    sourceUrl: location.origin,
    items,
  };
  window.grilldSnapshot = snapshot;
  if (typeof copy === 'function') copy(JSON.stringify(snapshot));
  return `${items.length} items captured`;
})();
