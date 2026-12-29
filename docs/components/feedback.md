# Status & feedback

Sinalizar estado, sucesso, erro, atividade. Spinners, skeletons, alertas, KPIs.

## O que é esta categoria

Componentes que **comunicam estado** ao usuário — o que aconteceu, o que está acontecendo e o que não tem ali. Agrupam-se por intenção:

- **Mensagens** (sucesso/erro/aviso): `Alert` (inline), `Banner` (topo da página), `Toast` (transiente) — três escopos do mesmo conceito.
- **Rótulos de status**: `Badge` (status fixo), `Tag` (chip removível), `Stat` (KPI).
- **Atividade/carregamento**: `Spinner`, `Progress`, `Skeleton`, `NProgressBar` (barra fixa no topo).
- **Estados vazios/erro de tela**: `EmptyState`, `ErrorState`, `PermissionPage` (permissão do navegador).
- **Antes do prompt do navegador**: `PermissionPrompt`, uma folha ou um diálogo que explica o pedido no meio de um fluxo.

**Quando usar:** sempre que o usuário precisar saber o resultado de uma ação ou o estado de um dado. A regra de ouro: **nunca deixe uma ação assíncrona sem feedback** — mostre `Spinner`/`Skeleton` durante, `Toast`/`Alert` ao terminar.

!!! tip "Alert vs Banner vs Toast — escolha pelo escopo"
    `Alert` é inline e fica até o usuário resolver o contexto. `Banner` é persistente no topo e vale para a página/app inteiro. `Toast` é transiente e some sozinho. Use `Toast` para confirmações rápidas, `Alert` para erros ligados a um campo/seção, `Banner` para avisos globais (manutenção, expiração).

## `Alert`

<!-- gallery:feedback-extra -->
[![Alert · Timeline · BottomSheet na gallery](../assets/gallery/feedback-extra.webp)](../gallery.md)

*Seção `feedback-extra` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** mensagem ligada a um contexto específico da tela (erro de formulário, resultado de uma operação numa seção). Fica visível até a condição mudar.

Banner inline. Diferente de `Banner` (top-of-page) e `Toast` (transient).

```tsx
import { useState } from "react";
import { Alert } from "tempest-react-sdk";
import { AlertCircle } from "lucide-react";

export function Avisos() {
    const [open, setOpen] = useState(true);

    return (
        <>
            <Alert variant="success" appearance="soft" title="Salvo">
                Suas alterações foram aplicadas com sucesso.
            </Alert>

            {open && (
                <Alert
                    variant="danger"
                    appearance="outline"
                    icon={<AlertCircle size={16} />}
                    onClose={() => setOpen(false)}
                >
                    Falha ao processar pagamento.
                </Alert>
            )}
        </>
    );
}
```

| Prop          | Tipo                                                        | Default  |
| ------------- | ----------------------------------------------------------- | -------- |
| `variant`     | `"neutral" \| "info" \| "success" \| "warning" \| "danger"` | `"info"` |
| `appearance`  | `"soft" \| "solid" \| "outline"`                            | `"soft"` |
| `title`       | `ReactNode`                                                 | —        |
| `icon`        | `ReactNode`                                                 | —        |
| `description` | `ReactNode`                                                 | —        |
| `onClose`     | `() => void` (renderiza o botão de fechar)                  | —        |
| `closeLabel`  | `string`                                                    | —        |

**A11y**: `role="status"` para info/success, `role="alert"` para warning/danger.

## `Banner`

<!-- gallery:data-display -->
[![Stat · Tag · Money · Banner na gallery](../assets/gallery/data-display.webp)](../gallery.md)

*Seção `data-display` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Persistente, top-of-page. Use para environment indicators, manutenção, expiração.

```tsx
import { useState } from "react";
import { Banner, Button } from "tempest-react-sdk";

export function AvisoDeAssinatura() {
    const [open, setOpen] = useState(true);
    if (!open) return null;

    return (
        <Banner
            variant="warning"
            dismissible
            onDismiss={() => setOpen(false)}
            action={<Button size="sm">Renovar</Button>}
        >
            Sua assinatura expira em 3 dias.
        </Banner>
    );
}
```

Mesmas variants do Alert.

## `Badge`

<!-- gallery:feedback -->
[![Badges · Cards · Skeleton na gallery](../assets/gallery/feedback.webp)](../gallery.md)

*Seção `feedback` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** rótulo de status curto e somente-leitura ao lado de um item (status de pedido, contagem). Para um chip que o usuário remove, use `Tag`.

Status pill — não removível.

```tsx
import { Badge } from "tempest-react-sdk";

export function Selos() {
    return (
        <>
            <Badge>Default</Badge>
            <Badge variant="success">Pago</Badge>
            <Badge variant="danger" appearance="solid">
                Atrasado
            </Badge>
            <Badge variant="warning" appearance="outline" shape="square">
                Pendente
            </Badge>
            <Badge variant="info" dot>
                3
            </Badge>
        </>
    );
}
```

| Prop         | Tipo                                                                     | Default     |
| ------------ | ------------------------------------------------------------------------ | ----------- |
| `variant`    | `"neutral" \| "primary" \| "success" \| "warning" \| "danger" \| "info"` | `"neutral"` |
| `appearance` | `"soft" \| "solid" \| "outline"`                                         | `"soft"`    |
| `shape`      | `"pill" \| "square"`                                                     | `"pill"`    |
| `size`       | `"sm" \| "md" \| "lg"`                                                   | `"md"`      |
| `dot`        | `boolean` (indicador de status + número)                                 | `false`     |

## `Tag`

Chip removível. Use para filter tokens, applied filters, selected entities.

```tsx
import { Tag } from "tempest-react-sdk";

export function Filtros({ removeFilter }: { removeFilter: (key: string) => void }) {
    return (
        <>
            <Tag onRemove={() => removeFilter("sp")} variant="primary">
                São Paulo
            </Tag>
            <Tag size="sm">Em estoque</Tag>
        </>
    );
}
```

| Prop          | Tipo                                                                     | Default     |
| ------------- | ------------------------------------------------------------------------ | ----------- |
| `variant`     | `"neutral" \| "primary" \| "success" \| "warning" \| "danger" \| "info"` | `"neutral"` |
| `size`        | `"sm" \| "md" \| "lg"`                                                   | `"md"`      |
| `onRemove`    | `() => void`                                                             | —           |
| `removeLabel` | `string` (a11y)                                                          | `"Remover"` |

