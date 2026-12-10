import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RETIRED_ROUTES } from '@/lib/retiredRoutes';

const source = readFileSync(resolve('src/App.tsx'), 'utf8');
const declaredRoutes = new Set(
  [...source.matchAll(/<Route\s+path="([^"]+)"/g)].map((match) => match[1])
);

function routeExists(path: string) {
  return [...declaredRoutes].some((route) => {
    const pattern = route
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/:[^/]+/g, '[^/]+')
      .replace('\\*', '.*');
    return new RegExp(`^${pattern}$`).test(path);
  });
}

describe('application route map', () => {
  it.each([
    '/',
    '/dashboard',
    '/profile/create',
    '/opportunities',
    '/jobs/example-job',
    '/apply/example-job',
    '/employer/jobs',
    '/employers',
    '/my-jobs',
    '/admin/jobs',
    '/talent',
    '/talent/requests',
    '/cv',
    '/cv/cover-letter',
    '/wri',
    '/welcome',
    '/about',
    '/contact',
  ])('has a declared destination for %s', (path) => {
    expect(routeExists(path)).toBe(true);
  });
});

describe('retired prototype routes (PDR-0025)', () => {
  it('renders every retired route as a redirect, never as a page', () => {
    for (const [from] of RETIRED_ROUTES) {
      expect(declaredRoutes.has(from), from).toBe(false);
    }
    expect(source).toContain('RETIRED_ROUTES.map');
  });

  it.each(RETIRED_ROUTES.map(([from, to]) => [from, to]))('sends %s to a working page (%s)', (_from, to) => {
    expect(routeExists(to)).toBe(true);
    expect(RETIRED_ROUTES.map(([retired]) => retired)).not.toContain(to);
  });
});
