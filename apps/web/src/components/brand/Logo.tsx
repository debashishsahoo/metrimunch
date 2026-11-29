import { useId } from 'react';
import { brand } from '@/config/brand';
import { cn } from '@/lib/cn';

/**
 * The mark is a round dial with a bite taken out of it. The edge of the bite
 * carries measurement ticks, which is the whole idea in one shape: food you
 * eat, measured. Drawn with currentColor so it follows the surrounding text.
 */

const SIZE = 32;
const DISC = { cx: 16, cy: 16, r: 14 };
const BITE = { cx: 27.5, cy: 6.5, r: 8.5 };
const TICK_ANGLES_DEG = [100, 122, 144, 166, 188];

function tickLine(angleDeg: number, index: number) {
  const angle = (angleDeg * Math.PI) / 180;
  const inner = BITE.r + 1.2;
  const outer = inner + (index % 2 === 0 ? 3.2 : 2);
  return {
    x1: BITE.cx + inner * Math.cos(angle),
    y1: BITE.cy + inner * Math.sin(angle),
    x2: BITE.cx + outer * Math.cos(angle),
    y2: BITE.cy + outer * Math.sin(angle),
  };
}

interface LogoMarkProps {
  className?: string;
  title?: string;
}

export function LogoMark({ className, title }: LogoMarkProps) {
  const maskId = useId();
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className={cn('size-8', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <mask id={maskId}>
        <rect width={SIZE} height={SIZE} fill="white" />
        <circle cx={BITE.cx} cy={BITE.cy} r={BITE.r} fill="black" />
        {TICK_ANGLES_DEG.map((angle, index) => (
          <line
            key={angle}
            {...tickLine(angle, index)}
            stroke="black"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        ))}
      </mask>
      <circle {...DISC} fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}

interface LogoProps {
  className?: string;
}

export function Logo({ className }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-ink', className)}>
      <LogoMark className="text-beetroot" />
      <span className="text-xl font-extrabold tracking-[-0.03em]">{brand.name}</span>
    </span>
  );
}
