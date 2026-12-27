import { Pause, Play } from 'lucide-react';
import { t } from '@/copy';
import { SLIDE_MS } from '@/hooks/useSlideshow';
import type { PeopleSlide } from '@/lib/peopleSlides';

interface Props {
  slides: PeopleSlide[];
  index: number;
  playing: boolean;
  canPlay: boolean;
  onShow: (index: number) => void;
  onToggle: () => void;
}

/** One bar per picture, and a pause button for anyone who wants the pictures to stay still. */
export function SlideControls({ slides, index, playing, canPlay, onShow, onToggle }: Props) {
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
      {canPlay && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={playing ? t('people.pause') : t('people.play')}
          className="ml-1 grid h-11 w-11 place-items-center rounded-full text-paper hover:bg-paper/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper"
        >
          {playing ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}
