import { useState } from "react";
import { Footer, SegmentedControl } from "tempest-react-sdk";
import type { FooterColumn, FooterTone } from "tempest-react-sdk";
import { Example } from "../Example";

const COLUMNS: FooterColumn[] = [
    {
        title: "Produto",
        links: [
            { label: "Preços", href: "#precos" },
            { label: "Novidades", href: "#novidades" },
            { label: "Status", href: "#status" },
        ],
    },
    {
        title: "Empresa",
        links: [
            { label: "Sobre", href: "#sobre" },
            { label: "Contato", href: "mailto:contato@tempest.dev" },
        ],
    },
    {
        title: "Legal",
        links: [
            { label: "Termos de uso", href: "#termos" },
            { label: "Privacidade", href: "#privacidade" },
        ],
    },
];

const TONES: { value: FooterTone; label: string }[] = [
    { value: "surface", label: "surface" },
    { value: "primary", label: "primary" },
    { value: "inverse", label: "inverse" },
    { value: "transparent", label: "transparent" },
];

/**
 * Gallery section for the app `Footer`: brand, link columns (stacked below
 * 640px), social slot and bottom row, with a switch over the four tones shared
 * with `Navbar`.
 */
export function FooterSection() {
    const [tone, setTone] = useState<FooterTone>("surface");
    return (
        <section className="gallery-section" id="footer">
            <h3>Footer</h3>
            <p className="description">
                Rodapé de aplicação: marca, colunas de links (cada uma um &lt;nav&gt; nomeado),
                redes sociais e linha de copyright. Empilha numa coluna abaixo de 640px.
            </p>

            <Example
                title="Footer"
                id="ex-footer"
                note="Mesmos tone/bordered do Navbar. Dentro do AppShell a raiz vira <div>: um contentinfo só."
                code={`import { Footer } from "tempest-react-sdk";

<Footer
    tone="${tone}"
    brand={<strong>Tempest</strong>}
    columns={[
        { title: "Produto", links: [{ label: "Preços", href: "/precos" }] },
        { title: "Empresa", links: [{ label: "Sobre", href: "/sobre" }] },
    ]}
    social={<a href="https://github.com/tempest">GitHub</a>}
    bottom={<small>© 2026 Tempest</small>}
/>`}
                props={[
                    { name: "brand", type: "ReactNode", description: "Logo, nome e tagline." },
                    {
                        name: "columns",
                        type: "FooterColumn[]",
                        description: "Colunas de links; cada título vira <h2> e nomeia o <nav>.",
                    },
                    { name: "social", type: "ReactNode", description: "Ícones/links sociais." },
                    { name: "bottom", type: "ReactNode", description: "Copyright e links legais." },
                    {
                        name: "tone",
                        type: '"surface" | "primary" | "inverse" | "transparent"',
                        default: '"surface"',
                        description: "Os mesmos tons do Navbar.",
                    },
                    {
                        name: "bordered",
                        type: "boolean",
                        default: "true",
                        description: "Borda superior.",
                    },
                ]}
            >
                <SegmentedControl
                    aria-label="Tom do rodapé"
                    options={TONES}
                    value={tone}
                    onChange={setTone}
                />
                <div style={{ marginTop: 16, border: "1px solid var(--tempest-border)" }}>
                    <Footer
                        tone={tone}
                        brand={
                            <>
                                <strong>Tempest</strong>
                                <p style={{ margin: "8px 0 0" }}>
                                    Ferramentas para times que entregam.
                                </p>
                            </>
                        }
                        columns={COLUMNS}
                        social={
                            <a className="footer-social-link" href="https://github.com/tempest">
                                GitHub
                            </a>
                        }
                        bottom={<small>© 2026 Tempest. Todos os direitos reservados.</small>}
                    />
                </div>
            </Example>
        </section>
    );
}
