import type { Work } from './patience';

/** Few characters: some tags make the browser repeat hundreds of others. */
const STEP = 20;

/** The name that `<template>` gets, whose content is not shown. */
export const TEMPLATE = 'x-template';

/**
 * The nodes of markup, in a document of their own where nothing loads or runs. The browser gets the
 * text in steps, because the work for tags that are never closed grows with the square of their number.
 * Throws when it takes too long.
 */
export function parseHtml(html: string, checkTime: Work): DocumentFragment {
  const page = document.implementation.createHTMLDocument();
  // What is in a template is no part of the document, so the browser does not read style sheets in it
  // before they are checked. It can also start with a row of a table. No other tag may end it.
  page.write('<!doctype html><body><template>');
  const text = html.replaceAll(/<(\/?)template(?=[\s/>])/gi, `<$1${TEMPLATE}`);
  for (let at = 0; at < text.length; at += STEP) {
    page.write(text.slice(at, at + STEP));
    checkTime();
  }
  page.close();
  // It is there: written above, and nothing ends it
  return page.querySelector('template')!.content;
}
