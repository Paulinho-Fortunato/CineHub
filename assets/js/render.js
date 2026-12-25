import { imageUrl } from "./api.js";
import { detailsHref, watchHref, moviesHref, seriesHref } from "./router.js";
import { playbackUrl, PROVIDERS } from "./player.js";
import {
  isInMyList, normalizeEntry, toggleMyList,
  isEpisodeWatched, toggleEpisodeWatched, setSeasonWatched, getNextUnwatched,
  isMovieWatched, setMovieWatched, removeContinueWatching, isServerBroken
} from "./store.js";

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}

export function clear(node) {
  node.replaceChildren();
}

const ICONS = {
  arrowLeft: '<path d="m15 18-6-6 6-6"/>',
  arrowRight: '<path d="m9 18 6-6-6-6"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  playCircle: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5 3.5-5 3.5z"/>',
  star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1L7.3 14 2.5 9.4l6.6-.9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  bookmark: '<path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1z"/>',
  external: '<path d="M14 5h5v5"/><path d="m19 5-8 8"/><path d="M19 13v5H6V6h5"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m14 6-6 6 6 6"/>',
  chevronRight: '<path d="m10 6 6 6-6 6"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/>',
  tv: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 3 4 4 4-4"/>',
  flame: '<path d="M12 22c4.4 0 7-2.8 7-6.5 0-3-2-5.3-3.5-7C14 6.8 13 5 13 2c-3 2-5 4.6-5 7-1-.5-1.7-1.4-2-2.5C5.4 8.2 5 10 5 12c0 4.5 2.6 10 7 10z"/>',
  home: '<path d="m4 11 8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  trash: '<path d="M4 7h16M10 7V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2m3 0-1 13a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1L7 7"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>'
};

// Ícones de estrela/play são preenchidos; os restantes são de traço.
const FILLED_ICONS = new Set(["star", "play"]);

export function icon(name, label = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.dataset.icon = name;
  svg.setAttribute("aria-hidden", label ? "false" : "true");
  svg.setAttribute("focusable", "false");
  if (label) svg.setAttribute("aria-label", label);
  svg.innerHTML = ICONS[name] || ICONS.film;
  return svg;
}

export function message(text, className = "status") {
  const node = el("p", className, text);
  node.setAttribute("role", className === "error" ? "alert" : "status");
  return node;
}

export function button(text, action, className = "button") {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

/* ------------------------------ Dados do item ----------------------------- */

export function titleOf(item, type) {
  return item?.title || item?.name ||
    (type === "movie" ? item?.original_title : item?.original_name) ||
    item?.original_title || item?.original_name ||
    "Título indisponível";
}

export function mediaTypeOf(item, fallback) {
  return item?.media_type === "movie" || item?.media_type === "tv"
    ? item.media_type
    : (item?.type === "movie" || item?.type === "tv" ? item.type : fallback);
}

export function yearOf(item, type = "movie") {
  const raw = item?.year ||
    (type === "movie" ? item?.release_date : item?.first_air_date) ||
    item?.release_date || item?.first_air_date || "";
  const match = String(raw).match(/^(\d{4})/);
  return match ? match[1] : "";
}

export function formatRating(item) {
  const value = item?.vote_average ?? item?.voteAverage;
  if (typeof value !== "number" || !Number.isFinite(value) || item?.vote_count === 0) return null;
  return value.toFixed(1);
}

export function ratingText(item) {
  const formatted = formatRating(item);
  return formatted ? `Classificação: ${formatted} / 10` : "Classificação indisponível";
}

/* --------------------------- Botão "Minha Lista" --------------------------- */

function bookmarkLabel(added) {
  return added ? "Remover da Minha Lista" : "Adicionar à Minha Lista";
}

export function setBookmarkState(node, type, id) {
  if (!node) return;
  const added = isInMyList(type, id);
  node.classList.toggle("is-active", added);
  node.setAttribute("aria-pressed", String(added));
  node.setAttribute("aria-label", bookmarkLabel(added));
  node.title = bookmarkLabel(added);
  const label = node.querySelector(".list-toggle-label");
  if (label) label.textContent = added ? "Na Minha Lista" : "Minha Lista";
  const glyph = node.querySelector("[data-bookmark-glyph]");
  if (glyph) {
    glyph.replaceChildren(icon(added ? "check" : "plus"));
    glyph.dataset.bookmarkGlyph = "";
  }
}

export function bookmarkButton(item, type, className = "card-bookmark") {
  const entry = normalizeEntry(item, type);
  const btn = el("button", className);
  btn.type = "button";
  btn.dataset.listToggle = `${entry.type}:${entry.id}`;
  const glyph = el("span", "bookmark-glyph");
  glyph.dataset.bookmarkGlyph = "";
  btn.append(glyph, el("span", "list-toggle-label sr-only", "Minha Lista"));
  setBookmarkState(btn, entry.type, entry.id);
  btn.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    const added = toggleMyList(item, type);
    setBookmarkState(btn, entry.type, entry.id);
    document.dispatchEvent(new CustomEvent("ayshacine:list-changed", {
      detail: { type: entry.type, id: entry.id, added, title: entry.title }
    }));
  });
  return btn;
}

