import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

maplibregl.setWorkerUrl(workerUrl);
import type { PreviewData, PreviewSite } from "../data/preview";
import { formatCad, formatMeasure } from "../lib/format";
import { copy, getLang, hostText, setLang, t, type Key, type Lang } from "../i18n";

type Lead = "climate" | "energy";

const STYLE = "https://tiles.openfreemap.org/styles/positron";

export function boot(data: PreviewData) {
  const params = new URLSearchParams(location.search);
  let lead: Lead = params.get("lead") === "energy" ? "energy" : "climate";
  let selected = params.get("site");
  let lang: Lang = getLang();
  let query = "";
  setLang(lang);
  const panel = document.querySelector<HTMLElement>("#panel");
  const mapEl = document.querySelector<HTMLElement>("#map");
  if (!panel || !mapEl) return;

  const map = new maplibregl.Map({
    container: mapEl,
    style: STYLE,
    bounds: [
      [-74.7, 44.95],
      [-70.15, 47.65],
    ],
    fitBoundsOptions: { padding: 48 },
    attributionControl: true,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((button) => {
    button.onclick = () => {
      lang = button.dataset.lang === "fr" ? "fr" : "en";
      setLang(lang);
      renderPanel();
      draw();
    };
  });
  renderPanel();

  const markers: maplibregl.Marker[] = [];

  function valueOf(site: PreviewSite): number | null {
    return lead === "climate" ? site.tonnes : site.mwh;
  }

  function renderPanel() {
    const ranked = [...data.sites].sort((a, b) => (valueOf(b) ?? -1) - (valueOf(a) ?? -1));
    const needle = query.trim().toLowerCase();
    const shown = needle
      ? ranked.filter((site) => `${site.name} ${site.city} ${site.sector}`.toLowerCase().includes(needle))
      : ranked;
    const max = Math.max(...ranked.map((site) => valueOf(site) ?? 0), 0.001);
    const headline = lead === "climate" ? data.totals.tonnes : data.totals.mwh;
    const headlineUnit = lead === "climate" ? `t / ${t(lang, "perYear")}` : `MWh / ${t(lang, "perYear")}`;
    const current = data.sites.find((site) => site.slug === selected) ?? null;
    document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((node) => {
      const key = node.dataset.i18n;
      if (key && key in copy.en) node.textContent = t(lang, key as Key);
    });

    panel.innerHTML = `
      <div class="panel-body">
        <h1>${lead === "climate" ? t(lang, "climate") : t(lang, "energy")}</h1>
        <p class="lede">${t(lang, "lede")}</p>
        <p class="tag">${t(lang, "tag")}</p>
        <div class="lead">
          <div class="seg" role="group">
            <button type="button" data-lead="climate" aria-pressed="${lead === "climate"}">${t(lang, "climate")}</button>
            <button type="button" data-lead="energy" aria-pressed="${lead === "energy"}">${t(lang, "energy")}</button>
          </div>
        </div>
        <div class="stats">
          <div><strong>${formatMeasure(headline)}</strong><span>${headlineUnit}</span></div>
          <div><strong>${formatMeasure(data.totals.houses)}</strong><span>${t(lang, "houses")}<br>${formatMeasure(data.totals.panels)} ${t(lang, "panels")}</span></div>
        </div>
        <input class="search" type="search" value="${escapeAttr(query)}" placeholder="${t(lang, "search")}" aria-label="${t(lang, "search")}" />
        <ol class="list">
          ${
            shown.length
              ? shown
                  .map((site) => {
                    const value = valueOf(site);
                    const width = value == null ? 0 : Math.max(2, (value / max) * 100);
                    const rank = ranked.findIndex((item) => item.slug === site.slug) + 1;
                    return `<li><button type="button" data-site="${site.slug}" aria-current="${site.slug === selected}">
                      <span class="rank">${rank}</span>
                      <span class="name">${site.name}</span>
                      <span class="value">${formatMeasure(value)}</span>
                      <span class="grade ${site.grade === "A+" ? "Ap" : site.grade ?? ""}">${site.grade ?? "—"}</span>
                      <span class="bar ${site.grade}"><i style="width:${width}%"></i></span>
                    </button></li>`;
                  })
                  .join("")
              : `<li class="empty">${t(lang, "noMatch")}</li>`
          }
        </ol>
      </div>
      ${current ? drawer(current) : ""}
    `;

    panel.querySelectorAll<HTMLButtonElement>("[data-lead]").forEach((button) => {
      button.onclick = () => {
        lead = button.dataset.lead === "energy" ? "energy" : "climate";
        writeUrl();
        renderPanel();
        draw();
      };
    });
    panel.querySelectorAll<HTMLButtonElement>("[data-site]").forEach((button) => {
      button.onclick = () => select(button.dataset.site ?? null, true);
    });
    panel.querySelector<HTMLButtonElement>("[data-close]")?.addEventListener("click", () => select(null, false));
    const search = panel.querySelector<HTMLInputElement>(".search");
    if (search) {
      search.addEventListener("input", () => {
        query = search.value;
        const caret = search.selectionStart;
        renderPanel();
        const next = panel.querySelector<HTMLInputElement>(".search");
        next?.focus();
        if (caret != null) next?.setSelectionRange(caret, caret);
      });
    }
  }

  function drawer(site: PreviewSite) {
    const mb = site.bytesMedian == null ? null : site.bytesMedian / 1e6;
    return `<div class="drawer">
      <header>
        <div>
          <h2>${site.name}</h2>
          <p class="meta">${site.city} · ${site.sector}</p>
        </div>
        <button type="button" data-close aria-label="${t(lang, "close")}">×</button>
      </header>
      <p class="host"><i class="dot sm ${site.hosting === "quebec" ? "hollow" : ""}"></i> ${hostText(lang, site.hosting)}</p>
      <div class="figures">
        <div><strong>${formatMeasure(site.mwh)}</strong><span>MWh / ${t(lang, "perYear")}</span></div>
        <div><strong>${site.orgCad == null ? "—" : formatCad(site.orgCad)}</strong><span>${t(lang, "org")}</span></div>
        <div><strong>${site.visitorCad == null ? "—" : formatCad(site.visitorCad)}</strong><span>${t(lang, "visitors")}</span></div>
      </div>
      <div class="fine">
        <span><strong>${formatMeasure(site.tonnes)} t</strong></span>
        <span class="grade ${site.grade === "A+" ? "Ap" : site.grade ?? ""}">${site.grade ?? "—"}</span>
        <span>${mb == null ? t(lang, "notMeasured") : `${mb.toFixed(2)} MB`}</span>
      </div>
      <p class="visit">${site.visitsPerMonth == null ? "" : `${formatMeasure(site.visitsPerMonth / 1e6)}M ${t(lang, "visits")}`}</p>
      <a class="fiche-link" href="/sites/${site.slug}">${t(lang, "open")}</a>
    </div>`;
  }

  function select(slug: string | null, fly: boolean) {
    selected = slug;
    writeUrl();
    renderPanel();
    draw();
    const site = data.sites.find((item) => item.slug === slug);
    if (fly && site) {
      map.flyTo({ center: [site.lng, site.lat], zoom: 12.2, essential: true });
    }
  }

  function writeUrl() {
    const url = new URL(location.href);
    if (selected) url.searchParams.set("site", selected);
    else url.searchParams.delete("site");
    if (lead === "energy") url.searchParams.set("lead", "energy");
    else url.searchParams.delete("lead");
    history.replaceState(null, "", url);
  }

  function clearMarkers() {
    markers.splice(0).forEach((marker) => marker.remove());
  }

  function label(title: string, sub: string, lng: number, lat: number) {
    const el = document.createElement("div");
    el.className = "map-label";
    el.innerHTML = `<b>${title}</b><span>${sub}</span>`;
    const marker = new maplibregl.Marker({ element: el, anchor: "top-left", offset: [8, 6] })
      .setLngLat([lng, lat])
      .addTo(map);
    markers.push(marker);
  }

  function draw() {
    if (!map.getSource("places")) return;
    const zoom = map.getZoom();
    const cities = zoom < 8;
    const features = cities
      ? data.cities.map((city) => ({
          type: "Feature" as const,
          properties: {
            id: city.id,
            kind: "city",
            mwh: city.mwh,
            color: "#1c1c1c",
            stroke: "#1c1c1c",
            fillOpacity: 0.92,
          },
          geometry: { type: "Point" as const, coordinates: [city.lng, city.lat] },
        }))
      : data.sites
          .filter((site) => site.mwh != null)
          .map((site) => ({
            type: "Feature" as const,
            properties: {
              id: site.slug,
              kind: "site",
              mwh: valueOf(site) ?? 0,
              color: site.hosting === "quebec" ? "#ffffff" : gradeColor(site.grade),
              stroke: selected === site.slug ? "#111" : gradeColor(site.grade),
              fillOpacity: 1,
            },
            geometry: { type: "Point" as const, coordinates: [site.lng, site.lat] },
          }));
    (map.getSource("places") as maplibregl.GeoJSONSource).setData({
      type: "FeatureCollection",
      features,
    });
    const max = Math.max(...features.map((feature) => Number(feature.properties.mwh)), 1);
    map.setPaintProperty("places-circle", "circle-radius", [
      "interpolate",
      ["linear"],
      ["sqrt", ["/", ["get", "mwh"], max]],
      0,
      cities ? 8 : 6,
      1,
      cities ? 36 : 22,
    ]);
    clearMarkers();
    const edition = document.querySelector(".chip");
    if (edition) edition.textContent = t(lang, "zoomed");
    const legend = document.querySelector("#legend");
    if (cities) {
      data.cities.forEach((city) => {
        const shown = lead === "climate" ? formatMeasure((city.mwh * data.totals.tonnes) / data.totals.mwh) + " t" : `${formatMeasure(city.mwh)} MWh/year`;
        label(city.name, `${city.sites} sites · ${shown}`, city.lng, city.lat);
      });
      if (legend) {
        legend.innerHTML = `<p class="kicker">${t(lang, "cities")}</p>
          ${data.cities
            .map(
              (city) =>
                `<p class="row"><i class="dot ${city.mwh > 100 ? "lg" : "md"}"></i> ${city.name}<b>${formatMeasure(lead === "climate" ? (city.mwh * data.totals.tonnes) / data.totals.mwh : city.mwh)}</b></p>`,
            )
            .join("")}
          <p class="note">${t(lang, "cityNote")}</p>`;
      }
    } else if (legend) {
      legend.innerHTML = `<p class="kicker">${t(lang, "sites")}</p>
        <p class="row"><i class="dot lg"></i><i class="dot md"></i><i class="dot sm"></i> <span>${t(lang, "size")}</span></p>
        <p class="row"><i class="swatch C"></i><i class="swatch D"></i><i class="swatch F"></i> ${t(lang, "grade")}</p>
        <p class="row"><i class="dot hollow"></i> ${t(lang, "inQuebec")}</p>
        <p class="row"><i class="dot sm"></i> ${t(lang, "hidden")}</p>
        <p class="note">${t(lang, "legendNote")}</p>`;
      const site = data.sites.find((item) => item.slug === selected);
      if (site) {
        const shown = lead === "climate" ? `${formatMeasure(site.tonnes)} t/year` : `${formatMeasure(site.mwh)} MWh/year`;
        label(site.name, shown, site.lng, site.lat);
      }
    }
  }

  map.on("load", () => {
    map.addSource("places", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: "places-circle",
      type: "circle",
      source: "places",
      paint: {
        "circle-color": ["get", "color"],
        "circle-stroke-color": ["get", "stroke"],
        "circle-stroke-width": ["case", ["==", ["get", "kind"], "site"], 2, 0],
        "circle-opacity": ["get", "fillOpacity"],
      },
    });
    map.on("click", "places-circle", (event) => {
      const feature = event.features?.[0];
      const id = feature?.properties?.id;
      const kind = feature?.properties?.kind;
      if (kind === "city") {
        const city = data.cities.find((item) => item.id === id);
        if (city) map.flyTo({ center: [city.lng, city.lat], zoom: 10.4 });
      } else if (typeof id === "string") {
        select(id, true);
      }
    });
    map.on("mouseenter", "places-circle", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", "places-circle", () => {
      map.getCanvas().style.cursor = "";
    });
    map.on("zoomend", draw);
    const legend = document.createElement("div");
    legend.id = "legend";
    legend.className = "legend";
    mapEl.appendChild(legend);
    const chip = document.createElement("div");
    chip.className = "chip";
    chip.textContent = t(lang, "zoomed");
    mapEl.appendChild(chip);
    const weight = document.createElement("div");
    weight.className = "weight";
    weight.id = "page-weight";
    weight.textContent = t(lang, "thisPage");
    mapEl.appendChild(weight);
    requestAnimationFrame(() => {
      const bytes = new Blob([document.documentElement.outerHTML]).size;
      weight.textContent = `${t(lang, "thisPage")} · ${Math.round(bytes / 1000)} KB`;
    });
    renderPanel();
    draw();
    if (selected) {
      const site = data.sites.find((item) => item.slug === selected);
      if (site) map.jumpTo({ center: [site.lng, site.lat], zoom: 12.2 });
    }
  });
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function gradeColor(grade: string): string {
  if (grade === "F") return "#9c342e";
  if (grade === "E") return "#b85c32";
  if (grade === "D") return "#c47c28";
  if (grade === "C") return "#9a8440";
  if (grade === "B") return "#3d7a5c";
  return "#2f6b4c";
}
