// Captures one Zambrero store's prices: each item's dialog (the option cards with
// their prices, the "EXTRA ..." rows, and the total for the standard build).
//
// Use: open https://www.zambrero.com.au/order-online, choose a store for pickup,
// then paste this into the browser console. It opens each item's dialog in turn
// (a few seconds apart, as if tapping through the menu) and reads what it shows.
// It copies a JSON snapshot to the clipboard; save it as
// ingestion/downloads/zambrero-ordering-<store>-<date>.json.
(async () => {
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const dialog = () => document.querySelector('.ProductBuilderModal_body');

  const read = () => {
    const body = dialog();
    if (!body) return null;
    const options = [];
    let section = '';
    for (const e of body.querySelectorAll('h1, h2, h3, h4, .BlueprintStockedProductCard')) {
      if (e.matches('h1, h2, h3, h4')) { section = e.textContent.trim(); continue; }
      const label = e.querySelector('label')?.textContent.trim();
      const price = e.querySelector('.BlueprintStockedProductCard_extraPriceContainer')?.textContent.trim() || '';
      options.push([section, label, price]);
    }
    const total = [...document.querySelectorAll('button')]
      .map((b) => b.textContent.trim())
      .find((t) => /ADD$/i.test(t) && /\$/.test(t));
    const text = body.innerText.split('\n').map((l) => l.trim()).filter(Boolean).join(' | ');
    return { total, options, text };
  };

  // Item cards (not section headings), skipping meal deals and drinks.
  const cards = [...document.querySelectorAll('h3.ProductCard_title')].filter(
    (h) => !/Meal|Chips|Drink|Remedy/i.test(h.textContent),
  );
  const items = {};
  for (const heading of cards) {
    const name = heading.textContent.trim();
    if (items[name]) continue;
    const order = [...heading.parentElement.parentElement.querySelectorAll('button, a')].find((b) =>
      /^order$/i.test(b.textContent.trim()),
    );
    if (!order) continue;
    order.scrollIntoView({ block: 'center' });
    await pause(800);
    order.click();
    let data = null;
    for (let i = 0; i < 30 && !data?.total; i++) { await pause(500); data = read(); }
    await pause(2500);
    data = read();
    if (data?.total) items[name] = data;
    document.querySelector('button[aria-label*="lose" i]')?.click();
    await pause(2000);
  }

  const store = document.querySelector('h1, h2')?.textContent.trim();
  const snapshot = {
    chain: 'zambrero',
    store,
    capturedAt: new Date().toISOString(),
    sourceUrl: location.origin + location.pathname,
    items,
  };
  window.zambreroSnapshot = snapshot;
  if (typeof copy === 'function') copy(JSON.stringify(snapshot));
  return `${Object.keys(items).length} items captured`;
})();
