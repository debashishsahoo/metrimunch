import type { ComponentType } from 'react';
import { createBrowserRouter, redirect } from 'react-router';
import { AppLayout } from './layout/AppLayout';
import { StartupScreen } from './layout/StartupScreen';
import { HomePage } from '@/features/home/HomePage';

/**
 * Each page's code is downloaded the first time it's visited, so the first
 * load only carries the layout and the home page. `pick` names the export.
 */
function page<M>(load: () => Promise<M>, pick: (module: M) => ComponentType) {
  return async () => ({ Component: pick(await load()) });
}

export const router = createBrowserRouter([
  {
    Component: AppLayout,
    HydrateFallback: StartupScreen,
    children: [
      { index: true, Component: HomePage },
      {
        path: 'restaurants',
        lazy: page(
          () => import('@/features/restaurants/RestaurantsPage'),
          (m) => m.RestaurantsPage,
        ),
      },
      {
        path: 'restaurants/:vendorSlug',
        lazy: page(
          () => import('@/features/restaurants/RestaurantMenuPage'),
          (m) => m.RestaurantMenuPage,
        ),
      },
      {
        path: 'explore',
        lazy: page(
          () => import('@/features/explore/ExplorePage'),
          (m) => m.ExplorePage,
        ),
      },
      {
        path: 'optimise',
        lazy: page(
          () => import('@/features/optimise/OptimisePage'),
          (m) => m.OptimisePage,
        ),
      },
      {
        path: 'diary',
        lazy: page(
          () => import('@/features/diary/DiaryPage'),
          (m) => m.DiaryPage,
        ),
      },
      {
        path: 'you',
        lazy: page(
          () => import('@/features/account/YouPage'),
          (m) => m.YouPage,
        ),
      },
      {
        path: 'menu/:vendorSlug/:itemSlug',
        lazy: page(
          () => import('@/features/menu-item/MenuItemPage'),
          (m) => m.MenuItemPage,
        ),
      },
      {
        path: 'product/:slug',
        lazy: page(
          () => import('@/features/product/ProductPage'),
          (m) => m.ProductPage,
        ),
      },
      {
        path: 'compare',
        lazy: page(
          () => import('@/features/compare/ComparePage'),
          (m) => m.ComparePage,
        ),
      },
      // Search lives on the Explore page; keep old links working.
      { path: 'search', loader: () => redirect('/explore?focus=search') },
      {
        path: 'sign-in',
        lazy: page(
          () => import('@/features/auth/SignInPage'),
          (m) => m.SignInPage,
        ),
      },
      {
        path: 'auth/callback',
        lazy: page(
          () => import('@/features/auth/AuthCallbackPage'),
          (m) => m.AuthCallbackPage,
        ),
      },
      {
        path: 'about/data',
        lazy: page(
          () => import('@/features/about/DataSourcesPage'),
          (m) => m.DataSourcesPage,
        ),
      },
      {
        path: 'admin',
        lazy: page(
          () => import('@/features/admin/AdminPage'),
          (m) => m.AdminPage,
        ),
      },
      {
        path: '*',
        lazy: page(
          () => import('@/features/errors/NotFoundPage'),
          (m) => m.NotFoundPage,
        ),
      },
    ],
  },
]);
