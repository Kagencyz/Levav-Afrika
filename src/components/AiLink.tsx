import { Link } from 'react-router';
import { t } from '@/copy';

/** Opens beside the form, so nothing typed is lost. */
export function AiLink() {
  return <Link to="/how-we-use-ai" target="_blank" className="inline-flex min-h-6 items-center font-medium text-[#8A4316] underline underline-offset-4">{t('ai.link')}</Link>;
}
