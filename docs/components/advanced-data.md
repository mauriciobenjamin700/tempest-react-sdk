# Avançados: dados

Tabela stateful, assistente em passos, markdown, mural, tour guiado, transferência entre listas, barra de filtros e kanban. Cada um resolve uma tela inteira.

## `DataTable<T>`

<!-- gallery:data-table -->
[![DataTable na gallery](../assets/gallery/data-table.webp)](../gallery.md)

*Seção `data-table` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Tabela de dados stateful construída sobre o `Table` headless. Adiciona busca client-side, ordenação por clique no cabeçalho e paginação, delegando toda a marcação à `Table` subjacente.

```tsx
import { DataTable, type DataTableColumn } from "tempest-react-sdk";

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

const columns: DataTableColumn<User>[] = [
  { key: "name", header: "Nome", sortable: true },
  { key: "email", header: "E-mail" },
  { key: "role", header: "Papel", sortable: true, align: "right" },
];

<DataTable
  data={users}
  columns={columns}
  searchable
  pageSize={10}
  initialSort={{ key: "name", direction: "asc" }}
  rowKey={(row) => row.id}
  emptyMessage="Nenhum usuário encontrado"
/>;
```

| Prop                | Tipo                                  | Default              | Descrição                                                    |
| ------------------- | ------------------------------------- | -------------------- | ------------------------------------------------------------ |
| `data`              | `T[]`                                 | —                    | Dataset completo; sort/filtro/paginação são client-side      |
| `columns`           | `DataTableColumn<T>[]`                | —                    | Definições de coluna                                         |
| `pageSize`          | `number`                              | `10`                 | Linhas por página                                            |
| `searchable`        | `boolean`                             | `false`              | Renderiza um input de busca acima da tabela                  |
| `searchKeys`        | `(keyof T)[]`                         | —                    | Chaves buscadas; default = colunas string/number             |
| `searchPlaceholder` | `string`                              | `"Buscar..."`        | Placeholder da caixa de busca                                |
| `searchLabel`       | `string`                              | `"Buscar na tabela"` | Nome acessível da caixa de busca                             |
| `searchDebounceMs`  | `number`                              | `0`                  | Espera sem digitar antes de o termo valer                    |
| `search`            | `string`                              | —                    | Termo controlado (exige `onSearchChange`)                    |
| `initialSort`       | `DataTableSort<T>`                    | —                    | Ordenação inicial, lida **só na montagem**                   |
| `sort`              | `DataTableSort<T> \| null`            | —                    | Ordenação controlada (exige `onSortChange`)                  |
| `rowKey`            | `(row: T, index) => string \| number` | índice               | Extrator de chave estável por linha                          |
| `selectable`        | `true`                                | —                    | Coluna de checkbox (com `selectedKeys` e `onSelectionChange`) |
| `rowActions`        | `(row: T) => ReactNode`               | —                    | Coluna final de ações, sem `key` emprestada                  |
| `rowActionsLabel`   | `string`                              | `"Ações"`            | Cabeçalho (visualmente oculto) da coluna de ações            |
| `stackOnMobile`     | `boolean`                             | `false`              | Abaixo de 768 px, cada linha vira um cartão                  |
| `onRowClick`        | `(row: T) => void`                    | —                    | Clique na linha                                              |
| `scrollLabel`       | `string`                              | —                    | Nome acessível da região rolável                             |
| `emptyMessage`      | `ReactNode`                           | —                    | Conteúdo exibido quando nenhuma linha combina                |

`DataTableColumn<T>` = `{ key: keyof T; header: ReactNode; render?: (row: T) => ReactNode; sortable?: boolean; align?: TableAlign; priority?: TablePriority; width?: string | number; className?: string }`. `DataTableSort<T>` = `{ key: keyof T; direction: "asc" | "desc" }`.

!!! info "Comportamento"
    Clicar um cabeçalho ordenável cicla asc → desc → sem ordenação. A busca combina trecho do texto nas `searchKeys` (ou em toda coluna string/number quando omitidas), **sem diferenciar maiúscula nem acento**: "joao" acha "João", "usuarios" acha "Usuários". A paginação some quando o resultado cabe em uma única página.

### Seleção de linhas e coluna de ações

`selectable` põe uma coluna de checkbox no começo; `rowActions` põe uma coluna de ações no fim. Nenhuma das duas usa um campo da linha como `key`, então não há coluna duplicada nem chave repetida.

```tsx
import { useState } from "react";
import { Button, DataTable, type DataTableRowKey } from "tempest-react-sdk";

interface Product {
  id: string;
  name: string;
  sku: string;
}

export function ProductTable({ products }: { products: Product[] }) {
  const [selected, setSelected] = useState<DataTableRowKey[]>([]);

  return (
    <DataTable<Product>
      data={products}
      columns={[
        { key: "sku", header: "SKU" },
        { key: "name", header: "Produto", sortable: true },
      ]}
      rowKey={(product) => product.id}
      selectable
      selectedKeys={selected}
      onSelectionChange={setSelected}
      selectionLabel={(product) => `Selecionar ${product.name}`}
      rowActions={(product) => (
        <Button variant="ghost" size="sm" onClick={() => console.log("editar", product.id)}>
          Editar
        </Button>
      )}
      stackOnMobile
    />
  );
}
```

- A seleção é **controlada** e guarda o retorno de `rowKey`. Passe um `rowKey` que devolva o id do registro; com o índice (default), a seleção segue a posição e muda de registro quando a página ou a ordem mudam.
- O checkbox do cabeçalho marca e desmarca **a página que está na tela**, e fica `indeterminate` quando só parte dela está marcada. Chaves marcadas em outras páginas ficam como estão: "selecionar todos" alcançando linhas que a pessoa nunca viu é como uma exclusão em lote apaga o registro errado.
- Clique no checkbox ou dentro da coluna de ações **não** dispara `onRowClick` — nem num `DropdownMenu` aberto em portal a partir dela.

