// PDR-0064: tells a member about QuickWork while they are using Levav, wherever they are on it.
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';
import { trpc } from '@/providers/trpc';

export function useQuickworkNotices() {
  const { isAuthenticated } = useAuth();
  // Stops by itself while the page is in the background, to save data, and asks at once on return.
  return trpc.notices.unseen.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 60_000, refetchOnWindowFocus: true, staleTime: 30_000, retry: false });
}

export default function QuickworkPrompt() {
  const navigate = useNavigate();
  const onList = useLocation().pathname === '/notifications';
  const utils = trpc.useUtils();
  const { data } = useQuickworkNotices();
  const shown = useRef(new Set<string>());
  const markSeen = trpc.notices.markSeen.useMutation({ onSettled: () => { void utils.notices.unseen.invalidate(); void utils.notices.list.invalidate(); } });
  const seen = markSeen.mutate;

  useEffect(() => {
    const fresh = data?.latest.filter((notice) => !shown.current.has(notice.id)) ?? [];
    if (fresh.length === 0) return;
    for (const notice of fresh) shown.current.add(notice.id);
    // What is on screen may be out of date now.
    void utils.booking.mine.invalidate();
    void utils.offers.invalidate();
    void utils.quickwork.myTasks.invalidate();
    // The notifications page already shows them.
    if (onList) { void utils.notices.list.invalidate(); return; }
    const [first] = fresh;
    const one = fresh.length === 1 && data!.count === 1;
    toast(one ? t(`notice.${first!.kind}.line` as CopyKey, { title: first!.title }) : t('notice.many', { count: data!.count }), {
      id: 'quickwork-notice',
      duration: 15_000,
      closeButton: true,
      action: {
        label: t('notice.open'),
        onClick: () => {
          if (one) seen({ ids: [first!.id] });
          void navigate(one ? `/quickwork?tab=${first!.tab}` : '/notifications');
        },
      },
    });
  }, [data, navigate, onList, seen, utils]);

  return null;
}
