# Identidade & micro

Componentes de **identidade** representam _quem_ ou _o quê_ na interface: a pessoa por trás de uma conta (`Avatar`), um bloco de conteúdo agrupado e reconhecível (`Card`) e a tipografia semântica de uma tecla de atalho (`Kbd`). São peças pequenas e de alta frequência — aparecem em listas, headers, feeds — então a consistência delas define a "cara" do app.

Use esta página quando precisar **mostrar** uma entidade ou agrupar conteúdo, não quando precisar de uma ação ([actions](./actions.md)) ou de layout puro ([layout](./layout.md)).

## `Avatar`

<!-- gallery:display-media -->
[![Avatar · Image · Carousel na gallery](../assets/gallery/display-media.webp)](../gallery.md)

*Seção `display-media` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: representar visualmente um usuário/entidade em listas, comentários, headers — com foto quando disponível e iniciais coloridas como fallback.

Foto de usuário com fallback automático para iniciais coloridas quando não há `src` ou a imagem falha ao carregar. As iniciais são derivadas de `name` (não de `alt`).

```tsx
import { Avatar } from "tempest-react-sdk";

const user = { name: "Ana Souza", photo: "/avatars/ana.jpg" };

export function Identidades() {
    return (
        <>
            <Avatar src={user.photo} name={user.name} alt={user.name} />
            <Avatar size="lg" status="online" name="Ana" />
            <Avatar name="João da Silva" />
            <Avatar name="João" status="busy" size="sm" />
        </>
    );
}
```

| Prop       | Tipo                                        | Default |
| ---------- | ------------------------------------------- | ------- |
| `src`      | `string \| null`                            | —       |
| `alt`      | `string` (texto alternativo da imagem)      | —       |
| `name`     | `string` (gera as iniciais do fallback)     | `""`    |
| `fallback` | `ReactNode` (substitui as iniciais)         | —       |
| `size`     | `"xs" \| "sm" \| "md" \| "lg" \| "xl"`      | `"md"`  |
| `status`   | `"online" \| "offline" \| "busy"`           | —       |
| `onClick`  | `() => void`                                | —       |

!!! warning "Iniciais vêm de `name`, não de `alt`"
    O fallback de iniciais é calculado a partir de `name`. Se você passar só `alt` (sem `fallback`), o avatar mostra `?` quando a imagem falha ou `src` é `null`. Para um nome composto, ele usa a primeira letra do primeiro e do último termo (`"João da Silva"` → `"JS"`). Quando `fallback` é passado, ele substitui as iniciais (inclusive `?`) mantendo `aria-label={alt ?? name}`.

!!! tip "Sempre forneça `alt` quando houver `src`"
    Quando `src` está setado, `alt` é o texto que leitores de tela anunciam. Descreva a pessoa (o nome), não a mídia — evite `"foto de…"`.

## `Card`

<!-- gallery:feedback -->
[![Badges · Cards · Skeleton na gallery](../assets/gallery/feedback.webp)](../gallery.md)

*Seção `feedback` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: agrupar conteúdo relacionado num bloco com elevação visual — um item de lista, um painel de dashboard, um container para tabela.

Container com slots de header (`title` + `actions`) e `footer`.

```tsx
import { Button, Card, Pagination, Table } from "tempest-react-sdk";

const ITENS = [{ id: "1", produto: "Teclado", quantidade: 2 }];

export function Cards({ navigate }: { navigate: (to: string) => void }) {
    return (
        <>
            <Card title="Pedido #12345" actions={<Button variant="ghost">Editar</Button>}>
                Conteúdo do card.
            </Card>

            <Card elevation="raised" interactive onClick={() => navigate("/pedidos/12345")}>
                Card clicável com efeito de hover.
            </Card>

            <Card
                flush
                footer={<Pagination page={1} totalPages={4} onPageChange={() => {}} />}
            >
                <Table
                    data={ITENS}
                    rowKey={(item) => item.id}
                    columns={[
                        { key: "produto", header: "Produto" },
                        { key: "quantidade", header: "Qtd." },
                    ]}
                />
            </Card>
        </>
    );
}
```

