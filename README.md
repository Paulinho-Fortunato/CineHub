# AyshaCine

> O teu cinema, a tua história.

Catálogo independente de filmes e séries com dados do TMDB e reprodução
externa. Sem frameworks, dependências de instalação ou compilação —
HTML, CSS e JavaScript puros, instalável como PWA.

## Funcionalidades

- **Início** com hero cinematográfico dos destaques do dia (roda
  automaticamente, pausa com o rato/teclado, setas e indicadores).
- **Continuar a assistir**: o que abres na página de reprodução fica
  guardado neste dispositivo (localStorage) e reaparece no início, com
  temporada/episódio e botão de remover.
- **Minha Lista**: guarda filmes e séries com o botão `+` nos cartões ou
  na página de detalhes; revê-os em `#/list` (também local).
- **Pesquisa com sugestões**: resultados enquanto escreves (com poster,
  ano e classificação), recentes guardadas, navegação por teclado
  (↑/↓/Enter/Esc), botão de limpar e atalho `/` para focar a pesquisa.
- **Página de pesquisa** com filtros Todos/Filmes/Séries, ordenação
  (relevância, melhor avaliados, mais recentes, A–Z), rolagem infinita e
  estatísticas de resultados.
- **Filmes e Séries** (`#/movies`, `#/series`) com filtro por género
  vindo do TMDB e rolagem infinita.
- **Detalhes** com imagem de fundo em largura total, chips de
  classificação/ano/duração/temporadas, géneros clicáveis (levam à
  listagem filtrada), elenco em carrossel, recomendações e **trailer do
  YouTube em janela modal** quando o TMDB o disponibiliza.
- **Reprodução** com spinner de carregamento, lista de episódios com
  anterior/seguinte, sinopse e guardar progresso.
- **Servidores alternativos** no leitor (4 fornecedores externos): se um
  falhar, muda de servidor sem sair da página; o botão "Este link não
  funciona" memoriza a falha só para esse título e sugere o próximo, e a
  tua preferência é lembrada entre sessões.
- **Progresso por episódio:** marca episódios/temporadas como vistos
  (✓ nos episódios; "Já vi" nos filmes) e o "Continuar a assistir" retoma
  no próximo episódio não visto; série concluída sai da lista.
- Cartões com classificação, tipo (Filme/Série), overlay de play ao
  passar o rato e botão rápido de Minha Lista.
- Cabeçalho fixo com sombra ao rolar, navegação inferior em telemóvel,
  botão "voltar ao topo", notificações (toasts), esqueletos de
  carregamento e estados vazios/de erro com recuperação.
- PWA com manifesto e ícones novos (`scripts/generate-icons.py` regenera
  os ícones de 192/512 px).
- Paleta visual em **preto, azul e castanho** (fundo preto-azulado, azul
  como cor principal e castanho/caramelo nos destaques); os botões têm
  preenchimento preto, com contorno azul apenas no estado ativo/hover.

## Rotas

As rotas usam fragmentos (`#`), pelo que uma visita direta carrega
`index.html` sem necessidade de rewrites:

| Rota | Página |
| --- | --- |
| `#/` | Início (hero + catálogos) |
| `#/movies` / `#/series` | Listagens com filtro por género (`?genre=<id>`) |
| `#/list` | Minha Lista |
| `#/search?q=<texto>` | Resultados da pesquisa |
| `#/movie/<id>` / `#/tv/<id>` | Detalhes |
| `#/movie/<id>/watch` / `#/tv/<id>/watch` | Reprodução |

## Configuração do token (importante)

O token do TMDB **nunca está no código nem no browser**. Em produção vive
apenas na variável de ambiente **`TMDB_READ_TOKEN`** do projeto Vercel
(definida como *Sensitive* para production, preview e development) e é
usado, só no servidor, pela função `api/tmdb.js`, que faz proxy
para `https://api.themoviedb.org/3/...` com lista branda de caminhos
(movie, tv, search, trending, genre, discover). O cliente pede apenas
`/api/tmdb?path=<caminho>`.

Para gerar/rodar o token: conta no TMDB em
https://developer.themoviedb.org/docs/getting-started e obtém o **API
Read Access Token** na área da API.

- **Produção (Vercel):** Settings → Environment Variables → criar
  `TMDB_READ_TOKEN` com o valor. Não publicar o valor em nenhum ficheiro.
- **Local com funções:** copia `.env.example` para `.env.local`, cola o
  token e corre `npx vercel dev`.
- **Local só estático (fallback):** `py -m http.server 8000` não tem
  funções `/api`; só para testares a interface, copia
  `assets/js/config.example.js` para `assets/js/config.js` e substitui o
  marcador pelo token. `config.js` está no `.gitignore`: **nunca o**
  **committes nem o incluas em deploy público**, porque nesse modo o
  browser recebe a credencial.

> Se um token tiver sido alguma vez commitado/publicado, revoga-o no TMDB
> e gera um novo: apagar o ficheiro do HEAD não apaga o histórico do Git.
> Depois atualiza apenas a variável na Vercel.

## Execução local

Com Python instalado, na pasta do projeto:

```
py -m http.server 8000
```

Visita http://localhost:8000/ . Não uses `file://` para testar o PWA.
O Service Worker requer HTTPS ou uma origem local permitida pelo browser.
Nota: com servidor estático simples a interface abre, mas os dados do TMDB
precisam do fallback local (`config.js`, ver acima) ou de `npx vercel dev`
com `.env.local`.

## Publicação

Na Vercel: importa o repositório GitHub, define a variável
`TMDB_READ_TOKEN` (Sensitive) e publica. A função em `api/tmdb.js`
é detetada automaticamente; não há build nem comando de instalação.
**Não incluas `assets/js/config.js` no deploy** — ele não é necessário
em produção e exporia a credencial.

Em alojamento estático sem funções, a app não consegue falar com o TMDB
sem uma credencial no browser; nesse cenário usa apenas o fallback local
descrito acima, assumindo que o token fica público para os visitantes.

Está incluído um `vercel.json` com cabeçalhos de segurança, `no-cache`
para o Service Worker e o tipo MIME correto do manifesto.

Confirma em DevTools que:

- `manifest.webmanifest` e os dois ícones são servidos sem erro;
- `service-worker.js` é registado e controla a página após recarregar;
- as rotas de pesquisa, detalhes e reprodução sobrevivem a recarregamentos;
- os pedidos ao TMDB são autorizados;
- a interface básica abre offline depois de uma primeira visita online.

O offline é parcial: apenas recursos e respostas já armazenados poderão
estar disponíveis. Não há garantia de novas pesquisas ou reprodução offline.

## Reprodução externa

Os endereços do fornecedor são construídos em `assets/js/player.js`.
A política de incorporação, a disponibilidade dos vídeos e os direitos de
distribuição têm de ser confirmados antes de utilizar a integração em
produção. A aplicação não inspeciona o iframe nem contorna restrições.

## Fontes técnicas

- https://developer.themoviedb.org/reference/search-multi
- https://developer.themoviedb.org/docs/faq
- https://www.themoviedb.org/about/logos-attribution
