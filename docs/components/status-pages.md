# Telas de estado

Todo app tem as mesmas quatro telas que ninguém quer desenhar: a rota que não
existe, o erro que derrubou a tela, a versão velha que precisa atualizar e a API
fora do ar para manutenção. Cada projeto acaba escrevendo as suas à mão — e cada
uma sai um pouco diferente, sem `<h1>`, sem landmark, com o stack do erro
vazando em produção.

Esta página mostra as quatro páginas prontas e a casca que elas dividem:

- **`NotFoundPage`** — a rota `*` do router.
- **`ErrorPage`** — o `fallback` do `ErrorBoundary`.
- **`ForceUpdatePage`** — "atualize para continuar", com o helper
  **`compareVersions`**.
- **`MaintenancePage`** — "estamos em manutenção", com previsão de volta.
- **`StatusPage`** — o layout das quatro, para a sua própria tela de estado.

As quatro têm **os mesmos nomes, props e textos padrão** do
`tempest-react-native-sdk`. Onde a web é diferente (router, service worker, link
externo), a diferença está escrita na seção da página. 🚀

!!! info "Textos padrão em PT-BR e EN"
    Sem `I18nProvider`, os textos saem em PT-BR. Com um provider em `en`/`en-*`,
    saem em inglês. Para outro idioma, traduza as chaves `tempest.notFound.*`,
    `tempest.errorPage.*`, `tempest.forceUpdate.*` e `tempest.maintenance.*` no seu
    catálogo — ou passe as props de texto (`title`, `homeLabel`, …).

## Primeiro passo: a rota que não existe

Coloque a `NotFoundPage` na rota `*` e pronto:

```tsx
import { AppRouter, NotFoundPage, defineRoutes } from "tempest-react-sdk";

function Home() {
    return <h1>Início</h1>;
}

const routes = defineRoutes([
    { path: "/", element: <Home /> },
    { path: "*", element: <NotFoundPage showPath /> },
]);

export function App() {
    return <AppRouter routes={routes} />;
}
```

Pedaço por pedaço:

- A página é o `<main>` da tela, com o título como `<h1>`. Dentro do `AppShell`,
  cuja área de conteúdo já é o `<main>`, ela vira `<div>` sozinha.
- **"Voltar ao início"** é um link de verdade (`<a href="/">`). O clique normal
  navega pelo router, **sem recarregar a página**, e **substitui** a entrada
  quebrada no histórico — o "voltar" do navegador não cai de novo no 404. Clique
  do meio e Ctrl+clique continuam abrindo aba nova.
- **"Voltar"** só aparece quando o router tem uma entrada do próprio app para
  onde voltar. Quem chegou ao 404 por um link externo não ganha um botão que
  sairia do app.
- **`showPath`** mostra o endereço pedido, para o usuário mandar no suporte.

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `title` | `ReactNode` | "Página não encontrada" | Título (`<h1>`). |
| `description` | `ReactNode` | "O endereço solicitado não existe ou foi movido." | Frase sob o título. |
| `icon` | `ReactNode` | lupa riscada | `null` esconde. |
| `homeHref` | `string` | `"/"` | Destino do "Voltar ao início". Passa pelo `safeLinkUrl`. |
| `homeLabel` / `backLabel` | `string` | "Voltar ao início" / "Voltar" | Rótulos. |
| `showPath` | `boolean` | `false` | Mostra o caminho pedido. |
| `path` | `string` | `location.pathname` | Caminho mostrado. |
| `onGoHome` / `onGoBack` | `() => void` | — | Substituem a navegação padrão. |
| `showBack` | `boolean` | `true` | `false` nunca mostra "Voltar". |
| `as` | `"main" \| "div"` | `"main"` (`"div"` no `AppShell`) | Elemento raiz. |
| `headingLevel` | `1`–`6` | `1` | Nível do título. |

!!! note "Fora de um router"
    A página funciona sem router também: o início vira um link comum, o "Voltar"
    chama `history.back()` e o caminho vem de `window.location`.

## `ErrorPage` — o fallback do `ErrorBoundary`