/* ---------------------------------- Poster --------------------------------- */

function posterPathOf(item) {
  return item?.poster_path || item?.posterPath || null;
}

function poster(item, type, eager = false) {
  const box = el("div", "poster");
  const source = imageUrl(posterPathOf(item), eager ? "w342" : "w185");
  if (!source) {
    box.append(el("span", "placeholder", "Cartaz indisponível"));
    return box;
  }
  const img = document.createElement("img");
  img.src = source;
  img.alt = `Cartaz de ${titleOf(item, type)}`;
  img.width = eager ? 342 : 185;
  img.height = eager ? 513 : 278;
  img.loading = eager ? "eager" : "lazy";
  img.decoding = "async";
  if (eager) img.fetchPriority = "high";
  img.addEventListener("error", () => {
    box.replaceChildren(el("span", "placeholder", "Cartaz indisponível"));
  }, { once: true });
  box.append(img);
  return box;
}

function ratingBadge(item) {
  const formatted = formatRating(item);
  if (!formatted) return null;
  const badge = el("span", "rating-badge");
  badge.append(icon("star"), el("span", "", formatted));
  badge.setAttribute("aria-label", `Classificação ${formatted} de 10`);
  return badge;
}

export function card(item, fallbackType, eager = false) {
  const type = mediaTypeOf(item, fallbackType);
  const wrap = el("div", "card");
  wrap.dataset.cardKey = `${type}:${item.id}`;
  wrap.dataset.type = type;
  wrap.dataset.id = String(item.id);
  wrap.dataset.title = titleOf(item, type).toLowerCase();
  wrap.dataset.year = yearOf(item, type);
  const rating = formatRating(item);
  wrap.dataset.rating = rating || "";

  const link = el("a", "card-link");
  link.href = detailsHref(type, item.id);
  link.setAttribute("aria-label", `${titleOf(item, type)} — ${type === "movie" ? "filme" : "série"}`);

  const posterBox = poster(item, type, eager);
  const badge = ratingBadge(item);
  if (badge) posterBox.append(badge);
  posterBox.append(el("span", "type-chip", type === "movie" ? "Filme" : "Série"));
  const overlay = el("span", "card-overlay");
  const playBadge = el("span", "card-play");
  playBadge.append(icon("play"));
  overlay.append(playBadge);
  posterBox.append(overlay);

  link.append(posterBox);
  link.append(el("span", "card-title", titleOf(item, type)));
  const metaText = [yearOf(item, type), type === "movie" ? "Filme" : "Série"]
    .filter(Boolean).join(" · ");
  if (metaText) link.append(el("span", "muted small card-meta", metaText));
  wrap.append(link, bookmarkButton(item, type));
  return wrap;
}

export function cardList(items, type, className = "carousel") {
  const list = el("div", className);
  for (const item of items) {
    if (item && Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0) {
      list.append(card(item, type));
    }
  }
  return list;
}

/* --------------------------------- Esqueletos ------------------------------ */

export function skeletonCards(count = 6) {
  const track = el("div", "carousel skeleton-row");
  track.setAttribute("aria-hidden", "true");
  for (let i = 0; i < count; i++) {
    const skel = el("div", "skeleton-card");
    skel.append(el("div", "skeleton-poster"), el("div", "skeleton-line"), el("div", "skeleton-line short"));
    track.append(skel);
  }
  return track;
}

/* ---------------------------------- Secções -------------------------------- */

export function section(title, type, iconName = null, href = null) {
  const wrapper = el("section", "catalog-section");
  const headingRow = el("div", "section-heading");
  const heading = el("h2", "");
  if (iconName) {
    const chip = el("span", "section-icon");
    chip.append(icon(iconName));
    heading.append(chip);
  }
  heading.append(el("span", "", title));
  headingRow.append(heading);
  if (href) {
    const more = el("a", "section-more");
    more.href = href;
    more.append(el("span", "", "Ver tudo"), icon("arrowRight"));
    headingRow.append(more);
    headingRow.classList.add("has-more");
  }

  const controls = el("div", "carousel-controls");
  const previous = button(null, () => {
    track.scrollBy({ left: -track.clientWidth * 0.85, behavior: "smooth" });
  }, "button secondary carousel-btn");
  previous.append(icon("chevronLeft"), el("span", "sr-only", "Anterior"));
  previous.setAttribute("aria-label", "Anterior");
  const next = button(null, () => {
    track.scrollBy({ left: track.clientWidth * 0.85, behavior: "smooth" });
  }, "button secondary carousel-btn");
  next.append(icon("chevronRight"), el("span", "sr-only", "Seguinte"));
  next.setAttribute("aria-label", "Seguinte");
  controls.append(previous, next);
  headingRow.append(controls);

  const track = skeletonCards(6);
  track.removeAttribute("aria-hidden");
  track.setAttribute("aria-label", title);
  track.setAttribute("role", "status");
  wrapper.append(headingRow, track);

  return {
    node: wrapper,
    setItems(items) {
      clear(track);
      track.removeAttribute("role");
      track.className = type === "continue" ? "carousel continue-track" : "carousel";
      track.setAttribute("aria-label", title);
      const valid = (items || []).filter(item =>
        item && Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0);
      if (!valid.length) {
        track.append(message("Não há resultados disponíveis."));
        return;
      }
      track.append(...valid.map((item, index) => card(item, type, index === 0)));
    },
    appendContinueCard(node) {
      clear(track);
      track.removeAttribute("role");
      track.className = "carousel continue-track";
      track.append(node);
    },
    setError(error, retry) {
      clear(track);
      track.removeAttribute("role");
      track.className = "carousel";
      const box = el("div", "section-error");
      box.append(message(error, "error"), button("Tentar novamente", retry));
      track.append(box);
    }
  };
}