## `Stat`

**Quando usar:** destacar uma métrica única com variação (receita, sessões, NPS) em dashboards. Para vários KPIs lado a lado, combine com `Grid`.

KPI card para dashboards.

```tsx
import { Stat } from "tempest-react-sdk";
import { TrendingUp } from "lucide-react";

export function Metricas() {
    return (
        <>
            <Stat
                label="Receita"
                value="R$ 12.345"
                delta="+12,4%"
                hint="vs. mês anterior"
                icon={<TrendingUp size={16} />}
            />
            <Stat label="Sessões" value="1.2k" delta="-3%" hint="últimos 7 dias" />
            <Stat label="NPS" value="78" delta="0" trend="flat" />
        </>
    );
}
```

| Prop    | Tipo                       | Default                              |
| ------- | -------------------------- | ------------------------------------ |
| `label` | `ReactNode`                | —                                    |
| `value` | `ReactNode`                | —                                    |
| `delta` | `ReactNode`                | —                                    |
| `trend` | `"up" \| "down" \| "flat"` | inferido por `+`/`-` em delta string |
| `higherIsBetter` | `boolean`         | `true`                               |
| `hint`  | `ReactNode`                | —                                    |
| `icon`  | `ReactNode`                | —                                    |

### Polaridade: quando subir é ruim

A cor do delta diz **bom** ou **ruim**, não "subiu" ou "desceu". Por padrão, alta é
verde e queda é vermelha. Em métrica onde crescer é o problema — taxa de faltas,
churn, tempo de resposta, chamados abertos — passe `higherIsBetter={false}`: a alta
fica vermelha e a queda, verde. A direção não muda; `trend` e o texto do delta
continuam dizendo para onde o número foi.

```tsx
import { Stat } from "tempest-react-sdk";

export function TaxaDeFaltas() {
    return (
        <Stat
            label="Faltas"
            value="7,5%"
            delta="+1,2 p.p."
            higherIsBetter={false}
            hint="vs. semana passada"
        />
    );
}
```

### `ComparisonStat`

Camada comparativa sobre `Stat` e `Badge` para cartões de relatório: formatação
declarativa por unidade (`count`, `currency_brl`, `percent`, `ratio`), tratamento
estrito de `null` como `"sem dados"` (ocultando `delta` e `Anterior:`), métricas
de retrato (`isSnapshot` exibe selo `"agora"`) e selo opcional de origem (`source`).
Também exporta os helpers puros `formatMetricValue`, `formatSignedPercent` e
`trendFromChange`.

```tsx
import { ComparisonStat } from "tempest-react-sdk";

export function MetricasEngajamento() {
    return (
        <>
            <ComparisonStat
                label="Retenção"
                value={0.42}
                unit="ratio"
                previous={0.35}
                changePercent={20}
                source={{ label: "Banco", description: "Consolidado diário", variant: "info" }}
            />
            <ComparisonStat label="Assinantes ativos" value={320} unit="count" isSnapshot />
            <ComparisonStat label="Conversão" value={null} unit="percent" changePercent={10} />
        </>
    );
}
```

O delta expõe `data-trend` (`up`/`down`/`flat`) e `data-tone`
(`positive`/`negative`/`neutral`), para teste ou estilo do app sem depender de
classe com hash.

## `Progress`

<!-- gallery:advanced -->
[![Stepper · Progress · VirtualList na gallery](../assets/gallery/advanced.webp)](../gallery.md)

*Seção `advanced` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Barra de progresso.

```tsx
import { Progress } from "tempest-react-sdk";

export function Barras({ uploadProgress }: { uploadProgress: number }) {
    return (
        <>
            <Progress value={uploadProgress} max={100} variant="primary" />
            <Progress value={100} variant="success" />
            <Progress indeterminate variant="primary" />
        </>
    );
}
```

| Prop            | Tipo                                 | Default     |
| --------------- | ------------------------------------ | ----------- |
| `value`         | `number`                             | —           |
| `max`           | `number`                             | `100`       |
| `variant`       | `"primary" \| "success" \| "danger"` | `"primary"` |
| `indeterminate` | `boolean`                            | `false`     |

**A11y**: a barra é `role="progressbar"`, nomeada por `aria-labelledby`, depois `aria-label`, depois
`label` e, sem nenhum deles, pelo texto localizado `tempest.progress.label` ("Progresso"). Passe
`label` ou `aria-label` quando o nome genérico não diz o que está progredindo.

## `NProgress`

**Quando usar:** barra de carregamento fixa no topo da página para transições que não têm uma posição exata — navegação de rotas, requests em background. Para progresso determinístico de um upload, prefira `Progress`.

Controlador imperativo (`nprogress`) + a barra visual (`<NProgressBar>`). Monte a barra uma vez perto da raiz do app e dirija o controlador de qualquer lugar (transições de rota, interceptors de fetch).

```tsx
import { Button, NProgressBar, nprogress } from "tempest-react-sdk";

async function loadPage(): Promise<void> {
    nprogress.start();
    try {
        await fetch("/api/data");
    } finally {
        nprogress.done();
    }
}

export function Raiz() {
    return (
        <>
            <NProgressBar color="var(--tempest-primary)" height={3} />
            <Button onClick={loadPage}>Carregar</Button>
        </>
    );
}
```

| `nprogress` | Assinatura            | O que faz                                         |
| ----------- | --------------------- | ------------------------------------------------- |
| `start`     | `() => void`          | Mostra a barra e começa a "trickle" até ~0.9.    |
| `done`      | `() => void`          | Completa em `1` e esconde a barra logo depois.   |
| `set`       | `(n: number) => void` | Define o progresso explicitamente (clamp `0..1`). |
| `inc`       | `(amount?: number) => void` | Incrementa o progresso por `amount`.        |

| Prop (`NProgressBar`) | Tipo     | Default                  |
| --------------------- | -------- | ------------------------ |
| `color`               | `string` | `var(--tempest-primary)` |
| `height`              | `number` | `3`                      |
| `className`           | `string` | —                        |

!!! tip "Ótimo com navegação de rotas"
    Chame `nprogress.start()` ao iniciar a transição e `nprogress.done()` quando a rota montar. O `nprogress` é um singleton de módulo — não precisa de provider nem de props drilling.

