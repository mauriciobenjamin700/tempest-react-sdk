import type { CSSProperties, ReactNode } from "react";
import { CloudOff } from "lucide-react";
import { MemoryRouter } from "react-router";
import {
    Button,
    ErrorPage,
    ForceUpdatePage,
    MaintenancePage,
    NotFoundPage,
    StatusPage,
    TempestApiError,
    useToast,
} from "tempest-react-sdk";

/**
 * The frame each full-screen page is shown in.
 *
 * The pages fill the viewport as `<main>`; here they render as `<div>` with a fixed
 * height inside a bordered frame, so four of them fit in one section.
 */
const FRAME: CSSProperties = {
    border: "1px solid var(--tempest-border)",
    borderRadius: "var(--tempest-radius-lg)",
    overflow: "hidden",
    marginBottom: "var(--tempest-space-2)",
};

const PAGE: CSSProperties = { minHeight: 440 };

const NOT_FOUND_SNIPPET = `{ path: "*", element: <NotFoundPage showPath /> }`;

const ERROR_SNIPPET = `<ErrorBoundary fallback={ErrorPage}>
    <App />
</ErrorBoundary>

<ErrorPage error={error} reset={reset} homeHref="/" showDetails={import.meta.env.DEV} />`;

const FORCE_UPDATE_SNIPPET = `if (compareVersions(APP_VERSION, config.minimumVersion) < 0) {
    return (
        <ForceUpdatePage
            currentVersion={APP_VERSION}
            minimumVersion={config.minimumVersion}
            onUpdate={updateAvailable ? applyUpdate : undefined}
        />
    );
}`;

const MAINTENANCE_SNIPPET = `<MaintenancePage
    until={retryAt}
    onRetry={() => health.refetch()}
    statusUrl="https://status.example.com"
/>`;

const STATUS_SNIPPET = `<StatusPage
    icon={<CloudOff />}
    title="Sem conexão"
    description="Verifique sua internet e tente de novo."
    actions={<Button onClick={retry}>Tentar de novo</Button>}
/>`;

/** A captured crash with a stack, for the details demo. */
const CRASH = (() => {
    const error = new TypeError("Cannot read properties of undefined (reading 'total')");
    error.stack =
        "TypeError: Cannot read properties of undefined (reading 'total')\n" +
        "    at OrderSummary (OrderSummary.tsx:42:18)\n" +
        "    at renderWithHooks (react-dom.development.js:16305:18)";
    return error;
})();

/**
 * One page in its frame, with the snippet under it.
 *
 * @param props - The frame's id, the page and its snippet.
 * @returns The framed page.
 */
function Framed({ id, code, children }: { id: string; code: string; children: ReactNode }) {
    return (
        <>
            <div style={FRAME} id={id}>
                {children}
            </div>
            <pre className="example-code" tabIndex={0} style={{ marginBottom: 24 }}>
                <code>{code}</code>
            </pre>
        </>
    );
}

/** The four full-screen status pages and the shell they share. */
export function StatusPagesSection() {
    const toast = useToast();

    return (
        <section className="gallery-section" id="status-pages">
            <h3>Telas de estado</h3>
            <p className="description">
                <code>NotFoundPage</code>, <code>ErrorPage</code>, <code>ForceUpdatePage</code> e{" "}
                <code>MaintenancePage</code> são páginas de tela cheia prontas, sobre a casca{" "}
                <code>StatusPage</code>. Mesmos nomes e props do SDK nativo. Os botões aqui só
                disparam um toast.
            </p>

            <MemoryRouter initialEntries={["/pedidos/42/editar"]}>
                <Framed id="status-not-found" code={NOT_FOUND_SNIPPET}>
                    <NotFoundPage
                        as="div"
                        headingLevel={4}
                        style={PAGE}
                        showPath
                        onGoHome={() => toast.info("Voltar ao início")}
                    />
                </Framed>
            </MemoryRouter>

            <Framed id="status-error" code={ERROR_SNIPPET}>
                <ErrorPage
                    as="div"
                    headingLevel={4}
                    style={PAGE}
                    error={CRASH}
                    showDetails
                    onRetry={() => toast.info("Tentar de novo")}
                    onGoHome={() => toast.info("Voltar ao início")}
                />
            </Framed>

            <Framed
                id="status-error-503"
                code={`<ErrorPage error={new TempestApiError({ status: 503, detail: "down" })} />`}
            >
                <ErrorPage
                    as="div"
                    headingLevel={4}
                    style={PAGE}
                    error={new TempestApiError({ status: 503, detail: "Service Unavailable" })}
                    onRetry={() => toast.info("Tentar de novo")}
                />
            </Framed>

            <Framed id="status-force-update" code={FORCE_UPDATE_SNIPPET}>
                <ForceUpdatePage
                    as="div"
                    headingLevel={4}
                    style={PAGE}
                    currentVersion="1.4.2"
                    minimumVersion="2.0.0"
                    dismissible
                    onDismiss={() => toast.info("Agora não")}
                    onUpdate={() => new Promise((resolve) => setTimeout(resolve, 1200))}
                />
            </Framed>

            <Framed id="status-maintenance" code={MAINTENANCE_SNIPPET}>
                <MaintenancePage
                    as="div"
                    headingLevel={4}
                    style={PAGE}
                    until={new Date(2026, 11, 21, 18, 30)}
                    onRetry={() => toast.info("Tentar de novo")}
                    statusUrl="https://status.example.com"
                />
            </Framed>

            <Framed id="status-custom" code={STATUS_SNIPPET}>
                <StatusPage
                    as="div"
                    headingLevel={4}
                    style={PAGE}
                    icon={<CloudOff />}
                    tone="warning"
                    title="Sem conexão"
                    description="Verifique sua internet e tente de novo."
                    actions={
                        <Button onClick={() => toast.info("Tentar de novo")}>Tentar de novo</Button>
                    }
                />
            </Framed>
        </section>
    );
}
