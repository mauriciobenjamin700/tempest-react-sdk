# Data entry

Controls for collecting user data. They all forward refs to the native DOM
element (compatible with `react-hook-form`).

## What this category is

This page gathers the SDK's full set of **form controls** — from the plain
`Input` to specialized fields like `PinInput` (OTP), `PasswordInput` (with a
strength meter), `RangeSlider` (dual-thumb range) and `Dropzone` (drag-and-drop
file area). They all share the same
label/error/size API (see Conventions below) and forward their `ref`, so they
plug straight into `react-hook-form` with no extra wrappers.

**When to use:** whenever you need to collect a value from the user. Pick the
control by data type — short text (`Input`), long text (`Textarea`), one option
out of a few (`Radio`/`Select`), one option out of many with search
(`Combobox`), a boolean (`Switch`/`Checkbox`), a verification code (`PinInput`),
a number with increment (`StepperInput`), etc.

!!! tip "Start with the Conventions"
    Every field accepts `label`, `helperText`, `error`, `required` and `size`
    the same way. Learn those 5 props once and you know how to use any field on
    this page.

## Conventions

- `label` (string or node) — label above the field.
- `helperText` — auxiliary text below; replaced by `error` when it is set.
- `error` (string) — error message; adds `aria-invalid="true"` + a red border.
- `required` — adds `*` to the label and propagates `required` to the input.
- `size: "sm" | "md" | "lg"` — height/padding/font scale via density tokens.

## `Input`

<!-- gallery:form-fields -->
[![Form fields in the gallery](../assets/gallery/form-fields.webp)](../gallery.md)

*Section `form-fields` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

Single-line text.

```tsx
import { Input } from "tempest-react-sdk";
import { Search } from "lucide-react";

<Input label="Email" type="email" placeholder="user@example.com" required />;
<Input label="Search" leftIcon={<Search size={16} />} placeholder="keyword" />;
<Input label="Password" type="password" error="Minimum 8 characters" />;
```

| Prop               | Type                                            | Default |
| ------------------ | ----------------------------------------------- | ------- |
| `label`            | `string`                                        | —       |
| `helperText`       | `string`                                        | —       |
| `error`            | `string`                                        | —       |
| `leftIcon`         | `ReactNode`                                     | —       |
| `rightIcon`        | `ReactNode`                                     | —       |
| `size`             | `"sm" \| "md" \| "lg"`                          | `"md"`  |
| `wrapperClassName` | `string`                                        | —       |
| ...                | All `HTMLInputElement` attributes except `size` | —       |

## `Textarea`

Multi-line. Same API as `Input` (without `leftIcon`/`rightIcon`).

```tsx
import { Textarea } from "tempest-react-sdk";

export function Mensagem() {
    return <Textarea label="Message" rows={4} helperText="Up to 500 characters" />;
}
```

## `Select`

Native `<select>`. Accepts `options` (a list) or `<option>` children. Three variants: **`field`** (default — label, control, helper text and error slot), **`chip`** (the control alone, for a settings row) and **`bare`** (the mechanism without the look, for an app with its own visual identity).

```tsx
import { Select } from "tempest-react-sdk";

export function Estado() {
    return (
        <Select
            label="UF"
            options={[
                { value: "SP", label: "São Paulo" },
                { value: "RJ", label: "Rio de Janeiro" },
            ]}
        />
    );
}
```

| Prop         | Type                 | Default   |
| ------------ | -------------------- | --------- |
| `options`    | `SelectOption[]`     | —         |
| `label`      | `string`             | —         |
| `helperText` | `string`             | —         |
| `error`      | `string`             | —         |
| `variant`    | `"field" \| "chip" \| "bare"` | `"field"` |
| `caretIcon`  | `ReactNode`          | SDK chevron |
| `wrapperClassName` | `string`       | —         |
| `placeholder` | `string`            | —         |
| `clearable` | `boolean`             | `false`   |

### Placeholder and optional fields — `placeholder`, `clearable` {#select-placeholder}

`placeholder` is the text of the empty state (`""`). By default its entry is `disabled hidden`: it reads as "nothing chosen yet" and cannot be picked again — right for a required field. On an **optional** field, `clearable` keeps the entry selectable, so the person can go back to empty after picking something:

```tsx
import { useState } from "react";
import { Select, toOptions } from "tempest-react-sdk";

const ROOMS = { a: "Room A", b: "Room B" };

export function Appointment() {
    const [room, setRoom] = useState("a");
    return (
        <>
            <Select
                label="Room (optional)"
                placeholder="None"
                clearable
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                options={toOptions(ROOMS)}
            />
            <Select label="Room" placeholder="Select a room" options={toOptions(ROOMS)} required />
        </>
    );
}
```

- **`clearable`** puts a `""` entry with the `placeholder` text at the top of the list, enabled and visible.
- **Without `value` or `defaultValue`**, a `Select` with a `placeholder` starts empty, showing the placeholder.
- When the empty choice **has a name** in the domain — "Private pay", "No insurance" — it is a value, not a prompt: use a real option with `withEmptyOption(options, "Private pay")`.

!!! danger "Up to 0.92.0, `placeholder` without `value` showed the first option"
    HTML's selectedness algorithm skips the `disabled` entry and selects **the first enabled option**. Measured in Chromium (headless Playwright, `<select><option value="" disabled hidden>Selecione</option><option value="a">A</option>…`): `select.value === "a"` — and the same in jsdom. An uncontrolled `<Select label="UF" placeholder="Selecione" options={ufs} />` opened on "São Paulo", and the submit sent a value nobody chose. It now starts on `""`.

### The `chip` variant — settings rows

In a settings row — icon and label on the left, a compact control on the right — the full field stacks **two labelled fields inside one list item**. `variant="chip"` renders the control alone, sized to its content:

```tsx
import { ListTile, Select } from "tempest-react-sdk";

export function LanguageRow({ lang, setLang }: { lang: string; setLang: (v: string) => void }) {
    return (
        <ListTile
            leading={<span>🌐</span>}
            title="Idioma"
            trailing={
                <Select
                    variant="chip"
                    aria-label="Idioma"
                    value={lang}
                    onChange={(e) => setLang(e.target.value)}
                    options={[
                        { value: "pt", label: "Português" },
                        { value: "en", label: "English" },
                    ]}
                />
            }
        />
    );
}
```

!!! danger "`aria-label` is required on `chip` — and the type enforces it"
    The variant removes the only visible label the component had. The row's text (the `ListTile`'s `title`) names the row, not the `<select>` — there is no accessibility relationship between them — so without `aria-label` a screen reader announces a combobox with **no name**. `SelectChipProps` declares `"aria-label": string` as required, so forgetting it is a compile error rather than an audit finding.

