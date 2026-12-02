// Captures one Mad Mex store's prices: each item's "customise" panel (its price,
// protein and salsa choices, double protein, extra toppings) and the prices of
// items sold as listed.
//
// Use: open https://order.madmex.com.au, choose a store and "Pickup", fill in the
// store's name and address below, then paste this into the browser console. It
// opens each item's panel in turn (a couple of seconds apart, as if tapping
// through the menu) and keeps its text. It copies a JSON snapshot to the
// clipboard; save it as ingestion/downloads/madmex-ordering-<store>-<date>.json.
(async () => {
  const STORE = 'Northland';
  const ADDRESS = 'K038, Northland Shopping Centre, 2-50 Murray Rd, Preston VIC 3072';
  const PANELS = [
    'Burrito', 'Naked Burrito', 'Nachos', 'Quesadilla', '*NEW* Baja Burrito', 'Nacho Fries',
    'Burrito Small', 'Naked Burrito Small', 'Nachos Small', 'Small Baja Burrito', 'Small Nacho Fries',
  ];
  const LISTED = ['Baja Fries Regular', 'Baja Fries Small', 'Three Churros & Chocolate'];

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const panel = () => document.querySelector('shared-modals');
  const lines = (el) => (el?.innerText ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const onMenu = (name) => {
    const found = [...document.querySelectorAll('*')].filter(
      (e) => e.childElementCount === 0 && e.textContent.trim() === name && !panel()?.contains(e),
    );
    return found.find((e) => e.offsetParent) || found[0];
  };

  const panels = {};
  for (const name of PANELS) {
    const close = [...document.querySelectorAll('button[aria-label="Close"]')].find((b) => b.offsetParent);
    if (close) { close.click(); await pause(1000); }
    const item = onMenu(name);
    if (!item) { panels[name] = 'not found'; continue; }
    item.scrollIntoView({ block: 'center' });
    await pause(500);
    item.click();
    await pause(1500);
    const customise = [...document.querySelectorAll('button, a, span')].find(
      (e) => e.textContent.trim() === 'CUSTOMIZE' && e.offsetParent,
    );
    if (customise) { customise.click(); await pause(2500); }
    panels[name] = lines(panel()).join(' | ');
  }

  // A listed item's price is the first "$" line after its name on the menu.
  const listed = {};
  for (const name of LISTED) {
    let card = onMenu(name);
    for (let i = 0; i < 4 && card && !/\$\d/.test(card.innerText); i++) card = card.parentElement;
    const price = lines(card).find((l) => /^\$\d+(\.\d\d)?$/.test(l));
    if (price) listed[name] = Number(price.slice(1));
  }

  const snapshot = {
    chain: 'mad-mex',
    store: STORE,
    storeId: Number(location.pathname.match(/locations\/(\d+)/)?.[1]),
    address: ADDRESS,
    capturedAt: new Date().toISOString(),
    sourceUrl: location.href,
    listed,
    panels,
  };
  window.madmexSnapshot = snapshot;
  if (typeof copy === 'function') copy(JSON.stringify(snapshot));
  return `${Object.keys(panels).length} panels, ${Object.keys(listed).length} listed prices captured`;
})();
