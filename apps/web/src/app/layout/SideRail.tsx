import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/brand/Logo';
import { brand } from '@/config/brand';
import { destinations } from '../navigation';
import { cn } from '@/lib/cn';

export function SideRail() {
  return (
    <aside
      aria-label="Site"
      className="sticky top-0 hidden h-dvh flex-col border-r border-line px-5 py-6 lg:flex"
    >
      <Link to="/" aria-label={`${brand.name} home`} className="rounded-control px-2 py-1">
        <Logo />
      </Link>
      <nav aria-label="Main" className="mt-10">
        <ul className="space-y-1">
          {destinations.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-control px-3 py-2.5 text-[0.95rem] font-medium transition-colors',
                    isActive
                      ? 'bg-surface text-ink shadow-raised'
                      : 'text-ink-muted hover:bg-sunken hover:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon aria-hidden className={cn('size-5', isActive && 'text-beetroot')} />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mt-auto px-3 text-sm text-ink-muted">{brand.tagline}</p>
    </aside>
  );
}