!!! tip "This is why hand-rolling a `<select>` is not worth it"
    The way out apps took was a native `<select>` with `appearance: none`, just to keep the chip shape. That duplicates this component's markup and **loses with it** the token-driven focus ring, the disabled styling and the caret — all already solved here.

    The `field` variant is unchanged: `label`, `helperText` and `error` exist only there.

### Options from a map — `toOptions`, `withAllOption`, `withEmptyOption`

The pt-BR label of an API enum is nearly always a `value → label` map. `toOptions` turns that map into the list `Select`, `MultiSelect` and `Combobox` take, and two helpers prepend the entries a `<select>` cannot represent on its own:

```tsx
import { useState } from "react";
import { ALL_OPTION_VALUE, Select, toOptions, withAllOption, withEmptyOption } from "tempest-react-sdk";

const STATUS = { active: "Ativo", paused: "Pausado", archived: "Arquivado" };
const HUMOR = new Map([
    [5, "Ótimo"],
    [3, "Ok"],
    [1, "Ruim"],
]);

export function Filters() {
    const [status, setStatus] = useState(ALL_OPTION_VALUE);
    const [humor, setHumor] = useState("");
    const filter = status === ALL_OPTION_VALUE ? {} : { status };

    return (
        <>
            <Select
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={withAllOption(toOptions(STATUS))}
            />
            <Select
                label="Humor"
                value={humor}
                onChange={(e) => setHumor(e.target.value)}
                options={withEmptyOption(toOptions(HUMOR))}
            />
            <pre>{JSON.stringify(filter)}</pre>
        </>
    );
}
```

