import {
  popularMovies, popularTV, nowPlaying, searchMulti, trending,
  discover, genres, details, seasonDetails
} from "./api.js";
import {
  parseRoute, navigate, searchHref, moviesHref, seriesHref, detailsHref, watchHref
} from "./router.js";
import {
  el, clear, message, button, icon, section, card, detailView, watchView,
  hero, heroSkeleton, continueCard, skeletonCards, titleOf, yearOf, formatRating,
  setBookmarkState
} from "./render.js";
import {
  getMyList, clearMyList, getContinueWatching, saveContinueWatching, removeContinueWatching,
  getRecentSearches, addRecentSearch, clearRecentSearches,
  getNextUnwatched, getPreferredProvider, setPreferredProvider,
  isServerBroken, markServerBroken
} from "./store.js";
import { PROVIDERS } from "./player.js";

const APP_NAME = "AyshaCine";

const main = document.querySelector("#main");
const form = document.querySelector("#search-form");
const input = document.querySelector("#search-input");
const searchBox = document.querySelector("#search-box");
const clearSearchBtn = document.querySelector("#search-clear");
const suggestionsBox = document.querySelector("#search-suggestions");
const header = document.querySelector("#site-header");
const backToTopBtn = document.querySelector("#back-to-top");
const toastRegion = document.querySelector("#toast-region");
const bottomSearchBtn = document.querySelector("#bottom-search");

document.querySelector("#footer-year").textContent = String(new Date().getFullYear());

let routeController = null;
let routeVersion = 0;
let searchTimer = null;
let gridSession = null;
let heroController = null;
let pageCleanup = null;
let recentTimer = null;
let previousHash = null;
let currentHash = window.location.hash || "#/";

/* ---------------------------------- Toasts ---------------------------------- */

function toast(text, iconName = "check") {
  const node = el("div", "toast");
  node.append(icon(iconName), el("span", "", text));
  toastRegion.append(node);
  setTimeout(() => node.classList.add("is-leaving"), 2600);
  setTimeout(() => node.remove(), 2950);
}

function refreshAllBookmarks() {
  document.querySelectorAll("[data-list-toggle]").forEach(node => {
    const [type, id] = node.dataset.listToggle.split(":");
    setBookmarkState(node, type, Number(id));
  });
}

document.addEventListener("ayshacine:list-changed", event => {
  const { added, title } = event.detail || {};
  refreshAllBookmarks();
  toast(
    added ? `${title || "Título"} guardado na Minha Lista` : `${title || "Título"} removido da Minha Lista`,
    added ? "check" : "x"
  );
});

document.addEventListener("ayshacine:continue-removed", event => {
  const { type, id, title } = event.detail || {};
  removeContinueWatching(type, id);
  toast(`${title || "Título"} removido de Continuar a assistir`, "x");
  if (!document.querySelector(".continue-card")) {
    document.querySelector("[data-continue-section]")?.remove();
  }
});

document.addEventListener("ayshacine:watched-changed", event => {
  const detail = event.detail || {};
  if (detail.kind === "movie") {
    toast(detail.watched
      ? `“${detail.title}” marcado como visto`
      : `“${detail.title}” desmarcado`, detail.watched ? "check" : "x");
  } else if (detail.kind === "series-complete" && detail.watched) {
    toast(`“${detail.title}” concluído! Boa maratona 🍿`, "check");
  }
});

document.addEventListener("ayshacine:server-broken", event => {
  const detail = event.detail || {};
  const from = PROVIDERS.find(item => item.id === detail.from)?.label || "Servidor";
  const to = PROVIDERS.find(item => item.id === detail.to)?.label || "outro servidor";
  toast(`${from} não funciona aqui. Mudámos para ${to}.`, "info");
});

/* --------------------------------- Utilidades -------------------------------- */

function errorText(error) {
  return error?.message || "Ocorreu um erro inesperado.";
}

const revealObserver = "IntersectionObserver" in window
  ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      }
    }, { threshold: 0.08, rootMargin: "0px 0px -32px 0px" })
  : null;

function observeReveals(scope = main) {
  if (!revealObserver) return;
  scope.querySelectorAll(".catalog-section, .card, .continue-card, .empty-state").forEach(node => {
    if (!node.classList.contains("reveal")) {
      node.classList.add("reveal");
      revealObserver.observe(node);
    }
  });
}

function setPage(node) {
  clear(main);
  main.append(node);
  window.scrollTo(0, 0);
  requestAnimationFrame(() => observeReveals(main));
}

function isCurrent(version) {
  return version === routeVersion;
}

function goBack(fallback) {
  if (previousHash && previousHash !== window.location.hash) {
    history.back();
  } else {
    navigate(fallback);
  }
}

