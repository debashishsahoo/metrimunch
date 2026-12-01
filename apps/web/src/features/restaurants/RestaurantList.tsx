import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { storeName, useRestaurants, type Restaurant } from './api';

/**
 * The restaurants with menus in the catalog, as the first step of building a
 * meal: pick where you're eating, then pick or build what you're having.
 */
export function RestaurantList({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const restaurants = useRestaurants();

  if (restaurants.isPending) {
    return (
      <ul className="grid gap-3 sm:grid-cols-2" aria-label="Loading restaurants">
        {[0, 1, 2].map((key) => (
          <li key={key} className="h-24 animate-pulse rounded-card bg-sunken" />
        ))}
      </ul>
    );
  }
  if (restaurants.isError) {
    return (
      <p role="alert" className="rounded-card border border-line bg-surface p-5 text-ink-muted">
        Restaurants couldn’t load. Check your connection and refresh.
      </p>
    );
  }
  if (restaurants.data.length === 0) {
    return <p className="text-ink-muted">No restaurant menus have been added yet.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {restaurants.data.map((restaurant) => (
        <li key={restaurant.slug}>
          <RestaurantCard restaurant={restaurant} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}

function RestaurantCard({
  restaurant,
  headingLevel,
}: {
  restaurant: Restaurant;
  headingLevel: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Link
      to={`/restaurants/${restaurant.slug}`}
      className="group flex min-h-24 items-center gap-4 rounded-card bg-surface p-4 shadow-raised transition-shadow hover:ring-2 hover:ring-line"
    >
      <Monogram name={restaurant.name} />
      <div className="min-w-0 flex-1">
        <Heading className="text-lg leading-tight font-bold tracking-tight group-hover:text-beetroot">
          {restaurant.name}
        </Heading>
        <p className="mt-0.5 text-sm text-ink-muted">
          {restaurant.itemCount} menu items
          {restaurant.priceLocationName
            ? `, prices from ${storeName(restaurant.name, restaurant.priceLocationName)}`
            : ', no prices yet'}
        </p>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />
    </Link>
  );
}

/** Initials in a tile; brand logos aren't ours to use. */
function Monogram({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter((word) => /^[A-Z]/.test(word))
    .map((word) => word[0])
    .join('')
    .slice(0, 3);
  return (
    <span
      aria-hidden
      className="grid size-14 shrink-0 place-items-center rounded-control bg-beetroot/10 text-lg font-extrabold tracking-tight text-beetroot"
    >
      {initials || name.slice(0, 1)}
    </span>
  );
}
