import { svg, type SVGTemplateResult } from 'lit';

/** The components' own icons. They take the text color, and the text beside them is their name. */
const icon = (size: number, shape: SVGTemplateResult) =>
  svg`<svg viewBox=${`0 0 ${size} ${size}`} aria-hidden="true" focusable="false" fill="currentColor">${shape}</svg>`;

const stroked = (path: string) =>
  icon(
    24,
    svg`<path d=${path} fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>`,
  );

const STAR = 'M12 2.5l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.4 9.5l6.7-.9z';

export const grid = icon(
  25,
  svg`${[0, 9, 18].flatMap((x) =>
    [1, 9.5, 18].map((y) => svg`<rect x=${x} y=${y} width="7" height="6.5" rx="1"></rect>`),
  )}`,
);
const star = (fill: string) =>
  icon(
    24,
    svg`<path d=${STAR} fill=${fill} stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>`,
  );
export const starSolid = star('currentColor');
export const starOutline = star('none');
export const chevronStart = stroked('M15 4l-8 8 8 8');
export const chevronEnd = stroked('M9 4l8 8-8 8');
export const close = stroked('M5 5l14 14M19 5L5 19');
export const signOut = stroked('M9 4H4v16h5M10 12h11M16 7l5 5-5 5');
export const exchange = stroked('M3 8h17M16 4l4 4-4 4M21 16H4M8 12l-4 4 4 4');
export const search = stroked('M10 3a7 7 0 1 0 0 14a7 7 0 0 0 0-14M15.5 15.5L21 21');
export const user = icon(
  24,
  svg`<circle cx="12" cy="9" r="4.5"></circle><path d="M3 24a9 9 0 0 1 18 0z"></path>`,
);
export const pause = stroked('M8 5v14M16 5v14');
export const play = icon(24, svg`<path d="M7 4l13 8-13 8z"></path>`);
export const chevronDown = stroked('M4 9l8 8 8-8');
