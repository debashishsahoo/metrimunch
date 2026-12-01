import { brandLogos } from '@/config/logos';
import { cn } from '@/lib/cn';

const sizes = {
  sm: 'h-9 w-12 rounded-[0.6rem] p-1.5',
  md: 'h-14 w-[4.5rem] rounded-control p-2',
} as const;

/** A restaurant's or retailer's logo on its tile, or its initials when we have no logo. */
export function VendorMark({
  slug,
  name,
  size = 'md',
  className,
}: {
  slug: string;
  name: string;
  size?: keyof typeof sizes;
  className?: string;
}) {
  const logo = brandLogos[slug];
  const box = cn('grid shrink-0 place-items-center', sizes[size], className);

  if (logo) {
    return (
      <span
        aria-hidden
        className={cn(box, 'ring-1 ring-line')}
        style={{ background: logo.background }}
      >
        <img
          src={logo.src}
          alt=""
          className="max-h-full max-w-full object-contain"
          loading="lazy"
        />
      </span>
    );
  }
  const initials = name
    .split(/\s+/)
    .filter((word) => /^[A-Z]/.test(word))
    .map((word) => word[0])
    .join('')
    .slice(0, 3);
  return (
    <span
      aria-hidden
      className={cn(
        box,
        'bg-beetroot/10 font-extrabold tracking-tight text-beetroot',
        size === 'md' ? 'text-lg' : 'text-sm',
      )}
    >
      {initials || name.slice(0, 1)}
    </span>
  );
}