<!-- gallery:status-pages -->
[![Telas de estado na gallery](../assets/gallery/status-pages.webp)](../gallery.md)

*Seção `status-pages` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Passe a página direto para o `fallback`:

```tsx
import { ErrorBoundary, ErrorPage } from "tempest-react-sdk";

function Dashboard() {
    return <h1>Painel</h1>;
}

export function App() {
    return (
        <ErrorBoundary fallback={ErrorPage}>
            <Dashboard />
        </ErrorBoundary>
    );
}
```

O `ErrorBoundary` entrega `{ error, reset }`, e o "Tentar de novo" chama o
`reset`. Para configurar, use a forma de função:

```tsx
import { ErrorBoundary, ErrorPage } from "tempest-react-sdk";

function Dashboard() {
    return <h1>Painel</h1>;
}

export function App() {
    return (
        <ErrorBoundary
            fallback={(props) => <ErrorPage {...props} homeHref="/" showDetails={import.meta.env.DEV} />}
        >
            <Dashboard />
        </ErrorBoundary>
    );
}
```

- O conteúdo é anunciado com **`role="alert"`**: o leitor de tela fala o erro
  sem mover o foco.
- **Detalhes técnicos** (nome, mensagem e stack, com botão "Copiar detalhes") só
  aparecem com **`showDetails`** — desligado por padrão, porque stack e mensagem
  do backend podem carregar dado que o usuário não deve ver. Ligue no
  desenvolvimento ou num painel interno.
- **Erro HTTP:** quando o `error` é um erro de API do SDK (`TempestApiError`, ou
  qualquer objeto com `status` e `detail` — o que `isApiError` reconhece), a
  página mostra `HTTP 503` numa pílula e troca o texto: **503** diz "Serviço
  indisponível", **outro 5xx** diz "Erro no servidor". Status `0` (a requisição
  nem chegou) não vira "HTTP 0". A prop `status` vence o do erro.

```tsx
import { ErrorPage, TempestApiError } from "tempest-react-sdk";

export function Unavailable() {
    return (
        <ErrorPage
            error={new TempestApiError({ status: 503, detail: "Service Unavailable" })}
            onRetry={() => window.location.reload()}
        />
    );
}
```

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `error` | `Error \| null` | — | O erro capturado. Lido para o status e os detalhes. |
| `reset` | `() => void` | — | O `reset` do boundary. |
| `onRetry` | `() => void` | `reset` | Vence o `reset`. Sem os dois, sem botão. |
| `onGoHome` | `() => void` | — | "Voltar ao início" como botão. |
| `homeHref` | `string` | — | "Voltar ao início" como link comum (só web). |
| `title` / `description` | `ReactNode` | pelo status | Textos. |
| `icon` | `ReactNode` | triângulo de alerta | `null` esconde. |
| `status` | `number` | `error.status` | Status HTTP mostrado. |
| `showDetails` | `boolean` | `false` | Mostra nome, mensagem e stack. |
| `retryLabel` / `homeLabel` | `string` | "Tentar de novo" / "Voltar ao início" | Rótulos. |
| `copyLabel` / `copiedLabel` | `string` | "Copiar detalhes" / "Copiado!" | Rótulos do copiar. |
| `as` / `headingLevel` | | `"main"` / `1` | Como na `NotFoundPage`. |

??? info "Detalhes técnicos: por que `fallback={ErrorPage}` funciona"
    O `ErrorBoundary` não renderiza um `fallback` função como componente: ele o
    **chama** (`fallback({ error, reset })`) dentro do próprio `render`. Um
    componente com hook passado assim quebra com "Invalid hook call" — medido com
    um componente de `useState`, e há um teste que fixa isso. A `ErrorPage` é
    uma função **sem hook** que devolve o elemento da página; os hooks ficam
    nesse elemento. Se você escrever o seu próprio fallback com hook, use a forma
    `fallback={(props) => <MeuFallback {...props} />}`.

