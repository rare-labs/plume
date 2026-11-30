import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

maplibregl.setWorkerUrl(workerUrl);
import type { PreviewData, PreviewSite } from "../data/preview";
import { formatCad, formatMeasure, hostingLabel } from "../lib/format";

type Lead = "climate" | "energy";

const STYLE = "https://tiles.openfreemap.org/styles/positron";

export function boot(data: PreviewData) {
  const params = new URLSearchParams(location.search);
  let lead: Lead = params.get("lead") === "energy" ? "energy" : "climate";
  let selected = params.get("site");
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
  renderPanel();

  const markers: maplibregl.Marker[] = [];

  function valueOf(site: PreviewSite): number | null {
    return lead === "climate" ? site.tonnes : site.mwh;
  }

  function renderPanel() {
    const ranked = [...data.sites].sort((a, b) => (valueOf(b) ?? -1) - (valueOf(a) ?? -1));
    const max = Math.max(...ranked.map((site) => valueOf(site) ?? 0), 0.001);
    const unit = lead === "climate" ? "t" : "MWh";
    const headline = lead === "climate" ? data.totals.tonnes : data.totals.mwh;
    const headlineUnit = lead === "climate" ? `t CO2e / year, ${data.totals.measured} sites` : `MWh / year, ${data.totals.measured} sites`;
    const current = data.sites.find((site) => site.slug === selected) ?? null;

    panel.innerHTML = `
      <div class="panel-body">
        <h1>${lead === "climate" ? "Climate" : "Operational energy"}</h1>
        <p class="lede">${
          data.method?.compare ??
          "Yearly total for the median page in a small basket, weighted by the origin's CrUX Canada rank. Not a measured audience."
        }</p>
        <p class="tag">Clean power wasted is still waste.</p>
        <div class="lead">
          <em>Lead with</em>
          <div class="seg" role="group" aria-label="Lead with">
            <button type="button" data-lead="climate" aria-pressed="${lead === "climate"}">Climate (CO2e)</button>
            <button type="button" data-lead="energy" aria-pressed="${lead === "energy"}">Energy &amp; $</button>
          </div>
        </div>
        <div class="stats">
          <div><strong>${formatMeasure(headline)}</strong><span>${headlineUnit}</span></div>
          <div><strong>${formatMeasure(data.totals.houses)}</strong><span>Houses heated for a year, or ${formatMeasure(data.totals.panels)} panels</span></div>
        </div>
        <ol class="list">
          ${ranked
            .map((site, index) => {
              const value = valueOf(site);
              const width = value == null ? 0 : Math.max(2, (value / max) * 100);
              return `<li><button type="button" data-site="${site.slug}" aria-current="${site.slug === selected}">
                <span class="rank">${index + 1}</span>
                <span class="name">${site.name}</span>
                <span class="value">${formatMeasure(value)}</span>
                <span class="grade ${site.grade === "A+" ? "Ap" : site.grade}">${site.grade}</span>
                <span class="bar ${site.grade}"><i style="width:${width}%"></i></span>
              </button></li>`;
            })
            .join("")}
        </ol>
      </div>
      ${current ? drawer(current, unit) : ""}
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
  }

  function drawer(site: PreviewSite, unit: string) {
    const money =
      site.orgCad == null
        ? `<div><strong>—</strong><span>Organization / year</span></div>`
        : `<div><strong>${formatCad(site.orgCad)}</strong><span>Organization / year</span></div>
           <div><strong>${formatCad(site.visitorCad ?? 0)}</strong><span>Visitors / year</span></div>`;
    const houses = site.mwh == null ? null : (site.mwh * 1000) / 12540;
    const panels = site.mwh == null ? null : Math.round((site.mwh * 1000) / 476);
    const roofs = site.mwh == null ? null : (site.mwh * 1000) / 11900;
    return `<div class="drawer">
      <header>
        <div>
          <h2>${site.name}</h2>
          <p class="meta">${site.url.replace("https://", "")} · ${site.sector} · ${site.city}</p>
        </div>
        <button type="button" data-close aria-label="Close">×</button>
      </header>
      <p class="host"><i class="dot sm ${site.hosting === "quebec" ? "hollow" : ""}"></i> ${hostingLabel(site.hosting)}</p>
      <div class="figures">
        <div><strong>${formatMeasure(site.mwh)}</strong><span>${unit === "t" ? "MWh / year" : "MWh / year"}</span></div>
        ${money}
      </div>
      <div class="fine">
        <span><strong>${formatMeasure(site.tonnes)} t</strong> CO2e / year</span>
        <span class="grade ${site.grade === "A+" ? "Ap" : site.grade}">${site.grade}</span>
        <span>${site.mb == null ? "Page weight not in this frame" : `${site.mb} MB`}</span>
      </div>
      ${
        houses == null
          ? ""
          : `<p class="equiv">Operational energy is the space heating of about ${houses.toFixed(1)} electrically heated Québec houses for a year, or the yearly output of about ${panels} panels of 400 W in Montréal (about ${roofs?.toFixed(1)} typical 10 kW rooftop systems).</p>`
      }
      ${
        site.wh == null
          ? `<p class="visit">Per-visit detail for this row was not in the 28 November frame.</p>`
          : `<p class="visit">${site.wh} Wh per first visit, at ${site.visits} visits a month (scenario).</p>`
      }
      <p class="ask">What makes this page heavy, and its history, is <a href="/sites/${site.slug}">available on request</a>.</p>
      <a class="fiche-link" href="/sites/${site.slug}">Open the fiche</a>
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
    const legend = document.querySelector("#legend");
    if (cities) {
      data.cities.forEach((city) => {
        const shown = lead === "climate" ? formatMeasure((city.mwh * data.totals.tonnes) / data.totals.mwh) + " t" : `${formatMeasure(city.mwh)} MWh/year`;
        label(city.name, `${city.sites} sites · ${shown}`, city.lng, city.lat);
      });
      if (legend) {
        legend.innerHTML = `<p class="kicker">City totals</p>
          ${data.cities
            .map(
              (city) =>
                `<p class="row"><i class="dot ${city.mwh > 100 ? "lg" : "md"}"></i> ${city.name}<b>${formatMeasure(lead === "climate" ? (city.mwh * data.totals.tonnes) / data.totals.mwh : city.mwh)}</b></p>`,
            )
            .join("")}
          <p class="note">Size is the yearly total for every measured homepage in that city. Click a city or a row to see each site.</p>`;
      }
    } else if (legend) {
      legend.innerHTML = `<p class="kicker">Each website</p>
        <p class="row"><i class="dot lg"></i><i class="dot md"></i><i class="dot sm"></i> <span>Yearly total</span></p>
        <p class="row"><i class="swatch C"></i><i class="swatch D"></i><i class="swatch F"></i> Grade per first visit</p>
        <p class="row"><i class="dot hollow"></i> Confirmed Québec</p>
        <p class="row"><i class="dot sm"></i> Hidden behind a CDN</p>`;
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
    chip.textContent = "Zoomed to Québec · first edition";
    mapEl.appendChild(chip);
    const weight = document.createElement("div");
    weight.className = "weight";
    weight.id = "page-weight";
    weight.textContent = "This page";
    mapEl.appendChild(weight);
    requestAnimationFrame(() => {
      const bytes = new Blob([document.documentElement.outerHTML]).size;
      weight.textContent = `This page · ${Math.round(bytes / 1000)} KB HTML`;
    });
    renderPanel();
    draw();
    if (selected) {
      const site = data.sites.find((item) => item.slug === selected);
      if (site) map.jumpTo({ center: [site.lng, site.lat], zoom: 12.2 });
    }
  });
}

function gradeColor(grade: string): string {
  if (grade === "F") return "#9c342e";
  if (grade === "E") return "#b85c32";
  if (grade === "D") return "#c47c28";
  if (grade === "C") return "#9a8440";
  if (grade === "B") return "#3d7a5c";
  return "#2f6b4c";
}
