import { useState, useEffect, useRef } from 'react';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { Link, useLocation, useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ChevronDown, LayoutDashboard, ShieldCheck, LogOut, Bookmark, Briefcase, Target } from 'lucide-react';
import { Bell } from '@/components/Bell';
import { t, type CopyKey } from '@/copy';
import { useAuth } from '@/hooks/useAuth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * Grouped by audience. Every destination is a working page (PDR-0025): the
 * prototype surfaces (Feed, Learn, Impact) are not linked
 * until they are built, and the notification bell, which only ever showed
 * sample notifications, was removed rather than presented as working.
 */
const talentLinks: { label: CopyKey; path: string }[] = [
  { label: 'nav.findJobs', path: '/opportunities' },
  { label: 'nav.quickwork', path: '/quickwork' },
  { label: 'nav.beFound', path: '/profile/create' },
  { label: 'nav.cvBuilder', path: '/cv' },
  { label: 'practice.nav', path: '/levav28' },
  { label: 'wri.entry', path: '/wri' },
];

const employerLinks: { label: CopyKey; path: string }[] = [
  { label: 'nav.hiring', path: '/employers' },
  { label: 'landing.cta.employer', path: '/employer/jobs' },
  { label: 'nav.browseTalent', path: '/talent' },
];

function isGroupActive(pathname: string, links: { path: string }[]) {
  return links.some((l) => pathname === l.path || pathname.startsWith(`${l.path}/`));
}

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [talentMenuOpen, setTalentMenuOpen] = useState(false);
  const [employerMenuOpen, setEmployerMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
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

  const navLinkClass = (active: boolean) =>
    `relative px-3 py-2 text-sm font-medium transition-colors duration-200 rounded-md font-body ${
      active ? 'text-copper-deep' : 'text-ink-muted hover:text-ink'
    }`;

  // Fully controlled dropdowns (rather than Radix's own onSelect-driven
  // open/close) -- under concurrent rendering, closing the menu and firing
  // navigate() from the same Radix-internal event occasionally raced: the
  // URL updated but the route content and the menu's own closed state never
  // committed, leaving the previous page stuck on screen until a reload.
  // Closing the menu as its own explicit state update, then navigating on
  // the next tick once that's committed, removes the race entirely.
  const closeAllMenus = () => {
    setTalentMenuOpen(false);
    setEmployerMenuOpen(false);
    setAccountMenuOpen(false);
  };

  const handleNavigate = (path: string) => {
    closeAllMenus();
    setTimeout(() => navigate(path), 0);
  };

  const NavIndicator = () => (
    <motion.div
      layoutId="navbar-indicator"
      className="absolute bottom-0 left-3 right-3 h-[2px] bg-copper rounded-full"
      transition={{ type: 'spring', stiffness: 500, damping: 35 }}
    />
  );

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

          {/* Desktop Nav Links — hidden on mobile, flex on md+ */}
          <div className="hidden md:flex items-center gap-1">
            <Link to="/" className={navLinkClass(isHome)}>
              {t('nav.home')}
              {isHome && <NavIndicator />}
            </Link>

            <DropdownMenu open={talentMenuOpen} onOpenChange={setTalentMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  className={`${navLinkClass(isTalentGroupActive)} inline-flex items-center gap-1 data-[state=open]:text-ink`}
                >
                  {t('nav.forTalent')}
                  <ChevronDown size={14} className="transition-transform data-[state=open]:rotate-180" />
                  {isTalentGroupActive && <NavIndicator />}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="bg-paper text-ink border-rule shadow-lg min-w-[190px] p-1.5"
              >
                {talentLinks.map((link) => (
                  <DropdownMenuItem
                    key={link.path}
                    onSelect={() => handleNavigate(link.path)}
                    className={`font-body cursor-pointer ${
                      location.pathname.startsWith(link.path) ? 'text-copper-deep' : 'text-ink/80'
                    }`}
                  >
                    {t(link.label)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu open={employerMenuOpen} onOpenChange={setEmployerMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  className={`${navLinkClass(isEmployerGroupActive)} inline-flex items-center gap-1 data-[state=open]:text-ink`}
                >
                  {t('nav.forEmployers')}
                  <ChevronDown size={14} className="transition-transform data-[state=open]:rotate-180" />
                  {isEmployerGroupActive && <NavIndicator />}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="bg-paper text-ink border-rule shadow-lg min-w-[190px] p-1.5"
              >
                {employerLinks.map((link) => (
                  <DropdownMenuItem
                    key={link.path}
                    onSelect={() => handleNavigate(link.path)}
                    className={`font-body cursor-pointer ${
                      location.pathname.startsWith(link.path) ? 'text-copper-deep' : 'text-ink/80'
                    }`}
                  >
                    {t(link.label)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Link to="/about" className={navLinkClass(isAboutActive)}>
              {t('nav.about')}
              {isAboutActive && <NavIndicator />}
            </Link>
          </div>

          {/* Right Side: Bell + Auth — hidden on mobile, flex on md+ */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated && <Bell />}
            {isAuthenticated && user ? (
              <DropdownMenu open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors font-body rounded-full">
                    <div className="w-7 h-7 rounded-full bg-malachite flex items-center justify-center text-xs font-bold text-paper">
                      {user.firstName?.[0]}{user.lastName?.[0]}
                    </div>
                    <span>{user.firstName}</span>
                    <ChevronDown size={14} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-paper text-ink border-rule shadow-lg min-w-[200px] p-1.5">
                  <DropdownMenuItem onSelect={() => handleNavigate('/dashboard')} className="font-body cursor-pointer text-ink/80">
                    <LayoutDashboard size={15} className="mr-1" />
                    {t('nav.dashboard')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleNavigate('/matches')} className="font-body cursor-pointer text-ink/80">
                    <Target size={15} className="mr-1" />
                    {t('matches.nav')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleNavigate('/my-jobs')} className="font-body cursor-pointer text-ink/80">
                    <Bookmark size={15} className="mr-1" />
                    {t('jobs.nav.mine')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleNavigate('/employer/jobs')} className="font-body cursor-pointer text-ink/80">
                    <Briefcase size={15} className="mr-1" />
                    {t('jobs.nav.employer')}
                  </DropdownMenuItem>
                  {user.role === 'admin' && (
                    <DropdownMenuItem onSelect={() => handleNavigate('/admin/jobs')} className="font-body cursor-pointer text-ink/80">
                      <ShieldCheck size={15} className="mr-1" />
                      {t('jobs.admin.title')}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator className="bg-rule" />
                  <DropdownMenuItem
                    onSelect={() => {
                      closeAllMenus();
                      logout();
                      setTimeout(() => navigate('/'), 0);
                    }}
                    className="font-body cursor-pointer text-ink/80"
                  >
                    <LogOut size={15} className="mr-1" />
                    {t('nav.signOut')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="text-sm font-medium text-ink-muted hover:text-ink transition-colors font-body"
                >
                  {t('nav.signIn')}
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="btn-copper text-sm font-body"
                >
                  {t('nav.getStarted')}
                </Link>
              </>
            )}
          </div>

          {/* Mobile: Hamburger only — visible on mobile only */}
          <div className="flex md:hidden items-center">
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
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.menu.label')}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60] bg-paper overflow-y-auto md:hidden"
          >
            <div className="flex flex-col min-h-full pt-[88px] pb-8">
              {/* Link list — left-aligned rows with dividers */}
              <div className="flex-1 px-6">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ delay: 0.03, duration: 0.3, ease: [0.19, 1, 0.22, 1] }}
                >
                  <Link
                    to="/"
                    onClick={() => setMobileOpen(false)}
                    className={`block py-4 text-2xl font-semibold transition-colors font-display border-b border-rule ${
                      isHome ? 'text-copper-deep' : 'text-ink active:text-copper-deep'
                    }`}
                  >
                    {t('nav.home')}
                  </Link>
                </motion.div>

                {/* For Talent group */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ delay: 0.08, duration: 0.3 }}
                >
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
                </motion.div>

                {/* For Employers group */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ delay: 0.13, duration: 0.3 }}
                >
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
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ delay: 0.18, duration: 0.3 }}
                >
                  <Link
                    to="/about"
                    onClick={() => setMobileOpen(false)}
                    className={`block py-4 mt-5 text-2xl font-semibold transition-colors font-display border-b border-rule ${
                      isAboutActive ? 'text-copper-deep' : 'text-ink active:text-copper-deep'
                    }`}
                  >
                    {t('nav.about')}
                  </Link>
                </motion.div>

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
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ delay: 0.26, duration: 0.3 }}
                className="px-6 pt-4 bottom-nav-safe-pad"
              >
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
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