!!! warning "No `AppProviders`, o boundary fica fora do `I18nProvider`"
    O `errorBoundary` do `AppProviders` é a camada **mais externa**, acima do
    i18n. Ali a `ErrorPage` não enxerga o provider e fala pt-BR. Num app em outro
    idioma, passe os textos (`title`, `description`, `retryLabel`, …) ou monte um
    `ErrorBoundary` seu dentro do `I18nProvider`.

!!! note "`homeHref` é link comum, não do router"
    De propósito: o `ErrorBoundary` costuma ficar **acima** do router, e depois de
    um crash um carregamento completo da página é o que joga fora a árvore
    quebrada.

## `ForceUpdatePage` e `compareVersions`

O backend diz qual é a versão mínima; o app compara com a dele e, se estiver
velho, mostra a página em vez do app:

```tsx
import { ForceUpdatePage, compareVersions, useServiceWorkerUpdate } from "tempest-react-sdk";

const APP_VERSION = "1.4.2";

function Shop() {
    return <h1>Loja</h1>;
}

export function App({ minimumVersion }: { minimumVersion: string }) {
    const { updateAvailable, applyUpdate } = useServiceWorkerUpdate({ url: "/sw.js" });

    if (compareVersions(APP_VERSION, minimumVersion) < 0) {
        return (
            <ForceUpdatePage
                currentVersion={APP_VERSION}
                minimumVersion={minimumVersion}
                onUpdate={updateAvailable ? applyUpdate : undefined}
            />
        );
    }
    return <Shop />;
}
```

- **"Atualizar"** recarrega a página por padrão. Com service worker, passe o
  `applyUpdate` do `useServiceWorkerUpdate` **só enquanto `updateAvailable`**:
  sem worker novo esperando, o `applyUpdate` não faz nada, e o botão ficaria
  morto. Enquanto a promessa de `onUpdate` corre, o botão mostra o spinner; se
  ela rejeitar, `onError` recebe o erro.
- **Bloqueante por padrão.** Com `dismissible` e `onDismiss`, aparece o "Agora
  não", para um aviso que dá para adiar.