/* ----------------------------------- Hero ---------------------------------- */

export function hero(items, fallbackType = "movie") {
  const slides = (items || [])
    .filter(item => item && Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0)
    .filter(item => item.backdrop_path || item.poster_path)
    .slice(0, 5);
  if (!slides.length) return null;

  const root = el("section", "hero");
  root.setAttribute("aria-roledescription", "carrossel de destaques");
  root.setAttribute("aria-label", "Em alta agora");

  const track = el("div", "hero-track");
  const dots = el("div", "hero-dots");
  dots.setAttribute("aria-label", "Escolher destaque");
  let current = 0;
  let timer = null;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const slideEls = slides.map((item, index) => {
    const type = mediaTypeOf(item, fallbackType);
    const slide = el("article", "hero-slide");
    slide.setAttribute("aria-roledescription", "destaque");
    slide.setAttribute("aria-label", `${index + 1} de ${slides.length}: ${titleOf(item, type)}`);
    if (index > 0) slide.setAttribute("aria-hidden", "true");

    const bg = el("div", "hero-bg");
    const imgSrc = imageUrl(item.backdrop_path, "w1280") ||
      imageUrl(item.backdrop_path, "w780") || imageUrl(item.poster_path, "w500");
    if (imgSrc) {
      const img = document.createElement("img");
      img.src = imgSrc;
      img.alt = "";
      img.width = 1280;
      img.height = 720;
      img.loading = index === 0 ? "eager" : "lazy";
      img.decoding = "async";
      if (index === 0) img.fetchPriority = "high";
      bg.append(img);
    }
    slide.append(bg);

    const content = el("div", "hero-content");
    const eyebrow = el("span", "hero-eyebrow");
    eyebrow.append(icon("flame"), el("span", "", "Em alta agora"));
    content.append(eyebrow);
    content.append(el("div", "hero-title", titleOf(item, type)));

    const meta = el("div", "hero-meta");
    const formatted = formatRating(item);
    if (formatted) {
      const chip = el("span", "hero-chip rating");
      chip.append(icon("star"), el("span", "", formatted));
      meta.append(chip);
    }
    const year = yearOf(item, type);
    if (year) {
      const chip = el("span", "hero-chip");
      chip.append(icon("calendar"), el("span", "", year));
      meta.append(chip);
    }
    meta.append(el("span", "hero-chip", type === "movie" ? "Filme" : "Série"));
    content.append(meta);

    if (item.overview?.trim()) {
      content.append(el("p", "hero-overview", item.overview.trim()));
    }

    const actions = el("div", "hero-actions");
    const watch = el("a", "button primary hero-watch");
    watch.href = watchHref(type, item.id);
    watch.append(icon("play"), el("span", "", "Assistir Agora"));
    const details = el("a", "button glass-btn");
    details.href = detailsHref(type, item.id);
    details.append(icon("info"), el("span", "", "Mais informações"));
    actions.append(watch, details, bookmarkButton(item, type, "hero-bookmark button glass-btn"));
    content.append(actions);
    slide.append(content);
    track.append(slide);

    const dot = button(null, () => goTo(index), "hero-dot");
    dot.setAttribute("aria-label", `Destaque ${index + 1}: ${titleOf(item, type)}`);
    dots.append(dot);
    return slide;
  });

  function goTo(index) {
    current = (index + slides.length) % slides.length;
    slideEls.forEach((slide, i) => {
      slide.classList.toggle("is-active", i === current);
      if (i === current) slide.removeAttribute("aria-hidden");
      else slide.setAttribute("aria-hidden", "true");
    });
    dots.querySelectorAll(".hero-dot").forEach((dot, i) => {
      dot.classList.toggle("is-active", i === current);
      if (i === current) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
    restart();
  }

  function restart() {
    if (reducedMotion || slides.length < 2) return;
    clearInterval(timer);
    timer = setInterval(() => goTo(current + 1), 7000);
  }

  function pause() { clearInterval(timer); }
  function resume() { restart(); }

  root.addEventListener("pointerenter", pause);
  root.addEventListener("pointerleave", resume);
  root.addEventListener("focusin", pause);
  root.addEventListener("focusout", resume);

  const prev = button(null, () => goTo(current - 1), "button glass-btn hero-arrow hero-prev");
  prev.append(icon("chevronLeft"));
  prev.setAttribute("aria-label", "Destaque anterior");
  const next = button(null, () => goTo(current + 1), "button glass-btn hero-arrow hero-next");
  next.append(icon("chevronRight"));
  next.setAttribute("aria-label", "Destaque seguinte");

  root.append(track, prev, next, dots);
  slideEls[0].classList.add("is-active");
  dots.children[0]?.classList.add("is-active");
  dots.children[0]?.setAttribute("aria-current", "true");
  restart();

  return {
    node: root,
    destroy() { clearInterval(timer); }
  };
}

export function heroSkeleton() {
  const node = el("section", "hero hero-skeleton");
  node.setAttribute("aria-hidden", "true");
  const content = el("div", "hero-content");
  content.append(
    el("div", "skeleton-line hero-skel-eyebrow"),
    el("div", "skeleton-line hero-skel-title"),
    el("div", "skeleton-line hero-skel-title short"),
    el("div", "skeleton-line hero-skel-text"),
    el("div", "skeleton-line hero-skel-text short")
  );
  node.append(content);
  return node;
}

/* ------------------------- Continuar a assistir ---------------------------- */

export function continueCard(entry) {
  const type = entry.type;
  const wrap = el("div", "continue-card");
  wrap.dataset.cardKey = `${type}:${entry.id}`;

  const link = el("a", "continue-link");
  link.href = watchHref(type, entry.id);
  const thumb = el("span", "continue-thumb");
  const src = imageUrl(entry.backdropPath, "w500") || imageUrl(entry.posterPath, "w342");
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.width = 500;
    img.height = 281;
    img.loading = "lazy";
    thumb.append(img);
  } else {
    thumb.append(el("span", "placeholder", "Sem imagem"));
  }
  const playBadge = el("span", "continue-play");
  playBadge.append(icon("playCircle"));
  thumb.append(playBadge);
  link.append(thumb);

  const info = el("span", "continue-info");
  info.append(el("span", "continue-title", entry.title));
  const parts = [type === "movie" ? "Filme" : "Série"];
  if (entry.season) parts.push(`Temporada ${entry.season}`);
  if (entry.episode) parts.push(`Episódio ${entry.episode}`);
  info.append(el("span", "continue-meta", parts.join(" · ")));
  link.append(info);
  wrap.append(link);

  const heroEntry = {
    id: entry.id, type, title: entry.title,
    poster_path: entry.posterPath, backdrop_path: entry.backdropPath,
    vote_average: entry.voteAverage, year: entry.year
  };
  const remove = el("button", "continue-remove");
  remove.type = "button";
  remove.setAttribute("aria-label", `Remover ${entry.title} de Continuar a assistir`);
  remove.append(icon("x"));
  remove.addEventListener("click", () => {
    wrap.remove();
    document.dispatchEvent(new CustomEvent("ayshacine:continue-removed", {
      detail: { type, id: entry.id, title: entry.title, entry: heroEntry }
    }));
  });
  wrap.append(remove);
  return wrap;
}

/* ------------------------------- Formatação -------------------------------- */

export function formatDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "Data indisponível";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Data indisponível";
  return new Intl.DateTimeFormat("pt-AO", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  }).format(date);
}