function updateNav(route) {
  let key = null;
  if (route.name === "home") key = "home";
  else if (route.name === "movies") key = "movies";
  else if (route.name === "series") key = "series";
  else if (route.name === "list") key = "list";
  else if (route.name === "details" || route.name === "watch") {
    key = route.type === "movie" ? "movies" : "series";
  }
  document.querySelectorAll("[data-nav]").forEach(node => {
    if (key && node.dataset.nav === key) node.setAttribute("aria-current", "page");
    else node.removeAttribute("aria-current");
  });
}

function headingWithIcon(title, iconName) {
  const heading = el("h2", "");
  const chip = el("span", "section-icon");
  chip.append(icon(iconName));
  heading.append(chip, el("span", "", title));
  return heading;
}

function scrollControlsFor(track, label) {
  const controls = el("div", "carousel-controls");
  const previous = button(null, () => {
    track.scrollBy({ left: -track.clientWidth * 0.85, behavior: "smooth" });
  }, "button secondary carousel-btn");
  previous.append(icon("chevronLeft"), el("span", "sr-only", "Anterior"));
  previous.setAttribute("aria-label", `Anterior em ${label}`);
  const next = button(null, () => {
    track.scrollBy({ left: track.clientWidth * 0.85, behavior: "smooth" });
  }, "button secondary carousel-btn");
  next.append(icon("chevronRight"), el("span", "sr-only", "Seguinte"));
  next.setAttribute("aria-label", `Seguinte em ${label}`);
  controls.append(previous, next);
  return controls;
}

/* ----------------------------------- Início ---------------------------------- */

function continueSection(entries) {
  const wrapper = el("section", "catalog-section");
  wrapper.dataset.continueSection = "";
  const headingRow = el("div", "section-heading");
  headingRow.append(headingWithIcon("Continuar a assistir", "clock"));
  const track = el("div", "carousel continue-track");
  track.setAttribute("aria-label", "Continuar a assistir");
  for (const entry of entries) track.append(continueCard(entry));
  headingRow.append(scrollControlsFor(track, "Continuar a assistir"));
  wrapper.append(headingRow, track);
  return wrapper;
}

async function loadHome(version, signal) {
  const root = el("div");
  const pageTitle = el("h1", "sr-only", `${APP_NAME} — Descobre filmes e séries`);
  root.append(pageTitle);

  const heroSlot = el("div");
  heroSlot.append(heroSkeleton());
  root.append(heroSlot);

  const continueEntries = getContinueWatching();
  if (continueEntries.length) root.append(continueSection(continueEntries));

  const groups = [
    { view: section("Filmes Populares", "movie", "film", moviesHref()), load: popularMovies },
    { view: section("Séries Populares", "tv", "tv", seriesHref()), load: popularTV },
    { view: section("Lançamentos Recentes", "movie", "sparkles", moviesHref()), load: nowPlaying }
  ];
  for (const group of groups) root.append(group.view.node);
  setPage(root);

  trending(signal).then(data => {
    if (!isCurrent(version)) return;
    const built = hero(data.results || []);
    if (built) {
      heroController = built;
      heroSlot.replaceChildren(built.node);
    } else {
      heroSlot.remove();
    }
  }).catch(error => {
    if (error.name !== "AbortError" && isCurrent(version)) heroSlot.remove();
  });

  for (const group of groups) {
    const run = async () => {
      try {
        const data = await group.load(signal);
        if (isCurrent(version)) {
          group.view.setItems(data.results);
          observeReveals(main);
        }
      } catch (error) {
        if (error.name !== "AbortError" && isCurrent(version)) {
          group.view.setError(errorText(error), run);
        }
      }
    };
    // As secções carregam de forma independente e progressiva.
    run();
  }
}

/* --------------------------- Grelha infinita base ---------------------------- */

