import type { HTMLAttributes, MouseEvent, ReactNode } from "react";
import { SearchX } from "lucide-react";
import {
    useHref,
    useInRouterContext,
    useLinkClickHandler,
    useLocation,
    useNavigate,
} from "react-router";
import { NOT_FOUND_PAGE_MESSAGES } from "@/i18n/messages/status-pages";
import { useTempestText } from "@/i18n/use-tempest-text";
import { vettedHref } from "@/utils/safe-url";
import { Button } from "../Button";
import { StatusPage } from "../StatusPage";
import type { StatusPageHeadingLevel } from "../StatusPage";

export interface NotFoundPageProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
    /** Heading. Default `tempest.notFound.title` ("Página não encontrada" / "Page not found"). */
    title?: ReactNode;
    /** Sentence under the heading. Default `tempest.notFound.description`. */
    description?: ReactNode;
    /** Icon or illustration above the heading. Default a "search off" icon; `null` hides it. */
    icon?: ReactNode;
    /**
     * Where "Voltar ao início" goes. Default `"/"`. Inside a router it is a router
     * link that replaces the broken entry without reloading the page; outside one,
     * a plain link. Vetted with `safeLinkUrl`: a rejected destination hides the
     * button unless `onGoHome` is set.
     */
    homeHref?: string;
    /** Label of the home action. Default `tempest.notFound.home` ("Voltar ao início" / "Back to home"). */
    homeLabel?: string;
    /** Label of the back action. Default `tempest.notFound.back` ("Voltar" / "Go back"). */
    backLabel?: string;
    /** Show the requested path under the description, for support tickets. Default `false`. */
    showPath?: boolean;
    /** The path to show. Default the router's `location.pathname`, or `window.location.pathname` outside a router. */
    path?: string;
    /** Replaces the home navigation; the home action becomes a `<button>`. */
    onGoHome?: () => void;
    /** Replaces the back navigation (`navigate(-1)`, or `history.back()` outside a router). */
    onGoBack?: () => void;
    /**
     * Show "Voltar" when there is somewhere to go back to — an in-app entry inside a
     * router, any history entry outside one — or `onGoBack` is set. Default `true`.
     */
    showBack?: boolean;
    /** Root element; see `StatusPage`'s `as`. Default `"main"`, or `"div"` inside `AppShell`. */
    as?: "main" | "div";
    /** Heading level of the title. Default `1`; lower it when the page is embedded under another `<h1>`. */
    headingLevel?: StatusPageHeadingLevel;
}

/** What the page needs from navigation, from the router or from the document. */
interface NotFoundNavigation {
    pathname: string;
    canGoBack: boolean;
    goBack: () => void;
    homeHref: string | undefined;
    onHomeClick: ((event: MouseEvent<HTMLAnchorElement>) => void) | undefined;
}

/**
 * The page for a route nothing matched — the `path: "*"` route of the router.
 *
 * Same name, props and defaults as `NotFoundPage` in `tempest-react-native-sdk`
 * (where it is Expo Router's `+not-found`). What differs is the navigation: inside
 * a `react-router` router, home is a real `<a href>` whose plain left click is a
 * client-side `navigate(homeHref, { replace: true })` — no reload, and the broken
 * entry leaves the history, as `router.replace` does on native — while a middle
 * click or Ctrl+click still opens a tab. "Voltar" shows only when the router has an
 * in-app entry to return to (`location.key !== "default"`), so a deep link that
 * landed on the 404 does not offer a back button that leaves the app.
 *
 * Outside a router the page still works: plain link home, `history.back()`, and
 * the path from `window.location`. The two hook sets are split into two
 * components because `useLocation` throws outside a router and hooks cannot be
 * called conditionally.
 *
 * @example
 * const routes = defineRoutes([
 *     { path: "/", element: <Home /> },
 *     { path: "*", element: <NotFoundPage showPath /> },
 * ]);
 */
export function NotFoundPage(props: NotFoundPageProps): ReactNode {
    return useInRouterContext() ? (
        <RoutedNotFoundPage {...props} />
    ) : (
        <NotFoundPageView {...props} navigation={documentNavigation(props.homeHref ?? "/")} />
    );
}

/**
 * Navigation read from the browser document, for a page rendered outside a router.
 *
 * @param homeHref - The home destination as given.
 * @returns The document's path, history and a plain home link.
 */
function documentNavigation(homeHref: string): NotFoundNavigation {
    const location = typeof window === "undefined" ? undefined : window.location;
    return {
        pathname: location?.pathname ?? "",
        canGoBack: typeof window !== "undefined" && window.history.length > 1,
        goBack: () => window.history.back(),
        homeHref: vettedHref(homeHref),
        onHomeClick: undefined,
    };
}

/**
 * The page inside a router: path, back and home come from `react-router`.
 *
 * @param props - The page props.
 * @returns The page.
 */
function RoutedNotFoundPage(props: NotFoundPageProps): ReactNode {
    const vetted = vettedHref(props.homeHref ?? "/");
    const target = vetted ?? "/";
    const location = useLocation();
    const navigate = useNavigate();
    const href = useHref(target);
    const onHomeClick = useLinkClickHandler<HTMLAnchorElement>(target, { replace: true });
    return (
        <NotFoundPageView
            {...props}
            navigation={{
                pathname: location.pathname,
                canGoBack: location.key !== "default",
                goBack: () => void navigate(-1),
                homeHref: vetted === undefined ? undefined : href,
                onHomeClick,
            }}
        />
    );
}

/**
 * The page itself, given its navigation.
 *
 * @param props - The page props plus the resolved navigation.
 * @returns The page.
 */
function NotFoundPageView({
    title,
    description,
    icon,
    homeHref: _homeHref,
    homeLabel,
    backLabel,
    showPath = false,
    path,
    onGoHome,
    onGoBack,
    showBack = true,
    navigation,
    ...props
}: NotFoundPageProps & { navigation: NotFoundNavigation }): ReactNode {
    const text = useTempestText(NOT_FOUND_PAGE_MESSAGES);
    const shownPath = path ?? navigation.pathname;
    const canGoBack = showBack && (onGoBack !== undefined || navigation.canGoBack);
    const home = homeLabel ?? text.t("tempest.notFound.home");
    const homeAction =
        onGoHome !== undefined ? (
            <Button onClick={onGoHome}>{home}</Button>
        ) : navigation.homeHref !== undefined ? (
            <Button href={navigation.homeHref} onClick={navigation.onHomeClick}>
                {home}
            </Button>
        ) : null;
    return (
        <StatusPage
            {...props}
            icon={icon === undefined ? <SearchX /> : icon}
            title={title ?? text.t("tempest.notFound.title")}
            description={
                description === undefined ? text.t("tempest.notFound.description") : description
            }
            meta={
                showPath && shownPath ? (
                    <>
                        <span>{text.t("tempest.notFound.path")}</span>
                        <code>{shownPath}</code>
                    </>
                ) : undefined
            }
            actions={
                homeAction || canGoBack ? (
                    <>
                        {homeAction}
                        {canGoBack && (
                            <Button variant="secondary" onClick={onGoBack ?? navigation.goBack}>
                                {backLabel ?? text.t("tempest.notFound.back")}
                            </Button>
                        )}
                    </>
                ) : undefined
            }
        />
    );
}
