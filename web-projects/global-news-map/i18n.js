// Every word the page says, in each language it speaks.
//
// One flat table of keys, each holding one entry per language, so a translation
// sits next to the text it translates. `i18n.test.js` fails when a key is missing
// in a language, or when the two versions of a sentence do not carry the same
// `{slots}`, so the two can never drift apart.

export const DEFAULT_LANGUAGE = "en";

/**
 * The languages the page speaks.
 *
 * The page shows no language picker. It follows the `lang` parameter in the
 * address bar, then the browser's own languages, then English. So a code needs
 * no label: nothing on screen ever names a language.
 */
export const LANGUAGE_CODES = ["en", "es"];

export const MESSAGES = {
  "app.title": { en: "Global News Map", es: "Mapa mundial de noticias" },
  "app.tagline": {
    en: "The day's news, pinned where it happened.",
    es: "Las noticias del día, marcadas donde ocurrieron.",
  },
  // What the page is, in two sentences. index.html carries the English version
  // as plain text, so a search engine reads it without running the page.
  "app.about": {
    en: "Global News Map puts every story from Wikipedia's Current Events portal on a world map, at the place where it happened. Pick a pin to read the story and its sources, or step back to any past day.",
    es: "El Mapa mundial de noticias coloca cada noticia del portal de actualidad de Wikipedia en un mapa del mundo, en el lugar donde ocurrió. Toca un marcador para leer la noticia y sus fuentes, o vuelve a cualquier día anterior.",
  },

  // --- the day being shown ---------------------------------------------------
  "day.previous": { en: "Previous day", es: "Día anterior" },
  "day.next": { en: "Next day", es: "Día siguiente" },
  "day.latest": { en: "Latest", es: "Lo último" },
  "day.pick": { en: "Choose a day", es: "Elegir un día" },

  // --- what the map found ---------------------------------------------------
  "status.loading": { en: "Reading the day's news…", es: "Leyendo las noticias del día…" },
  "status.locating": { en: "Looking up where it happened…", es: "Buscando dónde ocurrió…" },
  "status.counts": {
    en: "{placed} stories on the map, {unplaced} without a place.",
    es: "{placed} noticias en el mapa, {unplaced} sin lugar.",
  },
  "status.empty": {
    en: "Wikipedia has no news written for this day yet.",
    es: "Wikipedia todavía no tiene noticias de este día.",
  },
  "status.failed": {
    en: "Wikipedia did not answer. Check your connection, or wait a moment.",
    es: "Wikipedia no ha respondido. Revisa tu conexión o espera un momento.",
  },
  "status.retry": { en: "Try again", es: "Intentar de nuevo" },

  // --- the map --------------------------------------------------------------
  "map.label": { en: "World map of the day's news", es: "Mapa mundial de las noticias del día" },
  "map.zoomIn": { en: "Zoom in", es: "Acercar" },
  "map.zoomOut": { en: "Zoom out", es: "Alejar" },
  "map.reset": { en: "Whole world", es: "Todo el mundo" },
  // The two states of one button, which shrinks the map to a bar and grows it
  // back. It says "collapse" and not "hide", because the map never goes away:
  // the collapsed bar still carries a small one.
  "map.collapse": { en: "Collapse map", es: "Contraer mapa" },
  "map.expand": { en: "Expand map", es: "Expandir mapa" },
  // The marker's label shows three places at most. This stands for the rest.
  "map.morePlaces": { en: "+{count} more places", es: "+{count} lugares más" },
  // Shown when the wheel turns over the map with no key held. The page scrolls
  // then, because the map is most of the first screen and would trap the reader.
  "map.wheelHint": { en: "Hold {key} and scroll to zoom", es: "Mantén {key} y desplaza para acercar" },

  // --- the category filter ---------------------------------------------------
  "filter.label": { en: "Filter by category", es: "Filtrar por categoría" },
  "filter.all": { en: "All", es: "Todas" },

  // --- a story --------------------------------------------------------------
  "story.sources": { en: "Sources", es: "Fuentes" },
  "story.readMore": { en: "Read {title} on Wikipedia", es: "Leer {title} en Wikipedia" },
  "story.listHeading": { en: "All the day's stories", es: "Todas las noticias del día" },
  "story.unplacedHeading": { en: "Without a place", es: "Sin lugar indicado" },
  "story.unplacedWhy": {
    en: "Wikipedia geotags places, not ideas. These stories link to neither a town nor a country.",
    es: "Wikipedia geolocaliza lugares, no ideas. Estas noticias no enlazan ni un pueblo ni un país.",
  },
  "story.selectHint": { en: "Pick a pin to read a story.", es: "Elige un marcador para leer una noticia." },
  // Every row in the list is folded to a summary. These name the chevron that
  // opens one, which is how the sources are reached on a phone. The button shows
  // no words, so these reach the reader as its label.
  "story.showMore": { en: "Show more", es: "Ver más" },
  "story.showLess": { en: "Show less", es: "Ver menos" },

  // --- the portal's categories (see categories.js) --------------------------
  // Each one twice: the short name a folded row has room for, and the full name
  // the row shows once it opens. `categories.test.js` fails when one is missing.
  "category.conflicts.short": { en: "Conflict", es: "Conflicto" },
  "category.conflicts.full": { en: "Armed conflicts and attacks", es: "Conflictos armados y ataques" },
  "category.disasters.short": { en: "Disaster", es: "Desastre" },
  "category.disasters.full": { en: "Disasters and accidents", es: "Desastres y accidentes" },
  "category.politics.short": { en: "Politics", es: "Política" },
  "category.politics.full": { en: "Politics and elections", es: "Política y elecciones" },
  "category.law.short": { en: "Law", es: "Justicia" },
  "category.law.full": { en: "Law and crime", es: "Justicia y delitos" },
  "category.sports.short": { en: "Sport", es: "Deporte" },
  "category.sports.full": { en: "Sports", es: "Deportes" },
  "category.relations.short": { en: "Relations", es: "Relaciones" },
  "category.relations.full": { en: "International relations", es: "Relaciones internacionales" },
  "category.health.short": { en: "Health", es: "Salud" },
  "category.health.full": { en: "Health and environment", es: "Salud y medio ambiente" },
  "category.arts.short": { en: "Culture", es: "Cultura" },
  "category.arts.full": { en: "Arts and culture", es: "Arte y cultura" },
  "category.business.short": { en: "Economy", es: "Economía" },
  "category.business.full": { en: "Business and economy", es: "Negocios y economía" },
  "category.science.short": { en: "Science", es: "Ciencia" },
  "category.science.full": { en: "Science and technology", es: "Ciencia y tecnología" },
  // One marker can cover more than one place. Without this button the other
  // places on a pin are unreachable in practice, because nothing hints at them.
  "selected.nextPlace": { en: "Next place (+{count})", es: "Otro lugar (+{count})" },

  // --- credit ---------------------------------------------------------------
  "credit.wikipedia": {
    en: "News text from the {portal} on Wikipedia, used under {licence}.",
    es: "Texto de noticias del {portal} de Wikipedia, usado bajo {licence}.",
  },
  "credit.portal": { en: "Current events portal", es: "portal de actualidad" },
  "credit.licence": { en: "CC BY-SA 4.0", es: "CC BY-SA 4.0" },
  "credit.coastlines": {
    en: "Coastlines from Natural Earth, public domain.",
    es: "Costas de Natural Earth, dominio público.",
  },
  "credit.privacy": {
    en: "The page talks only to Wikipedia and Wikidata. Nothing about you is stored or sent anywhere else.",
    es: "La página solo habla con Wikipedia y Wikidata. Nada sobre ti se guarda ni se envía a otro sitio.",
  },

  // --- the report link (web-projects/AGENTS.md) ----------------------------
  "ui.report": { en: "Report a problem", es: "Informar de un problema" },
  "ui.reportNote": {
    en: "You need a GitHub account, and the report is public.",
    es: "Necesitas una cuenta de GitHub, y el informe es público.",
  },

  // --- the deployed-at line (root ADR 0013) ---------------------------------
  "ui.deployed": {
    en: "Deployed {date} by pull request {pr}.",
    es: "Desplegado el {date} por la pull request {pr}.",
  },
  // Shown when the page carries no stamp, which happens only when it is opened
  // straight from the repository rather than from the published site.
  "ui.deployedUnknown": {
    en: "Published from the main branch. See {history}.",
    es: "Publicado desde la rama main. Ver {history}.",
  },
  "ui.deployHistory": { en: "what changed", es: "qué cambió" },
  "ui.backToProjects": { en: "All web projects", es: "Todos los proyectos web" },
};

