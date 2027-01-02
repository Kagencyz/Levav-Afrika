import { LegalPage } from '@/components/LegalPage';

const SECTIONS = ['who', 'account', 'jobs', 'employers', 'quickwork', 'money', 'practice', 'content', 'not', 'law', 'change'] as const;

export default function Terms() {
  return <LegalPage page="terms" sections={SECTIONS} />;
}
