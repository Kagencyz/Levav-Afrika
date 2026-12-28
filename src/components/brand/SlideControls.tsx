import { t } from '@/copy';
import { SLIDE_MS } from '@/hooks/useSlideshow';
import type { PeopleSlide } from '@/lib/peopleSlides';

interface Props {
  slides: PeopleSlide[];
  index: number;
  playing: boolean;
  onShow: (index: number) => void;
}

/** One bar per picture. Choosing one also stops the pictures from moving on. */
export function SlideControls({ slides, index, playing, onShow }: Props) {
  return (
    <div className="flex items-center gap-1.5">
      {slides.map((slide, i) => (
        <button
          key={slide.title}
          type="button"
          onClick={() => onShow(i)}
          aria-label={t('people.goto', { number: i + 1, total: slides.length, title: t(slide.title) })}
          aria-current={i === index ? 'true' : undefined}
          className={`flex h-11 items-center transition-[width] duration-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper ${i === index ? 'w-14' : 'w-6'}`}
        >
          <span className="h-1 w-full overflow-hidden rounded-full bg-paper/45">
            {i === index && (
              <span
                key={`${index}-${playing}`}
                style={{ '--slide-ms': `${SLIDE_MS}ms` } as React.CSSProperties}
                className={`block h-full rounded-full bg-paper ${playing ? 'slide-fill' : ''}`}
              />
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