/**
 * Fill a message's `{slots}` from `params`.
 * A slot with no value is left as it was, so a missing one shows up on screen
 * instead of turning into an empty gap nobody notices.
 */
export function fill(template, params = {}) {
  return String(template).replace(/\{(\w+)\}/g, (whole, name) => (name in params ? String(params[name]) : whole));
}

/**
 * Look one message up.
 * Falls back to the default language, then to the key itself, so a missing
 * translation is visible rather than blank.
 */
export function translate(key, params = {}, lang = DEFAULT_LANGUAGE) {
  const entry = MESSAGES[key];
  if (!entry) return key;
  return fill(entry[lang] ?? entry[DEFAULT_LANGUAGE] ?? key, params);
}

/** A `t`-style lookup bound to one language. */
export function makeSay(lang) {
  return (key, params) => translate(key, params, lang);
}

/** The language to start in: the one asked for, else the browser's, else English. */
export function pickLanguage(requested, browserLanguages = []) {
  if (LANGUAGE_CODES.includes(requested)) return requested;
  for (const tag of browserLanguages) {
    const code = String(tag ?? "")
      .toLowerCase()
      .split("-")[0];
    if (LANGUAGE_CODES.includes(code)) return code;
  }
  return DEFAULT_LANGUAGE;
}
