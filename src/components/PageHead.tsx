import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { t } from '@/copy';
import { setHead } from '@/lib/pageHead';
import { PUBLIC_PAGES, type PublicPath } from '@api/lib/publicPages';

/** Sits before the routes, so a page that sets its own title (a job, a CV) does so after this. */
export default function PageHead() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    // A job page describes itself once it has loaded.
    const page = PUBLIC_PAGES[path as PublicPath];
    setHead({ title: t(`seo.${page ?? 'home'}.title`), description: t(`seo.${page ?? 'home'}.description`), path, index: page !== undefined || /^\/jobs\/[^/]+$/.test(path) });
  }, [pathname]);
  return null;
}
