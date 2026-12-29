# Status & feedback

Signaling state, success, error, activity. Spinners, skeletons, alerts, KPIs.

## What this category is

Components that **communicate state** to the user — what happened, what's
happening, and what isn't there. They group by intent:

- **Messages** (success/error/warning): `Alert` (inline), `Banner` (top of
  page), `Toast` (transient) — three scopes of the same concept.
- **Status labels**: `Badge` (fixed status), `Tag` (removable chip), `Stat`
  (KPI).
- **Activity/loading**: `Spinner`, `Progress`, `Skeleton`, `NProgressBar` (fixed
  top bar).
- **Empty/error screen states**: `EmptyState`, `ErrorState`, `PermissionPage` (browser permission).
- **Before the browser's prompt**: `PermissionPrompt`, a sheet or a dialog that explains the
  request in the middle of a flow.

**When to use:** whenever the user needs to know the outcome of an action or the
state of some data. The golden rule: **never leave an async action without
feedback** — show `Spinner`/`Skeleton` during, `Toast`/`Alert` on completion.

!!! tip "Alert vs Banner vs Toast — pick by scope"
    `Alert` is inline and stays until the user resolves the context. `Banner` is
    persistent at the top and applies to the whole page/app. `Toast` is
    transient and dismisses itself. Use `Toast` for quick confirmations, `Alert`
    for errors tied to a field/section, `Banner` for global notices
    (maintenance, expiration).

## `Alert`

<!-- gallery:feedback-extra -->
[![Alert · Timeline · BottomSheet in the gallery](../assets/gallery/feedback-extra.webp)](../gallery.md)

*Section `feedback-extra` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** a message tied to a specific context on the screen (form error,
result of an operation in a section). Visible until the condition changes.

An inline banner. Different from `Banner` (top-of-page) and `Toast` (transient).

```tsx
import { useState } from "react";
import { Alert } from "tempest-react-sdk";
import { AlertCircle } from "lucide-react";

export function Avisos() {
    const [open, setOpen] = useState(true);

    return (
        <>
            <Alert variant="success" appearance="soft" title="Saved">
                Your changes were applied successfully.
            </Alert>

            {open && (
                <Alert
                    variant="danger"
                    appearance="outline"
                    icon={<AlertCircle size={16} />}
                    onClose={() => setOpen(false)}
                >
                    Could not process the payment.
                </Alert>
            )}
        </>
    );
}
```

| Prop          | Type                                                        | Default  |
| ------------- | ----------------------------------------------------------- | -------- |
| `variant`     | `"neutral" \| "info" \| "success" \| "warning" \| "danger"` | `"info"` |
| `appearance`  | `"soft" \| "solid" \| "outline"`                            | `"soft"` |
| `title`       | `ReactNode`                                                 | —        |
| `icon`        | `ReactNode`                                                 | —        |
| `description` | `ReactNode`                                                 | —        |
| `onClose`     | `() => void` (renders the close button)                     | —        |
| `closeLabel`  | `string`                                                    | —        |

**A11y**: `role="status"` for info/success, `role="alert"` for warning/danger.

## `Banner`

<!-- gallery:data-display -->
[![Stat · Tag · Money · Banner in the gallery](../assets/gallery/data-display.webp)](../gallery.md)

*Section `data-display` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

Persistent, top-of-page. Use it for environment indicators, maintenance,
expiration.

```tsx
import { useState } from "react";
import { Banner, Button } from "tempest-react-sdk";

export function AvisoDeAssinatura() {
    const [open, setOpen] = useState(true);
    if (!open) return null;

    return (
        <Banner
            variant="warning"
            dismissible
            onDismiss={() => setOpen(false)}
            action={<Button size="sm">Renew</Button>}
        >
            Your subscription expires in 3 days.
        </Banner>
    );
}
```

Same variants as Alert.

## `Badge`

<!-- gallery:feedback -->
[![Badges · Cards · Skeleton in the gallery](../assets/gallery/feedback.webp)](../gallery.md)

*Section `feedback` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** a short, read-only status label next to an item (order status,
count). For a chip the user removes, use `Tag`.

Status pill — not removable.

```tsx
import { Badge } from "tempest-react-sdk";

export function Selos() {
    return (
        <>
            <Badge>Default</Badge>
            <Badge variant="success">Paid</Badge>
            <Badge variant="danger" appearance="solid">
                Overdue
            </Badge>
            <Badge variant="warning" appearance="outline" shape="square">
                Pending
            </Badge>
            <Badge variant="info" dot>
                3
            </Badge>
        </>
    );
}
```

| Prop         | Type                                                                     | Default     |
| ------------ | ------------------------------------------------------------------------ | ----------- |
| `variant`    | `"neutral" \| "primary" \| "success" \| "warning" \| "danger" \| "info"` | `"neutral"` |
| `appearance` | `"soft" \| "solid" \| "outline"`                                         | `"soft"`    |
| `shape`      | `"pill" \| "square"`                                                     | `"pill"`    |
| `size`       | `"sm" \| "md" \| "lg"`                                                   | `"md"`      |
| `dot`        | `boolean` (status indicator + number)                                    | `false`     |

## `Tag`

A removable chip. Use it for filter tokens, applied filters, selected entities.

```tsx
import { Tag } from "tempest-react-sdk";

export function Filtros({ removeFilter }: { removeFilter: (key: string) => void }) {
    return (
        <>
            <Tag onRemove={() => removeFilter("sp")} variant="primary">
                São Paulo
            </Tag>
            <Tag size="sm">In stock</Tag>
        </>
    );
}
```

