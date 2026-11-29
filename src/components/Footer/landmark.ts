import { createContext } from "react";

/**
 * `true` while a component renders inside an ancestor that already is the page's
 * `<footer>` landmark.
 *
 * `AppShell` wraps its `footer` slot in a `<footer>` so plain content (a
 * `<small>© 2026</small>`) still gives the document a `contentinfo` landmark.
 * `Footer` reads this to render its root as a `<div>` there: a `<footer>` inside
 * a `<footer>` is invalid HTML and exposes two `contentinfo` landmarks, which
 * axe reports as `landmark-no-duplicate-contentinfo`. A context rather than an
 * element-type check on the slot, so an app component that wraps `<Footer>` is
 * covered too.
 *
 * Kept out of `Footer.tsx` so `AppShell` can provide it without importing the
 * component, and out of the public barrel because it is wiring between two SDK
 * components, not API.
 *
 * @internal
 */
export const FooterLandmarkContext = createContext<boolean>(false);
