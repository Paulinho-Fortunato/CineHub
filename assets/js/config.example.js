// APENAS para desenvolvimento local com servidor estático simples
// (ex.: py -m http.server 8000), onde não existe a função /api/tmdb.
//
// Em produção o token NUNCA está no browser: vive na variável de
// ambiente TMDB_READ_TOKEN da Vercel e só a função api/tmdb/[...path].js
// o utiliza, no servidor. Consulta o README.
//
// Para o fallback local: copia este ficheiro para config.js (mesma pasta,
// já está no .gitignore) e substitui o marcador pelo teu API Read Access
// Token do TMDB (https://developer.themoviedb.org/docs/getting-started).
export const TMDB_READ_TOKEN = "COLOCA_AQUI_O_TEU_TOKEN_DE_LEITURA_TMDB";
