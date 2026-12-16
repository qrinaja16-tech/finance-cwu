import { AdminClient } from '@/components/AdminClient';
import { isAuthenticated } from '@/lib/auth';
import { getAdminOverview } from '@/lib/queries';
import type { AdminOverviewData } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const authenticated = await isAuthenticated('admin');
  let initialOverview: AdminOverviewData | null = null;
  let initialError: string | null = null;

  if (authenticated) {
    try {
      initialOverview = await getAdminOverview();
    } catch (err) {
      initialError =
        err instanceof Error ? err.message : 'Gagal memuat data admin dari TiDB Cloud.';
    }
  }

  return (
    <AdminClient
      initialAuthenticated={authenticated}
      initialOverview={initialOverview}
      initialError={initialError}
    />
  );
}
