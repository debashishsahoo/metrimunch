import { Outlet, ScrollRestoration } from 'react-router';
import { BottomTabs } from './BottomTabs';
import { SideRail } from './SideRail';
import { TopBar } from './TopBar';
import { SiteFooter } from './SiteFooter';
import { GuestDataMigration } from '@/diary/GuestDataMigration';
import { CompareTray } from './CompareTray';
import { NavigationProgress } from './NavigationProgress';
import { OfflineBanner } from '@/app/pwa/OfflineBanner';
import { UpdatePrompt } from '@/app/pwa/UpdatePrompt';

/**
 * Phones get a top bar and a bottom tab bar within thumb reach. From the lg
 * breakpoint the tabs move into a left rail and the content gets more room.
 */
export function AppLayout() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <NavigationProgress />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <SideRail />
      <div className="flex min-h-dvh flex-col">
        <OfflineBanner />
        <TopBar />
        <main
          id="main"
          className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-10 sm:px-6 lg:px-10 lg:pt-8 lg:pb-12"
        >
          <Outlet />
        </main>
        <SiteFooter />
      </div>
      <CompareTray />
      <GuestDataMigration />
      <UpdatePrompt />
      <BottomTabs />
      <ScrollRestoration />
    </div>
  );
}