- **`currentVersion` e `minimumVersion`** aparecem numa pílula ("Atual: 1.4.2 ·
  Mínima: 2.0.0").

`compareVersions(current, minimum)` devolve `-1` (mais velha), `0` (igual) ou
`1` (mais nova):

| Chamada | Resultado | Regra |
| --- | --- | --- |
| `compareVersions("1.2", "1.2.0")` | `0` | segmento que falta vale `0` |
| `compareVersions("1.10.0", "1.9.9")` | `1` | compara número, não texto |
| `compareVersions("v2.0.0", "2.0.0")` | `0` | `v` inicial e espaço são ignorados |
| `compareVersions("2.0.0-beta.1", "2.0.0")` | `0` | sufixo `-…`/`+…` é ignorado |
| `compareVersions("", "0.0.1")` | `-1` | vazio e segmento não numérico valem `0` |

!!! warning "Pré-release é igual à versão final"
    No semver estrito, `2.0.0-beta.1` vem **antes** de `2.0.0`. Aqui as duas são
    iguais, exatamente como no SDK nativo: a mesma `minimumVersion` do backend
    trava web e app do mesmo jeito, e um beta da versão exigida não é forçado a
    atualizar.

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `title` / `description` / `icon` | | "Atualização necessária" / … / download | Textos e ícone. |
| `currentVersion` / `minimumVersion` | `string` | — | Versões mostradas. |
| `onUpdate` | `() => void \| Promise<void>` | `location.reload()` | A atualização. |
| `onError` | `(error: unknown) => void` | — | `onUpdate` falhou. |
| `dismissible` / `onDismiss` | `boolean` / `() => void` | `false` | O "Agora não". |
| `updateLabel` / `dismissLabel` | `string` | "Atualizar" / "Agora não" | Rótulos. |
| `as` / `headingLevel` | | `"main"` / `1` | Como na `NotFoundPage`. |

## `MaintenancePage`

```tsx
import { MaintenancePage } from "tempest-react-sdk";

export function Maintenance({ retryAt, recheck }: { retryAt: Date; recheck: () => void }) {
    return <MaintenancePage until={retryAt} onRetry={recheck} statusUrl="https://status.example.com" />;
}
```

- **`until`** vira "Previsão de retorno: 21/12/2026, 18:30" — formatado no locale
  do `I18nProvider` (data e hora curtas), ou em pt-BR sem provider. Data inválida
  esconde a linha.
- **`onRetry`** é o "Tentar de novo": reconsulte a API.
- **`statusUrl`** vira um link "Ver status do serviço" que abre em aba nova
  (`rel="noopener noreferrer"`). Passa pelo `safeLinkUrl`.

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `title` / `description` / `icon` | | "Em manutenção" / … / chave inglesa | Textos e ícone. |
| `until` | `Date \| string` | — | Previsão de volta. |
| `onRetry` / `retryLabel` | `() => void` / `string` | — / "Tentar de novo" | Retry. |
| `statusUrl` / `statusLabel` | `string` | — / "Ver status do serviço" | Página de status. |
| `as` / `headingLevel` | | `"main"` / `1` | Como na `NotFoundPage`. |

## `StatusPage` — a casca

As quatro páginas são `StatusPage` com textos prontos. Use-a para a sua própria
tela de estado, e ela fica com a mesma cara:

```tsx
import { Button, StatusPage } from "tempest-react-sdk";
import { CloudOff } from "lucide-react";

export function Offline({ retry }: { retry: () => void }) {
    return (
        <StatusPage
            icon={<CloudOff />}
            tone="warning"
            title="Sem conexão"
            description="Verifique sua internet e tente de novo."
            actions={<Button onClick={retry}>Tentar de novo</Button>}
        />
    );
}
```

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `title` | `ReactNode` | — | Título (obrigatório). |
| `description` | `ReactNode` | — | Frase sob o título. |
| `icon` | `ReactNode` | — | Na bolha acima do título. |
| `tone` | `"neutral" \| "danger" \| "warning"` | `"neutral"` | Cor da bolha. |
| `meta` | `ReactNode` | — | Pílula sob a descrição (caminho, status, versões). |
| `actions` | `ReactNode` | — | Botões, em linha; empilhados até 480 px. |
| `alert` | `boolean` | `false` | `role="alert"` na coluna (a raiz continua `<main>`). |
| `children` | `ReactNode` | — | Conteúdo extra sob as ações. |
| `as` / `headingLevel` | | `"main"` / `1` | Como na `NotFoundPage`. |

!!! tip "Por que não `EmptyState`?"
    O título do `EmptyState` é `<h4>`, certo para um bloco dentro de uma tela.
    Uma página que **é** a tela precisa do `<h1>`.

## Diferenças em relação ao SDK nativo

| Página | No nativo | Na web |
| --- | --- | --- |
| `NotFoundPage` | `router.replace` / `router.back` do Expo Router | link `<a>` do `react-router` com `replace`; `navigate(-1)`; funciona sem router |
| `ErrorPage` | `onGoHome` | `onGoHome` **ou** `homeHref` (link comum) |
| `ForceUpdatePage` | `storeUrl` (loja), `preferOta` (`expo-updates`), versão do `expo-application` | sem loja: `location.reload()` ou o `applyUpdate` do service worker; `currentVersion` vem do app |
| `MaintenancePage` | `Linking.openURL` + `onError`; data sempre em pt-BR | link em aba nova, sem `onError`; data no locale do provider |
| todas | `style` | `className`, `style`, `as`, `headingLevel` e atributos HTML |

## Recap

- `NotFoundPage` na rota `*`: `<h1>`, `<main>`, início sem recarregar, "Voltar"
  só quando há para onde voltar.
- `fallback={ErrorPage}` funciona; detalhes só com `showDetails`; 503 e 5xx têm
  texto próprio.
- `compareVersions` decide quando mostrar a `ForceUpdatePage`; ligue o
  `applyUpdate` só com `updateAvailable`.
- `MaintenancePage` formata `until` pelo i18n e linka a página de status.
- `StatusPage` é a casca, para as suas próprias telas. ✅
