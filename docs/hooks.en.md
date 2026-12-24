# Utility hooks

Every React app rewrites the same wrappers: "debounce this input", "close the menu
on Escape", "store the theme in localStorage", "re-render when the window resizes".
They are small, but each one has a trap — listener cleanup, running without `window`, the
dependency array. The SDK packages these patterns into granular, tested,
browser-guarded and independent hooks — import only what you need.

!!! info "Each hook is a standalone piece"
    No hook depends on another or on a provider. `import { useDebounce } from "tempest-react-sdk"`
    and you're done — the bundler tree-shakes the rest. They are grouped by _purpose_
    in these docs, not by coupling.

!!! note "Browser-guarded is not SSR support"
    Several hooks below guard on `typeof window === "undefined"` and return a
    default instead of throwing. That exists for Node tests, the service-worker
    context and build plugins — it is **not** a promise of server rendering. The
    SDK is client-only by decision (see
    [Architecture](./architecture.en.md#scope-client-side-only)).

<!-- gallery:hooks-state -->
[![Hooks — estado in the gallery](assets/gallery/hooks-state.webp)](gallery.md)

*Section `hooks-state` of the [gallery](gallery.md) — run it locally to interact.*
<!-- /gallery -->

<!-- gallery:hooks-dom -->
[![Hooks — DOM & timing in the gallery](assets/gallery/hooks-dom.webp)](gallery.md)

*Section `hooks-dom` of the [gallery](gallery.md) — run it locally to interact.*
<!-- /gallery -->

## Catalogue by purpose

### DOM / viewport

| Hook                                              | What it does                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `useMediaQuery(query)`                            | Subscribes to `matchMedia` and re-renders on change.                                                          |
| `useBreakpoint()`                                 | `{ current, width, above, below, isMobile, isTablet, isDesktop }` — reactive breakpoint (xs/sm/md/lg/xl/2xl). |
| `useWindowSize()`                                 | `{ width, height }` of the window, reactive.                                                                  |
| `useEventListener(name, handler, target?, opts?)` | Generic browser-guarded wrapper. `target` default = `window`. Accepts a ref or an `EventTarget` directly.            |
| `useOnline(opts?)`                                | Reactive `navigator.onLine`; `{ pingUrl, intervalMs, timeoutMs }` adds a real-reachability probe (catches captive portals / dead links). |
| `useDocumentVisibility()`                         | Reactive `document.visibilityState`.                                                                          |
| `useIntersectionObserver(ref, opts?)`             | `IntersectionObserverEntry` or `null`.                                                                        |
| `useResizeObserver(ref)`                          | `{ width, height }` of the reference.                                                                         |
| `useScrollOverflow(ref, axis?)`                    | `true` while the content overflows its box — use it to give a scroll container a tab stop only when there is something to scroll. |
| `useScrollLock(active)`                           | Locks `body.overflow`.                                                                                        |
| `useFocusTrap(ref, active)`                       | Confines Tab within the container.                                                                            |
| `useHover(ref)` / `useLongPress(handler, opts?)`  | Pointer gestures (reactive hover / long-press).                                                               |
| `useBeforeInstallPrompt()`                        | Deferred PWA install prompt (`installable`, `installed`, `isStandalone`, `prompt()`).                         |
| `useServiceWorkerUpdate({ url })`                 | Registers the SW and exposes `{ updateAvailable, applyUpdate, registration }` — consent-based update flow (pairs with `<UpdatePrompt>`). See [PWA](./pwa.md). |
| `useStorageEstimate({ pollMs? })`                 | `{ usage, quota, ratio, persisted, requestPersist, refresh }` — Storage API quota + `persist()`. Pure pairs: `estimateStorage`, `requestPersistentStorage`. |
| `useIdle(timeout?)`                               | True when the user is idle for `timeout` ms.                                                                  |
| `useFullscreen(ref?)`                             | `{ isFullscreen, supported, enter, exit, toggle }` — immersive mode whose state is driven by `fullscreenchange`, so `Esc` and the browser's own button update the UI. Pure pair: `isFullscreenSupported`. |
| `usePushToTalk({ code, onDown, onUp })`           | Hold to transmit. `blur` releases (alt-tab never delivers the `keyup`), auto-repeat is ignored, and a text field wins. Pairs: `pushToTalkKeyLabel`, `PUSH_TO_TALK_KEYS`.                                   |
| `useGeolocation(opts?)`                           | Position + error + loading. `prompt` [explains before asking](./components/feedback.md#permissionprompt).                                                                                   |
| `usePermissionStatus(permission)`               | `{ status, granted, canAskAgain, supported, isLoading, isRequesting, error, refresh, request }` for camera, microphone, location or notifications — reads without firing the prompt and follows changes in the site settings. Used by [`PermissionPage`](./components/feedback.md#permissionpage). |
| `useClickOutside(handler)`                        | Returns a ref; calls `handler` on a `mousedown`/`touchstart` outside the element. browser-guarded.                   |
| `useDocumentTitle(title)`                         | Sets `document.title` while mounted, restoring the previous one on unmount. browser-guarded.                         |
| `useFavicon(href)`                                | Swaps the favicon via `<link rel="icon">` (creating the element if missing). browser-guarded.                        |
| `useAnnounce()`                                   | Returns `announce(message, politeness?)` — speaks to screen readers through one shared live region. Pure pairs: `announce`, `clearAnnouncer`. |

### Input / interaction

| Hook                                            | What it does                                                   |
| ----------------------------------------------- | -------------------------------------------------------------- |
| `useDebounce(value, delay?)`                    | Returns the value stabilized after `delay` ms without changes. |
| `useThrottle(value, interval?)`                 | Limits updates to at most one per `interval` ms.               |
| `useClipboard(opts?)`                           | `{ copied, copy, reset }` with a configurable TTL.             |
| `useKeyboardShortcut(shortcut, handler, opts?)` | Global shortcut; accepts `mod` (Ctrl/Cmd).                     |

### State

| Hook                                              | What it does                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `usePagination(initialPage?, initialSize?)`       | `{ page, size, setPage, setSize, reset }`.                                                                        |
| `useClientFilter(items, search, keysOrPredicate)` | Client-side filter by keys or predicate (memoized). Items are objects (`T extends Record<string, unknown>`).       |
| `useDraftFilters(initial, { onApply?, isEqual? })` | Draft vs applied state for a server-side filter: `{ draft, applied, isDirty, set, apply, clear, discard }`. Applying happens in the event, never in an effect — one click, one request. |
| `useLocalStorage<T>(key, default)`                | State persisted to localStorage + synced cross-tab via the `storage` event. browser-guarded.                             |
| `useToggle(initial?)`                             | `[value, { toggle, setTrue, setFalse, set }]` — sugar for boolean state.                                          |
| `useAsync<T>(fn, deps?, { immediate? })`          | Tracks `idle/pending/success/error`. `{ status, data, error, run, reset }`. Distinct from React Query (no cache). |
| `usePrevious(value)`                              | The value from the previous render.                                                                               |
| `useDisclosure(initial?)`                         | `[opened, { open, close, toggle }]` — stable handlers for modals/drawers/popovers.                               |
| `useCounter(initial?, { min, max })`              | `[count, { increment, decrement, set, reset }]` — numeric counter with an optional clamp.                        |
| `useListState<T>(initial?)`                       | `[list, handlers]` with `append`/`prepend`/`insert`/`remove`/`reorder`/`setItem`/`setState`/`apply`/`clear`.      |
| `useMap<K, V>(initial?)`                          | `{ map, set, delete, clear, get, has, size }` — reactive `Map` (a fresh reference on each mutation).             |
| `useSet<T>(initial?)`                             | `{ set, add, delete, clear, has, toggle, size }` — reactive `Set` (a fresh reference on each mutation).          |
| `useQueue<T>({ initialValues, limit })`           | `{ queue, add, update, cleanQueue, size }` — FIFO queue with a `limit` and an overflow buffer.                   |
| `useIsFirstRender()`                              | `true` on the component's first render, `false` after.                                                           |
| `useObjectUrl(blob)`                              | Creates `URL.createObjectURL(blob)` and revokes it on unmount / when the blob changes; `null` for nullish input.  |

### Timers

| Hook                           | What it does                                      |
| ------------------------------ | ------------------------------------------------- |
| `useInterval(callback, delay)` | Declarative `setInterval`; `delay = null` pauses. |
| `useTimeout(callback, delay)`  | Declarative `setTimeout`; `delay = null` cancels. |
| `useCountdown(durationMs, startedAt, { tickMs })` | Time left on a window, recomputed from the clock each tick. Clamps at `0` and stops the interval. |
| `useTypewriter(text, speedMs)` | `{ displayedText, isComplete, skip }` — reveals text character by character. `speedMs <= 0` renders it all at once. |

### Performance

| Hook                    | What it does                                             |
| ----------------------- | -------------------------------------------------------- |
| `useStableCallback(fn)` | Stable ref that calls the current callback.              |
| `useLatestRef(value)`   | Stable ref whose `current` is always the newest `value`. |
| `useDeepMemo(value)`    | Memoization with structural equality.                    |

!!! tip "browser-guarded by default"
    The hooks that touch browser APIs (`useMediaQuery`, `useBreakpoint`,
    `useWindowSize`, `useOnline`, `useDocumentVisibility`, `useLocalStorage`,
    `useEventListener`) check `typeof window === "undefined"` and return a safe
    default on the server, hydrating the real value **after mount**. That is why the
    first client render may briefly show the default (e.g. `width: 0`).

## Examples

### Offline-aware badge

```tsx
import { useOnline, Badge } from "tempest-react-sdk";

function NetworkPill() {
  const online = useOnline();
  return <Badge variant={online ? "success" : "danger"}>{online ? "online" : "offline"}</Badge>;
}
```

### Global shortcut — `useKeyboardShortcut`

```tsx
import { useState } from "react";
import { useKeyboardShortcut } from "tempest-react-sdk";

function CommandPalette() {
  const [open, setOpen] = useState(false);
  useKeyboardShortcut({ key: "k", mod: true }, () => setOpen(true));
  return open ? <div role="dialog">Command palette…</div> : null;
}
```

`mod: true` accepts Ctrl or Cmd, simplifying cross-OS.

The defaults depend on the shortcut's modifier:

| Option           | Shortcut with `ctrl`/`meta`/`mod` | With `alt` | Key without modifier (`"/"`, `"?"`) |
| ---------------- | --------------------------------- | ---------- | ----------------------------------- |
| `ignoreInput`    | `false`: fires in a field         | `true`     | `true`: the field keeps the key     |
| `preventDefault` | `true`                            | `true`     | `false`                             |

Ctrl/Cmd types nothing, so ⌘K fires even with the focus in the search box, and
`preventDefault` stops the browser from acting on the same key (Ctrl+K focuses Chrome's
and Firefox's search). A plain key typed in an `<input>`, `<textarea>`, `<select>` or
`[contenteditable]` still belongs to the field.

!!! warning "Editing shortcut: give the key back to the field"
    When binding a combination the field itself uses (`mod+z`, `mod+a`, `mod+c`),
    pass `{ ignoreInput: true }`: without it, Cmd+Z inside a `<textarea>` calls your
    handler instead of undoing the text.

#### Showing the shortcut — `formatShortcut` and `isApplePlatform`

```tsx
import { Kbd, formatShortcut, isApplePlatform } from "tempest-react-sdk";

export function SearchHint() {
  return (
    <span>
      Search <Kbd size="sm">{formatShortcut({ key: "k", mod: true })}</Kbd>
      {isApplePlatform() ? null : " (on Mac, ⌘K)"}
    </span>
  );
}
```

`formatShortcut` takes the same object as the hook and returns the label in the
system's convention: `⌘K` / `⇧⌘P` on Mac, iPhone and iPad (modifiers in the order
⌃ ⌥ ⇧ ⌘, no separator) and `Ctrl+K` / `Ctrl+Shift+P` everywhere else.
`{ platform: "apple" | "other" }` pins the convention, for a test or a help page.
`isApplePlatform()` answers the same question raw; outside a browser it returns `false`.

### Debounced search — `useDebounce`

```tsx
import { useEffect, useState } from "react";
import { useDebounce } from "tempest-react-sdk";

function SearchBox() {
  const [text, setText] = useState("");
  const debounced = useDebounce(text, 400);

  useEffect(() => {
    if (debounced) fetch(`/api/search?q=${encodeURIComponent(debounced)}`);
  }, [debounced]);

  return <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search…" />;
}
```

`useDebounce` defers the _value_; the `useEffect` only fires once it stabilizes.

### Lazy load via IntersectionObserver

```tsx
import { useRef } from "react";
import { useIntersectionObserver } from "tempest-react-sdk";

function LazyChart() {
  const ref = useRef<HTMLDivElement>(null);
  const entry = useIntersectionObserver(ref, { once: true });
  return <div ref={ref}>{entry?.isIntersecting && <HeavyChart />}</div>;
}
```

### Copy-to-clipboard with feedback — `useClipboard`

```tsx
import { useClipboard, Button } from "tempest-react-sdk";

function CopyButton() {
  const { copied, copy } = useClipboard({ resetAfter: 2000 });
  return (
    <Button onClick={() => copy("npm install tempest-react-sdk")}>
      {copied ? "Copied!" : "Copy"}
    </Button>
  );
}
```

The copy tries the Clipboard API and, when it is missing **or rejects** (an in-app browser without the permission), `execCommand("copy")` — the same chain as `InstallCopyLink` and [`useShare`](./share.md#useshare-sharing-with-an-image-and-a-fallback). `copy` returns `false` (and `copied` stays off) when the browser refuses both.

### Responsive — `useBreakpoint`

```tsx
import { useBreakpoint } from "tempest-react-sdk";

function Hero() {
  const bp = useBreakpoint();
  return <h1 style={{ fontSize: bp.isMobile ? 24 : 48 }}>Welcome</h1>;
}
```

`bp.above("lg")` / `bp.below("md")` cover arbitrary comparisons beyond the
`isMobile` / `isTablet` / `isDesktop` shortcuts.

The thresholds come from `BREAKPOINTS`, exported for when the same cut has to
exist outside React — in a media query built in JS, in a test, in a layout
calculation:

```ts
import { BREAKPOINTS } from "tempest-react-sdk";

BREAKPOINTS; // { xs: 480, sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 }
window.matchMedia(`(min-width: ${BREAKPOINTS.lg}px)`);
```

### Persisted state — `useLocalStorage`

```tsx
import { useLocalStorage } from "tempest-react-sdk";

function ThemeToggle() {
  const [theme, setTheme] = useLocalStorage<"light" | "dark">("theme", "light");
  return <button onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme}</button>;
}
```

Multi-tab: other tabs receive the update through an internal
`window.addEventListener("storage", ...)`.

!!! warning "The `key` must be stable and unique"
    `useLocalStorage` uses the `key` as an internal dependency. Don't build it inline
    with changing values (`` `user-${id}` `` changes every time `id` changes and
    swaps the storage slot). And since the key is global per domain, pick a prefixed
    name so it doesn't collide with another feature.

### Async — `useAsync`

```tsx
import { encodeIdSegment, useAsync, Spinner, ErrorState } from "tempest-react-sdk";

interface User {
  id: string;
  name: string;
}

function UserPanel({ id }: { id: string }) {
  const { status, data, error, run } = useAsync<User>(
    () => fetch(`/api/users/${encodeIdSegment(id)}`).then((r) => r.json()),
    [id],
    { immediate: true },
  );

  if (status === "pending") return <Spinner />;
  if (status === "error") return <ErrorState description={String(error)} onRetry={run} />;
  return <p>{data?.name}</p>;
}
```

!!! tip "useAsync vs React Query"
    `useAsync` is the one-shot primitive — no cache, no extra dependencies — ideal
    for point actions (submit, "load more"). For server data with caching, dedup and
    revalidation, use [React Query](./query.md). `useAsync` discards results from
    stale runs, so changing `id` quickly never causes a race.

### Global listener — `useEventListener`

```tsx
import { useState } from "react";
import { useEventListener } from "tempest-react-sdk";

function ScrollWatcher() {
  const [scrolled, setScrolled] = useState(false);
  useEventListener("scroll", () => setScrolled(window.scrollY > 100), undefined, {
    passive: true,
  });
  return <header data-scrolled={scrolled}>…</header>;
}
```

### Focus trap in a custom Modal

```tsx
import { useRef } from "react";
import { useFocusTrap, useScrollLock } from "tempest-react-sdk";

function CustomModal({ open }: { open: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);
  useScrollLock(open);
  return open ? (
    <div ref={ref} role="dialog" aria-modal="true">
      …
    </div>
  ) : null;
}
```

The hook owns focus end to end: when it arms it moves focus to the first
focusable (or to the container itself when there is none — give it
`tabIndex={-1}`), keeps `Tab`/`Shift+Tab` inside, and when it disarms returns
focus to whoever held it when the trap armed — even if an `autoFocus` child took
focus first. Portalled panels opened from inside (`Popover`, `HoverCard`,
`NavigationMenu`, `Menubar`) count as part of the container, and traps stack:
only the most recent one moves focus.

!!! note "Focus-trap accessibility"
    `useFocusTrap` handles focus, not the rest of the dialog contract: set
    `role="dialog"` + `aria-modal="true"`, give it an accessible name and handle
    Escape. The SDK's `Modal`, `Drawer` and `BottomSheet` already do all of this —
    only reach for this hook in hand-rolled overlays.

### Speaking to a screen reader — `useAnnounce`

Something happened that a sighted user can see and a screen reader user cannot: a
filter narrowed a list, a row saved, a copy succeeded. `useAnnounce` returns a stable
function that says so.

```tsx
import { useAnnounce, useClientFilter } from "tempest-react-sdk";
import { useEffect, useState } from "react";

interface Product extends Record<string, unknown> {
  id: string;
  name: string;
}

export function FilteredList({ items }: { items: Product[] }) {
  const [term, setTerm] = useState("");
  const visible = useClientFilter(items, term, ["name"]);
  const announce = useAnnounce();

  useEffect(() => {
    announce(`${visible.length} results`);
  }, [visible.length, announce]);

  return (
    <>
      <input value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search" />
      <ul>
        {visible.map((item) => (
          <li key={item.id}>{item.name}</li>
        ))}
      </ul>
    </>
  );
}
```

`announce(message)` is polite by default; `announce(message, "assertive")` interrupts
whatever is being read — keep it for an error that demands action.

!!! info "Two regions, one polite and one assertive — on purpose"
    Politeness is a property of **the region**, read when the assistive technology
    registers it. Flipping `aria-live` later is honoured by some screen readers,
    ignored by others, and sometimes drops the announcement. Two regions that never
    change are the only version that behaves the same everywhere. And they are
    **shared**: several live regions mutating at once is how announcements get lost or
    doubled.

!!! warning "The same string twice usually announces nothing"
    A screen reader announces when the **content changes** — writing the same text
    again is not a change, so "Item removed" twice in a row is read once. Instead of
    mutating text, every call replaces the region's **child element**: the mutation is
    real even for an identical string, and the reader hears exactly your message with
    no padding character bolted on.

!!! danger "Never wrap streaming text in a live region"
    A live region over text that grows token by token makes the reader start the whole
    answer again on every token. Announce the **edges** — "generating response",
    "response complete" — and leave the transcript in a plain `role="log"` the user
    reads at their own pace. That is what `AIChat` does.

And what **not** to send to the announcer: content already on screen inside a region
with a role — a `SyncStatusBadge` (`role="status"`), a toast, a field error tied to its
input. Announcing those again reads them twice.

Outside React, `announce(message, politeness?)` is the same function and creates the
region on first use. `clearAnnouncer()` removes the regions — useful for test teardown
and for a micro-frontend leaving a page it does not own.

### Toggle — `useToggle`

```tsx
import { useToggle } from "tempest-react-sdk";

function Disclosure() {
  const [open, { toggle, setTrue }] = useToggle(false);
  return (
    <>
      <button onClick={toggle}>{open ? "Close" : "Open"}</button>
      <button onClick={setTrue}>Force open</button>
      {open && <p>Content</p>}
    </>
  );
}
```

!!! warning "The second element is an object, not loose functions"
    `useToggle` returns `[value, { toggle, setTrue, setFalse, set }]`. Destructure the
    object (`const [on, { toggle }] = useToggle()`) — not `const [on, toggle] = ...`,
    which would put the whole object in `toggle`.

### Performance — `useStableCallback`

```tsx
import { useEffect } from "react";
import { useStableCallback } from "tempest-react-sdk";

function Tracker({ onSelect }: { onSelect: (id: string) => void }) {
  const stable = useStableCallback(onSelect);
  // `stable` has a constant ref; the effect doesn't re-fire when onSelect changes.
  useEffect(() => bindSomething(stable), [stable]);
  return null;
}
```

!!! tip "Mind the dependency array"
    Pass `useStableCallback` to effects/listeners you **don't** want to re-run when
    the callback's identity changes. Derived values (`useDebounce`, `useAsync` with
    `deps`) should still go into the deps normally — omitting them causes stale-value
    bugs. Rule of thumb: trust `eslint-plugin-react-hooks`.

### A fresh value inside a run-once effect — `useLatestRef`

An effect mounted once — an interval, a subscription, a listener — is stuck with the render that created its closure. Listing the value in the dependencies tears the effect down and back up on every change; omitting it freezes the value. `useLatestRef` is the third way out:

```tsx
import { useEffect } from "react";
import { useLatestRef } from "tempest-react-sdk";

function Poller({ options }: { options: PollOptions }) {
  const optionsRef = useLatestRef(options);

  useEffect(() => {
    const id = setInterval(() => poll(optionsRef.current), 5_000);
    return () => clearInterval(id);
  }, [optionsRef]); // the interval survives every options change — and still reads the latest

  return null;
}
```

!!! note "`useLatestRef` or `useStableCallback`?"
    When the value is a **function you want to call**, use `useStableCallback`: it hands back something callable with a stable identity, instead of making every call site reach through `.current`. `useLatestRef` covers everything else — config objects, state, props.

### Cooldown — `useCountdown`

```tsx
import { useCountdown } from "tempest-react-sdk";

function ResendButton({ lastSentAt }: { lastSentAt: number }) {
  const remaining = useCountdown(60_000, lastSentAt);

  return (
    <button disabled={remaining > 0}>
      {remaining > 0 ? `Resend in ${Math.ceil(remaining / 1000)}s` : "Resend code"}
    </button>
  );
}
```

The hook is built around a **timestamp**, not a counter that decrements. The remaining time is recomputed from `Date.now()` on every tick, so a throttled background tab, a slow frame or a drifting `setInterval` cannot make the countdown disagree with the clock — and remounting the component resumes at the right value instead of restarting. The interval stops at zero rather than running on behind a clamp.

Pass `{ tickMs: 50 }` when the value drives a progress bar; the `1000` default suits a "try again in Ns" label.

### Text revealed character by character — `useTypewriter`

```tsx
import { useMediaQuery, useTypewriter } from "tempest-react-sdk";

function Dialogue({ line }: { line: string }) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const { displayedText, isComplete, skip } = useTypewriter(line, reduced ? 0 : 30);

  return <p onClick={skip}>{displayedText}{isComplete ? "" : "▌"}</p>;
}
```

Changing `text` restarts the reveal. The reset happens **during render**, not in an effect, so the new string never flashes in full for one frame before the animation takes over.

!!! warning "Always give the reader a way out"
    An animation that cannot be skipped is a tax on anyone re-reading or moving fast. Wire `skip` to a click or a key — and handle `prefers-reduced-motion` by passing `speedMs = 0`, which renders everything at once with no conditional branch in the component.

### Disclosure — `useDisclosure`

```tsx
import { useDisclosure, Modal, Button } from "tempest-react-sdk";

function EditPanel() {
  const [opened, { open, close }] = useDisclosure(false);
  return (
    <>
      <Button onClick={open}>Edit</Button>
      <Modal open={opened} onClose={close} title="Edit profile">
        …
      </Modal>
    </>
  );
}
```

The handlers (`open`/`close`/`toggle`) are referentially stable across renders — unlike `useToggle`, it's the right sugar for overlays.

### Clamped counter — `useCounter`

```tsx
import { useCounter, Button } from "tempest-react-sdk";

function Quantity() {
  const [count, { increment, decrement, reset }] = useCounter(1, { min: 1, max: 10 });
  return (
    <>
      <Button onClick={decrement}>−</Button>
      <span>{count}</span>
      <Button onClick={increment}>+</Button>
      <Button onClick={reset}>Reset</Button>
    </>
  );
}
```

`useCounter(initial, { min, max })` clamps the value — `increment`/`decrement`/`set` respect the bounds.

### Draft vs applied — `useDraftFilters`

A **server-side** filter cannot react to every keystroke: each typed character would be a request. The pattern is always the same — a draft the bar edits freely, and an applied value that only changes on click (or Enter).

```tsx
import { Button, Input, useDraftFilters, usePaginatedQuery, type OffsetPage } from "tempest-react-sdk";

interface AppError {
  id: number;
  code: string;
}

async function listErrors(params: Record<string, unknown>): Promise<OffsetPage<AppError>> {
  const response = await fetch(`/api/errors?${new URLSearchParams(params as Record<string, string>)}`);
  return (await response.json()) as OffsetPage<AppError>;
}

export function Logs() {
  const filters = useDraftFilters({ code: "" });
  const errors = usePaginatedQuery<AppError>({
    queryKey: ["errors", filters.applied],
    queryFn: (params) => listErrors({ ...params, ...filters.applied }),
  });

  return (
    <>
      <Input
        label="Code"
        value={filters.draft.code}
        onChange={(e) => filters.set({ code: e.target.value })}
      />
      <Button disabled={!filters.isDirty} onClick={() => filters.apply()}>
        Apply
      </Button>
      <Button variant="ghost" onClick={filters.clear}>
        Clear
      </Button>
      <ul>
        {errors.items.map((error) => (
          <li key={error.id}>
            <Button variant="link" onClick={() => filters.apply({ code: error.code })}>
              {error.code}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
```

- `set(partial)` edits only the draft. `apply()` publishes the draft; `apply(partial)` writes **and** publishes in the same gesture — the "filter by this code" of a table row, which with two `setState`s would read the stale draft.
- `clear()` returns the draft and the applied value to the initial one, **together**: resetting only one leaves a filtered list under an empty bar, or the opposite.
- `isDirty` is `false` right after `apply()` and `clear()` — it is what enables the button.
- `applied` keeps the **same reference** while nobody applies something different, so it can be a `queryKey` without a phantom refetch.

!!! check "The page goes back to 1 on its own"
    Filtering while on page 7 asked for page 7 of a result that now has two, and the screen came back empty. Measured (test in `src/query/use-paginated-query.test.tsx`): before 0.68.0 the requests were `[":page=1", ":page=7", "AUTH:page=7"]`; now they are `[":page=1", ":page=7", "AUTH:page=1"]`. The fix lives in `usePaginatedQuery`, not here: **any** structural change of the `queryKey` resets the page, in the same render — with or without this hook.

!!! tip "Keeping the page yourself? Use `onApply`"
    If the page lives in your own `useState` (or in the URL), `useDraftFilters(EMPTY, { onApply: () => setPage(1) })` — it runs on every `apply()` and `clear()`.

!!! info "No effect in there"
    Applying happens in the event that asked for it, never in a `useEffect` watching the draft. That is what guarantees one request per click.

#### Filter in a bottom sheet — `discard()`

In a bottom sheet the draft lives while the sheet is open: **Cancel** (or tapping outside) throws the edit away, **Clear** zeroes only the draft, and only **Apply** publishes.

```tsx
import { useState } from "react";
import { BottomSheet, Button, Checkbox, useDraftFilters } from "tempest-react-sdk";

interface HerdFilter {
  species: Set<string>;
}

const EMPTY: HerdFilter = { species: new Set() };
const SPECIES = ["sheep", "goat"];

export function HerdFilterSheet() {
  const [open, setOpen] = useState(false);
  const filters = useDraftFilters(EMPTY);

  function openSheet() {
    filters.discard();
    setOpen(true);
  }

  function cancel() {
    filters.discard();
    setOpen(false);
  }

  function toggle(name: string) {
    filters.set((draft) => {
      const species = new Set(draft.species);
      if (species.has(name)) species.delete(name);
      else species.add(name);
      return { species };
    });
  }

  return (
    <>
      <Button onClick={openSheet}>Filters ({filters.applied.species.size})</Button>
      <BottomSheet open={open} onClose={cancel} title="Filter herd">
        {SPECIES.map((name) => (
          <Checkbox
            key={name}
            label={name}
            checked={filters.draft.species.has(name)}
            onChange={() => toggle(name)}
          />
        ))}
        <Button variant="ghost" onClick={() => filters.set(() => EMPTY)}>
          Clear
        </Button>
        <Button
          disabled={!filters.isDirty}
          onClick={() => {
            filters.apply();
            setOpen(false);
          }}
        >
          Apply
        </Button>
      </BottomSheet>
    </>
  );
}
```

- `discard()` returns the draft to the **applied** value, without publishing and without calling `onApply`. Called on open, it makes the sheet show what is in effect, even if someone closed it mid-edit.
- **Clearing without applying is `set(() => EMPTY)`.** The updater replaces the whole draft — `set(EMPTY)` would merge and leave behind an optional key the empty value does not have. There is no `clearDraft()` because the updater already says exactly that; `clear()` is still the "clear and apply" of a filter bar.
- `Set`, `Map` and `Date` in the filter work: `isDirty` and the stability of `applied` compare by content (`Set` members, `Map` keys and values, the `Date` instant). Up to 0.86.0 two different `Set`s compared equal and `apply()` did not publish.
- Objects compare by key **set**, not key count: swapping `{ from: undefined }` for `{ until: undefined }` makes the draft dirty. Up to 0.87.0 the two compared equal, since a missing key reads as `undefined` too.

### List as state — `useListState`

```tsx
import { useListState, Button } from "tempest-react-sdk";

function TodoList() {
  const [items, handlers] = useListState<string>(["Buy bread"]);
  return (
    <>
      <Button onClick={() => handlers.append("New item")}>Add</Button>
      <ul>
        {items.map((item, i) => (
          <li key={i} onClick={() => handlers.remove(i)}>
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}
```

Immutable handlers: `append`/`prepend`/`insert`/`remove`/`reorder`/`setItem`/`setState`/`apply`/`clear`. Use `handlers.reorder({ from, to })` for drag-and-drop.

### Reactive Map and Set — `useMap` / `useSet`

```tsx
import { useMap, useSet } from "tempest-react-sdk";

function SelectionTracker() {
  const selected = useSet<string>();
  const meta = useMap<string, number>();

  return (
    <button
      onClick={() => {
        selected.toggle("a");
        meta.set("clicks", (meta.get("clicks") ?? 0) + 1);
      }}
    >
      {selected.size} selected · {meta.get("clicks") ?? 0} clicks
    </button>
  );
}
```

`useMap` returns `{ map, set, delete, clear, get, has, size }` and `useSet` returns `{ set, add, delete, clear, has, toggle, size }` — each mutation yields a fresh reference and re-renders.

### FIFO queue — `useQueue`

```tsx
import { useQueue, Button } from "tempest-react-sdk";

function Notifications() {
  const { queue, add, cleanQueue, size } = useQueue<string>({ limit: 3 });
  return (
    <>
      <Button onClick={() => add(`msg ${Date.now()}`)}>Enqueue</Button>
      <Button onClick={cleanQueue}>Clear visible ({size})</Button>
      <ul>
        {queue.map((msg, i) => (
          <li key={i}>{msg}</li>
        ))}
      </ul>
    </>
  );
}
```

`useQueue({ initialValues, limit })` keeps up to `limit` items visible in `queue`; the surplus sits in a buffer and surfaces as `cleanQueue` frees space.

### Close on outside click — `useClickOutside`

```tsx
import { useState } from "react";
import { useClickOutside } from "tempest-react-sdk";

function Menu() {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false));
  return open ? (
    <div ref={ref} role="menu">
      …
    </div>
  ) : null;
}
```

`useClickOutside(handler)` returns a ref; the `handler` fires on a `mousedown`/`touchstart` outside the element.

### Title and favicon — `useDocumentTitle` / `useFavicon`

```tsx
import { useDocumentTitle, useFavicon } from "tempest-react-sdk";

function InboxPage({ unread }: { unread: number }) {
  useDocumentTitle(unread > 0 ? `(${unread}) Inbox` : "Inbox");
  useFavicon(unread > 0 ? "/favicon-alert.ico" : "/favicon.ico");
  return <main>…</main>;
}
```

Both are browser-guarded; `useDocumentTitle` restores the previous title on unmount.

### First render — `useIsFirstRender`

```tsx
import { useEffect } from "react";
import { useIsFirstRender } from "tempest-react-sdk";

function Analytics({ query }: { query: string }) {
  const first = useIsFirstRender();
  useEffect(() => {
    if (!first) track("search-refined", { query });
  }, [query, first]);
  return null;
}
```

Returns `true` only on the first render — handy to skip mount-time effects.

### Immersive mode — `useFullscreen`

Fullscreen is the case where keeping the state in your own function **always** lies. `Esc`, the browser's own exit button and F11 pressed during an API session all leave fullscreen without going through your `exit()` — and the `useState` you flipped on the click keeps saying "Leave fullscreen" over a page that is already back to normal.

`useFullscreen` reads the `fullscreenchange` event (plus the `webkitfullscreenchange` variant, which Safari is still the only engine to fire). The state comes from there, never from the return of the call:

```tsx
import { useRef, useState } from "react";
import { Alert, Button, useFullscreen } from "tempest-react-sdk";

export function ImmersiveStage() {
  const stage = useRef<HTMLDivElement>(null);
  const { isFullscreen, supported, toggle } = useFullscreen(stage);
  const [refused, setRefused] = useState(false);

  return (
    <div ref={stage} style={{ background: "black" }}>
      <video src="/lesson.mp4" controls />

      {refused ? <Alert variant="warning">The browser refused fullscreen.</Alert> : null}

      {supported ? (
        <Button
          onClick={() => {
            setRefused(false);
            toggle().catch(() => setRefused(true));
          }}
        >
          {isFullscreen ? "Leave fullscreen" : "Fullscreen"}
        </Button>
      ) : null}
    </div>
  );
}
```

Three things are going on there:

- **`isFullscreen`** is identity between your element and the one the browser is presenting. Leaving with `Esc` drops the flag without you doing anything; a `<video>` inside your stage going fullscreen on its own does **not** count, because the element being painted is not yours.
- **`supported`** comes from `isFullscreenSupported()` — the same function exported standalone, for checking outside a component. It is `false` in two situations that only the flag tells apart: the API does not exist (older WebKit, iOS outside `<video>`) **and** the API exists but is switched off, which is what an `<iframe>` without `allowfullscreen` reports. Hiding the button beats rendering one that does nothing.
- **`toggle()` is async and can reject.** The rejection is propagated on purpose, so handle it — without the `.catch()` it becomes an unhandled rejection in the console.

With no `ref`, the target is the whole page (`document.documentElement`); `enter()` and `exit()` exist separately for when the button is not a toggle.

!!! warning "Only inside a user gesture"
    `requestFullscreen` is only accepted from a click, tap or key press. Calling `enter()` in a mount `useEffect` rejects with a `TypeError` in every modern browser — and that is why the rejection reaches you instead of being swallowed: a button that did nothing has to say why.

!!! note "F11 is a different thing"
    The browser's own fullscreen (F11) does **not** go through the Fullscreen API: `document.fullscreenElement` stays `null` and no event fires, so `isFullscreen` stays `false` for an F11 session. The other direction does hold: F11 pressed during an API fullscreen **leaves** it and fires the event, which is exactly the case the hook covers.

!!! tip "Overlays in fullscreen already work on their own"
    You do not need this hook for `<Modal>`, `<Drawer>` or toasts: the SDK's `<Portal>` follows the fullscreen element by itself — including moving an already-open dialog when fullscreen starts. See [Fullscreen](./components/overlay.md#fullscreen).

### Push-to-talk — `usePushToTalk`

Holding a key to transmit looks like `keydown`/`keyup` and is not. Three things go wrong, and all three only show up in real use:

```tsx
import { usePushToTalk, pushToTalkKeyLabel, PUSH_TO_TALK_KEYS } from "tempest-react-sdk";

export function VoiceBar({ track }: { track: MediaStreamTrack }) {
  const [key, setKey] = useState("Space");

  usePushToTalk({
    code: key,
    onDown: () => (track.enabled = true),
    onUp: () => (track.enabled = false),
  });

  return (
    <p>
      Hold <kbd>{pushToTalkKeyLabel(key)}</kbd> to talk.
    </p>
  );
}
```

- **`blur` releases**, and it is not an edge case: alt-tabbing with the key held means the browser **never** sees the `keyup`, and the microphone stays open for as long as the person is looking at another window — exactly what push-to-talk exists to prevent. Unmounting releases for the same reason.
- **Auto-repeat is ignored** (`event.repeat`), otherwise a held key fires `onDown` at the keyboard's repeat rate.
- **A text field wins — on the way down.** With the focus in an `<input>`, `<textarea>`, `<select>` or a `contenteditable`, the key passes straight through: without that, Space as PTT means you cannot type a space in the chat, because the handler called `preventDefault`. On the way **up** the guard is a different one: it releases if a hold was in progress, and only then swallows the key. `keyup` goes to whatever is focused **when the key rises**, not to what was focused when it fell — so holding Space over the page and clicking into an `<input>` before letting go delivers the `keyup` into the field, and a field guard there would swallow the release and leave the microphone open.

`PUSH_TO_TALK_KEYS` is the list for a settings picker, `DEFAULT_PUSH_TO_TALK_KEY` (`"Space"`) the value to seed the preference with before anyone chooses, and `pushToTalkKeyLabel(code)` the label — a raw `KeyboardEvent.code` is not something to show a person.

!!! note "`code`, not `key`"
    The binding uses `KeyboardEvent.code`, which is the **physical** key: on an ABNT2 keyboard the `key` reported for the backquote position is not what a US layout reports, while `Backquote` is the same key on both.

!!! tip "`enabled: false` to switch it off without unmounting"
    Toggling between an open microphone and push-to-talk is `enabled`. Turning it off **releases first**, so flipping the switch with the key held does not leave `onUp` unfired.

## PWA & pointer gestures

### Install prompt with fallback — `useInstallPrompt`

`useBeforeInstallPrompt` (above) only captures the Chromium `beforeinstallprompt` event. But half of your users are on iOS Safari (which never fires it) or on an Android Chromium fork that stripped the API. `useInstallPrompt` resolves **which strategy** to offer, in a single `method`:

```tsx
import { useInstallPrompt } from "tempest-react-sdk";

function InstallButton() {
  const { method, install, openInChromeIntent } = useInstallPrompt();

  if (method === "native")
    return <button onClick={install}>Install app</button>;
  if (method === "ios")
    return <p>Tap Share → Add to Home Screen</p>;
  if (method === "open-in-browser")
    return openInChromeIntent ? (
      <a href={openInChromeIntent}>Open in Chrome to install</a>
    ) : (
      <p>Tap ⋯ → Open in Safari</p>
    );
  if (method === "manual")
    return openInChromeIntent ? (
      <a href={openInChromeIntent}>Open in Chrome to install</a>
    ) : (
      <p>Use the browser menu → Install app</p>
    );
  return null; // "none" — already installed or unsupported runtime
}
```

`method` resolves in this order — the first match wins:

| `method`            | When                                                                                                     | What to show |
| ------------------- | -------------------------------------------------------------------------------------------------------- | ------------ |
| `"none"`            | Already running as an installed PWA (standalone display mode), installed from this tab (`accepted` in the prompt or `appinstalled`), or the decline cooldown is active. | Nothing. |
| `"native"`          | The `beforeinstallprompt` event arrived.                                                                 | A button that calls `install()`. |
| `"open-in-browser"` | An app's embedded browser (Instagram, WhatsApp, Facebook, Messenger, TikTok, LinkedIn, Snapchat, LINE, Telegram…), on iOS **and** Android — see `isInAppBrowser()` below. | A way out to the browser: "⋯ → Open in Safari" on iPhone, the `openInChromeIntent` link on Android, and a "Copy link". |
| `"ios"`             | iOS/iPadOS outside an app — Safari, and also Chrome (`CriOS`), Firefox (`FxiOS`) and Edge (`EdgiOS`), which install through Share since iOS 16.4. | Share → Add to Home Screen. |
| `"manual"`          | A Chromium fork without the API, **or** no event arrived within `manualFallbackDelayMs` (3 s by default). | Generic browser-menu instructions. |

The session's install is only forgotten when the browser fires a fresh `beforeinstallprompt`.

!!! info "Why `open-in-browser` and not `ios-in-app`"
    The name states the **action** the UI has to drive, like `"native"` and `"manual"`: getting the user out of the embedded browser. And it holds on both platforms — on Android, Instagram's web view never fires `beforeinstallprompt` either. Up to v0.88.0 every iPhone UA resolved to `"ios"`, WhatsApp's and Instagram's included, sending people to look for an **Add to Home Screen** only Safari has; on Android the same case sat on `"none"` for 3 s and then pointed at a menu with no install entry.

When the user declines, the hook stores a timestamp in `localStorage` and hides the CTA for `declineCooldownMs` (7 days by default). It's all pluggable and browser-guarded:

| Option                  | Default                         | What it does                                          |
| ----------------------- | ------------------------------- | ----------------------------------------------------- |
| `declineStorageKey`     | `"tempest:install-declined-at"` | `localStorage` key for the decline timestamp.         |
| `declineCooldownMs`     | `604800000` (7 days)            | How long the CTA stays hidden after a decline.        |
| `manualFallbackDelayMs` | `3000`                          | How long to wait for `beforeinstallprompt` before falling back to `"manual"`. |

!!! info "Environment helpers exported separately"
    The pure functions behind the hook are exported too — useful on their own: `isIOS()`, `isAndroid()`, `isAndroidWithoutPromptApi()` (Mi/UC/Opera Mini/Huawei/KaiOS), `isStandalone()`, and `buildOpenInChromeIntent()` (builds an `intent://` URL that reopens the page in Android Chrome, with a Play Store fallback). The `BeforeInstallPromptEvent` type ships from the SDK as well.

### App embedded browser — `isInAppBrowser`

`isInAppBrowser()` tells whether the page runs inside an app's embedded browser rather than a real browser. It is useful outside the install flow too: Web Push on iPhone requires the app installed from Safari, so inside Instagram it is out of reach.

```tsx
import { isInAppBrowser } from "tempest-react-sdk";

export function PushNotice() {
    if (!isInAppBrowser()) return null;
    return <p>To get notifications, open this page in Safari or Chrome.</p>;
}
```

Detection uses three signals, in this order:

1. **The app's user-agent token**, from the exported `IN_APP_BROWSERS` list (`{ id, name, pattern }`): `FBAN`/`FBAV`/`FB_IAB`/`MetaIAB` (Facebook and Messenger), `Instagram`, `Barcelona` (Threads), `WAiOS`/`WA4A` (WhatsApp), `Line/`, `musical_ly`/`BytedanceWebview`/`trill_` (TikTok), `LinkedInApp`, `Snapchat/`, `Twitter for`, `MicroMessenger/` (WeChat).
2. **Telegram**, which adds no UA token: by the globals its web view injects (`TelegramWebviewProxy` and friends).
3. **On iOS**, a WebKit UA with **no `Safari/` at all** — catches the `WKWebView` of an app not on the list (KakaoTalk, Zalo). Safari, Chrome, Firefox and Edge on iOS all send `Safari/`, so they are unaffected. Skipped in standalone mode.

!!! note "A missing `Safari/` alone is not enough"
    Most of these apps' current UAs carry `Safari/`: WhatsApp (`… Safari/604.1 [WAiOS/2.26.31]`), Instagram 393 (`… Safari/604.1)`), Facebook (`… Safari/604.1 MetaIAB Facebook`), TikTok (`… Safari/604.1 trill_43.0.0 …`) and Snapchat (`like Safari/…`). That is why the token comes first. The tested UAs are copied unedited from the `ua-parser-js` and `inapp-spy` fixtures, with the source next to each one in `src/hooks/in-app-browser.test.tsx`.

A Capacitor/Cordova shell is a `WKWebView` too and matches signal 3 — such an app should not show an install invitation anyway.

### Long-press that returns handlers — `useLongPressHandlers`

`useLongPress(ref, fn)` (in the **DOM / viewport** table above) attaches pointer listeners to a `ref`. When you'd rather **spread handlers** onto an element and also suppress the click that follows a long-press, use `useLongPressHandlers`:

```tsx
import { useLongPressHandlers } from "tempest-react-sdk";

function AnimalCard({ id }: { id: string }) {
  const longPress = useLongPressHandlers(() => enterSelectionMode(id), {
    delayMs: 500,
  });

  return (
    <button
      {...longPress}
      onClick={() => {
        if (longPress.wasLongPress()) return; // guard the post-hold click
        openDetails(id);
      }}
    >
      Animal {id}
    </button>
  );
}

declare function enterSelectionMode(id: string): void;
declare function openDetails(id: string): void;
```

It fires `onLongPress` once after `delayMs` (mouse or touch), cancels on release/move, and wires `contextmenu` so a desktop right-click opens selection mode just like an Android long-press. `wasLongPress()` reports whether the last interaction was a long-press — use it in `onClick` to avoid navigating twice. Pass `{ disabled: true }` to make the handlers inert.

### Drag to reorder — `useSortable`

Drag-to-reorder, with a **keyboard path of equal standing**. The hook owns interaction only: it never touches your data. `onReorder` fires **once** per committed move and you apply it, typically with `moveItem`.

```tsx
import { moveItem, useSortable } from "tempest-react-sdk";
import { useState } from "react";

export function BacklogPriority() {
  const [items, setItems] = useState(["Fix login", "CSV export", "Dark mode"]);

  const sortable = useSortable({
    itemCount: items.length,
    roleDescription: "Sortable item",
    onReorder: ({ from, to }) => setItems((current) => moveItem(current, from, to)),
  });

  return (
    <ul {...sortable.getListProps()} aria-label="Priority" ref={sortable.setContainer}>
      {items.map((item, index) => (
        <li
          key={item}
          {...sortable.getItemProps(index)}
          className={index === sortable.overIndex ? "highlight" : undefined}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}
```

| Field | Type | What it is |
| --- | --- | --- |
| `activeIndex` | `number \| null` | Index being dragged, or `null` when idle |
| `overIndex` | `number \| null` | Where it would land if dropped now — use it to draw the indicator |
| `getItemProps(index)` | props | Spread on each item (pointer, keyboard, `role="option"`, `tabIndex`) |
| `getListProps()` | props | Spread on the container (`role="listbox"`) |
| `setContainer` | callback ref | Point it at the container: that is where hit-testing looks for items |
| `cancel()` | `() => void` | Aborts the drag without reordering |

**Keyboard**: `Space` picks the item up · arrows move it · `Space`/`Enter` drop it · `Escape` cancels.

!!! warning "A reorder that only works by dragging excludes keyboard users"
    That is where most drag-and-drop implementations fail. Here the keyboard path is not an extra: same state (`activeIndex`/`overIndex`), same commit, same `onReorder`. `role="listbox"` + `role="option"` + `aria-roledescription` are what make a screen reader announce the list as sortable.

!!! info "One `onReorder` per move, not per frame"
    The hook does **not** call `onReorder` mid-drag. If it did, a controlled list would re-render on every `pointermove` — and the indices would shift underneath the drag itself. You draw the preview from `overIndex`; the mutation happens once, on release.

!!! tip "Rows of different heights work"
    Hit-testing reads the live rects of the `[data-sortable-index]` children instead of assuming a fixed row height. Changing `itemCount` mid-drag **cancels** it: the list no longer has the indices the drag was based on, and committing would move the wrong row.

## Recap

- Granular, independent, tree-shakeable hooks — import only what you use.
- The browser-facing ones are browser-guarded: they return a default on the server and hydrate after mount.
- `useToggle` returns `[value, { toggle, setTrue, setFalse, set }]` — the second item is an object.
- `useDisclosure`/`useCounter`/`useListState` return a `[state, handlers]` tuple; `useMap`/`useSet`/`useQueue` return a single object.
- `useAsync` is the cache-less primitive; for server data with caching use React Query.
- Watch the dependency arrays: `useStableCallback` to avoid re-runs, explicit deps everywhere else.

## See also

- [Components](./components.md) — `<Show>` / `<Hide>` use `useBreakpoint` under the hood
- [Theme](./theme.md) — `useMediaQuery` for programmatic responsiveness
- [Query](./query.md) — React Query when you need server cache
- [Forms](./forms.md) — `useDebounce` on search fields, `useAsync` on submit
