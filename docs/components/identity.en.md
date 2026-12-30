# Identity & micro

**Identity** components represent _who_ or _what_ in the UI: the person behind an account (`Avatar`), a grouped, recognizable block of content (`Card`), and the semantic typography of a keyboard shortcut (`Kbd`). They're small, high-frequency pieces — they show up in lists, headers, feeds — so their consistency defines the app's "face".

Reach for this page when you need to **show** an entity or group content, not when you need an action ([actions](./actions.md)) or pure layout ([layout](./layout.md)).

## `Avatar`

<!-- gallery:display-media -->
[![Avatar · Image · Carousel in the gallery](../assets/gallery/display-media.webp)](../gallery.md)

*Section `display-media` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

> **When to use**: visually represent a user/entity in lists, comments, headers — with a photo when available and colored initials as fallback.

A user's photo with an automatic fallback to colored initials when there is no `src` or the image fails to load. Initials are derived from `name` (not from `alt`).

```tsx
import { Avatar } from "tempest-react-sdk";

const user = { name: "Ana Souza", photo: "/avatars/ana.jpg" };

export function Identities() {
    return (
        <>
            <Avatar src={user.photo} name={user.name} alt={user.name} />
            <Avatar size="lg" status="online" name="Ana" />
            <Avatar name="John Smith" />
            <Avatar name="John" status="busy" size="sm" />
        </>
    );
}
```

| Prop       | Type                                    | Default |
| ---------- | --------------------------------------- | ------- |
| `src`      | `string \| null`                        | —       |
| `alt`      | `string` (image alt text)               | —       |
| `name`     | `string` (drives the fallback initials) | `""`    |
| `fallback` | `ReactNode` (replaces the initials)     | —       |
| `size`     | `"xs" \| "sm" \| "md" \| "lg" \| "xl"`  | `"md"`  |
| `status`   | `"online" \| "offline" \| "busy"`       | —       |
| `onClick`  | `() => void`                            | —       |

!!! warning "Initials come from `name`, not `alt`"
    The initials fallback is computed from `name`. If you pass only `alt` (without `fallback`), the avatar shows `?` when the image fails or `src` is `null`. For a multi-word name it uses the first letter of the first and last term (`"John Smith"` → `"JS"`). When `fallback` is provided, it replaces the initials (including `?`) while keeping `aria-label={alt ?? name}`.

!!! tip "Always provide `alt` when there's a `src`"
    When `src` is set, `alt` is what screen readers announce. Describe the person (the name), not the media — avoid `"photo of…"`.

## `Card`

<!-- gallery:feedback -->
[![Badges · Cards · Skeleton in the gallery](../assets/gallery/feedback.webp)](../gallery.md)

*Section `feedback` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

> **When to use**: group related content into a block with visual elevation — a list item, a dashboard panel, a container for a table.

A container with header slots (`title` + `actions`) and a `footer`.

```tsx
import { Button, Card, Pagination, Table } from "tempest-react-sdk";

const ITEMS = [{ id: "1", product: "Keyboard", quantity: 2 }];

export function Cards({ navigate }: { navigate: (to: string) => void }) {
    return (
        <>
            <Card title="Order #12345" actions={<Button variant="ghost">Edit</Button>}>
                Card content.
            </Card>

            <Card elevation="raised" interactive onClick={() => navigate("/orders/12345")}>
                Clickable card with a hover effect.
            </Card>

            <Card
                flush
                footer={<Pagination page={1} totalPages={4} onPageChange={() => {}} />}
            >
                <Table
                    data={ITEMS}
                    rowKey={(item) => item.id}
                    columns={[
                        { key: "product", header: "Product" },
                        { key: "quantity", header: "Qty." },
                    ]}
                />
            </Card>
        </>
    );
}
```