- **`withAllOption(options, label = "Todos")`** — the `"all"` ("no filter") entry. It has to be a real option, not the `placeholder`: a placeholder reads as "nothing chosen", and nobody can tell whether the column is filtered. Compare against `ALL_OPTION_VALUE`, not the string.
- **`withEmptyOption(options, label = "— Não definido —")`** — the `""` entry of a nullable field.
- Neither mutates the list it receives.
- **`useOptionLabels()`** — both labels (`{ all, empty }`) in the `I18nProvider`'s language: English with `en`/`en-*`, the catalog's `tempest.select.all`/`tempest.select.empty` keys, pt-BR with no provider. The functions run outside React and cannot see the provider, so the screen passes the label: `withAllOption(options, useOptionLabels().all)`. Full example in [i18n](../i18n.md#outside-a-component-select-and-the-auth-schemas).

!!! danger "Without an empty entry, saving the form writes a value nobody chose"
    Measured in jsdom (which implements HTML's selectedness algorithm): a controlled `<select>` with `value=""` and no empty option reads back as **the first option** (`select.value === "a"`). Opening an edit form and saving it writes that value. A nullable field uses `withEmptyOption` — or, when empty just means "not chosen", `placeholder` with [`clearable`](#select-placeholder).

!!! warning "An object reorders numeric keys — use a `Map` for a scale"
    `toOptions` always keeps a `Map`'s order, and an object's **except for integer keys**, which JavaScript enumerates first and ascending (`OrdinaryOwnPropertyKeys`). Measured in Node 24: `Object.keys({ 5: "Ótimo", 3: "Ok", 1: "Ruim" })` is `["1", "3", "5"]`. A mood scale is not ascending by accident — pass a `Map`.

    Every key becomes a **string** `value`, because a string is what `event.target.value` hands back: an option built from the number `0` comes back as `"0"`, and `===` would never match. That is why the list fits `SelectOption[]`, `MultiSelectOption[]` and `ComboboxOption[]`.

### The `bare` variant — the mechanism without the look

The hard parts of a custom select are `appearance: none` and a caret positioned over the control; the look (border, background, radius, shadow, height) is the easy part, and precisely the one an app with its own identity does not want. `variant="bare"` ships only the mechanism:

```tsx
import { Select, toOptions, withAllOption } from "tempest-react-sdk";

const STATUS = { active: "Ativo", paused: "Pausado" };

export function FilterBar() {
    return (
        <div style={{ display: "flex", gap: 12 }}>
            <Select
                variant="bare"
                aria-label="Status"
                wrapperClassName="brand-filter"
                options={withAllOption(toOptions(STATUS))}
            />
        </div>
    );
}
```

```css
.brand-filter {
    flex: 0 0 40%;
    height: 44px;
    padding: 0 4%;
    border-radius: 22px;
    background-color: #6d28d9;
    color: #fff;
}
```

- Renders **a single** shell element: `wrapper > select + caret`. The shell takes `wrapperClassName` and **is** the flex item — there is no other `div` between it and the bar, so `flex: 0 0 40%` still applies.
- Paints no border, background, radius, shadow or height. The `<select>` stretches to the shell's height.
- The `<select>` **inherits `background-color` and `color`** from the shell. The background is not cosmetic: the native menu paints each `<option>` from the `<select>`'s background, so a transparent control would hand the popup back to the system white.
- The focus ring (`--tempest-focus-ring-*`) is drawn on the shell, through `:focus-within`, and follows its radius.
- Like `chip`, there is no visible label: `aria-label` **or** `aria-labelledby` is required by the type.

!!! tip "The app's CSS does not capture the caret"
    Measured in Chrome: a screen rule `.fieldset svg { width: 18.4px; height: 100% }` (specificity 0-1-1) stretched the caret from 14 to 18.39 px. The caret slot now pins the `svg` with a 0-2-1 selector and `margin: 0`, so an app's element rule does not reach it.

### The caret — `caretIcon` and the density tokens

The caret is positioned and sized by two density tokens, read by both `Select` and `Combobox`:

| Density       | `--tempest-control-caret-offset` | `--tempest-control-caret-size` | `md` height |
| ------------- | -------------------------------- | ------------------------------ | ----------- |
| `compact`     | 10px                             | 12px                           | 34px        |
| `comfortable` | 12px                             | 14px                           | 40px        |
| `touch`       | 12px                             | 16px                           | 44px        |
| `spacious`    | 14px                             | 16px                           | 44px        |

Before, the caret sat 12 px from the edge at every density (measured in Chrome, while the control went from 34 to 44 px tall and its radius from 4 to 12 px). The lane the control's `padding` reserves for the caret is computed from the same tokens, so moving the caret moves the text's end with it. On `comfortable` the pixels are the old ones: 12 px offset and a 36 px lane on `field`, 10 px and 30 px on `chip`.

Moving the caret away from the edge is a token, at whatever scope you want:

```css
.my-form {
    --tempest-control-caret-offset: 18px;
}
```

And swapping the icon is a prop — the `svg` you pass is stretched to `--tempest-control-caret-size`, so the token, not the icon's `width`, decides its size at every density:

```tsx
import { ChevronsUpDown } from "lucide-react";
import { Select } from "tempest-react-sdk";

export function SortBy() {
    return (
        <Select
            label="Sort by"
            caretIcon={<ChevronsUpDown />}
            options={[
                { value: "recent", label: "Most recent" },
                { value: "name", label: "Name" },
            ]}
        />
    );
}
```

## `Combobox`

<!-- gallery:inputs-advanced -->
[![Toggle · Rating · Range · Combobox in the gallery](../assets/gallery/inputs-advanced.webp)](../gallery.md)

*Section `inputs-advanced` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** one option out of many (dozens+), where the user needs to type
to filter. For a few options use `Select`.

Select with search + filter. Keyboard nav (↑↓ Enter Esc).

The default search ignores case **and accents**: "sao" finds "São Paulo", "joao"
finds "João" and "Pará" finds "Para de Minas" — the same rule as `Command`,
`DataTable` and `useClientFilter`. Pass `filter` only when the criterion is something
else (matching on `value`, by prefix, by synonym).

```tsx
import { useState } from "react";
import { Combobox } from "tempest-react-sdk";

const CIDADES = [
    { value: "sp", label: "São Paulo" },
    { value: "rj", label: "Rio de Janeiro" },
    { value: "bh", label: "Belo Horizonte" },
];

export function Cidade() {
    const [city, setCity] = useState("sp");

    return (
        <Combobox
            label="City"
            options={CIDADES}
            value={city}
            onChange={setCity}
        />
    );
}
```

!!! info "The list opens in a portal"
    The list renders in `document.body`, at the field's width, and flips above it
    when there is no room below. That is why a `Combobox` in the last row of a
    `DataTable` — whose wrapper scrolls and clips what crosses its edge — shows the
    whole list. `portal={false}` brings back the in-flow list.

## `MultiSelect`

<!-- gallery:inputs-extra -->
[![Inputs avançados (Date · Pin · Slider) in the gallery](../assets/gallery/inputs-extra.webp)](../gallery.md)

*Section `inputs-extra` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** several options out of many, with search and removable chips.
For a single option use `Combobox`; for a few boolean options use `Checkbox`.

Filterable multi-select with removable chips; the default search ignores case and
accents, like `Combobox`'s ("sao" finds "São Paulo"). Keyboard nav (↑↓ moves, Enter
toggles, Esc closes, Backspace on an empty query removes the last chip).

```tsx
import { MultiSelect, type MultiSelectOption } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [sel, setSel] = useState<string[]>([]);
  const options: MultiSelectOption[] = [
    { value: "sp", label: "São Paulo" },
    { value: "rj", label: "Rio de Janeiro" },
  ];

  return <MultiSelect label="States" options={options} value={sel} onChange={setSel} />;
}
```

| Prop           | Type                                            | Default                       |
| -------------- | ----------------------------------------------- | ----------------------------- |
| `options`      | `MultiSelectOption[]`                           | — (required)                  |
| `value`        | `string[]`                                       | — (required, controlled)      |
| `onChange`     | `(value: string[]) => void`                      | — (required)                  |
| `label`        | `string`                                         | —                             |
| `placeholder`  | `string`                                         | `"Selecione"`                 |
| `helperText`   | `string`                                         | —                             |
| `error`        | `string`                                         | —                             |
| `disabled`     | `boolean`                                         | `false`                       |
| `maxItems`     | `number`                                          | —                             |
| `filter`       | `(option, query) => boolean`                     | case- and accent-insensitive  |
| `emptyMessage` | `string`                                          | `"Nenhuma opção encontrada"`  |
| `portal`       | `boolean` (list in `document.body`)              | `true`                        |
| `className`    | `string`                                         | —                             |

`MultiSelectOption` is `{ value: string; label: string; disabled?: boolean }`.

## `Checkbox`

<!-- gallery:form-primitives -->
[![Checkbox · Radio · Switch in the gallery](../assets/gallery/form-primitives.webp)](../gallery.md)

*Section `form-primitives` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

A single checkbox. Supports `indeterminate`.

```tsx
import { Checkbox } from "tempest-react-sdk";

export function Selecao({
    someSelected,
    allSelected,
}: {
    someSelected: boolean;
    allSelected: boolean;
}) {
    return (
        <>
            <Checkbox label="I accept the terms" />
            <Checkbox label="Select all" indeterminate={someSelected && !allSelected} />
        </>
    );
}
```

## `Radio` / `RadioGroup`

Standalone radio OR grouped with a single value.

```tsx
import { useState } from "react";
import { Radio, RadioGroup } from "tempest-react-sdk";

export function Plano() {
    const [plan, setPlan] = useState("free");

    return (
        <fieldset>
            <legend>Plan</legend>
            <RadioGroup value={plan} onChange={setPlan}>
                <Radio value="free" label="Free" />
                <Radio value="pro" label="Pro" />
                <Radio value="team" label="Team" />
            </RadioGroup>
        </fieldset>
    );
}
```

!!! note "`RadioGroup` has no `label` — the group heading is yours"
    The component is the state container (`value`, `onChange`, `name`) and
    renders no heading at all. A radio group with no label is announced by its
    options alone, and the screen reader never says *what* they are options
    for. Wrap it in a `<fieldset>` with a `<legend>`, as in the example — HTML
    already solves this, and no prop needs to exist for it.

## `Switch`

**When to use:** turn a preference on/off with immediate effect (e.g.
notifications). For an opt-in that only takes effect on form submit (e.g.
accepting terms), prefer `Checkbox`.

On/off toggle.

```tsx
import { useState } from "react";
import { Switch } from "tempest-react-sdk";

export function Emails() {
    const [subscribed, setSubscribed] = useState(false);

    return (
        <Switch
            label="Receive emails"
            checked={subscribed}
            onChange={(event) => setSubscribed(event.target.checked)}
        />
    );
}
```

!!! note "Switch vs Checkbox — not interchangeable"
    A `Switch` signals an action that happens **now**; a `Checkbox` signals a
    state that will be applied **later** (on submit). Swapping one for the other
    confuses the user about when the change takes effect.

## `ChipInput`

A list of chips with add-on-Enter + automatic dedup.

```tsx
import { useState } from "react";
import { ChipInput } from "tempest-react-sdk";

export function Tags() {
    const [tags, setTags] = useState<string[]>([]);

    return (
        <ChipInput label="Tags" value={tags} onChange={setTags} placeholder="type and press Enter" />
    );
}
```

## `SearchBar`

A search input with a clear button + optional debounce via `useDebounce`. By default the wrapper caps at `360px`; pass `fullWidth` to fill the container width.

```tsx
import { useState } from "react";
import { SearchBar } from "tempest-react-sdk";

export function Busca() {
    const [q, setQ] = useState("");

    return <SearchBar value={q} onChange={setQ} fullWidth placeholder="What are you looking for?" />;
}
```

## `DatePicker`

`<input type="date">` (or `time`, `datetime-local`, `month`) with label/error.

```tsx
import { useState } from "react";
import { DatePicker } from "tempest-react-sdk";

export function Datas() {
    const [date, setDate] = useState("2026-01-15");
    const [start, setStart] = useState("2026-01-15T09:00");

    return (
        <>
            <DatePicker
                label="Date"
                value={date}
                onChange={setDate}
                mode="date"
                min="2025-01-01"
            />
            <DatePicker
                label="Start"
                mode="datetime-local"
                value={start}
                onChange={setStart}
            />
        </>
    );
}
```

## `DateRangePicker`

**When to use:** selecting a date range (start + end) on a calendar. For a
single date use `Calendar`.

Range calendar: the first click sets `start`, the next sets `end` (auto-ordered
if it is earlier), a third click starts over; the hovered day previews the range.
Pure `Date` math, no dependencies.

```tsx
import { DateRangePicker, type DateRange } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return <DateRangePicker value={range} onChange={setRange} numberOfMonths={2} />;
}
```

| Prop             | Type                              | Default                  |
| ---------------- | --------------------------------- | ------------------------ |
| `value`          | `DateRange`                       | — (required, controlled) |
| `onChange`       | `(range: DateRange, detail: DateRangeChangeDetail) => void` | — (required) |
| `numberOfMonths` | `number`                          | `2`                      |
| `defaultMonth`   | `Date`                            | —                        |
| `minDate`        | `Date`                            | —                        |
| `maxDate`        | `Date`                            | —                        |
| `weekStartsOn`   | `0 \| 1`                          | `0`                      |
| `locale`         | `string` (BCP 47)                 | the `I18nProvider`'s, or `"pt-BR"` |
| `presets`        | `readonly DateRangePreset[]`      | —                        |
| `preset`         | `string \| null`                  | the last preset clicked  |
| `withTime`       | `boolean`                         | `false`                  |
| `className`      | `string`                          | —                        |

`DateRange` is `{ start: Date | null; end: Date | null }`. `DateRangeChangeDetail` is
`{ preset: string | null }` — the id of the preset that produced the range, or `null` when the
user picked days or changed a time.

### Relative ranges: `presets` and `RELATIVE_RANGE_PRESETS`

Monitoring and log screens filter by "last hour", "last 24 hours"… Instead of building a
`SegmentedControl` and computing `start`/`end` on every screen, pass `presets`. The SDK ships the
usual four in `RELATIVE_RANGE_PRESETS` (`1h`, `24h`, `7d`, `30d`), labelled through i18n
(`tempest.dateRange.lastHour`, `last24Hours`, `last7Days`, `last30Days`):

```tsx
import { DateRangePicker, RELATIVE_RANGE_PRESETS, type DateRange } from "tempest-react-sdk";
import { useState } from "react";

function LogFilter() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return (
    <DateRangePicker
      value={range}
      onChange={(next) => setRange(next)}
      presets={RELATIVE_RANGE_PRESETS}
      numberOfMonths={1}
    />
  );
}
```

The range is **computed on click**, not frozen: clicking "Last 24 hours" at 14:30 and again at
16:00 gives two different ranges. Every preset ends at the instant of the choice.

!!! info "Time zones and daylight saving"
    `1h` and `24h` are **durations**: they subtract milliseconds, so "last 24 hours" is 24 real
    hours even on a clock-change day. `7d` and `30d` are **calendar days** in the browser's time
    zone, like Grafana's `now-7d`: at 10:00, "last 7 days" starts at 10:00 seven days ago, even
    when that is 167 or 169 hours.

A custom preset is `{ id, label, range }`. `range` receives the instant of the choice:

```tsx
import { DateRangePicker, type DateRange, type DateRangePreset } from "tempest-react-sdk";
import { useState } from "react";

const TODAY: DateRangePreset = {
  id: "today",
  label: "Today",
  range: (now) => ({
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    end: now,
  }),
};

function Example() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return <DateRangePicker value={range} onChange={(next) => setRange(next)} presets={[TODAY]} />;
}
```

### The preset in the URL: `?range=24h`

Keeping the dates in the URL freezes the filter: a "last 24 hours" link opened tomorrow would
show yesterday. Keep the preset **id**, which `onChange` hands over as its second argument, and
recompute it on load with `resolveDateRangePreset`:

```tsx
import {
  DateRangePicker,
  RELATIVE_RANGE_PRESETS,
  resolveDateRangePreset,
  useUrlState,
  type DateRange,
} from "tempest-react-sdk";
import { useState } from "react";

function Logs() {
  const { state, set } = useUrlState({ range: "24h" });
  const [range, setRange] = useState<DateRange>(
    () =>
      resolveDateRangePreset(RELATIVE_RANGE_PRESETS, state.range) ?? { start: null, end: null },
  );

  return (
    <DateRangePicker
      value={range}
      onChange={(next, { preset }) => {
        setRange(next);
        set({ range: preset ?? "" });
      }}
      presets={RELATIVE_RANGE_PRESETS}
      preset={state.range || null}
    />
  );
}
```

`?range=24h` opens with the preset pressed (`aria-pressed`) and the dates recomputed at that
instant. An unknown id (`?range=abc`) returns `null`, so the screen opens on its default instead
of breaking. Picking days clears the preset (`detail.preset === null`).

??? note "Why `value` did not become `{ preset: "24h" }`"
    Issue #930 proposed putting the relative value in `value` itself. That would turn
    `value: DateRange` into a union and break every consumer that reads `value.start`. And
    `useUrlState` keeps only `string | number | boolean` per parameter — what goes in the URL is
    the id, not an object. So the value stays `{ start, end }` and the preset id comes alongside,
    in `onChange`.

### Time of day: `withTime`

`withTime` shows hour and minute for the start and the end. Hours come from `Intl` in the
component's `locale` — `13` in pt-BR, `1 PM` in en-US — instead of `<input type="time">`, which
formats in the **browser's** language. A day clicked as the start begins at 00:00 (or keeps the
time it had); the end finishes at 23:59:59.999. A time that puts the start after the end swaps
the ends.

