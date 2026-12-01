import type { VerificationStatus } from './types';

interface StatusPresentation {
  label: string;
  description: string;
  dotClass: string;
}

/** How each verification status is named and explained to people. */
export const verificationPresentation: Record<VerificationStatus, StatusPresentation> = {
  official: {
    label: 'Official',
    description: 'Published by the restaurant, retailer or manufacturer.',
    dotClass: 'bg-trust-official',
  },
  official_derived: {
    label: 'Derived',
    description: 'Calculated exactly from official figures.',
    dotClass: 'bg-trust-derived',
  },
  manually_verified: {
    label: 'Checked by hand',
    description: 'Transcribed and checked against the official source.',
    dotClass: 'bg-trust-official',
  },
  third_party: {
    label: 'Third-party',
    description: 'From another database, not the business itself.',
    dotClass: 'bg-trust-manual',
  },
  manually_collected: {
    label: 'Collected by hand',
    description: 'Recorded from a named store, listing or receipt.',
    dotClass: 'bg-trust-manual',
  },
  estimated: {
    label: 'Estimated',
    description: 'Calculated using an assumption.',
    dotClass: 'bg-trust-estimated',
  },
  unverified: {
    label: 'Unverified',
    description: 'Collected but not yet checked.',
    dotClass: 'bg-trust-unavailable',
  },
};

/** A status's short name, including "not published" for values that don't exist. */
export function statusLabel(status: VerificationStatus | 'unavailable'): string {
  return status === 'unavailable' ? 'Not published' : verificationPresentation[status].label;
}
