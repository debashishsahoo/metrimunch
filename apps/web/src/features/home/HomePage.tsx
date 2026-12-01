import { Link } from 'react-router';
import { brand } from '@/config/brand';
import { RestaurantList } from '@/features/restaurants/RestaurantList';

const quickQuestions = [
  { to: '/explore?kind=restaurant&maxPrice=1500&sort=protein', label: 'Most protein under $15' },
  {
    to: '/explore?kind=restaurant&minProtein=40&sort=price',
    label: 'Cheapest meal with 40 g protein',
  },
  { to: '/explore?category=high-protein-yoghurt', label: 'Best-value protein yoghurt' },
  { to: '/explore?category=beer&sort=kcal', label: 'Lowest-calorie beers' },
];

export function HomePage() {
  return (
    <div className="space-y-8 lg:space-y-10 lg:pt-6">
      <section className="max-w-3xl">
        <h1 className="max-w-[16ch] text-[2.1rem] leading-[1.04] font-extrabold tracking-[-0.04em] sm:text-6xl">
          Know what you eat and what it costs.
        </h1>
        <p className="mt-3 max-w-[46ch] text-ink-muted sm:mt-4 sm:text-lg">{brand.description}</p>
      </section>

      <section aria-labelledby="eating-heading">
        <h2 id="eating-heading" className="text-xl font-bold tracking-tight">
          Where are you eating?
        </h2>
        <p className="mt-1 mb-4 text-ink-muted">
          Pick a restaurant, choose an item, then change it to suit you and see the macros and price
          as you go.
        </p>
        <RestaurantList headingLevel={3} />
      </section>

      <section aria-labelledby="questions-heading">
        <h2 id="questions-heading" className="text-sm font-semibold">
          Or try a question
        </h2>
        <ul className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {quickQuestions.map(({ to, label }) => (
            <li key={label} className="shrink-0 snap-start">
              <Link
                to={to}
                className="inline-flex min-h-11 items-center rounded-chip border border-line bg-surface px-4 text-[0.95rem] font-medium transition-colors hover:border-beetroot hover:text-beetroot"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
