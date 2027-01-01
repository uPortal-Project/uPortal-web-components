import { css, unsafeCSS } from 'lit';

/** Passed to `css` as a whole, so that the names of the CSS variables stay searchable. */
const cardRules = (prefix: string, height: string) => `
    ${prefix}.slick-item {
        display: flex;
        flex-direction: column;
        height: var(--cc-slick-item-height, ${height});
    }

    ${prefix}.slick-item :is(.slick-item-description, .slick-image, .slick-title) {
        box-sizing: border-box;
        flex-shrink: 0;
    }

    ${prefix}.slick-item .slick-item-description {
        order: var(--cc-description-order, 2);
        flex: var(--cc-description-flex, 2);
        display: var(--cc-description-display, block);
        min-height: 9rem;
        margin: var(--cc-description-margin, 0);
        padding: var(--cc-description-padding, 8px);
        color: var(--cc-description-textcolor, inherit);
        background: var(--cc-description-bgcolor, #fff);
        border-top: var(--cc-description-border-top, none);
        border-bottom: var(--cc-description-border-bottom, none);
    }

    ${prefix}.slick-item.has-image .slick-item-description {
        display: var(--cc-description-display, none);
    }

    ${prefix}.slick-item.has-image .slick-image {
        order: var(--cc-image-order, 1);
        flex: var(--cc-image-flex, 0 0 auto);
        display: var(--cc-image-display, block);
        width: 100%;
        height: var(--cc-image-height, 160px);
        min-height: var(--cc-image-min-height, 5rem);
        max-height: var(--cc-image-max-height, none);
        margin: var(--cc-image-margin, 0);
        padding: var(--cc-image-padding, 0);
        overflow: hidden;
        background: var(--cc-image-bgcolor, #ccc);
        object-fit: cover;
    }

    ${prefix}.slick-item .slick-image > img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    ${prefix}.slick-item .slick-title {
        order: var(--cc-title-order, 3);
        flex: var(--cc-title-flex, 1);
        display: var(--cc-title-display, block);
        margin: var(--cc-title-margin, 0);
        padding: var(--cc-title-padding, 10px);
        overflow: var(--cc-title-overflow, visible);
        overflow-wrap: anywhere;
        text-overflow: var(--cc-title-text-overflow, clip);
        white-space: var(--cc-title-white-space, normal);
        color: var(--cc-title-fg-color, #333);
        background: var(--cc-title-bgcolor, #fff);
        border-top: var(--cc-title-border-top, 1px solid rgb(0 0 0 / 12.5%));
        border-bottom: var(--cc-title-border-bottom, 0);
    }

  ${prefix}.slick-item .slick-title a {
    color: var(--cc-title-fg-link-color, #333);
  }
`;

/**
 * The card styles for slides that are the page's own elements (`type="passthrough"`). A shadow
 * root cannot style what is inside them, so the carousel adds this sheet to the page's root.
 */
export const pageCardRules = `${cardRules('content-carousel > ', 'auto')}
  content-carousel[fit-to-container]:not([fit-to-container='false']) > :not([slot]) img {
    width: 100%;
    object-fit: cover;
    vertical-align: middle;
  }
`;