**A11y**: a barra usa `role="progressbar"` com `aria-valuenow` refletindo o percentual.

## `Spinner`

Loader genérico.

```tsx
import { Spinner } from "tempest-react-sdk";

export function Carregando() {
    return (
        <>
            <Spinner />
            <Spinner size="lg" />
            <Spinner size="lg" caption="Carregando…" />
            <Spinner overlay caption="Carregando…" />
        </>
    );
}
```

| Prop      | Tipo                                   | Default        | Descrição                                                       |
| --------- | -------------------------------------- | -------------- | --------------------------------------------------------------- |
| `size`    | `"xs" \| "sm" \| "md" \| "lg" \| "xl"` | `"md"`         | Tamanho do indicador.                                           |
| `label`   | `string`                               | `"Carregando"` | Rótulo acessível (lido por leitores de tela).                   |
| `caption` | `ReactNode`                            | —              | Texto **visível** abaixo do spinner.                            |
| `overlay` | `boolean`                              | `false`        | Centraliza num container de área cheia (`position: absolute`).  |

!!! note "Back-compat"
    `<Spinner />` sem `caption`/`overlay` continua um único `<span role="status">` — nada muda no uso antigo.

!!! warning "`overlay` posiciona pelo ancestral posicionado mais próximo"
    `overlay` aplica `position: absolute; inset: 0`, então ele cobre o primeiro
    ancestral com `position` diferente de `static`. Se ninguém acima tiver
    posição, o spinner escapa para o container posicionado mais acima — na
    prática, a página inteira. Dê `position: relative` ao bloco que deve ficar
    coberto.

## `Skeleton`

**Quando usar:** carregamento de conteúdo cuja **forma** já é conhecida (cards, linhas de tabela, avatar). Reduz o salto de layout. Para carregamento sem forma definida (um botão processando), use `Spinner`.

Placeholder com shimmer enquanto data carrega.

!!! tip "Skeleton imita o layout final"
    Faça o skeleton ter as mesmas dimensões/proporções do conteúdo real — é isso que elimina o layout shift quando os dados chegam. Skeletons genéricos demais (um bloco só) confundem mais do que ajudam.

```tsx
import { Skeleton, Stack } from "tempest-react-sdk";

export function Esqueleto({ loading }: { loading: boolean }) {
    if (loading) {
        return (
            <Stack gap={2}>
                <Skeleton variant="text" width="60%" />
                <Skeleton variant="text" width="40%" />
                <Skeleton variant="rect" height={120} />
                <Skeleton variant="circle" width={40} height={40} />
            </Stack>
        );
    }
    return <p>Conteúdo carregado</p>;
}
```

| Prop      | Tipo                           | Default  |
| --------- | ------------------------------ | -------- |
| `variant` | `"rect" \| "text" \| "circle"` | `"rect"` |
| `width`   | `number \| string`             | `"100%"` |
| `height`  | `number \| string`             | —        |

!!! tip "O esqueleto tem que ter a forma do conteúdo real"
    O ganho do `Skeleton` não é a animação, é a **reserva de espaço**: se as
    linhas fantasma têm largura e altura próximas do que vai entrar ali, o texto
    não pula quando os dados chegam. Um bloco genérico de 200px que vira um card
    de 340px troca o spinner por um salto de layout — que é o problema que o
    esqueleto existia para resolver.

## `RefreshIndicator`

<!-- gallery:material -->
[![Material (ListTile · FAB · Rail) na gallery](../assets/gallery/material.webp)](../gallery.md)

*Seção `material` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** dar ao usuário um gesto de **pull-to-refresh** em listas/telas roláveis no mobile (touch) — feeds, caixas de entrada, dashboards. Envolve o conteúdo rolável e dispara `onRefresh` quando o usuário puxa além do limite e solta.

É um gesto **de toque** — não há equivalente com mouse. O `Spinner` do SDK aparece enquanto puxa e durante a atualização.

```tsx
import { RefreshIndicator } from "tempest-react-sdk";

interface FeedItem {
    id: string;
    title: string;
}

export function Feed({ items, refetch }: { items: FeedItem[]; refetch: () => Promise<void> }) {
    return (
        <RefreshIndicator onRefresh={refetch}>
            <ul>
                {items.map((item) => (
                    <li key={item.id}>{item.title}</li>
                ))}
            </ul>
        </RefreshIndicator>
    );
}
```

| Prop         | Tipo                          | Default |
| ------------ | ----------------------------- | ------- |
| `onRefresh`  | `() => void \| Promise<void>` | —       |
| `children`   | `ReactNode` (conteúdo rolável)| —       |
| `threshold`  | `number` (px até disparar)    | `80`    |
| `disabled`   | `boolean`                     | `false` |

!!! note "Gesto só de toque"
    O `RefreshIndicator` escuta arrastos de toque que começam com o container no topo do scroll — não responde ao mouse. Em desktop, ofereça um botão de "Atualizar" explícito como alternativa.

## `Toast`

**Quando usar:** confirmação transiente de uma ação que já terminou ("Salvo", "Item removido") — não exige atenção e some sozinho. Para erros que o usuário precisa resolver, prefira `Alert`/`Banner` (que ficam).

Notificações transientes. Setup via `ToastProvider` + uso via `useToast()`.

