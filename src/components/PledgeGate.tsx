// PDR-0032: a signed-in member with a talent profile who has not signed the
// current Levav Pledge is asked to sign it before anything else. Employers and
// QuickWork clients are never asked. This is a product step, not access
// control: it records a commitment, it does not protect data.
import { Navigate, useLocation } from 'react-router';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { pledgeRequiredFor } from '@/lib/pledgeGate';

export default function PledgeGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const required = isAuthenticated && pledgeRequiredFor(location.pathname);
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
  if (status.data.required && !status.data.signed) {
    const next = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/pledge?next=${encodeURIComponent(next)}`} replace />;
  }
  return <>{children}</>;
}
