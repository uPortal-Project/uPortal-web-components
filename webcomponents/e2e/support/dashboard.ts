import { LAYOUT, type Portal } from './portal';

import { card, layoutOf, type Card } from './layout';

export const weather = card('weather', 'Weather');
export const grades = card('grades', 'Grades');
export const news = card('news', 'News');
export const FOLDERS = { 'My Classes': [weather, grades], 'My Campus': [news] };

/** A portal whose dashboard has these folders, and an answer for each of the portlets above. */
export function withDashboard(portal: Portal, folders: Record<string, Card[]> = FOLDERS): Portal {
  portal.on('GET', LAYOUT, { json: layoutOf(folders) });
  for (const { fname, name } of [weather, grades, news]) {
    portal.on('GET', `/uPortal/api/v4-3/portlet/${fname}.html`, {
      contentType: 'text/html',
      body: `<div class="portlet"><h2>${name} portlet</h2><p>All about ${fname}.</p>
        <a href="/uPortal/p/${fname}">Open ${fname}</a></div>`,
    });
  }
  return portal;
}