| Prop                | Tipo                                   | Default                                    | Descrição                           |
| ------------------- | -------------------------------------- | ------------------------------------------ | ----------------------------------- |
| `selectable`        | `true`                                 | —                                          | Liga a coluna de seleção            |
| `selectedKeys`      | `readonly (string \| number)[]`        | —                                          | Chaves marcadas, de todas as páginas |
| `onSelectionChange` | `(keys: (string \| number)[]) => void` | —                                          | Recebe a seleção inteira nova       |
| `selectionLabel`    | `(row: T) => string`                   | `"Selecionar linha N"`                     | Nome acessível do checkbox da linha |
| `selectAllLabel`    | `string`                               | `"Selecionar todas as linhas desta página"` | Nome acessível do checkbox do cabeçalho |

!!! check "O tipo recusa a seleção pela metade"
    `selectable` sem `selectedKeys` seria uma coluna de checkbox que nunca marca. Os três vêm juntos, ou o `tsc` reprova na chamada.

### Busca e ordenação controladas

Quando a busca e a ordenação moram fora da tabela — na URL, por exemplo —, passe `search` e `sort`. A caixa abre com o termo e acompanha quando ele muda por fora (botão voltar, link "Limpar filtros"); a seta do cabeçalho segue `sort` a cada render. `initialSort` continua existindo, mas é lido uma vez só, na montagem.

```tsx
import { DataTable, useUrlState, type DataTableSort } from "tempest-react-sdk";

interface Member {
  id: number;
  name: string;
  city: string;
}

export function Members({ members }: { members: Member[] }) {
  const { state, set } = useUrlState({ busca: "", ordem: "", dir: "" });
  const sort: DataTableSort<Member> | null =
    state.ordem === "name" || state.ordem === "city"
      ? { key: state.ordem, direction: state.dir === "desc" ? "desc" : "asc" }
      : null;

  return (
    <DataTable<Member>
      data={members}
      columns={[
        { key: "name", header: "Nome", sortable: true },
        { key: "city", header: "Cidade", sortable: true },
      ]}
      rowKey={(member) => member.id}
      searchable
      searchLabel="Buscar membros"
      searchPlaceholder="Nome ou cidade"
      search={state.busca}
      searchDebounceMs={300}
      onSearchChange={(busca) => set({ busca }, { replace: true })}
      sort={sort}
      onSortChange={(next) =>
        set({ ordem: next ? String(next.key) : null, dir: next?.direction ?? null })
      }
    />
  );
}
```

`searchDebounceMs` deixa a caixa mostrar cada tecla e só publica o termo depois da pausa. No modo servidor, é o que faz uma busca custar **uma** requisição, e não uma por letra.

!!! check "Par controlado sem destino não compila"
    `sort` sem `onSortChange` (ou `search` sem `onSearchChange`) seria uma seta ou uma caixa que nunca mudam. Os dois tipos recusam.

### No celular 📱