function createInfiniteGrid({ grid, status, sentinel, more, version, fetchPage, onData }) {
  const session = {
    page: 0,
    totalPages: 1,
    loading: false,
    failed: false,
    controller: null,
    observer: null,
    disposed: false
  };

  function showStatus(text, kind = "status") {
    clear(status);
    if (text) status.append(message(text, kind));
  }

  async function loadNext() {
    if (session.disposed || !isCurrent(version) || session.loading || session.failed ||
        session.page >= session.totalPages) return;

    const nextPage = session.page + 1;
    session.loading = true;
    session.controller = new AbortController();
    more.hidden = true;

    let skeletons = [];
    if (session.page === 0 && !grid.children.length) {
      showStatus("");
      for (let i = 0; i < 12; i++) {
        const skel = el("div", "skeleton-card");
        skel.append(el("div", "skeleton-poster"), el("div", "skeleton-line"), el("div", "skeleton-line short"));
        skeletons.push(skel);
        grid.append(skel);
      }
    } else {
      showStatus("A carregar mais…");
    }

    try {
      const data = await fetchPage(nextPage, session.controller.signal);
      if (session.disposed || !isCurrent(version)) return;

      const reportedPage = Number(data.page);
      const reportedTotal = Number(data.total_pages);
      if (reportedPage !== nextPage || !Number.isInteger(reportedTotal) || reportedTotal < 0) {
        throw new Error("O TMDB devolveu uma página de resultados inválida.");
      }
      session.page = reportedPage;
      session.totalPages = reportedTotal;

      skeletons.forEach(node => node.remove());
      skeletons = [];

      let appended = 0;
      for (const item of data.results || []) {
        if (!item || !Number.isSafeInteger(Number(item.id)) || Number(item.id) <= 0) continue;
        const type = item.media_type === "tv" ? "tv" : (item.media_type === "movie" ? "movie" : (item.type || "movie"));
        if (!["movie", "tv"].includes(type)) continue;
        const node = card(item, type);
        node.dataset.order = String(grid.children.length);
        grid.append(node);
        appended++;
      }

      onData?.(data, { appended, session });
      observeReveals(main);

      if (!grid.children.length && session.page >= session.totalPages) {
        showStatus("Não foram encontrados resultados.");
      } else if (session.page >= session.totalPages) {
        showStatus("Fim dos resultados disponíveis.");
      } else {
        showStatus("");
        more.hidden = false;
      }
    } catch (error) {
      skeletons.forEach(node => node.remove());
      if (error.name !== "AbortError" && !session.disposed && isCurrent(version)) {
        session.failed = true;
        clear(status);
        status.append(message(errorText(error), "error"));
        status.append(button("Tentar novamente", () => {
          session.failed = false;
          loadNext();
        }));
      }
    } finally {
      session.loading = false;
      session.controller = null;
    }
  }

  session.loadNext = loadNext;
  session.reset = () => {
    session.controller?.abort();
    session.loading = false;
    session.page = 0;
    session.totalPages = 1;
    session.failed = false;
    clear(grid);
    clear(status);
    loadNext();
  };
  session.dispose = () => {
    session.disposed = true;
    session.observer?.disconnect();
    session.controller?.abort();
  };

  session.observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) loadNext();
  }, { rootMargin: "300px 0px" });
  session.observer.observe(sentinel);
  more.addEventListener("click", () => loadNext());

  return session;
}

function stopGrid() {
  gridSession?.dispose();
  gridSession = null;
}

/* ---------------------------------- Pesquisa --------------------------------- */

function scheduleRecentSearch(query) {
  clearTimeout(recentTimer);
  recentTimer = setTimeout(() => {
    const route = parseRoute();
    if (route.name === "search" && route.query === query) addRecentSearch(query);
  }, 1800);
}

