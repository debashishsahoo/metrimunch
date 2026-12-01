/**
 * Brand logos, by vendor slug, from each brand's own website (see About:
 * "Where our numbers come from"). They're the brands' trademarks, shown only to
 * identify them. Logos made for a dark header sit on that brand's own colour.
 */
export interface BrandLogo {
  src: string;
  /** The tile behind the logo. */
  background: string;
}

const light = '#ffffff';

export const brandLogos: Record<string, BrandLogo> = {
  'guzman-y-gomez': { src: '/logos/guzman-y-gomez.svg', background: '#171717' },
  subway: { src: '/logos/subway.png', background: light },
  zambrero: { src: '/logos/zambrero.svg', background: '#083323' },
  'mad-mex': { src: '/logos/mad-mex.png', background: light },
  grilld: { src: '/logos/grilld.svg', background: light },
  coles: { src: '/logos/coles.svg', background: light },
  'dan-murphys': { src: '/logos/dan-murphys.svg', background: '#1c4220' },
};
