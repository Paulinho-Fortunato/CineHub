export function parseRoute() {
  const hash = window.location.hash.slice(1) || "/";
  if (hash === "/") return { name: "home" };

  const [pathPart, queryPart = ""] = hash.split("?");
  const params = new URLSearchParams(queryPart);

  if (pathPart === "/search") {
    return {
      name: "search",
      query: params.get("q")?.trim() || ""
    };
  }

  if (pathPart === "/list") return { name: "list" };

  if (pathPart === "/movies" || pathPart === "/series") {
    const genre = params.get("genre");
    return {
      name: pathPart === "/movies" ? "movies" : "series",
      genre: genre && /^[1-9]\d*$/.test(genre) ? Number(genre) : null
    };
  }

  const cleaned = pathPart.replace(/^\/+|\/+$/g, "");
  const parts = cleaned ? cleaned.split("/") : [];

  if (parts.length >= 2 && ["movie", "tv"].includes(parts[0])) {
    const id = parts[1];
    if (/^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))) {
      if (parts.length === 2) {
        return { name: "details", type: parts[0], id };
      }
      if (parts.length === 3 && parts[2] === "watch") {
        return { name: "watch", type: parts[0], id };
      }
    }
  }

  return { name: "notFound" };
}

export function searchHref(query) {
  return `#/search?q=${encodeURIComponent(query.trim())}`;
}

export function detailsHref(type, id) {
  return `#/${type}/${id}`;
}

export function watchHref(type, id) {
  return `#/${type}/${id}/watch`;
}

export function listHref() {
  return "#/list";
}

export function moviesHref(genre = null) {
  return genre ? `#/movies?genre=${genre}` : "#/movies";
}

export function seriesHref(genre = null) {
  return genre ? `#/series?genre=${genre}` : "#/series";
}

export function navigate(hash, { replace = false } = {}) {
  if (window.location.hash === hash) return;
  if (replace) {
    history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = hash;
  }
}
