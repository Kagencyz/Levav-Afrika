import { LegalPage } from '@/components/LegalPage';

const SECTIONS = ['who', 'keep', 'why', 'see', 'services', 'where', 'ai', 'cookies', 'long', 'rights', 'children'] as const;

export default function Privacy() {
  return <LegalPage page="privacy" sections={SECTIONS} />;
}
