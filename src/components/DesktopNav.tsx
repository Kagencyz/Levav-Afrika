import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { m as motion } from 'framer-motion';
import { ChevronDown, LayoutDashboard, ShieldCheck, LogOut, Bookmark, Briefcase, Target } from 'lucide-react';
import { Bell } from '@/components/Bell';
import { t } from '@/copy';
import { useAuth } from '@/hooks/useAuth';
import { employerLinks, isGroupActive, talentLinks } from '@/lib/navLinks';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/** The menus for tablets and laptops. A phone never downloads them (PDR-0066). */
export default function DesktopNav({ part }: { part: 'links' | 'account' }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [talentMenuOpen, setTalentMenuOpen] = useState(false);
  const [employerMenuOpen, setEmployerMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const isHome = location.pathname === '/';
  const isTalentGroupActive = isGroupActive(location.pathname, talentLinks);
  const isEmployerGroupActive = isGroupActive(location.pathname, employerLinks);
  const isAboutActive = location.pathname.startsWith('/about');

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

  if (part === 'links') {
    return (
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
    );
  }
  return (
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
  );
}
