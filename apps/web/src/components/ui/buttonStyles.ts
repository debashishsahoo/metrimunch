import { cva } from 'class-variance-authority';

export const buttonStyles = cva(
  'inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-beetroot text-on-beetroot hover:bg-beetroot-strong',
        secondary: 'border border-line bg-surface text-ink hover:border-ink-muted',
        quiet: 'text-ink-muted hover:bg-sunken hover:text-ink',
      },
      size: {
        md: 'min-h-11 rounded-control px-4 text-[0.95rem]',
        lg: 'min-h-13 rounded-control px-5 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);