function searchPage(query, version) {
  const root = el("div");

  if (!query) {
    root.append(el("h1", "", "Pesquisar"));
    const empty = el("div", "empty-state");
    const emptyIcon = el("span", "empty-icon");
    emptyIcon.append(icon("search"));
    empty.append(
      emptyIcon,
      el("h2", "", "O que queres ver hoje?"),
      el("p", "", "Escreve o nome de um filme ou série na pesquisa acima. Prime a tecla / em qualquer ponto da página para saltares diretamente para a pesquisa.")
    );
    const recents = getRecentSearches();
    if (recents.length) {
      const chips = el("div", "recent-chips");
      chips.setAttribute("aria-label", "Pesquisas recentes");
      for (const recent of recents) {
        const chip = button(recent, () => {
          addRecentSearch(recent);
          navigate(searchHref(recent));
        }, "filter-chip");
        chips.append(chip);
      }
      empty.append(chips);
    }
    root.append(empty);
    setPage(root);
    return;
  }

  scheduleRecentSearch(query);

  root.append(el("h1", "", `Resultados para “${query}”`));
  const count = el("p", "results-count", "");
  count.setAttribute("role", "status");

  const filterBar = el("div", "filter-bar");
  filterBar.setAttribute("aria-label", "Filtrar resultados");
  const typeFilters = [
    { key: "all", label: "Todos" },
    { key: "movie", label: "Filmes" },
    { key: "tv", label: "Séries" }
  ];
  let activeType = "all";
  const filterButtons = typeFilters.map(({ key, label }) => {
    const chip = button(label, () => {
      activeType = key;
      filterButtons.forEach(b => b.setAttribute("aria-pressed", String(b === chip)));
      applySearchView();
    }, "filter-chip");
    chip.setAttribute("aria-pressed", String(key === "all"));
    filterBar.append(chip);
    return chip;
  });

  const sortLabel = el("label", "sort-label");
  sortLabel.append(el("span", "", "Ordenar:"));
  const sortSelect = el("select", "sort-select");
  sortSelect.setAttribute("aria-label", "Ordenar resultados");
  for (const [value, label] of [
    ["relevance", "Mais relevantes"],
    ["rating", "Melhor avaliados"],
    ["year", "Mais recentes"],
    ["title", "A–Z"]
  ]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    sortSelect.append(option);
  }
  sortLabel.append(sortSelect);
  filterBar.append(sortLabel);

  const grid = el("div", "results-grid");
  const status = el("div", "search-status");
  const sentinel = el("div", "sentinel");
  const more = button("Carregar mais resultados", () => {}, "button secondary");
  more.hidden = true;
  const filterNote = el("p", "muted small", "");
  filterNote.hidden = true;

  root.append(count, filterBar, grid, filterNote, status, more, sentinel);
  setPage(root);

  let totalResults = null;

  function visibleCards() {
    return [...grid.querySelectorAll(".card")];
  }

  function applySearchView() {
    const cards = visibleCards();
    let visible = 0;
    for (const node of cards) {
      const show = activeType === "all" || node.dataset.type === activeType;
      node.hidden = !show;
      if (show) visible++;
    }
    filterNote.hidden = !(cards.length && visible === 0);
    if (filterNote.hidden === false) {
      filterNote.textContent = "Nenhum resultado deste tipo entre os já carregados. Carrega mais ou muda o filtro.";
    }
    if (totalResults != null) {
      const base = `${totalResults} resultado${totalResults === 1 ? "" : "s"} para “${query}”`;
      count.textContent = activeType === "all" || !cards.length
        ? base
        : `${visible} de ${cards.length} carregados`;
    }
  }

  function sortCards(mode) {
    const cards = visibleCards();
    const by = {
      relevance: (a, b) => Number(a.dataset.order || 0) - Number(b.dataset.order || 0),
      rating: (a, b) => (Number(b.dataset.rating || 0) - Number(a.dataset.rating || 0)),
      year: (a, b) => (Number(b.dataset.year || 0) - Number(a.dataset.year || 0)),
      title: (a, b) => (a.dataset.title || "").localeCompare(b.dataset.title || "", "pt")
    }[mode] || (() => 0);
    cards.sort(by).forEach(node => grid.append(node));
  }

  sortSelect.addEventListener("change", () => {
    sortCards(sortSelect.value);
    applySearchView();
  });

  gridSession = createInfiniteGrid({
    grid, status, sentinel, more, version,
    fetchPage: (page, signal) => searchMulti(query, page, signal),
    onData(data) {
      if (Number.isFinite(Number(data.total_results))) totalResults = Number(data.total_results);
      if (sortSelect.value !== "relevance") sortCards(sortSelect.value);
      applySearchView();
    }
  });
  gridSession.loadNext();
}

/* ------------------------------ Filmes / Séries ------------------------------ */

function browsePage(type, initialGenre, version, signal) {
  const isMovie = type === "movie";
  const root = el("div");
  root.append(el("h1", "", isMovie ? "Filmes" : "Séries"));
  root.append(el("p", "lead",
    isMovie
      ? "Os filmes mais populares do momento, para descobrires a tua próxima sessão."
      : "As séries mais populares do momento, das novas temporadas aos clássicos que toda a gente fala."));

  const genreBar = el("div", "genre-chips");
  genreBar.setAttribute("aria-label", "Filtrar por género");
  root.append(genreBar);

  const grid = el("div", "results-grid");
  const status = el("div", "search-status");
  const sentinel = el("div", "sentinel");
  const more = button("Carregar mais resultados", () => {}, "button secondary");
  more.hidden = true;
  root.append(grid, status, more, sentinel);
  setPage(root);

  const state = { genreId: initialGenre || null };

  function setGenre(genreId, { updateUrl = true } = {}) {
    state.genreId = genreId;
    genreBar.querySelectorAll(".genre-chip").forEach(chip => {
      chip.setAttribute("aria-pressed", String(Number(chip.dataset.genre || 0) === (genreId || 0)));
    });
    if (updateUrl) {
      const href = isMovie ? moviesHref(genreId) : seriesHref(genreId);
      history.replaceState(null, "", href);
    }
    gridSession?.reset();
  }

  const allChip = button("Todos", () => setGenre(null), "genre-chip");
  allChip.dataset.genre = "0";
  allChip.setAttribute("aria-pressed", String(!state.genreId));
  genreBar.append(allChip);

  genres(type, signal).then(data => {
    if (!isCurrent(version)) return;
    for (const genre of data.genres || []) {
      if (!genre?.id || !genre?.name) continue;
      const chip = button(genre.name, () => setGenre(genre.id), "genre-chip");
      chip.dataset.genre = String(genre.id);
      chip.setAttribute("aria-pressed", String(state.genreId === genre.id));
      genreBar.append(chip);
    }
  }).catch(() => {
    // Sem géneros a página continua com ordenação por popularidade.
  });

  gridSession = createInfiniteGrid({
    grid, status, sentinel, more, version,
    fetchPage: (page, sig) => state.genreId
      ? discover(type, page, state.genreId, sig)
      : (isMovie ? popularMovies(sig, page) : popularTV(sig, page)),
    onData() {}
  });
  gridSession.loadNext();
}