| Prop          | Type                                                | Default     |
| ------------- | --------------------------------------------------- | ----------- |
| `title`       | `ReactNode`                                         | —           |
| `actions`     | `ReactNode` (right slot of the header, on the title's row) | —      |
| `footer`      | `ReactNode`                                         | —           |
| `elevation`   | `"flat" \| "default" \| "raised" \| "elevated"`     | `"default"` |
| `interactive` | `boolean` (the card becomes a button: `role`, Tab, Enter/Space) | `false` |
| `flush`       | `boolean` (zero internal padding — to host a Table) | `false`     |

!!! tip "Use `flush` to host tables and lists"
    Cards have internal padding by default. When placing a `Table` or a list that already has its own margins, turn on `flush` so the content reaches the card edges without doubled padding.

!!! note "Blocks inside the card are spaced"
    Two or more block children — a `Stat` and a `Timeline`, a paragraph and a list
    — sit `--tempest-space-4` (16 px) apart, with no `Stack` needed. Inline content
    (`Hi <strong>Ana</strong>`) stays on one line, and a `flush` card gets no
    spacing. Before, since every SDK component zeroes its own margin, the blocks
    touched (#710).

!!! note "`interactive` makes the whole card a button"
    With `interactive`, the card gets `role="button"`, `tabIndex={0}` and answers the
    keyboard like a native `<button>`: `Enter` activates on keydown and `Space` on
    keyup (without scrolling the page). Activation calls `element.click()`, so your
    `onClick` receives the same event a click would. A `role` or `tabIndex` you pass
    wins; a key from a control inside the card does not activate the card; and an
    `onKeyDown`/`onKeyUp` of yours that calls `preventDefault()` cancels the
    activation. Up to 0.101.0 the docs promised this and the component only applied
    the `tabIndex`: the card was focusable with Tab, but was not announced as a
    button and did not respond to Enter/Space (#772). Do not put other clickables
    inside an interactive card — a button cannot contain buttons.

### Header with an action

The title takes the free width and wraps its own text; the `actions` stay on the
first line, right-aligned, at their own size. Only a set of actions too wide to
leave the title its `8rem` floor moves under it — still right-aligned, wrapping
among themselves — instead of pushing the page sideways.

```tsx
import { Button, Card } from "tempest-react-sdk";

export function AnimalSections() {
    return (
        <>
            <Card title="Clinical events (1)" actions={<Button size="sm">Add</Button>}>
                No open events.
            </Card>
            <Card
                title="Weighings and body condition score (12)"
                actions={<Button size="sm">Add</Button>}
            >
                Last weighing: 42 kg.
            </Card>
        </>
    );
}
```

Measured on the gallery (`examples/gallery`, section `data-display`) with
Playwright on Chromium, a 308 px card in a 390 px viewport: before, the one-line
title "Ocorrências clínicas (1)" (203 px) already sent the "Adicionar" button
(86 px) to the next line, pinned to the **left**. The header also lost 40 px: the
`.card` padding added up with the header's, and the divider stopped short of the
edges. Now the padding lives only in the header, the body and the footer.

!!! tip "Tune the title floor with `--tempest-card-title-min`"
    The `8rem` floor decides when the actions move down. An app with wider actions
    and short titles can lower it; one whose titles must not get narrow can raise
    it: `<Card style={{ "--tempest-card-title-min": "12rem" }} …>`.

## `Kbd`

<!-- gallery:inputs-extra -->
[![Inputs avançados (Date · Pin · Slider) in the gallery](../assets/gallery/inputs-extra.webp)](../gallery.md)

*Section `inputs-extra` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

> **When to use**: display a key or combination (shortcuts, command-palette hints) with the look of a physical key.

A `<kbd>` styled for keyboard shortcuts.

```tsx
import { Kbd } from "tempest-react-sdk";

export function Shortcut() {
    return (
        <>
            <p>
                Press <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd> to open the command palette.
            </p>
            <Kbd size="lg">⌘</Kbd>
        </>
    );
}
```

| Prop   | Type                   | Default |
| ------ | ---------------------- | ------- |
| `size` | `"sm" \| "md" \| "lg"` | `"md"`  |

!!! tip "One `<Kbd>` per key"
    For combinations, repeat the component instead of merging it all into plain text: `<Kbd>Ctrl</Kbd>+<Kbd>K</Kbd>`. Each `<Kbd>` renders a semantic `<kbd>` element that screen readers announce individually.

## `AvatarGroup`

<!-- gallery:capture-media -->
[![SignaturePad · Lightbox · AvatarGroup in the gallery](../assets/gallery/capture-media.webp)](../gallery.md)

*Section `capture-media` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

> **When to use it**: show several people in a small space — meeting participants, task assignees, team members.

An overlapping row of avatars with a `+N` chip at the end.

```tsx
import { useState } from "react";
import { AvatarGroup, Drawer } from "tempest-react-sdk";

export function Participants() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <AvatarGroup
                label="Participants"
                max={3}
                items={[
                    { name: "Ada Lovelace", src: "/avatars/ada.jpg" },
                    { name: "Grace Hopper" },
                    { name: "Alan Turing" },
                    { name: "Edsger Dijkstra" },
                ]}
                onOverflowClick={() => setOpen(true)}
            />
            <Drawer open={open} onClose={() => setOpen(false)}>
                Full participant list
            </Drawer>
        </>
    );
}
```

| Prop              | Type                | Default | What it does                                                  |
| ----------------- | ------------------- | ------- | ------------------------------------------------------------- |
| `items`           | `AvatarGroupItem[]` | —       | People in the group (`{ name, src? }`).                        |
| `max`             | `number`            | `4`     | How many avatars before collapsing into `+N`.                  |
| `size`            | `AvatarSize`        | `"md"`  | Size applied to the avatars **and** the chip.                  |
| `label`           | `string`            | —       | Accessible name of the group.                                  |
| `onOverflowClick` | `() => void`        | —       | Makes the `+N` chip a focusable button (e.g. open "see all").   |

!!! info "One group, one accessible name"
    The row is a single `role="group"` with one name, and each avatar exposes its person's name. Announcing seven unrelated images is noise; the `+N` chip carries the remaining count, so the total is never hidden from a screen reader.

!!! tip "The overlap is tunable"
    `--tempest-avatar-overlap` controls how much each avatar covers the previous one — the defaults are proportional to `size`.

## Recap

| Component | Use for                                      |
| --------- | -------------------------------------------- |
| `Avatar`  | Represent a user (photo or initials)         |
| `Card`    | Group related content into an elevated block |
| `Kbd`     | Display keys / keyboard shortcuts            |

Key accessibility points:

- `Avatar.alt` describes the user (the name), not the media; initials come from `name`.
- `Card` with `interactive` applies `role="button"`, a tab stop and keyboard (Enter/Space) — don't nest other clickables.
- `Kbd`: repeat one per key in combinations.

Related: [actions](./actions.md) (`Button` inside `Card.actions`) · [data](./data.md) (`Card flush` hosting a `Table`) · [layout](./layout.md) (arranging cards in a grid/stack).
