import { Logo } from '@/components/brand/Logo';

/** Shown for the moment it takes to load the first page's code. */
export function StartupScreen() {
  return (
    <div
      role="status"
      aria-label="Loading MetriMunch"
      className="grid min-h-dvh place-items-center"
    >
      <Logo />
    </div>
  );
}
