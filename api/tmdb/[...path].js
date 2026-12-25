// Proxy servidor do TMDB para a AyshaCine (Vercel Function).
//
// O token vive apenas na variável de ambiente TMDB_READ_TOKEN do projeto
// Vercel: nunca é enviado para o browser nem fica no repositório.
// O cliente pede /api/tmdb/<caminho> e esta função acrescenta a
// autenticação antes de chamar https://api.themoviedb.org/3/<caminho>.
//
// Segurança: só GET, só os prefixos usados pela app, segmentos simples
// (sem "..") e nenhuma credencial continua na resposta.

const TMDB_BASE = "https://api.themoviedb.org/3";
const ALLOWED_ROOTS = new Set(["movie", "tv", "search", "trending", "genre", "discover"]);
const SEGMENT_RE = /^[A-Za-z0-9_-]+$/;

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// A forma como a Vercel entrega o catch-all varia: req.query.path pode ser
// ["movie","popular"], ["movie/popular"] ou "movie/popular", e req.url pode
// vir reescrito para o ficheiro da função. Normalizamos todas as formas a
// partir do caminho real do pedido, com o parâmetro query como recurso.
function parseSegments(req, incoming) {
  const parts = incoming.pathname.split("/").filter(Boolean).map(safeDecode);
  const tmdbIndex = parts.indexOf("tmdb");
  let fromPath = tmdbIndex >= 0 ? parts.slice(tmdbIndex + 1) : parts;
  if (fromPath.length === 1 && fromPath[0].includes("[")) fromPath = [];
  if (fromPath.length && ALLOWED_ROOTS.has(fromPath[0])) {
    return fromPath.filter(Boolean);
  }

  const raw = req.query?.path;
  if (raw != null) {
    const list = Array.isArray(raw) ? raw : [raw];
    return list
      .flatMap(part => String(part).split("/"))
      .map(safeDecode)
      .filter(Boolean);
  }
  return fromPath;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    json(res, 405, { status_message: "Método não permitido." });
    return;
  }

  const token = (process.env.TMDB_READ_TOKEN || "").trim();
  if (!token || token === "COLOCA_AQUI_O_TEU_TOKEN_DE_LEITURA_TMDB") {
    json(res, 500, {
      status_message: "O token do TMDB não está configurado no servidor (variável TMDB_READ_TOKEN em falta na Vercel)."
    });
    return;
  }

  const incoming = new URL(req.url, "http://localhost");
  const segments = parseSegments(req, incoming);
  if (
    !segments.length ||
    !ALLOWED_ROOTS.has(segments[0]) ||
    segments.some(segment => !SEGMENT_RE.test(segment))
  ) {
    json(res, 404, { status_message: "Recurso não encontrado." });
    return;
  }

  const params = new URLSearchParams(incoming.search);
  params.delete("path");
  const query = params.toString();
  const url = `${TMDB_BASE}/${segments.join("/")}${query ? `?${query}` : ""}`;

  let upstream;
  try {
    upstream = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    });
  } catch {
    json(res, 502, { status_message: "Não foi possível contactar o TMDB." });
    return;
  }

  const body = await upstream.text();
  res.statusCode = upstream.status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  // Listas/detalhes do TMDB são estáveis por minutos; claro para respostas
  // de erro para não eternizarmos um 429/500.
  res.setHeader(
    "Cache-Control",
    upstream.ok ? "public, s-maxage=60, stale-while-revalidate=300" : "no-store"
  );
  res.end(body);
};