```tsx
import { DateRangePicker, RELATIVE_RANGE_PRESETS, type DateRange } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return (
    <DateRangePicker
      value={range}
      onChange={(next) => setRange(next)}
      presets={RELATIVE_RANGE_PRESETS}
      withTime
      numberOfMonths={1}
    />
  );
}
```

!!! check "Recap"
    - `presets` + `RELATIVE_RANGE_PRESETS`: range computed on click.
    - The URL keeps the id (`detail.preset`); `resolveDateRangePreset` recomputes it on load.
    - `withTime`: hour and minute in the component's `locale`.

## `TimePicker`

<!-- gallery:material -->
[![Material (ListTile · FAB · Rail) in the gallery](../assets/gallery/material.webp)](../gallery.md)

*Section `material` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** pick a time in scrollable columns (Material "spinner" style) —
scheduling, reminders, service windows. For a plain native field, use
`DatePicker` with `mode="time"`.

Always emits a 24h `"HH:MM"` string via `onChange`, even with `use12Hours`
enabled. `minuteStep` controls the granularity of the minute column.

```tsx
import { useState } from "react";
import { TimePicker } from "tempest-react-sdk";

function ScheduleField() {
  const [t, setT] = useState("09:30");

  return (
    <TimePicker
      label="Time"
      value={t}
      onChange={setT}
      minuteStep={15}
      helperText="Select hour and minute"
    />
  );
}
```

