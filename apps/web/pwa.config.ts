import type { VitePWAOptions } from 'vite-plugin-pwa';

/**
 * How MetriMunch installs and works offline.
 *
 * - The app itself (scripts, styles, fonts, icons) is stored on install, so
 *   it opens with no connection. The guest diary already lives on the device.
 * - Catalog reads (menus, products, nutrition, prices, sources) are cached
 *   as they're viewed. A page opened again shows the cached copy straight
 *   away while a fresh one is fetched for next time (the data changes
 *   monthly), and the cached copy is what's shown offline. Only public catalog
 *   tables are cached, and never a request that pulls in private data, so
 *   nothing about an account is left on a shared device after sign-out.
 * - A new version waits until the person chooses to reload, so nothing they
 *   are in the middle of is lost.
 */

// Readable by anyone; safe to keep on the device.
const PUBLIC_TABLES = [
  'catalog_entries',
  'catalog_facets',
  'current_prices',
  'menu_categories',
  'menu_configurations',
  'menu_item_variants',
  'menu_items',
  'modifier_option_rules',
  'preferred_nutrition_profiles',
  'price_observations',
  'product_variants',
  'source_documents',
  'sources',
  'vendors',
];

export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'prompt',
  includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
  manifest: {
    name: 'MetriMunch',
    short_name: 'MetriMunch',
    description:
      'What Australian meals, groceries and drinks give you in nutrition, and what they cost.',
    lang: 'en-AU',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F4F7F5',
    theme_color: '#F4F7F5',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
    navigateFallback: '/index.html',
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        // Workbox copies this function into the service worker, so it must
        // stand alone: the table list is repeated inside it on purpose.
        urlPattern: ({ url, request }) => {
          if (request.method !== 'GET' || !url.pathname.startsWith('/rest/v1/')) return false;
          const publicTables = [
            'catalog_entries',
            'catalog_facets',
            'current_prices',
            'menu_categories',
            'menu_configurations',
            'menu_item_variants',
            'menu_items',
            'modifier_option_rules',
            'preferred_nutrition_profiles',
            'price_observations',
            'product_variants',
            'source_documents',
            'sources',
            'vendors',
          ];
          // A public table can still embed private ones (the admin page reads
          // sources with their schedules); those responses aren't cached.
          const privateNames = [
            'diary_entries',
            'custom_foods',
            'daily_targets',
            'saved_meal',
            'favourites',
            'profiles',
            'user_preferences',
            'sync_schedules',
            'refresh_requests',
            'sync_checks',
            'ingestion_runs',
            'data_quality_issues',
            'staging_records',
          ];
          const table = url.pathname.slice('/rest/v1/'.length);
          const select = url.searchParams.get('select') ?? '';
          return (
            publicTables.includes(table) && !privateNames.some((name) => select.includes(name))
          );
        },
        handler: 'StaleWhileRevalidate',
        options: {
          cacheName: 'catalog',
          expiration: { maxEntries: 400, maxAgeSeconds: 30 * 24 * 60 * 60 },
          cacheableResponse: { statuses: [200] },
        },
      },
    ],
  },
};

/** Exported for tests, which check the list matches the copy inside the service worker rule. */
export const publicTables = PUBLIC_TABLES;
