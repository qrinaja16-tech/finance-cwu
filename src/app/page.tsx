import { PublicDashboard } from '@/components/PublicDashboard';
import { getFundSummary, getSuggestions } from '@/lib/queries';
import type { FundSummary, SuggestionRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let summary: FundSummary | null = null;
  let suggestions: SuggestionRecord[] = [];
  let initialError: string | null = null;

  try {
    const [summaryRes, suggestionsRes] = await Promise.all([getFundSummary(), getSuggestions()]);
    summary = summaryRes;
    suggestions = suggestionsRes;
  } catch (err) {
    initialError =
      err instanceof Error ? err.message : 'Gagal memuat data kas dari database TiDB Cloud.';
  }

  return (
    <PublicDashboard
      initialSummary={summary}
      initialSuggestions={suggestions}
      initialError={initialError}
    />
  );
}
