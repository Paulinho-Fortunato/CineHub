// Em produção (Vercel) os pedidos vão para o proxy /api/tmdb, que guarda
// o token no servidor (variável de ambiente TMDB_READ_TOKEN). O browser
// nunca recebe a credencial.
//
// O fallback direto com assets/js/config.js existe só para desenvolvimento
// local com um servidor estático simples (ex.: python -m http.server), onde
// não há função /api. Esse ficheiro está no .gitignore e nunca é publicado.
const BASE = "https://api.themoviedb.org/3";
const PROXY_BASE = "/api/tmdb";
const IMAGE_BASE = "https://image.tmdb.org/t/p/";
const LANGUAGE = "pt-PT";
export const APP_NAME = "AyshaCine";

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const PLACEHOLDER_TOKENS = new Set([
  "COLOCA_AQUI_O_TEU_TOKEN_DE_LEITURA_TMDB",
  "REPLACE_ME",
  "your_tmdb_read_access_token",
  "your_tmdb_token",
  "YOUR_TMDB_READ_ACCESS_TOKEN"
]);

function usableToken(value) {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return token && !PLACEHOLDER_TOKENS.has(token) ? token : null;
}

let directTokenPromise = null;

function loadDirectToken() {
  if (!directTokenPromise) {
    directTokenPromise = import("./config.js")
      .then(module => usableToken(module.TMDB_READ_TOKEN))
      .catch(() => null);
  }
  return directTokenPromise;
}

// Em produção há sempre proxy; localmente só há credencial se existir
// um config.js local válido. Mantido para compatibilidade.
export async function hasCredentials() {
  return (await loadDirectToken()) !== null;
}

function validType(type) {
  if (type !== "movie" && type !== "tv") {
    throw new ApiError("Tipo de conteúdo inválido.");
  }
  return type;
}

export function validId(id) {
  const value = String(id);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new ApiError("Identificador TMDB inválido.");
  }
  return value;
}

async function request(path, params = {}, signal) {
  const search = new URLSearchParams({
    language: LANGUAGE,
    ...params
  }).toString();

  let response;
  try {
    response = await fetch(`${PROXY_BASE}?path=${encodeURIComponent(path)}&${search}`, {
      signal,
      headers: { Accept: "application/json" }
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError(
      "Não foi possível contactar o TMDB. Verifica a ligação ou tenta novamente."
    );
  }

  // Servidor estático local sem função /api (resposta HTML 404, não JSON):
  // só nesse caso usa o config.js local, se existir.
  const contentType = response.headers.get("content-type") || "";
  if (response.status === 404 && !contentType.includes("application/json")) {
    const token = await loadDirectToken();
    if (token) {
      try {
        response = await fetch(`${BASE}${path}?${search}`, {
          signal,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json"
          }
        });
      } catch (error) {
        if (error.name === "AbortError") throw error;
        throw new ApiError(
          "Não foi possível contactar o TMDB. Verifica a ligação ou tenta novamente."
        );
      }
    }
  }

  if (!response.ok) {
    const payload = await response.clone().json().catch(() => null);
    if (response.status === 401 || response.status === 403) {
      throw new ApiError("Credencial TMDB inválida ou acesso não autorizado.", response.status);
    }
    if (response.status === 429) {
      throw new ApiError("Limite de pedidos atingido. Aguarda e tenta novamente.", 429);
    }
    if (response.status === 404) {
      throw new ApiError("Conteúdo não encontrado no TMDB.", 404);
    }
    throw new ApiError(
      payload?.status_message || "O TMDB não conseguiu responder ao pedido.",
      response.status
    );
  }

  try {
    return await response.json();
  } catch {
    throw new ApiError("O TMDB devolveu uma resposta inválida.");
  }
}

export function imageUrl(path, size = "w500") {
  if (typeof path !== "string" || !/^\/[A-Za-z0-9_.-]+$/.test(path)) {
    return null;
  }
  if (!["w92", "w185", "w342", "w500", "w780", "w1280"].includes(size)) return null;
  return `${IMAGE_BASE}${size}${path}`;
}

function validPage(page) {
  if (!Number.isInteger(page) || page < 1 || page > 500) {
    throw new ApiError("Página inválida.");
  }
  return String(page);
}

export function popularMovies(signal, page = 1) {
  return request("/movie/popular", { page: validPage(page) }, signal);
}

export function popularTV(signal, page = 1) {
  return request("/tv/popular", { page: validPage(page) }, signal);
}

export function nowPlaying(signal, page = 1) {
  return request("/movie/now_playing", { page: validPage(page) }, signal);
}

// Tendências do dia (filmes + séries) para o hero da página inicial.
export function trending(signal, page = 1) {
  return request("/trending/all/day", { page: validPage(page) }, signal);
}

// Descoberta por género para as páginas de Filmes/Séries.
export function discover(type, page, genreId, signal) {
  const params = { page: validPage(page), sort_by: "popularity.desc" };
  if (genreId != null) {
    if (!Number.isSafeInteger(genreId) || genreId <= 0) {
      throw new ApiError("Género inválido.");
    }
    params.with_genres = String(genreId);
  }
  return request(`/discover/${validType(type)}`, params, signal);
}

export function genres(type, signal) {
  return request(`/genre/${validType(type)}/list`, {}, signal);
}

export function searchMulti(query, page, signal) {
  const text = query.trim();
  if (!text) throw new ApiError("Introduz um termo de pesquisa.");
  if (!Number.isInteger(page) || page < 1) {
    throw new ApiError("Página de pesquisa inválida.");
  }
  return request(
    "/search/multi",
    {
      query: text,
      page: String(page),
      include_adult: "false"
    },
    signal
  );
}

export function details(type, id, signal, { includeExtras = false } = {}) {
  const params = includeExtras
    ? { append_to_response: "credits,recommendations,videos" }
    : {};
  return request(`/${validType(type)}/${validId(id)}`, params, signal);
}

export function credits(type, id, signal) {
  return request(`/${validType(type)}/${validId(id)}/credits`, {}, signal);
}

export function recommendations(type, id, signal) {
  return request(
    `/${validType(type)}/${validId(id)}/recommendations`,
    { page: "1" },
    signal
  );
}

export function seasonDetails(id, seasonNumber, signal) {
  const safeId = validId(id);
  if (!Number.isSafeInteger(seasonNumber) || seasonNumber < 0) {
    throw new ApiError("Temporada inválida.");
  }
  return request(`/tv/${safeId}/season/${seasonNumber}`, {}, signal);
}
