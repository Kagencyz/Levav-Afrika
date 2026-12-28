// PDR-0032: talent sign the current Levav Pledge before anything else, and
// anyone setting up a talent profile or opening QuickWork signs it first
// (PDR-0064). Employers posting jobs are never asked. For QuickWork the server
// asks again (server/lib/requirePledge.ts).
import { Navigate, useLocation } from 'react-router';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { agreedWork, pledgeFirst, pledgeRequiredFor } from '@/lib/pledgeGate';

export default function PledgeGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const required = isAuthenticated && pledgeRequiredFor(location.pathname) && !agreedWork(location.pathname, location.search);
  const status = trpc.pledge.status.useQuery(undefined, { enabled: required, staleTime: 60_000, retry: 1 });

  if (!required || status.isError) return <>{children}</>;
  if (status.isPending) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" role="status">
        <Loader2 className="h-6 w-6 animate-spin text-[#8A4316]" aria-hidden="true" />
        <span className="sr-only">{t('pledge.loading')}</span>
      </div>
    );
  }
  // Talent must sign; anyone starting a talent profile or opening QuickWork signs first.
  if (!status.data.signed && (status.data.required || pledgeFirst(location.pathname))) {
    const next = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/pledge?next=${encodeURIComponent(next)}`} replace />;
  }
  return <>{children}</>;
}