/* -------------------------------- Minha Lista -------------------------------- */

function listPage(version) {
  const root = el("div");
  const entries = getMyList();

  const head = el("div", "page-head");
  head.append(el("h1", "", "Minha Lista"));
  const countText = entries.length === 1
    ? "1 título guardado"
    : `${entries.length} títulos guardados`;
  const lead = el("p", "lead", entries.length
    ? `${countText}. Guarda filmes e séries com o botão + nos cartões e revê-os aqui, neste dispositivo.`
    : "Os títulos que guardares aparecem aqui.");
  head.append(lead);
  root.append(head);

  if (!entries.length) {
    const empty = el("div", "empty-state");
    const emptyIcon = el("span", "empty-icon");
    emptyIcon.append(icon("bookmark"));
    const explore = el("a", "button primary", "Explorar filmes");
    explore.href = "#/movies";
    empty.append(
      emptyIcon,
      el("h2", "", "A tua lista está vazia"),
      el("p", "", "Passa o rato sobre um cartão e toca no + para guardares filmes e séries para veres depois.")
    );
    const actions = el("div", "list-head-actions");
    actions.style.justifyContent = "center";
    const exploreSeries = el("a", "button secondary", "Explorar séries");
    exploreSeries.href = "#/series";
    actions.append(explore, exploreSeries);
    empty.append(actions);
    root.append(empty);
    setPage(root);
    return;
  }

  const clearBtn = button("Limpar lista", () => {}, "button secondary");
  let armed = false;
  let armTimer = null;
  clearBtn.prepend(icon("trash"));
  clearBtn.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      clearBtn.classList.add("is-armed");
      clearBtn.querySelector("span:last-child")?.replaceWith(el("span", "", "Confirmar limpeza?"));
      armTimer = setTimeout(() => {
        armed = false;
        clearBtn.classList.remove("is-armed");
        listPage(version);
      }, 3500);
      return;
    }
    clearTimeout(armTimer);
    clearMyList();
    toast("Minha Lista limpa", "trash");
    listPage(version);
  });
  const headActions = el("div", "list-head-actions");
  headActions.append(clearBtn);
  root.append(headActions);

  const grid = el("div", "results-grid");
  for (const entry of entries) {
    const item = {
      id: entry.id,
      media_type: entry.type,
      title: entry.title,
      poster_path: entry.posterPath,
      backdrop_path: entry.backdropPath,
      vote_average: entry.voteAverage,
      release_date: entry.year ? `${entry.year}-01-01` : undefined
    };
    grid.append(card(item, entry.type));
  }
  root.append(grid);
  setPage(root);

  const onListChanged = event => {
    if (event.detail?.added) return;
    if (!isCurrent(version)) return;
    const node = grid.querySelector(`[data-card-key="${event.detail.type}:${event.detail.id}"]`);
    node?.remove();
    if (!grid.querySelector(".card")) listPage(version);
  };
  document.addEventListener("ayshacine:list-changed", onListChanged);
  pageCleanup = () => document.removeEventListener("ayshacine:list-changed", onListChanged);
}

/* ------------------------------ Conteúdo/Assistir ---------------------------- */

