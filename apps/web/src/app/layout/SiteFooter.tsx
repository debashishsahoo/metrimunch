import { Link } from 'react-router';
import { brand } from '@/config/brand';

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-5xl px-4 pb-28 text-sm text-ink-muted sm:px-6 lg:px-10 lg:pb-8">
      <div className="border-t border-line pt-6">
        <p className="max-w-prose">{brand.disclaimer}</p>
        <p className="mt-2">
          <Link
            to="/about/data"
            className="underline decoration-line underline-offset-4 hover:text-ink"
          >
            How we source and check our data
          </Link>
        </p>
      </div>
    </footer>
  );
}