!!! check "Toast sem texto não aparece"
    `toast.error("")` — sem `title`, sem texto e sem `icon` — não mostra nada (#895). É o que `toast.error(describeApiError(error, …))` passa para um abort, já que o funil devolve `""` para ele; antes, aparecia uma caixa vermelha vazia só com o botão de fechar.

!!! warning "Toast não é para erros críticos"
    Toasts somem em poucos segundos — se o usuário precisar **agir** sobre a mensagem (corrigir um campo, tentar de novo), ela tem que persistir. Use `Toast` só para feedback descartável; erros acionáveis vão em `Alert`/`ErrorState`.

```tsx
import { ToastProvider, useToast } from "tempest-react-sdk";

function Salvar() {
    const toast = useToast();

    return (
        <button
            onClick={() => {
                toast.success("Salvo");
                toast.error("Falha ao processar pagamento.", { duration: 8000 });
                toast.show({
                    title: "Sincronização",
                    description: "Em andamento…",
                    variant: "info",
                });
            }}
        >
            Salvar
        </button>
    );
}

export function App() {
    return (
        <ToastProvider position="top-right" defaultDuration={4000}>
            <Salvar />
        </ToastProvider>
    );
}
```

| `ToastApi` | Assinatura                                       |
| ---------- | ------------------------------------------------ |
| `show`     | `(options: ToastOptions) => string` (returns id) |
| `success`  | `(description, options?) => string`              |
| `error`    | `(description, options?) => string`              |
| `warning`  | `(description, options?) => string`              |
| `info`     | `(description, options?) => string`              |
| `dismiss`  | `(id: string) => void`                           |

`ToastProvider.position`: `"top-right"` (default), `"top-left"`, `"top-center"`, `"bottom-right"`, `"bottom-left"`, `"bottom-center"`.

**Safe-area aware**.

### Ícone e alinhamento

`ToastOptions.icon` recebe qualquer `ReactNode` — normalmente um asset do app — e o renderiza numa coluna própria à esquerda do texto. `<img>` e `<svg>` em qualquer nível dentro dela ficam limitados a 32px, sem distorcer. Nó que não renderiza nada (`null`, `false`, `[]`, fragment vazio) conta como sem ícone.

```tsx
import { ToastProvider, useToast } from "tempest-react-sdk";

function Conquista() {
    const toast = useToast();

    return (
        <button
            onClick={() =>
                toast.show({
                    icon: <img src={"/assets/invict.svg"} alt="" />,
                    title: "Título Invicto desbloqueado!",
                    variant: "success",
                    duration: 4000,
                    align: "center",
                })
            }
        >
            Desbloquear
        </button>
    );
}

export function App() {
    return (
        <ToastProvider>
            <Conquista />
        </ToastProvider>
    );
}
```

| Opção       | Tipo                    | Default   | O que faz                                                                    |
| ----------- | ----------------------- | --------- | ---------------------------------------------------------------------------- |
| `icon`      | `ReactNode`             | —         | Slot à esquerda do texto, para ícone. `inert`; decorativo (`aria-hidden`) se não houver `iconLabel`. |
| `iconLabel` | `string`                | —         | Nome acessível do ícone: o slot vira `role="img"` e é anunciado com o toast. |
| `align`     | `"start" \| "center"`   | `"start"` | Alinhamento do título e da descrição.                                       |

O ícone é **decorativo por padrão** porque quase sempre repete o título ("Título Invicto desbloqueado!" ao lado da medalha). Sem isso, uma imagem sem rótulo dentro da região `aria-live` seria lida como "imagem" ou pelo nome do arquivo. Quando o ícone carrega informação que o texto não tem, passe `iconLabel` — não é preciso mexer no `alt` do asset.

O slot é para **ícone, não para controle**: o wrapper é `inert`, então um botão ou link colocado ali não recebe foco nem clique. Ação sobre a notificação fica fora do toast — se o usuário precisa agir, use `Alert`.

!!! note "Por que o texto não é centralizado por padrão"
    O toast é lido como uma frase ao lado do botão de fechar, e quase sempre empilhado com outros. Alinhado à esquerda, o texto divide a mesma borda com o ícone e com os toasts vizinhos, e uma descrição de duas linhas continua escaneável — centralizada, cada linha começa num ponto diferente. `align: "center"` fica para o toast curto e comemorativo, de uma linha, como o do exemplo.

`variant`, `duration` e a fila não mudam com o ícone: a borda colorida continua indicando a variante, e o toast sem ícone mantém exatamente o layout anterior.

!!! danger "`useToast` só existe sob um `<ToastProvider>`"
    Fora dele o hook **lança** `useToast must be used inside a <ToastProvider>`.
    O provider vai na raiz do app, acima do router — se ele estiver dentro de uma
    rota, qualquer toast disparado de fora dela derruba a tela em vez de aparecer.

## `EmptyState`

<!-- gallery:table -->
[![Table & Pagination na gallery](../assets/gallery/table.webp)](../gallery.md)

*Seção `table` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** uma lista/coleção retornou **zero itens com sucesso** (sem pedidos ainda, busca sem resultados). Sempre ofereça uma ação de saída (criar o primeiro item, limpar filtros). Não confunda com erro — para falha use `ErrorState`.

"Nada por aqui" centralizado.

```tsx
import { Button, EmptyState } from "tempest-react-sdk";
import { Inbox, Plus } from "lucide-react";

export function SemPedidos() {
    return (
        <EmptyState
            icon={<Inbox size={32} />}
            title="Nenhum pedido"
            description="Quando seus clientes fizerem pedidos, eles aparecem aqui."
            action={<Button leftIcon={<Plus size={16} />}>Novo pedido</Button>}
        />
    );
}
```

!!! tip "Estado vazio não é estado de erro"
    `EmptyState` é para "a consulta funcionou e não há nada" — a ação sugerida
    cria o primeiro registro. `ErrorState` é para "a consulta falhou", e a ação é
    **tentar de novo**. Trocar um pelo outro faz o usuário criar um pedido
    duplicado quando o que caiu foi a rede.

## `ErrorState`

**Quando usar:** uma operação **falhou** (request com erro, exceção) e o usuário pode tentar de novo. Diferente de `EmptyState`, que representa sucesso sem dados.

Falha com botão de retry.

```tsx
import { ErrorState } from "tempest-react-sdk";

export function FalhaAoCarregar({
    error,
    refetch,
}: {
    error: unknown;
    refetch: () => void;
}) {
    return (
        <ErrorState
            title="Não foi possível carregar"
            description={String(error)}
            onRetry={refetch}
        />
    );
}
```

Sem `title`, `description` ou `retryLabel`, os textos padrão vêm do
[i18n](../i18n.md#textos-padrao-dos-componentes) (`tempest.errorState.*`): em
inglês com locale `en`, em pt-BR sem provider. `description={null}` some com a
descrição.

Passe o erro em `error` quando ele vem de uma request: para um abort — `AbortError`,
`SessionSupersededError`, `ResumableUploadSupersededError` — o `ErrorState` não
renderiza **nada** (#895). A pessoa cancelou, ou a request era de uma sessão que já
acabou; "Algo deu errado" seria sobre nada que ela fez. O texto continua vindo de
`title`/`description`; `error` só decide se há falha. Veja
[HTTP → Abort não é erro](../http.md#abort-nao-e-erro-isabortlikeerror).

```tsx
import { useQuery } from "@tanstack/react-query";
import { ErrorState, useDescribeApiError } from "tempest-react-sdk";

export function Pedidos({ carregar }: { carregar: () => Promise<string[]> }) {
    const describe = useDescribeApiError();
    const pedidos = useQuery({ queryKey: ["pedidos"], queryFn: carregar });
    if (pedidos.isError) {
        return (
            <ErrorState
                error={pedidos.error}
                description={describe(pedidos.error, "Não foi possível carregar os pedidos.")}
                onRetry={() => void pedidos.refetch()}
            />
        );
    }
    return <p>{pedidos.data?.length ?? 0} pedidos</p>;
}
```

## `PermissionPage`

<!-- gallery:device-capture -->
[![Captura de dispositivo na gallery](../assets/gallery/device-capture.webp)](../gallery.md)

*Seção `device-capture` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** a tela depende de câmera, microfone, localização ou notificações
e precisa explicar o porquê antes de pedir — e dizer o que fazer quando a pessoa
bloqueou. Com a permissão concedida, renderiza `children`; antes disso, ocupa o
lugar deles.

```tsx
import { PermissionPage } from "tempest-react-sdk";

export function LerIngresso() {
    return (
        <PermissionPage
            permission="camera"
            rationale="Precisamos da câmera para ler o QR do seu ingresso."
            onGranted={() => console.info("câmera liberada")}
        >
            <p>Aponte a câmera para o QR.</p>
        </PermissionPage>
    );
}
```

Uma tela por estado, lido pela Permissions API **sem** disparar o prompt:

| Estado | O que aparece |
| --- | --- |
| carregando | `Spinner` — nada de `children` antes da primeira leitura |
| `prompt` | título, motivo e o botão **Permitir** (o pedido real: `getUserMedia`, `getCurrentPosition` ou `Notification.requestPermission`) |
| `unknown` | igual a `prompt`: sem a Permissions API, pedir é o único jeito de saber |
| `granted` | `children`; `onGranted` dispara uma vez por transição |
| `denied` | o motivo, os passos para liberar **neste navegador** e **Verificar de novo** |
| sem suporte | por que não dá (sem HTTPS para a câmera; notificação no iPhone fora do app instalado), sem botão |
| erro | câmera ausente ou em uso: texto de erro e **Tentar de novo** |

O prompt só abre pelo botão, nunca na montagem: pedir antes de a pessoa saber por
quê é o jeito mais certo de ganhar um bloqueio permanente. Câmera e microfone abrem
o stream e **encerram as faixas na hora** — a luz da câmera apaga, e o seu
componente abre o stream dele quando montar.

`denied` é pegajoso: o navegador não pergunta de novo, e uma página não abre as
configurações do site. Por isso a tela mostra os passos da família detectada pelo
user agent (`chromium`, `firefox`, `safari`, `ios`, `other`; force com `browser`
ou troque a lista inteira com `instructions`). Ela volta sozinha quando a pessoa
libera: escuta o evento `change` da permissão e relê quando a aba volta a ficar
visível — o Safari aceita `onchange` mas nunca o dispara (WebKit 259432).

Props com o mesmo nome no native SDK (`tempest-react-native-sdk`):
`permission`, `children`, `onGranted`, `title`, `rationale`, `icon`, `allowLabel`,
`errorTitle`, `errorDescription`, `retryLabel`. O que muda na Web:

- `permission` aceita `"geolocation"` (o nome da Web) e `"location"` (o do native) —
  as duas pedem a mesma coisa.
- No lugar de `settingsLabel` (que abre os ajustes do sistema no native) há
  `recheckLabel`, porque nenhuma página abre as configurações do navegador.
- `style` é `CSSProperties`; há também `className`, `instructions` e `browser`.

Os textos padrão vêm do [i18n](../i18n.md#textos-padrao-dos-componentes)
(`tempest.permission.*`): pt-BR sem provider, inglês com locale `en`.

### Só o estado: `usePermissionStatus`

Para montar a sua tela, o hook entrega o mesmo estado que a `PermissionPage` usa:

```tsx
import { Button, usePermissionStatus } from "tempest-react-sdk";

export function BotaoLocalizacao() {
    const local = usePermissionStatus("geolocation");
    if (local.isLoading) return null;
    if (local.status === "denied") return <p>Libere a localização nas configurações do site.</p>;
    if (local.granted) return <p>Localização liberada.</p>;
    return (
        <Button loading={local.isRequesting} onClick={() => void local.request()}>
            Usar minha localização
        </Button>
    );
}
```

`status` é `"prompt" | "granted" | "denied" | "unknown"`. Duas correções sobre o que
o navegador informa: um prompt **dispensado** (fechado sem escolher) rejeita com o
mesmo `NotAllowedError` de um bloqueio, então o hook relê a permissão e só marca
`"denied"` se ela disser `denied`; e um pedido aceito não volta a `"prompt"` numa
releitura, só a `"denied"`. Notificações leem `Notification.permission` primeiro,
que existe até onde a Permissions API não existe.

Suporte dos nomes na Permissions API (`@mdn/browser-compat-data` 8.1.14, conferido
no Chromium 159 com Playwright); versão mais antiga lê `"unknown"`:

| nome | Chrome | Firefox | Safari |
| --- | --- | --- | --- |
| `camera` | 64 | 132 | 16 |
| `microphone` | 64 | 132 | 16 |
| `geolocation` | 43 | 46 | 16 |
| `notifications` | 43 | 46 | 16.4 |

## `PermissionPrompt`

**Quando usar:** o app pede a permissão no meio de um fluxo — no toque em
**Escanear**, em **Receber avisos** — e precisa explicar antes, sem trocar de tela.
Para uma tela inteira que só existe com a permissão, use a
[`PermissionPage`](#permissionpage).

O diálogo do navegador não aceita texto seu, e um **Bloquear** nele é permanente: a
página não consegue perguntar de novo. O `PermissionPrompt` aparece antes dele. Só
**Permitir** chama o navegador; **Agora não**, o fundo e `Esc` fecham sem chamar, e a
pergunta de verdade continua disponível para depois.

### Num handler: `usePermissionPrompt`

O caso mais comum. Monte um `ModalsProvider` na raiz e chame `ask`:

```tsx
import { Button, ModalsProvider, usePermissionPrompt } from "tempest-react-sdk";

function BotaoEscanear({ onLiberado }: { onLiberado: () => void }) {
    const { ask } = usePermissionPrompt();

    async function escanear(): Promise<void> {
        const status = await ask("camera", {
            title: "Escanear o ingresso",
            rationale: "A câmera só fica ligada enquanto você lê o código.",
        });
        if (status === "granted") onLiberado();
    }

    return <Button onClick={() => void escanear()}>Escanear</Button>;
}

export function App() {
    return (
        <ModalsProvider>
            <BotaoEscanear onLiberado={() => console.info("abre o scanner")} />
        </ModalsProvider>
    );
}
```

`ask` resolve o status quando o prompt fecha:

| Situação | O que aparece | `ask` resolve |
| --- | --- | --- |
| já concedida | nada | `"granted"` |
| `prompt` ou `unknown` | o pedido; **Permitir** chama o navegador | o que o navegador respondeu |
| **Agora não**, fundo ou `Esc` | fecha, sem chamar o navegador | o status atual, normalmente `"prompt"` |
| `denied` | os passos para liberar neste navegador e **Verificar de novo** | `"granted"` assim que a pessoa libera |
| navegador sem a API | o motivo e **Fechar** | `"unknown"` |

- A variante bloqueada relê a permissão quando a aba ou a janela volta ao foco, no
  evento `change` e em **Verificar de novo**, e fecha sozinha quando ela é liberada.
- `ask` **rejeita** quando o motivo não é uma recusa: câmera ausente ou em uso.
- Pedidos simultâneos da mesma permissão dividem um prompt e uma promise.
- `modals.closeAll()` fecha o prompt e resolve o status atual.
- O código do prompt é um chunk à parte, baixado no primeiro `ask`.
- Fora de um `ModalsProvider`, o hook lança
  [`MissingProviderError`](../error-boundary.md).

### Nos hooks que já pedem: `prompt`

Os pontos do SDK que pedem permissão aceitam `prompt`: `true` para os textos padrão, ou
as mesmas opções do `ask`. Sem ela, nada muda — o navegador é chamado direto.

```tsx
import { Button, usePushSubscription } from "tempest-react-sdk";

export function ReceberAvisos() {
    const push = usePushSubscription({
        vapidPublicKey: "SUA_CHAVE_VAPID_PUBLICA",
        onSubscribe: () => undefined,
        prompt: { title: "Avisos do pedido", rationale: "Só quando o pedido mudar de status." },
    });
    return (
        <Button loading={push.loading} onClick={push.subscribe}>
            Receber avisos
        </Button>
    );
}
```

| Onde | Como passar | **Agora não** vira |
| --- | --- | --- |
| [`useGeolocation`](../hooks.md) | `{ prompt }` | `error.code === 1` |
| [`usePositionTracker`](../geo.md#explicar-antes-de-pedir-prompt) | `{ prompt }` | `lastError.code === 1` |
| [`createPositionTracker`](../geo.md#explicar-antes-de-pedir-prompt) | `{ prompt: ask }` ou `{ prompt: { ask, title } }` | `lastError.code === 1` |
| [`usePushSubscription`](../push.md#explicar-antes-de-pedir-prompt) | `{ prompt }` | `WebPushPermissionDeniedError` |
| [`WebPushClient`](../push.md#explicar-antes-de-pedir-prompt) | `subscribe({ prompt: ask })`, `requestPermission({ prompt: ask })` | `WebPushPermissionDeniedError`; `"default"` |
| [`useCameraStream`](../vision.md#usecamerastream-abrir-a-camera) | `{ prompt }` | `error.kind === "permission-denied"` |
| [`useMicrophone`](../audio.md#montando-voce-mesmo-os-hooks) | `{ prompt }` | `error.kind === "permission-denied"` |
| [`useMediaPermission`](../audio.md#permissao-sem-disparar-o-prompt) | `{ prompt }`, usado por `request()` | o estado não muda |

Os hooks acham o `ModalsProvider` sozinhos. `createPositionTracker` e `WebPushClient`
rodam fora do React, então recebem o `ask` do `usePermissionPrompt`. Quem abre um stream
ou uma leitura usa **o próprio** pedido: **Permitir** no `useCameraStream` faz um
`getUserMedia`, não dois.

### Não insistir: `cooldownDays`

```tsx
import { Button, usePermissionPrompt } from "tempest-react-sdk";

export function LojasPorPerto() {
    const { ask } = usePermissionPrompt();
    return (
        <Button onClick={() => void ask("geolocation", { cooldownDays: 7 })}>
            Lojas por perto
        </Button>
    );
}
```

Depois de um **Agora não**, os pedidos seguintes resolvem o status atual sem mostrar o
prompt por esses dias. A data fica no `localStorage`, na chave
`PERMISSION_PROMPT_DISMISSED_KEY` + `/<permissão>`; passe `storage` para guardar em outro
lugar. Desligado por padrão.

### O componente controlado

Quando você já tem o `open`, ou não quer um `ModalsProvider`:

```tsx
import { useState } from "react";
import { Button, PermissionPrompt } from "tempest-react-sdk";

export function UsarLocalizacao() {
    const [aberto, setAberto] = useState(false);
    return (
        <>
            <Button onClick={() => setAberto(true)}>Usar minha localização</Button>
            <PermissionPrompt
                permission="geolocation"
                open={aberto}
                onClose={() => setAberto(false)}
                onResult={(status, desfecho) => console.info(status, desfecho)}
            />
        </>
    );
}
```

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `permission` | `PermissionKind` | — | `"camera"`, `"microphone"`, `"geolocation"` (ou `"location"`), `"notifications"`. |
| `open` · `onClose` | `boolean` · `() => void` | — | `open` lê o status primeiro; `onClose` vem depois do `onResult`. |
| `onResult` | `(status, outcome) => void` | — | Uma vez por abertura. `outcome`: `"already"`, `"system"`, `"dismissed"` ou `"settings"`. |
| `onError` | `(error: Error) => void` | aviso no console em desenvolvimento | Falha que não é recusa. |
| `presentation` | `"sheet" \| "dialog"` | por largura | Folha de baixo (`Drawer`) abaixo de `md`, diálogo central (`Modal`) a partir dele. |
| `icon` | `ReactNode` | o ícone da permissão | `null` esconde. |
| `title` · `rationale` | `string` | `tempest.permission.*` | Diga o que a pessoa ganha, não o nome da API. `rationale` vale só para o pré-pedido. |
| `deniedRationale` | `string` | `tempest.permission.<permissão>.denied` | Texto da variante bloqueada, acima dos passos para liberar. |
| `labels` | `{ allow, notNow, recheck }` | `tempest.permission.*` | Textos dos botões. |
| `locale` | `"pt-BR" \| "en"` | o do `I18nProvider` | Idioma dos textos padrão. |
| `driver` | `PermissionDriver` | as APIs do navegador | `{ get, request, subscribe? }` para outra fonte ou para teste. |

As opções do `ask` são as mesmas de `presentation` para baixo, mais `cooldownDays` e
`storage`.

Tipos exportados, para tipar o que você repassa: `PermissionAsk` (o `ask`),
`PermissionPromptOptions` (o que ele aceita; `PermissionPromptContent` é a parte comum com o
componente, `PermissionPromptLabels` os botões), `PermissionPromptOutcome`,
`PermissionPromptStorage` (`getItem`/`setItem`, síncronos ou não), `PermissionPromptSetting`
(o `prompt` dos hooks) e `PermissionPromptGate` (o `prompt` do `createPositionTracker` e do
`WebPushClient`).

!!! warning "Não use o prompt para esconder a pergunta"
    Ele só adia. Chame `ask` no gesto que precisa da permissão, nunca na abertura do app:
    um pedido sem contexto recebe **Agora não**, com ou sem explicação.

No `tempest-react-native-sdk`, `PermissionPrompt` e `usePermissionPrompt` têm os mesmos
nomes. O que muda na Web: `labels.recheck` no lugar de `labels.settings` (página não abre
as configurações do navegador), o diálogo central em tela larga, e o `usePermissionPrompt`
pede um `ModalsProvider`.

## `OfflineIndicator`

**Quando usar:** avisar que o app está offline e confirmar quando a conexão volta. Guiado por `useOnline` — não renderiza nada online, então monte na raiz sem `if`.

```tsx
import { OfflineIndicator } from "tempest-react-sdk";

export function Raiz() {
    return <OfflineIndicator position="top" />;
}
```

`position`: `"top"` | `"bottom"` (default). Passe `children` pra substituir o corpo, ou `onlineFlashMs={0}` pra não piscar a confirmação. Veja [PWA & Offline-First](../pwa.md).

## `SyncStatusBadge`

<!-- gallery:pwa -->
[![PWA: Install · Push na gallery](../assets/gallery/pwa.webp)](../gallery.md)

*Seção `pwa` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** mostrar o estado do motor offline (sincronizado / sincronizando / pendente / offline / erro). Dois modos: passe `sync` pra conectar direto no motor (zero fiação), ou passe `tone` explícito (apresentacional, testável sem IndexedDB).

```tsx
import { SyncStatusBadge, useSyncStatus, type OfflineSync } from "tempest-react-sdk";

interface Nota {
    id: string;
    body: string;
}

export function Status({ notesSync }: { notesSync: OfflineSync<Nota> }) {
    const { tone, pending } = useSyncStatus(notesSync);

    return (
        <>
            <SyncStatusBadge sync={notesSync} />
            <SyncStatusBadge tone={tone} pending={pending} />
        </>
    );
}
```

`tone`: `"idle"` | `"syncing"` | `"pending"` | `"offline"` | `"error"`. `iconOnly` esconde o label; `labels` sobrescreve os textos por tom.

`sync` aceita o motor com o payload que ele tiver (`OfflineSync<Nota>` acima): a prop é tipada como `SyncStatusSource`, só o `getState` e o `subscribe` que o badge lê. Até a 0.92.0 ela era `OfflineSync<unknown>`, e todo motor tipado reprovava com TS2322 sob `strict` — o `enqueue` recebe o payload, então o motor não é covariante nele.

## `StorageUsage`

**Quando usar:** mostrar quanto do armazenamento do navegador o app usa, quanto disso ainda não foi enviado ao servidor, e avisar quando o espaço está acabando ou quando os dados pendentes podem ser apagados pelo navegador. O componente **não lê o navegador sozinho**: recebe os números por prop. `usage`, `quota` e `persisted` vêm do [`useStorageEstimate`](../pwa.md#4-durabilidade-peca-armazenamento-persistente); `pendingBytes` vem de quem sabe o que falta subir (o motor offline, a fila de upload do app); `warnAt` é o limite que **o app** escolhe.

```tsx
import { StorageUsage, useStorageEstimate } from "tempest-react-sdk";

export function Armazenamento({ pendingBytes }: { pendingBytes: number }) {
    const storage = useStorageEstimate({ pollMs: 30_000 });

    return (
        <StorageUsage
            usage={storage.usage}
            quota={storage.quota}
            persisted={storage.persisted}
            pendingBytes={pendingBytes}
            warnAt={0.9}
            onRequestPersist={storage.requestPersist}
        />
    );
}
```

Mostra "X de Y usados · Z pendentes de envio" com os bytes formatados por `formatBytes`. Avisa em dois casos:

- **Acima do limite**: `usage / quota >= warnAt` (default `0.8`) pinta a barra de vermelho e mostra "Armazenamento quase cheio".
- **Pendências em armazenamento não permanente**: `persisted === false` com `pendingBytes > 0`. Fora da tela inicial, o Safari apaga os dados do site depois de ~7 dias sem uso, e qualquer navegador pode despejar sob pressão de disco.

Com `persisted === false` e `onRequestPersist`, aparece o botão "Tornar armazenamento permanente"; se o callback devolve uma promise, o botão fica em `loading` até ela terminar. O SDK não chama `requestPersistentStorage()` sozinho porque no Firefox isso abre um pedido de permissão: quem decide o momento é o app.

| Prop               | Tipo                            | Default |
| ------------------ | ------------------------------- | ------- |
| `usage`            | `number \| null`                | —       |
| `quota`            | `number \| null`                | —       |
| `pendingBytes`     | `number \| null`                | —       |
| `persisted`        | `boolean \| null`               | —       |
| `warnAt`           | `number` (razão em `[0, 1]`)    | `0.8`   |
| `onRequestPersist` | `() => unknown`                 | —       |
| `labels`           | `Partial<StorageUsageLabels>`   | chaves `tempest.storage.*` (pt-BR sem provider) |

`null` é "o navegador não informa": com `usage` ou `quota` `null` (ou `quota` `0`) a barra dá lugar a uma frase, em vez de uma barra vazia que leria 0%. `pendingBytes` omitido esconde a linha de pendências; `persisted` `null` não mostra aviso nem botão.

**A11y:** a barra é `role="meter"` (nível, não progresso de tarefa) nomeada pelo título, com `aria-valuetext` igual ao "X de Y usados" que o olho lê. Os avisos usam `role="status"` (polido), não o `role="alert"` padrão do `Alert`: o componente costuma montar numa tela com o aviso já verdadeiro, e um anúncio assertivo a cada montagem interromperia o leitor.

## `PerfHud`

<!-- gallery:perf -->
[![Desempenho: etapas · CPU · bateria na gallery](../assets/gallery/perf.webp)](../gallery.md)

*Seção `perf` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** ver, em desenvolvimento, o que um [`createPerfMonitor`](../perf-monitor.md) está medindo — bateria e taxa de descarga, pressão de CPU, a latência do último toque e uma cascata das últimas interações com cada etapa. O componente **não lê o navegador sozinho**: recebe o snapshot do `usePerfMonitor(monitor)`, então o mesmo monitor que alimenta a telemetria de produção alimenta o HUD.

```tsx
import { PerfHud, createPerfMonitor, usePerfMonitor } from "tempest-react-sdk";

const perf = createPerfMonitor();

export function DevOverlay() {
    const snapshot = usePerfMonitor(perf);
    return import.meta.env.DEV ? <PerfHud snapshot={snapshot} /> : null;
}
```

Fechado, ocupa uma linha no canto ("Desempenho 82% · CPU normal · checkout 410 ms"); aberto, mostra:

- **Bateria**: nível, "na bateria"/"carregando" e a taxa em %/h — ou "medindo consumo…" até o segundo degrau de 1 %.
- **CPU**: o estado de pressão (`normal`, `moderada`, `alta`, `crítica`), em âmbar e vermelho nos dois últimos.
- **Último toque**: barra empilhada de espera do input, handler e pintura, com o número de cada um.
- **Interações**: as últimas `maxReports`, cada etapa numa linha recuada pela profundidade, com a barra posicionada pelo início e largura pela duração. Etapa que falhou fica vermelha.

| Prop          | Tipo                                                                     | Default          |
| ------------- | ------------------------------------------------------------------------ | ---------------- |
| `snapshot`    | `PerfSnapshot`                                                           | —                |
| `position`    | `"bottom-right" \| "bottom-left" \| "top-right" \| "top-left" \| "inline"` | `"bottom-right"` |
| `maxReports`  | `number`                                                                 | `5`              |
| `defaultOpen` | `boolean`                                                                | `false`          |
| `labels`      | `Partial<PerfHudLabels>`                                                 | chaves `tempest.perfHud.*` (pt-BR sem provider) |

Fonte que o navegador não expõe (bateria e pressão no Safari/Firefox) aparece como "indisponível neste navegador", nunca como zero; fonte suportada que ainda não respondeu aparece como "…". `"inline"` tira o `position: fixed`, para uma página de debug.

**A11y:** é um `<aside>` nomeado pelo título — o único landmark; os blocos de dentro não são `region`, e um segundo HUD na mesma página recebe `aria-label` próprio — com o conteúdo dentro de um `<details>` nativo — abre e fecha pelo teclado sem script. As barras são decorativas (`aria-hidden`): cada uma tem o número escrito ao lado.

## `UpdatePrompt`

**Quando usar:** avisar que há uma versão nova do app (service worker) e deixar o usuário recarregar. Par de `useServiceWorkerUpdate`.

```tsx
import { UpdatePrompt, useServiceWorkerUpdate } from "tempest-react-sdk";

export function AvisoDeAtualizacao() {
    const { updateAvailable, applyUpdate } = useServiceWorkerUpdate({ url: "/sw.js" });

    return <UpdatePrompt open={updateAvailable} onUpdate={applyUpdate} />;
}
```

Renderiza nada com `open={false}`. `onDismiss` (opcional) mostra o botão de dispensar; `position` `"top"`/`"bottom"`.

## A11y geral

- `Alert`/`Banner` com variant `warning`/`danger` usam `role="alert"` (anunciado imediatamente).
- `Toast` container é `aria-live="polite"` + `aria-atomic="false"` — só o toast novo é anunciado, não a pilha inteira. O ícone sem `iconLabel` fica `aria-hidden`.
- `Spinner`/`Progress.indeterminate` adicionam `aria-busy="true"`.
- `Skeleton` é decorativo — não anuncia (`aria-hidden`).
- `Stat.value` com tabular-nums alinha valores numéricos em colunas.

## Resumo

- **Nunca deixe uma ação assíncrona sem feedback**: `Spinner`/`Skeleton` durante, `Toast`/`Alert` ao terminar.
- Mensagens por escopo: `Alert` (inline/contextual), `Banner` (global/topo), `Toast` (transiente).
- `EmptyState` = sucesso sem dados; `ErrorState` = falha com retry. Não troque um pelo outro.
- `Toast` só para feedback descartável; erros acionáveis ficam em `Alert`/`ErrorState`.
- `PermissionPage` explica antes de pedir e, se bloqueado, ensina a liberar no navegador da pessoa.
- `PermissionPrompt` faz o mesmo por cima da tela atual; **Agora não** nunca chama o navegador. Nos hooks, é a opção `prompt`.

Páginas relacionadas:

- [Entrada de dados](./inputs.md) — `error` em campos de formulário, complementar a `Alert` de seção.
- [Dados](./data.md) — `Table`/`DataTable` que combinam com `Skeleton` (loading) e `EmptyState`/`ErrorState`.
- [Sobreposições](./overlay.md) — `ConfirmDialog` para ações destrutivas que pedem confirmação antes do `Toast`.
- [Layout](./layout.md) — `Grid` para dispor vários `Stat`; `Center` para `Spinner` em tela cheia.
