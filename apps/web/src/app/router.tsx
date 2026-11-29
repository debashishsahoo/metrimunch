import { createBrowserRouter } from 'react-router';
import { AppLayout } from './layout/AppLayout';
import { HomePage } from '@/features/home/HomePage';
import { ExplorePage } from '@/features/explore/ExplorePage';
import { OptimisePage } from '@/features/optimise/OptimisePage';
import { DiaryPage } from '@/features/diary/DiaryPage';
import { YouPage } from '@/features/account/YouPage';
import { SearchPage } from '@/features/search/SearchPage';
import { SignInPage } from '@/features/auth/SignInPage';
import { AuthCallbackPage } from '@/features/auth/AuthCallbackPage';
import { DataSourcesPage } from '@/features/about/DataSourcesPage';
import { NotFoundPage } from '@/features/errors/NotFoundPage';

export const router = createBrowserRouter([
  {
    Component: AppLayout,
    children: [
      { index: true, Component: HomePage },
      { path: 'explore', Component: ExplorePage },
      { path: 'optimise', Component: OptimisePage },
      { path: 'diary', Component: DiaryPage },
      { path: 'you', Component: YouPage },
      { path: 'search', Component: SearchPage },
      { path: 'sign-in', Component: SignInPage },
      { path: 'auth/callback', Component: AuthCallbackPage },
      { path: 'about/data', Component: DataSourcesPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
