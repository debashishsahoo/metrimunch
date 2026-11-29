import { Link } from 'react-router';
import { brand } from '@/config/brand';
import { MealTicket } from '@/components/catalog/MealTicket';
import { useFeaturedMeal } from './featuredMeal';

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
    <div className="grid grid-cols-1 gap-8 *:min-w-0 lg:grid-cols-[1.1fr_1fr] lg:gap-x-14 lg:gap-y-0 lg:pt-6">
      <section className="lg:col-start-1 lg:row-start-1 lg:self-end">
        <h1 className="max-w-[14ch] text-[2.6rem] leading-[1.02] font-extrabold tracking-[-0.045em] sm:text-6xl">
          Know what you eat and what it costs.
        </h1>
        <p className="mt-4 max-w-[46ch] text-lg text-ink-muted">{brand.description}</p>
      </section>

      <section
        aria-label="Featured meal"
        className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center"
      >
        <FeaturedMeal />
      </section>

      <section
        aria-labelledby="questions-heading"
        className="lg:col-start-1 lg:row-start-2 lg:self-start lg:pt-8"
      >
        <h2 id="questions-heading" className="text-sm font-semibold">
          Try a question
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

function FeaturedMeal() {
  const featured = useFeaturedMeal();

  if (featured.isPending) {
    return (
      <div
        className="h-52 animate-pulse rounded-card bg-sunken"
        role="status"
        aria-label="Loading featured meal"
      />
    );
  }
  if (featured.isError) {
    return (
      <p role="alert" className="rounded-card border border-line bg-surface p-5 text-ink-muted">
        The featured meal couldn’t load. Check your connection and refresh.
      </p>
    );
  }
  return featured.data ? <MealTicket meal={featured.data} /> : null;
}
