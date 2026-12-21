# Gallery — catálogo visual + funcional

Demo interativo de todos os componentes e features do SDK. Roda como app Vite + React em [`examples/gallery`](https://github.com/mauriciobenjamin700/tempest-react-sdk/blob/main/examples/gallery).

## O que é a gallery?

A gallery é um app Vite + React **real** que consome o SDK exatamente como um app
de produção faria — via `npm install` apontando para `file:../..`. Ela substitui
o Storybook: cada seção monta componentes com props variadas, exercita hooks ao
vivo (SSE, toast, paginação) e serve como banco de provas visual quando você
mexe em estilos ou layout. Se um componente parece certo na gallery, parece certo
nos apps consumidores.

## Como rodar

```bash
# raiz do repo
npm install
npm run build           # gera dist/ do SDK

cd examples/gallery
npm install
npm run dev             # http://127.0.0.1:5173
```

`tempest-react-sdk` é consumido via `file:../..` — qualquer rebuild da raiz aparece na gallery após reload.

!!! tip "Rode `npm run dev` na raiz em paralelo"
    A gallery serve o `dist/` do SDK. Para ver mudanças no SDK na hora, deixe um
    `npm run dev` (vite build --watch) rodando na raiz numa aba e o
    `npm run dev` da gallery em outra — cada rebuild recarrega a página.

!!! note "Valide UI nos dois breakpoints"
    A gallery é o lugar pra conferir responsividade: redimensione para ≤ 430px
    (mobile) e ≥ 1024px (desktop) antes de dar uma mudança visual como pronta.
    Stack/Grid/Modal/Drawer/Table todos têm comportamento responsivo aqui.

## Capturas nas páginas de documentação

Cada seção da gallery tem uma captura versionada em `docs/assets/gallery/`, e é
ela que aparece nas páginas de componente. Dois comandos mantêm isso em dia:

```bash
npm run e2e:build          # build do SDK + da gallery (pré-requisito)
npm run docs:shots         # captura uma imagem por seção
npm run docs:gallery       # coloca as imagens nas páginas .md
```

`docs:shots` sobe o build de produção da gallery, percorre cada
`section.gallery-section[id]` e grava `docs/assets/gallery/<id>.webp`. As seções
em que o tema é o assunto ganham também um `<id>.dark.webp`.

!!! tip "Rodar de novo não suja o diff"
    O arquivo só é escrito quando os bytes mudam. Numa gallery intocada, uma
    segunda execução deixa `git status` limpo — o diff só aparece quando o
    componente mudou de verdade.

!!! note "Por que WebP versionado, e não artefato de build"
    A imagem precisa aparecer **no site MkDocs e no `.md` que o GitHub
    renderiza**. Artefato gerado só na publicação atende o primeiro e deixa o
    segundo com imagem quebrada. WebP corta ~50% dos bytes contra PNG e é
    encodado pelo próprio Chromium do Playwright, sem dependência nova.

`docs:gallery` insere um bloco marcado (`<!-- gallery:<id> -->`) sob o primeiro
componente de cada seção nas páginas de `docs/components/`, nas duas línguas.
Passe `--check` para falhar sem escrever — é o que o guard de docs usa.

## Seções

Cada seção é um arquivo em [`examples/gallery/src/sections/`](https://github.com/mauriciobenjamin700/tempest-react-sdk/tree/main/examples/gallery/src/sections) e cada exemplo é embrulhado pelo wrapper [`<Example>`](https://github.com/mauriciobenjamin700/tempest-react-sdk/blob/main/examples/gallery/src/Example.tsx) (demo + código + botão copiar).

<!-- gallery:sections -->
| # | Seção | Âncora | Grupo |
| --- | --- | --- | --- |
| 1 | Buttons | `#buttons` | Componentes |
| 2 | Layout (AppShell · Page · Container) | `#layout` | Componentes |
| 3 | Footer | `#footer` | Componentes |
| 4 | Navbar · Sidebar · Bottom nav | `#nav-extra` | Componentes |
| 5 | Inputs avançados (Date · Pin · Slider) | `#inputs-extra` | Componentes |
| 6 | Alert · Timeline · BottomSheet | `#feedback-extra` | Componentes |
| 7 | Headless & render-props | `#headless` | Componentes |
| 8 | Form fields | `#form-fields` | Componentes |
| 9 | Checkbox · Radio · Switch | `#form-primitives` | Componentes |
| 10 | Toggle · Rating · Range · Combobox | `#inputs-advanced` | Componentes |
| 11 | Badges · Cards · Skeleton | `#feedback` | Componentes |
| 12 | Stat · Tag · Money · Banner | `#data-display` | Componentes |
| 13 | Avatar · Image · Carousel | `#display-media` | Componentes |
| 14 | Modal & Toast | `#modal` | Componentes |
| 15 | Popover · Dropdown · HoverCard | `#overlays` | Componentes |
| 16 | Accordion · Collapsible · Scroll | `#disclosure` | Componentes |
| 17 | AppBar · Tabs · Tooltip · Drawer | `#navigation` | Componentes |
| 18 | Stepper · Progress · VirtualList | `#advanced` | Componentes |
| 19 | TreeView · Wizard | `#hierarchy-flow` | Componentes |
| 20 | SignaturePad · Lightbox · AvatarGroup | `#capture-media` | Componentes |
| 21 | ImageCropper (recorte) | `#image-cropper` | Componentes |
| 22 | Table & Pagination | `#table` | Componentes |
| 23 | DataTable | `#data-table` | Componentes |
| 24 | VirtualTable (40k linhas) | `#virtual-table` | Componentes |
| 25 | Scheduler (agenda) | `#scheduler` | Componentes |
| 26 | BarList (distribuição ranqueada) | `#bar-list` | Componentes |
| 27 | Sparkline (mini-gráfico inline) | `#sparkline` | Componentes |
| 28 | QRCode | `#qrcode` | Componentes |
| 29 | Chat | `#chat` | Componentes |
| 30 | AIChat | `#aichat` | Componentes |
| 31 | Mesh WebRTC (createPeerMesh) | `#peer-mesh` | Componentes |
| 32 | Cadeia de voz (microfone) | `#voice-chain` | Componentes |
| 33 | VideoPlayer | `#video-player` | Componentes |
| 34 | Áudio (gravação) | `#audio-capture` | Componentes |
| 35 | Captura de dispositivo | `#device-capture` | Componentes |
| 36 | Dashboard (CSS) | `#dashboard-layout` | Componentes |
| 37 | FilterBar & FilterPanel | `#filterbar` | Componentes |
| 38 | Markdown | `#markdown` | Componentes |
| 39 | Masonry | `#masonry` | Componentes |
| 40 | Reveal | `#reveal` | Componentes |
| 41 | Tour | `#tour` | Componentes |
| 42 | Transfer | `#transfer` | Componentes |
| 43 | CodeBlock | `#codeblock` | Componentes |
| 44 | Material (ListTile · FAB · Rail) | `#material` | Componentes |
| 45 | Forms (zod) | `#forms` | Componentes |
| 46 | Telas de autenticação | `#auth-screens` | Componentes |
| 47 | Telas de estado | `#status-pages` | Componentes |
| 48 | BR Forms (CPF/CNPJ/CEP) | `#br-forms` | Componentes |
| 49 | Hooks — estado | `#hooks-state` | Hooks |
| 50 | Hooks — DOM & timing | `#hooks-dom` | Hooks |
| 51 | Network · Clipboard · Share | `#meta` | Hooks |
| 52 | Formatters | `#utils` | Hooks |
| 53 | HTTP client | `#recipe-http` | Receitas |
| 54 | Upload resumível (tus) | `#recipe-resumable-upload` | Receitas |
| 55 | Passkeys (WebAuthn) | `#recipe-passkeys` | Receitas |
| 56 | Data fetching (TanStack Query) | `#recipe-query` | Receitas |
| 57 | Tempo real (WebSocket) | `#recipe-realtime` | Receitas |
| 58 | Geolocalização (mapas & trajetória) | `#geo` | Receitas |
| 59 | Mapa do Brasil (UF + cidades) | `#brazil-map` | Receitas |
| 60 | Pagamentos BR (Pix · boleto · NFe) | `#br-payments` | Receitas |
| 61 | Checkout (Pix e cartão · Mercado Pago) | `#payments-checkout` | Receitas |
| 62 | Auth & Access Control | `#recipe-auth` | Receitas |
| 63 | SSE · Push · Audio | `#integrations` | Receitas |
| 64 | NotificationCenter (inbox) | `#notification-center` | Receitas |
| 65 | PWA: Install · Push | `#pwa` | Receitas |
| 66 | Desempenho: etapas · CPU · bateria | `#perf` | Receitas |
| 67 | Store (Zustand) | `#foundation` | Fundação |
| 68 | Escalas contínuas (heatmap) | `#dataviz-scales` | Fundação |
| 69 | createTheme · presets · tokens de gráfico | `#theme-factory` | Fundação |
| 70 | Ícones por slug (/icons) | `#icons` | Fundação |
| 71 | utilities.css (camada opt-in) | `#utilities-css` | Fundação |
| 72 | Tema + i18n | `#theme-i18n` | Fundação |
<!-- /gallery -->

## Matriz de variantes

### Button

| Prop      | Valores                                      |
| --------- | -------------------------------------------- |
| `variant` | `primary` · `secondary` · `danger` · `ghost` |
| `size`    | `sm` · `md` · `lg`                           |
| Flags     | `loading`, `fullWidth`, `disabled`           |
| Slots     | `leftIcon`, `rightIcon`                      |

### Badge

| `variant` | Uso típico          |
| --------- | ------------------- |
| `neutral` | Tag genérica        |
| `success` | Pago, ativo, online |
| `warning` | Pendente, degradado |
| `danger`  | Falha, bloqueado    |
| `info`    | Em revisão, beta    |

### Modal

| Prop   | Valores                                            |
| ------ | -------------------------------------------------- |
| `size` | `sm` · `md` · `lg` · `xl`                          |
| Flags  | `closeOnBackdrop`, `closeOnEsc`, `hideCloseButton` |
| Slots  | `title`, `children` (body), `footer`               |

### Toast (via `useToast`)

| Método                                                  | Variante |
| ------------------------------------------------------- | -------- |
| `toast.success(text)`                                   | success  |
| `toast.error(text)`                                     | error    |
| `toast.warning(text)`                                   | warning  |
| `toast.info(text)`                                      | info     |
| `toast.show({ title, description, variant, duration })` | custom   |

### Table

| Coluna (`TableColumn<T>`) | Descrição                         |
| ------------------------- | --------------------------------- |
| `key`                     | identificador único               |
| `header`                  | label do cabeçalho                |
| `render(row, i)`          | célula custom; default `row[key]` |
| `align`                   | `left` · `right` · `center`       |
| `width`                   | string ou número                  |

### Spinner / Skeleton

| Spinner `size`     | Skeleton `variant`         |
| ------------------ | -------------------------- |
| `sm` · `md` · `lg` | `rect` · `text` · `circle` |

### Theme modes

| Mode     | Comportamento                                         |
| -------- | ----------------------------------------------------- |
| `light`  | força claro, ignora OS                                |
| `dark`   | força escuro, ignora OS                               |
| `system` | escuta `prefers-color-scheme`, atualiza em tempo real |

## Screenshots

Cada exemplo aparece **lado a lado com o código-fonte** (botão "Copiar"), então a
gallery é também uma referência copia-e-cola. Capturas do app rodando:

<!-- gallery:screenshots -->
Cada seção tem a própria captura ao lado do componente que documenta; os pares abaixo são aqueles em que o tema é o assunto. As 82 imagens são regeneradas por `npm run docs:shots`.

### Buttons

![Buttons — claro](assets/gallery/buttons.webp)

![Buttons — escuro](assets/gallery/buttons.dark.webp)

### Badges · Cards · Skeleton

![Badges · Cards · Skeleton — claro](assets/gallery/feedback.webp)

![Badges · Cards · Skeleton — escuro](assets/gallery/feedback.dark.webp)

### Stat · Tag · Money · Banner

![Stat · Tag · Money · Banner — claro](assets/gallery/data-display.webp)

![Stat · Tag · Money · Banner — escuro](assets/gallery/data-display.dark.webp)

### Popover · Dropdown · HoverCard

![Popover · Dropdown · HoverCard — claro](assets/gallery/overlays.webp)

![Popover · Dropdown · HoverCard — escuro](assets/gallery/overlays.dark.webp)

### DataTable

![DataTable — claro](assets/gallery/data-table.webp)

![DataTable — escuro](assets/gallery/data-table.dark.webp)

### Dashboard (CSS)

![Dashboard (CSS) — claro](assets/gallery/dashboard-layout.webp)

![Dashboard (CSS) — escuro](assets/gallery/dashboard-layout.dark.webp)

### CodeBlock

![CodeBlock — claro](assets/gallery/codeblock.webp)

![CodeBlock — escuro](assets/gallery/codeblock.dark.webp)

### Store (Zustand)

![Store (Zustand) — claro](assets/gallery/foundation.webp)

![Store (Zustand) — escuro](assets/gallery/foundation.dark.webp)

### createTheme · presets · tokens de gráfico

![createTheme · presets · tokens de gráfico — claro](assets/gallery/theme-factory.webp)

![createTheme · presets · tokens de gráfico — escuro](assets/gallery/theme-factory.dark.webp)

### Tema + i18n

![Tema + i18n — claro](assets/gallery/theme-i18n.webp)

![Tema + i18n — escuro](assets/gallery/theme-i18n.dark.webp)
<!-- /gallery -->

## Resumo

- A gallery é um app Vite + React real que consome o SDK via `file:../..` — faz
  o papel de Storybook.
- Rode com `npm run build` na raiz, depois `npm run dev` em `examples/gallery`
  (porta `5173`).
- 72 seções cobrem componentes, overlays, mídia/imagens, inputs avançados,
  DataTable, store, tema/i18n, integrações ao vivo, PWA e utils — cada exemplo
  com código copia-e-cola ao lado. A tabela acima sai do registry, então não
  envelhece.
- Cada seção tem uma captura versionada em `docs/assets/gallery/`, regenerada
  por `npm run docs:shots` e colocada nas páginas por `npm run docs:gallery`.
- Use-a pra validar UI nos breakpoints mobile e desktop antes de fechar uma
  mudança visual.

## Veja também

- [README do app gallery](https://github.com/mauriciobenjamin700/tempest-react-sdk/blob/main/examples/gallery/README.md)
- [Arquitetura](./architecture.md)
- [Componentes](./components.md)