| Prop          | Type                                                                     | Default     |
| ------------- | ------------------------------------------------------------------------ | ----------- |
| `variant`     | `"neutral" \| "primary" \| "success" \| "warning" \| "danger" \| "info"` | `"neutral"` |
| `size`        | `"sm" \| "md" \| "lg"`                                                   | `"md"`      |
| `onRemove`    | `() => void`                                                             | —           |
| `removeLabel` | `string` (a11y)                                                          | `"Remover"` |

## `Stat`

**When to use:** highlight a single metric with its delta (revenue, sessions,
NPS) on dashboards. For several KPIs side by side, combine with `Grid`.

A KPI card for dashboards.

```tsx
import { Stat } from "tempest-react-sdk";
import { TrendingUp } from "lucide-react";

export function Metricas() {
    return (
        <>
            <Stat
                label="Revenue"
                value="R$ 12.345"
                delta="+12,4%"
                hint="vs. previous month"
                icon={<TrendingUp size={16} />}
            />
            <Stat label="Sessions" value="1.2k" delta="-3%" hint="last 7 days" />
            <Stat label="NPS" value="78" delta="0" trend="flat" />
        </>
    );
}
```

| Prop    | Type                       | Default                                   |
| ------- | -------------------------- | ----------------------------------------- |
| `label` | `ReactNode`                | —                                         |
| `value` | `ReactNode`                | —                                         |
| `delta` | `ReactNode`                | —                                         |
| `trend` | `"up" \| "down" \| "flat"` | inferred from `+`/`-` in the delta string |
| `higherIsBetter` | `boolean`         | `true`                                    |
| `hint`  | `ReactNode`                | —                                         |
| `icon`  | `ReactNode`                | —                                         |

### Polarity: when going up is bad

The delta's color says **good** or **bad**, not "up" or "down". By default a rise
is green and a fall is red. On a metric where growth is the problem — no-show
rate, churn, response time, open tickets — pass `higherIsBetter={false}`: the rise
turns red and the fall green. The direction is untouched; `trend` and the delta
text still say which way the number moved.

```tsx
import { Stat } from "tempest-react-sdk";

export function NoShowRate() {
    return (
        <Stat
            label="No-shows"
            value="7.5%"
            delta="+1.2 pp"
            higherIsBetter={false}
            hint="vs. last week"
        />
    );
}
```

### `ComparisonStat`

Comparative layer over `Stat` and `Badge` for report cards: declarative unit
formatting (`count`, `currency_brl`, `percent`, `ratio`), strict `null` handling
as `"no data"` (hiding `delta` and `Previous:`), point-in-time snapshots
(`isSnapshot` shows a `"now"` badge), and an optional provenance badge (`source`).
Also exports pure helpers `formatMetricValue`, `formatSignedPercent` and
`trendFromChange`.

```tsx
import { ComparisonStat } from "tempest-react-sdk";

export function EngagementMetrics() {
    return (
        <>
            <ComparisonStat
                label="Retention"
                value={0.42}
                unit="ratio"
                previous={0.35}
                changePercent={20}
                source={{ label: "DB", description: "Daily rollup", variant: "info" }}
            />
            <ComparisonStat label="Active subscribers" value={320} unit="count" isSnapshot />
            <ComparisonStat label="Conversion" value={null} unit="percent" changePercent={10} />
        </>
    );
}
```

The delta exposes `data-trend` (`up`/`down`/`flat`) and `data-tone`
(`positive`/`negative`/`neutral`), for a test or an app style that should not
depend on a hashed class.

## `Progress`

<!-- gallery:advanced -->
[![Stepper · Progress · VirtualList in the gallery](../assets/gallery/advanced.webp)](../gallery.md)

*Section `advanced` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

Progress bar.

```tsx
import { Progress } from "tempest-react-sdk";

export function Barras({ uploadProgress }: { uploadProgress: number }) {
    return (
        <>
            <Progress value={uploadProgress} max={100} variant="primary" />
            <Progress value={100} variant="success" />
            <Progress indeterminate variant="primary" />
        </>
    );
}
```

| Prop            | Type                                 | Default     |
| --------------- | ------------------------------------ | ----------- |
| `value`         | `number`                             | —           |
| `max`           | `number`                             | `100`       |
| `variant`       | `"primary" \| "success" \| "danger"` | `"primary"` |
| `indeterminate` | `boolean`                            | `false`     |

**A11y**: the bar is `role="progressbar"`, named by `aria-labelledby`, then `aria-label`, then
`label`, and, with none of them, by the localized `tempest.progress.label` ("Progress"). Pass `label`
or `aria-label` when the generic name does not say what is progressing.

## `NProgress`

**When to use:** a fixed top loading bar for transitions with no exact position —
route navigation, background requests. For deterministic upload progress, prefer
`Progress`.

An imperative controller (`nprogress`) + the visual bar (`<NProgressBar>`). Mount
the bar once near the app root and drive the controller from anywhere (router
transitions, fetch interceptors).

```tsx
import { Button, NProgressBar, nprogress } from "tempest-react-sdk";

async function loadPage(): Promise<void> {
    nprogress.start();
    try {
        await fetch("/api/data");
    } finally {
        nprogress.done();
    }
}

export function Raiz() {
    return (
        <>
            <NProgressBar color="var(--tempest-primary)" height={3} />
            <Button onClick={loadPage}>Load</Button>
        </>
    );
}
```

| `nprogress` | Signature                   | What it does                                    |
| ----------- | --------------------------- | ----------------------------------------------- |
| `start`     | `() => void`                | Shows the bar and starts trickling toward ~0.9. |
| `done`      | `() => void`                | Completes to `1` and hides the bar shortly after. |
| `set`       | `(n: number) => void`       | Sets progress explicitly (clamped `0..1`).      |
| `inc`       | `(amount?: number) => void` | Increments progress by `amount`.                |

