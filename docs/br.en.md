# Brazil map & locations

A **clickable** national map of the 27 federative units + a states-and-cities dataset — **with no paid or external API**. The geometry is a **simplified, bundled** IBGE GeoJSON (rendered as SVG), and the locations list mirrors `utils/locations` from [`tempest-fastapi-sdk`](https://pypi.org/project/tempest-fastapi-sdk/).

!!! info "Import from the `tempest-react-sdk/br` subpath"
    This module bundles data (~5600 city names + UF geometry). To keep it off the bundle of apps that don't use it, it lives in a **separate subpath** — import from `tempest-react-sdk/br`, not the root. The map geometry still loads **lazily** (only when `BrazilMap` mounts).

    ```ts
    import { BrazilMap, citiesByUf } from "tempest-react-sdk/br";
    ```

<!-- gallery:brazil-map -->
[![Mapa do Brasil (UF + cidades) in the gallery](assets/gallery/brazil-map.webp)](gallery.md)

*Section `brazil-map` of the [gallery](gallery.md) — run it locally to interact.*
<!-- /gallery -->

## When to use

- A **clickable Brazil map** to pick a state (dashboards, regional filters).
- **Choropleth**: tint states by a metric (sales, users, coverage).
- A cascading **State → City selector** in forms.
- Query states/cities/regions offline (`citiesByUf`, `ufChoices`, ...).

---

## Part 1 — Locations data

Start with the data: pure, network-free functions available immediately.

```ts
import {
  listStates,
  getState,
  citiesByUf,
  statesByRegion,
  ufChoices,
  isValidUf,
  normalizeUf,
} from "tempest-react-sdk/br";

listStates().length; // 27 (sorted by name)

getState("sp");
// { uf: "SP", name: "São Paulo", region: "Sudeste", cities: [...] }

citiesByUf("RJ");     // ["Angra dos Reis", "Aperibé", ..., "Rio de Janeiro", ...]
citiesByUf("XX");     // [] — an invalid UF returns an empty list (never throws)

statesByRegion("Sul").map((s) => s.uf); // ["PR", "RS", "SC"]

normalizeUf(" rj "); // "RJ"
normalizeUf("zz");   // null
isValidUf("mg");     // true
```

!!! tip "Empty collections are not errors"
    `citiesByUf` of an unknown UF returns `[]`, it does not throw. Same convention as the backend: "no matches" is a valid result.

### The IBGE code is what you store

Municipality names change. `Presidente Juscelino` (RN) became `Serra Caiada` in 2013, `Embu` became `Embu das Artes` in 2011, `Campo de Santana` (PB) became `Tacima` in 2010. The **7-digit IBGE code does not** — it is what identifies a municipality, and it is the key every dataset in this module joins on.

```ts
import { municipalitiesByUf, resolveMunicipality } from "tempest-react-sdk/br";

municipalitiesByUf("SP").slice(0, 2);
// [{ id: "3500105", name: "Adamantina" }, { id: "3500204", name: "Adolfo" }]

resolveMunicipality("SP", "São Paulo");
// { id: "3550308", name: "São Paulo" }
```

`resolveMunicipality` accepts four ways of writing the same place — which is the point, because an address saved five years ago has to keep pointing at it:

```ts
resolveMunicipality("RN", "Serra Caiada")?.id;         // "2410306" — current name
resolveMunicipality("RN", "Presidente Juscelino")?.id; // "2410306" — former name
resolveMunicipality("SP", "sao paulo")?.id;            // "3550308" — unaccented, lowercase
resolveMunicipality("DF", "Ceilândia")?.id;            // "5300108" — administrative region
```

!!! tip "Store the `id`, display the `name`"
    `BrazilStateCitySelect` emits both (`municipalityId` and `city`). Persisting the name works until the next rename; persisting the code always works — and it is what `municipalitySeat(id)`, `municipalityCentroid(id)` and `reverseGeocode` hand back.

### The Federal District has one municipality and 35 administrative regions

The DF has exactly **one** municipality: Brasília. Ceilândia, Taguatinga, Gama and the other 32 are **administrative regions** inside it — they have no municipality code and never had one.

Ignoring that is not an option: nobody in the DF writes "Brasília" in an address field. So they are listed and resolvable, in a field of their own, and they geocode through the municipality that contains them.

```ts
import { administrativeRegionsByUf, municipalitiesByUf } from "tempest-react-sdk/br";

municipalitiesByUf("DF");
// [{ id: "5300108", name: "Brasília" }]

administrativeRegionsByUf("DF").length; // 35
administrativeRegionsByUf("DF")[0];
// { id: "53001080521", name: "Arniqueira", municipalityId: "5300108" }

administrativeRegionsByUf("SP"); // [] — only the DF has any
```

IBGE names three of them as composites of what the local government signposts separately (`SCIA` is Estrutural; `Sudoeste/Octogonal` and `Sol Nascente/Pôr do Sol` are two each). The older names keep resolving:

```ts
resolveMunicipality("DF", "Octogonal")?.id;  // "5300108"
resolveMunicipality("DF", "Estrutural")?.id; // "5300108"
```

!!! warning "`citiesByUf("DF")` now returns only `["Brasília"]`"
    Through v0.53.0 it returned 36 names, 35 of them administrative regions that **did not geocode** — picking "Ceilândia" produced a selection `geocodeMunicipality` answered empty. If your form needs to offer the regions, use `administrativeRegionsByUf("DF")` (`BrazilStateCitySelect` already does) and `resolveMunicipality` to validate.

### Which IBGE vintage the data comes from

```ts
import { datasetVintage, pendingGeometryIds } from "tempest-react-sdk/br";

datasetVintage(); // { roster: "2026-08-29", mesh: "2022" }
pendingGeometryIds(); // ["5101837"]
```

The two vintages differ on purpose: IBGE publishes a new municipality before it publishes its boundary. `pendingGeometryIds()` enumerates exactly that gap — today one municipality, Boa Esperança do Norte (MT), installed in 2023, for which IBGE serves no geometry at any endpoint. It is listed and selectable; it is the one municipality `geocodeMunicipality` cannot place.

!!! info "Why this is exposed"
    Because the alternative is your app discovering the gap as an empty result in production. A package test pins this list: when it grows without someone deciding, the build fails.

### Feed a `<Select>` / `<Combobox>`

`ufChoices()` and `cityChoices(uf)` already return `{ value, label }`:

```tsx
import { Select } from "tempest-react-sdk";
import { ufChoices } from "tempest-react-sdk/br";

<Select label="State" placeholder="Select" options={ufChoices()} />;
```

---

## Part 2 — State → City selector

`BrazilStateCitySelect` chains two selects: picking a state filters the cities of that UF. The city resets when the state changes.

```tsx
import { BrazilStateCitySelect } from "tempest-react-sdk/br";

export function AddressForm() {
  return (
    <BrazilStateCitySelect
      onChange={({ uf, city, municipalityId }) => console.log(uf, city, municipalityId)}
      stateLabel="State"
      cityLabel="City"
    />
  );
}
```

- `defaultUf` / `defaultCity` — initial values (uncontrolled).
- `onChange({ uf, city, municipalityId })` — fires on every change; all three are `null` when empty. `municipalityId` is the IBGE code — the value to persist.
- `layout="column"` stacks the selects (default is side by side).
- `disabled` locks both.

!!! note "City enables only after a state"
    The city select is disabled until a state is chosen — there is nothing to list before that.

!!! tip "In the DF, the list includes the administrative regions"
    Picking `"DF"` lists Brasília **and** the 35 regions. Every one of them emits `municipalityId: "5300108"`, so the selection always geocodes.

---

## Part 3 — The `BrazilMap`

SVG map of the 27 UFs, with auto-fit, acronym labels and per-state clicking. No external tiles.

### Clickable map

```tsx
import { useState } from "react";
import { BrazilMap, type UF } from "tempest-react-sdk/br";

export function MapPicker() {
  const [uf, setUf] = useState<UF | null>(null);
  return (
    <>
      <BrazilMap selected={uf} onSelect={setUf} height={440} />
      {uf && <p>Selected: {uf}</p>}
    </>
  );
}
```

- `onSelect(uf)` fires on click (and on Enter/Space — states are focusable when `onSelect` is set).
- `selected` accepts a single UF **or a list** — handy for multi-select.
- Each state has an `aria-label` with the name — accessible by default: it is `role="button"` when `onSelect` is set and `role="img"` when the map is read-only (the same holds for `BrazilStateMap`'s municipalities and for markers with a `label`).

!!! tip "Hover tooltip"
    By default (`showTooltip`, default `true`) a **floating tooltip** appears on hover: **name, acronym, region and city count** — plus the choropleth value when `values` is set (e.g. `São Paulo (SP) · Sudeste · 645 cidades`). Pass `showTooltip={false}` to disable, or `renderTooltip={(data) => ...}` to customize the content (`data` = `{ uf, name, value? }`).

    ```tsx
    <BrazilMap
      renderTooltip={({ uf, name, value }) => (
        <><strong>{name}</strong> — {value ?? "no data"}</>
      )}
    />
    ```

### Choropleth (tint by metric)

Pass `values` (one number per UF) and each state is tinted linearly between `minColor` and `maxColor`:

```tsx
import { BrazilMap } from "tempest-react-sdk/br";

const sales = { SP: 1200, MG: 640, RJ: 580, BA: 410, RS: 390 };

<BrazilMap values={sales} minColor="#e0f2fe" maxColor="#0369a1" showLabels={false} />;
```

States without a value use the base surface color.

### Map + cities (full recipe)

The case that motivated the module: click the map and list the state's cities.

```tsx
import { useState } from "react";
import {
  BrazilMap,
  BrazilStateCitySelect,
  getState,
  type UF,
} from "tempest-react-sdk/br";

export function NationalMap() {
  const [uf, setUf] = useState<UF | null>(null);
  const state = uf ? getState(uf) : null;

  return (
    <div>
      <BrazilMap selected={uf} onSelect={setUf} height={440} />

      {state && (
        <section>
          <h3>
            {state.name} — {state.cities.length} cities
          </h3>
          <BrazilStateCitySelect
            key={uf}
            defaultUf={uf!}
            onChange={({ city }) => console.log("city:", city)}
          />
        </section>
      )}
    </div>
  );
}
```

!!! tip "Reset on state change"
    The `key={uf}` remounts the selector when the UF changes from the map, ensuring the city resets.

### `BrazilMap` props

_(see also [`BrazilStateMap`](#part-4-state-submap-brazilstatemap) for the municipality level.)_


| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `selected` | `UF \| UF[] \| null` | — | Highlighted UF(s). |
| `onSelect` | `(uf: UF) => void` | — | Click/keyboard on a state. |
| `values` | `Partial<Record<UF, number>>` | — | Per-UF metric → choropleth. |
| `minColor` / `maxColor` | `string` | primary tints | Choropleth scale ends. |
| `height` | `number` | `440` | Viewport height in px. |
| `padding` | `number` | `12` | Inner padding in px. |
| `showLabels` | `boolean` | `true` | Acronym at each UF centroid. |
| `showTooltip` | `boolean` | `true` | Floating hover tooltip (name + region + city count + value). |
| `renderTooltip` | `(data) => ReactNode` | — | Custom tooltip content (`{ uf, name, value? }`). |
| `label` | `string` | `"Mapa do Brasil por estado"` | Accessible region label. |

---

## Part 4 — State submap (`BrazilStateMap`)

A submap of **one state** with **all its municipalities** clickable. Municipal geometry is split per UF and loaded **lazily** — opening the SP map fetches only SP's chunk (~40-70 KB gzip), never the country's ~2 MB.

```tsx
import { useState } from "react";
import { BrazilStateMap, type Municipality } from "tempest-react-sdk/br";

export function SPMunicipalities() {
  const [city, setCity] = useState<Municipality | null>(null);
  return (
    <>
      <BrazilStateMap uf="SP" selected={city?.name} onSelect={setCity} height={420} />
      {city && <p>{city.name} — IBGE {city.id}</p>}
    </>
  );
}
```

- `uf` (required) — the state to draw.
- `onSelect({ id, name })` — fires on a municipality click (`id` = 7-digit IBGE code).
- `selected` — matches by `id` **or** `name`; accepts a list.
- `values` — choropleth by municipality (key = `id` or `name`).
- `showLabels` — **`false` by default**: a state has hundreds of municipalities and labels overlap.
- `showTooltip` (default `true`) — floating hover tooltip with **name + IBGE code** (+ choropleth value when present). `renderTooltip={(data) => ...}` customizes it (`data` = `{ id, name, value? }`).

### National → state drill-down (recipe)

Combine both maps: clicking the national map switches the submap's state.

```tsx
import { useState } from "react";
import { BrazilMap, BrazilStateMap, type Municipality, type UF } from "tempest-react-sdk/br";

export function DrillDown() {
  const [uf, setUf] = useState<UF>("SP");
  const [city, setCity] = useState<Municipality | null>(null);

  return (
    <div style={{ display: "flex", gap: 16 }}>
      <BrazilMap
        selected={uf}
        onSelect={(u) => {
          setUf(u);
          setCity(null);
        }}
        height={320}
      />
      <BrazilStateMap uf={uf} selected={city?.name} onSelect={setCity} height={320} />
    </div>
  );
}
```

### Municipal choropleth

```tsx
import { BrazilStateMap } from "tempest-react-sdk/br";

<BrazilStateMap
  uf="RJ"
  values={{ "Rio de Janeiro": 100, Niterói: 40, "Duque de Caxias": 55 }}
/>;
```

!!! note "Map names vs. names dataset"
    Municipality names on the map come from the IBGE GeoJSON; `citiesByUf` comes from the names dataset. They are nearly identical, but spelling/accents may differ in rare cases. To match values, prefer the **IBGE code** (`id`) when you have it.

### Direct municipal-geometry access

```ts
import { loadStateMunicipalities } from "tempest-react-sdk/br";

const sp = await loadStateMunicipalities("SP");
sp?.features.length; // 644
```

---

## Part 5 — Offline geocoding

Convert between name/coordinate and municipality, **offline**. Uses two compact indexes (~78 KB brotli each), loaded **lazily**, and only the one you asked for — no network call, no API key.

### Two coordinates: the seat and the centroid

A municipality has two points that serve different jobs:

| Point | What it is | Use it to | Function |
| --- | --- | --- | --- |
| **Seat** (`"seat"`) | The city — where the town hall is, where people are | mark the city on a map, distance/ETA, "nearest to me", route start and end | `municipalitySeat(id)` · **default** of `geocodeMunicipality`, `searchMunicipalities`, `nearestMunicipality` and `MunicipalitySearch` |
| **Centroid** (`"centroid"`) | The geometric middle of the **territory** | frame or label the municipality, choropleth | `municipalityCentroid(id)` · `{ point: "centroid" }` on the others |

The two rarely coincide. Comparing both coordinates municipality by municipality (the 5,571 minus Boa Esperança do Norte, which has no boundary yet), the median gap is **5.6 km**, the p90 **20.9 km**, and more than half (3,067) are over 5 km apart. In Altamira (PA), the largest territory in the country, it is 410 km. A marker on the centroid lands in the bush, off the route line.

```ts
import {
  geocodeMunicipality,
  municipalityCentroid,
  municipalitySeat,
} from "tempest-react-sdk/br";

const seat = await municipalitySeat("2208007");
// { id: "2208007", name: "Picos", uf: "PI", latitude: -7.07721, longitude: -41.467, point: "seat" }

const territory = await municipalityCentroid("2208007");
// { id: "2208007", name: "Picos", uf: "PI", latitude: -7.0567, longitude: -41.5176, point: "centroid" }

const [byName] = await geocodeMunicipality("Picos", "PI");
// the seat, by default — the same point as municipalitySeat("2208007")

const [byNameCentroid] = await geocodeMunicipality("Picos", "PI", { point: "centroid" });
// the territory centroid

console.log(seat, territory, byName, byNameCentroid);
```

Every result carries `point`, which says **which** coordinate it holds — so code never has to guess.

!!! info "Where the seat comes from"
    Seats come from [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT license, Copyright (c) 2016 Kelvin S. do Prado), pinned by commit and SHA-256 — the same source as the `tempest-fastapi-sdk` backend, so front and back give **the same point**. The license text ships inside the data (`br-seats.json` → `source.licenseText`). Name and UF still come from IBGE, joined on the 7-digit code.

    For **5** municipalities the source puts the seat outside the municipality's own territory (Pau d'Arco/PA 750 km away, Cerro Azul/PR, Alto Paraíso/PR, São Sebastião da Vargem Alegre/MG, São Caetano/PE). For those, a seat lookup returns the centroid, with `point: "centroid"` — the field tells the truth. Boa Esperança do Norte (MT), with no boundary and so no centroid, **does** have a seat: `municipalitySeat("5101837")` answers.

### Name, coordinate and neighborhood

```ts
import {
  reverseGeocode,
  nearestMunicipality,
  geocodeMunicipality,
  municipalityCentroid,
  stateCentroid,
} from "tempest-react-sdk/br";

// Coordinate → the municipality that CONTAINS it (point-in-polygon, exact):
await reverseGeocode({ latitude: -23.5505, longitude: -46.6333 });
// { id: "3550308", name: "São Paulo", uf: "SP" }

// Coordinate → nearest-seat municipality (fast, approximate, no geometry):
await nearestMunicipality({ latitude: -23.55, longitude: -46.63 });
// { id, name, uf: "SP", latitude, longitude, point: "seat", distanceKm }

// Name → seat coordinate (homonyms may exist across states):
await geocodeMunicipality("Bonito");          // several
await geocodeMunicipality("São Paulo", "SP"); // filtered by UF

// Territory centroids:
await municipalityCentroid("3550308"); // { id, name, uf, latitude, longitude, point: "centroid" }
await stateCentroid("SP");             // { latitude, longitude }
```

!!! tip "`reverseGeocode` vs `nearestMunicipality`"
    - **`reverseGeocode`** does **point-in-polygon** → returns the municipality that actually contains the point. Loads **one** state's geometry (lazy per-UF chunk). Pass `{ uf }` if you know it, to skip candidate-state detection.
    - **`nearestMunicipality`** compares **seats** only (or centroids, with `{ point: "centroid" }`) → fast and geometry-free. It answers "which city is closest", not "which municipality am I in": near a border, the neighbor's seat can be closer than your own.

### Recipe: "where am I?" (GPS → municipality)

Combine with `usePositionTracker` from the [Geolocation](./geo.md) module:

```tsx
import { useEffect, useState } from "react";
import { usePositionTracker } from "tempest-react-sdk";
import { reverseGeocode, type ReverseGeocodeResult } from "tempest-react-sdk/br";

export function WhereAmI() {
  const { lastPoint } = usePositionTracker({ autoStart: true });
  const [place, setPlace] = useState<ReverseGeocodeResult | null>(null);

  useEffect(() => {
    if (lastPoint) reverseGeocode(lastPoint).then(setPlace);
  }, [lastPoint]);

  return <p>{place ? `You are in ${place.name} — ${place.uf}` : "Locating…"}</p>;
}
```

!!! warning "Accuracy"
    The geometry is simplified (~2 km). Points within ~1-2 km of a border may resolve to the neighboring municipality; points offshore / outside the territory fall back to the nearest centroid.

---

## Part 6 — Markers, color scales and legend

### Markers (pins)

`BrazilMap`, `BrazilStateMap` and `TrajectoryMap` (the [Geolocation](./geo.md) module) accept `markers` — `{ latitude, longitude }` points plotted over the map, with `label` (tooltip), `color`, `radius` and `id`. `onMarkerClick(marker, index)` on click.

```tsx
import { BrazilMap, type GeoMarker } from "tempest-react-sdk/br";

const capitals: GeoMarker[] = [
  { id: "sp", latitude: -23.55, longitude: -46.63, label: "São Paulo", color: "#e11d48" },
  { id: "rj", latitude: -22.91, longitude: -43.17, label: "Rio de Janeiro" },
];

<BrazilMap markers={capitals} onMarkerClick={(m) => console.log(m.label)} />;
```

!!! tip "Pins from geocoding"
    Combine with geocoding (Part 5): `municipalitySeat(id)` or `geocodeMunicipality(name)` give the **seat** to turn into `markers` — the pin lands on the city. `municipalityCentroid(id)` is the middle of the territory: good for a label, not for a pin.

### Color scales + legend

For a choropleth beyond the 2-color ramp, pass `colorScale` (from `sequentialScale`/`quantizeScale`/`thresholdScale`) and pair it with `<MapLegend>`. Built-in colorblind-safe palettes: `SEQUENTIAL_BLUES`, `SEQUENTIAL_GREENS`, `SEQUENTIAL_VIRIDIS`, `DIVERGING_RDBU`.

```tsx
import {
  BrazilMap,
  MapLegend,
  sequentialScale,
  SEQUENTIAL_VIRIDIS,
} from "tempest-react-sdk/br";

const sales = { SP: 1200, MG: 640, RJ: 580, BA: 410, RS: 390 };
const scale = sequentialScale(0, 1200, SEQUENTIAL_VIRIDIS);

<div>
  <BrazilMap values={sales} colorScale={scale} showLabels={false} />
  <MapLegend title="Sales (R$ k)" min={0} max={1200} palette={SEQUENTIAL_VIRIDIS} />
</div>;
```

- **`sequentialScale(min, max, palette)`** — continuous gradient.
- **`quantizeScale(min, max, palette)`** — `palette.length` equal bands.
- **`thresholdScale(thresholds, palette)`** — bands by cutoff (`palette` has `thresholds.length + 1` colors).
- **`<MapLegend>`** — continuous gradient (`min`/`max`/`palette` + `format`) **or** discrete bands (`items={[{ color, label }]}`).

!!! note "Brand palette"
    The palettes are public standards (ColorBrewer/Viridis). Swap for any ordered list of your brand's hex colors — the scale builders accept any `string[]`.

!!! warning "An empty palette throws at construction"
    `quantizeScale` and `thresholdScale` **throw** when the palette has no colours,
    rather than returning a scale that answers `undefined` for every value. Such a
    scale reaches the DOM as `fill="undefined"`: the map comes out blank and
    nothing is reported. The error now lands on the line that built the scale,
    which is where the mistake is — usually a palette coming out of a `.filter()`
    or a `.slice()` with the wrong index.

---

## Part 7 — Zoom, color-by-region and municipality search

### Pan & zoom

`zoomable` enables wheel-zoom (anchored at the cursor) + drag-pan on `BrazilMap`/`BrazilStateMap`. Double-click resets; a **Reset** button appears while zoomed/panned.

```tsx
<BrazilStateMap uf="MG" zoomable />
```

### Color by region

`colorByRegion` tints each state by its macro-region (categorical), overriding `values`/`colorScale`. Pair it with a discrete legend via `regionLegendItems()`.

```tsx
import { BrazilMap, MapLegend, regionLegendItems } from "tempest-react-sdk/br";

<div>
  <BrazilMap colorByRegion showLabels={false} />
  <MapLegend title="Region" items={regionLegendItems()} />
</div>;
```

`REGION_COLORS` exposes the `region → color` map (swap for your brand palette).

### Municipality search (autocomplete)

`MunicipalitySearch` is an offline autocomplete (uses `searchMunicipalities`, debounced). Wire `onSelect` to a `BrazilStateMap`'s `selected` to highlight it on the map.

```tsx
import { useState } from "react";
import { MunicipalitySearch, BrazilStateMap, type UF } from "tempest-react-sdk/br";

export function SearchOnMap() {
  const [uf] = useState<UF>("SP");
  const [city, setCity] = useState<string | null>(null);
  return (
    <>
      <MunicipalitySearch uf={uf} label="Municipality" onSelect={(m) => setCity(m.name)} />
      <BrazilStateMap uf={uf} selected={city} zoomable />
    </>
  );
}
```

- `uf` restricts the search to one state; without it, it searches the whole country (the result shows the UF).
- `onSelect(m)` receives `{ id, name, uf, latitude, longitude }` — enough to also center/mark it.
- Keyboard matches `Combobox`: focus stays on the field, `↓`/`↑` move the active result (announced through `aria-activedescendant`), `Enter` picks it, `Esc` closes the list and `Tab` leaves the field, closing the list. Results are not in the `Tab` order.

---

## About the geometry

- Source: **IBGE** mesh (`/api/v3/malhas`, 2022 vintage), simplified with Douglas-Peucker (~2 km tolerance, capped at a twentieth of each ring's diagonal so a small municipality is not erased) and rounded to 3 decimals.
- Size: **~99 KB raw / ~31 KB gzip**, in a separate chunk loaded **lazily** by `BrazilMap`.
- Accuracy: adequate for a **clickable overview map**, **not** for precise geographic analysis or area computation.

!!! info "Municipality: use `BrazilStateMap`"
    `BrazilMap` draws **states**. For the **municipality** level, [`BrazilStateMap`](#part-4-state-submap-brazilstatemap) draws every municipality of a state — the municipal geometry (~2 MB total) is split per UF and loaded **lazily**, one chunk per state, so it never lands in a single bundle.

## Advanced geometry access

Need the GeoJSON for a custom render? Load it lazily:

```ts
import { loadBrUfGeoJson } from "tempest-react-sdk/br";

const collection = await loadBrUfGeoJson();
collection.features.length; // 27
```

---

## Recap

- **Data**: `listStates`, `getState`, `citiesByUf`, `statesByRegion`, `ufChoices`, `cityChoices`, `isValidUf`, `normalizeUf`, `isValidCity` — offline, mirroring the FastAPI SDK's `utils/locations`.
- **Selector**: `BrazilStateCitySelect` chains State → City.
- **National map**: `BrazilMap` renders the 27 UFs in SVG — clickable (`onSelect`), highlightable (`selected`) and choropleth (`values`). No external tiles; bundled, lazy geometry.
- **State submap**: `BrazilStateMap` draws every municipality of a UF — clickable, choropleth, per-state geometry loaded lazily. `loadStateMunicipalities(uf)` exposes the raw geometry.
- **Import** always from the `tempest-react-sdk/br` subpath.

## See also

- [Geolocation](./geo.md) — lat/lon capture, trajectory and tile-free `TrajectoryMap`
- [Forms BR](./forms-br.md) — CPF/CNPJ/CEP and `useViaCEP`
- [Components: Data entry](./components/inputs.md) — `Select`, `Combobox`
