# Entrada de dados

Controles para coleta de dados do usuário. Todos forward refs para o elemento DOM nativo (compatível com `react-hook-form`).

## O que é esta categoria

Esta página reúne todo o conjunto de **controles de formulário** do SDK — desde o `Input` de texto simples até campos especializados como `PinInput` (OTP), `PasswordInput` (com medidor de força), `RangeSlider` (faixa dupla) e `Dropzone` (arrastar-e-soltar arquivos). Todos compartilham a mesma API de rótulo/erro/tamanho (ver a seção Convenções abaixo) e fazem forward de `ref`, então plugam direto em `react-hook-form` sem wrappers extras.

**Quando usar:** sempre que precisar coletar um valor do usuário. Escolha o controle pelo tipo de dado — texto curto (`Input`), texto longo (`Textarea`), uma opção entre poucas (`Radio`/`Select`), uma opção entre muitas com busca (`Combobox`), booleano (`Switch`/`Checkbox`), código de verificação (`PinInput`), número com incremento (`StepperInput`), etc.

!!! tip "Comece pelas Convenções"
    Todos os campos aceitam `label`, `helperText`, `error`, `required` e `size` da mesma forma. Aprenda essas 5 props uma vez e você sabe usar qualquer campo desta página.

## Convenções

- `label` (string ou node) — rótulo acima do campo.
- `helperText` — texto auxiliar abaixo; substituído por `error` quando este é setado.
- `error` (string) — mensagem de erro; adiciona `aria-invalid="true"` + borda vermelha.
- `required` — adiciona `*` no label e propaga `required` no input.
- `size: "sm" | "md" | "lg"` — escala de altura/padding/font via tokens density.

## `Input`

<!-- gallery:form-fields -->
[![Form fields na gallery](../assets/gallery/form-fields.webp)](../gallery.md)

*Seção `form-fields` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Texto single-line.

```tsx
import { Input } from "tempest-react-sdk";
import { Search } from "lucide-react";

<Input label="Email" type="email" placeholder="user@example.com" required />;
<Input label="Buscar" leftIcon={<Search size={16} />} placeholder="palavra-chave" />;
<Input label="Senha" type="password" error="Mínimo 8 caracteres" />;
```

| Prop               | Tipo                                                   | Default |
| ------------------ | ------------------------------------------------------ | ------- |
| `label`            | `string`                                               | —       |
| `helperText`       | `string`                                               | —       |
| `error`            | `string`                                               | —       |
| `leftIcon`         | `ReactNode`                                            | —       |
| `rightIcon`        | `ReactNode`                                            | —       |
| `size`             | `"sm" \| "md" \| "lg"`                                 | `"md"`  |
| `wrapperClassName` | `string`                                               | —       |
| ...                | Todos os atributos de `HTMLInputElement` exceto `size` | —       |

## `Textarea`

Multi-linha. Mesma API do `Input` (sem `leftIcon`/`rightIcon`).

```tsx
import { Textarea } from "tempest-react-sdk";

export function Mensagem() {
    return <Textarea label="Mensagem" rows={4} helperText="Máximo 500 caracteres" />;
}
```

## `Select`

Nativo `<select>`. Aceita `options` (lista) ou `<option>` children. Três variantes: **`field`** (default — rótulo, controle, helper e slot de erro), **`chip`** (só o controle, para linha de configurações) e **`bare`** (o mecanismo sem a vestimenta, para app com identidade própria).

```tsx
import { Select } from "tempest-react-sdk";

export function Estado() {
    return (
        <Select
            label="UF"
            options={[
                { value: "SP", label: "São Paulo" },
                { value: "RJ", label: "Rio de Janeiro" },
            ]}
        />
    );
}
```

| Prop        | Tipo                  | Default   |
| ----------- | --------------------- | --------- |
| `options`   | `SelectOption[]`      | —         |
| `label`     | `string`              | —         |
| `helperText`| `string`              | —         |
| `error`     | `string`              | —         |
| `variant`   | `"field" \| "chip" \| "bare"` | `"field"` |
| `caretIcon` | `ReactNode`           | chevron do SDK |
| `wrapperClassName` | `string`       | —         |
| `placeholder` | `string`             | —         |
| `clearable` | `boolean`             | `false`   |

### Placeholder e campo opcional — `placeholder`, `clearable` {#select-placeholder}

O `placeholder` é o texto do estado vazio (`""`). Por padrão a entrada dele é `disabled hidden`: lê como "nada escolhido ainda" e não volta a ser escolhida — certo para campo obrigatório. Num campo **opcional**, `clearable` deixa a entrada selecionável, e a pessoa volta ao vazio depois de ter escolhido:

```tsx
import { useState } from "react";
import { Select, toOptions } from "tempest-react-sdk";

const SALAS = { a: "Sala A", b: "Sala B" };

export function Consulta() {
    const [sala, setSala] = useState("a");
    return (
        <>
            <Select
                label="Sala (opcional)"
                placeholder="Nenhuma"
                clearable
                value={sala}
                onChange={(e) => setSala(e.target.value)}
                options={toOptions(SALAS)}
            />
            <Select label="Sala" placeholder="Selecione a sala" options={toOptions(SALAS)} required />
        </>
    );
}
```

- **`clearable`** põe uma entrada `""` com o texto do `placeholder` no topo da lista, habilitada e visível.
- **Sem `value` nem `defaultValue`**, um `Select` com `placeholder` começa vazio, mostrando o placeholder.
- Quando o vazio **tem nome** no domínio — "Particular", "Nenhum convênio" —, ele é um valor, não um aviso: use uma opção de verdade com `withEmptyOption(options, "Particular")`.

!!! danger "Até a 0.92.0, `placeholder` sem `value` mostrava a primeira opção"
    O algoritmo de seleção do HTML pula a entrada `disabled` e seleciona **a primeira opção** habilitada. Medido no Chromium (Playwright headless, `<select><option value="" disabled hidden>Selecione</option><option value="a">A</option>…`): `select.value === "a"` — e no jsdom, o mesmo. Um `<Select label="UF" placeholder="Selecione" options={ufs} />` não controlado abria em "São Paulo", e o submit mandava um valor que ninguém escolheu. Agora ele começa em `""`.

### Variante `chip` — linha de configurações

Numa linha de configurações — ícone e rótulo à esquerda, controle compacto à direita — o campo completo empilha **dois campos rotulados dentro do mesmo item de lista**. `variant="chip"` renderiza só o controle, dimensionado pelo conteúdo:

```tsx
import { ListTile, Select } from "tempest-react-sdk";

export function LinhaIdioma({ lang, setLang }: { lang: string; setLang: (v: string) => void }) {
    return (
        <ListTile
            leading={<span>🌐</span>}
            title="Idioma"
            trailing={
                <Select
                    variant="chip"
                    aria-label="Idioma"
                    value={lang}
                    onChange={(e) => setLang(e.target.value)}
                    options={[
                        { value: "pt", label: "Português" },
                        { value: "en", label: "English" },
                    ]}
                />
            }
        />
    );
}
```

