import { useContext, useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";
import { routeLinkClick } from "@/utils/link-click";
import { vettedHref } from "@/utils/safe-url";
import { FooterLandmarkContext } from "./landmark";
import styles from "./Footer.module.css";

/**
 * Visual tone of a {@link Footer}. Same names and values as `NavbarTone`, so a
 * footer can match the app's top bar with the same word.
 *
 * - `"surface"` — the page's surface and text; links in `--tempest-text-muted`.
 * - `"primary"` — the brand fill with `--tempest-primary-foreground` ink. Links,
 *   headings and the focus ring all follow the ink (`currentColor`), because
 *   muted text and the theme's focus ring do not reach contrast over the brand
 *   fill (1.59:1 and 1.41:1 over `#0066ff`, measured for `Navbar`).
 * - `"inverse"` — the inverse surface (`data-tempest-tone="inverse"`); every
 *   token inside the footer inverts with it. Needs
 *   `tempest-react-sdk/styles/inverse.css` or `createTheme({ inverse })`.
 * - `"transparent"` — no background; the text inherits.
 */
export type FooterTone = "surface" | "primary" | "inverse" | "transparent";

/** One link in a {@link FooterColumn}. */
export interface FooterLink {
    /** Visible text of the link. */
    label: ReactNode;
    /**
     * Destination. Checked against `safeLinkUrl`'s allowlist like every other
     * link-rendering component: a scheme outside `http:`/`https:`/`mailto:`/
     * `tel:`/`sms:` (a `javascript:` URL from API data) renders the entry as
     * plain text — or as a button when `onSelect` is set — so it never reaches
     * the DOM as a clickable `href` under React 18.
     */
    href: string;
    /**
     * Hands a plain primary click to the app (its router) instead of a full
     * document reload, the same contract as `NavigationMenu`'s `onSelect`
     * (#612). Modified clicks (ctrl/meta/shift/alt, middle button) stay with the
     * browser, so "open in new tab" keeps working.
     */
    onSelect?: () => void;
}

/** A titled group of links, rendered as its own `<nav>`. */
export interface FooterColumn {
    /**
     * Heading of the column. Rendered as an `<h2>` and used, through
     * `aria-labelledby`, as the accessible name of the column's `<nav>` — so a
     * screen-reader user's landmark list reads "Produto, navigation" rather than
     * N unnamed navigations.
     */
    title: ReactNode;
    /** Links of the column, in order. */
    links: FooterLink[];
}

export interface FooterProps extends HTMLAttributes<HTMLElement> {
    /** Top-left slot — logo, product name and a tagline. */
    brand?: ReactNode;
    /**
     * Columns of links. Side by side from 640px up; stacked in a single column
     * below it, where two 150px columns would wrap most labels.
     */
    columns?: FooterColumn[];
    /**
     * Slot for social links/icons, placed at the end of the bottom row. A bare
     * `<a>` here takes the footer's link colour (and the ink under `"primary"`);
     * the rule sits at element specificity, so a classed link such as a
     * `Button` with `href` keeps its own colours.
     */
    social?: ReactNode;
    /**
     * Bottom row — copyright, legal links. Separated from the columns by a rule.
     * Bare `<a>` elements follow the footer's link colour, as in `social`.
     */
    bottom?: ReactNode;
    /** Visual tone. Default `"surface"`. Same values as `Navbar`'s `tone`. */
    tone?: FooterTone;
    /** Renders a thin top border. Default `true`, mirroring `Navbar`'s bottom one. */
    bordered?: boolean;
    /** Free layout, rendered after the columns and before the bottom row. */
    children?: ReactNode;
}

/**
 * Renders one footer link, vetted. Unsafe `href` with `onSelect` becomes a
 * button; without it, plain text — a dead entry beats a script URL.
 *
 * @param props.link - The link to render.
 * @returns The anchor, button or text node.
 */
function FooterLinkItem({ link }: { link: FooterLink }): ReactNode {
    const href = vettedHref(link.href);
    if (href) {
        return (
            <a
                href={href}
                className={styles.link}
                onClick={(event) => {
                    routeLinkClick(event, link.onSelect);
                }}
            >
                {link.label}
            </a>
        );
    }
    if (link.onSelect) {
        return (
            <button type="button" className={styles.link} onClick={link.onSelect}>
                {link.label}
            </button>
        );
    }
    return <span className={styles.text}>{link.label}</span>;
}

/**
 * Renders one titled column as a `<nav>` named by its heading.
 *
 * @param props.column - The column to render.
 * @returns The column's navigation landmark.
 */
function FooterColumnNav({ column }: { column: FooterColumn }): ReactNode {
    const headingId = useId();
    return (
        <nav className={styles.column} aria-labelledby={headingId}>
            <h2 id={headingId} className={styles.heading}>
                {column.title}
            </h2>
            <ul className={styles.links}>
                {column.links.map((link, index) => (
                    <li key={index}>
                        <FooterLinkItem link={link} />
                    </li>
                ))}
            </ul>
        </nav>
    );
}

/**
 * App footer: brand, columns of links, social slot and a bottom row
 * (copyright, legal), with the same `tone`/`bordered` vocabulary as `Navbar`.
 *
 * The root is a `<footer>`, so at document level the page gets its
 * `contentinfo` landmark. Inside `AppShell`'s `footer` slot — which already is a
 * `<footer>` so plain content gets the landmark too — the root renders as a
 * `<div>` instead: one `contentinfo`, no `<footer>` nested in a `<footer>`.
 *
 * The bottom padding includes `env(safe-area-inset-bottom)`, because a footer
 * is the last thing on the page and on a phone with a home indicator its last
 * line would otherwise sit under it.
 *
 * @example
 * <Footer
 *     brand={<strong>Tempest</strong>}
 *     columns={[
 *         { title: "Produto", links: [{ label: "Preços", href: "/precos" }] },
 *         { title: "Empresa", links: [{ label: "Sobre", href: "/sobre" }] },
 *     ]}
 *     bottom={<small>© 2026 Tempest</small>}
 * />
 */
export function Footer({
    brand,
    columns,
    social,
    bottom,
    tone = "surface",
    bordered = true,
    className,
    children,
    ...props
}: FooterProps) {
    const insideLandmark = useContext(FooterLandmarkContext);
    const Root = insideLandmark ? "div" : "footer";
    const hasColumns = Boolean(columns && columns.length > 0);
    const hasTop = Boolean(brand) || hasColumns;
    const hasBottom = Boolean(bottom) || Boolean(social);
    return (
        <Root
            className={cn(styles.footer, styles[tone], bordered && styles.bordered, className)}
            data-tempest-tone={tone === "inverse" ? "inverse" : undefined}
            {...props}
        >
            {hasTop && (
                <div className={styles.top}>
                    {brand && <div className={styles.brand}>{brand}</div>}
                    {hasColumns && (
                        <div className={styles.columns}>
                            {columns?.map((column, index) => (
                                <FooterColumnNav key={index} column={column} />
                            ))}
                        </div>
                    )}
                </div>
            )}
            {children}
            {hasBottom && (
                <div
                    className={cn(styles.bottom, (hasTop || Boolean(children)) && styles.separated)}
                >
                    {bottom && <div className={styles.legal}>{bottom}</div>}
                    {social && <div className={styles.social}>{social}</div>}
                </div>
            )}
        </Root>
    );
}
