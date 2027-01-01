import { isObject, listIn, textIn, type JsonObject } from '../../lib/guards';
import { loadContent, USER_INFO_URL } from '../content-renderer/portlet-renderer';

/** A portlet of the dashboard, with the settings of its widget if it has one. */
export interface Card {
  readonly name: string;
  readonly url: string;
  readonly isInMaintenance: boolean;
  readonly maintenanceMessage: string | undefined;
  readonly widget:
    | {
        readonly template: string;
        readonly config: unknown;
        readonly url: string;
        readonly type: string;
        /** The origin it is from, empty for that of the page. */
        readonly origin: string;
      }
    | undefined;
}

/** A tab of the layout, which is one slide of the carousel. */
export interface Folder {
  readonly name: string;
  readonly cards: readonly Card[];
}

export interface DashboardRequest {
  readonly layoutUrl: string;
  /** Where more is said about the portlets, such as their widgets; undefined when nowhere. */
  readonly layoutDocUrl: string | undefined;
  readonly regionName: string;
  readonly debug: boolean;
  readonly tokenOrigins: string;
  readonly contentOrigins: string;
}

/** `widget` has the settings of the widget, all from one origin. */
function readCard(portlet: JsonObject, widget: JsonObject, origin: string): Card {
  const template = textIn(widget['widgetTemplate']);
  const parameters = isObject(portlet['parameters']) ? portlet['parameters'] : {};
  return {
    name: textIn(portlet['title']) ?? textIn(portlet['name']) ?? textIn(portlet['fname']) ?? '',
    url: textIn(portlet['url']) ?? '',
    isInMaintenance: portlet['lifecycleState'] === 'MAINTENANCE',
    maintenanceMessage: textIn(parameters['customMaintenanceMessage']),
    widget:
      template === undefined
        ? undefined
        : {
            template,
            config: widget['widgetConfig'],
            // Version 1 read one of them in the carousel and the other in the grid
            url: textIn(widget['widgetURL']) ?? textIn(widget['widgetUrl']) ?? '',
            type: textIn(widget['widgetType']) ?? '',
            origin,
          },
  };
}

/** The folders of a region of the user's layout. */
export async function loadDashboard(
  { layoutUrl, layoutDocUrl, regionName, debug, ...origins }: DashboardRequest,
  signal: AbortSignal,
): Promise<Folder[]> {
  const ask = async (url: string) => {
    const userInfoUrl = debug ? undefined : USER_INFO_URL;
    const { text, isOwn, origin } = await loadContent({ url, userInfoUrl, ...origins }, signal);
    const body: unknown = JSON.parse(text);
    return { layout: isObject(body) ? body['layout'] : undefined, origin: isOwn ? '' : origin };
  };
  const [layoutAnswer, documentAnswer] = await Promise.all([
    ask(layoutUrl),
    layoutDocUrl === undefined
      ? undefined
      : // The portlets are worth showing without it
        ask(layoutDocUrl).catch((error: unknown) => {
          console.error(error);
          return undefined;
        }),
  ]);
  const { layout } = layoutAnswer;
  const region = listIn(isObject(layout) ? layout['regions'] : undefined)
    .filter(isObject)
    .find(({ name }) => name === regionName);
  const known = listIn(documentAnswer?.layout).filter(isObject);
  return listIn(region?.['folders'])
    .filter(isObject)
    .map((folder) => ({
      name: textIn(folder['name']) ?? '',
      cards: listIn(folder['content'])
        .filter(isObject)
        .map((portlet) => {
          const more = known.find(({ fname }) => fname === portlet['fname']);
          const all = { ...portlet, ...more };
          if (more === undefined || documentAnswer?.origin === layoutAnswer.origin) {
            return readCard(all, all, layoutAnswer.origin);
          }
          // Another site does not choose the address of a portlet that has one
          const card = { ...all, url: portlet['url'] ?? more['url'] };
          // A template of one site gets no settings from the answer of another
          return textIn(more['widgetTemplate']) === undefined
            ? readCard(card, portlet, layoutAnswer.origin)
            : readCard(card, more, documentAnswer?.origin ?? '');
        }),
    }));
}