| Prop (`NProgressBar`) | Type     | Default                  |
| --------------------- | -------- | ------------------------ |
| `color`               | `string` | `var(--tempest-primary)` |
| `height`              | `number` | `3`                      |
| `className`           | `string` | —                        |

!!! tip "Great with router navigation"
    Call `nprogress.start()` when a transition begins and `nprogress.done()` when
    the route mounts. `nprogress` is a module-level singleton — no provider or
    props drilling needed.

**A11y**: the bar uses `role="progressbar"` with `aria-valuenow` reflecting the
percentage.

## `Spinner`

A generic loader.

```tsx
import { Spinner } from "tempest-react-sdk";

export function Carregando() {
    return (
        <>
            <Spinner />
            <Spinner size="lg" />
            <Spinner size="lg" caption="Loading…" />
            <Spinner overlay caption="Loading…" />
        </>
    );
}
```

| Prop      | Type                                   | Default        | Description                                                  |
| --------- | -------------------------------------- | -------------- | ------------------------------------------------------------ |
| `size`    | `"xs" \| "sm" \| "md" \| "lg" \| "xl"` | `"md"`         | Indicator size.                                              |
| `label`   | `string`                               | `"Carregando"` | Accessible label (screen readers).                           |
| `caption` | `ReactNode`                            | —              | **Visible** text under the spinner.                          |
| `overlay` | `boolean`                              | `false`        | Centers inside a full-area container (`position: absolute`). |

!!! note "Back-compat"
    `<Spinner />` with no `caption`/`overlay` stays a single `<span role="status">` — existing usage is unchanged.

!!! warning "`overlay` positions against the nearest positioned ancestor"
    `overlay` applies `position: absolute; inset: 0`, so it covers the first
    ancestor whose `position` is not `static`. If nothing above it is positioned,
    the spinner escapes to the topmost positioned container — in practice, the
    whole page. Give `position: relative` to the block that should be covered.

## `Skeleton`

**When to use:** loading content whose **shape** is already known (cards, table
rows, avatar). It reduces layout shift. For shapeless loading (a button
processing), use `Spinner`.

A placeholder with shimmer while data loads.

!!! tip "Skeleton mirrors the final layout"
    Give the skeleton the same dimensions/proportions as the real content — that
    is what eliminates layout shift when the data arrives. Skeletons that are too
    generic (a single block) confuse more than they help.

```tsx
import { Skeleton, Stack } from "tempest-react-sdk";

export function Esqueleto({ loading }: { loading: boolean }) {
    if (loading) {
        return (
            <Stack gap={2}>
                <Skeleton variant="text" width="60%" />
                <Skeleton variant="text" width="40%" />
                <Skeleton variant="rect" height={120} />
                <Skeleton variant="circle" width={40} height={40} />
            </Stack>
        );
    }
    return <p>Loaded content</p>;
}
```

| Prop      | Type                           | Default  |
| --------- | ------------------------------ | -------- |
| `variant` | `"rect" \| "text" \| "circle"` | `"rect"` |
| `width`   | `number \| string`             | `"100%"` |
| `height`  | `number \| string`             | —        |

!!! tip "The skeleton has to have the shape of the real content"
    The value of `Skeleton` is not the animation, it is the **reserved space**: if
    the ghost lines are close to the width and height of what lands there, the
    text does not jump when the data arrives. A generic 200px block that becomes a
    340px card trades a spinner for a layout shift — the very problem the skeleton
    existed to solve.

## `RefreshIndicator`

<!-- gallery:material -->
[![Material (ListTile · FAB · Rail) in the gallery](../assets/gallery/material.webp)](../gallery.md)

*Section `material` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** give the user a **pull-to-refresh** gesture on scrollable
mobile lists/screens (touch) — feeds, inboxes, dashboards. It wraps the
scrollable content and fires `onRefresh` when the user pulls past the threshold
and releases.

It is a **touch** gesture — there's no mouse equivalent. The SDK `Spinner` shows
while pulling and during the refresh.

```tsx
import { RefreshIndicator } from "tempest-react-sdk";

interface FeedItem {
    id: string;
    title: string;
}

export function Feed({ items, refetch }: { items: FeedItem[]; refetch: () => Promise<void> }) {
    return (
        <RefreshIndicator onRefresh={refetch}>
            <ul>
                {items.map((item) => (
                    <li key={item.id}>{item.title}</li>
                ))}
            </ul>
        </RefreshIndicator>
    );
}
```

| Prop        | Type                          | Default |
| ----------- | ----------------------------- | ------- |
| `onRefresh` | `() => void \| Promise<void>` | —       |
| `children`  | `ReactNode` (scrollable area) | —       |
| `threshold` | `number` (px before firing)   | `80`    |
| `disabled`  | `boolean`                     | `false` |

!!! note "Touch-only gesture"
    `RefreshIndicator` listens for touch drags that start with the container
    scrolled to the top — it doesn't respond to the mouse. On desktop, offer an
    explicit "Refresh" button as a fallback.

## `Toast`

**When to use:** a transient confirmation of an action that already finished
("Saved", "Item removed") — it needs no attention and dismisses itself. For
errors the user must resolve, prefer `Alert`/`Banner` (which stay).

Transient notifications. Set up via `ToastProvider` + use via `useToast()`.

