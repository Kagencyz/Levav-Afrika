import { t } from '@/copy';
import { useSlideshow } from '@/hooks/useSlideshow';
import type { PeopleSlide } from '@/lib/peopleSlides';
import { cn } from '@/lib/utils';
import { Photo } from './Photo';
import { SlideControls } from './SlideControls';

/** Four people side by side. One panel is open at a time; choosing another opens it. */
export function PeoplePanels({ slides, className }: { slides: PeopleSlide[]; className?: string }) {
  const { index, show, playing, canPlay, toggle } = useSlideshow(slides.length);
  return (
    <section aria-label={t('people.label')} className={cn('flex min-w-0 flex-col', className)}>
      <div className="flex min-h-0 flex-1 gap-1.5 sm:gap-2.5">
      {slides.map((slide, i) => {
        const open = i === index;
        return (
          <div
            key={slide.title}
            className={cn(
              'relative min-w-0 basis-0 overflow-hidden bg-[#0A4738] transition-[flex-grow,border-radius] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none',
              open ? 'grow-[7] rounded-bl-[3.5rem] rounded-br-2xl rounded-tl-2xl rounded-tr-[3.5rem] lg:rounded-bl-[5.5rem] lg:rounded-tr-[5.5rem]' : 'grow rounded-2xl',
            )}
          >
            <Photo picture={slide.picture} eager={i === 0} sizes="(min-width: 1024px) 480px, 70vw" />
            {open ? (
              <>
                <div aria-hidden="true" className="absolute inset-x-0 bottom-0 photo-scrim h-3/5" />
                <div className="page-enter absolute inset-x-0 bottom-0 px-4 pb-5 pl-6 sm:px-5 sm:pb-7 sm:pl-8 lg:pb-9 lg:pl-14 lg:pr-8">
                  <p className="font-display text-xl font-semibold leading-[1.06] tracking-[-0.03em] text-balance min-[360px]:text-2xl lg:text-4xl">{t(slide.title)}</p>
                  <p className="mt-2 hidden max-w-sm leading-relaxed text-paper/90 sm:block">{t(slide.body)}</p>
                </div>
              </>
            ) : (
              // The bars below do the same job for the keyboard, so these stay out of the tab order.
              <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => show(i)} className="absolute inset-0 bg-malachite/25 transition-colors hover:bg-transparent" />
            )}
          </div>
        );
      })}
      </div>
      {/* Outside the panels, so keyboard focus survives when a different one opens. */}
      <SlideControls slides={slides} index={index} playing={playing} canPlay={canPlay} onShow={show} onToggle={toggle} />
    </section>
  );
}
