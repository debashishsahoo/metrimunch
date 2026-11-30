import { ExternalLink } from 'lucide-react';
import { formatDate } from '@/lib/format';

export interface SourceDocument {
  title: string | null;
  url: string | null;
  effectiveDate: string | null;
  retrievedAt: string;
  sourceName: string;
  /** Credit the source's licence asks for, shown with its data. */
  attribution?: string | null;
}

/** Where a set of values came from, with a link to the original where there is one. */
export function SourceCitation({ document }: { document: SourceDocument }) {
  return (
    <div className="text-sm">
      <p className="font-medium">
        {document.url ? (
          <a
            href={document.url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-line underline-offset-4 hover:text-beetroot"
          >
            {document.title ?? document.sourceName}
            <ExternalLink aria-hidden className="size-3.5" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          (document.title ?? document.sourceName)
        )}
      </p>
      <p className="text-ink-muted">
        {document.sourceName}
        {document.effectiveDate ? `, current at ${formatDate(document.effectiveDate)}` : ''}
      </p>
      {document.attribution ? <p className="text-ink-muted">{document.attribution}</p> : null}
    </div>
  );
}
