import { trpc } from '@/providers/trpc';

/** How many bookings are waiting on the signed-in member, for the tab label. */
export function useBookingsWaiting() {
  const mine = trpc.booking.mine.useQuery(undefined, { staleTime: 60_000 });
  return mine.data?.waitingForMe ?? 0;
}

/** How many of the member's open tasks have offers to look at, for the tab and the notices page. */
export function useTasksWithOffers() {
  const all = trpc.offers.onMyTasks.useQuery(undefined, { staleTime: 60_000 });
  const rows = all.data ?? [];
  const settled = new Set(rows.filter((offer) => offer.state === 'chosen' || offer.state === 'agreed').map((offer) => offer.taskId));
  return new Set(rows.filter((offer) => offer.state === 'sent' && !settled.has(offer.taskId)).map((offer) => offer.taskId)).size;
}