!!! danger "`aria-label` é obrigatório no `chip` — e o tipo cobra"
    A variante remove o único rótulo visível que o componente tinha. O texto da linha (`title` do `ListTile`) nomeia a linha, não o `<select>` — não há relação de acessibilidade entre os dois —, então sem `aria-label` o leitor de tela anuncia uma combobox **sem nome**. `SelectChipProps` declara `"aria-label": string` como obrigatório, então esquecê-lo é erro de compilação, não achado de auditoria.

!!! tip "É por isso que não vale escrever um `<select>` na mão"
    A saída que todo app tomava era um `<select>` nativo com `appearance: none` só para manter o formato de chip. Isso duplica o markup deste componente e **perde junto** o anel de foco por token, o estado desabilitado e o caret — tudo o que já estava resolvido aqui.

    A variante `field` continua idêntica: `label`, `helperText` e `error` só existem nela.

### Opções a partir de um mapa — `toOptions`, `withAllOption`, `withEmptyOption`

O rótulo em pt-BR de um enum da API é quase sempre um mapa `valor → rótulo`. `toOptions` converte esse mapa na lista que `Select`, `MultiSelect` e `Combobox` pedem, e duas funções põem na frente as entradas que um `<select>` não tem como representar sozinho:

```tsx
import { useState } from "react";
import { ALL_OPTION_VALUE, Select, toOptions, withAllOption, withEmptyOption } from "tempest-react-sdk";

const STATUS = { active: "Ativo", paused: "Pausado", archived: "Arquivado" };
const HUMOR = new Map([
    [5, "Ótimo"],
    [3, "Ok"],
    [1, "Ruim"],
]);

export function Filtros() {
    const [status, setStatus] = useState(ALL_OPTION_VALUE);
    const [humor, setHumor] = useState("");
    const filtro = status === ALL_OPTION_VALUE ? {} : { status };

    return (
        <>
            <Select
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={withAllOption(toOptions(STATUS))}
            />
            <Select
                label="Humor"
                value={humor}
                onChange={(e) => setHumor(e.target.value)}
                options={withEmptyOption(toOptions(HUMOR))}
            />
            <pre>{JSON.stringify(filtro)}</pre>
        </>
    );
}
```