| Prop          | Tipo                                                  | Default     |
| ------------- | ----------------------------------------------------- | ----------- |
| `title`       | `ReactNode`                                           | —           |
| `actions`     | `ReactNode` (slot direito do header, na linha do título) | —        |
| `footer`      | `ReactNode`                                           | —           |
| `elevation`   | `"flat" \| "default" \| "raised" \| "elevated"`       | `"default"` |
| `interactive` | `boolean` (o card vira botão: `role`, Tab, Enter/Espaço) | `false`  |
| `flush`       | `boolean` (zero padding interno — pra hospedar Table) | `false`     |

!!! tip "Use `flush` para hospedar tabelas e listas"
    Cards têm padding interno por padrão. Ao colocar uma `Table` ou lista que já tem suas próprias margens, ative `flush` para o conteúdo encostar nas bordas do card sem padding duplo.

!!! note "Blocos dentro do card ganham espaçamento"
    Dois ou mais filhos em bloco — um `Stat` e uma `Timeline`, um parágrafo e uma
    lista — ficam a `--tempest-space-4` (16 px) um do outro, sem precisar de
    `Stack`. Conteúdo inline (`Olá <strong>Ana</strong>`) continua na mesma linha, e
    o card `flush` não ganha espaçamento. Antes, como todo componente do SDK zera a
    própria margem, os blocos encostavam (#710).

!!! note "`interactive` torna o card inteiro um botão"
    Com `interactive`, o card recebe `role="button"`, `tabIndex={0}` e responde ao
    teclado como um `<button>` nativo: `Enter` aciona no keydown e `Espaço` no keyup
    (sem rolar a página). O acionamento chama `element.click()`, então o seu
    `onClick` recebe o mesmo evento de um clique. `role` ou `tabIndex` passados por
    você prevalecem; tecla vinda de um controle dentro do card não aciona o card; e
    um `onKeyDown`/`onKeyUp` seu que chama `preventDefault()` cancela o
    acionamento. Até a 0.101.0 a doc prometia isso e o componente só aplicava o
    `tabIndex`: o card era focável por Tab, mas não era anunciado como botão nem
    respondia a Enter/Espaço (#772). Não coloque outros clicáveis dentro de um card
    interativo — um botão não pode conter botões.

### Header com ação

O título ocupa a largura livre e quebra o próprio texto; as `actions` ficam na
primeira linha, alinhadas à direita, com o tamanho delas. Só um conjunto de ações
largo demais para deixar ao título o piso de `8rem` desce para baixo dele — ainda
alinhado à direita, quebrando entre si —, em vez de empurrar a página para o lado.

```tsx
import { Button, Card } from "tempest-react-sdk";

export function SecoesDoAnimal() {
    return (
        <>
            <Card title="Ocorrências clínicas (1)" actions={<Button size="sm">Adicionar</Button>}>
                Nenhuma ocorrência aberta.
            </Card>
            <Card
                title="Pesagens e escore de condição corporal (12)"
                actions={<Button size="sm">Adicionar</Button>}
            >
                Última pesagem: 42 kg.
            </Card>
        </>
    );
}
```

Medido na gallery (`examples/gallery`, seção `data-display`) com Playwright no
Chromium, card de 308 px em viewport de 390 px: antes, o título de uma linha
"Ocorrências clínicas (1)" (203 px) já mandava o botão "Adicionar" (86 px) para a
linha de baixo, encostado à **esquerda**. O header também perdia 40 px: o padding do
`.card` somava ao do header, e o divisor parava antes das bordas. Agora o padding
fica só no header, no corpo e no rodapé.

!!! tip "Ajuste o piso do título com `--tempest-card-title-min`"
    O piso de `8rem` é o que decide quando as ações descem. Um app com ações mais
    largas e títulos curtos pode baixá-lo; um com títulos que não podem ficar
    estreitos, subi-lo: `<Card style={{ "--tempest-card-title-min": "12rem" }} …>`.

## `Kbd`

<!-- gallery:inputs-extra -->
[![Inputs avançados (Date · Pin · Slider) na gallery](../assets/gallery/inputs-extra.webp)](../gallery.md)

*Seção `inputs-extra` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: exibir uma tecla ou combinação (atalhos, dicas de command palette) com a aparência de tecla física.

`<kbd>` estilizado para atalhos de teclado.

```tsx
import { Kbd } from "tempest-react-sdk";

export function Atalho() {
    return (
        <>
            <p>
                Aperte <Kbd>Ctrl</Kbd>+<Kbd>K</Kbd> para abrir o command palette.
            </p>
            <Kbd size="lg">⌘</Kbd>
        </>
    );
}
```

| Prop   | Tipo                   | Default |
| ------ | ---------------------- | ------- |
| `size` | `"sm" \| "md" \| "lg"` | `"md"`  |

!!! tip "Um `<Kbd>` por tecla"
    Para combinações, repita o componente em vez de juntar tudo em texto plano: `<Kbd>Ctrl</Kbd>+<Kbd>K</Kbd>`. Cada `<Kbd>` renderiza um elemento `<kbd>` semântico que leitores de tela anunciam individualmente.

## `AvatarGroup`

<!-- gallery:capture-media -->
[![SignaturePad · Lightbox · AvatarGroup na gallery](../assets/gallery/capture-media.webp)](../gallery.md)

*Seção `capture-media` da [gallery](../gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

> **Quando usar**: mostrar várias pessoas num espaço pequeno — participantes de uma reunião, responsáveis por uma tarefa, membros de um time.

Fileira de avatares sobrepostos com chip `+N` no fim.

```tsx
import { useState } from "react";
import { AvatarGroup, Drawer } from "tempest-react-sdk";

export function Participantes() {
    const [aberto, setAberto] = useState(false);

    return (
        <>
            <AvatarGroup
                label="Participantes"
                max={3}
                items={[
                    { name: "Ada Lovelace", src: "/avatars/ada.jpg" },
                    { name: "Grace Hopper" },
                    { name: "Alan Turing" },
                    { name: "Edsger Dijkstra" },
                ]}
                onOverflowClick={() => setAberto(true)}
            />
            <Drawer open={aberto} onClose={() => setAberto(false)}>
                Lista completa de participantes
            </Drawer>
        </>
    );
}
```

| Prop              | Tipo                | Default | O que faz                                                    |
| ----------------- | ------------------- | ------- | ------------------------------------------------------------ |
| `items`           | `AvatarGroupItem[]` | —       | Pessoas do grupo (`{ name, src? }`).                          |
| `max`             | `number`            | `4`     | Quantos avatares antes de colapsar em `+N`.                   |
| `size`            | `AvatarSize`        | `"md"`  | Tamanho aplicado aos avatares **e** ao chip.                  |
| `label`           | `string`            | —       | Nome acessível do grupo.                                      |
| `onOverflowClick` | `() => void`        | —       | Torna o chip `+N` um botão focável (ex.: abrir "ver todos").   |

!!! info "Um grupo, um nome acessível"
    A fileira é um `role="group"` com um nome só, e cada avatar expõe o nome da pessoa. Anunciar sete imagens soltas sem relação entre elas é ruído; o chip `+N` carrega o restante da contagem, então o total nunca fica escondido do leitor de tela.

!!! tip "A sobreposição é ajustável"
    `--tempest-avatar-overlap` controla o quanto cada avatar cobre o anterior — os defaults são proporcionais ao `size`.

## Resumo

| Componente | Use para                                       |
| ---------- | ---------------------------------------------- |
| `Avatar`   | Representar um usuário (foto ou iniciais)      |
| `Card`     | Agrupar conteúdo relacionado num bloco elevado |
| `Kbd`      | Exibir teclas/atalhos de teclado               |

Pontos-chave de acessibilidade:

- `Avatar.alt` descreve o usuário (nome), não a mídia; as iniciais vêm de `name`.
- `Card` com `interactive` aplica `role="button"`, tab stop e teclado (Enter/Espaço) — não aninhe outros clicáveis.
- `Kbd`: repita um por tecla em combinações.

Relacionados: [actions](./actions.md) (`Button` dentro de `Card.actions`) · [data](./data.md) (`Card flush` hospedando `Table`) · [layout](./layout.md) (organizar cards em grid/stack).
