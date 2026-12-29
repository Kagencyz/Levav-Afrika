import { Suspense, useState, useEffect, useRef } from 'react';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { Link, useLocation, useNavigate } from 'react-router';
import { Menu, X, ChevronDown, LayoutDashboard, ShieldCheck, LogOut, Bookmark, Briefcase, Target } from 'lucide-react';
import { Bell } from '@/components/Bell';
import { t, type CopyKey } from '@/copy';
import { useAuth } from '@/hooks/useAuth';
import { employerLinks, isGroupActive, talentLinks } from '@/lib/navLinks';
import { useDesktop } from '@/hooks/useDesktop';
import { page } from '@/lib/lazyPage';

export const DesktopNav = page<{ part: 'links' | 'account' }>(() => import('@/components/DesktopNav'), { optional: true });

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const desktop = useDesktop();
  // If the laptop menus cannot be fetched, the phone menu does their job at any width.
  const [plain, setPlain] = useState(false);
  useEffect(() => { if (desktop) DesktopNav.preload().then(() => setPlain(false), () => setPlain(true)); }, [desktop]);
  const { user, isAuthenticated, logout } = useAuth();
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const isHome = location.pathname === '/';
  const isTalentGroupActive = isGroupActive(location.pathname, talentLinks);
  const isEmployerGroupActive = isGroupActive(location.pathname, employerLinks);
  const isAboutActive = location.pathname.startsWith('/about');

  /* Lock body scroll when mobile menu is open */
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  /* Close mobile menu on route change */
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  /* Return focus to the trigger button when the menu closes — only after it
     was actually open, so the button is not focused (and ringed) on load. */
  const wasMobileOpen = useRef(false);
  useEffect(() => {
    if (wasMobileOpen.current && !mobileOpen && menuTriggerRef.current) {
      menuTriggerRef.current.focus();
    }
    wasMobileOpen.current = mobileOpen;
  }, [mobileOpen]);

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-[70] h-[72px] bg-paper/95 backdrop-blur-md border-b border-rule">
        <div className="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between px-5 sm:px-8">
          {/* Logo */}
          <Link
            to="/"
            aria-label={t('nav.home.label')}
            className="flex shrink-0 items-center rounded-md text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper"
          >
            <LevavLogo variant="compact" decorative className="h-7 w-auto sm:h-8" />
          </Link>

          {desktop && <Suspense fallback={null}><DesktopNav part="links" /></Suspense>}

          {desktop && <Suspense fallback={null}><DesktopNav part="account" /></Suspense>}

          {/* Mobile: Hamburger only — visible on mobile only */}
          <div className={`flex items-center ${plain ? '' : 'md:hidden'}`}>
            {isAuthenticated && <Bell />}
            <button
              ref={menuTriggerRef}
              className="flex items-center justify-center w-11 h-11 -mr-1.5 text-ink rounded-xl active:bg-ink/[0.06] transition-colors touch-manipulation"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? t('nav.menu.close') : t('nav.menu.open')}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              {mobileOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Overlay */}
        {mobileOpen && (
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.menu.label')}
            className={`menu-open fixed inset-0 z-[60] bg-paper overflow-y-auto ${plain ? '' : 'md:hidden'}`}
          >
            <div className="flex flex-col min-h-full pt-[88px] pb-8">
              {/* Link list — left-aligned rows with dividers */}
              <div className="flex-1 px-6">
                <div className="menu-row" style={{ animationDelay: '30ms' }}>
                  <Link
                    to="/"
                    onClick={() => setMobileOpen(false)}
                    className={`block py-4 text-2xl font-semibold transition-colors font-display border-b border-rule ${
                      isHome ? 'text-copper-deep' : 'text-ink active:text-copper-deep'
                    }`}
                  >
                    {t('nav.home')}
                  </Link>
                </div>

                {/* For Talent group */}
                <div className="menu-row" style={{ animationDelay: '80ms' }}>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink/65 pt-5 pb-1.5">
                    {t('nav.forTalent')}
                  </p>
                  {talentLinks.map((link) => {
                    const active = location.pathname.startsWith(link.path);
                    return (
                      <Link
                        key={link.path}
                        to={link.path}
                        onClick={() => setMobileOpen(false)}
                        className={`block py-3 text-xl font-medium transition-colors font-display border-b border-rule ${
                          active ? 'text-copper-deep' : 'text-ink active:text-copper-deep'
                        }`}
                      >
                        {t(link.label)}
                      </Link>
                    );
                  })}
                </div>

                {/* For Employers group */}
                <div className="menu-row" style={{ animationDelay: '130ms' }}>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink/65 pt-5 pb-1.5">
                    {t('nav.forEmployers')}
                  </p>
                  {employerLinks.map((link) => {
                    const active = location.pathname.startsWith(link.path);
                    return (
                      <Link
                        key={link.path}
                        to={link.path}
                        onClick={() => setMobileOpen(false)}
                        className={`block py-3 text-xl font-medium transition-colors font-display border-b border-rule ${
                          active ? 'text-copper-deep' : 'text-ink active:text-copper-deep'
                        }`}
                      >
                        {t(link.label)}
                      </Link>
                    );
                  })}
                </div>

                <div className="menu-row" style={{ animationDelay: '180ms' }}>
                  <Link
                    to="/about"
                    onClick={() => setMobileOpen(false)}
                    className={`block py-4 mt-5 text-2xl font-semibold transition-colors font-display border-b border-rule ${
                      isAboutActive ? 'text-copper-deep' : 'text-ink active:text-copper-deep'
                    }`}
                  >
                    {t('nav.about')}
                  </Link>
                </div>

                {isAuthenticated && (
                  <div className="mt-2">
                    {[
                    { to: '/matches', text: t('matches.nav') },
                    { to: '/my-jobs', text: t('jobs.nav.mine') },
                    { to: '/profile/create#requests', text: t('nav.requests') },
                      { to: '/employer/jobs', text: t('jobs.nav.employer') },
                      ...(user?.role === 'admin' ? [{ to: '/admin/jobs', text: t('jobs.admin.title') }] : []),
                    ].map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        className="block py-3 text-lg font-medium text-ink/65 active:text-copper-deep font-body border-b border-rule"
                      >
                        {item.text}
                      </Link>
                    ))}
                  </div>
                )}

              </div>

              {/* Pinned bottom action — one secondary link, one primary button */}
              <div className="menu-row px-6 pt-4 bottom-nav-safe-pad" style={{ animationDelay: '260ms' }}>
                {isAuthenticated ? (
                  <>
                    <button
                      onClick={() => {
                        setMobileOpen(false);
                        logout();
                        navigate('/');
                      }}
                      className="block w-full text-center text-sm font-medium text-ink/65 active:text-ink font-body mb-3"
                    >
                      {t('nav.signOut')}
                    </button>
                    <Link
                      to="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="btn-copper block w-full text-center font-body py-4 text-base"
                    >
                      {t('nav.dashboard')}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to="/auth"
                      onClick={() => setMobileOpen(false)}
                      className="block w-full text-center text-sm font-medium text-ink/65 active:text-ink font-body mb-3"
                    >
                      {t('nav.signIn')}
                    </Link>
                    <Link
                      to="/auth?mode=signup"
                      onClick={() => setMobileOpen(false)}
                      className="btn-copper block w-full text-center font-body py-4 text-base"
                    >
                      {t('nav.getStarted')}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
