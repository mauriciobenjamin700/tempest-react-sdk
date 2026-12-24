import { useState } from "react";
import { Bell, Settings } from "lucide-react";
import { AppBar, Avatar, Breadcrumbs, Button, Drawer, Tabs, Tooltip } from "tempest-react-sdk";
import { Example } from "../Example";

const MANAGEMENT_TABS = [
    { id: "animals", label: "Animais", content: <p>Animais do rebanho.</p> },
    { id: "lots", label: "Lotes", content: <p>Lotes de manejo.</p> },
    { id: "herds", label: "Rebanhos", content: <p>Rebanhos cadastrados.</p> },
    { id: "farms", label: "Propriedades", content: <p>Propriedades.</p> },
    { id: "medicines", label: "Medicamentos", content: <p>Medicamentos em estoque.</p> },
];

export function NavigationSection() {
    const [drawer, setDrawer] = useState(false);
    const [sheet, setSheet] = useState(false);
    const [managementTab, setManagementTab] = useState("medicines");

    return (
        <section className="gallery-section" id="navigation">
            <h3>AppBar · Tabs · Tooltip · Drawer · Breadcrumbs</h3>
            <p className="description">Navegação interna + overlays.</p>

            <Example
                title="AppBar (PWA)"
                note="App bar mobile: voltar + título + ação. Sticky + safe-area. Customize via tokens/slots."
                code={`// Tela de detalhe
<AppBar
    title="Perfil"
    showBack
    onBack={() => navigate(-1)}
    actions={
        <Button variant="ghost" iconOnly aria-label="Ajustes">
            <Settings size={20} />
        </Button>
    }
/>

// Tela inicial: marca + avatar (tone primary)
<AppBar brand="Famachapp" tone="primary" actions={<Avatar name="Ana" size="sm" />} />

// Ações dentro da barra na cor da marca: tone inverse
// (exige tempest-react-sdk/styles/inverse.css)
<AppBar title="Pedido" showBack tone="inverse" actions={<Button size="sm">Salvar</Button>} />`}
            >
                <div style={{ display: "grid", gap: 12, width: "100%" }}>
                    <AppBar
                        title="Perfil"
                        showBack
                        onBack={() => undefined}
                        actions={
                            <>
                                <Button variant="ghost" iconOnly aria-label="Notificações">
                                    <Bell size={20} />
                                </Button>
                                <Button variant="ghost" iconOnly aria-label="Ajustes">
                                    <Settings size={20} />
                                </Button>
                            </>
                        }
                    />
                    <AppBar
                        brand="Famachapp"
                        tone="primary"
                        actions={<Avatar name="Ana" size="sm" />}
                    />
                    <AppBar title="Histórico" showBack onBack={() => undefined} centered />
                    <AppBar
                        title="Pedido"
                        showBack
                        onBack={() => undefined}
                        tone="inverse"
                        actions={<Button size="sm">Salvar</Button>}
                    />
                </div>
            </Example>

            <Example
                title="Breadcrumbs"
                note="Trilha de navegação; o último item é a página atual."
                code={`<Breadcrumbs
    items={[
        { label: "Início", onClick: () => undefined },
        { label: "Configurações", onClick: () => undefined },
        { label: "Notificações" },
    ]}
/>`}
            >
                <Breadcrumbs
                    items={[
                        { label: "Início", onClick: () => undefined },
                        { label: "Configurações", onClick: () => undefined },
                        { label: "Notificações" },
                    ]}
                />
            </Example>

            <Example
                title="Tabs"
                note="Variant underline; troca o conteúdo mantendo o container."
                code={`<Tabs
    items={[
        {
            id: "overview",
            label: "Visão geral",
            content: <p>Underline variant padrão. Conteúdo do tab é trocado mantendo o container.</p>,
        },
        {
            id: "metrics",
            label: "Métricas",
            content: <p>Gráfico, KPIs, etc. iriam aqui.</p>,
        },
        {
            id: "settings",
            label: "Configurações",
            content: <p>Forms de configuração entrariam aqui.</p>,
        },
    ]}
/>`}
            >
                <Tabs
                    items={[
                        {
                            id: "overview",
                            label: "Visão geral",
                            content: (
                                <p>
                                    Underline variant padrão. Conteúdo do tab é trocado mantendo o
                                    container.
                                </p>
                            ),
                        },
                        {
                            id: "metrics",
                            label: "Métricas",
                            content: <p>Gráfico, KPIs, etc. iriam aqui.</p>,
                        },
                        {
                            id: "settings",
                            label: "Configurações",
                            content: <p>Forms de configuração entrariam aqui.</p>,
                        },
                    ]}
                />
            </Example>

            <Example
                title="Tabs com transbordo"
                note="Cinco abas não cabem num celular: a lista rola por dentro, a aba ativa entra na área visível na montagem e quando activeId muda, e o fade só aparece do lado que tem mais abas."
                code={`const [tab, setTab] = useState("medicines");

<Tabs
    activeId={tab}
    onChange={setTab}
    items={[
        { id: "animals", label: "Animais", content: <p>Animais</p> },
        { id: "lots", label: "Lotes", content: <p>Lotes</p> },
        { id: "herds", label: "Rebanhos", content: <p>Rebanhos</p> },
        { id: "farms", label: "Propriedades", content: <p>Propriedades</p> },
        { id: "medicines", label: "Medicamentos", content: <p>Medicamentos</p> },
    ]}
/>
<Button onClick={() => setTab("animals")}>Ir para Animais</Button>`}
            >
                <div
                    data-testid="tabs-overflow"
                    style={{ display: "grid", gap: 12, width: "100%" }}
                >
                    <Tabs
                        activeId={managementTab}
                        onChange={setManagementTab}
                        items={MANAGEMENT_TABS}
                    />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setManagementTab("animals")}
                        >
                            Ir para Animais
                        </Button>
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setManagementTab("medicines")}
                        >
                            Ir para Medicamentos
                        </Button>
                    </div>
                </div>
            </Example>

            <Example
                title="Tooltip + Drawer"
                note="Tooltip no hover; Drawer lateral com lock de scroll e Esc pra fechar."
                code={`const [drawer, setDrawer] = useState(false);

<Tooltip content="Adicionar novo item" placement="top">
    <Button variant="secondary">Hover me</Button>
</Tooltip>
<Tooltip content="Esta ação é irreversível" placement="right">
    <Button variant="danger">Hover (right)</Button>
</Tooltip>
<Button onClick={() => setDrawer(true)}>Abrir Drawer</Button>

<Drawer
    open={drawer}
    onClose={() => setDrawer(false)}
    title="Filtros"
    footer={
        <>
            <Button variant="secondary" onClick={() => setDrawer(false)}>
                Cancelar
            </Button>
            <Button onClick={() => setDrawer(false)}>Aplicar</Button>
        </>
    }
>
    <p>Drawer lateral com lock de scroll + Esc fecha.</p>
    <p>Slot de footer pra ações.</p>
</Drawer>`}
            >
                <div className="gallery-row">
                    <Tooltip content="Adicionar novo item" placement="top">
                        <Button variant="secondary">Hover me</Button>
                    </Tooltip>
                    <Tooltip content="Esta ação é irreversível" placement="right">
                        <Button variant="danger">Hover (right)</Button>
                    </Tooltip>
                    <Button onClick={() => setDrawer(true)}>Abrir Drawer</Button>
                    <Button variant="secondary" onClick={() => setSheet(true)}>
                        Abrir Drawer com fitContent
                    </Button>
                </div>

                <Drawer
                    open={drawer}
                    onClose={() => setDrawer(false)}
                    title="Filtros"
                    footer={
                        <>
                            <Button variant="secondary" onClick={() => setDrawer(false)}>
                                Cancelar
                            </Button>
                            <Button onClick={() => setDrawer(false)}>Aplicar</Button>
                        </>
                    }
                >
                    <p>Drawer lateral com lock de scroll + Esc fecha.</p>
                    <p>Slot de footer pra ações.</p>
                </Drawer>
                <Drawer
                    open={sheet}
                    onClose={() => setSheet(false)}
                    placement="bottom"
                    fitContent
                    showHandle
                    title="Sair da rota?"
                    footer={<Button onClick={() => setSheet(false)}>Sair</Button>}
                >
                    <p>As paradas que faltam continuam salvas.</p>
                </Drawer>
            </Example>
        </section>
    );
}