- **`withAllOption(options, label = "Todos")`** — a entrada `"all"` ("não filtra"). Ela precisa ser uma opção de verdade, não o `placeholder`: placeholder lê como "nada escolhido", e ninguém sabe se a coluna está filtrada. Compare com `ALL_OPTION_VALUE`, não com a string.
- **`withEmptyOption(options, label = "— Não definido —")`** — a entrada `""` de um campo anulável.
- Nenhuma das duas muta a lista recebida.
- **`useOptionLabels()`** — os dois rótulos (`{ all, empty }`) no idioma do `I18nProvider`: inglês com `en`/`en-*`, as chaves `tempest.select.all`/`tempest.select.empty` do catálogo, pt-BR sem provider. As funções rodam fora do React e não enxergam o provider, então é a tela que passa o rótulo: `withAllOption(options, useOptionLabels().all)`. Exemplo completo em [i18n](../i18n.md#fora-de-componente-select-e-schemas-de-auth).

!!! danger "Sem entrada vazia, salvar o formulário grava um valor que ninguém escolheu"
    Medido no jsdom (que implementa o algoritmo de seleção do HTML): um `<select>` controlado com `value=""` e sem opção vazia devolve **a primeira opção** (`select.value === "a"`). Abrir um formulário de edição e salvar grava esse valor. Campo anulável usa `withEmptyOption` — ou, quando o vazio é só "não escolhido", `placeholder` com [`clearable`](#select-placeholder).

!!! warning "Objeto reordena chave numérica — use `Map` para escala"
    `toOptions` preserva a ordem de um `Map` sempre, e a de um objeto **exceto nas chaves inteiras**, que o JavaScript enumera primeiro e em ordem crescente (`OrdinaryOwnPropertyKeys`). Medido no Node 24: `Object.keys({ 5: "Ótimo", 3: "Ok", 1: "Ruim" })` é `["1", "3", "5"]`. Uma escala de humor não é crescente por acaso — passe um `Map`.

    Toda chave vira `value` **string**, porque é string o que `event.target.value` devolve: uma opção com o número `0` volta como `"0"`, e `===` nunca bateria. Por isso a lista serve em `SelectOption[]`, `MultiSelectOption[]` e `ComboboxOption[]`.

### Variante `bare` — o mecanismo sem a vestimenta

As partes difíceis de um select customizado são `appearance: none` e um caret posicionado sobre o controle; a vestimenta (borda, fundo, raio, sombra, altura) é a fácil, e é justamente a que um app com identidade própria não quer. `variant="bare"` entrega só o mecanismo:

```tsx
import { Select, toOptions, withAllOption } from "tempest-react-sdk";

const STATUS = { active: "Ativo", paused: "Pausado" };

export function BarraDeFiltros() {
    return (
        <div style={{ display: "flex", gap: 12 }}>
            <Select
                variant="bare"
                aria-label="Status"
                wrapperClassName="filtro-marca"
                options={withAllOption(toOptions(STATUS))}
            />
        </div>
    );
}
```

```css
.filtro-marca {
    flex: 0 0 40%;
    height: 44px;
    padding: 0 4%;
    border-radius: 22px;
    background-color: #6d28d9;
    color: #fff;
}
```

- Renderiza **um único** elemento de casca: `wrapper > select + caret`. A casca recebe `wrapperClassName` e **é** o item flex — não há outro `div` entre ela e a barra, então `flex: 0 0 40%` continua valendo.
- Não pinta borda, fundo, raio, sombra nem altura. O `<select>` estica na altura da casca.
- O `<select>` **herda `background-color` e `color`** da casca. O fundo não é estética: o menu nativo pinta cada `<option>` a partir do fundo do `<select>`, então um controle transparente devolveria o popup ao branco do sistema.
- O anel de foco (`--tempest-focus-ring-*`) é desenhado na casca, por `:focus-within`, e segue o raio dela.
- Como `chip`, não há rótulo visível: `aria-label` **ou** `aria-labelledby` é obrigatório no tipo.

!!! tip "O caret não é capturado pelo CSS do app"
    Medido no Chrome: uma regra de tela `.fieldset svg { width: 18.4px; height: 100% }` (especificidade 0-1-1) esticava o caret de 14 para 18,39 px. O slot do caret agora fixa o `svg` com seletor 0-2-1 e `margin: 0`, então regra de elemento do app não o alcança.

### O caret — `caretIcon` e os tokens de densidade

O caret é posicionado e dimensionado por dois tokens de densidade, lidos por `Select` e `Combobox`:

| Densidade     | `--tempest-control-caret-offset` | `--tempest-control-caret-size` | Altura `md` |
| ------------- | -------------------------------- | ------------------------------ | ----------- |
| `compact`     | 10px                             | 12px                           | 34px        |
| `comfortable` | 12px                             | 14px                           | 40px        |
| `touch`       | 12px                             | 16px                           | 44px        |
| `spacious`    | 14px                             | 16px                           | 44px        |

Antes, o caret ficava cravado a 12 px da borda em toda densidade (medido no Chrome, com o controle indo de 34 a 44 px e o raio de 4 a 12 px). A faixa reservada para o caret no `padding` do controle é calculada dos mesmos tokens, então afastar o caret afasta junto o fim do texto. No `comfortable`, os pixels são os de antes: 12 px de afastamento e 36 px de faixa no `field`, 10 px e 30 px no `chip`.

Afastar o caret da borda é um token, no escopo que você quiser:

```css
.meu-formulario {
    --tempest-control-caret-offset: 18px;
}
```

E trocar o ícone é uma prop — o `svg` passado é esticado ao `--tempest-control-caret-size`, então o token, não o `width` do ícone, decide o tamanho em cada densidade:

```tsx
import { ChevronsUpDown } from "lucide-react";
import { Select } from "tempest-react-sdk";

export function Ordenacao() {
    return (
        <Select
            label="Ordenar por"
            caretIcon={<ChevronsUpDown />}
            options={[
                { value: "recent", label: "Mais recentes" },
                { value: "name", label: "Nome" },
            ]}
        />
    );
}
```

## `Combobox`

<!-- gallery:inputs-advanced -->
[![Toggle · Rating · Range · Combobox na gallery](../assets/gallery/inputs-advanced.webp)](../gallery.md)

*Seção `inputs-advanced` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** uma opção entre muitas (dezenas+), onde o usuário precisa digitar para filtrar. Para poucas opções use `Select`.

Select com busca + filtro. Keyboard nav (↑↓ Enter Esc).

A busca padrão ignora maiúsculas **e acentos**: "sao" acha "São Paulo", "joao" acha
"João" e "Pará" acha "Para de Minas" — a mesma regra do `Command`, do `DataTable` e do
`useClientFilter`. Passe `filter` só quando o critério for outro (casar por `value`,
por prefixo, por sinônimo).

```tsx
import { useState } from "react";
import { Combobox } from "tempest-react-sdk";

const CIDADES = [
    { value: "sp", label: "São Paulo" },
    { value: "rj", label: "Rio de Janeiro" },
    { value: "bh", label: "Belo Horizonte" },
];

export function Cidade() {
    const [city, setCity] = useState("sp");

    return (
        <Combobox
            label="Cidade"
            options={CIDADES}
            value={city}
            onChange={setCity}
        />
    );
}
```

!!! info "A lista abre em portal"
    A lista é renderizada em `document.body`, com a largura do campo, e vira para
    cima quando não cabe embaixo. Por isso um `Combobox` na última linha de um
    `DataTable` — cujo wrapper rola e corta o que passa da borda — mostra a lista
    inteira. `portal={false}` devolve a lista em fluxo.

## `MultiSelect`

<!-- gallery:inputs-extra -->
[![Inputs avançados (Date · Pin · Slider) na gallery](../assets/gallery/inputs-extra.webp)](../gallery.md)

*Seção `inputs-extra` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** várias opções entre muitas, com busca e chips removíveis. Para uma única opção use `Combobox`; para poucas opções booleanas use `Checkbox`.

Multi-select filtrável com chips removíveis. Keyboard nav (↑↓ navega, Enter alterna, Esc fecha, Backspace com query vazia remove o último chip). A busca padrão ignora maiúsculas e acentos, como a do `Combobox`: "sao" acha "São Paulo".

```tsx
import { MultiSelect, type MultiSelectOption } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [sel, setSel] = useState<string[]>([]);
  const options: MultiSelectOption[] = [
    { value: "sp", label: "São Paulo" },
    { value: "rj", label: "Rio de Janeiro" },
  ];

  return <MultiSelect label="Estados" options={options} value={sel} onChange={setSel} />;
}
```

| Prop           | Tipo                                            | Default                       |
| -------------- | ----------------------------------------------- | ----------------------------- |
| `options`      | `MultiSelectOption[]`                           | — (obrigatório)               |
| `value`        | `string[]`                                       | — (obrigatório, controlled)   |
| `onChange`     | `(value: string[]) => void`                      | — (obrigatório)               |
| `label`        | `string`                                         | —                             |
| `placeholder`  | `string`                                         | `"Selecione"`                 |
| `helperText`   | `string`                                         | —                             |
| `error`        | `string`                                         | —                             |
| `disabled`     | `boolean`                                         | `false`                       |
| `maxItems`     | `number`                                          | —                             |
| `filter`       | `(option, query) => boolean`                     | busca sem caixa e sem acento  |
| `emptyMessage` | `string`                                          | `"Nenhuma opção encontrada"`  |
| `portal`       | `boolean` (lista em `document.body`)             | `true`                        |
| `className`    | `string`                                         | —                             |

`MultiSelectOption` é `{ value: string; label: string; disabled?: boolean }`.

## `Checkbox`

<!-- gallery:form-primitives -->
[![Checkbox · Radio · Switch na gallery](../assets/gallery/form-primitives.webp)](../gallery.md)

*Seção `form-primitives` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Single checkbox. Suporta `indeterminate`.

```tsx
import { Checkbox } from "tempest-react-sdk";

export function Selecao({
    someSelected,
    allSelected,
}: {
    someSelected: boolean;
    allSelected: boolean;
}) {
    return (
        <>
            <Checkbox label="Aceito os termos" />
            <Checkbox label="Selecionar todos" indeterminate={someSelected && !allSelected} />
        </>
    );
}
```

## `Radio` / `RadioGroup`

Radio standalone OU agrupado com value único.

```tsx
import { useState } from "react";
import { Radio, RadioGroup } from "tempest-react-sdk";

export function Plano() {
    const [plan, setPlan] = useState("free");

    return (
        <fieldset>
            <legend>Plano</legend>
            <RadioGroup value={plan} onChange={setPlan}>
                <Radio value="free" label="Grátis" />
                <Radio value="pro" label="Pro" />
                <Radio value="team" label="Team" />
            </RadioGroup>
        </fieldset>
    );
}
```

!!! note "`RadioGroup` não tem `label` — o rótulo do grupo é seu"
    O componente é o container de estado (`value`, `onChange`, `name`) e não
    renderiza título nenhum. Um grupo de rádios sem rótulo é anunciado só pelas
    opções, e o leitor de tela não diz *do que* elas são opções. Envolva num
    `<fieldset>` com `<legend>`, como no exemplo — é o que o HTML já resolve,
    e nenhum prop precisa existir para isso.

## `Switch`

**Quando usar:** ligar/desligar uma preferência com efeito imediato (ex.: notificações). Para opt-in que só vale ao submeter o form (ex.: aceitar termos), prefira `Checkbox`.

Toggle on/off.

```tsx
import { useState } from "react";
import { Switch } from "tempest-react-sdk";

export function Emails() {
    const [subscribed, setSubscribed] = useState(false);

    return (
        <Switch
            label="Receber emails"
            checked={subscribed}
            onChange={(event) => setSubscribed(event.target.checked)}
        />
    );
}
```

!!! note "Switch vs Checkbox — não são intercambiáveis"
    `Switch` comunica uma ação que acontece **agora**; `Checkbox` comunica um estado que será aplicado **depois** (no submit). Trocar um pelo outro confunde o usuário sobre quando a mudança tem efeito.

## `ChipInput`

Lista de chips com adição por Enter + dedup automático.

```tsx
import { useState } from "react";
import { ChipInput } from "tempest-react-sdk";

export function Tags() {
    const [tags, setTags] = useState<string[]>([]);

    return (
        <ChipInput label="Tags" value={tags} onChange={setTags} placeholder="adicione e pressione Enter" />
    );
}
```

## `SearchBar`

Input de busca com clear button + debounce opcional via `useDebounce`. Por padrão limita a largura do wrapper em `360px`; passe `fullWidth` para ocupar toda a largura do container.

```tsx
import { useState } from "react";
import { SearchBar } from "tempest-react-sdk";

export function Busca() {
    const [q, setQ] = useState("");

    return <SearchBar value={q} onChange={setQ} fullWidth placeholder="O que você procura?" />;
}
```

## `DatePicker`

`<input type="date">` (ou `time`, `datetime-local`, `month`) com label/error.

```tsx
import { useState } from "react";
import { DatePicker } from "tempest-react-sdk";

export function Datas() {
    const [date, setDate] = useState("2026-01-15");
    const [start, setStart] = useState("2026-01-15T09:00");

    return (
        <>
            <DatePicker
                label="Data"
                value={date}
                onChange={setDate}
                mode="date"
                min="2025-01-01"
            />
            <DatePicker
                label="Início"
                mode="datetime-local"
                value={start}
                onChange={setStart}
            />
        </>
    );
}
```

## `DateRangePicker`

**Quando usar:** seleção de um intervalo de datas (início + fim) num calendário. Para uma única data use `Calendar`.

Calendário de intervalo: o primeiro clique define `start`, o próximo define `end` (reordenado automaticamente se for anterior), um terceiro clique recomeça; o dia sob o cursor pré-visualiza o intervalo. Matemática de `Date` pura, sem dependências.

```tsx
import { DateRangePicker, type DateRange } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return <DateRangePicker value={range} onChange={setRange} numberOfMonths={2} />;
}
```

| Prop             | Tipo                              | Default                     |
| ---------------- | --------------------------------- | --------------------------- |
| `value`          | `DateRange`                       | — (obrigatório, controlled) |
| `onChange`       | `(range: DateRange, detail: DateRangeChangeDetail) => void` | — (obrigatório) |
| `numberOfMonths` | `number`                          | `2`                         |
| `defaultMonth`   | `Date`                            | —                           |
| `minDate`        | `Date`                            | —                           |
| `maxDate`        | `Date`                            | —                           |
| `weekStartsOn`   | `0 \| 1`                          | `0`                         |
| `locale`         | `string` (BCP 47)                 | o do `I18nProvider`, ou `"pt-BR"` |
| `presets`        | `readonly DateRangePreset[]`      | —                           |
| `preset`         | `string \| null`                  | o último preset clicado     |
| `withTime`       | `boolean`                         | `false`                     |
| `className`      | `string`                          | —                           |

`DateRange` é `{ start: Date | null; end: Date | null }`. `DateRangeChangeDetail` é
`{ preset: string | null }` — o id do preset que gerou o intervalo, ou `null` quando a pessoa
escolheu dias ou mexeu na hora.

### Períodos relativos: `presets` e `RELATIVE_RANGE_PRESETS`

Tela de monitoramento e de log filtra por "última hora", "últimas 24 horas"… Em vez de montar
um `SegmentedControl` e calcular `start`/`end` em cada tela, passe `presets`. O SDK traz os
quatro de sempre em `RELATIVE_RANGE_PRESETS` (`1h`, `24h`, `7d`, `30d`), com rótulo do i18n
(`tempest.dateRange.lastHour`, `last24Hours`, `last7Days`, `last30Days`):

```tsx
import { DateRangePicker, RELATIVE_RANGE_PRESETS, type DateRange } from "tempest-react-sdk";
import { useState } from "react";

function LogFilter() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return (
    <DateRangePicker
      value={range}
      onChange={(next) => setRange(next)}
      presets={RELATIVE_RANGE_PRESETS}
      numberOfMonths={1}
    />
  );
}
```

O intervalo é **calculado no clique**, não congelado: clicar "Últimas 24 horas" às 14:30 e de
novo às 16:00 dá dois intervalos diferentes. Todo preset termina no instante da escolha.

!!! info "Fuso e horário de verão"
    `1h` e `24h` são **duração**: subtraem milissegundos, então "últimas 24 horas" são 24 horas
    reais mesmo num dia de troca de horário. `7d` e `30d` são **dias de calendário** no fuso do
    navegador, como o `now-7d` do Grafana: às 10:00, "últimos 7 dias" começa às 10:00 de sete
    dias atrás, mesmo que isso dê 167 ou 169 horas.

Preset próprio é `{ id, label, range }`. O `range` recebe o instante da escolha:

```tsx
import { DateRangePicker, type DateRange, type DateRangePreset } from "tempest-react-sdk";
import { useState } from "react";

const TODAY: DateRangePreset = {
  id: "hoje",
  label: "Hoje",
  range: (now) => ({
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    end: now,
  }),
};

function Example() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return <DateRangePicker value={range} onChange={(next) => setRange(next)} presets={[TODAY]} />;
}
```

### O preset na URL: `?range=24h`

Guardar as datas na URL congela o filtro: o link "últimas 24 horas" aberto amanhã mostraria o
dia de ontem. Guarde o **id** do preset, que o `onChange` entrega no segundo argumento, e
recalcule ao abrir a página com `resolveDateRangePreset`:

```tsx
import {
  DateRangePicker,
  RELATIVE_RANGE_PRESETS,
  resolveDateRangePreset,
  useUrlState,
  type DateRange,
} from "tempest-react-sdk";
import { useState } from "react";

function Logs() {
  const { state, set } = useUrlState({ range: "24h" });
  const [range, setRange] = useState<DateRange>(
    () =>
      resolveDateRangePreset(RELATIVE_RANGE_PRESETS, state.range) ?? { start: null, end: null },
  );

  return (
    <DateRangePicker
      value={range}
      onChange={(next, { preset }) => {
        setRange(next);
        set({ range: preset ?? "" });
      }}
      presets={RELATIVE_RANGE_PRESETS}
      preset={state.range || null}
    />
  );
}
```

`?range=24h` abre com o preset marcado (`aria-pressed`) e as datas recalculadas naquele instante.
Id desconhecido (`?range=abc`) devolve `null`, e a tela abre no default em vez de quebrar.
Escolher dias limpa o preset (`detail.preset === null`).

??? note "Por que o `value` não virou `{ preset: "24h" }`"
    A issue #930 propunha o valor relativo no próprio `value`. Isso trocaria `value: DateRange`
    por uma união e quebraria todo consumidor que lê `value.start`. E o `useUrlState` guarda
    só `string | number | boolean` por parâmetro — o que vai para a URL é o id, não um objeto.
    Por isso o valor continua `{ start, end }` e o id do preset vem ao lado, no `onChange`.

### Hora do dia: `withTime`

`withTime` mostra hora e minuto do início e do fim. As horas saem do `Intl` no `locale` do
componente — `13` em pt-BR, `1 PM` em en-US — em vez do `<input type="time">`, que formata no
idioma do **navegador**. O dia clicado como início começa às 00:00 (ou mantém a hora que já
tinha); o fim termina às 23:59:59.999. Uma hora que põe o início depois do fim troca as pontas.

```tsx
import { DateRangePicker, RELATIVE_RANGE_PRESETS, type DateRange } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [range, setRange] = useState<DateRange>({ start: null, end: null });

  return (
    <DateRangePicker
      value={range}
      onChange={(next) => setRange(next)}
      presets={RELATIVE_RANGE_PRESETS}
      withTime
      numberOfMonths={1}
    />
  );
}
```

!!! check "Recap"
    - `presets` + `RELATIVE_RANGE_PRESETS`: intervalo calculado no clique.
    - Na URL vai o id (`detail.preset`); `resolveDateRangePreset` recalcula ao abrir.
    - `withTime`: hora e minuto no `locale` do componente.

## `TimePicker`

<!-- gallery:material -->
[![Material (ListTile · FAB · Rail) na gallery](../assets/gallery/material.webp)](../gallery.md)

*Seção `material` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

**Quando usar:** escolher um horário em colunas roláveis (estilo "spinner" do Material) — agendamentos, lembretes, janelas de atendimento. Para um campo nativo simples, use o `DatePicker` com `mode="time"`.

Sempre emite uma string 24h `"HH:MM"` via `onChange`, mesmo com `use12Hours` ligado. O `minuteStep` controla a granularidade da coluna de minutos.

```tsx
import { useState } from "react";
import { TimePicker } from "tempest-react-sdk";

function ScheduleField() {
  const [t, setT] = useState("09:30");

  return (
    <TimePicker
      label="Horário"
      value={t}
      onChange={setT}
      minuteStep={15}
      helperText="Selecione hora e minuto"
    />
  );
}
```

| Prop         | Tipo                          | Default |
| ------------ | ----------------------------- | ------- |
| `value`      | `string` (24h `"HH:MM"`)      | —       |
| `onChange`   | `(value: string) => void`     | —       |
| `minuteStep` | `number` (granularidade)      | `5`     |
| `use12Hours` | `boolean` (colunas 1–12 + AM/PM) | `false` |
| `label`      | `string`                      | —       |
| `helperText` | `string`                      | —       |
| `disabled`   | `boolean`                     | `false` |

!!! note "Sempre 24h na saída"
    Mesmo com `use12Hours` (colunas 1–12 + AM/PM), o `onChange` continua emitindo `"HH:MM"` em 24h — o display 12h é só visual. Guarde e envie o valor de 24h direto.

## `FileUpload`

<!-- gallery:advanced -->
[![Stepper · Progress · VirtualList na gallery](../assets/gallery/advanced.webp)](../gallery.md)

*Seção `advanced` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Drag-and-drop + click-to-upload + lista de arquivos.

```tsx
import { useState } from "react";
import { FileUpload } from "tempest-react-sdk";

export function Anexos() {
    const [files, setFiles] = useState<File[]>([]);

    return (
        <FileUpload
            label="Anexar"
            accept="image/*"
            multiple
            value={files}
            onChange={setFiles}
            maxSize={5 * 1024 * 1024}
        />
    );
}
```

### Abrir a câmera do celular: `capture`

`capture` vai direto para o `<input type="file">` e, no celular, pula o seletor de arquivos
e abre o app de câmera: `"environment"` é a traseira, `"user"` a frontal, `true` deixa o
navegador escolher. Você ganha foco, flash e a resolução total da câmera sem pedir permissão
nenhuma — quem fotografa é o app do sistema. O mesmo prop existe no [`Dropzone`](#dropzone).

```tsx
import { useState } from "react";
import { FileUpload } from "tempest-react-sdk";

export function FotoDoDocumento() {
    const [files, setFiles] = useState<File[]>([]);

    return (
        <FileUpload
            label="Foto do documento"
            accept="image/*"
            capture="environment"
            value={files}
            onChange={setFiles}
            title="Toque para fotografar"
        />
    );
}
```

### Limite de quantidade e preview local

Use `maxFiles` (somando `existingCount`, para arquivos já salvos no servidor) para
rejeitar excedentes com motivo `"count"` em `onReject` antes do upload, e `showPreviews`
para exibir miniaturas locais (`URL.createObjectURL` revogado automaticamente ao
remover/desmontar).

### Formulário HTML nativo acumulativo: `FormFileInput`

Quando o envio é feito por `<form encType="multipart/form-data">` (inclusive sem JS),
cada nova abertura da câmera no celular substituiria a seleção anterior de um único
`<input type="file">`. `FormFileInput` mantém **um `<input type="file" name={name}>`
por escolha**, nunca desabilita inputs já preenchidos (para que o browser os submeta),
adota no mount arquivos escolhidos antes da hidratação e sincroniza remoções via
`DataTransfer`.

```tsx
import { FormFileInput } from "tempest-react-sdk";

export function FotosProduto() {
    return (
        <form method="post" encType="multipart/form-data">
            <FormFileInput
                name="photos"
                label="Fotos"
                accept="image/*"
                maxFiles={6}
                existingCount={2}
                maxSize={5 * 1024 * 1024}
            />
        </form>
    );
}
```

!!! note "No desktop, `capture` não faz nada"
    O navegador de desktop ignora o atributo e abre o seletor de arquivos de sempre — o
    componente continua funcionando, só sem o atalho para a câmera. Combine com
    `accept="image/*"` (ou `video/*`): o atributo só tem sentido para mídia. E conte com
    **uma foto por abertura**, mesmo com `multiple`; para várias fotos, o usuário toca de
    novo.

## `Slider`

**Quando usar:** escolher um único valor numa faixa contínua (volume, brilho, etc.). Para uma faixa de dois valores use `RangeSlider`.

Slider de thumb único sobre `<input type="range">` nativo.

```tsx
import { Slider } from "tempest-react-sdk";
import { useState } from "react";

function Example() {
  const [vol, setVol] = useState(30);

  return <Slider value={vol} onChange={setVol} label="Volume" formatValue={(v) => v + "%"} />;
}
```

| Prop          | Tipo                          | Default                     |
| ------------- | ----------------------------- | --------------------------- |
| `value`       | `number`                      | — (obrigatório, controlled) |
| `onChange`    | `(value: number) => void`     | — (obrigatório)             |
| `min`         | `number`                      | `0`                         |
| `max`         | `number`                      | `100`                       |
| `step`        | `number`                      | `1`                         |
| `label`       | `string`                      | —                           |
| `helperText`  | `string`                      | —                           |
| `disabled`    | `boolean`                     | `false`                     |
| `formatValue` | `(value: number) => string`   | —                           |
| `aria-label`  | `string`                      | —                           |
| `className`   | `string`                      | —                           |

!!! tip "Slider compacto: nome acessível sem o label visível"
    Passar `label` renderiza um bloco acima da track (rótulo + valor). Onde esse
    bloco não cabe — rodapé de uma linha, célula de tabela, toolbar — use
    `aria-label` sozinho:

    ```tsx
    <Slider value={gain} onChange={setGain} aria-label={`Volume de ${nome}`} />
    ```

    Sem isso, **todo** slider da página se anuncia como `"Slider"` e o leitor de
    tela não distingue um do outro. A precedência é
    `aria-label` → `label` → `"Slider"`, então quem já passava só `label` não
    muda em nada. Envolver o campo num `<label>` externo **não** resolve: um
    `aria-label` explícito no input vence na ordem de precedência do nome
    acessível.

## `Dropzone`

**Quando usar:** uma área de arrastar-e-soltar enxuta, quando você só precisa
capturar os arquivos (`onDrop`) e renderizar a lista/preview por conta própria.
Para um campo pronto com label, lista de arquivos e estilo de formulário, use
`FileUpload`.

Área drag-and-drop com input de arquivo escondido — clicável e focável por
teclado. Filtra por `accept` e por `maxSize` antes de chamar `onDrop`; rejeitados vão em
`onReject`, com o motivo de cada um.

!!! info "`accept` vale para o drop e para o seletor"
    O atributo `accept` do `<input>` é só uma dica para o seletor: o arrasto não
    passa por ele, e a opção "Todos os arquivos" do seletor também não. Por isso o
    `Dropzone` confere cada arquivo contra `accept` — com a mesma regra do
    `FileUpload` (`.ext` pelo nome, `tipo/*` pelo prefixo do MIME, o resto pelo MIME
    exato) — e um PDF solto numa área `accept="image/*"` vai para `onReject` com
    motivo `"type"`, nunca para `onDrop`. O tipo é conferido antes do tamanho.

```tsx
import { useState } from "react";
import { Dropzone } from "tempest-react-sdk";

function Uploader() {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <>
      <Dropzone
        accept="image/*"
        multiple
        maxSize={5 * 1024 * 1024}
        onDrop={(accepted) => setFiles(accepted)}
        onReject={(_rejected, reasons) => {
          const wrongType = reasons.filter((r) => r.reason === "type").length;
          const tooLarge = reasons.filter((r) => r.reason === "size").length;
          alert(`${wrongType} fora do tipo, ${tooLarge} acima de 5 MB`);
        }}
      >
        Arraste imagens aqui ou clique para selecionar
      </Dropzone>
      <ul>
        {files.map((file) => (
          <li key={file.name}>{file.name}</li>
        ))}
      </ul>
    </>
  );
}
```

| Prop        | Tipo                       | Default |
| ----------- | -------------------------- | ------- |
| `onDrop`    | `(files: File[]) => void`  | —       |
| `accept`    | `string` (conferido em todo arquivo) | —       |
| `multiple`  | `boolean`                  | `true`  |
| `capture`   | `boolean \| "user" \| "environment"` | — ([abre a câmera](#abrir-a-camera-do-celular-capture)) |
| `maxSize`   | `number` (bytes)           | —       |
| `onReject`  | `(files: File[], rejections: DropzoneRejection[]) => void` | —       |
| `disabled`  | `boolean`                  | `false` |
| `children`  | `ReactNode`                | prompt padrão |
| `className` | `string`                   | —       |

`DropzoneRejection` é `{ file: File; reason: "type" | "size" }`.

**A11y**: `role="button"` + `tabIndex` (Enter/Espaço abrem o seletor); `aria-disabled` quando `disabled`.

## `RangeSlider`

Dual-thumb slider com clamp `low ≤ high`.

```tsx
import { useState } from "react";
import { RangeSlider } from "tempest-react-sdk";

export function FaixaDePreco() {
    const [range, setRange] = useState<[number, number]>([100, 800]);

    return (
        <RangeSlider
            label="Faixa de preço"
            min={0}
            max={1000}
            step={10}
            value={range}
            onChange={setRange}
            formatValue={([lo, hi]) => `R$ ${lo} – R$ ${hi}`}
        />
    );
}
```

Aceita `aria-label` pelo mesmo motivo do `Slider`. Cada thumb continua com nome
próprio — `"Faixa de preço (mínimo)"` e `"Faixa de preço (máximo)"` — porque
quem navega de um para o outro precisa saber em qual ponta está.

## `RatingStars`

Radio group de estrelas. Sem `name`, funciona como controle React com `<button role="radio">`;
com `name`, renderiza `<input type="radio">` nativo dentro de `<fieldset>`/`<legend>` (submissão
direta em `<form>`/SSR, `defaultValue`, `required` e preenchimento em CSS puro via `:checked`/`:has()`,
preservando a ordem `1..max` para setas do teclado).

```tsx
import { useState } from "react";
import { RatingStars } from "tempest-react-sdk";

export function Avaliacao() {
    const [rating, setRating] = useState(4);

    return (
        <>
            <RatingStars value={rating} onChange={setRating} max={5} size="md" />
            <RatingStars value={4.5} readonly size="lg" />
            <form>
                <RatingStars name="rating" defaultValue={3} legend="Sua nota" required />
            </form>
        </>
    );
}
```

## `PinInput`

**Quando usar:** códigos de verificação curtos (OTP, 2FA, confirmação por SMS/email). Para senhas use `PasswordInput`.

OTP / one-time-code com N células. Paste, auto-advance, backspace flowback, arrow nav.

!!! tip "Colar o código inteiro funciona"
    O usuário pode colar `123456` em qualquer célula que o `PinInput` distribui os dígitos automaticamente — defina `type="numeric"` para que o teclado mobile abra no modo numérico.

```tsx
import { PinInput } from "tempest-react-sdk";

export function Codigos({ verify }: { verify: (code: string) => void }) {
    return (
        <>
            <PinInput length={6} type="numeric" onComplete={verify} />
            <PinInput length={4} type="alphanumeric" masked autoFocus />
        </>
    );
}
```

| Prop           | Tipo                          | Default        |
| -------------- | ----------------------------- | -------------- |
| `length`       | `number`                      | `6`            |
| `type`         | `"numeric" \| "alphanumeric"` | `"numeric"`    |
| `value`        | `string`                      | — (controlled) |
| `defaultValue` | `string`                      | `""`           |
| `onChange`     | `(value: string) => void`     | —              |
| `onComplete`   | `(value: string) => void`     | —              |
| `masked`       | `boolean`                     | `false`        |
| `size`         | `"sm" \| "md" \| "lg"`        | `"md"`         |
| `autoFocus`    | `boolean`                     | `false`        |

## `PasswordInput`

Field tipo `password` com toggle de visibilidade + strength meter opcional (5 níveis).

```tsx
import { PasswordInput } from "tempest-react-sdk";

export function Senha() {
    return <PasswordInput label="Senha" autoComplete="new-password" showStrength />;
}
```

Helper exposto: `estimatePasswordStrength(value)` retorna `0-4` (length, case mix, digits, symbols).

!!! warning "Use `autoComplete` correto"
    Em telas de cadastro use `autoComplete="new-password"`; em login use `autoComplete="current-password"`. O valor errado faz o gerenciador de senhas do navegador sugerir/salvar a senha de forma incorreta.

!!! info "Defaults seguros para teclado mobile"
    `PasswordInput` mantém `type="password"` mesmo quando o campo está vazio (nunca
    alterna para `type="text"` conforme `value`) e aplica `autoCapitalize="none"`,
    `autoCorrect="off"` e `spellCheck={false}` por padrão (antes de espalhar as demais
    props, permitindo override explícito). Isso evita que o teclado do iOS/Android
    capitaliza a primeira letra ou corrija a senha enquanto a pessoa digita.

| Prop             | Tipo                                      | Default                                                  |
| ---------------- | ----------------------------------------- | -------------------------------------------------------- |
| `showStrength`   | `boolean`                                 | `false`                                                  |
| `strength`       | `0 \| 1 \| 2 \| 3 \| 4` (override manual) | `estimatePasswordStrength(value)`                        |
| `strengthLabels` | `[string,string,string,string,string]`    | `["Muito fraca","Fraca","Razoável","Forte","Excelente"]` |
| `toggleLabels`   | `{ show, hide }`                          | `{ show: "Mostrar senha", hide: "Esconder senha" }`      |

## `StepperInput`

`+ / −` numérico com clamp em `min/max`. Use `onStep={setQty}` para evitar perda de
incrementos em cliques rápidos no mesmo batch do React, e/ou `name="quantity"` para
renderizar botões `type="submit"` com o próximo valor já limitado em `<form>` / SSR.

```tsx
import { useState } from "react";
import { StepperInput } from "tempest-react-sdk";

export function Quantidades() {
    const [qty, setQty] = useState(1);
    const [price, setPrice] = useState(50);

    return (
        <>
            <StepperInput value={qty} onStep={setQty} min={1} max={10} />
            <StepperInput
                value={price}
                onChange={setPrice}
                step={5}
                format={(value) => `R$ ${value}`}
            />
            <form>
                <StepperInput value={qty} name="quantity" min={1} max={10} />
            </form>
        </>
    );
}
```

## `Form` / `FormSection` / `FormRow` / `FormActions` / `FormField`

<!-- gallery:forms -->
[![Forms (zod) na gallery](../assets/gallery/forms.webp)](../gallery.md)

*Seção `forms` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

Layout wrappers para forms (`stack`/`inline`/`grid`) + integração RHF.

```tsx
import { Button, Form, FormActions, Input } from "tempest-react-sdk";

export function Cadastro() {
    return (
        <Form layout="grid" columns={2} gap={4}>
            <Input label="Nome" />
            <Input label="Email" type="email" />
            <FormActions align="end">
                <Button type="submit">Salvar</Button>
            </FormActions>
        </Form>
    );
}
```

Detalhes completos em [../forms.md](../forms.md).

## `ImageCropper`

<!-- gallery:image-cropper -->
[![ImageCropper (recorte) na gallery](../assets/gallery/image-cropper.webp)](../gallery.md)

*Seção `image-cropper` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: par natural do [`FileUpload`](#fileupload) — foto de perfil, foto de documento, capa. O app decide a proporção de saída; o usuário só escolhe o que cai dentro dela.

O frame fica **parado** e a imagem pana e dá zoom atrás dele. É o modelo que um fluxo de avatar quer: por construção não existe recorte fora da proporção.

```tsx
import { useRef, useState } from "react";
import { Button, FileUpload, ImageCropper, type ImageCropperHandle } from "tempest-react-sdk";

export function AvatarField({ onSave }: { onSave: (blob: Blob) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const cropper = useRef<ImageCropperHandle>(null);

  return (
    <>
      <FileUpload value={files} onChange={setFiles} accept="image/*" label="Foto" />
      {files[0] && (
        <>
          <ImageCropper
            ref={cropper}
            src={files[0]}
            aspect={1}
            shape="circle"
            maxSize={512}
            outputType="image/jpeg"
          />
          <Button
            onClick={async () => {
              const blob = await cropper.current?.crop();
              if (blob) onSave(blob);
            }}
          >
            Salvar
          </Button>
        </>
      )}
    </>
  );
}
```

| Prop            | Tipo                                             | Default              |
| --------------- | ------------------------------------------------ | -------------------- |
| `src`           | `File \| Blob \| string`                         | —                    |
| `aspect`        | `number` (`largura / altura`)                    | `1`                  |
| `maxZoom`       | `number`                                         | `4`                  |
| `maxSize`       | `number` (teto da maior aresta exportada, px)    | —                    |
| `outputType`    | `string`                                         | `"image/png"`        |
| `outputQuality` | `number` (`0`–`1`, tipos com perda)              | `0.92`               |
| `shape`         | `"rect" \| "circle"`                             | `"rect"`             |
| `onCropChange`  | `({ zoom, offset }) => void`                     | —                    |
| `label`         | `string` (nome acessível da área)                | `"Área de recorte"`  |
| `ref`           | `Ref<ImageCropperHandle>`                        | —                    |

O `ref` expõe `{ crop, reset }`. O `crop()` devolve `Promise<Blob | null>`.

!!! tip "Exporta os pixels originais, não o preview"
    O recorte é lido do tamanho **natural** da imagem via canvas. Uma foto de 4000 px
    recortada num preview de 320 px sai com a resolução do original, não com a do
    preview — que é o erro mais comum em cropper caseiro.

    Use `maxSize` pra limitar: uma foto de 12 MP recortada pra um avatar de 96 px são
    megabytes de desperdício.

!!! check "Nunca sai borda vazia"
    A imagem é sempre **clampada pra cobrir o frame**, em pan e em zoom. É o outro
    defeito clássico: arrastar ou dar zoom-out até o frame mostrar fundo, e aí a faixa
    transparente (ou preta) fica assada no arquivo exportado. Aqui é impossível por
    construção — inclusive ao dar zoom-out, quando um offset que era legal deixa de
    ser.

!!! info "Teclado de igual peso"
    A área de recorte é focável. **Setas** movem (com `Shift` movem 4×), **`+`/`−`**
    dão zoom, **`0`** centraliza. Roda do mouse também dá zoom. Um cropper que só
    funciona arrastando exclui quem navega por teclado.

!!! warning "`crop()` devolve `null`, não lança"
    Antes da imagem carregar, ou se o navegador recusar o encode, o retorno é `null`.
    Um handler de submit não precisa de `try/catch` — precisa checar o retorno.

!!! note "`File`/`Blob` viram object URL, e ele é revogado"
    Trocar de foto ou desmontar o componente revoga a URL anterior. Sem isso, cada
    re-escolha de foto vazaria a anterior pelo resto da vida do documento.

## `SignaturePad`

<!-- gallery:capture-media -->
[![SignaturePad · Lightbox · AvatarGroup na gallery](../assets/gallery/capture-media.webp)](../gallery.md)

*Seção `capture-media` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: coletar assinatura de próprio punho — comprovante de entrega, ordem de serviço, termo de aceite. Em campo, no celular, com o dedo.

Canvas com captura por `pointer` (mouse, dedo e caneta pelo mesmo caminho). Os traços são guardados como **listas de pontos** e o canvas é redesenhado a partir delas — é isso que torna o `undo` possível: canvas guarda pixel, não histórico, então remover o último traço significa repintar o resto.

```tsx
import { encodeIdSegment, Button, SignaturePad, type SignaturePadHandle } from "tempest-react-sdk";
import { useRef, useState } from "react";

export function AssinaturaDaEntrega({ entregaId }: { entregaId: string }) {
  const pad = useRef<SignaturePadHandle>(null);
  const [vazio, setVazio] = useState(true);

  async function enviar() {
    const blob = await pad.current?.toBlob("image/png");
    if (!blob) return;
    const form = new FormData();
    form.append("assinatura", blob, `${entregaId}.png`);
    await api.post(`/entregas/${encodeIdSegment(entregaId)}/assinatura`, form);
  }

  return (
    <>
      <SignaturePad
        label="Assinatura do cliente"
        width={360}
        height={180}
        onEmptyChange={setVazio}
      />
      <Button disabled={vazio} onClick={enviar}>Confirmar entrega</Button>
    </>
  );
}
```

| Prop            | Tipo                        | Default       | O que faz                                                     |
| --------------- | --------------------------- | ------------- | ------------------------------------------------------------- |
| `width`         | `number`                    | `400`         | Largura da superfície em px CSS.                              |
| `height`        | `number`                    | `160`         | Altura da superfície em px CSS.                               |
| `penColor`      | `string`                    | cor computada | Cor do traço. O default segue `--tempest-text`.               |
| `penWidth`      | `number`                    | `2`           | Espessura do traço.                                           |
| `disabled`      | `boolean`                   | `false`       | Bloqueia o desenho e esmaece a superfície.                    |
| `label`         | `string`                    | `"Assinatura"` | Nome acessível do canvas (`tempest.signaturePad.label`).     |
| `onBegin`       | `() => void`                | —             | Chamado no início de cada traço.                              |
| `onEnd`         | `(dataUrl: string) => void` | —             | Chamado ao fim de cada traço, com a imagem atual.             |
| `onEmptyChange` | `(isEmpty: boolean) => void`| —             | Chamado quando a vacuidade muda — ligue no botão de submit.    |
| `showActions`   | `boolean`                   | `true`        | Renderiza os botões Desfazer/Limpar.                          |
| `clearLabel`    | `string`                    | `"Limpar"`    | Botão limpar (`tempest.signaturePad.clear`).                  |
| `undoLabel`     | `string`                    | `"Desfazer"`  | Botão desfazer (`tempest.signaturePad.undo`).                 |

**Handle imperativo** (`ref`): `clear()`, `undo()`, `isEmpty()`, `toDataURL(type?, quality?)`, `toBlob(type?, quality?)`.

!!! tip "Suba `toBlob()`, não `toDataURL()`"
    Data URL é base64: ~33% mais bytes, e ainda vira string no meio do seu JSON. `toBlob()` entrega binário pronto pro `FormData`.

!!! info "Nitidez em tela de alta densidade"
    O buffer do canvas é escalado por `devicePixelRatio` e o contexto recebe o `setTransform` correspondente. Sem isso o traço sai borrado no celular — é o defeito clássico de canvas em 1x.

!!! note "A cor do traço segue o tema"
    O default lê a cor **computada** do canvas, que o CSS liga em `--tempest-text`. Assinatura desenhada no tema escuro sai clara; no claro, escura. Passe `penColor` só se precisar de tinta fixa (azul de caneta, por exemplo).

## `PeriodPicker`

Seletor compacto de período por dia civil (`YYYY-MM-DD`) em fuso IANA explícito —
complementar ao [`DateRangePicker`](#daterangepicker) para filtros de painel admin e
relatórios sincronizados com a URL. Reúne `SegmentedControl` com atalhos e dois
`<Input type="date" />` no modo `"custom"` (sem `max` no navegador para preservar erros
por campo vindos da API via `invalidField` / `invalidMessage`).

Também exporta os helpers puros `todayInTimezone`, `addCalendarDays`,
`resolveCalendarPreset`, `formatIsoDateRange` e a constante `CALENDAR_PERIOD_PRESETS`.

```tsx
import { useState } from "react";
import {
    CALENDAR_PERIOD_PRESETS,
    PeriodPicker,
    resolveCalendarPreset,
    todayInTimezone,
    type CalendarPeriodPresetId,
} from "tempest-react-sdk";

export function FiltroPeriodo() {
    const today = todayInTimezone(new Date(), "America/Sao_Paulo");
    const [preset, setPreset] = useState<CalendarPeriodPresetId>("last_7_days");
    const [range, setRange] = useState(() => resolveCalendarPreset("last_7_days", today));

    return (
        <PeriodPicker
            preset={preset}
            start={range.start}
            end={range.end}
            timeZone="America/Sao_Paulo"
            presets={CALENDAR_PERIOD_PRESETS}
            onPreset={(next) => {
                setPreset(next);
                if (next !== "custom") setRange(resolveCalendarPreset(next, today));
            }}
            onCustomChange={setRange}
        />
    );
}
```

## `VariantPicker`

Seletor multi-dimensional de variantes (swatches de cor via `color_hex` e pills para as
demais dimensões). Opções inalcançáveis permanecem visíveis e `disabled` com motivo
acessível, cada dimensão repete o valor escolhido ao lado do nome e trocar uma dimensão
remove automaticamente escolhas incompatíveis nas demais.

Exporta também `ColorSwatch`, `ValuePill`, `useVariantChoice` e os helpers puros
`getDimensions`, `findVariant`, `isReachable`, `isColorAttribute`, `combineValues` e
`combinationKey`.

```tsx
import {
    useVariantChoice,
    VariantPicker,
    type ProductVariant,
    type VariantAttribute,
} from "tempest-react-sdk";

const attributes: VariantAttribute[] = [
    { id: 1, name: "Tom", values: [{ id: 10, label: "Azul-escuro", color_hex: "#1e3a8a" }] },
    { id: 2, name: "Tamanho", values: [{ id: 20, label: "M" }] },
];
const variants: ProductVariant[] = [
    { id: 100, values: [{ attributeId: 1, valueId: 10 }, { attributeId: 2, valueId: 20 }] },
];

export function EscolhaVariante() {
    const state = useVariantChoice({ attributes, variants });
    return (
        <VariantPicker
            dimensions={state.dimensions}
            variants={variants}
            choice={state.choice}
            onToggle={state.toggle}
        />
    );
}
```

## A11y

- Sempre use `label` — screen readers anunciam o campo.
- `error` adiciona `aria-invalid="true"` + descreve via `aria-describedby`.
- `required` propaga atributo `required` nativo + indicador visual `*`.
- `PinInput` cells expõem `aria-label="Dígito N"` individuais.
- `PasswordInput.toggle` usa `aria-pressed` e label `aria-label` localizada.

## Resumo

- Escolha o controle pelo **tipo de dado** — não force um `Input` onde um `Select`, `Switch` ou `PinInput` comunica melhor a intenção.
- Todos os campos compartilham `label` / `helperText` / `error` / `required` / `size` e fazem forward de `ref` → plugam direto em `react-hook-form`.
- `error` substitui `helperText` e adiciona `aria-invalid` automaticamente — não duplique a mensagem.

Páginas relacionadas:

- [Validação de formulários](../forms.md) — `validateForm`, `useZodForm`, máscaras BR, `useViaCEP` e o wrapper `<FormField>`.
- [Layout](./layout.md) — `Form`/`FormSection`/`FormRow`/`FormActions` para estruturar os campos.
- [Ações](./actions.md) — `Button` para o submit do formulário.
- [Status & feedback](./feedback.md) — `Alert`/`Toast` para confirmar sucesso ou erro do envio.
