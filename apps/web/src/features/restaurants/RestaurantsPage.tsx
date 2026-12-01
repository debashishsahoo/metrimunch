import { PageHeader } from '@/components/ui/PageHeader';
import { RestaurantList } from './RestaurantList';

export function RestaurantsPage() {
  return (
    <>
      <PageHeader title="Restaurants">
        Pick where you’re eating to see its menu, then build your order and watch the macros and
        price add up.
      </PageHeader>
      <RestaurantList />
    </>
  );
}
