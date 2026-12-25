// Proxy servidor do TMDB para a AyshaCine (Vercel Function).
//
// O token vive apenas na variável de ambiente TMDB_READ_TOKEN do projeto
// Vercel: nunca é enviado para o browser nem fica no repositório.
// O cliente pede /api/tmdb?path=/movie/popular&language=pt-PT&page=1 e esta
// função acrescenta a autenticação antes de chamar
// https://api.themoviedb.org/3/movie/popular?language=pt-PT&page=1.
//
// Nota: uma única função com o caminho por parâmetro, em vez de catch-all
// ([...path].js): neste projeto a rota catch-all devolvia 404 NOT_FOUND
// da própria Vercel, sem executar a função.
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

// O caminho chega sempre por req.query.path (ex.: "/movie/popular"),
// mas aceita também array ou valor sem barra inicial, por robustez.
function parseSegments(req, incoming) {
  let raw = req.query?.path ?? incoming.searchParams.get("path");
  if (raw == null) {
    // Último recurso: /api/tmdb/<restante> escrito diretamente no URL.
    const parts = incoming.pathname.split("/").filter(Boolean).map(safeDecode);
    const idx = parts.indexOf("tmdb");
    return idx >= 0 ? parts.slice(idx + 1).filter(Boolean) : [];
  }
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .flatMap(part => String(part).split("/"))
    .map(safeDecode)
    .filter(Boolean);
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
  // Listas/detalhes do TMDB são estáveis por minutos; não cachear erros
  // para não eternizarmos um 429/500.
  res.setHeader(
    "Cache-Control",
    upstream.ok ? "public, s-maxage=60, stale-while-revalidate=300" : "no-store"
  );
  res.end(body);
};