async function loadContent(route, version, signal) {
  const root = el("div");
  root.append(message("A carregar conteúdo…"));
  setPage(root);

  try {
    const data = await details(route.type, route.id, signal, {
      includeExtras: route.name === "details"
    });
    if (!isCurrent(version)) return;

    document.title = route.name === "watch"
      ? `Assistir ${titleOf(data, route.type)} — ${APP_NAME}`
      : `${titleOf(data, route.type)} — ${APP_NAME}`;

    if (route.name === "watch") {
      const firstSeason = route.type === "tv"
        ? data.seasons?.find(item => item.season_number > 0)?.season_number ?? null
        : null;
      // Retoma no próximo episódio não visto (não regressa ao episódio 1).
      const resume = route.type === "tv"
        ? getNextUnwatched(route.type, route.id, data.seasons)
        : null;
      const initialSelection = resume ?? { season: firstSeason, episode: 1 };
      const preferredProvider = getPreferredProvider();
      const usableProviders = PROVIDERS.filter(item => !isServerBroken(route.type, route.id, item.id));
      const initialProvider =
        (usableProviders.find(item => item.id === preferredProvider) || usableProviders[0] || PROVIDERS[0]).id;

      const view = watchView(data, route.type, goBack, {
        season: initialSelection.season,
        episode: initialSelection.episode,
        providerId: initialProvider
      });
      setPage(view.node);

      const seriesCompleted = route.type === "tv" && !resume &&
        Array.isArray(data.seasons) &&
        data.seasons.some(season => season.season_number > 0) &&
        data.seasons.filter(season => season.season_number > 0)
          .every(season => Number.isInteger(season.episode_count) && season.episode_count > 0);
      if (!seriesCompleted) saveContinueWatching(data, route.type, initialSelection);
      view.onProgress = selection => saveContinueWatching(data, route.type, selection);
      view.onContinueChange = selection => {
        if (selection) saveContinueWatching(data, route.type, selection);
        else removeContinueWatching(route.type, route.id);
      };
      view.onProviderChange = providerId => setPreferredProvider(providerId);
      view.onReportBroken = providerId => markServerBroken(route.type, route.id, providerId);

      if (route.type === "tv") {
        view.changeSeason = season => {
          view.loadSeason([]);
          seasonDetails(route.id, season, signal).then(result => {
            if (isCurrent(version)) view.loadSeason(result.episodes);
          }).catch(error => {
            if (error.name !== "AbortError" && isCurrent(version)) view.loadSeason([]);
          });
        };
        const initialSeasonToLoad = Number.isInteger(initialSelection.season)
          ? initialSelection.season : firstSeason;
        if (Number.isInteger(initialSeasonToLoad)) {
          seasonDetails(route.id, initialSeasonToLoad, signal).then(result => {
            if (isCurrent(version)) view.loadSeason(result.episodes);
          }).catch(error => {
            if (error.name !== "AbortError" && isCurrent(version)) view.loadSeason([]);
          });
        }
      }
      return;
    }

    const view = detailView(data, route.type, goBack);
    setPage(view.node);
    view.cast(Array.isArray(data.credits?.cast) ? data.credits.cast : []);
    view.recommendations(data.recommendations?.results);
    observeReveals(main);
  } catch (error) {
    if (error.name === "AbortError" || !isCurrent(version)) return;
    clear(root);
    const actions = el("div", "detail-actions");
    actions.append(
      button("Tentar novamente", () => renderRoute()),
      button("Ir para o início", () => navigate("#/"), "button secondary")
    );
    root.append(
      el("h1", "", "Conteúdo indisponível"),
      message(errorText(error), "error"),
      actions
    );
  }
}

/* ------------------------------------ Rota ----------------------------------- */

function renderRoute() {
  clearTimeout(searchTimer);
  clearTimeout(recentTimer);
  stopGrid();
  pageCleanup?.();
  pageCleanup = null;
  heroController?.destroy();
  heroController = null;
  routeController?.abort();
  routeController = new AbortController();
  const version = ++routeVersion;
  const route = parseRoute();

  updateNav(route);
  main.classList.toggle("no-top-padding", route.name === "home");

  if (!(suggestionsOpen && document.activeElement === input)) closeSuggestions();

  if (document.activeElement !== input) {
    input.value = route.name === "search" ? route.query : "";
  }
  syncSearchClear();

  if (route.name === "home") {
    document.title = `${APP_NAME} — Filmes e Séries`;
    loadHome(version, routeController.signal);
  } else if (route.name === "search") {
    document.title = `Pesquisa — ${APP_NAME}`;
    searchPage(route.query, version);
  } else if (route.name === "movies") {
    document.title = `Filmes — ${APP_NAME}`;
    browsePage("movie", route.genre, version, routeController.signal);
  } else if (route.name === "series") {
    document.title = `Séries — ${APP_NAME}`;
    browsePage("tv", route.genre, version, routeController.signal);
  } else if (route.name === "list") {
    document.title = `Minha Lista — ${APP_NAME}`;
    listPage(version);
  } else if (route.name === "details" || route.name === "watch") {
    document.title = `${route.name === "watch" ? "Assistir" : "Detalhes"} — ${APP_NAME}`;
    loadContent(route, version, routeController.signal);
  } else {
    document.title = `Página não encontrada — ${APP_NAME}`;
    const root = el("div");
    const empty = el("div", "empty-state");
    const emptyIcon = el("span", "empty-icon");
    emptyIcon.append(icon("film"));
    const homeBtn = button("Ir para o início", () => navigate("#/"));
    empty.append(
      emptyIcon,
      el("h2", "", "Página não encontrada"),
      el("p", "", `Este endereço não corresponde a uma página da ${APP_NAME}.`),
      homeBtn
    );
    root.append(empty);
    setPage(root);
  }
}

/* ------------------------- Sugestões de pesquisa ----------------------------- */

