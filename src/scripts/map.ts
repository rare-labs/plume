import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

maplibregl.setWorkerUrl(workerUrl);
import type { PreviewData, PreviewSite } from "../data/preview";
import type { Status, StatusBook } from "../data/results";
import { compact, day, money, num, ordinal, percent, sig } from "../lib/format";
import { getLang, setLang, t, type Lang } from "../i18n";

type MeasuredSite = PreviewSite & {
  avoidable?: {
    bytes: number | null;
    lhBytes: number | null;
    share: number | null;
    reliable: boolean;
    yearlyKwh: number | null;
    yearlyTonnes: number | null;
  };
};

type Lead = "climate" | "energy";
type View = "list" | "site" | "why";

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const HOUSE_KWH = 12_540;
const GRADES = ["A+", "A", "B", "C", "D", "E", "F"] as const;

export function boot(data: PreviewData, book: StatusBook = { totals: {}, sites: {} }) {
  const start = readRoute();
  let lead: Lead = start.lead;
  let view: View = start.view;
  let selected = start.selected;
  let lang: Lang = getLang();
  let query = "";
  setLang(lang);

  const panel = document.querySelector<HTMLElement>("#panel") as HTMLElement;
  const mapEl = document.querySelector<HTMLElement>("#map");
  if (!panel || !mapEl) return;

  const totalCad = data.sites.reduce((sum, site) => sum + (site.orgCad ?? 0) + (site.visitorCad ?? 0), 0);

  const map = new maplibregl.Map({
    container: mapEl,
    style: STYLE,
    bounds: [
      [-74.7, 44.95],
      [-70.15, 47.65],
    ],
    fitBoundsOptions: { padding: 48 },
    attributionControl: { compact: true },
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

  function unit() {
    return lead === "climate" ? "t CO₂e" : "MWh";
  }

  function renderChrome() {
    const why = document.querySelector<HTMLButtonElement>("[data-why]");
    if (why) {
      why.textContent = t(lang, "why");
      why.setAttribute("aria-current", String(view === "why"));
    }
    const crumb = document.querySelector<HTMLElement>("[data-crumb]");
    if (crumb) crumb.textContent = `${t(lang, "region")} · ${data.totals.sites} ${t(lang, "orgs")}`;
  }

  function renderPanel() {
    renderChrome();
    if (view === "why") panel.innerHTML = whyPanel();
    else if (view === "site") panel.innerHTML = sitePanel();
    else panel.innerHTML = listPanel();
    bind();
  }

  function siteStatus(slug: string, key: string): Status | undefined {
    return book.sites[slug]?.[key];
  }

  function tag(status: Status | undefined): string {
    if (!status) return "";
    const label =
      status === "measured"
        ? t(lang, "tagMeasured")
        : status === "modelled"
          ? t(lang, "tagModelled")
          : t(lang, "tagAssumed");
    const help =
      status === "measured"
        ? t(lang, "tagMeasuredHelp")
        : status === "modelled"
          ? t(lang, "tagModelledHelp")
          : t(lang, "tagAssumedHelp");
    return `<abbr class="status" title="${escapeAttr(`${label}. ${help}`)}">${label}</abbr>`;
  }

  function legend() {
    return `<aside class="status-legend" aria-label="${escapeAttr(t(lang, "legendLabel"))}">
      <p><span class="status">${t(lang, "tagMeasured")}</span> ${t(lang, "tagMeasuredHelp")}</p>
      <p><span class="status">${t(lang, "tagModelled")}</span> ${t(lang, "tagModelledHelp")}</p>
      <p><span class="status">${t(lang, "tagAssumed")}</span> ${t(lang, "tagAssumedHelp")}</p>
    </aside>`;
  }

  function footer() {
    const bytes = new Blob([document.documentElement.outerHTML]).size;
    return `<footer class="panel-foot">
      <span>${t(lang, "measured")} ${day(data.measuredLabel, lang)}</span>
      <span>${t(lang, "thisPage")} · ${Math.round(bytes / 1000)} ${lang === "fr" ? "ko" : "KB"}</span>
    </footer>`;
  }

  function leadToggle() {
    return `<div class="seg wide" role="group">
      <button type="button" data-lead="climate" aria-pressed="${lead === "climate"}">${t(lang, "carbon")}</button>
      <button type="button" data-lead="energy" aria-pressed="${lead === "energy"}">${t(lang, "energy")}</button>
    </div>`;
  }

  function listPanel() {
    const ranked = rank();
    const needle = query.trim().toLowerCase();
    const shown = needle
      ? ranked.filter((site) => `${site.name} ${site.city} ${site.sector}`.toLowerCase().includes(needle))
      : ranked;
    const max = Math.max(...ranked.map((site) => valueOf(site) ?? 0), 0.001);
    return `
      <div class="panel-body">
        <section class="kpis">
          <div class="kpi" data-active="${lead === "climate"}">
            <span class="kpi-label">${t(lang, "carbon")} ${tag(book.totals.tonnes)}</span>
            <strong>${num(data.totals.tonnes, lang)}</strong>
            <span class="kpi-unit">t CO₂e ${t(lang, "perYear")}</span>
          </div>
          <div class="kpi" data-active="${lead === "energy"}">
            <span class="kpi-label">${t(lang, "energy")} ${tag(book.totals.mwh)}</span>
            <strong>${num(data.totals.mwh, lang)}</strong>
            <span class="kpi-unit">MWh ${t(lang, "perYear")}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">${t(lang, "cost")} ${tag("modelled")}</span>
            <strong>${compactMoney(totalCad)}</strong>
            <span class="kpi-unit">${t(lang, "perYear")}</span>
          </div>
        </section>
        <p class="equiv">≈ ${num(data.totals.houses, lang)} ${t(lang, "houses")} ${tag(book.totals.houses)}</p>
        <div class="controls">
          ${leadToggle()}
          <label class="search">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m11 11 3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
            <input type="search" value="${escapeAttr(query)}" placeholder="${t(lang, "search")}" aria-label="${t(lang, "search")}" />
          </label>
        </div>
        <div class="table">
          <div class="thead">
            <span>#</span>
            <span>${t(lang, "colOrg")}</span>
            <span class="num">${unit()}</span>
            <span class="num">${t(lang, "colGrade")}</span>
          </div>
          <ol class="rows">
            ${
              shown.length
                ? shown
                    .map((site) => {
                      const value = valueOf(site);
                      const width = value == null ? 0 : Math.max(3, (value / max) * 100);
                      const place = ranked.findIndex((item) => item.slug === site.slug) + 1;
                      const line = avoidableLine(site);
                      return `<li><button type="button" class="row" data-site="${site.slug}">
                        <span class="rank">${value == null ? "–" : place}</span>
                        <span class="who">
                          <span class="name">${site.name}</span>
                          ${line ? `<span class="avoid">${line}</span>` : ""}
                          <span class="track"><i class="${gradeClass(site.grade)}" style="width:${width}%"></i></span>
                        </span>
                        <span class="num value">${value == null ? `<em>${t(lang, "notMeasured")}</em>` : `${num(value, lang)} ${tag("modelled")}`}</span>
                        <span class="num">${gradeChip(site.grade)}</span>
                      </button></li>`;
                    })
                    .join("")
                : `<li class="empty">${t(lang, "noMatch")}</li>`
            }
          </ol>
        </div>
        ${legend()}
      </div>
      ${footer()}`;
  }

  function sitePanel() {
    const site = data.sites.find((item) => item.slug === selected);
    if (!site) return listPanel();
    const ranked = rank().filter((item) => valueOf(item) != null);
    const place = ranked.findIndex((item) => item.slug === site.slug) + 1;
    const houses = site.mwh == null ? null : (site.mwh * 1000) / HOUSE_KWH;
    const mb = site.bytesMedian == null ? null : site.bytesMedian / 1e6;
    const server = site.hosting === "quebec" ? "Canada" : t(lang, "notDisclosed");
    return `
      <div class="panel-body">
        <button type="button" class="back" data-back>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          ${t(lang, "back")}
        </button>
        <header class="site-head">
          ${place ? `<span class="pill">${ordinal(place, lang)} ${t(lang, "rankOf")} ${ranked.length}</span>` : ""}
          <h1>${site.name}</h1>
          <p class="sub">${site.city} · ${sector(site.sector, lang)}</p>
        </header>
        ${
          site.mwh == null
            ? `<p class="unmeasured">${t(lang, "notMeasured")}</p>`
            : `<section class="kpis two">
                <div class="kpi" data-active="${lead === "climate"}">
                  <span class="kpi-label">${t(lang, "carbon")} ${tag(siteStatus(site.slug, "tonnes"))}</span>
                  <strong>${num(site.tonnes, lang)}</strong>
                  <span class="kpi-unit">t CO₂e ${t(lang, "perYear")}</span>
                </div>
                <div class="kpi" data-active="${lead === "energy"}">
                  <span class="kpi-label">${t(lang, "energy")} ${tag(siteStatus(site.slug, "mwh"))}</span>
                  <strong>${num(site.mwh, lang)}</strong>
                  <span class="kpi-unit">MWh ${t(lang, "perYear")}</span>
                </div>
              </section>
              <p class="equiv">≈ ${num(houses, lang)} ${t(lang, "houses")} ${tag("modelled")}</p>
              ${avoidablePair(site)}
              <section class="costs">
                <div><span>${t(lang, "orgCost")} ${site.orgCad == null ? "" : tag(siteStatus(site.slug, "orgCad"))}</span><strong>${site.orgCad == null ? "—" : money(site.orgCad, lang)}</strong></div>
                <div><span>${t(lang, "visitorCost")} ${site.visitorCad == null ? "" : tag(siteStatus(site.slug, "visitorCad"))}</span><strong>${site.visitorCad == null ? "—" : money(site.visitorCad, lang)}</strong></div>
              </section>`
        }
        <dl class="facts">
          <div><dt>${t(lang, "grade")}</dt><dd>${gradeChip(site.grade)} ${site.grade ? tag(siteStatus(site.slug, "grade")) : ""}</dd></div>
          <div><dt>${t(lang, "pageWeight")}</dt><dd>${mb == null ? "—" : `${num(mb, lang)} ${lang === "fr" ? "Mo" : "MB"} ${tag(siteStatus(site.slug, "bytesMedian"))}`}</dd></div>
          <div><dt>${t(lang, "visits")}</dt><dd>${site.visitsPerMonth == null ? "—" : `${compact(site.visitsPerMonth, lang)} ${tag(siteStatus(site.slug, "visitsPerMonth"))}`}</dd></div>
          <div><dt>${t(lang, "server")}</dt><dd>${server} ${tag(siteStatus(site.slug, "hosting"))}</dd></div>
        </dl>
        ${legend()}
      </div>
      ${footer()}`;
  }

  function avoidableLine(site: PreviewSite): string {
    const block = (site as MeasuredSite).avoidable;
    if (!block || block.bytes == null) return "";
    if (!block.reliable || block.share == null) return t(lang, "notReliable");
    return `${percent(block.share, lang)} ${t(lang, "avoidableShort")}`;
  }

  function avoidablePair(site: PreviewSite): string {
    const block = (site as MeasuredSite).avoidable;
    if (!block || site.mwh == null) return "";
    const withheld = block.bytes != null && !block.reliable;
    const share =
      block.bytes == null ? "—" : withheld || block.share == null ? t(lang, "notReliable") : percent(block.share, lang);
    const impactRaw = lead === "climate" ? block.yearlyTonnes : block.yearlyKwh == null ? null : block.yearlyKwh / 1000;
    const impact = block.bytes == null || impactRaw == null ? "—" : sig(impactRaw, lang);
    const impactUnit =
      lead === "climate"
        ? `t CO₂e ${t(lang, "perYear")} · ${t(lang, "estimate")}`
        : `MWh ${t(lang, "perYear")} · ${t(lang, "estimate")}`;
    const shareUnit = block.bytes == null ? "" : withheld ? t(lang, "notReliableHint") : t(lang, "shareOf");
    return `<section class="kpis two pair">
      <div class="kpi">
        <span class="kpi-label">${t(lang, "avoidable")} ${tag(siteStatus(site.slug, "avoidable.share"))}</span>
        <strong class="${withheld ? "phrase" : ""}">${share}</strong>
        <span class="kpi-unit">${shareUnit}</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">${t(lang, "impact")} ${tag(siteStatus(site.slug, lead === "climate" ? "avoidable.yearlyTonnes" : "avoidable.yearlyKwh"))}</span>
        <strong>${impact}</strong>
        <span class="kpi-unit">${block.bytes == null ? "" : impactUnit}</span>
      </div>
    </section>`;
  }

  function whyPanel() {
    const unreliable = data.sites
      .filter((site) => {
        const block = (site as MeasuredSite).avoidable;
        return block && block.bytes != null && !block.reliable;
      })
      .map((site) => escapeText(site.name));
    const sections: [string, string][] = [
      [t(lang, "methodsHow"), t(lang, "methodsHowBody")],
      [t(lang, "methodsCounts"), t(lang, "methodsCountsBody")],
      [t(lang, "methodsBot"), t(lang, "methodsBotBody")],
      [t(lang, "methodsSources"), t(lang, "methodsSourcesBody")],
      [t(lang, "methodsLabels"), t(lang, "methodsLabelsBody")],
      [t(lang, "methodsLimits"), t(lang, "methodsLimitsBody")],
    ];
    return `
      <div class="panel-body">
        <button type="button" class="back" data-back>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          ${t(lang, "back")}
        </button>
        <header class="site-head">
          <h1>${t(lang, "why")}</h1>
        </header>
        ${sections
          .map(
            ([title, body]) =>
              `<h2 class="section">${title}</h2><p class="body">${body}</p>${
                title === t(lang, "methodsLimits") && unreliable.length
                  ? `<p class="body">${t(lang, "methodsUnreliable")} ${unreliable.join(", ")}.</p>`
                  : ""
              }${
                title === t(lang, "methodsBot")
                  ? `<p class="body"><a href="https://github.com/rare-labs/plume/issues">${t(lang, "methodsContact")}</a></p>`
                  : ""
              }`,
          )
          .join("")}
        <h2 class="section">${t(lang, "methodsTechnical")}</h2>
        <p class="body"><a href="https://github.com/rare-labs/plume/blob/main/METHODS.md">${t(lang, "methodsDoc")}</a></p>
        ${legend()}
      </div>
      ${footer()}`;
  }

  function compactMoney(value: number) {
    return new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", {
      style: "currency",
      currency: "CAD",
      notation: "compact",
      maximumFractionDigits: 0,
    }).format(value);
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
    const search = panel.querySelector<HTMLInputElement>(".search input");
    if (search) {
      search.addEventListener("input", () => {
        query = search.value;
        const caret = search.selectionStart;
        renderPanel();
        const next = panel.querySelector<HTMLInputElement>(".search input");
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

  function label(title: string, sub: string, lng: number, lat: number, offset: [number, number]) {
    const el = document.createElement("div");
    el.className = "map-label";
    el.innerHTML = `<b>${title}</b><span>${sub}</span>`;
    const marker = new maplibregl.Marker({ element: el, anchor: "left", offset }).setLngLat([lng, lat]).addTo(map);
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
    const small = cities ? 10 : 5;
    const big = cities ? 30 : 20;
    map.setPaintProperty("places-circle", "circle-radius", [
      "interpolate",
      ["linear"],
      ["sqrt", ["/", ["get", "mwh"], max]],
      0,
      small,
      1,
      big,
    ]);
    map.setPaintProperty("places-circle", "circle-stroke-width", [
      "case",
      ["==", ["get", "id"], selected ?? ""],
      3,
      1.5,
    ]);
    map.setPaintProperty("places-circle", "circle-stroke-color", [
      "case",
      ["==", ["get", "id"], selected ?? ""],
      "#111111",
      "#ffffff",
    ]);
    clearMarkers();
    const legend = document.querySelector<HTMLElement>("#legend");
    if (cities) {
      data.cities.forEach((city) => {
        const value = lead === "climate" ? (city.mwh * data.totals.tonnes) / data.totals.mwh : city.mwh;
        const radius = small + (big - small) * Math.sqrt(city.mwh / max);
        label(city.name, `${num(value, lang)} ${unit()} ${tag("modelled")}`, city.lng, city.lat, [radius + 6, 0]);
      });
      if (legend) legend.hidden = true;
    } else {
      if (legend) {
        legend.hidden = false;
        legend.innerHTML = `<span class="legend-title">${t(lang, "gradeScale")}</span>
          <span class="scale">${GRADES.map((grade) => `<i style="background:${gradeColor(grade)}" title="${grade}"></i>`).join("")}</span>
          <span class="scale-ends"><span>A+</span><span>F</span></span>`;
      }
      const site = data.sites.find((item) => item.slug === selected);
      if (site && view === "site" && site.mwh != null) {
        const value = valueOf(site) ?? 0;
        const radius = small + (big - small) * Math.sqrt(value / max);
        label(site.name, `${num(value, lang)} ${unit()} ${tag("modelled")}`, site.lng, site.lat, [radius + 6, 0]);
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
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.5,
        "circle-opacity": 0.9,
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
    legend.hidden = true;
    mapEl.appendChild(legend);
    renderPanel();
    draw();
    if (view === "site" && selected) {
      const site = data.sites.find((item) => item.slug === selected);
      if (site) map.jumpTo({ center: [site.lng, site.lat], zoom: 12.2 });
    }
  });

  renderPanel();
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

const SECTORS: Record<string, { fr: string; en: string }> = {
  Media: { fr: "Médias", en: "Media" },
  Finance: { fr: "Finance", en: "Finance" },
  City: { fr: "Municipalité", en: "City" },
  Government: { fr: "Gouvernement", en: "Government" },
  University: { fr: "Université", en: "University" },
  Industry: { fr: "Industrie", en: "Industry" },
  Health: { fr: "Santé", en: "Health" },
  Travel: { fr: "Voyage", en: "Travel" },
  Utility: { fr: "Énergie", en: "Utility" },
};

function sector(value: string, lang: Lang): string {
  return SECTORS[value]?.[lang] ?? value;
}

function gradeChip(grade: string | null): string {
  if (!grade) return `<span class="grade none">—</span>`;
  return `<span class="grade ${gradeClass(grade)}">${grade}</span>`;
}

function gradeClass(grade: string | null): string {
  if (grade === "A+") return "Ap";
  return grade ?? "";
}

function gradeColor(grade: string | null): string {
  if (grade === "F") return "#b3412f";
  if (grade === "E") return "#d06a35";
  if (grade === "D") return "#dc9636";
  if (grade === "C") return "#c9b13f";
  if (grade === "B") return "#7fa653";
  if (grade === "A") return "#3f8f5a";
  return "#2a7a4d";
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
