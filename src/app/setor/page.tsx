import { SetorClient } from '@/components/SetorClient';
import { isAuthenticated } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function SetorPage() {
  const authenticated = await isAuthenticated('treasurer');
  return <SetorClient initialAuthenticated={authenticated} />;
}
