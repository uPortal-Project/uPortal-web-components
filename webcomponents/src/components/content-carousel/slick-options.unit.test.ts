import { describe, expect, it, vi } from 'vite-plus/test';
import { isHero, parseOptions, resolveOptions } from './slick-options';

describe('parseOptions', () => {
  it('reads JSON or an object', () => {
    expect(parseOptions('{"dots": true}')).toEqual({ dots: true });
    expect(parseOptions({ dots: true })).toEqual({ dots: true });
  });

  it('is empty for anything else', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect([parseOptions('{dots}'), parseOptions('[1]'), parseOptions(null)]).toEqual([{}, {}, {}]);
    expect(error).toHaveBeenCalledExactlyOnceWith('content-carousel: slick-options is not JSON');
    error.mockRestore();
  });
});

describe('resolveOptions', () => {
  it('has the defaults of slick', () => {
    expect(resolveOptions({}, 1000, 1000)).toEqual({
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
    });
  });

  it('takes the narrowest breakpoint above the width of the window', () => {
    const settings = {
      slidesToShow: 6,
      responsive: [
        { breakpoint: 1024, settings: { slidesToShow: 4 } },
        { breakpoint: '600', settings: { slidesToShow: 2, dots: true } },
        'nonsense',
        { breakpoint: 300 },
      ],
    };
    const shown = (width: number) => resolveOptions(settings, width, width).slidesToShow;
    expect([1200, 1024, 1023, 600, 599, 200].map(shown)).toEqual([6, 6, 4, 4, 2, 6]);
    expect(resolveOptions(settings, 500, 500).dots).toBe(true);
  });

  it('shows fewer slides when they would be too narrow', () => {
    const shown = (width: number) => resolveOptions({ slidesToShow: 6 }, width, width).slidesToShow;
    expect([1200, 390, 100, 0].map(shown)).toEqual([6, 2, 1, 6]);
  });

  it('corrects counts that make no sense', () => {
    const options = resolveOptions(
      { slidesToShow: 0, slidesToScroll: 'many', autoplaySpeed: 5, initialSlide: -1, dots: 'yes' },
      1000,
      1000,
    );
    expect(options).toMatchObject({
      slidesToShow: 1,
      slidesToScroll: 1,
      autoplaySpeed: 1000,
      initialSlide: 0,
      dots: false,
    });
  });
});

describe('isHero', () => {
  it('is one slide at a time in the site’s own settings', () => {
    expect(
      [{}, { slidesToShow: 1 }, { slidesToShow: '1' }, { slidesToShow: 3 }].map(isHero),
    ).toEqual([true, true, true, false]);
  });
});
