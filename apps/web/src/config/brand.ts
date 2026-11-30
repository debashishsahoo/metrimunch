/**
 * The single place that defines MetriMunch's identity. Renaming the product
 * or changing its colours starts here; CSS tokens in styles/tokens.css mirror
 * the colour values for use in Tailwind classes.
 */
export const brand = {
  name: 'MetriMunch',
  tagline: 'Eat smarter. Spend smarter.',
  description:
    'See what Australian meals, groceries and drinks give you in nutrition, and what they cost.',
  disclaimer:
    'MetriMunch is an independent project. It is not affiliated with, or endorsed by, any restaurant, retailer or brand shown.',
  colors: {
    paper: '#F4F7F5',
    ink: '#13231F',
    beetroot: '#A3195B',
    protein: '#0C736C',
    energy: '#9C5C00',
  },
} as const;