`stackOnMobile` é repassado ao [`Table`](./data.md#tablet): abaixo de 768 px cada linha vira um cartão com rótulo e valor, em vez de uma tabela que rola para o lado. O rótulo vem do `header` quando ele é texto, inclusive em coluna `sortable` (cujo cabeçalho vira botão). A coluna de seleção e a de ações não ganham rótulo — o checkbox e o botão já dizem o que fazem. No modo cartão o cabeçalho fica visualmente oculto, então o "selecionar todos" da página só é alcançável por leitor de tela; ponha um botão próprio se a tela de celular precisa dele.

## `Wizard`

<!-- gallery:hierarchy-flow -->
[![TreeView · Wizard na gallery](../assets/gallery/hierarchy-flow.webp)](../gallery.md)

*Seção `hierarchy-flow` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Fluxo multi-passo: indicador, um corpo por vez e navegação que respeita **validação por passo**. O `Stepper` desenha o indicador; o `Wizard` é dono do que todo app reescrevia — índice ativo, gate assíncrono antes de avançar, botões desabilitados/pendentes e a chamada de conclusão.

```tsx
import { Button, FormActions, FormField, Input, Wizard, useZodForm } from "tempest-react-sdk";
import { FormProvider } from "react-hook-form";
import { z } from "zod";

const schema = z.object({
  nome: z.string().min(2, "Informe o nome"),
  email: z.string().email("E-mail inválido"),
  cep: z.string().min(9, "CEP incompleto"),
});

export function CadastroEmEtapas() {
  const form = useZodForm(schema, { defaultValues: { nome: "", email: "", cep: "" } });

  return (
    <FormProvider {...form}>
      <Wizard
        nextLabel="Avançar"
        backLabel="Voltar"
        finishLabel="Concluir"
        onComplete={form.handleSubmit((values) => console.log(values))}
        steps={[
          {
            id: "dados",
            label: "Dados",
            description: "Quem é o cliente",
            validate: () => form.trigger(["nome", "email"]),
            content: (
              <>
                <FormField name="nome" label="Nome" required><Input /></FormField>
                <FormField name="email" label="E-mail" required><Input type="email" /></FormField>
              </>
            ),
          },
          {
            id: "endereco",
            label: "Endereço",
            validate: () => form.trigger(["cep"]),
            content: <FormField name="cep" label="CEP" required><Input /></FormField>,
          },
          {
            id: "revisao",
            label: "Revisão",
            content: ({ back }) => (
              <>
                <pre>{JSON.stringify(form.getValues(), null, 2)}</pre>
                <Button variant="ghost" onClick={back}>Corrigir</Button>
              </>
            ),
          },
        ]}
      />
    </FormProvider>
  );
}
```

| Prop                 | Tipo                                          | Default    | Descrição                                                    |
| -------------------- | --------------------------------------------- | ---------- | ------------------------------------------------------------ |
| `steps`              | `WizardStep[]`                                | —          | Passos do fluxo.                                             |
| `activeIndex`        | `number`                                      | —          | Índice controlado.                                           |
| `defaultActiveIndex` | `number`                                      | `0`        | Índice inicial (não controlado).                             |
| `onStepChange`       | `(index, step) => void`                       | —          | Chamado a cada troca de passo.                               |
| `onComplete`         | `() => void \| Promise<void>`                 | —          | Chamado quando o último passo passa na validação.            |
| `nextLabel`          | `string`                                      | `"Avançar"` | Rótulo do botão de avanço (`tempest.wizard.next`).          |
| `backLabel`          | `string`                                      | `"Voltar"` | Rótulo do botão de voltar (`tempest.wizard.back`).           |
| `finishLabel`        | `string`                                      | `"Concluir"` | Rótulo no último passo (`tempest.wizard.finish`).          |
| `optionalLabel`      | `string`                                      | `"(opcional)"` | Sufixo do passo opcional no indicador (`tempest.wizard.optional`). |
| `clickableSteps`     | `boolean`                                     | `false`    | Permite pular clicando no indicador.                         |
| `renderActions`      | `(controls: WizardControls) => ReactNode`     | —          | Substitui a linha de botões padrão.                          |

`WizardStep = { id, label, description?, content, validate?, optional? }` — `content` aceita `ReactNode` **ou** função que recebe os controles.

`WizardControls = { activeIndex, step, validating, isFirst, isLast, next, back, goTo }`.

!!! warning "Só o passo ativo está montado"
    Input não commitado em um passo que você abandona **se perde**, a menos que o estado viva fora (o `FormProvider` do react-hook-form, uma store, um `useState` do pai) — que é onde ele deveria estar de todo jeito, já que o último passo normalmente submete tudo de uma vez.

!!! tip "`validate` assíncrono já vem com estado de pendência"
    Enquanto a promise corre, o botão de avanço fica em `loading` e o de voltar desabilitado. Um `validate` que **lança** conta como "não permitido": um gate ligado a checagem de rede não deve deixar o usuário num fluxo meio-avançado quando a requisição falha.

!!! note "`clickableSteps` é `false` de propósito"
    Um wizard existe porque a **ordem importa**. Com `clickableSteps`, pular pra trás é livre (voltar nunca bloqueia), mas pular pra frente valida **cada passo atravessado** — o primeiro gate que reprovar interrompe o salto ali.

## `Markdown`

<!-- gallery:markdown -->
[![Markdown na gallery](../assets/gallery/markdown.webp)](../gallery.md)

*Seção `markdown` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: renderizar texto que veio de gente — comentário, descrição de ticket, release notes, corpo de mensagem.

Subconjunto de Markdown: headings, parágrafos, listas (aninhadas e numeradas), citação, código cercado (via [`CodeBlock`](utility.md#codeblock)), regra, tabela GFM com alinhamento, e o inline usual (`**forte**`, `*itálico*`, `` `código` ``, `~~riscado~~`, link, imagem, autolink, quebra forçada).

O inline aninha: o conteúdo da ênfase passa pelo mesmo parser inline, então `**[contato](mailto:a@b.com)**` é um link em negrito, `***texto***` é itálico em volta de negrito e `*a **b** c*` mantém o negrito dentro do itálico. Código, link, imagem e autolink são lidos inteiros, então um marcador dentro deles nunca fecha a ênfase em volta — o `_` em `_veja [doc](https://x.com/a_b)_` é da URL. Link recusado pela allowlist de esquema dentro de negrito continua mostrando as palavras, em negrito. O rótulo do link também aceita ênfase e código (`[**forte** e *itálico*](url)`), mas nunca outro link: um autolink dentro do rótulo fica como texto, porque `<a>` dentro de `<a>` é HTML inválido.

```tsx
import { Markdown } from "tempest-react-sdk";

<Markdown source={comentario.corpo} linkProps={{ target: "_blank", rel: "noreferrer" }} />;
```

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `source` | `string` | — | O Markdown. |
| `headingOffset` | `number` | `2` | Nível que o `#` do documento vira. |
| `highlightCode` | `boolean` | `true` | Código cercado via `CodeBlock` (copiar, número de linha). |
| `showLineNumbers` | `boolean` | `false` | Número de linha no código cercado. |
| `linkProps` | `AnchorHTMLAttributes` | — | Props extras em **todo** link. |
| `locale` | `"pt-BR" \| "en"` | — | Idioma das palavras que o documento acrescenta: o botão de copiar e o nome de cada `CodeBlock`, e o nome da tabela que rola. O `AIChat`/`AIChatTurn` repassa o `locale` dele. |

!!! danger "A segurança é estrutural, não uma promessa de escape"
    `dangerouslySetInnerHTML` **não existe** neste componente. O parser produz uma árvore de nós e o render vira elementos React — e um filho de React só pode ser texto. Então `<script>alert(1)</script>` num comentário renderiza como os caracteres que a pessoa digitou, e `<img src=x onerror=...>` também.

    Isso não é "HTML sanitizado": **é texto**. É por isso que não há sanitizador aqui, nem lista de tags permitidas — não há caminho por onde markup entre.

!!! danger "URL passa por allowlist de esquema, não blocklist"
    Link aceita `http`, `https`, `mailto`, `tel`, `sms` e relativo. Imagem aceita os mesmos, mais `data:image/` **raster** (png/jpeg/gif/webp/avif) — `data:image/svg+xml` fica fora de propósito: um SVG é um documento, carrega `<script>` e handler de evento.

    `[clique](javascript:alert(1))` renderiza **"clique"** como texto: o link cai, as palavras ficam. Blocklist teria que enumerar `javascript:`, `JaVaScRiPt:`, `java\tscript:`, `\u0001javascript:` — e erraria a que ninguém pensou. A allowlist não tem essa dívida.

!!! check "Texto hostil não trava a aba"
    O parse é **linear** no tamanho do texto: nenhuma regex do parser tem dois quantificadores disputando o mesmo trecho. Antes da 0.77.0, `"# a" + " ".repeat(4000) + "b"` — 4 KB num comentário — custava 4,7 s de main thread a cada render, e o custo crescia ao cubo. Hoje uma linha de heading com 50 KB de espaços parseia em menos de 1 ms (medido com `performance.now()` em Node 24; o teto de tempo está fixado em teste no `markdown-parse.test.ts`).

    Desde a 0.78.0 o mesmo vale para os itens de lista: `- ` ou `1. ` seguido de 80 KB de espaços e um separador de linha (U+2028/U+2029) fazia as regex de lista disputarem a corrida — 3,6 s por linha, duas vezes por linha. Hoje parseia no mesmo teto.

    O inline também não estoura a pilha: o rótulo de um link só é parseado quando o link é aceito, e o aninhamento inline tem teto fixo pela própria gramática (um link, e no máximo um de cada tipo de ênfase de cada lado dele), qualquer que seja o texto. Na 0.85.0 em desenvolvimento, antes do lançamento, `"[".repeat(5000) + "a](https://x.dev)"` lançava `RangeError` e derrubava a árvore React; hoje 50 mil `[` antes de um `](u)` parseiam em ~10 ms.

    Citação e lista aninham até **32 níveis**. Dali em diante o conteúdo vira parágrafo: as palavras ficam, só o aninhamento cai. Sem o teto, `"- ".repeat(20000)` estourava a pilha (`RangeError`) e derrubava a árvore React de quem só abriu a conversa.

!!! warning "É um subconjunto, e isso é o teto escolhido"
    Não tem HTML embutido, nota de rodapé, definition list, referência de link (`[a][b]`), nem lista de tarefa. Se o seu caso precisa de CommonMark completo com plugins, use `react-markdown` + `remark` direto — são 40 KB e uma cadeia de plugins que o SDK inteiro não paga. O escopo aqui é o que um comentário de usuário usa.

!!! info "`#` vira `h2` por default"
    Um comentário renderizado numa página cujo `h1` é o título da página não pode emitir um segundo `h1`. O `headingOffset` desloca a escala inteira e o componente nunca passa de `h6`, então a outline continua válida.

!!! check "Tabela larga rola na própria caixa, e a caixa é alcançável"
    A parada de tabulação aparece **só enquanto** o transbordo é real — área que rola sem nada focável dentro é inalcançável por teclado, e adicionar a parada sempre poluiria a ordem de tabulação com uma entrada por tabela.

## `Masonry`

<!-- gallery:masonry -->
[![Masonry na gallery](../assets/gallery/masonry.webp)](../gallery.md)

*Seção `masonry` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: cards de **altura desigual** que não têm ordem entre si — mural de notas, galeria de fotos, cartões de dashboard.

Mede os cards e joga cada um na coluna mais curta, então a borda de baixo fica o mais reta que o conteúdo permite.

```tsx
import { Masonry, Card } from "tempest-react-sdk";

<Masonry items={notas} itemKey={(nota) => nota.id} columns={{ 0: 1, 640: 2, 1024: 3 }}>
  {(nota) => <Card title={nota.titulo}>{nota.corpo}</Card>}
</Masonry>;
```

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `items` | `T[]` | — | O que distribuir. |
| `children` | `(item: T, index: number) => ReactNode` | — | Render de um card. |
| `columns` | `number \| Record<number, number>` | `{ 0: 1, 640: 2, 1024: 3 }` | Número fixo, ou mapa **largura → colunas**. |
| `itemKey` | `(item: T, index: number) => string \| number` | índice | Chave estável por item. |
| `gap` | `string` | `--tempest-space-4` | Espaço entre cards. |

!!! info "Por que não é uma linha de CSS"
    `columns` do CSS **quebra o card** na fronteira da coluna, e `grid-auto-flow: dense` mantém cada linha na altura da célula mais alta — que é exatamente a borda serrilhada que se usa masonry pra evitar. As duas são uma linha de CSS e nenhuma faz este trabalho.

!!! warning "A ordem de leitura desce a coluna, não atravessa a linha"
    Card 2 fica **embaixo** do card 1, não ao lado. É por isso que este layout serve pra itens **independentes**: uma lista em que o item 2 precisa vir depois do 1 quer um grid, não isto. Se a ordem importa pro seu conteúdo, não use masonry — nem aqui, nem em CSS puro.

!!! check "O mapa de breakpoints é sobre o contêiner, não sobre o viewport"
    Um masonry dentro de um drawer ou de uma página de duas colunas é mais estreito que a janela, e uma media query daria a ele três colunas com 300px de largura. Um `ResizeObserver` é o que faz `{ 0: 1, 640: 2 }` significar "deste contêiner", que é a única leitura útil.

!!! info "Coluna mais curta, não round-robin"
    `index % colunas` é o caminho óbvio e produz colunas desiguais no primeiro momento em que os itens têm alturas diferentes — que é o único motivo pra usar masonry.

!!! tip "Imagem que carrega depois é re-medida"
    Cada card é observado individualmente: altura medida na montagem erra justamente no caso da imagem que ainda estava baixando. O primeiro paint usa peso 1 pra todos (nunca aparece vazio) e o passe medido redistribui.

## `Tour`

<!-- gallery:tour -->
[![Tour na gallery](../assets/gallery/tour.webp)](../gallery.md)

*Seção `tour` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: apresentar uma tela nova — onboarding de primeiro acesso, um recurso que mudou de lugar, um fluxo que ninguém acha sozinho.

Escurece a página, destaca um elemento por vez e explica. O elemento destacado **continua clicável**.

```tsx
import { Tour } from "tempest-react-sdk";
import { useState } from "react";

export function Pedidos() {
  const [aberto, setAberto] = useState(!storage.get("tour-pedidos-v1"));

  return (
    <>
      {/* … a tela … */}
      <Tour
        open={aberto}
        steps={[
          { target: "#novo-pedido", title: "Comece aqui", body: "Todo pedido nasce deste botão." },
          { target: "[data-tour='filtros']", body: "E filtre por período aqui.", placement: "right" },
        ]}
        onClose={() => setAberto(false)}
        onFinish={() => storage.set("tour-pedidos-v1", true)}
      />
    </>
  );
}
```

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `steps` | `TourStep[]` | — | As paradas, em ordem. |
| `open` | `boolean` | — | Controlado pelo app. |
| `onClose` | `() => void` | — | `Esc`, botão de fechar, "pular" ou clique no escuro. |
| `onFinish` | `() => void` | — | Depois do último passo, antes do `onClose`. |
| `index` / `onIndexChange` | `number` / `(i) => void` | interno | O app dirige o passo atual, se quiser. |
| `spotlightPadding` | `number` | `4` | Folga em volta do elemento destacado. |
| `locale` | `"pt-BR" \| "en"` | `"pt-BR"` | Rótulos. |

`TourStep = { target?, title?, body, placement? }` · `placement` ∈ `"top" | "bottom" | "left" | "right" | "center"`.

!!! check "O elemento destacado continua clicável — e é isso que faz um coachmark útil"
    O escuro são **quatro retângulos** em volta do alvo, não um overlay com buraco de `box-shadow`. Motivo: sombra **não é hit-testável**, então um buraco feito assim não bloquearia clique nenhum — o resto da página continuaria clicável e o alvo, não. Com quatro retângulos é o contrário, que é o que "aperte este botão" precisa.

!!! info "O alvo é um **seletor**, não um ref"
    Assim um tour pode ser declarado como dado — num arquivo de config, vindo do backend, ao lado da cópia — sem cada tela ter que passar refs pra quem renderiza o tour.

!!! warning "Passo cujo alvo não existe aparece centralizado, não desaparece"
    É o caso real: um recurso escondido por permissão, um botão que só existe com dado. Sumir com o passo esconderia a mensagem em silêncio, e pular pro seguinte poderia pular o tour inteiro.

!!! check "Teclado: setas andam, `Esc` sai, foco vai pro card"
    O card é `role="dialog"` + `aria-modal`, nomeado pelo título e descrito pelo corpo, com armadilha de foco (`useFocusTrap`) e "Passo 2 de 5" visível. O `Esc` é tratado **no card**, não na `window`: um tour aberto sobre um modal não fecha os dois.

!!! info "O card vira de lado quando não cabe — e vai pro centro quando nada cabe"
    Tenta o lado preferido, depois o **oposto** (vira relação de leitura com o alvo; pular pro lado moveria o card pela tela sem motivo visível), depois os outros. Card metade fora da tela é pior que card no meio — e isso acontece de verdade quando o alvo é mais alto que o viewport.

!!! tip "Persistir 'já viu' é do app"
    O componente recebe `open` e emite `onClose`/`onFinish`. Gravar a flag é uma linha no app (`storage.set`) e seria um default errado aqui — a chave tem versão, escopo por usuário, e às vezes mora no backend.

## `Transfer`

<!-- gallery:transfer -->
[![Transfer na gallery](../assets/gallery/transfer.webp)](../gallery.md)

*Seção `transfer` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: escolher um **subconjunto** de um catálogo — permissões de um perfil, cidades de uma rota, membros de um grupo, colunas de um relatório.

Dois painéis, quatro controles de mover, busca em cada lado. Controlado pelos **ids do lado direito**; os dois painéis são derivados.

```tsx
import { Transfer, type TransferItem } from "tempest-react-sdk";
import { useState } from "react";

const PERMISSOES: TransferItem[] = [
  { id: "pedidos.ler", label: "Ler pedidos" },
  { id: "pedidos.criar", label: "Criar pedidos" },
  { id: "auditoria.ler", label: "Ler auditoria", disabled: true },
];

export function PermissoesDoPerfil() {
  const [permissoes, setPermissoes] = useState<string[]>([]);

  return (
    <Transfer
      items={PERMISSOES}
      value={permissoes}
      onChange={setPermissoes}
      sourceTitle="Disponíveis"
      targetTitle="Do perfil"
    />
  );
}
```

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `items` | `TransferItem[]` | — | O catálogo inteiro. Os dois painéis saem dele. |
| `value` | `string[]` | — | Ids do lado direito. **Controlado.** |
| `onChange` | `(value: string[]) => void` | — | Próximo valor, sempre na ordem do catálogo. |
| `sourceTitle` / `targetTitle` | `ReactNode` | `"Disponíveis"` / `"Selecionados"` | Título de cada painel. |
| `searchable` | `boolean` | `true` acima de 8 itens | Caixa de busca em cada painel. |
| `renderItem` | `(item, side) => ReactNode` | `item.label` | Corpo customizado da linha. |
| `height` | `string` | `"16rem"` | Altura da área de rolagem de cada painel. |
| `locale` | `"pt-BR" \| "en"` | `"pt-BR"` | Rótulos e anúncios. |
| `disabled` | `boolean` | `false` | Bloqueia todo movimento. |

`TransferItem = { id, label, searchText?, disabled?, data? }`

!!! info "Só os ids do lado direito são estado — os painéis são derivados"
    Guardar duas listas parece mais simples e **deriva** no primeiro momento em que o catálogo muda por baixo: uma permissão removida no servidor fica pendurada no painel que a tinha, e um id que aparece nos dois lados é um bug que ninguém vê. Com um `value` só, `items` manda: o que saiu do catálogo simplesmente desaparece dos dois lados.

!!! check "O botão de mover todos respeita o filtro"
    Filtrar por `sao` e clicar em "mover todos" move **o que você está vendo**, não o painel inteiro. Mover as linhas que o filtro escondeu é o tipo de surpresa que faz a pessoa parar de confiar no botão — e foi um bug real, pego por teste antes do merge.

!!! check "Busca dobra acento, nos dois sentidos"
    `sao` acha "São Paulo" e `são` também. Para um público PT-BR isso não é refinamento: um `includes` cru falharia na metade das buscas.

!!! warning "Linha `disabled` não se move por nenhum caminho"
    A checagem vive no `applyMove`, não em cada um dos quatro botões — é uma permissão obrigatória, um assento travado. Por isso o `»` move "todos os movíveis", não "todos".

!!! info "Depois de mover, as marcações são limpas"
    Senão o próximo clique no botão oposto manda tudo de volta, e o componente parece estar se desfazendo.

!!! info "Os controles ficam no meio pela grade, mas por último no DOM"
    Um teclado que chegasse nos botões antes de ver o que eles movem teria que voltar; e um leitor de tela leria "mover marcados pra direita" sem ideia do que está marcado. Cada painel é uma `region` nomeada pelo título, e cada movimento é anunciado num `role="status"`.

## `FilterBar`

<!-- gallery:filterbar -->
[![FilterBar & FilterPanel na gallery](../assets/gallery/filterbar.webp)](../gallery.md)

*Seção `filterbar` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: filtrar uma lista de admin — pedidos por status e período, usuários por papel, títulos por vencimento.

Chips com os filtros aplicados, e um editor pequeno pra adicionar outro. Os filtros são combinados com **E**, achatados.

```tsx
import {
  FilterBar,
  filtersFromSearchParams,
  filtersToSearchParams,
  type Filter,
  type FilterField,
} from "tempest-react-sdk";

const CAMPOS: FilterField[] = [
  { name: "titulo", label: "Título", type: "text" },
  { name: "total", label: "Total", type: "number" },
  { name: "criadoEm", label: "Criado em", type: "date" },
  {
    name: "status",
    label: "Status",
    type: "select",
    options: [
      { value: "paid", label: "Pago" },
      { value: "sent", label: "Enviado" },
    ],
  },
];

export function Pedidos() {
  // O conjunto vem da URL, então um link compartilhado abre com os mesmos filtros.
  const [filtros, setFiltros] = useState<Filter[]>(() =>
    filtersFromSearchParams(new URLSearchParams(location.search), CAMPOS),
  );

  const { data } = useQuery({
    queryKey: ["pedidos", filtros],
    queryFn: () => api.get(`/pedidos?${filtersToSearchParams(filtros)}`),
  });

  return <FilterBar fields={CAMPOS} value={filtros} onChange={setFiltros} />;
}
```

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `fields` | `FilterField[]` | — | Campos que podem ser filtrados. |
| `value` | `Filter[]` | — | Filtros aplicados. **Controlado.** |
| `onChange` | `(filters: Filter[]) => void` | — | Próximo conjunto, combinado com E. |
| `actions` | `ReactNode` | — | Ao lado dos controles — "salvar visão", contador. |
| `locale` | `"pt-BR" \| "en"` | `"pt-BR"` | Rótulos e descrições. |

`FilterField = { name, label, type, options?, operators?, placeholder? }` · `type` ∈ `"text" | "number" | "date" | "select" | "boolean"`
`Filter = { field, operator, value? }` · `operator` ∈ `eq · ne · contains · gt · gte · lt · lte · between · in · empty · notEmpty`

**Helpers exportados**: `applyFilters`, `filtersToQueryParams`, `filtersToSearchParams`, `filtersFromSearchParams`, `describeFilter`, `operatorsFor`.

`describeFilter(filter, fields, locale?, words?)` monta a frase do chip (`"Status é Pago"`). `words` (`FilterWords = { operators, and }`) troca os nomes dos operadores e a junção do `entre` — o padrão é a tabela embutida do `locale`. O `FilterBar` passa as palavras que leu do catálogo (`tempest.filterBar.operators.*`, `tempest.filterBar.and`; ver [i18n](../i18n.md#componentes-com-prop-locale)).

#### Aplicando os filtros

O `FilterBar` **produz** `Filter[]`; quem avalia é você. O SDK dá as duas saídas, e você escolhe uma pelo tamanho da lista, não pelo gosto.

**Lista inteira na memória** — `applyFilters` roda os onze operadores:

```tsx
import { FilterBar, applyFilters, type Filter } from "tempest-react-sdk";

export function Pedidos({ pedidos }: { pedidos: Pedido[] }) {
  const [filtros, setFiltros] = useState<Filter[]>([]);
  const visiveis = useMemo(() => applyFilters(pedidos, filtros), [pedidos, filtros]);

  return (
    <>
      <FilterBar fields={CAMPOS} value={filtros} onChange={setFiltros} />
      <DataTable data={visiveis} columns={COLUNAS} />
    </>
  );
}
```

**Listagem paginada no servidor** — `filtersToQueryParams`, que fala o dialeto do `tempest-fastapi-sdk`:

```tsx
import { useQuery } from "@tanstack/react-query";
import { createApiClient, filtersToQueryParams, type Filter } from "tempest-react-sdk";

const api = createApiClient({ baseURL: "/api" });

export function usePedidos(filtros: Filter[], pagina: number) {
    const params = filtersToQueryParams(filtros);
    params.set("page", String(pagina));
    params.set("page_size", "20");

    return useQuery({
        queryKey: ["pedidos", filtros, pagina],
        queryFn: () => api.get(`/pedidos?${params}`),
    });
}
```

| Operador | Param enviado |
| --- | --- |
| `eq` | `campo` (ou `campo__iexact` na coluna `name`) |
| `ne` | `campo__ne` |
| `contains` | `campo__icontains` |
| `gt` `gte` `lt` `lte` | `campo__gt` … `campo__lte` |
| `between` | `campo__between` duas vezes, menor primeiro |
| `in` | `campo__in`, uma vez por valor |
| `empty` / `notEmpty` | `campo__isnull=true` / `=false` |

!!! tip "O dialeto é o **default**, não uma lei"
    A tabela acima é o dialeto do `tempest-fastapi-sdk`. Backend diferente passa
    `options` em vez de reescrever o encoder:

    ```tsx
    // A coluna pesquisável é `razao_social`, e `ne` se escreve à moda Django.
    const params = filtersToQueryParams(filtros, {
      substringColumns: ["razao_social"],
      operatorSuffix: { ne: "__exclude" },
    });
    ```

    - `substringColumns` — as colunas cujo `eq` sai como `coluna__iexact`. Default
      `["name"]`, que é o caso especial de `build_filter_condition`. Passe `[]` se o
      seu backend não trata nenhuma coluna assim e um `eq` deve sair puro.
    - `operatorSuffix` — mesclado **sobre** o default, então o override nomeia só os
      operadores que diferem.

    Até a v0.44.0 os dois eram constantes fechadas no módulo. Quem tinha a coluna
    chamada `nome` ou `titulo` não conseguia o tratamento, e quem não tinha o caso
    especial recebia um `__iexact` que ninguém pediu.

!!! danger "O backend precisa **declarar** cada chave, senão o filtro falha calado"
    `BasePaginationFilterSchema.get_conditions()` só repassa campos que a subclasse declara. Um `status__ne` que o schema não menciona é descartado pelo FastAPI antes do repositório ver — sem erro, sem filtro, e a lista volta inteira parecendo que "o filtro não pegou". Declare `status__ne: str | None = None` no schema de filtro para cada operador que a tela oferece.

!!! warning "`applyFilters` e o backend discordam em dois pontos, de propósito"
    **`ne` casa linha sem valor.** No SQL, `coluna <> 'x'` é `NULL` quando a coluna é `NULL` e a linha some. No cliente, "não é pago" mostra também os pedidos sem status — que é o que o chip promete.
    **`empty` casa texto em branco.** `__isnull` no servidor só casa `NULL`; coluna que guarda `""` em vez de `NULL` responde diferente dos dois lados.
    Se a mesma tela alterna entre os dois modos, escolha um e fique nele por campo.

!!! info "`eq` é sensível a maiúscula; `contains` não é"
    É o alinhamento com o servidor: `eq` vira `WHERE coluna = valor`, e um cliente insensível discordaria dele. `contains` vira `icontains` e é insensível dos dois lados — e como é o operador **default** de campo de texto, o comportamento amigável é o que se ganha sem pedir.

!!! tip "Data compara por **dia**, e `between` é inclusivo nas duas pontas"
    Linha carimbada `2026-03-05T13:00:00Z` casa `eq 2026-03-05`, e um `between` invertido (data maior primeiro) é **normalizado** em vez de não casar nada — quem escolheu a data final primeiro quis o intervalo, não uma lista vazia.

!!! warning "É **E** achatado, não árvore com OU — e isso é o teto escolhido"
    Grupos aninhados (`(a OU b) E c`) são outro componente: exigem UI de árvore com operador por nó e outra serialização. Tentar ser os dois produz um builder desengonçado justamente no caso de 95% — "status é pago, criado depois de março, título contém nota". Se você precisa de OU aninhado, o que você quer é um query builder de verdade, e ele não cabe atrás desta API.

!!! check "O conjunto de filtros cabe na URL — e volta dela"
    `filtersToSearchParams` escreve `status=eq:paid&total=between:10|90`; `filtersFromSearchParams` lê de volta, e tem teste de **round-trip**. Filtro que não sobrevive a um reload é filtro que a pessoa redigita toda vez que abre um link que alguém mandou.

!!! danger "O que não parseia é **descartado**, não adivinhado"
    URL editada à mão é a forma normal desse dado chegar. Um operador que o campo não oferece (`total=contains:1`), um campo desconhecido, um `between` com uma ponta só — tudo cai fora. Renderizar um chip que o backend não consegue avaliar mostraria uma lista que não corresponde ao que o chip afirma.

!!! check "O chip lê em palavras, e é o mesmo texto que o leitor de tela ouve"
    "Status é Pago" — com o **label** da opção, não a chave (`paid`). O botão de remover usa a mesma frase no `aria-label` ("Remover filtro: Status é Pago"), porque um chip que diz uma coisa pra quem vê e outra pra quem ouve são duas verdades diferentes.

!!! info "O input segue o **campo**, não o operador"
    Campo de data ganha date picker mesmo no `between` (dois deles). Digitar data em caixa de texto é o caminho mais rápido pra produzir filtro que o backend não entende.

!!! tip "Filtro incompleto só desabilita o Aplicar"
    Não é erro pra gritar — é formulário meio preenchido. Trocar o operador limpa o valor, porque valor carregado entre operadores produz filtro que ninguém quis escrever.

## `FilterPanel`

> **Quando usar**: a tela já sabe quais são os filtros — município, UF, situação, uma busca — e o que falta é o **invólucro**: o cartão, a grade que reflui, o título e o botão de limpar.

O `FilterBar` acima é um *construtor*: quem usa escolhe campo, operador e valor. O `FilterPanel` é o outro caso, o mais comum de painel administrativo — o conjunto é fixo, e os campos são os seus próprios `Input`/`Select`. Ele não guarda estado nem opina sobre os campos: é layout.

```tsx
import {
  FilterPanel,
  Input,
  Select,
  useDraftFilters,
  usePaginatedQuery,
  type OffsetPage,
} from "tempest-react-sdk";

interface Atividade {
  id: number;
  titulo: string;
}

interface FiltroAtividades {
  busca: string;
  uf: string;
}

const VAZIO: FiltroAtividades = { busca: "", uf: "" };

const UFS = [
  { value: "", label: "Todas" },
  { value: "PI", label: "Piauí" },
  { value: "PE", label: "Pernambuco" },
];

async function listarAtividades(
  params: Record<string, unknown>,
): Promise<OffsetPage<Atividade>> {
  const resposta = await fetch(`/api/atividades?${new URLSearchParams(params as Record<string, string>)}`);
  return (await resposta.json()) as OffsetPage<Atividade>;
}

export function Atividades() {
  const filtros = useDraftFilters(VAZIO);
  const atividades = usePaginatedQuery<Atividade>({
    queryKey: ["atividades", filtros.applied],
    queryFn: (params) => listarAtividades({ ...params, ...filtros.applied }),
  });

  return (
    <>
      <FilterPanel
        onApply={() => filtros.apply()}
        onClear={filtros.clear}
        applyDisabled={!filtros.isDirty}
      >
        <Input
          label="Busca"
          value={filtros.draft.busca}
          onChange={(e) => filtros.set({ busca: e.target.value })}
        />
        <Select
          label="UF"
          options={UFS}
          value={filtros.draft.uf}
          onChange={(e) => filtros.set({ uf: e.target.value })}
        />
      </FilterPanel>
      <p>{atividades.total} atividades</p>
    </>
  );
}
```

O que acontece aí:

1. Os campos editam o **rascunho** (`filtros.draft`) — digitar não pede nada ao servidor.
2. **Filtrar**, ou Enter em qualquer campo, chama `onApply`: o rascunho vira `filtros.applied`, que está na `queryKey`, e sai **uma** requisição.
3. **Limpar filtros** chama `onClear`, que zera rascunho e aplicado juntos.
4. Com `applyDisabled={!filtros.isDirty}`, o botão só acende quando há algo novo a aplicar.

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `children` | `ReactNode` | — | Os campos. Cada filho é uma célula da grade. |
| `title` | `ReactNode` | `"Filtros"` | Título. String vira `h3` e dá nome à região `search`. |
| `actions` | `ReactNode` | — | Ações que não são campo — "Exportar CSV", "Atualizar a cada 30s". |
| `onClear` | `() => void` | — | Mostra **Limpar filtros**. Sem ele, não há botão. |
| `onApply` | `() => void` | — | Põe os campos num `<form>`: botão **Filtrar** e Enter aplicam. |
| `applyDisabled` | `boolean` | `false` | Desabilita o Filtrar (e, com ele, o Enter). |
| `minFieldWidth` | `string` | `"12rem"` | Largura mínima do campo antes de a grade perder uma coluna. |
| `columns` | `ResponsiveValue<number \| string>` | — | Colunas fixas por viewport, como no `Grid`. Substitui `minFieldWidth`. |
| `locale` | `"pt-BR" \| "en"` | `"pt-BR"` | Título e rótulos default. |
| `labels` | `Partial<FilterPanelLabels>` | — | Troca qualquer rótulo — `{ apply: "Buscar" }`. |

!!! check "A grade segue a largura do **painel**, não da tela"
    O default é `repeat(auto-fill, minmax(min(100%, 12rem), 1fr))`. Medido no Chromium: o mesmo conjunto dentro de uma coluna de 360 px numa tela de 1280 px, montado com `Grid columns={{ mobile: 1, tablet: 2, desktop: 4 }}`, virava quatro campos de **57,5 px** — o `Grid` troca de coluna pelo viewport. Com o default, a conta sai do espaço que o painel tem, e o `min(100%, …)` impede que um piso maior que o celular estoure a largura.

!!! info "As células alinham no topo"
    Campo com mensagem de erro é mais alto. Com o `stretch` padrão da grade, as caixas dos vizinhos de linha cresciam junto (62 → 82 px); o `input` em si não esticava, mas a célula mentia a própria altura.

!!! tip "O cabeçalho quebra linha"
    Três ações ao lado do título mediam 527 px num cabeçalho de 308 px a 390 px de largura, e a página inteira rolava de lado. O cabeçalho do `Card` agora quebra linha — isso vale para todo `Card` com `actions` —, e as ações quebram entre si. **Filtrar** fica sempre por último.

!!! note "Por que `children`, e não `fields={[…]}`"
    Um array de nós exige `key` em cada campo só para agradar o React, e não compra nada: cada filho já é uma célula da grade.

## `Kanban`

> **Quando usar**: quadro de colunas com cards que mudam de estágio — backlog, pipeline de vendas, ordens de serviço por status.

Reordena dentro da coluna e move entre colunas, por ponteiro **ou** teclado. A máquina de arrasto é o `useSortable` — o quadro não reimplementa nada disso.

```tsx
import { applyKanbanMove, Kanban, type KanbanColumn } from "tempest-react-sdk";
import { useState } from "react";

export function QuadroDoBacklog() {
  const [colunas, setColunas] = useState<KanbanColumn[]>([
    { id: "todo", title: "A fazer", cards: [{ id: "1", content: "Corrigir login" }] },
    { id: "doing", title: "Fazendo", cards: [] },
    { id: "done", title: "Feito", cards: [], locked: true },
  ]);

  return (
    <Kanban
      label="Backlog"
      columns={colunas}
      onMove={(move) => setColunas((atual) => applyKanbanMove(atual, move))}
    />
  );
}
```

| Prop | Tipo | Default | O que faz |
| --- | --- | --- | --- |
| `columns` | `KanbanColumn[]` | — | Colunas com seus cards, em ordem de exibição. |
| `onMove` | `(move: KanbanMove) => void` | — | Chamado **uma vez** por movimento confirmado. Você aplica. |
| `renderCard` | `(card, column) => ReactNode` | conteúdo do card | Customiza o corpo do card. |
| `label` | `string` | `"Quadro"` | Nome acessível do quadro. |
| `emptyLabel` | `ReactNode` | `"Nenhum card"` | Texto da coluna vazia. |
| `cardRoleDescription` | `string` | instrução de teclado | Anunciado por card — troque para localizar. |
| `disabled` | `boolean` | `false` | Bloqueia todo arrasto. |

`KanbanColumn = { id, title, cards, locked? }` · `KanbanCard = { id, content }` · `KanbanMove = { cardId, fromColumn, toColumn, toIndex }`.

`applyKanbanMove(columns, move)` é o reducer que aplica o movimento devolvendo arrays novos — exportado porque todo consumidor precisa do mesmo, e é onde vive o off-by-one.

!!! info "Coluna `locked` recusa entrada, mas deixa sair"
    É o caso de uma coluna "Feito" que não aceita mais trabalho, mas cujos cards ainda podem voltar atrás.

!!! warning "Movimento por teclado só alcança posição que tem card"
    O movimento caminha pelo espaço de índices dos cards existentes, então **soltar numa coluna vazia funciona por ponteiro, mas não por teclado**. Isso é limitação da implementação atual, não desenho: enquanto teclas de troca de coluna não entrarem, o caminho é mover para uma coluna que já tenha um card e reordenar.

!!! info "ARIA: um `listbox` por coluna, não um por quadro"
    Cada coluna com cards é um `listbox` nomeado pelo título, contendo só `option`. Um listbox único no quadro não sobrevive à marcação que um quadro precisa — `listbox` exige filhos `option`/`group`, e o cabeçalho da coluna no meio quebra essa posse. Coluna **vazia** não é marcada como listbox (zero `option` reprova `aria-required-children`), e o cabeçalho é `div`, não `<header>`: fora de elemento de seccionamento, todo `<header>` vira landmark `banner` — com três colunas, três banners duplicados.

## Recap

- **Dados**: `DataTable<T>` envolve o `Table` headless com busca, ordenação e paginação client-side.
- **Filtros**: `FilterBar` para consulta livre (campo + operador + valor); `FilterPanel` para o conjunto fixo que a tela conhece, com `useDraftFilters` separando o rascunho do aplicado.
- Todos seguem os mesmos padrões controlado/não-controlado, expõem A11y por teclado e importam de `tempest-react-sdk`.
