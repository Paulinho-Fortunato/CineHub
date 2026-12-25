// Persistência local da AyshaCine: Minha Lista, continuar a assistir e
// pesquisas recentes. Tudo é guardado apenas no browser (localStorage),
// sem conta nem servidor. Leituras defensivas: qualquer dado inválido é
// ignorado em vez de partir a aplicação.

const KEYS = {
  list: "ayshacine:my-list:v1",
  continueWatching: "ayshacine:continue:v1",
  recentSearches: "ayshacine:recent-searches:v1"
};

const MAX_LIST = 500;
const MAX_CONTINUE = 24;
const MAX_RECENT = 8;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage cheio ou indisponível: a app continua sem persistência.
  }
}

export function isValidMediaType(type) {
  return type === "movie" || type === "tv";
}

function validId(id) {
  const num = Number(id);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function cleanText(value, max = 300) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanPath(value) {
  return typeof value === "string" && /^\/[A-Za-z0-9_.-]+$/.test(value) ? value : null;
}

// Normaliza qualquer item/entrada para o formato guardado.
export function normalizeEntry(item, type) {
  const mediaType = isValidMediaType(item?.media_type) ? item.media_type : type;
  const id = validId(item?.id);
  if (!id || !isValidMediaType(mediaType)) return null;
  const yearRaw = item.year ?? item.releaseYear ??
    (mediaType === "movie" ? item.release_date : item.first_air_date);
  const yearMatch = typeof yearRaw === "string" ? yearRaw.match(/^(\d{4})/) : null;
  return {
    type: mediaType,
    id,
    title: cleanText(
      item.title || item.name || item.original_title || item.original_name || "Título indisponível"
    ),
    posterPath: cleanPath(item.posterPath || item.poster_path),
    backdropPath: cleanPath(item.backdropPath || item.backdrop_path),
    voteAverage: Number.isFinite(item.vote_average ?? item.voteAverage)
      ? (item.vote_average ?? item.voteAverage)
      : null,
    year: yearMatch ? yearMatch[1] : (typeof item.year === "string" ? item.year.slice(0, 4) : null),
    season: Number.isInteger(item.season) && item.season > 0 ? item.season : null,
    episode: Number.isInteger(item.episode) && item.episode > 0 ? item.episode : null,
    updatedAt: Date.now()
  };
}

/* ------------------------------- Minha Lista ------------------------------ */

export function getMyList() {
  const raw = read(KEYS.list, []);
  if (!Array.isArray(raw)) return [];
  return raw.map(entry => normalizeEntry(entry, entry?.type)).filter(Boolean);
}

export function isInMyList(type, id) {
  const safeId = validId(id);
  if (!safeId || !isValidMediaType(type)) return false;
  return getMyList().some(entry => entry.type === type && entry.id === safeId);
}

// Devolve true se o item ficou guardado, false se foi removido.
export function toggleMyList(item, type) {
  const entry = normalizeEntry(item, type);
  if (!entry) return false;
  const list = getMyList().filter(e => !(e.type === entry.type && e.id === entry.id));
  if (list.length !== getMyList().length || isInMyList(entry.type, entry.id)) {
    write(KEYS.list, list);
    return false;
  }
  list.unshift(entry);
  write(KEYS.list, list.slice(0, MAX_LIST));
  return true;
}

export function removeFromMyList(type, id) {
  const safeId = validId(id);
  if (!safeId) return;
  write(KEYS.list, getMyList().filter(e => !(e.type === type && e.id === safeId)));
}

export function clearMyList() {
  write(KEYS.list, []);
}

/* --------------------------- Continuar a assistir -------------------------- */

export function getContinueWatching() {
  const raw = read(KEYS.continueWatching, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map(entry => normalizeEntry(entry, entry?.type))
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function saveContinueWatching(item, type, selection = {}) {
  const entry = normalizeEntry(
    { ...item, season: selection.season ?? item?.season, episode: selection.episode ?? item?.episode },
    type
  );
  if (!entry) return;
  const list = getContinueWatching().filter(e => !(e.type === entry.type && e.id === entry.id));
  list.unshift(entry);
  write(KEYS.continueWatching, list.slice(0, MAX_CONTINUE));
}

export function removeContinueWatching(type, id) {
  const safeId = validId(id);
  if (!safeId) return;
  write(KEYS.continueWatching,
    getContinueWatching().filter(e => !(e.type === type && e.id === safeId)));
}

/* ---------------------------- Pesquisas recentes --------------------------- */

export function getRecentSearches() {
  const raw = read(KEYS.recentSearches, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(v => typeof v === "string" && v.trim()).slice(0, MAX_RECENT);
}

export function addRecentSearch(query) {
  const text = cleanText(query, 120);
  if (!text) return;
  const list = getRecentSearches().filter(v => v.toLowerCase() !== text.toLowerCase());
  list.unshift(text);
  write(KEYS.recentSearches, list.slice(0, MAX_RECENT));
}

export function clearRecentSearches() {
  write(KEYS.recentSearches, []);
}