| Prop         | Type                              | Default |
| ------------ | --------------------------------- | ------- |
| `value`      | `string` (24h `"HH:MM"`)          | —       |
| `onChange`   | `(value: string) => void`         | —       |
| `minuteStep` | `number` (granularity)            | `5`     |
| `use12Hours` | `boolean` (1–12 columns + AM/PM)  | `false` |
| `label`      | `string`                          | —       |
| `helperText` | `string`                          | —       |
| `disabled`   | `boolean`                         | `false` |

!!! note "Output is always 24h"
    Even with `use12Hours` (1–12 columns + AM/PM), `onChange` keeps emitting a 24h
    `"HH:MM"` — the 12h display is visual only. Store and send the 24h value
    directly.

## `FileUpload`

<!-- gallery:advanced -->
[![Stepper · Progress · VirtualList in the gallery](../assets/gallery/advanced.webp)](../gallery.md)

*Section `advanced` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

Drag-and-drop + click-to-upload + file list.

```tsx
import { useState } from "react";
import { FileUpload } from "tempest-react-sdk";

export function Anexos() {
    const [files, setFiles] = useState<File[]>([]);

    return (
        <FileUpload
            label="Attach"
            accept="image/*"
            multiple
            value={files}
            onChange={setFiles}
            maxSize={5 * 1024 * 1024}
        />
    );
}
```

### Opening the phone camera: `capture`

