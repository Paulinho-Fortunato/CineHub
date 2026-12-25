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

/* ----------------------- Episódios vistos + progresso ----------------------- */

const WATCHED_KEY = "ayshacine:watched:v1";
const PROVIDER_KEY = "ayshacine:preferred-provider:v1";
const BROKEN_SERVERS_KEY = "ayshacine:broken-servers:v1";

function readWatchedMap() {
  const raw = read(WATCHED_KEY, {});
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

function watchedEpisodesOf(map, type, id) {
  const value = map[`${type}:${id}`];
  if (!Array.isArray(value)) return [];
  return value.filter(v => typeof v === "string" && /^\d+:\d+$/.test(v));
}

export function getWatchedEpisodes(type, id) {
  const safeId = validId(id);
  if (!safeId || !isValidMediaType(type)) return [];
  return watchedEpisodesOf(readWatchedMap(), type, safeId);
}

export function isEpisodeWatched(type, id, season, episode) {
  if (!Number.isInteger(season) || !Number.isInteger(episode)) return false;
  return getWatchedEpisodes(type, id).includes(`${season}:${episode}`);
}

export function setEpisodeWatched(type, id, season, episode, watched) {
  const safeId = validId(id);
  if (!safeId || !isValidMediaType(type) || !Number.isInteger(season) || !Number.isInteger(episode)) {
    return false;
  }
  const key = `${type}:${safeId}`;
  const item = `${season}:${episode}`;
  const map = readWatchedMap();
  const set = new Set(watchedEpisodesOf(map, type, safeId));
  if (watched) set.add(item);
  else set.delete(item);
  map[key] = [...set].sort();
  write(WATCHED_KEY, map);
  return watched;
}

export function toggleEpisodeWatched(type, id, season, episode) {
  const next = !isEpisodeWatched(type, id, season, episode);
  return setEpisodeWatched(type, id, season, episode, next);
}

export function setSeasonWatched(type, id, season, episodeNumbers, watched) {
  if (!Array.isArray(episodeNumbers)) return;
  for (const episode of episodeNumbers) {
    if (Number.isInteger(episode) && episode > 0) {
      setEpisodeWatched(type, id, season, episode, watched);
    }
  }
}

// Próximo episódio não visto de uma série, usando as contagens de temporadas
// dos detalhes do TMDB. Devolve null se está tudo visto (série concluída).
export function getNextUnwatched(type, id, seasons) {
  if (type !== "tv" || !Array.isArray(seasons)) return null;
  const watched = new Set(getWatchedEpisodes(type, id));
  const ordered = seasons
    .filter(s => s && Number.isInteger(s.season_number) && s.season_number > 0 &&
      Number.isInteger(s.episode_count) && s.episode_count > 0)
    .sort((a, b) => a.season_number - b.season_number);
  for (const season of ordered) {
    for (let ep = 1; ep <= season.episode_count; ep++) {
      if (!watched.has(`${season.season_number}:${ep}`)) {
        return { season: season.season_number, episode: ep };
      }
    }
  }
  return null;
}

export function isMovieWatched(type, id) {
  const safeId = validId(id);
  if (!safeId || type !== "movie") return false;
  return readWatchedMap()[`${type}:${safeId}`] === true;
}

export function setMovieWatched(type, id, watched) {
  const safeId = validId(id);
  if (!safeId || type !== "movie") return false;
  const key = `${type}:${safeId}`;
  const map = readWatchedMap();
  if (watched) map[key] = true;
  else delete map[key];
  write(WATCHED_KEY, map);
  return watched;
}

/* --------------------------- Servidores de vídeo --------------------------- */

export function getPreferredProvider() {
  const value = read(PROVIDER_KEY, null);
  return typeof value === "string" && /^[a-z0-9_-]{1,24}$/i.test(value) ? value : null;
}

export function setPreferredProvider(providerId) {
  if (typeof providerId === "string" && /^[a-z0-9_-]{1,24}$/i.test(providerId)) {
    write(PROVIDER_KEY, providerId);
  }
}

function readBrokenMap() {
  const raw = read(BROKEN_SERVERS_KEY, {});
  return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

export function getBrokenServers(type, id) {
  const safeId = validId(id);
  if (!safeId || !isValidMediaType(type)) return [];
  const value = readBrokenMap()[`${type}:${safeId}`];
  return Array.isArray(value)
    ? value.filter(v => typeof v === "string" && /^[a-z0-9_-]{1,24}$/i.test(v))
    : [];
}

export function isServerBroken(type, id, providerId) {
  return getBrokenServers(type, id).includes(providerId);
}

export function markServerBroken(type, id, providerId) {
  const safeId = validId(id);
  if (!safeId || !isValidMediaType(type) || typeof providerId !== "string") return;
  const key = `${type}:${safeId}`;
  const map = readBrokenMap();
  const set = new Set(getBrokenServers(type, safeId));
  set.add(providerId);
  map[key] = [...set];
  write(BROKEN_SERVERS_KEY, map);
}