export function formatRuntime(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export function backButton(fallback, back) {
  const node = button("Voltar", () => back(fallback), "button secondary back-button");
  node.prepend(icon("arrowLeft"));
  return node;
}

/* --------------------------------- Detalhes -------------------------------- */

function chip(iconName, text, className = "meta-chip") {
  const node = el("span", className);
  if (iconName) node.append(icon(iconName));
  node.append(el("span", "", text));
  return node;
}

function findTrailer(data) {
  const videos = Array.isArray(data.videos?.results) ? data.videos.results : [];
  const valid = videos.filter(v => v.site === "YouTube" && /^[A-Za-z0-9_-]{6,20}$/.test(v.key || ""));
  return valid.find(v => v.type === "Trailer") || valid.find(v => /trailer/i.test(v.name || "")) || valid[0] || null;
}

export function detailView(data, type, back) {
  const root = el("article", "detail");
  root.append(backButton("#/", back));
  const title = titleOf(data, type);

  const backdrop = imageUrl(data.backdrop_path, "w1280") || imageUrl(data.backdrop_path, "w780");
  if (backdrop) {
    const heroBox = el("div", "backdrop");
    const img = document.createElement("img");
    img.src = backdrop;
    img.alt = "";
    img.width = 1280;
    img.height = 549;
    img.fetchPriority = "high";
    img.addEventListener("error", () => heroBox.remove(), { once: true });
    heroBox.append(img);
    root.append(heroBox);
  }

  const layout = el("div", "detail-layout");
  layout.append(poster(data, type, true));
  const info = el("div", "detail-info");
  info.append(el("h1", "", title));

  const original = type === "movie" ? data.original_title : data.original_name;
  if (original && original !== title) {
    info.append(el("p", "muted detail-original", `Título original: ${original}`));
  }

  const metaRow = el("div", "meta-row");
  const formatted = formatRating(data);
  if (formatted) {
    const votes = Number.isFinite(data.vote_count)
      ? new Intl.NumberFormat("pt-PT", { notation: "compact" }).format(data.vote_count)
      : null;
    metaRow.append(chip("star", votes ? `${formatted} · ${votes} votos` : formatted, "meta-chip rating"));
  }
  const dateValue = type === "movie" ? data.release_date : data.first_air_date;
  const year = yearOf(data, type);
  if (year) metaRow.append(chip("calendar", `${formatDate(dateValue)}`));
  const runtime = formatRuntime(data.runtime);
  if (runtime) metaRow.append(chip("clock", runtime));
  if (type === "tv") {
    if (Number.isInteger(data.number_of_seasons)) {
      metaRow.append(chip("tv", `${data.number_of_seasons} temporada${data.number_of_seasons === 1 ? "" : "s"}`));
    }
    if (Number.isInteger(data.number_of_episodes)) {
      metaRow.append(chip("film", `${data.number_of_episodes} episódios`));
    }
  }
  metaRow.append(chip(type === "movie" ? "film" : "tv", type === "movie" ? "Filme" : "Série"));
  if (!metaRow.children.length) metaRow.append(chip("star", ratingText(data)));
  info.append(metaRow);

  if (Array.isArray(data.genres) && data.genres.length) {
    const genreRow = el("div", "genre-row");
    for (const genre of data.genres) {
      if (!genre?.id || !genre?.name) continue;
      const pill = el("a", "genre-pill", genre.name);
      pill.href = type === "movie" ? moviesHref(genre.id) : seriesHref(genre.id);
      genreRow.append(pill);
    }
    if (genreRow.children.length) info.append(genreRow);
  }

  const actions = el("div", "detail-actions");
  const watch = el("a", "button primary");
  watch.href = watchHref(type, data.id);
  watch.append(icon("play"), el("span", "", "Assistir Agora"));
  actions.append(watch);

  const trailer = findTrailer(data);
  let trailerDialog = null;
  if (trailer) {
    trailerDialog = el("dialog", "trailer-dialog");
    trailerDialog.setAttribute("aria-label", `Trailer de ${title}`);
    const closeBtn = button(null, () => trailerDialog.close(), "button secondary trailer-close");
    closeBtn.append(icon("x"));
    closeBtn.setAttribute("aria-label", "Fechar trailer");
    const frame = document.createElement("iframe");
    frame.title = `Trailer de ${title}`;
    frame.allow = "autoplay; fullscreen; picture-in-picture";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    trailerDialog.append(closeBtn, frame);
    trailerDialog.addEventListener("close", () => { frame.src = ""; });
    trailerDialog.addEventListener("click", event => {
      if (event.target === trailerDialog) trailerDialog.close();
    });
    const trailerBtn = button("", () => {
      frame.src = `https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&rel=0`;
      if (typeof trailerDialog.showModal === "function") trailerDialog.showModal();
      else trailerDialog.setAttribute("open", "");
    }, "button secondary");
    trailerBtn.append(icon("playCircle"), el("span", "", "Ver trailer"));
    actions.append(trailerBtn, trailerDialog);
  }

  const listBtn = bookmarkButton(data, type, "button secondary list-toggle-btn");
  listBtn.querySelector(".list-toggle-label")?.classList.remove("sr-only");
  actions.append(listBtn);

  if (type === "movie") {
    const watchedBtn = el("button", "button secondary watched-toggle-btn");
    const renderWatchedBtn = () => {
      const watched = isMovieWatched(type, data.id);
      watchedBtn.classList.toggle("is-active", watched);
      watchedBtn.setAttribute("aria-pressed", String(watched));
      watchedBtn.replaceChildren(
        icon(watched ? "check" : "clock"),
        el("span", "", watched ? "Já viste" : "Já vi")
      );
    };
    watchedBtn.addEventListener("click", () => {
      const watched = setMovieWatched(type, data.id, !isMovieWatched(type, data.id));
      if (watched) removeContinueWatching(type, data.id);
      renderWatchedBtn();
      document.dispatchEvent(new CustomEvent("ayshacine:watched-changed", {
        detail: { kind: "movie", watched, title }
      }));
    });
    renderWatchedBtn();
    actions.append(watchedBtn);
  }

  info.append(actions);

  const summary = el("section", "detail-summary");
  summary.append(el("h2", "", "Sinopse"));
  summary.append(el("p", "detail-overview", data.overview?.trim() || "Sinopse indisponível."));
  info.append(summary);

  if (!formatted && !year && !runtime &&
      !(Array.isArray(data.genres) && data.genres.length)) {
    info.append(el("p", "muted", ratingText(data)));
  }
  if (dateValue && !year) {
    info.append(el("p", "muted", `${type === "movie" ? "Estreia" : "Primeira exibição"}: ${formatDate(dateValue)}`));
  }

  layout.append(info);
  root.append(layout);

  const castSection = el("section", "catalog-section");
  castSection.append(el("h2", "", "Elenco principal"));
  const castBody = el("div");
  castBody.append(message("A carregar elenco…"));
  castSection.append(castBody);
  root.append(castSection);

  const recSection = el("section", "catalog-section");
  recSection.append(el("h2", "", "Recomendações"));
  const recBody = el("div");
  recBody.append(message("A carregar recomendações…"));
  recSection.append(recBody);
  root.append(recSection);

  return {
    node: root,
    cast(people) {
      clear(castBody);
      if (!people?.length) {
        castBody.append(message("Elenco indisponível."));
        return;
      }
      const track = el("div", "cast-track");
      track.setAttribute("aria-label", "Elenco principal");
      for (const person of people.slice(0, 18)) {
        const li = el("div", "cast-person");
        const photo = imageUrl(person.profile_path, "w185");
        const thumb = el("span", "cast-photo");
        if (photo) {
          const img = document.createElement("img");
          img.src = photo;
          img.alt = `Fotografia de ${person.name || "ator"}`;
          img.loading = "lazy";
          img.width = 185;
          img.height = 278;
          thumb.append(img);
        } else {
          thumb.append(el("span", "cast-avatar", (person.name || "?").charAt(0).toUpperCase()));
        }
        li.append(thumb);
        const copy = el("span", "cast-copy");
        copy.append(el("strong", "", person.name || "Nome indisponível"));
        if (person.character) copy.append(el("span", "muted small", person.character));
        li.append(copy);
        track.append(li);
      }
      castBody.append(track);
    },
    castError(text) {
      clear(castBody);
      castBody.append(message(text, "error"));
    },
    recommendations(items) {
      clear(recBody);
      const valid = (items || []).filter(item =>
        item && Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0);
      recBody.append(valid.length
        ? cardList(valid, type)
        : message("Não existem recomendações disponíveis."));
    },
    recommendationsError(text) {
      clear(recBody);
      recBody.append(message(text, "error"));
    }
  };
}

/* ---------------------------------- Assistir -------------------------------- */

export function watchView(data, type, back, options = {}) {
  const root = el("article", "watch-page");
  root.append(backButton(detailsHref(type, data.id), back));
  const heading = el("div", "watch-heading");
  heading.append(el("span", "eyebrow", type === "tv" ? "Série" : "Filme"));
  heading.append(el("h1", "", titleOf(data, type)));
  root.append(heading);

  const initialSeason = type === "tv" && Array.isArray(data.seasons)
    ? data.seasons.find(season => season.season_number > 0)?.season_number ?? null
    : null;
  let selection = {
    season: Number.isInteger(options.season) ? options.season : initialSeason,
    episode: Number.isInteger(options.episode) && options.episode > 0 ? options.episode : 1
  };
  let currentProvider = options.providerId || PROVIDERS[0]?.id || "myembed";
  let lastEpisodes = [];
  let seasonWatchBtn = null;
  let seasonWatchLabel = null;
  let frame = null;
  let frameBox = null;
  let episodeButtons = new Map();

  const controls = el("div", "episode-controls");
  const episodeList = el("div", "episode-list");
  const playerStatus = message("A preparar o leitor…");
  playerStatus.classList.add("player-status");

  // O próprio nó raiz é o controlador. (Antes, atribuir callbacks ao nó a
  // partir de app.js não afetava o objeto interno e a troca de temporada
  // ficava sem episódios.)
  root.loadSeason = () => {};
  root.changeSeason = () => {};
  root.onProgress = () => {};
  root.onContinueChange = () => {};
  root.onProviderChange = () => {};
  root.onReportBroken = () => {};

  function selectEpisode(episodeNumber, { scroll = false } = {}) {
    if (!Number.isInteger(episodeNumber)) return;
    selection.episode = episodeNumber;
    episodeButtons.forEach((btn, num) => {
      const active = num === episodeNumber;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "true" : "false");
      if (active && scroll) btn.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    });
    if (frame) frame.src = playbackUrl(type, data.id, selection, currentProvider);
    playerStatus.textContent = type === "tv"
      ? `A reproduzir episódio ${selection.episode} da temporada ${selection.season}.`
      : "A reproduzir filme.";
    root.onProgress?.({ ...selection });
    updateNavButtons();
  }

  function computeNextContinue() {
    const globalNext = type === "tv" ? getNextUnwatched(type, data.id, data.seasons) : null;
    if (globalNext) return globalNext;
    if (type !== "tv") return null;
    const sorted = [...lastEpisodes].sort((a, b) => a.episode_number - b.episode_number);
    const unwatched = sorted.find(ep => !isEpisodeWatched(type, data.id, selection.season, ep.episode_number));
    if (unwatched) return { season: selection.season, episode: unwatched.episode_number };
    const nextSeasons = (data.seasons || [])
      .filter(season => season.season_number > selection.season)
      .sort((a, b) => a.season_number - b.season_number);
    return nextSeasons.length ? { season: nextSeasons[0].season_number, episode: 1 } : null;
  }

  function refreshSeasonWatchBtn() {
    if (!seasonWatchBtn || !seasonWatchLabel) return;
    const all = lastEpisodes.length > 0 &&
      lastEpisodes.every(ep => isEpisodeWatched(type, data.id, selection.season, ep.episode_number));
    seasonWatchBtn.classList.toggle("is-active", all);
    seasonWatchBtn.setAttribute("aria-pressed", String(all));
    seasonWatchLabel.textContent = all ? "Desmarcar temporada" : "Marcar temporada como vista";
  }

  function toggleWatched(episode, wrap, checkBtn) {
    const watched = toggleEpisodeWatched(type, data.id, selection.season, episode.episode_number);
    wrap.classList.toggle("is-watched", watched);
    checkBtn.classList.toggle("is-active", watched);
    checkBtn.setAttribute("aria-pressed", String(watched));
    checkBtn.setAttribute("aria-label", watched
      ? `Desmarcar episódio ${episode.episode_number} como visto`
      : `Marcar episódio ${episode.episode_number} como visto`);
    checkBtn.replaceChildren(icon(watched ? "check" : "plus"));
    refreshSeasonWatchBtn();
    const next = computeNextContinue();
    root.onContinueChange?.(next);
    document.dispatchEvent(new CustomEvent("ayshacine:watched-changed", {
      detail: {
        kind: next ? "episode" : "series-complete",
        watched,
        title: titleOf(data, type),
        season: selection.season,
        episode: episode.episode_number
      }
    }));
  }

  function renderEpisodes(episodes) {
    clear(episodeList);
    episodeButtons = new Map();
    lastEpisodes = Array.isArray(episodes) ? episodes : [];
    if (!lastEpisodes.length) {
      episodeList.append(message("Episódios indisponíveis para esta temporada."));
      updateNavButtons();
      refreshSeasonWatchBtn();
      return;
    }
    for (const episode of lastEpisodes) {
      const label = episode.episode_number;
      const watched = isEpisodeWatched(type, data.id, selection.season, label);
      const wrap = el("div", `episode-item${watched ? " is-watched" : ""}`);

      const item = el("button", "episode-chip");
      item.type = "button";
      const num = el("span", "episode-num", String(label));
      const name = el("span", "episode-name", episode.name || "Episódio");
      item.append(num, name);
      if (episode.overview) item.title = episode.overview;
      item.setAttribute("aria-label",
        `Reproduzir episódio ${label}: ${episode.name || "sem título"}`);
      item.addEventListener("click", () => selectEpisode(label));
      if (label === selection.episode) item.classList.add("is-active");

      const check = el("button", `episode-check${watched ? " is-active" : ""}`);
      check.type = "button";
      check.append(icon(watched ? "check" : "plus"));
      check.setAttribute("aria-pressed", String(watched));
      check.setAttribute("aria-label", watched
        ? `Desmarcar episódio ${label} como visto`
        : `Marcar episódio ${label} como visto`);
      check.addEventListener("click", () => toggleWatched(episode, wrap, check));

      wrap.append(item, check);
      episodeButtons.set(label, item);
      episodeList.append(wrap);
    }
    updateNavButtons();
    refreshSeasonWatchBtn();
  }
  let prevBtn = null;
  let nextBtn = null;
  function updateNavButtons() {
    if (!prevBtn) return;
    const nums = [...episodeButtons.keys()].sort((a, b) => a - b);
    const idx = nums.indexOf(selection.episode);
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx < 0 || idx >= nums.length - 1;
  }

  if (type === "tv") {
    const label = el("label", "select-label");
    label.append(el("span", "", "Temporada"));
    const select = document.createElement("select");
    select.className = "season-select";
    select.id = "season-select";
    select.setAttribute("aria-label", "Escolher temporada");
    for (const season of (data.seasons || []).filter(item => item.season_number > 0)) {
      const option = document.createElement("option");
      option.value = season.season_number;
      option.textContent = `Temporada ${season.season_number}`;
      option.selected = season.season_number === selection.season;
      select.append(option);
    }
    select.addEventListener("change", () => {
      selection = { season: Number(select.value), episode: 1 };
      playerStatus.textContent = "A carregar episódios…";
      frameBox?.classList.remove("is-loaded");
      if (frame) frame.src = playbackUrl(type, data.id, selection, currentProvider);
      root.onProgress?.({ ...selection });
      root.changeSeason(selection.season);
    });
    label.append(select);
    label.append(icon("chevronDown"));
    label.htmlFor = "season-select";

    prevBtn = button("Episódio anterior", () => {
      const nums = [...episodeButtons.keys()].sort((a, b) => a - b);
      const idx = nums.indexOf(selection.episode);
      if (idx > 0) selectEpisode(nums[idx - 1], { scroll: true });
    }, "button secondary episode-nav");
    prevBtn.prepend(icon("arrowLeft"));
    nextBtn = button("Episódio seguinte", () => {
      const nums = [...episodeButtons.keys()].sort((a, b) => a - b);
      const idx = nums.indexOf(selection.episode);
      if (idx >= 0 && idx < nums.length - 1) selectEpisode(nums[idx + 1], { scroll: true });
    }, "button secondary episode-nav");
    nextBtn.append(icon("arrowRight"));

    seasonWatchBtn = button("", () => {
      const all = lastEpisodes.length > 0 &&
        lastEpisodes.every(ep => isEpisodeWatched(type, data.id, selection.season, ep.episode_number));
      setSeasonWatched(type, data.id, selection.season,
        lastEpisodes.map(ep => ep.episode_number), !all);
      root.loadSeason(lastEpisodes);
      const next = computeNextContinue();
      root.onContinueChange?.(next);
      document.dispatchEvent(new CustomEvent("ayshacine:watched-changed", {
        detail: {
          kind: next ? "episode" : "series-complete",
          watched: !all,
          title: titleOf(data, type),
          season: selection.season
        }
      }));
    }, "button secondary season-watch-btn");
    seasonWatchLabel = el("span", "", "Marcar temporada como vista");
    seasonWatchBtn.append(icon("check"), seasonWatchLabel);

    controls.append(label, prevBtn, nextBtn, seasonWatchBtn);
    root.append(controls, episodeList);
    root.loadSeason = renderEpisodes;
  }

  const url = playbackUrl(type, data.id, selection, currentProvider);
  if (url) {
    frameBox = el("div", "frame-box");
    const spinner = el("div", "player-spinner");
    spinner.setAttribute("aria-hidden", "true");
    spinner.append(el("span", "spinner-ring"));
    frameBox.append(spinner, el("span", "player-loading-text", "A carregar o leitor…"));
    frame = document.createElement("iframe");
    frame.src = url;
    frame.title = `Leitor externo de ${titleOf(data, type)}`;
    frame.loading = "lazy";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "autoplay; fullscreen; picture-in-picture";
    frame.setAttribute("sandbox", "allow-forms allow-pointer-lock allow-same-origin allow-scripts allow-presentation");
    frame.allowFullscreen = true;
    frame.addEventListener("load", () => frameBox?.classList.add("is-loaded"), { once: false });
    frame.addEventListener("error", () => {
      frameBox?.replaceChildren(message(
        "Não foi possível carregar a incorporação. Podes tentar abrir o fornecedor diretamente.",
        "error"
      ));
    }, { once: true });
    frameBox.append(frame);
    root.append(frameBox);

    playerStatus.textContent = type === "tv"
      ? "Escolhe um episódio para começar a reprodução."
      : "Boa sessão!";
    if (type === "tv") root.append(playerStatus);

    const switcher = el("div", "server-switcher");
    switcher.setAttribute("aria-label", "Escolher servidor de reprodução");
    switcher.append(el("span", "server-label", "Servidor:"));
    const serverButtons = new Map();

    function refreshServerButtons() {
      serverButtons.forEach((btn, providerId) => {
        const provider = PROVIDERS.find(item => item.id === providerId);
        const broken = isServerBroken(type, data.id, providerId);
        const active = providerId === currentProvider;
        btn.classList.toggle("is-active", active);
        btn.classList.toggle("is-broken", broken);
        btn.setAttribute("aria-pressed", String(active));
        btn.setAttribute("aria-label", broken
          ? `${provider?.label || providerId} (falhou neste título)`
          : `Ver em ${provider?.label || providerId}`);
      });
    }

    function switchProvider(providerId) {
      if (!PROVIDERS.some(item => item.id === providerId)) return;
      currentProvider = providerId;
      const nextUrl = playbackUrl(type, data.id, selection, currentProvider);
      if (frame && nextUrl) frame.src = nextUrl;
      if (nextUrl) external.href = nextUrl;
      frameBox?.classList.remove("is-loaded");
      const provider = PROVIDERS.find(item => item.id === providerId);
      playerStatus.textContent = `Servidor ${provider?.label || providerId} selecionado.`;
      refreshServerButtons();
      root.onProviderChange?.(currentProvider);
    }

    for (const provider of PROVIDERS) {
      const chip = button(provider.label, () => switchProvider(provider.id), "server-chip");
      serverButtons.set(provider.id, chip);
      switcher.append(chip);
    }
    refreshServerButtons();
    root.append(switcher);

    const reportBtn = button("", () => {
      const brokenId = currentProvider;
      root.onReportBroken?.(brokenId);
      const remaining = PROVIDERS.filter(item =>
        item.id !== brokenId && !isServerBroken(type, data.id, item.id));
      const next = remaining[0] || PROVIDERS.find(item => item.id !== brokenId) || PROVIDERS[0];
      switchProvider(next.id);
      document.dispatchEvent(new CustomEvent("ayshacine:server-broken", {
        detail: { from: brokenId, to: next.id, title: titleOf(data, type) }
      }));
    }, "button secondary report-btn");
    reportBtn.append(icon("flag"), el("span", "", "Este link não funciona"));

    const external = el("a", "button secondary");
    external.prepend(icon("external"));
    external.append(el("span", "", "Abrir no serviço externo"));
    external.href = url;
    external.target = "_blank";
    external.rel = "noopener noreferrer";
    const actionsRow = el("div", "watch-actions");
    actionsRow.append(external, reportBtn);
    root.append(actionsRow);
  } else {
    root.append(message("Endereço de reprodução indisponível.", "error"));
  }

  if (data.overview?.trim()) {
    const synopsis = el("section", "watch-synopsis");
    synopsis.append(el("h2", "", "Sinopse"));
    synopsis.append(el("p", "", data.overview));
    root.append(synopsis);
  }
  root.append(el(
    "p", "muted small watch-note",
    "A reprodução requer ligação, disponibilidade do fornecedor e direitos de distribuição aplicáveis."
  ));

  root.node = root;
  return root;
}