let suggestionsOpen = false;
let suggestionItems = [];
let suggestionIndex = -1;
let suggestionController = null;
let suggestionTimer = null;

function syncSearchClear() {
  const hasValue = Boolean(input.value);
  clearSearchBtn.hidden = !hasValue;
  searchBox.classList.toggle("has-query", hasValue);
}

function closeSuggestions() {
  suggestionsOpen = false;
  suggestionItems = [];
  suggestionIndex = -1;
  suggestionsBox.hidden = true;
  suggestionsBox.replaceChildren();
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}

function setActiveSuggestion(index) {
  const items = [...suggestionsBox.querySelectorAll(".suggestion-item[data-suggestion-index]")];
  suggestionIndex = items.length ? ((index % items.length) + items.length) % items.length : -1;
  items.forEach((node, i) => {
    node.classList.toggle("is-active", i === suggestionIndex);
    if (i === suggestionIndex) {
      node.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", node.id);
      node.scrollIntoView({ block: "nearest" });
    } else {
      node.setAttribute("aria-selected", "false");
    }
  });
}

function suggestionLink(item, index) {
  const type = item.media_type;
  const link = el("a", "suggestion-item");
  link.href = detailsHref(type, item.id);
  link.id = `search-suggestion-${index}`;
  link.dataset.suggestionIndex = String(index);
  link.setAttribute("role", "option");
  link.setAttribute("aria-selected", "false");

  const thumb = el("span", "suggestion-thumb");
  const posterUrl = item.poster_path ? `https://image.tmdb.org/t/p/w92${item.poster_path}` : null;
  if (posterUrl && /^\/[A-Za-z0-9_.-]+$/.test(item.poster_path)) {
    const img = document.createElement("img");
    img.src = posterUrl;
    img.alt = "";
    img.loading = "lazy";
    thumb.append(img);
  } else {
    thumb.append(icon(type === "tv" ? "tv" : "film"));
  }
  link.append(thumb);

  const info = el("span", "suggestion-info");
  info.append(el("strong", "", titleOf(item, type)));
  const meta = el("span", "suggestion-meta");
  const year = yearOf(item, type);
  if (year) meta.append(el("span", "", year));
  meta.append(el("span", "", type === "movie" ? "Filme" : "Série"));
  const rating = formatRating(item);
  if (rating) {
    const star = el("span", "star");
    star.append(icon("star"));
    meta.append(star, el("span", "", rating));
  }
  info.append(meta);
  link.append(info);
  return link;
}

function showResultSuggestions(items, query) {
  suggestionItems = items;
  suggestionIndex = -1;
  suggestionsBox.replaceChildren(el("div", "suggestions-title", "Resultados"));
  items.forEach((item, i) => suggestionsBox.append(suggestionLink(item, i)));
  const footer = el("div", "suggestions-footer");
  const seeAll = el("a", "suggestions-clear", `Ver todos os resultados para “${query}”`);
  seeAll.href = searchHref(query);
  footer.append(seeAll);
  suggestionsBox.append(footer);

  suggestionsBox.hidden = false;
  suggestionsOpen = true;
  input.setAttribute("aria-expanded", "true");
}

function showRecentSuggestions() {
  const recents = getRecentSearches();
  if (!recents.length) {
    closeSuggestions();
    return;
  }
  suggestionItems = recents.map(q => ({ recent: q }));
  suggestionIndex = -1;
  suggestionsBox.replaceChildren(el("div", "suggestions-title", "Pesquisas recentes"));
  recents.forEach((query, i) => {
    const node = el("button", "suggestion-item");
    node.type = "button";
    node.id = `search-suggestion-${i}`;
    node.dataset.suggestionIndex = String(i);
    node.dataset.recentQuery = query;
    node.setAttribute("role", "option");
    node.setAttribute("aria-selected", "false");
    const thumb = el("span", "suggestion-thumb");
    thumb.append(icon("clock"));
    const info = el("span", "suggestion-info");
    info.append(el("strong", "", query));
    node.append(thumb, info);
    suggestionsBox.append(node);
  });
  const footer = el("div", "suggestions-footer");
  const clearBtn = button("Limpar recentes", () => {
    clearRecentSearches();
    closeSuggestions();
    input.focus();
  }, "suggestions-clear");
  footer.append(clearBtn);
  suggestionsBox.append(footer);

  suggestionsBox.hidden = false;
  suggestionsOpen = true;
  input.setAttribute("aria-expanded", "true");
}

