import { validId } from "./api.js";

// Servidores de reprodução externos, por ordem de preferência.
// A app não inspeciona os iframes nem contorna restrições de incorporação:
// apenas constrói os endereços públicos de cada fornecedor e permite ao
// utilizador mudar de servidor na página de reprodução quando um falhar
// (a escolha e as falhas por título são memorizadas no dispositivo).
function seasonEpisodePath(selection) {
  const season = Number.isInteger(selection?.season) && selection.season > 0 ? selection.season : 1;
  const episode = Number.isInteger(selection?.episode) && selection.episode > 0 ? selection.episode : 1;
  return { season, episode };
}

export const PROVIDERS = [
  {
    id: "myembed",
    label: "Servidor 1",
    build(type, tmdbId, selection = {}) {
      const segment = type === "movie" ? "filme" : "serie";
      const url = new URL(`https://myembed.biz/${segment}/${tmdbId}`);
      if (type === "tv" && Number.isInteger(selection.season) && selection.season > 0 &&
          Number.isInteger(selection.episode) && selection.episode > 0) {
        url.searchParams.set("season", String(selection.season));
        url.searchParams.set("episode", String(selection.episode));
      }
      return url.href;
    }
  },
  {
    id: "vidsrc",
    label: "Servidor 2",
    build(type, tmdbId, selection = {}) {
      if (type === "movie") return `https://vidsrc.cc/v2/embed/movie/${tmdbId}`;
      const { season, episode } = seasonEpisodePath(selection);
      return `https://vidsrc.cc/v2/embed/tv/${tmdbId}/${season}/${episode}`;
    }
  },
  {
    id: "vidlink",
    label: "Servidor 3",
    build(type, tmdbId, selection = {}) {
      if (type === "movie") return `https://vidlink.pro/tmdb/movie/${tmdbId}`;
      const { season, episode } = seasonEpisodePath(selection);
      return `https://vidlink.pro/tmdb/tv/${tmdbId}/${season}/${episode}`;
    }
  },
  {
    id: "multiembed",
    label: "Servidor 4",
    build(type, tmdbId, selection = {}) {
      const url = new URL("https://multiembed.mov/");
      url.searchParams.set("video_id", tmdbId);
      url.searchParams.set("tmdb", "1");
      if (type === "tv") {
        const { season, episode } = seasonEpisodePath(selection);
        url.searchParams.set("season", String(season));
        url.searchParams.set("episode", String(episode));
      }
      return url.href;
    }
  }
];

export function getProvider(providerId) {
  return PROVIDERS.find(provider => provider.id === providerId) || PROVIDERS[0];
}

export function playbackUrl(type, id, selection = {}, providerId = PROVIDERS[0].id) {
  if (type !== "movie" && type !== "tv") return null;

  let tmdbId;
  try {
    tmdbId = validId(id);
  } catch {
    return null;
  }

  try {
    return getProvider(providerId).build(type, tmdbId, selection || {});
  } catch {
    return null;
  }
}
