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

  // req.query.path: segmentos do catch-all (ex.: ["movie", "550"]).
  const incoming = new URL(req.url, "http://localhost");
  let segments = Array.isArray(req.query?.path)
    ? req.query.path
    : incoming.pathname.replace(/^\/api\/tmdb\/?/, "").split("/").filter(Boolean);

  segments = segments.map(part => decodeURIComponent(String(part)));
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
