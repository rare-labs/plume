import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

maplibregl.setWorkerUrl(workerUrl);
import type { PreviewData, PreviewSite } from "../data/preview";
import { formatMeasure, money } from "../lib/format";
import { getLang, setLang, t, type Lang } from "../i18n";

type Lead = "climate" | "energy";
type View = "list" | "site" | "why";

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const HOUSE_KWH = 12_540;

export function boot(data: PreviewData) {
  const start = readRoute();
  let lead: Lead = start.lead;
  let view: View = start.view;
  let selected = start.selected;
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

  document.querySelector<HTMLButtonElement>("[data-why]")?.addEventListener("click", () => openWhy());
  document.querySelector<HTMLAnchorElement>("[data-home]")?.addEventListener("click", (event) => {
    event.preventDefault();
    openList();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((button) => {
    button.onclick = () => {
      lang = button.dataset.lang === "fr" ? "fr" : "en";
      setLang(lang);
      renderPanel();
      draw();
    };
  });
  window.addEventListener("popstate", () => {
    const next = readRoute();
    lead = next.lead;
    view = next.view;
    selected = next.selected;
    renderPanel();
    draw();
  });

  const markers: maplibregl.Marker[] = [];

  function valueOf(site: PreviewSite): number | null {
    return lead === "climate" ? site.tonnes : site.mwh;
  }

  function renderPanel() {
    const why = document.querySelector<HTMLButtonElement>("[data-why]");
    if (why) {
      why.textContent = t(lang, "why");
      why.setAttribute("aria-current", String(view === "why"));
    }
    if (view === "why") panel.innerHTML = whyPanel();
    else if (view === "site") panel.innerHTML = sitePanel();
    else panel.innerHTML = listPanel();
    bind();
  }

  function listPanel() {
    const ranked = rank();
    const needle = query.trim().toLowerCase();
    const shown = needle
      ? ranked.filter((site) => `${site.name} ${site.city} ${site.sector}`.toLowerCase().includes(needle))
      : ranked;
    const max = Math.max(...ranked.map((site) => valueOf(site) ?? 0), 0.001);
    const headline = lead === "climate" ? data.totals.tonnes : data.totals.mwh;
    const unit = lead === "climate" ? "t" : "MWh";
    return `
      <div class="panel-body">
        <div class="hero">
          <strong>${formatMeasure(headline)}</strong>
          <span>${unit} ${t(lang, "year")}</span>
        </div>
        <p class="human">${formatMeasure(data.totals.houses)} ${t(lang, "houses")}, ${t(lang, "winter")}</p>
        <div class="lead">
          <div class="seg" role="group">
            <button type="button" data-lead="climate" aria-pressed="${lead === "climate"}">${t(lang, "climate")}</button>
            <button type="button" data-lead="energy" aria-pressed="${lead === "energy"}">${t(lang, "energy")}</button>
          </div>
        </div>
        <input class="search" type="search" value="${escapeAttr(query)}" placeholder="${t(lang, "search")}" aria-label="${t(lang, "search")}" />
        <ol class="list">
          ${
            shown.length
              ? shown
                  .map((site) => {
                    const value = valueOf(site);
                    const width = value == null ? 0 : Math.max(2, (value / max) * 100);
                    const place = ranked.findIndex((item) => item.slug === site.slug) + 1;
                    return `<li><button type="button" data-site="${site.slug}">
                      <span class="rank">${place}</span>
                      <span class="name">${site.name}</span>
                      <span class="value">${formatMeasure(value)}</span>
                      <span class="grade ${gradeClass(site.grade)}">${site.grade ?? "—"}</span>
                      <span class="bar ${site.grade ?? ""}"><i style="width:${width}%"></i></span>
                    </button></li>`;
                  })
                  .join("")
              : `<li class="empty">${t(lang, "noMatch")}</li>`
          }
        </ol>
      </div>`;
  }

  function sitePanel() {
    const site = data.sites.find((item) => item.slug === selected);
    if (!site) return listPanel();
    const houses = site.mwh == null ? null : (site.mwh * 1000) / HOUSE_KWH;
    const mb = site.bytesMedian == null ? null : site.bytesMedian / 1e6;
    const shown = lead === "climate" ? site.tonnes : site.mwh;
    const unit = lead === "climate" ? "t" : "MWh";
    return `
      <div class="panel-body">
        <button type="button" class="back" data-back>${t(lang, "back")}</button>
        <h1>${site.name}</h1>
        <p class="meta">${site.city}</p>
        <p class="meta">${serverLine(site, lang)}</p>
        <div class="hero">
          <strong>${formatMeasure(shown)}</strong>
          <span>${unit} ${t(lang, "year")}</span>
        </div>
        ${
          houses == null
            ? `<p class="human">${t(lang, "notMeasured")}</p>`
            : `<p class="human">${formatMeasure(houses)} ${t(lang, "houses")}, ${t(lang, "winter")}</p>`
        }
        <div class="money">
          <div><strong>${site.orgCad == null ? "—" : money(site.orgCad, lang)}</strong><span>${t(lang, "org")}</span></div>
          <div><strong>${site.visitorCad == null ? "—" : money(site.visitorCad, lang)}</strong><span>${t(lang, "visitors")}</span></div>
        </div>
        <p class="fine">${site.grade ?? "—"}${mb == null ? "" : ` · ${mb.toFixed(1)} MB`}</p>
      </div>`;
  }

  function whyPanel() {
    return `
      <div class="panel-body">
        <button type="button" class="back" data-back>${t(lang, "back")}</button>
        <h1>${t(lang, "why")}</h1>
        <p class="product">${t(lang, "why1")}</p>
        <p class="product">${t(lang, "why2")}</p>
        <p class="product quiet">${t(lang, "why3")}</p>
      </div>`;
  }

  function bind() {
    panel.querySelectorAll<HTMLButtonElement>("[data-lead]").forEach((button) => {
      button.onclick = () => {
        lead = button.dataset.lead === "energy" ? "energy" : "climate";
        writeUrl(false);
        renderPanel();
        draw();
      };
    });
    panel.querySelectorAll<HTMLButtonElement>("[data-site]").forEach((button) => {
      button.onclick = () => openSite(button.dataset.site ?? "", true);
    });
    panel.querySelector<HTMLButtonElement>("[data-back]")?.addEventListener("click", () => openList());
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

  function openSite(slug: string, fly: boolean) {
    view = "site";
    selected = slug;
    writeUrl(true);
    renderPanel();
    draw();
    const site = data.sites.find((item) => item.slug === slug);
    if (fly && site) map.flyTo({ center: [site.lng, site.lat], zoom: 12.2, essential: true });
  }

  function openList() {
    view = "list";
    selected = null;
    writeUrl(true);
    renderPanel();
    draw();
  }

  function openWhy() {
    view = "why";
    writeUrl(true);
    renderPanel();
  }

  function writeUrl(push: boolean) {
    const url = new URL(location.href);
    url.search = "";
    if (view === "why") url.pathname = "/methods";
    else if (view === "site" && selected) url.pathname = `/sites/${selected}`;
    else url.pathname = "/";
    if (lead === "energy") url.searchParams.set("lead", "energy");
    const next = url.pathname + url.search;
    if (next === location.pathname + location.search) return;
    if (push) history.pushState(null, "", next);
    else history.replaceState(null, "", next);
  }

  function rank() {
    return [...data.sites].sort((a, b) => (valueOf(b) ?? -1) - (valueOf(a) ?? -1));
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
          properties: { id: city.id, kind: "city", mwh: city.mwh, color: "#1c1c1c" },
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
              color: gradeColor(site.grade),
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
    map.setPaintProperty("places-circle", "circle-stroke-width", [
      "case",
      ["==", ["get", "kind"], "city"],
      0,
      ["==", ["get", "id"], selected ?? ""],
      3,
      1.5,
    ]);
    clearMarkers();
    const legend = document.querySelector("#legend");
    if (cities) {
      data.cities.forEach((city) => {
        const shown =
          lead === "climate"
            ? `${formatMeasure((city.mwh * data.totals.tonnes) / data.totals.mwh)} t`
            : `${formatMeasure(city.mwh)} MWh`;
        label(city.name, shown, city.lng, city.lat);
      });
      if (legend) {
        legend.innerHTML = `<p class="kicker">${t(lang, "cities")}</p>
          ${data.cities
            .map((city) => {
              const shown =
                lead === "climate" ? (city.mwh * data.totals.tonnes) / data.totals.mwh : city.mwh;
              return `<p class="row"><i class="dot ${city.mwh > 100 ? "lg" : "md"}"></i> ${city.name}<b>${formatMeasure(shown)}</b></p>`;
            })
            .join("")}`;
      }
    } else if (legend) {
      legend.innerHTML = `<p class="kicker">${t(lang, "size")}</p>
        <p class="row"><i class="dot lg"></i><i class="dot md"></i><i class="dot sm"></i></p>
        <p class="row"><i class="swatch C"></i><i class="swatch D"></i><i class="swatch F"></i> ${t(lang, "grade")}</p>`;
      const site = data.sites.find((item) => item.slug === selected);
      if (site && view === "site") {
        const shown = lead === "climate" ? `${formatMeasure(site.tonnes)} t` : `${formatMeasure(site.mwh)} MWh`;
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
        "circle-stroke-color": "#111",
        "circle-stroke-width": 1.5,
        "circle-opacity": 0.95,
      },
    });
    map.on("click", "places-circle", (event) => {
      const feature = event.features?.[0];
      const id = feature?.properties?.id;
      const kind = feature?.properties?.kind;
      if (kind === "city") {
        const city = data.cities.find((item) => item.id === id);
        if (city) map.flyTo({ center: [city.lng, city.lat], zoom: 10.4 });
      } else if (typeof id === "string") openSite(id, true);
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
    const weight = document.createElement("div");
    weight.className = "weight";
    mapEl.appendChild(weight);
    requestAnimationFrame(() => {
      const bytes = new Blob([document.documentElement.outerHTML]).size;
      weight.textContent = `${t(lang, "thisPage")} · ${Math.round(bytes / 1000)} KB`;
    });
    renderPanel();
    draw();
    if (view === "site" && selected) {
      const site = data.sites.find((item) => item.slug === selected);
      if (site) map.jumpTo({ center: [site.lng, site.lat], zoom: 12.2 });
    }
  });
}

function readRoute(): { view: View; selected: string | null; lead: Lead } {
  const params = new URLSearchParams(location.search);
  const lead: Lead = params.get("lead") === "energy" ? "energy" : "climate";
  const path = location.pathname.replace(/\/$/, "") || "/";
  if (path === "/methods") return { view: "why", selected: null, lead };
  const match = path.match(/^\/sites\/([^/]+)/);
  if (match) return { view: "site", selected: decodeURIComponent(match[1]), lead };
  return { view: "list", selected: null, lead };
}

function serverLine(site: PreviewSite, lang: Lang): string {
  const country = site.hosting === "quebec" ? "Canada" : t(lang, "notDisclosed");
  const sep = lang === "fr" ? " : " : ": ";
  return `${t(lang, "server")}${sep}${country}`;
}

function gradeClass(grade: string | null): string {
  if (grade === "A+") return "Ap";
  return grade ?? "";
}

function gradeColor(grade: string | null): string {
  if (grade === "F") return "#9c342e";
  if (grade === "E") return "#b85c32";
  if (grade === "D") return "#c47c28";
  if (grade === "C") return "#9a8440";
  if (grade === "B") return "#3d7a5c";
  return "#2f6b4c";
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}
