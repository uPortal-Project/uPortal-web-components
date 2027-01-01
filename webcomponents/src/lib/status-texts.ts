/** What the components say while they load and when they cannot. */
export const STATUS_TEXTS = {
  en: {
    'status.loading': 'Loading…',
    'status.failed': 'This content could not be loaded.',
    'status.signed-out': 'Sign in to see this content.',
    'status.retry': 'Try again',
  },
  fr: {
    'status.loading': 'Chargement…',
    'status.failed': 'Ce contenu n’a pas pu être chargé.',
    'status.signed-out': 'Connectez-vous pour voir ce contenu.',
    'status.retry': 'Réessayer',
  },
  es: {
    'status.loading': 'Cargando…',
    'status.failed': 'No se pudo cargar este contenido.',
    'status.signed-out': 'Inicie sesión para ver este contenido.',
    'status.retry': 'Reintentar',
  },
} as const;
