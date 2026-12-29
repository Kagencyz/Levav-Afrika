import { Outlet, useLocation } from 'react-router';
import Navbar from './Navbar';
import Footer from './Footer';
import MobileBottomNav from './MobileBottomNav';
import OfflineBanner from './OfflineBanner';
import SyncQueue from './SyncQueue';
import RouteLoadingBar from './RouteLoadingBar';
import { useRef } from 'react';
import PageSlot from './PageSlot';
import PledgeGate from './PledgeGate';
import QuickworkPrompt from './QuickworkPrompt';
import { SmoothScroll } from './motion/SmoothScroll';

export default function Layout() {
  const location = useLocation();
  // The first page is already on screen (vite.config.ts), so only later ones rise into place.
  const first = useRef(location.pathname);
  const moved = useRef(false);
  if (location.pathname !== first.current) moved.current = true;

  return (
    <div className="relative min-h-screen bg-paper text-ink font-body">
      {/* Slim top progress bar on every route change. Route transitions here
          are plain synchronous renders (no page-transition animation
          wrapper — see git history for why that was removed), and some
          pages are heavy enough to take a couple of seconds to mount,
          longer on an underpowered phone. With no feedback during that
          gap the app looked frozen; this makes navigation always visibly
          "doing something" regardless of how long the render takes. */}
      <RouteLoadingBar />

      {/* Inertial scroll on pointer devices; also resets scroll on page change. */}
      <SmoothScroll />


      {/* Offline indicator banner */}
      <OfflineBanner />

      {/* Fixed navbar */}
      <Navbar />

      <main className="relative z-10 pt-[72px] pb-20 md:pb-0 flex-1 min-h-0 pb-safe">
        {/* Entrance only, in CSS: no exit gating, so navigation can never wait
            on an animation (see a8266d9 for why AnimatePresence was removed). */}
        <div key={location.pathname} className={moved.current ? 'page-enter' : undefined}>
          <PageSlot>
            <PledgeGate>
              <Outlet />
            </PledgeGate>
          </PageSlot>
        </div>
      </main>

      {/* Footer — extra bottom padding on mobile to avoid bottom nav overlap */}
      <div className="bg-ink pb-20 md:pb-0">
        <Footer />
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav />

      <QuickworkPrompt />

      {/* Floating sync queue panel */}
      <SyncQueue />
    </div>
  );
}
