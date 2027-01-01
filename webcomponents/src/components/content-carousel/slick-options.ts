import { isObject, listIn, type JsonObject } from '../../lib/guards';

/**
 * The carousel's settings, in the names and with the defaults of the slick library that the Vue 2
 * carousel used: https://kenwheeler.github.io/slick/#settings. docs/content-carousel.md lists the
 * settings that have an effect.
 */
export interface SlickOptions {
  readonly slidesToShow: number;
  readonly slidesToScroll: number;
  readonly infinite: boolean;
  readonly arrows: boolean;
  readonly dots: boolean;
  readonly autoplay: boolean;
  readonly autoplaySpeed: number;
  readonly initialSlide: number;
  readonly variableWidth: boolean;
  /** Whether a mouse can drag the slides. */
  readonly draggable: boolean;
  /** Whether a finger can. */
  readonly swipe: boolean;
}

const DEFAULTS: SlickOptions = {
  slidesToShow: 1,
  slidesToScroll: 1,
  infinite: true,
  arrows: true,
  dots: false,
  autoplay: false,
  autoplaySpeed: 3000,
  initialSlide: 0,
  variableWidth: false,
  draggable: true,
  swipe: true,
};

/**
 * The narrowest a slide gets when the site sets no `responsive` options, with its margins, and the
 * width that the arrows take from the carousel.
 */
const NARROWEST_SLIDE = 120;
const ARROWS = 68;

export type Settings = JsonObject;

/** Reads the `slick-options` attribute or property; options that are not JSON count as none. */
export function parseOptions(value: unknown): Settings {
  if (typeof value !== 'string') {
    return isObject(value) ? value : {};
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return isObject(parsed) ? parsed : {};
  } catch {
    console.error('content-carousel: slick-options is not JSON');
    return {};
  }
}

/** The settings of the narrowest breakpoint that is wider than the window. */
function responsiveSettings(settings: Settings, windowWidth: number): Settings {
  const breakpoints = listIn(settings['responsive']);
  const [match] = breakpoints
    .filter(isObject)
    .filter(({ breakpoint }) => windowWidth < Number(breakpoint))
    .toSorted((a, b) => Number(a['breakpoint']) - Number(b['breakpoint']));
  return isObject(match?.['settings']) ? match['settings'] : {};
}

function count(value: unknown, fallback: number, least: number): number {
  const parsed = Math.floor(Number(value ?? fallback));
  return Number.isFinite(parsed) ? Math.max(least, parsed) : fallback;
}

/** The settings that apply in a window and a carousel of these widths. */
export function resolveOptions(
  settings: Settings,
  windowWidth: number,
  carouselWidth: number,
): SlickOptions {
  const merged = { ...settings, ...responsiveSettings(settings, windowWidth) };
  const flag = (
    name: 'infinite' | 'arrows' | 'dots' | 'autoplay' | 'variableWidth' | 'draggable' | 'swipe',
  ) => (typeof merged[name] === 'boolean' ? merged[name] : DEFAULTS[name]);
  const wanted = count(merged['slidesToShow'], DEFAULTS.slidesToShow, 1);
  const fitting =
    settings['responsive'] === undefined && carouselWidth > 0
      ? Math.max(1, Math.floor((carouselWidth - ARROWS) / NARROWEST_SLIDE))
      : wanted;
  return {
    slidesToShow: Math.min(wanted, fitting),
    slidesToScroll: count(merged['slidesToScroll'], DEFAULTS.slidesToScroll, 1),
    infinite: flag('infinite'),
    arrows: flag('arrows'),
    dots: flag('dots'),
    autoplay: flag('autoplay'),
    autoplaySpeed: count(merged['autoplaySpeed'], DEFAULTS.autoplaySpeed, 1000),
    initialSlide: count(merged['initialSlide'], DEFAULTS.initialSlide, 0),
    variableWidth: flag('variableWidth'),
    draggable: flag('draggable'),
    swipe: flag('swipe'),
  };
}

/** Whether the carousel shows one large picture at a time, whatever fits. */
export function isHero(settings: Settings): boolean {
  return count(settings['slidesToShow'], DEFAULTS.slidesToShow, 1) === 1;
}
