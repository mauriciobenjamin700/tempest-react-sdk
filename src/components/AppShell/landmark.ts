import { createContext } from "react";

/**
 * `true` while a component renders inside `AppShell`'s content area, which
 * already is the page's `<main>` landmark.
 *
 * `Page` and `AuthPage` read this to render their root as a `<div>` there. The
 * documented composition `<AppShell><Page title="…" /></AppShell>` used to put a
 * `<main>` inside a `<main>`, which axe reports as `landmark-no-duplicate-main`,
 * `landmark-main-is-top-level` and `landmark-unique`, and which leaves a screen
 * reader with two "main" regions and an ambiguous skip link (#856). An explicit
 * `as` on either component still wins. Same shape as the `Footer` one.
 *
 * Kept out of the public barrel because it is wiring between SDK components, not
 * API.
 *
 * @internal
 */
export const MainLandmarkContext = createContext<boolean>(false);
