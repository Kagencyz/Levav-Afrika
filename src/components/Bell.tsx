import { Bell as BellIcon } from 'lucide-react';
import { Link } from 'react-router';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { useBookingsWaiting } from '@/components/quickwork/Booking';
import { useQuickworkNotices } from '@/components/QuickworkPrompt';

/** What is waiting for the member: people first, then new matches. */
export function useWaiting() {
  const alerts = trpc.alerts.summary.useQuery(undefined, { staleTime: 5 * 60_000, refetchOnWindowFocus: true, retry: false });
  const bookings = useBookingsWaiting();
  const updates = useQuickworkNotices().data?.count ?? 0;
  const requests = alerts.data?.requests ?? 0;
  const newMatches = alerts.data?.newMatches ?? 0;
  // A booking that waits usually has a notice too, so the larger of the two, not both.
  return { bookings, requests, newMatches, total: Math.max(bookings, updates) + requests + newMatches };
}

export function Bell() {
  const { total } = useWaiting();
  return (
    <Link to="/notifications" aria-label={total > 0 ? t('alerts.bell.count', { count: total }) : t('alerts.title')} className="relative grid h-11 w-11 place-items-center rounded-full text-ink transition-colors hover:bg-ink/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper">
      <BellIcon size={20} aria-hidden="true" />
      {total > 0 && <span aria-hidden="true" className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-copper-deep px-1 text-[0.7rem] font-semibold tabular-nums text-white">{total > 99 ? '99+' : total}</span>}
    </Link>
  );
}