`capture` goes straight to the `<input type="file">` and, on a phone, skips the file picker
and opens the camera app: `"environment"` is the rear one, `"user"` the front one, `true`
lets the browser choose. You get focus, flash and the camera's full resolution without
asking for any permission — the system app takes the shot. The same prop exists on
[`Dropzone`](#dropzone).

```tsx
import { useState } from "react";
import { FileUpload } from "tempest-react-sdk";

export function DocumentPhoto() {
    const [files, setFiles] = useState<File[]>([]);

    return (
        <FileUpload
            label="Document photo"
            accept="image/*"
            capture="environment"
            value={files}
            onChange={setFiles}
            title="Tap to take a photo"
        />
    );
}
```

### File limit and local previews

Use `maxFiles` (plus `existingCount` for already-saved files) to reject surplus files
with reason `"count"` in `onReject` before upload, and `showPreviews` to show local
image thumbnails (`URL.createObjectURL`, revoked automatically on removal/unmount).

### Cumulative native HTML form picker: `FormFileInput`

In `<form encType="multipart/form-data">` flows (including without JavaScript),
reopening the camera on mobile replaces the previous selection on a single
`<input type="file">`. `FormFileInput` keeps **one `<input type="file" name={name}>`
per pick**, never disables filled inputs (so the browser submits them), adopts files
picked before hydration on mount, and syncs removals via `DataTransfer`.

```tsx
import { FormFileInput } from "tempest-react-sdk";

export function ProductPhotos() {
    return (
        <form method="post" encType="multipart/form-data">
            <FormFileInput
                name="photos"
                label="Photos"
                accept="image/*"
                maxFiles={6}
                existingCount={2}
                maxSize={5 * 1024 * 1024}
            />
        </form>
    );
}
```

!!! note "On desktop, `capture` does nothing"
    Desktop browsers ignore the attribute and open the usual file picker — the component
    keeps working, just without the camera shortcut. Pair it with `accept="image/*"` (or
    `video/*`): the attribute only means something for media. And expect **one photo per
    opening**, even with `multiple`; for more photos, the user taps again.

## `Slider`

**When to use:** picking a single value on a continuous range (volume,
brightness, etc.). For a two-value range use `RangeSlider`.

Single-thumb slider over a native `<input type="range">`.

```tsx
import { Slider } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [vol, setVol] = useState(30);

  return <Slider value={vol} onChange={setVol} label="Volume" formatValue={(v) => v + "%"} />;
}
```

| Prop          | Type                          | Default                  |
| ------------- | ----------------------------- | ------------------------ |
| `value`       | `number`                      | — (required, controlled) |
| `onChange`    | `(value: number) => void`     | — (required)             |
| `min`         | `number`                      | `0`                      |
| `max`         | `number`                      | `100`                    |
| `step`        | `number`                      | `1`                      |
| `label`       | `string`                      | —                        |
| `helperText`  | `string`                      | —                        |
| `disabled`    | `boolean`                     | `false`                  |
| `formatValue` | `(value: number) => string`   | —                        |
| `aria-label`  | `string`                      | —                        |
| `className`   | `string`                      | —                        |

!!! tip "Compact slider: an accessible name without the visible label"
    Passing `label` renders a block above the track (label + value). Where that
    block does not fit — a one-line footer, a table cell, a toolbar — use
    `aria-label` on its own:

    ```tsx
    <Slider value={gain} onChange={setGain} aria-label={`${name}'s volume`} />
    ```

    Without it **every** slider on the page announces itself as `"Slider"` and a
    screen reader cannot tell them apart. Precedence is
    `aria-label` → `label` → `"Slider"`, so passing only `label` behaves exactly
    as before. Wrapping the field in an outer `<label>` does **not** help: an
    explicit `aria-label` on the input wins the accessible-name precedence order.

## `Dropzone`

**When to use:** a lean drag-and-drop area when you only need to capture the
files (`onDrop`) and render the list/preview yourself. For a ready-made field
with a label, file list and form styling, use `FileUpload`.

A drag-and-drop area with a hidden file input — clickable and keyboard
focusable. It filters by `accept` and by `maxSize` before calling `onDrop`; rejected
files go to `onReject`, with the reason for each one.

!!! info "`accept` applies to drops and to the picker"
    The `<input>`'s `accept` attribute is only a hint to the file dialog: a drag
    never goes through it, and neither does the dialog's "All files" option. So
    `Dropzone` checks every file against `accept` — with the same rule as
    `FileUpload` (`.ext` by name, `type/*` by MIME prefix, anything else by exact
    MIME) — and a PDF dropped on an `accept="image/*"` area goes to `onReject` with
    reason `"type"`, never to `onDrop`. The type is checked before the size.

```tsx
import { useState } from "react";
import { Dropzone } from "tempest-react-sdk";

function Uploader() {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <>
      <Dropzone
        accept="image/*"
        multiple
        maxSize={5 * 1024 * 1024}
        onDrop={(accepted) => setFiles(accepted)}
        onReject={(_rejected, reasons) => {
          const wrongType = reasons.filter((r) => r.reason === "type").length;
          const tooLarge = reasons.filter((r) => r.reason === "size").length;
          alert(`${wrongType} of the wrong type, ${tooLarge} over 5 MB`);
        }}
      >
        Drag images here or click to select
      </Dropzone>
      <ul>
        {files.map((file) => (
          <li key={file.name}>{file.name}</li>
        ))}
      </ul>
    </>
  );
}
```

| Prop        | Type                      | Default        |
| ----------- | ------------------------- | -------------- |
| `onDrop`    | `(files: File[]) => void` | —              |
| `accept`    | `string` (checked on every file) | —              |
| `multiple`  | `boolean`                 | `true`         |
| `capture`   | `boolean \| "user" \| "environment"` | — ([opens the camera](#opening-the-phone-camera-capture)) |
| `maxSize`   | `number` (bytes)          | —              |
| `onReject`  | `(files: File[], rejections: DropzoneRejection[]) => void` | —              |
| `disabled`  | `boolean`                 | `false`        |
| `children`  | `ReactNode`               | default prompt |
| `className` | `string`                  | —              |

`DropzoneRejection` is `{ file: File; reason: "type" | "size" }`.

**A11y**: `role="button"` + `tabIndex` (Enter/Space open the picker);
`aria-disabled` when `disabled`.

## `RangeSlider`

Dual-thumb slider with a `low ≤ high` clamp.

```tsx
import { useState } from "react";
import { RangeSlider } from "tempest-react-sdk";

export function PriceRange() {
    const [range, setRange] = useState<[number, number]>([100, 800]);

    return (
        <RangeSlider
            label="Price range"
            min={0}
            max={1000}
            step={10}
            value={range}
            onChange={setRange}
            formatValue={([lo, hi]) => `R$ ${lo} – R$ ${hi}`}
        />
    );
}
```

It takes `aria-label` for the same reason `Slider` does. Each thumb keeps its own
name — `"Price range (mínimo)"` and `"Price range (máximo)"` — because someone
moving between the two needs to know which end they are on.

## `RatingStars`

A radio group of stars. Without `name`, it renders `<button role="radio">` controls;
with `name`, it renders native `<input type="radio">` elements inside a `<fieldset>`/`<legend>`
(direct `<form>`/SSR submission, `defaultValue`, `required`, and pure-CSS `:checked`/`:has()`
fill keeping DOM order `1..max` for native arrow-key navigation).

```tsx
import { useState } from "react";
import { RatingStars } from "tempest-react-sdk";

export function Avaliacao() {
    const [rating, setRating] = useState(4);

    return (
        <>
            <RatingStars value={rating} onChange={setRating} max={5} size="md" />
            <RatingStars value={4.5} readonly size="lg" />
            <form>
                <RatingStars name="rating" defaultValue={3} legend="Your rating" required />
            </form>
        </>
    );
}
```

## `PinInput`

**When to use:** short verification codes (OTP, 2FA, SMS/email confirmation).
For passwords use `PasswordInput`.

OTP / one-time-code with N cells. Paste, auto-advance, backspace flowback, arrow
nav.

!!! tip "Pasting the whole code works"
    The user can paste `123456` into any cell and `PinInput` distributes the
    digits automatically — set `type="numeric"` so the mobile keyboard opens in
    numeric mode.

```tsx
import { PinInput } from "tempest-react-sdk";

export function Codigos({ verify }: { verify: (code: string) => void }) {
    return (
        <>
            <PinInput length={6} type="numeric" onComplete={verify} />
            <PinInput length={4} type="alphanumeric" masked autoFocus />
        </>
    );
}
```

| Prop           | Type                          | Default        |
| -------------- | ----------------------------- | -------------- |
| `length`       | `number`                      | `6`            |
| `type`         | `"numeric" \| "alphanumeric"` | `"numeric"`    |
| `value`        | `string`                      | — (controlled) |
| `defaultValue` | `string`                      | `""`           |
| `onChange`     | `(value: string) => void`     | —              |
| `onComplete`   | `(value: string) => void`     | —              |
| `masked`       | `boolean`                     | `false`        |
| `size`         | `"sm" \| "md" \| "lg"`        | `"md"`         |
| `autoFocus`    | `boolean`                     | `false`        |

## `PasswordInput`

A `password`-type field with a visibility toggle + an optional strength meter (5
levels).

```tsx
import { PasswordInput } from "tempest-react-sdk";

export function Senha() {
    return <PasswordInput label="Password" autoComplete="new-password" showStrength />;
}
```

Exposed helper: `estimatePasswordStrength(value)` returns `0-4` (length, case
mix, digits, symbols).

!!! warning "Use the correct `autoComplete`"
    On signup screens use `autoComplete="new-password"`; on login use
    `autoComplete="current-password"`. The wrong value makes the browser's
    password manager suggest/save the password incorrectly.

!!! info "Safe defaults for mobile keyboards"
    `PasswordInput` keeps `type="password"` even when empty (it never switches to
    `type="text"` based on `value`) and applies `autoCapitalize="none"`,
    `autoCorrect="off"` and `spellCheck={false}` by default (before spreading the
    remaining props, so callers can override them). This stops iOS/Android keyboards
    from capitalizing the first character or autocorrecting the password as the user
    types.

| Prop             | Type                                      | Default                                                  |
| ---------------- | ----------------------------------------- | -------------------------------------------------------- |
| `showStrength`   | `boolean`                                 | `false`                                                  |
| `strength`       | `0 \| 1 \| 2 \| 3 \| 4` (manual override) | `estimatePasswordStrength(value)`                        |
| `strengthLabels` | `[string,string,string,string,string]`    | `["Muito fraca","Fraca","Razoável","Forte","Excelente"]` |
| `toggleLabels`   | `{ show, hide }`                          | `{ show: "Mostrar senha", hide: "Esconder senha" }`      |

## `StepperInput`

`+ / −` numeric stepper clamped to `min/max`. Pass `onStep={setQty}` to avoid losing
increments when rapid clicks land in the same React batch, and/or `name="quantity"` to
render `type="submit"` buttons carrying the clamped next value for `<form>` / SSR flows.

```tsx
import { useState } from "react";
import { StepperInput } from "tempest-react-sdk";

export function Quantidades() {
    const [qty, setQty] = useState(1);
    const [price, setPrice] = useState(50);

    return (
        <>
            <StepperInput value={qty} onStep={setQty} min={1} max={10} />
            <StepperInput
                value={price}
                onChange={setPrice}
                step={5}
                format={(value) => `R$ ${value}`}
            />
            <form>
                <StepperInput value={qty} name="quantity" min={1} max={10} />
            </form>
        </>
    );
}
```

## `Form` / `FormSection` / `FormRow` / `FormActions` / `FormField`

<!-- gallery:forms -->
[![Forms (zod) in the gallery](../assets/gallery/forms.webp)](../gallery.md)

*Section `forms` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

Layout wrappers for forms (`stack`/`inline`/`grid`) + RHF integration.

```tsx
import { Button, Form, FormActions, Input } from "tempest-react-sdk";

export function Cadastro() {
    return (
        <Form layout="grid" columns={2} gap={4}>
            <Input label="Name" />
            <Input label="Email" type="email" />
            <FormActions align="end">
                <Button type="submit">Save</Button>
            </FormActions>
        </Form>
    );
}
```

Full details in [../forms.md](../forms.md).

## `ImageCropper`

<!-- gallery:image-cropper -->
[![ImageCropper (recorte) in the gallery](../assets/gallery/image-cropper.webp)](../gallery.md)

*Section `image-cropper` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

> **When to use**: the natural partner of [`FileUpload`](#fileupload) — a profile photo, a document photo, a cover image. The app decides the output ratio; the user only chooses what lands inside it.

The frame stays **still** and the image pans and zooms behind it. That is the model an avatar flow wants: by construction there is no off-ratio crop.

```tsx
import { useRef, useState } from "react";
import { Button, FileUpload, ImageCropper, type ImageCropperHandle } from "tempest-react-sdk";

export function AvatarField({ onSave }: { onSave: (blob: Blob) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const cropper = useRef<ImageCropperHandle>(null);

  return (
    <>
      <FileUpload value={files} onChange={setFiles} accept="image/*" label="Photo" />
      {files[0] && (
        <>
          <ImageCropper
            ref={cropper}
            src={files[0]}
            aspect={1}
            shape="circle"
            maxSize={512}
            outputType="image/jpeg"
          />
          <Button
            onClick={async () => {
              const blob = await cropper.current?.crop();
              if (blob) onSave(blob);
            }}
          >
            Save
          </Button>
        </>
      )}
    </>
  );
}
```

| Prop            | Type                                            | Default             |
| --------------- | ----------------------------------------------- | ------------------- |
| `src`           | `File \| Blob \| string`                        | —                   |
| `aspect`        | `number` (`width / height`)                     | `1`                 |
| `maxZoom`       | `number`                                        | `4`                 |
| `maxSize`       | `number` (cap on the exported long edge, px)    | —                   |
| `outputType`    | `string`                                        | `"image/png"`       |
| `outputQuality` | `number` (`0`–`1`, lossy types)                 | `0.92`              |
| `shape`         | `"rect" \| "circle"`                            | `"rect"`            |
| `onCropChange`  | `({ zoom, offset }) => void`                    | —                   |
| `label`         | `string` (accessible name for the crop area)    | `"Área de recorte"` |
| `ref`           | `Ref<ImageCropperHandle>`                       | —                   |

The `ref` exposes `{ crop, reset }`. `crop()` resolves `Promise<Blob | null>`.

!!! tip "It exports the original pixels, not the preview"
    The crop is read from the image's **natural** size through a canvas. A 4000 px
    photo cropped in a 320 px preview exports at the source's resolution, not the
    preview's — the most common defect in a hand-rolled cropper.

    Use `maxSize` to cap it: a 12 MP photo cropped for a 96 px avatar is megabytes of
    waste.

!!! check "An empty edge can never happen"
    The image is always **clamped to cover the frame**, on pan and on zoom. That is the
    other classic defect: dragging or zooming out until the frame shows background, and
    the transparent (or black) band gets baked into the exported file. Here it is
    impossible by construction — including when zooming out, where an offset that was
    legal a moment ago stops being.

!!! info "Keyboard support of equal weight"
    The crop area is focusable. **Arrows** pan (with `Shift`, 4× the step), **`+`/`−`**
    zoom, **`0`** recentres. The mouse wheel zooms too. A cropper that only works by
    dragging excludes anyone navigating by keyboard.

!!! warning "`crop()` returns `null`, it does not throw"
    Before the image has loaded, or if the browser declines to encode, the result is
    `null`. A submit handler needs no `try/catch` — it needs to check the result.

!!! note "A `File`/`Blob` becomes an object URL, and it is revoked"
    Changing the photo or unmounting revokes the previous URL. Without that, every
    re-pick would leak the previous one for the lifetime of the document.

## `SignaturePad`

<!-- gallery:capture-media -->
[![SignaturePad · Lightbox · AvatarGroup in the gallery](../assets/gallery/capture-media.webp)](../gallery.md)

*Section `capture-media` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

> **When to use it**: capture a handwritten signature — a delivery receipt, a service order, a terms acceptance. In the field, on a phone, with a finger.

A canvas driven by `pointer` events (mouse, finger and stylus down the same path). Strokes are kept as **point lists** and the canvas is redrawn from them — that is what makes `undo` possible at all: a canvas holds pixels, not history, so dropping the last stroke means repainting the rest.

```tsx
import { encodeIdSegment, Button, SignaturePad, type SignaturePadHandle } from "tempest-react-sdk";
import { useRef, useState } from "react";

export function DeliverySignature({ deliveryId }: { deliveryId: string }) {
  const pad = useRef<SignaturePadHandle>(null);
  const [empty, setEmpty] = useState(true);

  async function submit() {
    const blob = await pad.current?.toBlob("image/png");
    if (!blob) return;
    const form = new FormData();
    form.append("signature", blob, `${deliveryId}.png`);
    await api.post(`/deliveries/${encodeIdSegment(deliveryId)}/signature`, form);
  }

  return (
    <>
      <SignaturePad
        label="Customer signature"
        width={360}
        height={180}
        onEmptyChange={setEmpty}
      />
      <Button disabled={empty} onClick={submit}>Confirm delivery</Button>
    </>
  );
}
```

| Prop            | Type                        | Default        | What it does                                                   |
| --------------- | --------------------------- | -------------- | -------------------------------------------------------------- |
| `width`         | `number`                    | `400`          | Surface width in CSS px.                                       |
| `height`        | `number`                    | `160`          | Surface height in CSS px.                                      |
| `penColor`      | `string`                    | computed color | Stroke color. The default follows `--tempest-text`.            |
| `penWidth`      | `number`                    | `2`            | Stroke width.                                                  |
| `disabled`      | `boolean`                   | `false`        | Blocks drawing and dims the surface.                           |
| `label`         | `string`                    | `"Assinatura"` | Accessible name of the canvas (`tempest.signaturePad.label`; "Signature" for `en`). |
| `onBegin`       | `() => void`                | —              | Called at the start of each stroke.                            |
| `onEnd`         | `(dataUrl: string) => void` | —              | Called at the end of each stroke, with the current image.      |
| `onEmptyChange` | `(isEmpty: boolean) => void`| —              | Called when emptiness changes — wire it to the submit button.   |
| `showActions`   | `boolean`                   | `true`         | Renders the Undo/Clear buttons.                                |
| `clearLabel`    | `string`                    | `"Limpar"`     | Clear button (`tempest.signaturePad.clear`).                   |
| `undoLabel`     | `string`                    | `"Desfazer"`   | Undo button (`tempest.signaturePad.undo`).                     |

**Imperative handle** (`ref`): `clear()`, `undo()`, `isEmpty()`, `toDataURL(type?, quality?)`, `toBlob(type?, quality?)`.

!!! tip "Upload `toBlob()`, not `toDataURL()`"
    A data URL is base64: ~33% more bytes, and it ends up as a string inside your JSON. `toBlob()` hands you binary ready for `FormData`.

!!! info "Sharpness on a high-density screen"
    The canvas backing store is scaled by `devicePixelRatio` and the context gets the matching `setTransform`. Without it the line comes out blurry on a phone — the classic 1x canvas defect.

!!! note "The ink follows the theme"
    The default reads the canvas' **computed** color, which the CSS binds to `--tempest-text`. A signature drawn in dark mode is light; in light mode, dark. Pass `penColor` only when you need fixed ink (pen blue, say).

## `PeriodPicker`

Compact civil-day (`YYYY-MM-DD`) period picker in an explicit IANA timezone —
complementary to [`DateRangePicker`](#daterangepicker) for admin reports synced with
URL state. Composes `SegmentedControl` presets with two `<Input type="date" />`
fields when `preset === "custom"` (leaving browser `max` unset so API validation can
highlight fields via `invalidField` / `invalidMessage`).

Also exports pure helpers `todayInTimezone`, `addCalendarDays`,
`resolveCalendarPreset`, `formatIsoDateRange`, and `CALENDAR_PERIOD_PRESETS`.

```tsx
import { useState } from "react";
import {
    CALENDAR_PERIOD_PRESETS,
    PeriodPicker,
    resolveCalendarPreset,
    todayInTimezone,
    type CalendarPeriodPresetId,
} from "tempest-react-sdk";

export function ReportPeriodFilter() {
    const today = todayInTimezone(new Date(), "America/Sao_Paulo");
    const [preset, setPreset] = useState<CalendarPeriodPresetId>("last_7_days");
    const [range, setRange] = useState(() => resolveCalendarPreset("last_7_days", today));

    return (
        <PeriodPicker
            preset={preset}
            start={range.start}
            end={range.end}
            timeZone="America/Sao_Paulo"
            presets={CALENDAR_PERIOD_PRESETS}
            onPreset={(next) => {
                setPreset(next);
                if (next !== "custom") setRange(resolveCalendarPreset(next, today));
            }}
            onCustomChange={setRange}
        />
    );
}
```

## `VariantPicker`

Multi-dimensional variant picker rendering colour swatches (detected strictly by
`color_hex`, never by attribute name) and pill buttons for other dimensions.
Unreachable options stay visible and `disabled` with an accessible reason, each
dimension repeats the active choice next to its name, and switching a dimension
prunes incompatible choices automatically.

Also exports `ColorSwatch`, `ValuePill`, `useVariantChoice`, and pure helpers
`getDimensions`, `findVariant`, `isReachable`, `isColorAttribute`, `combineValues`,
and `combinationKey`.

```tsx
import {
    useVariantChoice,
    VariantPicker,
    type ProductVariant,
    type VariantAttribute,
} from "tempest-react-sdk";

const attributes: VariantAttribute[] = [
    { id: 1, name: "Tone", values: [{ id: 10, label: "Dark blue", color_hex: "#1e3a8a" }] },
    { id: 2, name: "Size", values: [{ id: 20, label: "M" }] },
];
const variants: ProductVariant[] = [
    { id: 100, values: [{ attributeId: 1, valueId: 10 }, { attributeId: 2, valueId: 20 }] },
];

export function VariantSelection() {
    const state = useVariantChoice({ attributes, variants });
    return (
        <VariantPicker
            dimensions={state.dimensions}
            variants={variants}
            choice={state.choice}
            onToggle={state.toggle}
        />
    );
}
```

## A11y

- Always use `label` — screen readers announce the field.
- `error` adds `aria-invalid="true"` + describes it via `aria-describedby`.
- `required` propagates the native `required` attribute + a visual `*` indicator.
- `PinInput` cells expose individual `aria-label="Digit N"`.
- `PasswordInput.toggle` uses `aria-pressed` and a localized `aria-label`.

## Recap

- Pick the control by **data type** — don't force an `Input` where a `Select`,
  `Switch` or `PinInput` communicates intent better.
- Every field shares `label` / `helperText` / `error` / `required` / `size` and
  forwards its `ref` → they plug straight into `react-hook-form`.
- `error` replaces `helperText` and adds `aria-invalid` automatically — don't
  duplicate the message.

Related pages:

- [Form validation](../forms.md) — `validateForm`, `useZodForm`, BR masks,
  `useViaCEP` and the `<FormField>` wrapper.
- [Layout](./layout.md) — `Form`/`FormSection`/`FormRow`/`FormActions` to
  structure the fields.
- [Actions](./actions.md) — `Button` for the form submit.
- [Status & feedback](./feedback.md) — `Alert`/`Toast` to confirm submit success
  or error.
