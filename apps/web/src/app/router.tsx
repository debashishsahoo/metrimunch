import { createBrowserRouter, redirect } from 'react-router';
import { AppLayout } from './layout/AppLayout';
import { HomePage } from '@/features/home/HomePage';
import { ExplorePage } from '@/features/explore/ExplorePage';
import { OptimisePage } from '@/features/optimise/OptimisePage';
import { DiaryPage } from '@/features/diary/DiaryPage';
import { YouPage } from '@/features/account/YouPage';
import { MenuItemPage } from '@/features/menu-item/MenuItemPage';
import { ProductPage } from '@/features/product/ProductPage';
import { ComparePage } from '@/features/compare/ComparePage';
import { SignInPage } from '@/features/auth/SignInPage';
import { AuthCallbackPage } from '@/features/auth/AuthCallbackPage';
import { DataSourcesPage } from '@/features/about/DataSourcesPage';
import { NotFoundPage } from '@/features/errors/NotFoundPage';
import { AdminPage } from '@/features/admin/AdminPage';

export const router = createBrowserRouter([
  {
    Component: AppLayout,
    children: [
      { index: true, Component: HomePage },
      { path: 'explore', Component: ExplorePage },
      { path: 'optimise', Component: OptimisePage },
      { path: 'diary', Component: DiaryPage },
      { path: 'you', Component: YouPage },
      { path: 'menu/:vendorSlug/:itemSlug', Component: MenuItemPage },
      { path: 'product/:slug', Component: ProductPage },
      { path: 'compare', Component: ComparePage },
      // Search lives on the Explore page; keep old links working.
      { path: 'search', loader: () => redirect('/explore?focus=search') },
      { path: 'sign-in', Component: SignInPage },
      { path: 'auth/callback', Component: AuthCallbackPage },
      { path: 'about/data', Component: DataSourcesPage },
      { path: 'admin', Component: AdminPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
