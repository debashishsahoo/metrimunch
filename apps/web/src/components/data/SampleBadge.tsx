/**
 * Shown on anything built from local fixture data so it can never be
 * mistaken for a verified figure.
 */
export function SampleBadge() {
  return (
    <span
      title="Invented values for local development"
      className="inline-flex items-center rounded-chip border border-dashed border-trust-estimated px-2 py-0.5 text-xs font-semibold text-trust-estimated"
    >
      Sample data
    </span>
  );
}
