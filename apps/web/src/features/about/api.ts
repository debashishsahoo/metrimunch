import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export interface PublicSource {
  slug: string;
  name: string;
  homepageUrl: string | null;
  accessNotes: string | null;
  attribution: string | null;
}

/** The real (non-sample) sources, with how each is collected and any credit it asks for. */
async function fetchSources(): Promise<PublicSource[]> {
  const { data, error } = await supabase
    .from('sources')
    .select('slug, name, homepage_url, access_notes, attribution')
    .eq('is_sample', false)
    .order('name');
  if (error) throw error;
  return data.map((row) => ({
    slug: row.slug,
    name: row.name,
    homepageUrl: row.homepage_url,
    accessNotes: row.access_notes,
    attribution: row.attribution,
  }));
}

export function usePublicSources() {
  return useQuery({ queryKey: ['public-sources'], queryFn: fetchSources });
}
