// Captures Mad Mex's Nutritional Calculator: each menu item's standard
// ingredients and each ingredient's published values, as the page holds them.
//
// Use: open https://www.madmex.com.au/nutritioncalculator/ and paste this into
// the browser console. It copies a JSON snapshot to the clipboard; save it as
// ingestion/downloads/madmex-calculator-<date>.json and run
// `python -m metrimunch_ingest run mad-mex-nutrition-calculator --file <file>`.
//
// It reads only the page that's open (no extra requests).
(() => {
  const fields = [
    'energy',
    'calories',
    'protein',
    'fat_total',
    'fat_saturated',
    'carbohydrate',
    'sugar',
    'sodium',
  ];
  // Each ingredient button carries its values: "<field>-val" per 100 g, "<field>_serving-val" per serve.
  const ingredients = new Map();
  for (const button of document.querySelectorAll('.ingredient-plus')) {
    const name = button.closest('.ingredient-item')?.getAttribute('ingredient-title')?.trim();
    if (!name) continue;
    const record = {
      name,
      category: button.getAttribute('category-val'),
      size: button.getAttribute('data-size'),
      perServing: Object.fromEntries(fields.map((f) => [f, button.getAttribute(`${f}_serving-val`)])),
      per100g: Object.fromEntries(fields.map((f) => [f, button.getAttribute(`${f}-val`)])),
    };
    ingredients.set(JSON.stringify(record), record);
  }
  const products = [...document.querySelectorAll('img.product-ingredients-info[product-name]')].map(
    (image) => ({
      name: image.getAttribute('product-name').trim(),
      size: image.getAttribute('data-size'),
      ingredients: (image.getAttribute('data-ingredients') ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    }),
  );
  const snapshot = {
    chain: 'mad-mex',
    capturedAt: new Date().toISOString(),
    sourceUrl: location.href,
    products,
    ingredients: [...ingredients.values()],
  };
  if (typeof copy === 'function') copy(JSON.stringify(snapshot));
  return `${products.length} items, ${ingredients.size} ingredients`;
})();
