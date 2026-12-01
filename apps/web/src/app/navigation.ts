import {
  BookOpen,
  Compass,
  Sparkles,
  UserRound,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';

export interface NavDestination {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** The top-level destinations, shared by the mobile tab bar and the desktop rail. */
export const destinations: NavDestination[] = [
  { to: '/restaurants', label: 'Eat out', icon: UtensilsCrossed },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/optimise', label: 'Optimise', icon: Sparkles },
  { to: '/diary', label: 'Diary', icon: BookOpen },
  { to: '/you', label: 'You', icon: UserRound },
];