export const carouselStyles = css`
  .slick-container {
    position: relative;
    outline-offset: 2px;
  }

  .heading {
    margin: 1em 0;
    font-size: 1.17em;
    font-weight: bold;
  }

  .slick-inner {
    position: relative;
    padding-inline: 1%;
  }

  .slick-inner.with-arrows {
    padding-inline: calc(var(--cc-slick-arrow-size, 28px) + 6px);
  }

  .responsive .slick-inner {
    padding-inline: 0;
  }

  /* How far a row that loops can scroll: see Slider */
  .slick-list.loops::after {
    content: '';
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: calc(4 * var(--loop) - 1px);
    width: 1px;
    height: 1px;
  }

  /* A finger scrolls the page up and down, and nothing sideways */
  .without-swipe .slick-list {
    touch-action: pan-y;
  }

  .slick-list {
    position: relative;
    overflow: auto hidden;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    overscroll-behavior-x: contain;
  }

  .slick-list::-webkit-scrollbar {
    display: none;
  }

  /* Without buttons, a scrollbar is how a mouse moves the slides */
  .without-buttons .slick-list {
    scrollbar-width: thin;
  }

  .without-buttons .slick-list::-webkit-scrollbar {
    display: block;
  }

  /* Inside its box, because the row clips what is outside */
  .slick-list:focus-visible {
    outline: 2px solid #0b57d0;
    outline-offset: -2px;
    box-shadow: inset 0 0 0 4px #fff;
  }

  .slick-track {
    display: flex;
    align-items: stretch;
    box-sizing: border-box;
    height: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .slick-slide,
  ::slotted(:not([slot])) {
    box-sizing: border-box;
    flex: 0 0 calc(100% / var(--slides) - 20px);
    min-width: 0;
    margin-inline: 10px;
    border: 1px solid rgb(0 0 0 / 12.5%);
    background: #fff;
    scroll-snap-align: start;
    scroll-margin-inline: 10px;
  }

  .variable-width .slick-slide,
  .variable-width ::slotted(:not([slot])) {
    flex: 0 0 var(--cc-slick-slide-width, 240px);
  }

  .hero .slick-slide,
  .hero ::slotted(:not([slot])) {
    flex-basis: 100%;
    margin-inline: 0;
    scroll-margin-inline: 0;
  }

  .slick-slide a:focus-visible {
    position: relative;
    z-index: 1;
    outline: 2px solid #0b57d0;
    outline-offset: -4px;
    box-shadow: none;
  }

  ${unsafeCSS(cardRules('', '100%'))}

  .slick-title:hover {
    color: var(--cc-title-fg-link-hover-color, #444);
  }

  .slick-hero-container {
    position: relative;
    height: 100%;
  }

  .slick-hero-container a {
    display: block;
    height: 100%;
    color: #333;
  }

  .slick-hero-container img {
    display: block;
    max-width: 100%;
    object-fit: cover;
  }

  .responsive img {
    width: 100%;
    object-fit: cover;
  }

  .slick-hero-title {
    display: block;
    padding: 10px 40px;
  }

  .slick-hero-text {
    display: var(--cc-hero-text-display, block);
    box-sizing: border-box;
    position: absolute;
    inset-inline-start: 0;
    bottom: 0;
    width: 100%;
    padding: 10px;
    color: white;
    background: rgb(0 0 0 / 65%);
  }

  .slick-arrow {
    position: absolute;
    top: 50%;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--cc-slick-arrow-size, 28px);
    height: var(--cc-slick-arrow-size, 28px);
    padding: var(--cc-slick-arrow-padding, 0);
    translate: 0 -50%;
    font-size: var(--cc-slick-arrow-size, 18px);
    line-height: 1;
    color: var(--cc-slick-arrow-fg-color, white);
    background: var(--cc-slick-arrow-background, rgb(0 0 0 / 65%));
    border: var(--cc-slick-arrow-border, none);
    border-radius: var(--cc-slick-arrow-border-radius, 50%);
    box-shadow: var(--cc-slick-arrow-box-shadow, none);
    opacity: var(--cc-slick-arrow-opacity, 1);
    cursor: pointer;
  }

  .slick-arrow::before {
    direction: ltr;
    unicode-bidi: isolate;
    font-family: var(--cc-slick-arrow-font-family, inherit);
  }

  /* The site chose a color for its own background */
  .own-arrow-color .slick-arrow {
    background: var(--cc-slick-arrow-background, none);
  }

  .slick-prev::before {
    content: var(--cc-slick-arrow-content-left, '\\2190');
  }

  .slick-next::before {
    content: var(--cc-slick-arrow-content-right, '\\2192');
  }

  /* An arrow character does not mirror by itself */
  .slick-arrow:dir(rtl)::before {
    transform: scaleX(-1);
  }

  .slick-prev {
    inset-inline-start: 0;
  }

  .slick-next {
    inset-inline-end: 0;
  }

  .responsive .slick-prev {
    inset-inline-start: var(--cc-slick-arrow-position, 6px);
  }

  .responsive .slick-next {
    inset-inline-end: var(--cc-slick-arrow-position, 6px);
  }

  .slick-arrow[aria-disabled='true'] {
    opacity: 0.4;
    cursor: default;
  }

  .slick-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    padding-top: 4px;
  }

  .slick-dots {
    display: contents;
    list-style: none;
  }

  .slick-dots button,
  .slick-autoplay {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    color: inherit;
    background: none;
    border: none;
    border-radius: 50%;
    cursor: pointer;
  }

  .slick-dots button::before {
    content: '';
    box-sizing: border-box;
    width: 10px;
    height: 10px;
    border: 2px solid currentcolor;
    border-radius: 50%;
  }

  .slick-dots button[aria-current='true']::before {
    background: currentcolor;
  }

  @media (forced-colors: active) {
    .slick-dots button[aria-current='true']::before {
      forced-color-adjust: none;
      border-color: Highlight;
      background: Highlight;
    }
  }

  .slick-autoplay svg {
    width: 16px;
    height: 16px;
  }
`;
