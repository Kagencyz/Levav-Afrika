import { t } from '@/copy';
import { CAPABILITIES, type CapabilityStatus } from '@/lib/capabilities';

const STATUS_KEY: Record<CapabilityStatus, 'capabilities.status.live' | 'capabilities.status.in_build' | 'capabilities.status.not_connected' | 'capabilities.status.coming_soon'> = {
  live: 'capabilities.status.live',
  in_build: 'capabilities.status.in_build',
  not_connected: 'capabilities.status.not_connected',
  coming_soon: 'capabilities.status.coming_soon',
};

const STATUS_CLASS: Record<CapabilityStatus, string> = {
  live: 'text-copper-deep',
  in_build: 'text-ink-muted',
  not_connected: 'text-ink-muted',
  coming_soon: 'text-ink-muted',
};

export default function Capabilities() {
  return (
    <main className="mx-auto max-w-4xl px-5 pb-24 pt-16 sm:px-8">
      <p className="text-sm uppercase tracking-[0.12em] text-copper-deep">{t('capabilities.eyebrow')}</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-[-0.04em] text-ink sm:text-5xl">{t('capabilities.title')}</h1>
      <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-muted">{t('capabilities.intro')}</p>
      <ul className="mt-12 divide-y divide-rule border-t border-rule">
        {CAPABILITIES.map((c) => (
          <li key={c.id} className="grid gap-2 py-6 sm:grid-cols-12 sm:items-start sm:gap-6">
            <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-ink sm:col-span-4">{t(c.title)}</h2>
            <p className="text-base leading-relaxed text-ink-muted sm:col-span-6">{t(c.body)}</p>
            <p className={`text-sm font-medium sm:col-span-2 sm:text-right ${STATUS_CLASS[c.status]}`}>{t(STATUS_KEY[c.status])}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
