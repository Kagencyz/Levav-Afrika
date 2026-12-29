import { MARK, WORDMARK } from './logoPaths';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * What a visitor sees before the app has started (PDR-0066): the header, and on the home page its first
 * words. It uses the same classes as Navbar and Home, so nothing jumps when the real page takes over.
 */
export function firstScreen(hero: { lead: string; body: string } | null): string {
  const bar = '<div class="fixed top-0 left-0 right-0 z-[70] h-[72px] bg-paper/95 border-b border-rule"><div class="mx-auto flex h-full w-full max-w-[1400px] items-center justify-between px-5 sm:px-8">'
    + `<svg viewBox="0 0 1819 529" class="h-7 w-auto text-ink sm:h-8" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${MARK}"/><path d="${WORDMARK}" transform="translate(0 58)"/></svg></div></div>`;
  const opening = hero
    ? '<section class="bg-malachite text-paper"><div class="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-x-14 px-5 pb-10 pt-8 sm:px-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:grid-rows-[1fr_auto] lg:pb-14 lg:pt-10"><div class="lg:self-end">'
      + `<h1 class="text-balance font-display text-[clamp(2.6rem,5.6vw,5.5rem)] font-semibold leading-[0.95] tracking-[-0.05em]">${escape(hero.lead)}</h1>`
      + `<p class="mt-4 max-w-lg text-base leading-relaxed text-paper/85 sm:mt-6 sm:text-xl">${escape(hero.body)}</p>`
      + '<div class="mt-5 h-[3.75rem] max-w-xl rounded-2xl bg-white sm:mt-8"></div></div>'
      + '<div class="mt-6 h-[21rem] sm:h-[28rem] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:h-[clamp(30rem,72svh,42rem)]"><div class="h-[calc(100%-3rem)] rounded-2xl bg-[#0A4738]"></div></div><div class="mt-4 h-11 lg:mb-2 lg:mt-3"></div></div></section>'
    : '';
  return `<div class="relative min-h-screen bg-paper text-ink font-body">${bar}<main class="relative z-10 pt-[72px]">${opening}</main></div>`;
}