!!! check "A toast with no text is not shown"
    `toast.error("")` — no `title`, no text and no `icon` — shows nothing (#895). That is what `toast.error(describeApiError(error, …))` passes for an abort, since the funnel returns `""` for one; before, an empty red box with only a close button appeared.

!!! warning "Toast is not for critical errors"
    Toasts disappear in a few seconds — if the user must **act** on the message
    (fix a field, retry), it has to persist. Use `Toast` only for dismissible
    feedback; actionable errors go in `Alert`/`ErrorState`.

```tsx
import { ToastProvider, useToast } from "tempest-react-sdk";

function Salvar() {
    const toast = useToast();

    return (
        <button
            onClick={() => {
                toast.success("Saved");
                toast.error("Could not process the payment.", { duration: 8000 });
                toast.show({
                    title: "Sync",
                    description: "In progress…",
                    variant: "info",
                });
            }}
        >
            Save
        </button>
    );
}

export function App() {
    return (
        <ToastProvider position="top-right" defaultDuration={4000}>
            <Salvar />
        </ToastProvider>
    );
}
```

| `ToastApi` | Signature                                        |
| ---------- | ------------------------------------------------ |
| `show`     | `(options: ToastOptions) => string` (returns id) |
| `success`  | `(description, options?) => string`              |
| `error`    | `(description, options?) => string`              |
| `warning`  | `(description, options?) => string`              |
| `info`     | `(description, options?) => string`              |
| `dismiss`  | `(id: string) => void`                           |

`ToastProvider.position`: `"top-right"` (default), `"top-left"`, `"top-center"`,
`"bottom-right"`, `"bottom-left"`, `"bottom-center"`.

**Safe-area aware**.

### Icon and alignment

`ToastOptions.icon` takes any `ReactNode` — usually an app asset — and renders it
in its own column to the left of the text. An `<img>` or `<svg>` inside it is
capped at 32px without being distorted, at any depth. A node that renders
nothing (`null`, `false`, `[]`, an empty fragment) counts as no icon.

```tsx
import { ToastProvider, useToast } from "tempest-react-sdk";

function Achievement() {
    const toast = useToast();

    return (
        <button
            onClick={() =>
                toast.show({
                    icon: <img src={"/assets/invict.svg"} alt="" />,
                    title: "Undefeated title unlocked!",
                    variant: "success",
                    duration: 4000,
                    align: "center",
                })
            }
        >
            Unlock
        </button>
    );
}

export function App() {
    return (
        <ToastProvider>
            <Achievement />
        </ToastProvider>
    );
}
```

| Option      | Type                    | Default   | What it does                                                                 |
| ----------- | ----------------------- | --------- | ---------------------------------------------------------------------------- |
| `icon`      | `ReactNode`             | —         | Slot to the left of the text, for an icon. `inert`; decorative (`aria-hidden`) without `iconLabel`. |
| `iconLabel` | `string`                | —         | Accessible name for the icon: the slot becomes `role="img"` and is announced with the toast. |
| `align`     | `"start" \| "center"`   | `"start"` | Alignment of the title and description.                                      |

The icon is **decorative by default** because it almost always repeats the title
("Undefeated title unlocked!" beside the medal). Otherwise an unlabelled image
inside the `aria-live` region would be read as "image" or by its file name. When
the icon carries information the text does not, pass `iconLabel` — no need to
touch the asset's `alt`.

The slot is for an **icon, not a control**: the wrapper is `inert`, so a button
or link placed there gets neither focus nor clicks. An action on the notification
lives outside the toast — if the user must act, use `Alert`.

!!! note "Why the text is not centred by default"
    A toast reads as a sentence beside a close button, and it is usually stacked
    with others. Left-aligned, the text shares one edge with the icon and with the
    neighbouring toasts, and a two-line description stays scannable — centred,
    every line starts somewhere else. `align: "center"` is for the short,
    celebratory one-line toast, like the one in the example.

`variant`, `duration` and the queue do not change with an icon: the coloured
border still marks the variant, and a toast without an icon keeps exactly the
previous layout.

!!! danger "`useToast` only exists under a `<ToastProvider>`"
    Outside one the hook **throws** `useToast must be used inside a
    <ToastProvider>`. The provider belongs at the app root, above the router — if
    it sits inside a route, any toast fired from outside that route takes the
    screen down instead of showing up.

## `EmptyState`

<!-- gallery:table -->
[![Table & Pagination in the gallery](../assets/gallery/table.webp)](../gallery.md)

*Section `table` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** a list/collection returned **zero items successfully** (no
orders yet, search with no results). Always offer a way out (create the first
item, clear filters). Don't confuse it with an error — for a failure use
`ErrorState`.

A centered "nothing here".

```tsx
import { Button, EmptyState } from "tempest-react-sdk";
import { Inbox, Plus } from "lucide-react";

export function SemPedidos() {
    return (
        <EmptyState
            icon={<Inbox size={32} />}
            title="No orders yet"
            description="When your customers place orders, they show up here."
            action={<Button leftIcon={<Plus size={16} />}>New order</Button>}
        />
    );
}
```

!!! tip "An empty state is not an error state"
    `EmptyState` is for "the query worked and there is nothing" — the suggested
    action creates the first record. `ErrorState` is for "the query failed", and
    the action is **try again**. Swapping one for the other makes the user create
    a duplicate order when what actually broke was the network.

## `ErrorState`

**When to use:** an operation **failed** (a request errored, an exception) and
the user can retry. Unlike `EmptyState`, which represents success with no data.

A failure with a retry button.

```tsx
import { ErrorState } from "tempest-react-sdk";

export function FalhaAoCarregar({
    error,
    refetch,
}: {
    error: unknown;
    refetch: () => void;
}) {
    return (
        <ErrorState
            title="Could not load"
            description={String(error)}
            onRetry={refetch}
        />
    );
}
```

Without `title`, `description` or `retryLabel`, the defaults come from
[i18n](../i18n.md#component-default-texts) (`tempest.errorState.*`): English
under an `en` locale, pt-BR with no provider. `description={null}` drops the
description.

Pass the error as `error` when it comes from a request: for an abort — `AbortError`,
`SessionSupersededError`, `ResumableUploadSupersededError` — `ErrorState` renders
**nothing** (#895). The person called it off, or the request belonged to a session
that already ended; "Something went wrong" would be about nothing they did. The text
still comes from `title`/`description`; `error` only decides whether there is a
failure. See [HTTP → An abort is not an error](../http.md#an-abort-is-not-an-error-isabortlikeerror).

```tsx
import { useQuery } from "@tanstack/react-query";
import { ErrorState, useDescribeApiError } from "tempest-react-sdk";

export function Orders({ load }: { load: () => Promise<string[]> }) {
    const describe = useDescribeApiError();
    const orders = useQuery({ queryKey: ["orders"], queryFn: load });
    if (orders.isError) {
        return (
            <ErrorState
                error={orders.error}
                description={describe(orders.error, "Could not load the orders.")}
                onRetry={() => void orders.refetch()}
            />
        );
    }
    return <p>{orders.data?.length ?? 0} orders</p>;
}
```

## `PermissionPage`

<!-- gallery:device-capture -->
[![Captura de dispositivo in the gallery](../assets/gallery/device-capture.webp)](../gallery.md)

*Section `device-capture` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** the screen depends on the camera, microphone, location or
notifications and has to explain why before asking — and say what to do once the
person blocked it. With the permission granted it renders `children`; until then it
takes their place.

```tsx
import { PermissionPage } from "tempest-react-sdk";

export function ScanTicket() {
    return (
        <PermissionPage
            permission="camera"
            rationale="We need the camera to read your ticket's QR code."
            onGranted={() => console.info("camera allowed")}
        >
            <p>Point the camera at the QR code.</p>
        </PermissionPage>
    );
}
```

One screen per status, read from the Permissions API **without** firing the prompt:

| Status | What shows |
| --- | --- |
| loading | `Spinner` — no `children` before the first read |
| `prompt` | title, rationale and the **Allow** button (the real request: `getUserMedia`, `getCurrentPosition` or `Notification.requestPermission`) |
| `unknown` | same as `prompt`: without the Permissions API, asking is the only way to find out |
| `granted` | `children`; `onGranted` fires once per transition |
| `denied` | the rationale, the steps to unblock **in this browser** and **Check again** |
| unsupported | why not (no HTTPS for the camera; notifications on iPhone outside the installed app), no button |
| error | camera missing or in use: error text and **Try again** |

The prompt only opens from the button, never on mount: asking before the person
knows why is the surest way to earn a permanent block. Camera and microphone open
the stream and **stop its tracks at once** — the camera light goes off, and your
component opens its own stream when it mounts.

`denied` is sticky: the browser will not ask again, and a page cannot open the site
settings. So the screen shows the steps for the family detected from the user agent
(`chromium`, `firefox`, `safari`, `ios`, `other`; force one with `browser` or replace
the whole list with `instructions`). It reopens by itself once the person allows it:
it listens to the permission's `change` event and re-reads when the tab becomes
visible again — Safari accepts `onchange` but never fires it (WebKit 259432).

Props with the same name in the native SDK (`tempest-react-native-sdk`):
`permission`, `children`, `onGranted`, `title`, `rationale`, `icon`, `allowLabel`,
`errorTitle`, `errorDescription`, `retryLabel`. What differs on the Web:

- `permission` takes `"geolocation"` (the Web name) and `"location"` (the native
  one) — both ask for the same thing.
- Instead of `settingsLabel` (which opens the system settings on native) there is
  `recheckLabel`, because no page can open the browser's settings.
- `style` is `CSSProperties`; there are also `className`, `instructions` and `browser`.

The default texts come from [i18n](../i18n.md#component-default-texts)
(`tempest.permission.*`): pt-BR without a provider, English with an `en` locale.

### Just the status: `usePermissionStatus`

To build your own screen, the hook hands over the same state `PermissionPage` uses:

```tsx
import { Button, usePermissionStatus } from "tempest-react-sdk";

export function LocationButton() {
    const location = usePermissionStatus("geolocation");
    if (location.isLoading) return null;
    if (location.status === "denied") return <p>Allow location in the site settings.</p>;
    if (location.granted) return <p>Location allowed.</p>;
    return (
        <Button loading={location.isRequesting} onClick={() => void location.request()}>
            Use my location
        </Button>
    );
}
```

`status` is `"prompt" | "granted" | "denied" | "unknown"`. Two corrections over what
the browser reports: a **dismissed** prompt (closed without a choice) rejects with the
same `NotAllowedError` as a block, so the hook re-reads the permission and only marks
`"denied"` when it says `denied`; and a granted request does not fall back to
`"prompt"` on a re-read, only to `"denied"`. Notifications read
`Notification.permission` first, which exists even where the Permissions API does not.

Support of the names in the Permissions API (`@mdn/browser-compat-data` 8.1.14,
checked in Chromium 159 with Playwright); older versions read `"unknown"`:

| name | Chrome | Firefox | Safari |
| --- | --- | --- | --- |
| `camera` | 64 | 132 | 16 |
| `microphone` | 64 | 132 | 16 |
| `geolocation` | 43 | 46 | 16 |
| `notifications` | 43 | 46 | 16.4 |

## `PermissionPrompt`

**When to use:** the app asks for the permission in the middle of a flow — on the tap on
**Scan**, on **Get updates** — and needs to explain first, without changing screens.
For a whole screen that only exists with the permission, use
[`PermissionPage`](#permissionpage).

The browser's dialog takes no text of yours, and a **Block** on it is permanent: the page
cannot ask again. `PermissionPrompt` shows before it. Only **Allow** calls the browser;
**Not now**, the backdrop and `Esc` close it without calling, and the real question stays
available for later.

### In a handler: `usePermissionPrompt`

The most common case. Mount a `ModalsProvider` at the root and call `ask`:

```tsx
import { Button, ModalsProvider, usePermissionPrompt } from "tempest-react-sdk";

function ScanButton({ onAllowed }: { onAllowed: () => void }) {
    const { ask } = usePermissionPrompt();

    async function scan(): Promise<void> {
        const status = await ask("camera", {
            title: "Scan the ticket",
            rationale: "The camera only stays on while you read the code.",
        });
        if (status === "granted") onAllowed();
    }

    return <Button onClick={() => void scan()}>Scan</Button>;
}

export function App() {
    return (
        <ModalsProvider>
            <ScanButton onAllowed={() => console.info("open the scanner")} />
        </ModalsProvider>
    );
}
```

`ask` resolves the status when the prompt closes:

| Situation | What shows | `ask` resolves |
| --- | --- | --- |
| already granted | nothing | `"granted"` |
| `prompt` or `unknown` | the ask; **Allow** calls the browser | what the browser answered |
| **Not now**, backdrop or `Esc` | closes, without calling the browser | the current status, usually `"prompt"` |
| `denied` | the steps to unblock in this browser and **Check again** | `"granted"` as soon as the person allows it |
| browser without the API | why, and **Close** | `"unknown"` |

- The blocked variant reads the permission again when the tab or the window regains
  focus, on the `change` event and on **Check again**, and closes by itself once it is
  allowed.
- `ask` **rejects** when the reason is not a refusal: camera missing or in use.
- Simultaneous asks for the same permission share one prompt and one promise.
- `modals.closeAll()` closes the prompt and resolves the current status.
- The prompt's code is a chunk of its own, downloaded on the first `ask`.
- Outside a `ModalsProvider` the hook throws
  [`MissingProviderError`](../error-boundary.md).

### In the hooks that already ask: `prompt`

Every place in the SDK that asks for a permission accepts `prompt`: `true` for the default
texts, or the same options as `ask`. Without it nothing changes — the browser is called
right away.

```tsx
import { Button, usePushSubscription } from "tempest-react-sdk";

export function GetUpdates() {
    const push = usePushSubscription({
        vapidPublicKey: "YOUR_PUBLIC_VAPID_KEY",
        onSubscribe: () => undefined,
        prompt: { title: "Order updates", rationale: "Only when the order changes status." },
    });
    return (
        <Button loading={push.loading} onClick={push.subscribe}>
            Get updates
        </Button>
    );
}
```

| Where | How to pass it | **Not now** becomes |
| --- | --- | --- |
| [`useGeolocation`](../hooks.md) | `{ prompt }` | `error.code === 1` |
| [`usePositionTracker`](../geo.md#explain-before-asking-prompt) | `{ prompt }` | `lastError.code === 1` |
| [`createPositionTracker`](../geo.md#explain-before-asking-prompt) | `{ prompt: ask }` or `{ prompt: { ask, title } }` | `lastError.code === 1` |
| [`usePushSubscription`](../push.md#explain-before-asking-prompt) | `{ prompt }` | `WebPushPermissionDeniedError` |
| [`WebPushClient`](../push.md#explain-before-asking-prompt) | `subscribe({ prompt: ask })`, `requestPermission({ prompt: ask })` | `WebPushPermissionDeniedError`; `"default"` |
| [`useCameraStream`](../vision.md#usecamerastream-open-the-camera) | `{ prompt }` | `error.kind === "permission-denied"` |
| [`useMicrophone`](../audio.md#building-it-yourself-the-hooks) | `{ prompt }` | `error.kind === "permission-denied"` |
| [`useMediaPermission`](../audio.md#permission-without-firing-the-prompt) | `{ prompt }`, used by `request()` | the state does not change |

The hooks find the `ModalsProvider` by themselves. `createPositionTracker` and
`WebPushClient` run outside React, so they take the `ask` of `usePermissionPrompt`. Whoever
opens a stream or a reading uses **its own** request: **Allow** in `useCameraStream` makes
one `getUserMedia` call, not two.

### Not insisting: `cooldownDays`

```tsx
import { Button, usePermissionPrompt } from "tempest-react-sdk";

export function StoresNearby() {
    const { ask } = usePermissionPrompt();
    return (
        <Button onClick={() => void ask("geolocation", { cooldownDays: 7 })}>
            Stores nearby
        </Button>
    );
}
```

After a **Not now**, the next asks resolve the current status without showing the prompt
for that many days. The date lives in `localStorage`, under
`PERMISSION_PROMPT_DISMISSED_KEY` + `/<permission>`; pass `storage` to keep it somewhere
else. Off by default.

### The controlled component

When you already own the `open`, or do not want a `ModalsProvider`:

```tsx
import { useState } from "react";
import { Button, PermissionPrompt } from "tempest-react-sdk";

export function UseLocation() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)}>Use my location</Button>
            <PermissionPrompt
                permission="geolocation"
                open={open}
                onClose={() => setOpen(false)}
                onResult={(status, outcome) => console.info(status, outcome)}
            />
        </>
    );
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `permission` | `PermissionKind` | — | `"camera"`, `"microphone"`, `"geolocation"` (or `"location"`), `"notifications"`. |
| `open` · `onClose` | `boolean` · `() => void` | — | `open` reads the status first; `onClose` comes after `onResult`. |
| `onResult` | `(status, outcome) => void` | — | Once per opening. `outcome`: `"already"`, `"system"`, `"dismissed"` or `"settings"`. |
| `onError` | `(error: Error) => void` | console warning in development | A failure that is not a refusal. |
| `presentation` | `"sheet" \| "dialog"` | by width | Bottom sheet (`Drawer`) below `md`, centred dialog (`Modal`) from it up. |
| `icon` | `ReactNode` | the permission's icon | `null` hides it. |
| `title` · `rationale` | `string` | `tempest.permission.*` | Say what the person gets, not the name of the API. `rationale` applies only to the pre-ask. |
| `deniedRationale` | `string` | `tempest.permission.<permission>.denied` | Text shown in the blocked variant, above the steps to unblock. |
| `labels` | `{ allow, notNow, recheck }` | `tempest.permission.*` | Button texts. |
| `locale` | `"pt-BR" \| "en"` | the `I18nProvider`'s | Language of the default texts. |
| `driver` | `PermissionDriver` | the browser's APIs | `{ get, request, subscribe? }` for another source, or for a test. |

`ask` takes the same options from `presentation` down, plus `cooldownDays` and `storage`.

Exported types, for what you pass along: `PermissionAsk` (the `ask`),
`PermissionPromptOptions` (what it takes; `PermissionPromptContent` is the part shared with
the component, `PermissionPromptLabels` the buttons), `PermissionPromptOutcome`,
`PermissionPromptStorage` (`getItem`/`setItem`, sync or async), `PermissionPromptSetting`
(the hooks' `prompt`) and `PermissionPromptGate` (the `prompt` of `createPositionTracker`
and `WebPushClient`).

!!! warning "Do not use the prompt to hide the question"
    It only postpones it. Call `ask` in the gesture that needs the permission, never when
    the app opens: a request with no context gets a **Not now**, explanation or not.

In `tempest-react-native-sdk`, `PermissionPrompt` and `usePermissionPrompt` have the same
names. What changes on the web: `labels.recheck` instead of `labels.settings` (a page
cannot open the browser's settings), the centred dialog on a wide screen, and
`usePermissionPrompt` needs a `ModalsProvider`.

## `OfflineIndicator`

**When to use:** warn that the app is offline and confirm when the connection returns. Driven by `useOnline` — renders nothing while online, so mount it at the root without an `if`.

```tsx
import { OfflineIndicator } from "tempest-react-sdk";

export function Raiz() {
    return <OfflineIndicator position="top" />;
}
```

`position`: `"top"` | `"bottom"` (default). Pass `children` to replace the body, or `onlineFlashMs={0}` to skip the confirmation flash. See [PWA & Offline-First](../pwa.md).

## `SyncStatusBadge`

<!-- gallery:pwa -->
[![PWA: Install · Push in the gallery](../assets/gallery/pwa.webp)](../gallery.md)

*Section `pwa` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** show the offline engine state (synced / syncing / pending / offline / error). Two modes: pass `sync` to connect straight to the engine (zero wiring), or pass an explicit `tone` (presentational, testable without IndexedDB).

```tsx
import { SyncStatusBadge, useSyncStatus, type OfflineSync } from "tempest-react-sdk";

interface Nota {
    id: string;
    body: string;
}

export function Status({ notesSync }: { notesSync: OfflineSync<Nota> }) {
    const { tone, pending } = useSyncStatus(notesSync);

    return (
        <>
            <SyncStatusBadge sync={notesSync} />
            <SyncStatusBadge tone={tone} pending={pending} />
        </>
    );
}
```

`tone`: `"idle"` | `"syncing"` | `"pending"` | `"offline"` | `"error"`. `iconOnly` hides the label; `labels` overrides the per-tone text.

`sync` accepts the engine with whatever payload it carries (`OfflineSync<Nota>` above): the prop is typed `SyncStatusSource`, just the `getState` and `subscribe` the badge reads. Up to 0.92.0 it was `OfflineSync<unknown>`, and every typed engine failed with TS2322 under `strict` — `enqueue` takes the payload, so the engine is not covariant in it.

## `StorageUsage`

**When to use:** show how much browser storage the app uses, how much of it has not been sent to the server yet, and warn when space is running out or when pending data could be cleared by the browser. The component **does not read the browser by itself**: it takes the numbers as props. `usage`, `quota` and `persisted` come from [`useStorageEstimate`](../pwa.md#4-durability-request-persistent-storage); `pendingBytes` comes from whoever knows what is left to upload (the offline engine, the app's upload queue); `warnAt` is the threshold **the app** picks.

```tsx
import { StorageUsage, useStorageEstimate } from "tempest-react-sdk";

export function Storage({ pendingBytes }: { pendingBytes: number }) {
    const storage = useStorageEstimate({ pollMs: 30_000 });

    return (
        <StorageUsage
            usage={storage.usage}
            quota={storage.quota}
            persisted={storage.persisted}
            pendingBytes={pendingBytes}
            warnAt={0.9}
            onRequestPersist={storage.requestPersist}
            labels={{
                title: "Storage",
                used: (usage, quota) => `${usage} of ${quota} used`,
                pending: (pending) => `${pending} waiting to upload`,
                nothingPending: "Nothing waiting to upload",
                unsupported: "This browser does not report storage usage.",
                overLimit: "Storage almost full. Sync before recording more data.",
                notPersisted: "Storage is not persistent: the browser may clear data not sent yet.",
                persistAction: "Make storage persistent",
            }}
        />
    );
}
```

It shows "X of Y used · Z waiting to upload", with bytes formatted by `formatBytes`. It warns in two cases:

- **Over the threshold**: `usage / quota >= warnAt` (default `0.8`) turns the bar red and shows the "almost full" warning.
- **Pending data in non-persistent storage**: `persisted === false` with `pendingBytes > 0`. Outside the home screen, Safari clears site data after ~7 days without use, and any browser may evict under disk pressure.

With `persisted === false` and `onRequestPersist`, a "make storage persistent" button shows up; if the callback returns a promise, the button stays `loading` until it settles. The SDK does not call `requestPersistentStorage()` by itself because in Firefox that opens a permission prompt: the app decides when.

| Prop               | Type                            | Default |
| ------------------ | ------------------------------- | ------- |
| `usage`            | `number \| null`                | —       |
| `quota`            | `number \| null`                | —       |
| `pendingBytes`     | `number \| null`                | —       |
| `persisted`        | `boolean \| null`               | —       |
| `warnAt`           | `number` (ratio in `[0, 1]`)    | `0.8`   |
| `onRequestPersist` | `() => unknown`                 | —       |
| `labels`           | `Partial<StorageUsageLabels>`   | `tempest.storage.*` keys (pt-BR with no provider) |

`null` means "the browser does not report it": with `usage` or `quota` `null` (or `quota` `0`) the bar is replaced by a sentence, instead of an empty bar that would read as 0%. Omitting `pendingBytes` hides the pending line; `persisted` `null` shows neither warning nor button.

**A11y:** the bar is a `role="meter"` (a level, not task progress) named by the title, with `aria-valuetext` equal to the "X of Y used" the eye reads. Warnings use `role="status"` (polite), not the `Alert` default `role="alert"`: the component usually mounts on a screen with the warning already true, and an assertive announcement on every mount would interrupt the reader.

## `PerfHud`

<!-- gallery:perf -->
[![Desempenho: etapas · CPU · bateria in the gallery](../assets/gallery/perf.webp)](../gallery.md)

*Section `perf` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

**When to use:** see, in development, what a [`createPerfMonitor`](../perf-monitor.md) is measuring — battery and drain rate, CPU pressure, the latency of the last gesture and a waterfall of the last interactions with each step. The component **does not read the browser itself**: it takes the snapshot from `usePerfMonitor(monitor)`, so the same monitor that feeds production telemetry feeds the HUD.

```tsx
import { PerfHud, createPerfMonitor, usePerfMonitor } from "tempest-react-sdk";

const perf = createPerfMonitor();

export function DevOverlay() {
    const snapshot = usePerfMonitor(perf);
    return import.meta.env.DEV ? <PerfHud snapshot={snapshot} /> : null;
}
```

Collapsed, it takes one line in a corner ("Desempenho 82% · CPU normal · checkout 410 ms"); open, it shows:

- **Battery**: level, on battery/charging and the rate in %/h — or "measuring…" until the second 1 % step.
- **CPU**: the pressure state, in amber and red for the two worst.
- **Last gesture**: a stacked bar of input delay, handler and paint, with each number.
- **Interactions**: the last `maxReports`, each step on a row indented by depth, its bar placed by start and sized by duration. A failed step is red.

| Prop          | Type                                                                     | Default          |
| ------------- | ------------------------------------------------------------------------ | ---------------- |
| `snapshot`    | `PerfSnapshot`                                                           | —                |
| `position`    | `"bottom-right" \| "bottom-left" \| "top-right" \| "top-left" \| "inline"` | `"bottom-right"` |
| `maxReports`  | `number`                                                                 | `5`              |
| `defaultOpen` | `boolean`                                                                | `false`          |
| `labels`      | `Partial<PerfHudLabels>`                                                 | `tempest.perfHud.*` keys (pt-BR with no provider) |

A source the browser does not expose (battery and pressure on Safari/Firefox) reads "unavailable", never zero; a supported source that has not answered yet reads "…". `"inline"` drops the `position: fixed`, for a debug page. Default texts are the `tempest.perfHud.*` keys: pt-BR with no provider, English under an `en` `I18nProvider`.

**A11y:** an `<aside>` named by the title — the only landmark; the blocks inside are not `region`s, and a second HUD on the same page takes its own `aria-label` — with the content inside a native `<details>` — it opens and closes from the keyboard without script. Bars are decorative (`aria-hidden`): each has its number written next to it.

## `UpdatePrompt`

**When to use:** announce a new app version (service worker) and let the user reload. Pairs with `useServiceWorkerUpdate`.

```tsx
import { UpdatePrompt, useServiceWorkerUpdate } from "tempest-react-sdk";

export function AvisoDeAtualizacao() {
    const { updateAvailable, applyUpdate } = useServiceWorkerUpdate({ url: "/sw.js" });

    return <UpdatePrompt open={updateAvailable} onUpdate={applyUpdate} />;
}
```

Renders nothing when `open={false}`. `onDismiss` (optional) shows the dismiss button; `position` `"top"`/`"bottom"`.

## General A11y

- `Alert`/`Banner` with the `warning`/`danger` variant use `role="alert"` (announced immediately).
- The `Toast` container is `aria-live="polite"` + `aria-atomic="false"` — only the new toast is announced, not the whole stack. An icon without `iconLabel` is `aria-hidden`.
- `Spinner`/`Progress.indeterminate` add `aria-busy="true"`.
- `Skeleton` is decorative — it doesn't announce (`aria-hidden`).
- `Stat.value` with tabular-nums aligns numeric values in columns.

## Recap

- **Never leave an async action without feedback**: `Spinner`/`Skeleton` during,
  `Toast`/`Alert` on completion.
- Messages by scope: `Alert` (inline/contextual), `Banner` (global/top), `Toast`
  (transient).
- `EmptyState` = success with no data; `ErrorState` = failure with retry. Don't
  swap one for the other.
- `PermissionPage` explains before asking and, once blocked, shows how to unblock
  it in the person's browser.
- `PermissionPrompt` does the same on top of the current screen; **Not now** never calls
  the browser. In the hooks it is the `prompt` option.
- `Toast` only for dismissible feedback; actionable errors stay in
  `Alert`/`ErrorState`.

Related pages:

- [Data entry](./inputs.md) — `error` on form fields, complementary to a section
  `Alert`.
- [Data](./data.md) — `Table`/`DataTable` that pair with `Skeleton` (loading)
  and `EmptyState`/`ErrorState`.
- [Overlays](./overlay.md) — `ConfirmDialog` for destructive actions that need
  confirmation before the `Toast`.
- [Layout](./layout.md) — `Grid` to lay out multiple `Stat`s; `Center` for a
  full-screen `Spinner`.