async function fetchSuggestions(query) {
  suggestionController?.abort();
  if (query.length < 2) {
    if (!query) showRecentSuggestions();
    else closeSuggestions();
    return;
  }
  suggestionController = new AbortController();
  try {
    const data = await searchMulti(query, 1, suggestionController.signal);
    if (suggestionController.signal.aborted) return;
    if (input.value.trim() !== query) return;
    const items = (data.results || [])
      .filter(item => item && ["movie", "tv"].includes(item.media_type) &&
        Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0)
      .slice(0, 6);
    if (!items.length) {
      suggestionItems = [];
      suggestionsBox.replaceChildren(el("div", "suggestions-empty", `Sem sugestões para “${query}”. Prime Enter para pesquisar.`));
      suggestionsBox.hidden = false;
      suggestionsOpen = true;
      input.setAttribute("aria-expanded", "true");
      return;
    }
    showResultSuggestions(items, query);
  } catch (error) {
    if (error.name !== "AbortError") closeSuggestions();
  }
}

function scheduleSuggestions() {
  clearTimeout(suggestionTimer);
  suggestionTimer = setTimeout(() => fetchSuggestions(input.value.trim()), 220);
}

// Enter envia de imediato; fora da página de pesquisa, escrever apenas mostra
// sugestões (a navegação acontece ao premir Enter ou numa sugestão).
function updateSearchRoute() {
  clearTimeout(searchTimer);
  const apply = () => {
    const hash = searchHref(input.value);
    if (window.location.hash === hash) return;
    navigate(hash, { replace: parseRoute().name === "search" });
  };
  if (parseRoute().name === "search") searchTimer = setTimeout(apply, 400);
}

function submitSearch() {
  const query = input.value.trim();
  if (query) addRecentSearch(query);
  closeSuggestions();
  navigate(searchHref(query), { replace: parseRoute().name === "search" });
}

input.addEventListener("input", () => {
  syncSearchClear();
  scheduleSuggestions();
  updateSearchRoute();
});

input.addEventListener("focus", () => {
  syncSearchClear();
  if (!input.value.trim()) showRecentSuggestions();
  else scheduleSuggestions();
});

input.addEventListener("keydown", event => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (!suggestionsOpen || !suggestionItems.length) return;
    event.preventDefault();
    const delta = event.key === "ArrowDown" ? 1 : -1;
    setActiveSuggestion(suggestionIndex + delta);
  } else if (event.key === "Enter" && suggestionIndex >= 0 && suggestionsOpen) {
    const active = suggestionsBox.querySelector(`#search-suggestion-${suggestionIndex}`);
    if (!active) return;
    event.preventDefault();
    if (active.dataset.recentQuery) {
      input.value = active.dataset.recentQuery;
      syncSearchClear();
      submitSearch();
    } else {
      closeSuggestions();
      navigate(active.getAttribute("href"));
    }
  } else if (event.key === "Escape") {
    closeSuggestions();
  }
});

input.addEventListener("blur", () => {
  setTimeout(() => {
    if (!searchBox.contains(document.activeElement)) closeSuggestions();
  }, 120);
});

// pointerdown acontece antes do blur: tratamos o clique nas sugestões aqui.
suggestionsBox.addEventListener("pointerdown", event => {
  const item = event.target.closest(".suggestion-item");
  if (!item) return;
  event.preventDefault();
  if (item.dataset.recentQuery) {
    input.value = item.dataset.recentQuery;
    syncSearchClear();
    submitSearch();
  } else if (item.getAttribute("href")) {
    closeSuggestions();
    navigate(item.getAttribute("href"));
  }
});

document.addEventListener("click", event => {
  if (!searchBox.contains(event.target)) closeSuggestions();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  submitSearch();
});

clearSearchBtn.addEventListener("click", () => {
  input.value = "";
  syncSearchClear();
  input.focus();
  showRecentSuggestions();
  if (parseRoute().name === "search") navigate("#/search", { replace: true });
});

document.addEventListener("keydown", event => {
  const target = event.target;
  const inField = target instanceof HTMLElement &&
    (target.tagName === "INPUT" || target.tagName === "TEXTAREA" ||
     target.tagName === "SELECT" || target.isContentEditable);
  if (event.key === "/" && !inField && !event.metaKey && !event.ctrlKey && !event.altKey) {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
    input.focus();
    input.select?.();
  }
});

bottomSearchBtn?.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => input.focus(), 60);
});

/* --------------------------- Cabeçalho / voltar ao topo ---------------------- */

function onScroll() {
  header.classList.toggle("is-scrolled", window.scrollY > 8);
  backToTopBtn.classList.toggle("is-visible", window.scrollY > 700);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

backToTopBtn.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

/* ---------------------------------- Arranque --------------------------------- */

window.addEventListener("hashchange", () => {
  previousHash = currentHash;
  currentHash = window.location.hash || "#/";
  renderRoute();
});

if ("serviceWorker" in navigator &&
    (location.protocol === "https:" || location.hostname === "localhost" ||
     location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      // A aplicação continua utilizável sem Service Worker.
    });
  });
}

syncSearchClear();
renderRoute();
