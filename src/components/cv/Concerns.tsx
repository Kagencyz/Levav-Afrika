// PDR-0053: what an employer would doubt. Shown as advice in the member's own words; it blocks nothing.
import { AlertTriangle } from 'lucide-react';
import { t, type CopyKey } from '@/copy';
import type { RuleFinding } from '@/lib/cvCheck';

export interface AiConcern { kind: 'unproven' | 'conflict' | 'vague'; quote: string; why: string | null }

const ruleText = (finding: RuleFinding) => finding.rule === 'proof'
  ? finding.items.length > 1 ? t('check.proof.many') : t('check.proof', { items: finding.items.join('; ') })
  : finding.covered === 0 ? t('check.years.none', { quote: finding.quote }) : t(finding.covered === 1 ? 'check.years.one' : 'check.years', { quote: finding.quote, covered: finding.covered });

/** The AI's list without what the rules already say. */
export const withoutRepeatsOf = (rules: RuleFinding[], concerns: AiConcern[]) =>
  concerns.filter(({ quote }) => !rules.some((rule) => rule.rule === 'years' && quote.toLowerCase().includes(rule.quote.toLowerCase())));

export function Concerns({ rules, concerns = [], level: Heading = 'h3' }: { rules: RuleFinding[]; concerns?: AiConcern[]; level?: 'h3' | 'h4' }) {
  const mine = withoutRepeatsOf(rules, concerns);
  if (rules.length + mine.length === 0) return null;
  return (
    <div className="mt-5 rounded-2xl border border-[#A8541F]/40 bg-[#A8541F]/[0.06] p-5">
      <Heading className="flex items-center gap-2 font-display text-lg font-semibold text-ink"><AlertTriangle size={18} aria-hidden="true" className="shrink-0 text-[#8A4316]" /> {t('check.title')}</Heading>
      <p className="mt-1 text-sm text-ink/80">{t('check.body')}</p>
      <ul className="mt-3 divide-y divide-rule">
        {rules.map((finding) => <li key={finding.rule} className="py-3 leading-relaxed text-ink [overflow-wrap:anywhere]">{ruleText(finding)}{finding.rule === 'proof' && finding.items.length > 1 && <ul className="mt-2 list-disc space-y-1 pl-5">{finding.items.map((item) => <li key={item}>{item}</li>)}</ul>}</li>)}
        {mine.map((item) => (
          <li key={item.quote} className="py-3 leading-relaxed text-ink [overflow-wrap:anywhere]">
            <span className="block font-semibold">“{item.quote}”</span>
            <span className="block">{item.why ?? t(`check.kind.${item.kind}` as CopyKey)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
