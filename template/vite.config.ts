import {
    createViteConfig,
    tempestCsp,
    tempestStyles,
    tempestThemeInit,
} from "tempest-react-sdk/vite";

// One call wires `@vitejs/plugin-react`, the `@` → `src` alias and dev-server
// defaults. Override anything (proxy, port, build target) inline.
//
// `tempestCsp()` writes a Content-Security-Policy into index.html, in dev and in
// the build alike. Its `connect-src` comes from every URL-valued VITE_* variable
// (VITE_API_URL, …), so an origin you call at runtime has to live in `.env` or
// in `tempestCsp({ connect: [...] })` — a missing one fails as
// `TypeError: Failed to fetch`, with a CSP error in the browser console.
//
// `tempestThemeInit()` inlines the anti-flash theme script at the top of
// <head>, so a user who picked dark never sees a light first frame. It reads
// the same `storageKey`/`defaultTheme` as the ThemeProvider in `AppProviders`:
// change one, change the other. `tempestCsp()` allows it by hash.
//
// `tempestStyles()` cuts `tempest-react-sdk/styles/auto.css` (imported in
// src/main.tsx) to the tokens and sheets of the components the app imports. Under
// `npm run dev` it serves the whole token sheet, so a component added while the
// server runs is styled without a restart. `reset: "global"` because the SDK owns
// this page: the default ("scoped") leaves html/body to an app with its own reset.
export default createViteConfig({
    // proxy: { "/api": "http://127.0.0.1:8000" },
    plugins: [tempestStyles({ reset: "global" }), tempestThemeInit(), tempestCsp()],
});
