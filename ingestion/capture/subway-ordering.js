// Captures one Subway store's menu prices from its ordering site.
//
// Use: open https://order.subway.com/en-au/menu, choose a store ("Order here"),
// then paste this into the browser console on the menu page. It reads each category and product page
// in turn (one at a time, a second apart, like browsing them), then copies a JSON
// snapshot to the clipboard; save it as
// ingestion/downloads/subway-ordering-<store>-<date>.json.
//
// Prices are read from the page markup: each size's price (data-price on the
// size choice) and each add-on's price per size (data-price-<size>).
(async () => {
  const PAUSE_MS = 1000;
  const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  const read = async (path) => {
    await pause();
    const response = await fetch(path, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return new DOMParser().parseFromString(await response.text(), 'text/html');
  };
  const text = (element) => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';

  // The menu page builds its category links in the browser, so they're read from the open page.
  const categories = [
    ...new Map(
      [...document.querySelectorAll('a[href*="order/category/"]')].map((a) => [
        a.getAttribute('href'),
        text(a),
      ]),
    ),
  ];

  const products = [];
  for (const [categoryPath, categoryName] of categories) {
    const page = await read(new URL(categoryPath, location.href).pathname);
    // A product's card links twice: its name, then "From $11.25/ 1,600kJ".
    const links = new Map();
    for (const a of page.querySelectorAll('a[href*="/order/"]')) {
      const href = a.getAttribute('href');
      if (/\/order\/(category|summary)/.test(href)) continue;
      const label = text(a);
      const listing = links.get(href) ?? { name: '', fromPrice: null };
      const from = label.match(/From \$([0-9.]+)/);
      if (from) listing.fromPrice = Number(from[1]);
      else if (label && !listing.name) listing.name = label;
      links.set(href, listing);
    }
    for (const [path, { name, fromPrice }] of links) {
      const doc = await read(path);
      const sizes = [...doc.querySelectorAll('input[name="BuildType"]')].map((input) => ({
        build: input.dataset.buildtype,
        label: text(doc.querySelector(`label[for="${input.id}"]`)),
        price: Number(input.dataset.price),
      }));
      const groups = {};
      for (const group of doc.querySelectorAll('[data-modifier-group]')) {
        groups[group.dataset.modifierGroup] = [...group.querySelectorAll('.menu-item')].map(
          (item) => ({
            name: text(item.querySelector('.item-name') ?? item.querySelector('label')),
            prices: Object.fromEntries(
              Object.entries(item.dataset)
                .filter(([key]) => /^price-\d+$/.test(key))
                .map(([key, value]) => [key.slice('price-'.length), Number(value)]),
            ),
          }),
        );
      }
      products.push({ category: categoryName, name, path, fromPrice, sizes, groups });
    }
  }

  const snapshot = {
    chain: 'subway',
    store: text(document.querySelector('[class*="store-name"], [class*="restaurant-name"]')) || null,
    capturedAt: new Date().toISOString(),
    sourceUrl: location.origin + '/en-au',
    products,
  };
  window.subwaySnapshot = snapshot;
  if (typeof copy === 'function') copy(JSON.stringify(snapshot));
  return `${products.length} products captured`;
})();
