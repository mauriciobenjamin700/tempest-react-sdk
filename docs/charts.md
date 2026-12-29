# Charts (recharts)

Gráficos transformam números em forma: uma tendência que sobe, uma fatia que
domina, um eixo onde uma série cruza a outra. O SDK embrulha o
[recharts](https://recharts.org) em cinco componentes temados — `AreaChart`,
`BarChart`, `LineChart`, `PieChart` e `RadarChart` — que recebem **dados
tabulares simples** (um array de objetos) e cuidam de eixos, grid, legenda,
tooltip e cores pra você.

Você não monta `<XAxis>`/`<YAxis>`/`<Tooltip>` na mão: passa `data`, diz qual
chave é o eixo (`index`) e quais chaves virar séries (`categories`), e o
componente faz o resto.

<!-- gallery:dataviz-scales -->
[![Escalas contínuas (heatmap) na gallery](assets/gallery/dataviz-scales.webp)](gallery.md)

*Seção `dataviz-scales` da [gallery](gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

## Por que um subpath separado

Os gráficos não vêm do barrel principal. Você os importa de
`tempest-react-sdk/charts`:

```tsx
import { BarChart, LineChart, AreaChart } from "tempest-react-sdk/charts";
```

!!! info "Por que isolar os charts num subpath?"
    O `recharts` é uma dependência **pesada** (D3 por baixo). A maioria dos apps
    Tempest não desenha gráfico nenhum — e seria injusto cobrar esse peso de
    todos. Por isso os charts moram num subpath dedicado e o `recharts` fica
    **externalizado** no bundle do SDK. Apps que nunca importam de
    `tempest-react-sdk/charts` **não pagam nada**: o tree-shaking do bundler do
    app remove tudo.

!!! tip "Só quer a forma da série? Não precisa de chart"
    Um mini-gráfico inline — tendência numa célula de tabela, ao lado de um KPI —
    é o [`Sparkline`](./components/data.md#sparkline), que mora na **entrada
    raiz** e é SVG puro. Nenhum `recharts` envolvido. Use os charts desta página
    quando o leitor precisa **ler valores no eixo**.

Isso é o mesmo padrão do **caller injeta a dependência pesada** que o SDK já usa
nos adapters de telemetria (Sentry/PostHog) e feature flags
(GrowthBook/LaunchDarkly): o SDK descreve a integração, mas a biblioteca de
verdade fica por conta do app. A diferença é que aqui o `recharts` é uma **peer
dependency opcional** — você o instala uma vez e os cinco componentes o
reutilizam.

### Instalação

```bash
npm i recharts
```

!!! warning "Sem o `recharts`, os charts não renderizam"
    Como o `recharts` é peer dep **opcional**, o `npm install tempest-react-sdk`
    não o traz junto. Se você importar de `tempest-react-sdk/charts` sem ter
    rodado `npm i recharts`, o build quebra com `Cannot find module 'recharts'`.
    Instale-o no app que de fato usa gráficos.

!!! note "recharts 3.2 ou mais novo"
    O peer é `recharts@^3.2.0`: o eixo Y que se ajusta ao rótulo (`yAxisWidth="auto"`)
    só existe a partir dessa versão: o código do `YAxis` do 2.15 e do 3.0/3.1 não
    trata `"auto"` e soma a largura como número.

## A família cartesiana: Area, Bar, Line

`AreaChart`, `BarChart` e `LineChart` compartilham a **mesma** interface de
props, `CartesianChartProps`. Aprenda uma e você sabe as três — troca só o nome
do componente.

O modelo mental é sempre o mesmo:

- `data` — suas linhas (array de objetos).
- `index` — a chave que vira o **eixo X** (rótulos: meses, dias, nomes…).
- `categories` — as chaves que viram **séries** (uma área/barra/linha cada).

### BarChart

```tsx
import { BarChart } from "tempest-react-sdk/charts";

const faturamento = [
  { mes: "Jan", receita: 12000, custo: 8000 },
  { mes: "Fev", receita: 15000, custo: 9000 },
  { mes: "Mar", receita: 18000, custo: 9500 },
  { mes: "Abr", receita: 21000, custo: 11000 },
];

export function FaturamentoMensal() {
  return (
    <BarChart
      data={faturamento}
      index="mes"
      categories={["receita", "custo"]}
      valueFormatter={(v) => `R$ ${v.toLocaleString("pt-BR")}`}
      height={320}
    />
  );
}
```

Duas séries (`receita`, `custo`), agrupadas lado a lado por mês. O
`valueFormatter` formata os números no tooltip **e** no eixo Y.

### LineChart

Mesma forma de dados, mesmo `index` e `categories` — só muda o componente:

```tsx
import { LineChart } from "tempest-react-sdk/charts";

const visitas = [
  { dia: "Seg", organico: 320, pago: 120 },
  { dia: "Ter", organico: 410, pago: 150 },
  { dia: "Qua", organico: 380, pago: 90 },
  { dia: "Qui", organico: 520, pago: 200 },
  { dia: "Sex", organico: 610, pago: 240 },
];

export function VisitasSemanais() {
  return (
    <LineChart
      data={visitas}
      index="dia"
      categories={["organico", "pago"]}
      valueFormatter={(v) => v.toLocaleString("pt-BR")}
    />
  );
}
```

!!! note "O `LineChart` não aceita `stack`"
    O `Line` do recharts não tem `stackId`, então o `stack` que o `LineChart`
    recebia era ignorado sem aviso. Desde o #928 a prop saiu do tipo
    (`LineChartProps`): passá-la é erro de compilação, não um no-op. Para
    empilhar, use o `AreaChart` ou o `BarChart`.

### AreaChart (com `stack`)

```tsx
import { AreaChart } from "tempest-react-sdk/charts";

const trafego = [
  { hora: "08h", desktop: 120, mobile: 80, tablet: 20 },
  { hora: "12h", desktop: 200, mobile: 160, tablet: 30 },
  { hora: "18h", desktop: 90, mobile: 240, tablet: 25 },
  { hora: "22h", desktop: 60, mobile: 300, tablet: 40 },
];

export function TrafegoPorDispositivo() {
  return (
    <AreaChart
      data={trafego}
      index="hora"
      categories={["desktop", "mobile", "tablet"]}
      stack
      valueFormatter={(v) => `${v} sessões`}
    />
  );
}
```

Com `stack`, as três áreas se empilham e o topo mostra o total por hora.

### `CartesianChartProps` — referência

| Prop             | Tipo                        | Default                | O que faz                                                                       |
| ---------------- | --------------------------- | ---------------------- | ------------------------------------------------------------------------------- |
| `data`           | `ChartData`                 | —                      | Linhas a plotar (array de objetos `chave → string \| number`).                  |
| `index`          | `string`                    | —                      | Chave da linha usada no eixo X (cartesiano) ou eixo angular (radar).            |
| `categories`     | `string[]`                  | —                      | Chaves a plotar, uma série cada.                                                |
| `colors`         | `string[]`                  | tokens `--tempest-chart-*` | Cores das séries, cicladas por categoria.                                       |
| `height`         | `number`                    | `300`                  | Altura do gráfico em pixels.                                                     |
| `width`          | `number`                    | —                      | Largura fixa em px. Quando definida, dispensa o `ResponsiveContainer`.          |
| `stack`          | `boolean`                   | `false`                | Empilha as séries num `stackId` comum. Só Area e Bar.                           |
| `showLegend`     | `boolean`                   | `true`                 | Renderiza a legenda.                                                            |
| `showGrid`       | `boolean`                   | `true`                 | Renderiza o grid cartesiano.                                                    |
| `showTooltip`    | `boolean`                   | `true`                 | Renderiza o tooltip.                                                            |
| `valueFormatter` | `(value: number) => string` | —                      | Formata valores numéricos no tooltip e no eixo Y.                               |
| `labels`         | `Record<string, string>`    | —                      | Nome de cada série na legenda e no tooltip, por chave de `categories`.          |
| `yAxisWidth`     | `number \| "auto"`          | `"auto"`               | Largura do eixo Y em px, ou `"auto"` para caber o maior rótulo. Não no Radar.   |
| `yAxisFormatter` | `(value: number) => string` | `valueFormatter`       | Formata só os rótulos do eixo Y. Não no Radar.                                  |
| `xAxisFormatter` | `(value: string \| number) => string` | —            | Formata os rótulos do eixo X a partir do valor cru de `index`. Não no Radar.    |
| `tooltipLabelFormatter` | `(value: string \| number) => string` | `xAxisFormatter` | Formata o cabeçalho do tooltip. Não no Radar.                          |
| `referenceLines` | `ChartReferenceLine[]`      | —                      | Linhas horizontais em valores fixos (meta, teto). Não no Radar.                 |
| `seriesStyle`    | `Record<string, ChartSeriesStyle>` | —               | Traço por série (`dashed`, `strokeWidth`). Só Area e Line.                      |
| `loading`        | `boolean`                   | `false`                | Mostra um skeleton na altura do gráfico.                                        |
| `emptyState`     | `ReactNode`                 | `EmptyState` com texto do i18n | O que mostrar quando `data` está vazio.                                 |
| `className`      | `string`                    | —                      | Classe extra aplicada ao wrapper do gráfico.                                    |

`ChartData = Array<Record<string, string | number>>` — cada linha mapeia uma
chave de coluna a um rótulo (string) ou valor (number).

!!! tip "Uma série, ou várias"
    `categories` é um array, então você decide quantas séries quer. Uma só
    (`categories={["receita"]}`) desenha um gráfico simples; várias desenham
    séries comparativas, cada uma com a próxima cor da paleta.

### Rótulo da série separado da chave do dado (`labels`)

A legenda e o tooltip mostram o **nome da série**, que por padrão é a própria
chave (`"done"`). Para traduzir, passe `labels` — um mapa chave → texto. Os dados
continuam com as chaves que a API mandou:

```tsx
import { BarChart } from "tempest-react-sdk/charts";

const semana = [
    { dia: "seg", done: 34, noShow: 3 },
    { dia: "ter", done: 29, noShow: 5 },
];

export function Atendimentos({ t }: { t: (key: string) => string }) {
    return (
        <BarChart
            data={semana}
            index="dia"
            categories={["done", "noShow"]}
            labels={{ done: t("series.done"), noShow: t("series.noShow") }}
            stack
        />
    );
}
```

Categoria sem entrada em `labels` mostra a chave. Vale para `AreaChart`,
`BarChart`, `LineChart` e `RadarChart`. O `PieChart` não precisa: o nome de
cada fatia já vem da coluna `index`.

### Eixo de valor: largura e formato

Sem configuração, o eixo Y **se ajusta ao maior rótulo** (`yAxisWidth="auto"`).
Antes ele reservava 60 px fixos, e `"R$ 50.000"` perdia os primeiros 10 px —
em qualquer largura de tela, não só no celular (medido no Chromium, #740).

Rótulo longo ocupa espaço do gráfico no celular. Para o eixo, use um formato
curto em `yAxisFormatter`; o tooltip continua com o valor exato do
`valueFormatter`:

```tsx
import { LineChart } from "tempest-react-sdk/charts";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlCompacto = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
});

const meses = [
    { mes: "out", total: 164750 },
    { mes: "nov", total: 186430 },
];

export function Faturamento() {
    return (
        <LineChart
            data={meses}
            index="mes"
            categories={["total"]}
            valueFormatter={(v) => brl.format(v)}
            yAxisFormatter={(v) => brlCompacto.format(v)}
        />
    );
}
```

O eixo mostra `R$ 186 mil`; o tooltip, `R$ 186.430,00`. Para alinhar as áreas de
plotagem de gráficos empilhados, fixe a largura com um número
(`yAxisWidth={72}`).

### Série temporal: eixo X, linha de referência e estilo por série

Um painel de latência tem timestamp no eixo X, uma meta a marcar e uma série de
máximo que não deve dominar p50 e p95. Deixe o timestamp **numérico** nos dados
(epoch ms) e formate na borda:

- `xAxisFormatter` formata os rótulos do eixo X — curto, porque o espaço é pouco;
- `tooltipLabelFormatter` formata o cabeçalho do tooltip — completo, com a data.
  Sem ele, o tooltip usa o `xAxisFormatter`;
- `referenceLines` desenha linhas horizontais em valores fixos;
- `seriesStyle` deixa uma série tracejada ou mais fina, e a legenda acompanha.

```tsx
import { LineChart } from "tempest-react-sdk/charts";

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

const inicio = Date.UTC(2026, 11, 21, 9);
const latencia = [0, 1, 2, 3, 4, 5].map((h) => ({
    em: inicio + h * 3_600_000,
    p50: 120 + h * 8,
    p95: 260 + h * 15,
    max: 410 + h * 30,
}));

export function PainelLatencia() {
    return (
        <LineChart
            data={latencia}
            index="em"
            categories={["p50", "p95", "max"]}
            labels={{ p50: "p50", p95: "p95", max: "Máx." }}
            valueFormatter={(v) => `${v} ms`}
            xAxisFormatter={(v) => hora.format(Number(v))}
            tooltipLabelFormatter={(v) => dataHora.format(Number(v))}
            referenceLines={[{ y: 300, label: "Meta p95" }]}
            seriesStyle={{ max: { dashed: true, strokeWidth: 1 } }}
        />
    );
}
```

`ChartReferenceLine` é `{ y, label?, color?, dashed? }`:

- **tracejada por padrão** (`dashed: false` para linha cheia), para nunca ser
  lida como uma série;
- **cor do tema por padrão**: linha e rótulo saem de `--tempest-chart-axis`,
  relido quando o tema troca. `color` aceita uma cor literal — como em `colors`,
  `var(...)` não funciona, porque o recharts escreve atributo SVG. O rótulo fica
  sempre no token do eixo, mesmo com `color`: cor de série como texto reprova o
  contraste de 4,5:1;
- **sempre visível**: o eixo Y cresce para incluir a linha. O padrão do recharts
  descarta uma linha fora do alcance dos dados, e uma meta que os dados nunca
  alcançaram é justamente a que o leitor precisa ver.

`ChartSeriesStyle` é `{ dashed?, strokeWidth?, curveType? }`. A série tracejada ganha na
legenda um traço tracejado no lugar do ícone padrão — é o único ícone do recharts
que desenha o tracejado da série. Vale para `LineChart` e `AreaChart`; o
`BarChart` não tem traço.

Para séries de contagem inteira não negativa (onde `monotone` pode curvar abaixo de
zero perto de um dia zerado, #991), combine:

- `curveType="linear"` ou `"stepAfter"` (padrão `"monotone"`), também aceito por
  série em `seriesStyle`;
- `showDots` no `LineChart` (padrão `false`) para marcar cada ponto;
- `animation={false}` no `LineChart` e no `AreaChart` para desligar a animação de
  entrada (`isAnimationActive`);
- `xAxisInterval` (ex.: `0` ou `"preserveStartEnd"`) e `xAxisPadding` (ex.:
  `{ left: 16, right: 16 }` ou `"gap"`) em `LineChart`, `AreaChart` e `BarChart`
  para evitar que o primeiro rótulo seja suprimido na borda;
- `yAxisAllowDecimals={false}` e `yAxisDomain={[0, "auto"]}` em `LineChart`,
  `AreaChart` e `BarChart` para travar o eixo Y em inteiros a partir de zero.

## Carregando e vazio

Com `data=[]`, o recharts desenha a linha do eixo, o grid e a legenda sem nada
dentro — parece um gráfico quebrado. Os cinco gráficos tratam os dois estados:

- `loading` troca o gráfico por um skeleton **na mesma altura** (e na mesma
  largura, quando `width` é fixa), então nada abaixo dele pula quando os dados
  chegam. Vence o estado vazio.
- Com `data` vazio, aparece o `emptyState` — numa caixa da mesma altura. Sem a
  prop, um `EmptyState` com o texto `tempest.charts.empty` do i18n: "Sem dados
  para exibir" em pt-BR, "No data to display" em inglês.

```tsx
import { BarChart } from "tempest-react-sdk/charts";

type Linha = {
    dia: string;
    pedidos: number;
};

export function PedidosDaSemana({ dados, carregando }: { dados: Linha[]; carregando: boolean }) {
    return (
        <BarChart
            data={dados}
            index="dia"
            categories={["pedidos"]}
            height={240}
            loading={carregando}
            emptyState={<p>Nenhum pedido no período.</p>}
        />
    );
}
```

O ternário que cada página repetia
(`isLoading ? <Skeleton /> : data.length ? <BarChart /> : <EmptyState />`) cabe
nas duas props. O skeleton anuncia `role="status"` com o rótulo
`tempest.charts.loading` ("Carregando gráfico" / "Loading chart").

## PieChart

A `PieChart` tem uma forma de dados diferente: **uma linha por fatia**. Em vez de
`categories`, você diz qual chave segura o **valor** (`category`) e qual segura o
**rótulo** (`index`).

```tsx
import { PieChart } from "tempest-react-sdk/charts";

const planos = [
  { plano: "Free", usuarios: 4200 },
  { plano: "Pro", usuarios: 1800 },
  { plano: "Business", usuarios: 600 },
  { plano: "Enterprise", usuarios: 120 },
];

export function DistribuicaoDePlanos() {
  return (
    <PieChart
      data={planos}
      category="usuarios"
      index="plano"
      donut
      valueFormatter={(v) => `${v.toLocaleString("pt-BR")} usuários`}
    />
  );
}
```

Cada linha vira uma fatia colorida pela próxima cor da paleta. Com `donut`, o
centro fica vazio (raio interno de 60%) — ótimo pra colocar um total no meio.

### `PieChartProps` — referência

| Prop             | Tipo                        | Default                | O que faz                                                              |
| ---------------- | --------------------------- | ---------------------- | --------------------------------------------------------------------- |
| `data`           | `ChartData`                 | —                      | Linhas a plotar, uma fatia cada.                                      |
| `category`       | `string`                    | —                      | Chave da linha com o **valor** numérico da fatia.                     |
| `index`          | `string`                    | —                      | Chave da linha com o **nome/rótulo** da fatia.                        |
| `colors`         | `string[]`                  | tokens `--tempest-chart-*` | Cores das fatias, cicladas por fatia.                                 |
| `height`         | `number`                    | `300`                  | Altura do gráfico em pixels.                                          |
| `width`          | `number`                    | —                      | Largura fixa em px. Quando definida, dispensa o `ResponsiveContainer`.|
| `donut`          | `boolean`                   | `false`                | Renderiza como rosca (raio interno não-zero) em vez de pizza cheia.   |
| `showLegend`     | `boolean`                   | `true`                 | Renderiza a legenda.                                                  |
| `showTooltip`    | `boolean`                   | `true`                 | Renderiza o tooltip.                                                  |
| `valueFormatter` | `(value: number) => string` | —                      | Formata valores numéricos no tooltip.                                 |
| `loading`        | `boolean`                   | `false`                | Mostra um skeleton na altura do gráfico.                              |
| `emptyState`     | `ReactNode`                 | `EmptyState` com texto do i18n | O que mostrar quando `data` está vazio.                       |
| `className`      | `string`                    | —                      | Classe extra aplicada ao wrapper.                                     |

!!! note "A `PieChart` não tem `showGrid` nem `stack`"
    Pizza não tem grid cartesiano nem empilhamento — essas props da família
    cartesiana simplesmente não existem aqui.

## RadarChart

A `RadarChart` reusa `CartesianChartProps` (mesma assinatura de Area/Bar/Line),
mas plota polígonos num eixo radial: `index` vira o **eixo angular** (os vértices)
e cada entrada de `categories` vira um polígono.

```tsx
import { RadarChart } from "tempest-react-sdk/charts";

const skills = [
  { atributo: "Velocidade", time_a: 80, time_b: 65 },
  { atributo: "Defesa", time_a: 70, time_b: 90 },
  { atributo: "Ataque", time_a: 95, time_b: 75 },
  { atributo: "Resistência", time_a: 60, time_b: 85 },
  { atributo: "Técnica", time_a: 88, time_b: 80 },
];

export function ComparativoDeTimes() {
  return (
    <RadarChart
      data={skills}
      index="atributo"
      categories={["time_a", "time_b"]}
      valueFormatter={(v) => `${v} pts`}
    />
  );
}
```

Dois polígonos sobrepostos comparam `time_a` e `time_b` em cada atributo —
perfeito pra comparar perfis multidimensionais.

!!! note "A `RadarChart` ignora `showGrid` e `stack`"
    O radar sempre desenha seu próprio `PolarGrid` (não há `showGrid`), e não
    empilha séries (`stack` é ignorado). `showLegend`/`showTooltip`/`colors`/
    `valueFormatter` funcionam normalmente.

## Cores e tema

**Você não precisa fazer nada:** por padrão as séries saem dos tokens
`--tempest-chart-1` … `--tempest-chart-8` do tema. Trocar a marca com
`createTheme({ chart: [...] })` move os gráficos junto, e virar o tema escuro
troca a paleta pela versão clareada — sem prop nenhuma no gráfico.

```css
/* o que o SDK já define (colors.css) */
:root {
  --tempest-chart-1: #2563eb; /* azul    */
  --tempest-chart-2: #16a34a; /* verde   */
  --tempest-chart-3: #f59e0b; /* âmbar   */
  --tempest-chart-4: #7c3aed; /* violeta */
  --tempest-chart-5: #ec4899; /* rosa    */
  --tempest-chart-6: #06b6d4; /* ciano   */
  --tempest-chart-7: #ea580c;
  --tempest-chart-8: #0f766e;
}
```

!!! warning "Uma paleta de 6 cores não deve virar 8"
    Se você define só `chart-1..6`, o leitor continuaria andando nos
    `--tempest-chart-7`/`-8` embutidos do SDK e o gráfico com 7 séries sairia com
    paleta misturada — 6 cores da sua marca + 2 sobras. Por isso existe
    `--tempest-chart-count`: o `createTheme` escreve quantas cores o tema tem, e o
    `resolveChartColors` para ali. Definindo tokens à mão, declare junto:

    ```css
    :root {
      --tempest-chart-1: #0f766e;
      --tempest-chart-2: #f97316;
      --tempest-chart-count: 2;
    }
    ```

Sobrescreva no seu CSS, ou gere com o factory de tema:

```tsx
import { applyTheme, createTheme } from "tempest-react-sdk";

applyTheme(createTheme({
  primary: "#0f766e",
  chart: ["#0f766e", "#f97316", "#9333ea"],
}));
```

!!! danger "`colors={["var(--meu-token)"]}` **não** funciona"
    O recharts aplica cor como **atributo de apresentação** do SVG
    (`fill="…"`), e navegador nenhum substitui `var()` ali — custom property só
    é resolvida em **declaração** CSS. Um `var()` passado em `colors` renderiza
    como cor inválida (série invisível).

    É por isso que o SDK **lê os tokens** via `getComputedStyle` e entrega cor
    literal pro recharts. Se você precisa do valor de um token seu em JS, use o
    mesmo caminho:

    ```tsx
    import { readThemeToken } from "tempest-react-sdk";

    const marca = readThemeToken("--minha-marca"); // "#0f766e"
    ```

Para um gráfico específico, `colors` continua ganhando de tudo — é a via de
escape, ciclada por índice da série (ou fatia):

```tsx
import { BarChart, DEFAULT_CHART_COLORS } from "tempest-react-sdk/charts";

export function VendasComCoresDaMarca() {
  return (
    <BarChart
      data={vendas}
      index="mes"
      categories={["loja_a", "loja_b", "loja_c"]}
      colors={["#0f766e", "#f97316", "#9333ea"]}
    />
  );
}

// Ajustar só a primeira cor e manter o resto do fallback:
const minhaPaleta = ["#e11d48", ...DEFAULT_CHART_COLORS.slice(1)];
```

`DEFAULT_CHART_COLORS` é o **fallback**, usado quando os tokens não são
legíveis: sem `styles.css` importado, fora do browser (testes, script de build)
ou numa página que removeu os tokens.

### Resolvendo tokens você mesmo

```tsx
import { resolveChartColors, useChartColors } from "tempest-react-sdk/charts";

// dentro de um componente — re-resolve quando o tema virar
const colors = useChartColors();

// fora do React (canvas, export de imagem, tooltip customizado)
const palette = resolveChartColors();
```

`useChartColors` observa o atributo `data-tempest-theme` e re-resolve na troca de
tema; passar um array explícito curto-circuita o hook (nenhum observer é criado).
Precisa da cor do grid/eixo fora do React? `resolveChartChrome("grid" | "axis")`.

!!! tip "Tema escopado numa seção"
    Os dois aceitam um elemento: `useChartColors(undefined, sectionRef.current)`
    resolve os tokens **daquela** subárvore, então uma seção com tema próprio
    pinta seus gráficos com a paleta dela.

### Eixo, grid e tooltip

O texto dos eixos, as linhas de eixo e o grid saem de `--tempest-chart-axis` e
`--tempest-chart-grid`; o tooltip sai de `--tempest-surface`, `--tempest-border`
e `--tempest-text`; o texto da legenda, de `--tempest-text-muted`. Nos dois temas,
sem prop nenhuma. ✅

| Peça | Token | Claro | Escuro |
| --- | --- | --- | --- |
| texto e linha do eixo | `--tempest-chart-axis` → `--tempest-text-subtle` | 4,97:1 no `bg` | 5,19:1 no `bg` |
| grid | `--tempest-chart-grid` → `--tempest-border` | linha fina | linha fina |
| caixa do tooltip | `--tempest-surface` + `--tempest-border` | | |
| texto do tooltip | `--tempest-text` | 16,85:1 | 16,14:1 |
| texto da legenda | `--tempest-text-muted` (o ícone fica na cor da série) | 7,69:1 | 9,11:1 |

Contraste medido na 0.101.0 + #766, Chromium headless sobre a gallery buildada
(seção `#ex-chart-labels-axis`, `transition` desligada, 1280 e 390 px), lendo
`getComputedStyle` do texto e do fundo efetivo.

!!! info "Por que o tooltip não pinta cada linha com a cor da série"
    O padrão do recharts escreve cada linha do tooltip na cor da série. Como
    texto, a cor de série não passa: a paleta é calibrada para marca (3:1), não
    para texto (4,5:1). A linha continua nomeando a série; a cor fica no ícone
    da legenda e no próprio gráfico.

Montando um gráfico recharts à mão? Use as mesmas peças:

```tsx
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_TOOLTIP_STYLES, useChartChrome } from "tempest-react-sdk/charts";

export function GraficoProprio({ data }: { data: Array<{ mes: string; total: number }> }) {
  const chrome = useChartChrome();
  return (
    <LineChart width={480} height={240} data={data}>
      <CartesianGrid strokeDasharray="3 3" stroke={chrome.grid} />
      <XAxis dataKey="mes" stroke={chrome.axis} tick={{ fill: chrome.axis }} />
      <YAxis stroke={chrome.axis} tick={{ fill: chrome.axis }} />
      <Tooltip {...CHART_TOOLTIP_STYLES} cursor={{ stroke: chrome.axis }} />
      <Line dataKey="total" />
    </LineChart>
  );
}
```

`useChartChrome` re-resolve na troca de tema, como `useChartColors`, e aceita o
mesmo elemento de escopo. `CHART_TOOLTIP_STYLES` usa `var()` direto: o tooltip é
HTML, não SVG, então o token resolve ali.

## Escala contínua: magnitude e polaridade

As 8 cores de série codificam **identidade** — qual série é qual. Um heatmap ou um
choropleth codifica **quanto**, e isso é outro trabalho: precisa de *um* hue
escalonado por claridade, não de oito hues.

```tsx
import { sequentialScale, divergingScale, scaleSteps } from "tempest-react-sdk";

const cor = sequentialScale({ min: 0, max: 250 });
<rect fill={cor(valor)} />;

// Polaridade: variação contra a meta
const desvio = divergingScale({ min: 80, max: 130, center: 100 });
<rect fill={desvio(realizado)} />;
```

| Export                  | O que faz                                                     |
| ----------------------- | ------------------------------------------------------------- |
| `sequentialScale`       | `{ min, max, ordinal? }` → `(valor) => cor`                   |
| `divergingScale`        | `{ min, max, center? }` → `(valor) => cor`                    |
| `scaleSteps`            | Todos os passos em ordem, pra montar a legenda                 |
| `SEQUENTIAL_STEP_COUNT` | `7`                                                           |
| `DIVERGING_STEP_COUNT`  | `9` (1–4 frio · 5 neutro · 6–9 quente)                        |
| `ORDINAL_START_STEP`    | `3` — primeiro passo que passa 2:1 na superfície                |

!!! info "Sai da raiz, não do `/charts`"
    São matemática de token pura, **sem recharts**. Quem mais precisa delas — um
    choropleth do `/br`, um heatmap feito à mão — não tem motivo pra instalar
    recharts. Custo medido: **365 B brotli** importando da raiz. O `/charts`
    re-exporta só por descoberta.

!!! tip "Devolvem token, não hex"
    O retorno é `var(--tempest-chart-sequential-4)`. Um heatmap pintado uma vez
    segue o tema — inclusive o escuro, cujos passos são **escolhidos** pra superfície
    escura, não invertidos do claro.

!!! warning "Sequencial deixa o zero recuar; ordinal não pode"
    Numa **sequencial** o passo mais claro some na superfície de propósito: é o que
    "quase nada" deve parecer num heatmap. Numa **ordinal** — degrau de funil, faixa,
    tier — cada passo é uma marca que alguém precisa ver, e um passo invisível é um
    dado perdido. Passe `ordinal: true` e a escala começa no passo 3.

    ```tsx
    sequentialScale({ min: 0, max: 4, ordinal: true }); // usa 3..7
    ```

!!! check "Cada braço da divergente escala pelo próprio alcance"
    Num domínio assimétrico (−5 a +80) os negativos ainda usam o braço frio inteiro.
    Escalar os dois braços pelo mais largo — o erro fácil — colapsaria todo negativo
    no passo ao lado do meio e esconderia o sinal.

!!! danger "O meio da divergente é cinza, nunca um hue"
    Um meio colorido lê como uma **terceira categoria** em vez de "sem desvio", que é
    a única coisa que uma divergente existe pra mostrar. Por isso o token 5 é neutro
    nos dois modos.

!!! note "Escala contínua precisa de legenda"
    Sem uma faixa com rótulo nas pontas, ninguém converte cor de volta em número. O
    `scaleSteps` existe pra isso:

    ```tsx
    <div style={{ display: "flex" }}>
      {scaleSteps("sequential").map((cor) => (
        <span key={cor} style={{ background: cor, width: 20, height: 10 }} />
      ))}
    </div>
    <span>0</span> … <span>250</span>
    ```

### Como as rampas foram feitas

Não foram escolhidas a olho. Os passos são **calculados** em OKLCH com claridade
espaçada por igual, então passo igual de dado parece passo igual de cor — o que não
acontece espaçando em RGB. A croma segue um domo: as pontas ficam críveis e o meio
carrega o hue.

Cada rampa foi validada por script nos dois modos: claridade monótona, gap ≥ 0,06
entre passos adjacentes, hue único, e a ponta perto da superfície passando 2:1 no
recorte ordinal. O `createTheme` refaz as duas escalas a partir do hue da marca
(usando o `danger` do tema como polo quente, pra "quente" e "ruim" não discordarem na
tela), então rebrandar move o heatmap junto em vez de deixá-lo azul do SDK.

## Responsivo por padrão, fixo quando preciso

Por padrão, cada gráfico se **estica pra largura do pai** via um
`ResponsiveContainer` do recharts — você controla só a `height`. É o que você
quer em quase todo dashboard: a largura acompanha a coluna.

```tsx
// Largura fluida (preenche o container), altura fixa de 300px (default).
<LineChart data={data} index="dia" categories={["valor"]} />
```

Mas há casos em que você precisa de uma largura **fixa e determinística**: testes
de snapshot, renderização no servidor (SSR), exportar um PNG de tamanho exato. Aí
você passa `width`:

```tsx
// Largura fixa de 600px — sem ResponsiveContainer.
<LineChart data={data} index="dia" categories={["valor"]} width={600} height={300} />
```

!!! warning "`width` desliga o `ResponsiveContainer`"
    Quando você define `width`, o gráfico renderiza **naquela largura exata** e
    **não** é embrulhado num `ResponsiveContainer`. Isso é intencional: o
    `ResponsiveContainer` mede o pai no cliente e não funciona bem em SSR/jsdom,
    onde não há layout calculado. Para uma página normal no navegador, **omita**
    `width` e deixe ele preencher o pai.

## Recap

- Importe os charts de **`tempest-react-sdk/charts`** — subpath dedicado. O
  `recharts` é peer dep **opcional**: rode `npm i recharts` no app que usa
  gráficos. Quem não importa de lá não paga o peso (mesmo padrão do "caller
  injeta a dep pesada" dos adapters de telemetria/flags).
- `AreaChart`, `BarChart` e `LineChart` compartilham `CartesianChartProps`:
  `data` + `index` (eixo X) + `categories` (séries). `stack` empilha em
  Area/Bar; o `LineChart` não o aceita.
- `labels` dá nome às séries sem trocar as chaves dos dados; o eixo Y se ajusta
  ao maior rótulo e `yAxisFormatter` formata só o eixo.
- `xAxisFormatter` e `tooltipLabelFormatter` formatam o eixo X e o cabeçalho do
  tooltip a partir do valor cru (epoch ms incluso); `referenceLines` marca metas
  e `seriesStyle` deixa uma série tracejada ou mais fina.
- `loading` mostra um skeleton e `data` vazio mostra o `emptyState` (ou o
  `EmptyState` padrão, com texto do i18n), os dois na altura do gráfico.
- `PieChart` usa `category` (valor) + `index` (rótulo), uma linha por fatia, com
  `donut` opcional.
- `RadarChart` reusa `CartesianChartProps` (`index` = eixo angular); ignora
  `showGrid`/`stack`.
- Eixo, grid e tooltip seguem o tema (`--tempest-chart-axis`, `--tempest-chart-grid`,
  `--tempest-surface`); num gráfico recharts próprio, use `useChartChrome` e
  `CHART_TOOLTIP_STYLES`.
- `DEFAULT_CHART_COLORS` é a paleta padrão (6 cores); sobrescreva via a prop
  `colors`, cicladas por série/fatia.
- Sem `width`, o gráfico é **responsivo** (estica no pai via
  `ResponsiveContainer`, você controla a `height`). Com `width`, ele renderiza
  num tamanho **fixo** sem `ResponsiveContainer` — útil pra testes/SSR.
