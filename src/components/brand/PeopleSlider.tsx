import { t } from '@/copy';
import { useSlideshow } from '@/hooks/useSlideshow';
import type { PeopleSlide } from '@/lib/peopleSlides';
import { Photo } from './Photo';
import { SlideControls } from './SlideControls';

/** One tall picture at a time, beside the sign-in form. On laptops its two round corners repeat
 *  the shape of the Levav mark. Only the first picture loads at once; the next follows it. */
export function PeopleSlider({ slides, compact = false }: { slides: PeopleSlide[]; /** Phones: a short frame with no words, so faces stay clear above a long form. */ compact?: boolean }) {
  const { index, show, playing, canPlay, toggle } = useSlideshow(slides.length);
  const next = (index + 1) % slides.length;
  return (
    <section aria-label={t('people.label')} className="relative h-full overflow-hidden bg-malachite text-paper lg:rounded-bl-[6rem] lg:rounded-tr-[6rem]">
      {slides.map((slide, i) =>
        i === index || i === next || i < index ? (
          <div key={slide.title} aria-hidden={i !== index} className={`absolute inset-0 transition-opacity duration-1000 ease-out motion-reduce:transition-none ${i === index ? 'opacity-100' : 'opacity-0'}`}>
            <Photo picture={slide.picture} eager={i === 0} sizes="(min-width: 1024px) 52vw, 100vw" />
          </div>
        ) : null,
      )}
      <div aria-hidden="true" className={`photo-scrim absolute inset-x-0 bottom-0 lg:h-[70%] ${compact ? 'h-2/5' : 'h-[65%]'}`} />
      <div className="absolute inset-x-0 bottom-0 px-5 pb-9 sm:px-8 lg:pb-9 lg:pl-20 lg:pr-12">
        <div key={index} className={`page-enter ${compact ? 'max-lg:sr-only' : ''}`}>
          <p className="max-w-[14ch] font-display text-[1.75rem] font-semibold leading-[1.02] tracking-[-0.035em] text-balance max-lg:max-w-none lg:text-[clamp(2.75rem,4.4vw,4.5rem)]">{t(slides[index]!.title)}</p>
          <p className="mt-4 hidden max-w-md text-lg leading-relaxed text-paper/90 lg:block">{t(slides[index]!.body)}</p>
        </div>
        <div className="lg:mt-4">
          <SlideControls slides={slides} index={index} playing={playing} canPlay={canPlay} onShow={show} onToggle={toggle} />
        </div>
      </div>
    </section>
  );
}
