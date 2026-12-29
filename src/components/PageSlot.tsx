import { Component, Suspense, type ReactNode } from 'react';
import { t } from '@/copy';
import { forgetFailures } from '@/lib/lazyPage';

/** Where a page goes: quiet while its file arrives, and a way forward if it cannot be fetched. */
class PageProblem extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(error: unknown) {
    // Only a file that could not be fetched is handled here. Any other fault is a bug and stays visible.
    if (!(error instanceof Error && /dynamically imported module|module script|Loading chunk/i.test(error.message))) throw error;
    return { failed: true };
  }
  componentWillUnmount() {
    if (this.state.failed) forgetFailures();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex min-h-[60vh] max-w-md flex-col items-start justify-center px-5">
        <p className="font-display text-2xl text-ink">{t('page.failed.title')}</p>
        <p className="mt-2 leading-relaxed text-ink/80">{t('page.failed.body')}</p>
        <button type="button" className="btn-copper mt-5" onClick={() => window.location.reload()}>{t('page.failed.action')}</button>
      </div>
    );
  }
}

export default function PageSlot({ children }: { children: ReactNode }) {
  return <PageProblem><Suspense fallback={<div aria-busy="true" className="min-h-screen" />}>{children}</Suspense></PageProblem>;
}
