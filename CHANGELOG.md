# Changelog

Todas as mudanças notáveis seguirão [Keep a Changelog](https://keepachangelog.com/) + [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Corrigido

- **O app gerado pelo `create-tempest-app` reprovava nas próprias ferramentas (#771).** Medido
  sobre a 0.101.0 com `npm install` real em cada scaffold: com `--pwa`, `npm run lint` dava 4
  erros de `simple-import-sort` (`src/main.tsx`, `src/pages/Dashboard.tsx`, `src/pwa.tsx`,
  `vite.sw.config.ts` — o ESLint do repo ignora `template-pwa/`, então nada os ordenava); e
  `npx prettier --check .` reprovava 12 arquivos no app base e 18 no PWA, porque o
  `.prettierrc.json` gerado dizia `tabWidth: 2` sobre arquivos escritos com 4 espaços. O
  `.prettierrc.json` passa a 4 espaços (2 em `*.md`/`*.json`, como o do repo), os imports do
  overlay PWA foram ordenados e dois arquivos que estouravam `printWidth` reformatados. Depois:
  0 erro de lint e `All matched files use Prettier code style!` nos dois modos, e `npm run build`
  verde. O template ganha o script `format:check`, e `test/scaffold-lint.test.ts` roda ESLint
  (`--max-warnings 0`) e `prettier --check .` sobre um scaffold novo, com e sem `--pwa`.
- **O merge do scaffold trocava as `devDependencies` do projeto sem avisar (#786).** Em
  `create-tempest-app .` a faixa do template vence a do projeto em `devDependencies` (a config
  gerada é escrita para ESLint 10, o piso do `typescript-eslint` e TypeScript `~6.0`), e o
  `docs/scaffold.md` dizia que "os scripts/deps que já estavam lá são mantidos". A CLI agora
  lista cada faixa substituída (`· typescript: ^5.4.0 → ~6.0.3`), e a regra está documentada.
- **`lucide-react` não declarado no template quebrava as receitas no pnpm (#787).** As receitas
  `admin-crud`, `live-trip`, `field-app-offline` e `example-management-app` importam
  `lucide-react` do código do app; num scaffold da 0.101.0 instalado com `npx pnpm@9 install`, o
  `tsc` reprova com `TS2307: Cannot find module 'lucide-react'`. O template passa a declarar
  `"lucide-react": "^1.77.0"`, a faixa do SDK (mantida em dia pelo teste de faixas): no pnpm o
  `tsc` passa e `pnpm why lucide-react` mostra uma cópia (1.88.0); no npm, `npm ls lucide-react`
  mostra a cópia do SDK como `deduped`. A decisão de `docs/icons.md` ("não instale
  `lucide-react`") foi revista: a regra que importa é **uma cópia, na faixa do SDK**, e o
  `tempest doctor` já tratava a faixa igual como `info`.
- **Receitas escreviam o guard como arrow anônima chamando hook (#788).** `auth-flow` e
  `app-from-scratch` usavam `guard: () => useAuth.use.isAuthenticated()`. A causa da issue
  estava errada: o `rules-of-hooks` **vê** hook dentro da arrow (`() => useSession()` reprova
  com `called in function "guard"`); o que ele não reconhece é o seletor da store, cujo callee
  é `isAuthenticated`. A receita passava no lint por acaso e reprovaria no primeiro `useCan()`.
  As receitas usam agora `guard: function useSignedIn() { … }`, como o template, e um guard em
  `test/scaffold-template.test.ts` reprova qualquer exemplo da doc com arrow chamando hook.
- **`computeImageLuminance`, `isLuminanceAcceptable`, `LowLuminanceError`,
  `LUMINANCE_SAMPLE_MAX_EDGE` e `useLiveLuminance` saem na raiz (#790).** Eles só existiam no
  `/vision`. A issue dizia que importá-los de lá exige o `onnxruntime-web`; medido, isso valia até a
  0.100.0 e **já não vale na 0.101.0**, porque o re-vendor lazy do ORT (#864) tirou o import
  estático. Num consumidor limpo sem o peer (npm 11, `import { computeImageLuminance, …,
useLiveLuminance } from "tempest-react-sdk/vision"`): com o tarball publicado da 0.100.0, o
  esbuild (`--bundle --splitting --minify --loader:.css=empty`) sai 1 com 6 linhas citando
  `onnxruntime-web`, o `vite build` 8 passa com 4 avisos e o Node cru com
  `--import tempest-react-sdk/node-css-loader` falha; com o tarball da `main` em `e5662d4e`, os três
  passam, e o webpack 5 também. O que continuava faltando era a garantia: o `/vision` só não alcança
  o ORT enquanto o runtime vendorizado mantiver o `import()` dinâmico, e nenhum guard afirma isso
  para ele. Os módulos mudaram de `src/vision/` para `src/capture/` (código do SDK, que nunca existiu
  no upstream) e saem na raiz, que o `scripts/check-dist-guards.mjs` já reprova se alcançar qualquer
  importador de `onnxruntime-web`. O `/vision` reexporta **os mesmos bindings**, então quem importa
  dele não muda nada. Com o tarball deste branch, o import pela raiz passa no esbuild, no `vite
build` e no Node cru sem o peer; o `smoke-imports.mjs` do tarball passa a exigir
  `computeImageLuminance` e `useLiveLuminance` na raiz.
- **`src/vision/public.ts` e `luminance.ts` não dizem mais "Do not hand-edit" (#791).** O banner
  `@generated` não foi escrito à mão: o `scripts/vendor-vision.mjs` carimbava todo arquivo de
  `src/vision` que não fosse teste nem `use-*`, inclusive os que o upstream não tem — e o `tempest
doctor` pula arquivo com esse banner, então os dois saíam da análise. O script agora carimba só
  os arquivos que ele mesmo copiou do upstream; o `public.ts` perdeu o banner e diz na docstring
  que é do SDK. Novo `test/vision-ownership.test.ts` reprova o banner de volta nos arquivos do SDK
  e em qualquer arquivo fora de `src/vision`.
- **Os `@example` do JSDoc em `src/` passam a compilar, e um guard os mantém assim (#874).**
  São os exemplos que o editor mostra no hover e que vão no `.d.ts` publicado; nenhum guard os
  compilava. Medido com `npx vitest run test/jsdoc-examples.test.ts` em 06/12/2026: **472
  exemplos em 331 arquivos** (`src/vision/` fora, vendorizado; o `grep` da issue conta
  linhas e pega também dois e-mails `@example.com` — hoje dá 474 = 472 tags + 2). 26 não parseavam como escritos; com JSX irmão
  embrulhado num fragmento, 461 parseavam e 15 deles tinham 17 erros de tipo. Corrigidos: o
  `deepMerge` (abaixo), `BarChart` sem
  `index`/`categories` (`useChartColors`), `Icon` sem `name` (`VisuallyHidden`), marcador do
  `LiveRouteMap` sem `latitude`/`longitude`, `describeApiError` com um argumento, `storage.get`
  sem fallback (`Tour`), `installPrecache([...urls])` que não existe (`ortAssetUrls` agora mostra
  `tempestPwaManifest({ additionalUrls })`), `onMessage` do `useEventStream` lendo `event.type`
  em vez de `data.type` (`usePcmPlayer`), e exemplos cujo nome do leitor colidia com um export
  ou global (`LoginForm`, `pixPayload`, `data`, `open`, `status`, `screen`, `origin`). Seis
  exemplos tinham o parágrafo de descrição **dentro** do `@example` (no hover ele aparecia como
  parte do código) e passaram para antes da tag; `catch` sem `try`, `{...}`/`...` e um `<div>`
  aberto foram completados. Ficam 2 fragmentos, ambos o valor de uma única propriedade, numa
  lista explícita que só encolhe. O guard novo é `test/jsdoc-examples.test.ts` (~10–25 s de
  compilação); a maquinaria do `docs-guard` (entries, filtro de fragmento, `linkPageBlocks`,
  `CompilerHost`) foi para `test/example-compiler.ts`, compartilhada pelos dois.
- **`deepMerge` não aceitava o merge aninhado que ele existe para fazer (#874).** O `source` era
  `Partial<T>`, opcional só no primeiro nível: `deepMerge(base, { nested: { y: 20 } })` sobre um
  `nested: { x: number; y: number }` reprovava no `tsc` (TS2741), e a doc de utilitários repetia
  `x: 1` só para compilar. O `source` passa a ser o novo tipo `DeepPartial<T>` (exportado da raiz):
  toda chave opcional em todo nível de objeto plano, arrays inteiros — como o runtime, que
  substitui array em vez de fundir. Só alarga o parâmetro: toda chamada que compilava continua
  compilando.

### Alterado

- **Mais textos padrão dos componentes passam pelo i18n, com tabela embutida em pt-BR e en**
  (#746). Inventário medido sobre a `main` em `e5662d4` com dois varredores de AST
  (`TS_PATH=node_modules/typescript node inventory.cjs <repo> src/components` e `single.cjs`, no
  corpo do PR): **131 literais de texto padrão fixos em pt-BR em 36 pastas de componente**, fora
  as 91 frases que 13 pastas de componente já tinham em pt-BR **e** en atrás de uma prop `locale` que
  ignorava o `I18nProvider`. Este PR leva 44 desses literais para chaves `tempest.*` (49 chaves
  novas, `TEMPEST_MESSAGES` vai de 25 para 74) em `Table`, `VirtualTable`, `DataTable` (busca,
  ordenação, seleção, coluna de ações e a edição inline — `editLabels` continua vencendo por
  entrada), `Command`, `Combobox`, `MultiSelect`, `Dropzone`, `FileUpload`, `ChipInput`,
  `PasswordInput`, `StepperInput`, o botão fechar do toast, `NotificationCenter`,
  `OfflineIndicator`, `UpdatePrompt`, `SyncStatusBadge`, a alça do `BottomSheet` e os landmarks
  do `Scheduler`. Mesma regra de antes: prop explícita vence; depois o catálogo do app; depois a
  tabela embutida em inglês para `en`/`en-*`; e pt-BR nos outros casos e sem provider — o que
  todo app já via. Restam 87 literais em 18 pastas (auth, instalação PWA, `StorageUsage`,
  `Kanban`, `TimePicker`, `RangeSlider` e outros) e ~62 padrões fixos em **inglês** em 7
  componentes (`Calendar`, `DateRangePicker`, `Carousel`, `Lightbox`, `SignaturePad`, `Wizard`,
  `AvatarGroup`), listados no #878.
- **A prop `locale` dos componentes com tabela própria passa a seguir o `I18nProvider` quando é
  omitida** (#746). `Chat`, `ChatComposer`, `AIChat`, `AIChatComposer`, `AIChatTurn`,
  `FilterBar`, `FilterPanel`, `Transfer`, `Tour`, `VideoPlayer`, `AudioPlayer`, `AudioRecorder`,
  `BarcodeScanner`, `NotificationCenter`, `CopyButton`, `CodeBlock` e `Markdown`: com provider em
  `en`/`en-*` falam inglês sem `locale="en"`; com qualquer outro locale, pt-BR. Sem provider, nada
  muda (pt-BR; `CopyButton` continua em inglês, o padrão que sempre teve). Um app que monta
  `I18nProvider` em pt-BR passa a ver "Copiar" no `CopyButton` e no `CodeBlock` em vez de
  "Copy". O `Scheduler` usa o locale do provider no `Intl` quando `locale` é omitido.
- **O contexto do i18n mora num módulo próprio (`src/i18n/i18n-context.ts`)**, separado do
  `I18nProvider`: o componente que lê o texto padrão não arrasta o `createI18n` para a própria
  fatia — só quem monta o provider paga por ele. `useOptionalI18n` e `I18nContextValue` continuam
  exportados da raiz como antes.

### Budgets

- **Budgets remedidos sobre a soma com a `main` ao mergear #883** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM, minified bytes` 659 786 B (teto 659.1 kB → 659.9 kB); `ceiling: full barrel CJS, minified bytes` 798 029 B (teto 797.3 kB → 798.1 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #879** (`npm run build && npx size-limit --json`): `slice: offline + PWA surface` 7 097 B (teto 6.75 kB → 7.2 kB); `ceiling: full barrel ESM, minified bytes` 642 233 B (teto 636 kB → 642.3 kB); `ceiling: full barrel CJS, minified bytes` 776 798 B (teto 768 kB → 776.9 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #871** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM, minified bytes` 635 933 B (teto 631.8 kB → 636 kB); `ceiling: full barrel CJS, minified bytes` 767 916 B (teto 762.8 kB → 768 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #877** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 188 235 B (teto 188.2 kB → 188.3 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #875** (`npm run build && npx size-limit --json`): `slice: offline + PWA surface` 6 600 B (teto 6.55 kB → 6.7 kB); `ceiling: full barrel ESM` 188 141 B (teto 188.1 kB → 188.2 kB); `ceiling: full barrel CJS` 222 783 B (teto 222.7 kB → 222.9 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #873** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 188 027 B (teto 188 kB → 188.1 kB); `ceiling: full barrel CJS` 222 627 B (teto 222.5 kB → 222.7 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #872** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 187 862 B (teto 187.4 kB → 188 kB); `ceiling: full barrel CJS` 222 358 B (teto 222 kB → 222.5 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram. `styles.css` 34 167 B (teto 34.1 kB → 34.2 kB): o #870 (`Card`, +118 B) e o #872 (`Tabs`/`Dropzone`, +54 B) cresceram o mesmo arquivo, e cada um cabia sozinho no teto.
- **Budgets remedidos sobre a soma com a `main` ao mergear #870** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 187 318 B (teto 187.3 kB → 187.4 kB); `ceiling: full barrel CJS` 221 912 B (teto 221.9 kB → 222 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **#790, medido com `npm run build && npx size-limit --json` sobre a `main` em `e5662d4e` e
  sobre este branch**, em bytes brotli: `ceiling: full barrel ESM` 186 697 → 187 243 (teto 186,8 →
  187,3 kB) e `ceiling: full barrel CJS` 221 170 → 221 853 (teto 221,3 → 221,9 kB), pelos cinco
  exports novos na raiz e seus tipos; `slice: AIChat` 11 384 → 11 410 (teto 11,4 → 11,45 KB) sem
  código novo na fatia — a ordem dos módulos no barrel mudou e o minificador renomeou diferente,
  como no #721. `slice: device capture` 5 741 → 5 740 (dentro).

### Adicionado

- **`ConfirmDialog` ganha `hideCancel`: o aviso informativo, com um botão só (#828).** Quando
  não há escolha — "este medicamento está em uso e não pode ser excluído" —, o rodapé mostra só
  o botão de confirmar (`confirmLabel="Entendi"`), e é ele que recebe o foco ao abrir. `Esc`,
  backdrop e × continuam chamando `onCancel`. O foco é a parte que a issue não via: o focus trap
  do `Modal` põe o foco no primeiro tab stop, que é o × do header, então tirar o Cancelar não
  bastava — o `Entendi` ganha `autoFocus`, que o trap respeita. O diálogo de dois botões não
  muda: continua abrindo no ×, para um `Enter` distraído não confirmar uma exclusão. Validado no
  Chromium (Playwright, gallery seção `modal`, 390 px e 1280 px, claro e escuro): 1 botão no
  rodapé, foco em "Entendi", e `Esc`, backdrop e `Enter` fecham. O `confirm()` do `useModals()`
  aceita o mesmo `hideCancel` em `ConfirmModalOptions` e o repassa ao `ConfirmDialog`.

### Corrigido

- **`Card` com `interactive` agora é o botão que a doc prometia (#772).** A doc dizia
  `role="button"` e Enter/Espaço; o componente só aplicava o `tabIndex`. Agora: `role="button"`,
  `Enter` aciona no keydown e `Espaço` no keyup (com o keydown prevenido, a página não rola),
  pelo `element.click()` — o `onClick` recebe o mesmo evento de um clique. `role`/`tabIndex`
  explícitos prevalecem, tecla de um controle aninhado não aciona o card, e `preventDefault()`
  num `onKeyDown`/`onKeyUp` do consumidor cancela. Validado no Chromium: Enter + Espaço = 2
  acionamentos, `scrollY` igual antes e depois do Espaço.
- **`Card`: a ação do header fica na linha do título (#829) — e o header tinha 40 px a menos.**
  Medido na gallery (seção `data-display`, Playwright/Chromium, viewport de 390 px, card de
  308 px): antes, o título **de uma linha** "Ocorrências clínicas (1)" (203 px de largura
  intrínseca) já mandava "Adicionar" (86 px) para baixo, e encostado à **esquerda** (o
  `space-between` com um item só na linha); a 1280 px também. A issue falava de título "um pouco
  mais longo"; o defeito era maior: (1) o `.card` tinha padding próprio além do `.header`/`.body`
  — desde a 0.1.0 —, então o header de um card de 308 px media 266 px e o divisor parava antes
  das bordas; (2) o título entrava na quebra com a largura de uma linha inteira. Agora o padding
  mora só em `.padded`, `.header`, `.body` e `.footer` (header de 306 px no mesmo card), o título
  tem `flex-basis: 0` com piso de `8rem` (`--tempest-card-title-min`) e quebra o próprio texto,
  e as ações vão num `<div>` próprio, alinhadas à direita e ao topo. Em 360, 390 e 1280 px, nos
  dois temas: ação na primeira linha (topo da ação = topo do título) nos cards de uma ação, 20 px
  da borda direita, sem overflow horizontal; três ações (342 px) continuam descendo para baixo do
  título, agora alinhadas à direita e juntas. **Mudança visível:** todo `Card` com `title` ou
  `actions` perde o recuo duplo de 20 px por lado, e o divisor do header encosta nas bordas.

### Budgets

- **#829/#772/#828, medido com `npm run build && npx size-limit --json` sobre a `main` em
  `e5662d4` e sobre este branch**, bytes brotli: `ceiling: full barrel ESM` 186 697 → 186 968
  (+271 B, teto 186,8 → 187,1 kB); `ceiling: full barrel CJS` 221 170 → 221 360 (+190 B, teto
  221,3 → 221,5 kB). Os bytes são o teclado do `Card` e o `hideCancel`; `styles: a typical app`
  9 668 → 9 759 (+91 B, o `.heading`/`.actions` do `Card`), dentro do teto. Nenhuma outra fatia
  variou mais que 20 B.
- **`Tabs` mantém a aba ativa visível quando a lista transborda (#819).** A aba ativa entra na
  área visível da lista na montagem e sempre que o id ativo muda (inclusive por `activeId`
  externo), ajustando só o `scrollLeft` da lista — a página não rola. A issue supunha que a
  lista já rolava por dentro; medido na gallery em Chrome a 390 px, com as cinco abas da issue
  num pai `display: grid`, a raiz do `Tabs` esticava para 522 px numa célula de 308 px, a lista
  tinha `scrollWidth − clientWidth = 0` e "Medicamentos" ficava inteira fora da tela (borda
  direita em x = 563), cortada por um ancestral. A raiz ganhou `min-width: 0`: agora a lista
  tem 308 px, rola 214 px e monta com `scrollLeft = 214` e a aba ativa inteira. O primeiro
  exemplo de `Tabs` da gallery, de três abas, também era cortado a 390 px e passa a rolar.
  O fade das bordas, que antes ficava sempre ligado (inclusive em lista que cabe, apagando 4 px
  do sublinhado da primeira aba), agora aparece só do lado que esconde abas
  (`data-overflow-start` / `data-overflow-end`). Medição: script Playwright contra a gallery
  (`npx vite --port <porta>` em `examples/gallery`), lendo `scrollWidth`, `clientWidth`,
  `scrollLeft` e o retângulo da aba ativa; o script está no corpo do PR.
- **`Dropzone` aplica `accept` em todo arquivo (#789).** Antes só `maxSize` era conferido: um PDF
  solto numa área `accept="image/*"` chegava em `onDrop` — e escolhido pela opção "Todos os
  arquivos" do seletor também, caminho que a issue não citava. Agora o arquivo fora do tipo vai
  para `onReject` e nunca para `onDrop`. `onReject` ganhou um segundo argumento,
  `rejections: DropzoneRejection[]` (`{ file, reason: "type" | "size" }`), para o app distinguir
  tipo errado de tamanho; o primeiro argumento não mudou. Tipo novo exportado:
  `DropzoneRejection`.
- **A regra de `accept` do `FileUpload` não aceita mais todo arquivo sem MIME quando a lista
  termina em vírgula.** `accept="image/*,"` gerava um token vazio que casava com
  `file.type === ""` — um `.bin` passava num seletor só de imagens. A regra saiu para
  `src/utils/file-accept.ts`, interna, e é a mesma no `Dropzone` e no `FileUpload`.
- **`Combobox` e `MultiSelect` buscam sem diferenciar acentos (#773).** A busca padrão passa pelo
  `foldText` interno do #764, como `Command`, `DataTable` e `useClientFilter`: "sao" acha
  "São Paulo", "joao" acha "João", "Pará" acha "Para de Minas". Medido antes, com Testing Library:
  "sao", "joao" e "acao" devolviam zero opções nos dois componentes. O exemplo do `Combobox` na
  doc passava um `filter` com `toLowerCase` — o mesmo defeito —, e saiu.
- **Doc do `Tabs`**: a tabela listava um prop `defaultValue` que não existe, e a seção de A11y
  dizia que as setas ←→ trocam de aba, o que o componente não faz.

### Budgets

- **#819/#789/#773, medido com `npm run build && npx size-limit --json` sobre a `main` em
  `e5662d4` e sobre este branch**, bytes brotli: `ceiling: full barrel ESM` 186 697 → 187 128
  (+431 B, teto 186,8 → 187,3 kB); `ceiling: full barrel CJS` 221 170 → 221 641 (+471 B, teto
  221,3 → 221,8 kB). Os bytes são a rolagem e as bordas do `Tabs` e a regra de `accept` no
  `Dropzone`. `styles.css` 33 995 → 34 049 (+54 B, teto 34,1 kB mantido); nenhuma fatia
  variou mais que 78 B.

### Alterado

- **`OfflineStore` com `ownerField` falha fechado com owner ausente (#780) — quebra de
  comportamento.** `list`, `listBy`, `count`, `clear` e `updateMany` com `owner`
  `undefined`/`null`/`""` operavam sobre **todos** os donos: num tablet compartilhado,
  `list(session?.userId)` com ninguém logado lia os registros de todos os técnicos e
  `clear(session?.userId)` no logout apagava o trabalho não sincronizado de todos.
  Reproduzido na `main` (0.101.0) com dois donos, um registro cada: `list(undefined)` → 2,
  `count(undefined)` → 2, `list("")` → 2, e `clear(undefined)` zerou os dois. Agora esses
  métodos (e os novos `countBy`/`clearBy`) rejeitam com `TypeError` nomeando o método e o
  `ownerField`; nada é lido nem escrito. Store sem `ownerField` não muda. `get`, `update`,
  `delete` (por chave) e `put`/`bulkPut` sem `owner` (gravam o dono que o registro traz)
  também não mudam.
  **Migração:** onde o app queria de fato todos os donos, troque `undefined` por
  `ALL_OWNERS` — `store.clear()` → `store.clear(ALL_OWNERS)`, `store.list(undefined, opts)` →
  `store.list(ALL_OWNERS, opts)`, `store.updateMany(undefined, x)` →
  `store.updateMany(ALL_OWNERS, x)`. Onde o owner vinha de uma sessão que pode estar vazia,
  trate o deslogado antes da chamada (`if (!userId) return []`).
- **`SyncState.pending`, `pendingCount()` e `listPending()` passam a ser de quem está logado
  (#770).** Com `getPrincipal`, contavam e listavam a outbox inteira: com
  `foreignEntries: "hold"`, o `<SyncStatusBadge>` da Ana mostrava para sempre as 3 entradas
  seguradas do Carlos (reproduzido na 0.101.0: Carlos enfileira 3, Ana entra e sincroniza
  duas vezes → `getState().pending` 3, `pendingCount()` 3; agora 0 e 0, com `held` 3). As
  entradas que a sessão atual não entrega — de outro principal, ou feitas deslogado quando
  alguém está logado — contam no novo **`SyncState.held`** (também em `useOfflineSync` e
  `useSyncStatus`); `pending + held` é o tamanho da fila. `listPending()` deixa de fora o
  payload de outra pessoa. Sem `getPrincipal` nada muda (`held` sempre 0). `pendingBytes`
  continua somando a fila inteira: mede o aparelho, não a sessão.
  **Migração:** quem lia `pending` como tamanho total da fila soma `pending + held`. Quem
  monta `SyncState` à mão (mock de teste) precisa do campo `held`.

### Adicionado

- **`ALL_OWNERS` e o tipo `OwnerScope`** em `tempest-react-sdk` (e `/offline`): o owner que
  alcança todos os donos de um store com `ownerField`, escrito de propósito.
- **`OfflineStore.countBy(índice, valor, owner)` e `clearBy(índice, valor, owner)` (#781).**
  Contam e apagam pelo índice com a mesma regra de dono do `listBy` — o
  `raw.where(índice).equals(valor)` usava o índice mas perdia o dono. `clearBy` devolve
  quantos apagou e rejeita com `StorageFullError` como as outras escritas.

### Budgets

- **#780/#781/#770, medido com `npm run build && npx size-limit --json` sobre a `main` em
  `e5662d4` e sobre este branch**, bytes brotli: `slice: offline + PWA surface` 6 235 → 6 509
  (+274 B, teto 6,3 → 6,55 kB) — o `scopeOf` fail-closed, `countBy`/`clearBy` e a divisão
  `pending`/`held`; `ceiling: full barrel ESM` 186 697 → 187 026 (+329 B, teto 186,8 →
  187,1 kB); `ceiling: full barrel CJS` 221 170 → 221 539 (+369 B, teto 221,3 → 221,6 kB).
  `slice: AIChat` 11 384 → 11 465 (+81 B, teto 11,4 → 11,5 kB) sem importar nada do offline:
  o bundle do esbuild das duas árvores (`esbuild --bundle --minify` sobre `{ AIChat }`) só
  difere nos nomes minificados (`Me` → `Oe`), ruído de mangling que a fatia, a 16 B do teto,
  não absorvia. As outras fatias variaram de −3 a +32 B.

### Adicionado

- **`activateWaiting` em `registerServiceWorker` (e `useServiceWorkerUpdate`), #861.** Com
  `autoUpdate`, decide quando o worker em espera recebe `SKIP_WAITING`: consultado quando o worker
  é encontrado em espera, depois de cada poll e a cada `visibilitychange`, até responder `true`. O
  `autoUpdate` só recarrega no `controllerchange`, então um worker com
  `installPrecache({ skipWaiting: false })` ficava em `waiting` até toda janela fechar. Medido no
  Chromium 159 com poll de 1 s: depois de 5 polls a página seguia no worker antigo; com
  `activateWaiting: () => true`, o worker novo assumiu e a página recarregou nele.

### Corrigido

- **`installBackgroundSync` enfileirava upload tus (#783).** Toda requisição com `Tus-Resumable`
  passa direto para a rede, com ou sem `match`. Antes, um chunk de 5 MiB que falhava as 5
  tentativas offline gravava 6 entradas e 26 214 400 bytes no IndexedDB; no replay, os 5 `PATCH`
  davam `409` (o cliente já tinha retomado pelo `HEAD`) e o `POST` abria um segundo upload (medido
  com fake-indexeddb sobre o handler real).
- **`registerServiceWorker` relê `registration.waiting` depois de cada poll do `autoUpdate` e
  acompanha o worker que ainda está `installing` quando o `register()` resolve (#861).** A issue
  atribuía o deploy preso a essa janela; no Chromium 159 ela não abriu — o `register()` entra na
  fila atrás da atualização em curso e resolve com o worker já em `waiting`, com instalação de 3 s
  e `register()` atrasado de 0 a 3,5 s. A causa medida foi o `autoUpdate` sem ativação (acima). As
  duas leituras ficam porque a especificação não garante a fila em todo motor.
- **Exemplo de `onUpdate` em Web Push recarregava logo depois do `skipWaiting`.** O
  `skipWaiting` só envia uma mensagem; o exemplo agora recarrega no `controllerchange`. No
  Chromium 159 o reload imediato caiu no worker novo em 10 de 10 tentativas, mas é uma corrida
  com a entrega da mensagem, não uma garantia.

### Budgets

- **#861/#783, medido com `npm run build && npx size-limit --json` sobre a `main` em `e5662d4`
  e sobre este branch**, bytes brotli: `slice: offline + PWA surface` 6 235 → 6 345 (+110 B,
  teto 6,3 → 6,4 kB); `ceiling: full barrel ESM` 186 697 → 186 997 (+300 B, teto 186,8 →
  187,1 kB). Os bytes são o `activateWaiting` e as releituras do worker em espera; o
  `full barrel CJS` variou +35 B, dentro do teto.
- **`/charts`: eixo, grid, tooltip e legenda seguem o tema (#766).** Os gráficos deixavam o
  recharts desenhar com os cinzas dele (`#666` no texto do eixo, `#ccc` no grid, tooltip branco) e
  com o texto da legenda e do tooltip na cor da série. Medido no Chromium headless, gallery
  buildada, seção `#ex-chart-labels-axis`, transições desligadas, 1280 e 390 px
  (`node measure.mjs <url> <largura>`, script no PR):

  | Peça                               | Claro antes → depois | Escuro antes → depois |
  | ---------------------------------- | -------------------- | --------------------- |
  | texto do eixo sobre `--tempest-bg` | 5,74 → 4,97          | **3,38** → 5,19       |
  | linha do grid                      | 1,61 → 1,24          | 12,10 → 1,50          |
  | rótulo do tooltip                  | 17,75 → 16,85        | **1,11** → 16,14      |
  | linha do tooltip (série 2)         | **3,30** → 16,85     | **1,74** → 16,14      |
  | texto da legenda (série 2)         | **3,30** → 7,69      | 11,15 → 9,11          |

  O tooltip passa a usar `--tempest-surface`/`--tempest-border`/`--tempest-text`, e o texto da
  legenda `--tempest-text-muted` — o ícone da legenda continua na cor da série.

- **Os tokens `--tempest-chart-axis` / `--tempest-chart-grid` do tema escuro estavam errados.** A
  rampa de cinza não vira no escuro, então o `gray-600` do eixo dava **2,53:1** sobre o fundo
  escuro (pior que o `#666` que de fato aparecia) e o `gray-300` acendia o grid a 13,18:1. Os dois
  temas agora apontam para `--tempest-text-subtle` e `--tempest-border` — no claro, o mesmo valor
  de antes. `src/styles/contrast.test.ts` passa a fixar o eixo sobre `bg` e `surface`.

### Adicionado

- **`useChartChrome()` e `CHART_TOOLTIP_STYLES` em `tempest-react-sdk/charts`**, as mesmas peças
  que os gráficos usam, para quem monta um gráfico recharts à mão. `useChartChrome` re-resolve na
  troca de tema, como `useChartColors`; o tipo `ChartChrome` acompanha.

### Budgets

- **#766, medido com `npm run build && npx size-limit --json` sobre a `main` em `e5662d4` e sobre
  este branch**, bytes brotli: `ceiling: full barrel ESM` 186 697 → 187 045 (+348 B, teto 186,8 →
  187,1 kB); `ceiling: full barrel CJS` 221 170 → 221 649 (+479 B, teto 221,3 → 221,7 kB). O barrel
  só alcança `/charts` pelo `useChartColors` do `BarList`, que passou a usar o `useThemeResolved`
  compartilhado (`slice: BarList` 1 257 → 1 279 B, teto 1,3 kB mantido). `charts entry` 1 855 →
  2 127 B (teto 3 kB mantido).

### Segurança

- **Upload resumível: o run só regrava e só apaga o registro que ainda é dele** (#782, auditoria
  run-18). Um handle amarrado só a um `getToken` próprio (sem `getPrincipal`, sem o getter do
  `createTempestAuth`) não enxerga a troca de conta e escrevia sobre o que estivesse sob o
  fingerprint do arquivo: depois que o upload de B do mesmo arquivo gravava o registro dele, o
  próximo chunk de A punha a URL de upload de A de volta sob a chave, **carimbada com o token de
  B** — e o próximo handle de B adotava o upload de A —, e o fim do upload de A apagava o registro
  de B sem conferir de quem era. Um registro esquecido no meio do run (fim do upload de B, descarte)
  também voltava. Agora `persist()` só grava quando o registro guardado carrega a `Idempotency-Key`
  do run, e o fim do upload apaga só esse registro (por `deleteIf` quando o storage tem). O upload
  segue; só deixa de gravar ponto de retomada. Testes: `resumable-upload.session.test.ts` › "a run
  only writes and deletes its own record (#782)" (3 de 4 falham sobre a `main` em `e5662d4`;
  `npx vitest run src/http/resumable-upload.session.test.ts`). Dois storages de teste que não
  guardavam nada (`get: () => null`) passaram a guardar o último registro — o `get` de um `storage`
  próprio precisa devolver o que o `set` gravou, agora escrito na doc.
- **Telemetria: versão lida do user agent com o formato das versões reais** (#782, auditoria
  run-18). `Android <v>;`, `OS <v>` (iOS) e o `Version/<v>` do iPad em modo desktop eram só dígitos,
  mas sem limite de tamanho (`[\d.]+` aceitava até `"..."`): o user agent de um WebView era um canal
  de qualquer comprimento até o `os_version`. Passam pelo mesmo formato do `platformVersion` (até
  três grupos de até três dígitos, sem zero à esquerda); o que não passa vira a família sem versão
  (`"Android"`, `"iOS"`, `"iPadOS"`). Teste: `device-facts.test.ts` › "parseUserAgent — version
  shape (#782)" (11 de 15 falham sobre a `main` em `e5662d4`).

### Budgets

- **#782, medido com `npm run build && npx size-limit --json` sobre a `main` em `e5662d4` e sobre
  este branch**, bytes brotli: `slice: device facts` 1 255 → 1 279 (teto 1,26 → 1,28 kB);
  `slice: resumable upload` 5 416 → 5 427 (teto 5,42 → 5,43 kB); `ceiling: full barrel ESM`
  186 697 → 186 889 (teto 186,8 → 186,9 kB). `ceiling: full barrel CJS` 221 170 → 221 192, dentro
  do teto.
- **`OffsetParams` e `CursorParams` não cabiam em `RequestOptions["params"]`.** O padrão que a
  doc ensina, `usePaginatedQuery({ queryFn: (params) => api.get(path, { params }) })` (e o
  mesmo com `useCursorQuery`), reprovava com TS2322 no app do consumidor: as duas eram
  interfaces, que não ganham index signature implícita. Viraram `type`, e o exemplo compila
  sem spread nem cast. Só apareceu quando o guard de exemplos passou a enxergar o `api` da
  seção anterior (#769); fixado por `expectTypeOf` em `src/query/pagination.test.ts`.

### Interno

- **O guard de exemplos da doc checa nomes vindos de outra seção da página (#769).** Cada bloco
  era compilado sozinho, e o `store` criado uma seção antes virava nome não declarado
  (TS2304) ou import de `./store` sem resolução (TS2307), os dois no filtro de fragmento — então
  `store.save(...)`, método que o `OfflineStore` não tem, passava. Agora cada bloco é ligado
  ao bloco anterior mais próximo da mesma página que declara o nome. Medido logando o filtro
  em vez de descartá-lo (`npx vitest run test/docs-guard.test.ts -t "every example compiles"`,
  05/12/2026): dos 935 blocos compilados, 214 ganharam ligação; diagnósticos filtrados
  753 → 501 (nome não declarado em 169 → 150 blocos, import local em 194 → 126). Defeito real
  achado: o de `OffsetParams`/`CursorParams` acima.
- **Os tetos do barrel medem bytes minificados, não brotli (#778).** Uma letra trocada numa
  string movia o brotli do barrel ESM de 0 a +376 B, e renomear uma propriedade de −18 a
  +361 B (CJS: −39 a +385 B), com 0 B minificado e no máximo 17 B gzip
  (`node scripts/size-noise.mjs dist/tempest-react-sdk.js`, 20 edições por tipo). Um rebuild
  real trocando "menor" por "minor" numa mensagem estourou o teto CJS (+211 B brotli). O teto
  subia em quase todo PR por ruído. Novos tetos: `ceiling: full barrel ESM` 631 654 B
  (teto 631,8 kB) e `ceiling: full barrel CJS` 762 750 B (teto 762,8 kB), `npx size-limit
--json`. As fatias continuam em brotli: na fatia `typical app` o ruído medido é de −40 a
  +59 B, abaixo da folga que o `merge-queue.mjs` deixa. `scripts/size-noise.mjs` é o
  medidor; a política está em `docs/internal/architecture.md`.
- **#746, medido com `npm run build && npx size-limit --json` sobre a `main` em `e5662d4` e sobre
  este branch**, bytes brotli: `slice: typical app` 13 378 → 13 519 (teto 13,5 → 13,6 kB);
  `slice: auth screens` 9 261 → 9 446 (teto 9,35 → 9,5 kB); `slice: offline + PWA surface` 6 235
  → 6 703 (teto 6,3 → 6,75 kB); `slice: Pix checkout screen` 6 589 → 6 631 (teto 6,6 → 6,7 kB);
  `slice: DataTable with inline editing + server mode` 7 630 → 7 895 (teto 7,7 → 7,95 kB);
  `slice: VideoPlayer` 4 770 → 4 888 (teto 4,8 → 4,95 kB); `slice: Pix (BR Code …)` 6 817 →
  6 907 (teto 6,85 → 6,95 kB); `slice: BR payment rails` 9 975 → 10 077 (teto 10 → 10,15 kB);
  `slice: AIChat` 11 384 → 11 514 (teto 11,4 → 11,6 kB); `slice: device capture` 5 741 → 5 856
  (teto 5,8 → 5,9 kB); `ceiling: full barrel ESM` 186 697 → 188 274 (teto 186,8 → 188,4 kB);
  `ceiling: full barrel CJS` 221 170 → 223 415 (teto 221,3 → 223,5 kB). Dentro dos tetos:
  `slice: Chat` 11 389 → 11 478, `slice: CodeBlock` 2 971 → 3 095, `slice: audio capture`
  6 081 → 6 200. O custo é o hook de texto, o contexto e as frases em dois idiomas de cada
  componente da fatia (o `offline + PWA` ganha três tabelas: `OfflineIndicator`, `UpdatePrompt`,
  `SyncStatusBadge`). Separar o contexto do `I18nProvider` baixou o `typical app` de +159 para
  +141 B e o `Pix checkout` de +92 para +42 B.
- **Tetos remedidos sobre a soma com a `main` em `77a0afb`** (`npm run build && npx size-limit --json`):
  `ceiling: full barrel ESM` 188 653 B (teto 188,4 → 188,7 kB); `ceiling: full barrel CJS`
  223 861 B (teto 223,5 → 223,9 kB); `slice: Chat` 11 509 B (teto 11,5 → 11,55 kB) e
  `slice: AIChat` 11 549 B (teto 11,6 kB, dentro) — a ordem dos módulos mudou com os exports
  novos da `main`, como no #721.

### Adicionado

- **`Tabs` navega pelo teclado no padrão de abas do WAI-ARIA, e ganha `activation` (#868).**
  Reproduzido antes da mudança (`npx vitest run src/components/Tabs/Tabs.keyboard.test.tsx`
  sobre a `main` em `11123898`): 9 dos 11 testes novos reprovavam — toda aba tinha
  `tabIndex` 0 (o `Tab` passava por cada uma) e `←`/`→`/`Home`/`End` não faziam nada. Agora a
  lista é uma parada só na ordem do `Tab` (`tabIndex` móvel), `←`/`→` pulam as desabilitadas
  com volta circular e `Home`/`End` vão à primeira/última habilitada; ao sair da lista a parada
  volta para a aba ativa. `activation="automatic"` (default) ativa a aba ao focá-la, como o
  APG recomenda quando o painel aparece sem espera; `activation="manual"` só move o foco e
  ativa com `Enter`/`Espaço` — para `activeId` preso na URL (`?aba=`), onde a ativação
  automática faria uma navegação por tecla. A aba alcançada pelo teclado entra na área
  visível pela mesma rolagem horizontal do #819 (foco com `preventScroll`), então a página
  não rola. Tecla com `Alt`/`Ctrl`/`Meta`/`Shift` fica com o browser.

### Budgets

- **#868, medido com `npm run build && npx size-limit --json` neste branch**, contra os valores da
  `main` em `11123898` registrados ao mergear #879: `ceiling: full barrel ESM, minified bytes`
  642 233 → 643 055 B (teto 642,3 → 643,1 kB) e `ceiling: full barrel CJS, minified bytes`
  776 798 → 777 621 B (teto 776,9 → 777,7 kB), pelo handler de teclado do `Tabs` e a prop `activation`.
  Nenhuma fatia estourou.

### Alterado

- **`Calendar`, `DateRangePicker`, `Carousel`, `Lightbox`, `SignaturePad`, `Wizard` e
  `AvatarGroup` falam pt-BR sem `I18nProvider` (#878) — mudança visível.** Os sete nasciam em
  inglês com ou sem provider (58 literais, medidos com o varredor de AST abaixo). Agora seguem a
  regra do resto do SDK: pt-BR sem provider, inglês com `en`/`en-*`, prop explícita sempre vence.
  Os textos são chaves `tempest.calendar.*`, `tempest.carousel.*`, `tempest.lightbox.*`,
  `tempest.signaturePad.*`, `tempest.wizard.*` (inclusive o `optionalLabel`, "(opcional)") e
  `tempest.avatarGroup.more`; o fechar do `Lightbox` é o `tempest.common.close`. Os nomes de dia e
  mês do `Calendar` e do `DateRangePicker` saem do `Intl` no locale ativo — "janeiro de 2026" sem
  provider, "January 2026" com `en` (o mesmo texto de antes), "enero de 2026" com `es`, sem
  catálogo — e os dois ganham a prop `locale` (tag BCP 47), como o `Scheduler`. Decisão registrada
  em `docs/internal/decisions.md`. **Migração:** para manter o inglês, monte
  `<I18nProvider locale="en">` ou passe as props de texto (`nextLabel`, `backLabel`,
  `finishLabel`, `closeLabel`, `label`…) ou `locale="en"` no `Calendar`/`DateRangePicker`.
- **Os textos padrão fixos em pt-BR que restavam passam pelo catálogo (#878).** Medido com dois
  varredores de AST (TypeScript compiler API) sobre `src/components`, sem testes, excluindo as
  pastas com tabela pt/en atrás de `locale`, os sete componentes acima e identificadores
  (`TS_PATH=node_modules/typescript node i18n878-inventory.cjs <repo> src/components pt`): **93
  literais em 19 pastas na `main` em `11123898` → 8 em 2 arquivos**. Ganham chaves `tempest.*`
  (124 novas; o `TEMPEST_MESSAGES` vai de 74 para 198): telas de auth (`tempest.auth.*` — rótulos,
  botões, links, `AuthPage` e as **mensagens do schema zod**), instalação PWA (`tempest.install.*`
  para `InstallButton`, `InstallBanner`, `InstallCopyLink` e a instrução padrão;
  `tempest.postInstall.*`), `StorageUsage`, `PerfHud`, `Sparkline` (o resumo acessível),
  `RangeSlider`, `ImageCropper`, `TimePicker`, `Kanban`, `RatingStars` (também o "N estrela(s)",
  agora plural de verdade), `PinInput`, `ScrollArea`, `NavigationRail` e `RefreshIndicator`. Sem
  provider o texto é o mesmo de antes. A instrução de instalação e a dica do `ImageCropper` têm
  marcação no meio da frase; viraram frases inteiras com espaços nomeados (`{share}`, `{menu}`,
  `{link}`), para o catálogo traduzir a frase toda e reordenar os trechos em negrito. Os 8 que
  sobram: as 6 frases pt-BR dos schemas exportados (`loginSchema`…), de propósito — o zod grava a
  mensagem na criação do schema —, e o "Todos"/"— Não definido —" do `Select`, que sai de funções
  puras (`withAllOption`, `withEmptyOption`).
- **Dez componentes com tabela própria atrás de `locale` leem o catálogo (#878).** `FilterPanel`,
  `FilterBar`, `Transfer`, `Tour`, `VideoPlayer`, `AudioPlayer`, `AudioRecorder`,
  `BarcodeScanner`, `CopyButton` e `Markdown`: com provider e sem prop `locale`, cada frase fixa
  da tabela é procurada como `tempest.<componente>.<nome>` (`tempest.filterPanel.apply`), e a
  tabela embutida é o default — um terceiro idioma traduz sem passar `labels`. Frase montada a
  partir de número e as mensagens de erro de câmera/microfone continuam na tabela; `locale`
  explícito pula o catálogo. Ficam de fora `Chat`, `ChatComposer`, `AIChat`, `AIChatComposer`,
  `AIChatTurn` (frases resolvidas em subcomponentes e funções puras) e `CodeBlock` (só frases
  montadas), listados no #878.

### Adicionado

- **`createAuthSchemas(messages)`** e os tipos `AuthSchemaMessages`/`AuthSchemas`: os quatro
  schemas dos presets de auth com as mensagens no idioma dado. Os presets o usam com o catálogo
  quando o app não passa `schema`; `loginSchema` & cia. continuam exportados, em pt-BR, e um teste
  fixa que as frases deles são as da tabela `tempest.auth.*`. `authEmail` aceita as duas
  mensagens como parâmetro opcional.
- **Prop `locale` em `Calendar` e `DateRangePicker`** (tag BCP 47; default o locale do
  `I18nProvider`, ou `"pt-BR"`).
- `describeSeries` (de `Sparkline`) aceita um terceiro parâmetro, o resolvedor das frases; sem
  ele, pt-BR como antes.

### Corrigido

- **`TempestMessageKey` era `never`.** `keyof (A | B)` é a interseção das chaves, e as tabelas
  do catálogo não compartilham chave nenhuma, então `TEMPEST_MESSAGES.en["tempest.common.close"]`
  reprovava no `tsc` (`TS7053 … Record<never, string>`). Agora é a união de todas as chaves.

### Budgets

`npm run build && npx size-limit --json` sobre a `main` em `11123898` (worktree descartável) e
sobre o branch; bytes brotli nas fatias, minificados nos tetos do barrel. Teto novo por
`ceil((bytes + 50) / 100)` décimos de kB, a regra do `merge-queue.mjs`:

| Check                                                 |   main | branch |      Δ | teto                |
| ----------------------------------------------------- | -----: | -----: | -----: | ------------------- |
| `slice: PerfHud`                                      |   4422 |   5008 |   +586 | 4.6 kB → 5.1 kB     |
| `slice: auth screens`                                 |   9434 |  10303 |   +869 | 9.5 kB → 10.4 kB    |
| `slice: Pix checkout screen`                          |   6642 |   6745 |   +103 | 6.7 kB → 6.8 kB     |
| `ceiling: full barrel ESM, minified bytes`            | 642233 | 658965 | +16732 | 642.3 kB → 659.1 kB |
| `ceiling: full barrel CJS, minified bytes`            | 776798 | 797206 | +20408 | 776.9 kB → 797.3 kB |
| `slice: VideoPlayer — transport, rate and fullscreen` |   4884 |   5001 |   +117 | 4.95 kB → 5.1 kB    |
| `slice: Pix`                                          |   6907 |   7016 |   +109 | 6.95 kB → 7.1 kB    |
| `slice: BR payment rails`                             |  10077 |  10207 |   +130 | 10.15 kB → 10.3 kB  |
| `slice: Chat`                                         |  11481 |  11890 |   +409 | 11.55 kB → 12 kB    |
| `slice: AIChat`                                       |  11549 |  11664 |   +115 | 11.6 kB → 11.8 kB   |
| `slice: device capture`                               |   5854 |   6002 |   +148 | 5.9 kB → 6.1 kB     |

Os bytes compram comportamento: cada fatia passa a carregar as tabelas pt-BR **e** en dos seus
textos e, nos componentes de tabela própria, o `useTempestStrings` que lê o catálogo. Os maiores
são `auth screens` (+869 B: 26 frases em dois idiomas mais a fábrica de schemas), `PerfHud`
(+586 B: 20 frases) e `Chat` (+409 B: a thread embute `Lightbox`, `VideoPlayer`, `AudioPlayer`
e `AudioRecorder`, os quatro migrados). O barrel cresce pelas 124 chaves em dois idiomas mais o
`TEMPEST_MESSAGES` que as junta.

### Alterado

- **Toda frase dos componentes com tabela própria passa pelo catálogo, inclusive a montada a
  partir de número (#878).** `Chat`, `ChatBubble`, `ChatComposer`, `AIChat`, `AIChatComposer`,
  `AIChatTurn` e `CodeBlock` passam a ler `tempest.chat.*`, `tempest.aiChat.*` e
  `tempest.codeBlock.*`. As tabelas internas ficaram só com strings, então o `useTempestStrings`
  alcança tudo. Os tipos de frase:
  - **frase montada a partir de valor** é texto com `{espaço}`, por exemplo
    `tempest.tour.progress` (`"Passo {current} de {total}"`), `tempest.filterBar.remove` e
    `tempest.barcodeScanner.found`;
  - **frase que conta** é o par `_one`/`_other` do `plural`, por exemplo
    `tempest.filterBar.active_*`, `tempest.transfer.moved_*` e `tempest.chat.react_*`;
  - **grupo** é um ponto a mais no caminho: `tempest.filterBar.operators.eq`,
    `tempest.chat.quoteKind.image` e as mensagens de erro de câmera e microfone,
    `tempest.audioRecorder.microphone.<tipo>` e `tempest.barcodeScanner.camera.<tipo>`.

  Sem provider, nada muda (pt-BR); com `en`/`en-*`, inglês; prop explícita continua vencendo.
  Dentro de um componente que monta outro (`AIChatTurn` → `Markdown` → `CopyButton`), com
  provider o filho também lê o catálogo, e sem provider fala o idioma do pai, como antes.
  `ChatBubble.locale` passa a ser opcional e segue o provider quando omitido.

  Inventário por AST (TypeScript compiler API) dos literais que o catálogo **não alcança** nas
  pastas de tabela própria e no `Select`, com o script do PR:

  ```bash
  TS_PATH=$PWD/node_modules/typescript node i18n878b-uncataloged.cjs <repo> <profundidade>
  ```

  - na `main` em `2ccd0951`, com profundidade 1 (o hook de lá só lia o primeiro nível): **129
    literais em 9 pastas**;
  - no branch, com profundidade 99: **0**.

  O inventário pt-BR do #883 (`node i18n878-inventory.cjs $PWD src/components pt`) vai de 8 para 6. Os 6 restantes são as frases dos schemas exportados em `auth-schemas.ts`, que ficam de
  propósito (ver `decisions.md`).

### Adicionado

- **`useOptionLabels()` e as chaves `tempest.select.all`/`tempest.select.empty` (#878).**
  `withAllOption` e `withEmptyOption` são funções puras e não enxergam o provider, então
  continuam com "Todos"/"— Não definido —" por padrão. O hook devolve `{ all, empty }` no idioma
  ativo ("All"/"— Not set —" com `en`) e a tela passa como `label`. O `TEMPEST_MESSAGES` vai de
  198 para 200 chaves.
- **`describeFilter(filter, fields, locale?, words?)` e o tipo `FilterWords` (#878).** `words`
  (`{ operators, and }`) troca os nomes dos operadores e a junção do `entre`. O `FilterBar` passa
  as palavras lidas do catálogo, e o padrão continua sendo a tabela do `locale`.

### Budgets

- **#878, medido com `npm run build && npx size-limit --json` sobre a `main` em `2ccd0951` e
  sobre este branch**, com brotli nas fatias e bytes minificados nos tetos do barrel. Os bytes
  são as tabelas em template, o overlay recursivo do catálogo e o `useOptionLabels`.

  | Check                                      |    main |  branch |      Δ | teto                |
  | ------------------------------------------ | ------: | ------: | -----: | ------------------- |
  | `ceiling: full barrel ESM, minified bytes` | 659 786 | 661 105 | +1 319 | 659.9 kB → 661.2 kB |
  | `ceiling: full barrel CJS, minified bytes` | 798 029 | 799 838 | +1 809 | 798.1 kB → 799.9 kB |
  | `slice: Chat`                              |  11 890 |  12 019 |   +129 | 12 kB → 12.1 kB     |

  Cresceram dentro do teto: `slice: AIChat` (11 664 → 11 757), `slice: CodeBlock`
  (3 201 → 3 289) e `slice: device capture` (6 002 → 6 082).

## [0.101.0] — 2026-12-05

### Alterado

- **`/vision` re-vendorizado de `ort-vision-sdk-web` 0.13.0 → 0.14.0: o `onnxruntime-web` passa a
  ser carregado sob demanda.** O import estático punha o JavaScript do ORT em todo chunk que
  alcançasse o `/vision`, então importar uma tarefa de um módulo da abertura (ou de um barrel que
  re-exporta uma) custava o runtime antes do primeiro paint — no famachapp-pwa, 101,6 kB br dos
  283,6 kB que o `index.html` carregava. Agora o módulo é baixado na primeira criação de sessão,
  como `/speech` e `/tabular` já faziam. Medido com
  `esbuild --bundle --format=esm --splitting --minify` sobre `import { Classifier } from
"dist/vision.js"`, brotli: chunk inicial **101,4 → 8,8 kB**, com o ORT (93,5 kB) num chunk sob
  demanda. Quem passa pelas tarefas não muda nada; `toFloat32Tensor` chamado sem sessão criada
  passa a exigir `await loadOrtRuntime()` antes.
- A fatia `vision entry (onnxruntime-web external)` foi de 17 074 para 17 182 B br (+108 B, teto
  de 17,5 kB mantido; `npx size-limit --json`).

### Adicionado

- **`loadOrtRuntime()` e o tipo `OrtRuntime` em `tempest-react-sdk/vision`.** Carrega o
  `onnxruntime-web` uma vez e devolve o módulo; falha de import não fica em cache. Serve para
  adiantar o download antes da primeira sessão e para usar `toFloat32Tensor` sem sessão.

### Corrigido

- **`tempestStyles()` deixava `@media` de fora do recorte de tokens.** O parser do
  `narrowTokens` casava pares `seletor{…}` internos e perdia o at-rule em volta: o
  `@media (pointer:coarse){:root:not([data-tempest-density=compact]){…}}` saía incondicional,
  e todo controle `md` media **44 px no desktop** em vez de 40 (Chromium, app gerado pelo
  scaffold com `Button`/`Input`, estilos computados comparados com `styles.css`); o bloco de
  `prefers-reduced-motion` zerava as durações de animação para todo mundo. Os blocos agora
  carregam os at-rules que os envolvem (`wrappers`) e são reemitidos dentro deles.
- **`tempestStyles()` no `vite dev` recortava os tokens na subida do servidor.** A varredura
  roda uma vez, no `buildStart`; componente importado depois lia token que o bloco recortado não
  declarava, até reiniciar o servidor. Sob `vite dev` o plugin passa a servir o `tokens.css`
  inteiro; o recorte continua no `vite build`.

### Alterado

- **O scaffold importa `styles/auto.css` recortado pelo `tempestStyles({ reset: "global" })`**
  em vez do `styles.css` inteiro (`template/` e `template-pwa/`). Medido no app gerado com
  `Button`, `Card`, `Badge` e `Input` (`vite build`, brotli dos arquivos que o `index.html`
  carrega): CSS da abertura **33,3 → 4,2 kB**, estilos computados idênticos em 3 rotas, claro e
  escuro (Playwright, `getComputedStyle` de cada elemento com `transition` desligada). O
  `reset: "global"` é o que mantém o resultado idêntico: o default `"scoped"` deixa `html`/`body`
  sem reset, e as páginas do scaffold são elementos simples.
- **`tempest doctor` reconhece `styles/auto.css`.** Passa direto com o `tempestStyles()` no
  `vite.config`; sem o plugin, ou com o `styles.css` inteiro, passa com uma dica de recorte; uma
  fundação escolhida à mão (`styles/tokens.css`, `styles/core.css`) também passa. Avisa quando
  `styles.css` e `styles/auto.css` são importados juntos. A dica de adoção num projeto sem o SDK
  passa a sugerir o `auto.css`.

### Alterado

- **`/vision` re-vendorizado de `ort-vision-sdk-web` 0.12.0 → 0.13.0.** Três mudanças de
  comportamento vêm junto: (1) um `run` que falha dentro do backend WebGPU (erro começando com
  `[WebGPU]`, como o `Kernel "[Resize]" failed. Error: Invalid data type` de um YOLO float16
  numa GPU Mali) reconstrói a sessão nos providers restantes, repete a execução, tira `webgpu`
  de `session.providers` e avisa uma vez — antes, pedir `["webgpu", "wasm"]` nesse aparelho
  significava nenhuma inferência; (2) modelo com peso float16 num adapter sem `shader-f16`
  deixa de ir ao WebGPU, onde devolvia saída toda zerada sem erro (0 detecções contra 1 a
  0,9458 no WASM, medido upstream no `onnxruntime-web` 1.25.1/SwiftShader); (3) os pipelines de
  letterbox e resize mantêm o canvas de destino na GPU (`willReadFrequently: false`): 4–6 ms a
  menos por quadro no WebGPU num Android Mali, 3,0 → 2,4 ms numa RTX desktop, pixels idênticos
  (medição do bench de browser do upstream). Regerado com `npm run vendor:vision`.
  O budget `vision entry (onnxruntime-web external)` sobe de 17 para 17,5 kB: a fatia foi de
  16 526 para 17 074 B br (+548 B), o código do fallback e da leitura de pesos float16
  (`npx size-limit --json`, campo `size` do check, `dist/` buildado antes e depois do vendor).

## [0.100.0] — 2026-11-29

### Adicionado

- **`create-tempest-app` pergunta se o app é PWA (#853).** Antes, o template PWA só saía com `--pwa`,
  e quem não lembrava da flag ao ler a doc criava o app base e descobria depois. Agora, num
  terminal interativo e sem flag, a CLI pergunta
  `Is this app a PWA (installable, offline cache, web push)? (y/N)` (`y`/`yes`/`s`/`sim` →
  PWA; Enter → base). `--pwa` continua forçando o PWA, e o novo `--no-pwa` força o base sem
  perguntar; os dois juntos são recusados. Fora de um TTY (pipe, CI, script) a CLI não
  pergunta e o resultado é o de antes: app base.
- **`Footer`: rodapé de aplicação (#851).** O SDK tinha três cabeçalhos (`Navbar`, `AppBar`,
  `SectionHeader`) e nenhum rodapé; todo app escrevia o seu. `brand`, `columns` (cada coluna vira
  um `<nav>` nomeado pelo título `<h2>` via `aria-labelledby`; lado a lado a partir de 640px, uma
  coluna só abaixo), `social`, `bottom` e `children`, com `tone`/`bordered` de mesmos nomes e
  valores do `Navbar`. Raiz `<footer>` (landmark `contentinfo`), padding de baixo com
  `env(safe-area-inset-bottom)`. Os links passam pelo mesmo `vettedHref` de `Breadcrumbs` e
  `NavigationMenu` (`javascript:` vira texto) e aceitam `onSelect` para o roteador do app, com o
  contrato do #612 (ctrl-clique fica com o browser). No tom `primary`, links, títulos e anel de
  foco seguem a tinta (`currentColor`), porque o texto esmaecido e o anel do tema não alcançam
  contraste sobre o azul da marca.

### Alterado

- **O slot `footer` do `AppShell` agora é um `<footer>` (#851).** Era um `<div>` sem landmark: o
  leitor de tela só achava o `contentinfo` se o app lembrasse de usar `<footer>` no conteúdo. Um
  `<Footer>` passado no slot percebe o landmark do pai (contexto interno) e renderiza a própria
  raiz como `<div>`, então o documento tem **um** `contentinfo` e nenhum `<footer>` aninhado —
  vale também para um componente do app que embrulha o `<Footer>`. Quem passava um `<footer>`
  cru no slot passa a ter um aninhado: passe o conteúdo, ou o `<Footer>`. O exemplo do JSDoc do
  `AppShell` (`footer={<Footer />}`) agora aponta para um componente que existe.

### Budgets

- **#848/#849, medido com `npx size-limit` sobre o branch do #854**: o `AbortController` e o
  `errorCode` do `useViaCEP` passaram dois tetos por poucos bytes. `slice: forms + BR masks`
  3 004 B, teto 3 KB → 3,05 kB; `ceiling: full barrel ESM` 186 202 B, teto 186,2 → 186,3 kB
  (depois subido de novo pelo #851, abaixo).
- **#851, medido com `npm run build && npx size-limit --json` sobre a `main` em `54e0457` e sobre
  este branch já com a `main` em `dc1a326` mergeada**, bytes brotli: fatia nova
  `slice: app footer` (`{ Footer }`) com 1 194 B (teto 1,3 kB); `ceiling: full barrel ESM`
  186 174 → 186 730 (+556 B, teto 186,3 → 186,8 kB); `ceiling: full barrel CJS` 220 355 → 220 937
  (+582 B, teto 220,5 → 221,3 kB); `styles.css` 33 530 → 33 995 (+465 B, teto 33,7 → 34,1 kB), a
  folha do `Footer`. Fora a `slice: forms + BR masks` (+157 B, do #848/#849), nenhuma outra fatia
  variou mais que o ruído (≤ 36 B).

### Corrigido

- **`<AppShell><Page /></AppShell>` não gera mais `<main>` aninhado (#856).** A composição
  que a doc e o JSDoc do `AppShell` recomendam punha o `<main>` do `Page` dentro do `<main>` do
  `AppShell`, e o axe reprovava (`landmark-no-duplicate-main`, `landmark-main-is-top-level`,
  `landmark-unique`). Agora o `AppShell` avisa por contexto interno que já é o `<main>`, e
  `Page` e `AuthPage` dentro dele se renderizam como `<div>`, inclusive quando estão dentro de
  um componente do app. Fora do `AppShell` continuam `<main>`. O `Page` ganha `as`
  (`"main" | "div"`), igual ao do `AuthPage`, para layouts com `<main>` próprio (o `RootLayout`
  do scaffold); `as` explícito vence o contexto nos dois. **Muda comportamento:** CSS do app
  que mire `main` pelo seletor de tag deixa de casar no `Page`/`AuthPage` dentro do `AppShell`.
- **`useViaCEP` não mostra mais erro de parser ao usuário (#848).** Quando o ViaCEP
  respondia 5xx com página HTML, `error` saía como
  `Unexpected token '<', "<html>502 "... is not valid JSON`: o hook não conferia
  `response.ok` e repassava a mensagem do `JSON.parse`. Agora status fora de 2xx, corpo que
  não é JSON e falha de rede viram `"Serviço de CEP indisponível. Tente novamente."`. O novo
  campo `errorCode` (`"invalid" | "not-found" | "unavailable"`, tipo `ViaCEPErrorCode`)
  deixa o app decidir sem comparar texto. **Muda comportamento:** falha de rede antes punha
  em `error` a mensagem crua da exceção (`"Failed to fetch"`) e mantinha o `data` do CEP
  anterior. Agora usa a mensagem fixa e zera o `data`, para o endereço antigo não ficar na
  tela ao lado de um CEP novo.
- **`useViaCEP` só aplica a consulta mais recente (#849).** Duas consultas em sequência
  rápida terminavam com o endereço de quem respondesse por último, não de quem foi pedido
  por último. Reproduzido com `fetch` resolvendo fora de ordem: digitado `20040-002`,
  `data` ficava `01001-000`. Cada `lookup` agora aborta a requisição anterior e descarta a
  resposta dela (a chamada descartada resolve `null`, sem mexer em `error` nem `loading`).
  `reset()` e o unmount também abortam a requisição em voo.

## [0.99.0] — 2026-11-29

### Adicionado

- **`locale` em `CopyButton`, `CodeBlock` e `Markdown`.** O botão de copiar do `CodeBlock`
  dizia "Copy"/"Copied" fixo, e nem o `Markdown` nem o `CodeBlock` repassavam idioma, então um
  app em pt-BR (o Leviathan, renderizando respostas de IA) mostrava um botão em inglês ao lado de
  um nome acessível em português. Agora `CopyButton` aceita `locale` (`"en"` por padrão, como
  antes; `"pt-BR"` mostra "Copiar"/"Copiado"), `CodeBlock` repassa o seu ao botão e ao nome da
  região (`"Code block"`/`"Bloco de código"`), e `Markdown` repassa aos blocos de código e ao nome
  da tabela que rola. Sem `locale`, nada muda. O `AIChatTurn` (e por ele o `AIChat`) passa o
  próprio `locale` ao `Markdown`, então o botão do bloco de código sai em pt-BR por padrão ali.
  A tabela de textos do `CopyButton` custa 17 B na fatia Pix do `size-limit`, que usa o botão no
  `PixQRCode`: o teto sobe de 6,8 para 6,85 kB (medido: 6,82 kB).

## [0.98.0] — 2026-11-28

### Adicionado

- **`createPcmPlayer` e `usePcmPlayer`: voz em streaming.** Tocam PCM 16-bit little-endian mono
  (24 kHz por padrão, o `response_format: "pcm"` da API de fala da OpenAI) que chega em pedaços,
  cada um começando exatamente onde o anterior termina. Aceitam pedaços de qualquer tamanho
  (byte ímpar guardado para o próximo), seguram o primeiro por um jitter buffer (`startDelayMs`,
  100 ms), recomeçam com folga curta depois de a fila esvaziar, e expõem `end()`/`onEnded`,
  `stop()`, `unlock()` para o gesto do usuário, `playing` e `bufferedSeconds`. O hook só abre o
  `AudioContext` no primeiro uso e o fecha no unmount. Até aqui o SDK capturava PCM do microfone
  (`createPcmStream`), mas uma resposta de TTS em streaming só tocava depois do arquivo inteiro.
  Fatia nova no `size-limit`: 984 B brotli para `{ createPcmPlayer, usePcmPlayer }` (limite
  1,05 kB). Os tetos do barrel sobem 0,4 kB (ESM 185,8 → 186,2 kB) e 0,2 kB (CJS 220,3 →
  220,5 kB), o custo medido dos dois exports (`npx size-limit`, sobre a 0.97.0).

## [0.97.0] — 2026-11-27

### Adicionado

- **`tempestOrtAssets({ crossOriginIsolation: true })`.** Manda `Cross-Origin-Opener-Policy:
same-origin` e `Cross-Origin-Embedder-Policy: credentialless` no `vite dev` e no `vite preview`,
  para a página ficar `crossOriginIsolated` e o WASM do ONNX Runtime rodar em várias threads (RTF
  do whisper-base 0,248 → 0,109). A doc mandava escrever os headers à mão e ainda indicava
  `require-corp`, que bloqueia toda imagem e fonte de outra origem sem `Cross-Origin-Resource-Policy`.
  Default `false`.

### Corrigido

- **`loadWhisper({ worker })` agora leva ao worker a pasta do runtime do `configureOrtAssets`.** O
  `configureOrtAssets("/ort/")` chamado na página só configura a cópia do módulo da página; o worker
  tem a sua, e carregava sem pasta, caindo no palpite do runtime (`Aborted(both async and sync
fetching of the wasm failed)` num app empacotado). Achado num teste em que um LLM escrevia o app só
  a partir da doc.
- **`llms.txt`: 48 das 118 descrições estavam quebradas.** O `scripts/gen-llms.mjs` lia só a primeira
  linha do parágrafo e não pulava admonitions: 38 entradas terminavam no meio da frase e 10
  descreviam a dica "Pule esta página…" em vez da página. Agora lê o parágrafo inteiro, pula
  admonitions e código, corta na primeira frase completa, e aceita `description:` no front matter
  (que também vira o `<meta name="description">` do site). `test/llms-index.test.ts` reprova
  descrição sem frase completa.

### Documentação

- **`/speech` dividido em quatro páginas:** [transcrição](docs/speech.md), [aparelho ou
  servidor](docs/speech-fallback.md), [fim da fala](docs/speech-vad.md) e [sons e modelo
  próprio](docs/speech-sounds.md). A página única tinha 13 seções e oito conceitos. Dois LLMs que
  escreveram código só a partir dela erraram a opção de CSP do `createSpeechDetector` e do
  `createSoundMonitor` (`stream: { workletUrl }`, que não estava documentada; um deles não compilou).
  Agora cada função tem tabela de opções com defaults, a primeira transcrição mostra a saída real, o
  exemplo do detector não usa a variável antes do `await`, há glossário (WER, RTF, int8, VAD), e as
  medições ficam em blocos recolhíveis. Uma segunda rodada, com dois LLMs novos sobre a doc nova,
  compilou limpo contra o build e pediu o resto: o exemplo da gravação reaproveita o VAD e devolve
  `null` quando ninguém fala (silêncio mandado ao Whisper com `prompt` volta como o próprio prompt),
  a busca por voz inteira numa seção só, `tempestCsp()` e `tempestOrtAssets()` no mesmo
  `vite.config.ts`, e o layout do `logMelSpectrogram` (`data[banda * frames + quadro]`) com o
  preenchimento até 30 s.
- **`docs/audio.md`:** dica para pular "Áudio para modelos" quando se usa o `/speech`, default do
  `sampleRate` do `decodeAudioToPcm` e o tamanho do log-mel; saiu a linguagem de PR ("este PR não
  teve WebKit").

## [0.96.0] — 2026-11-27

### Adicionado

- **PCM para modelos de áudio: `decodeAudioToPcm`, `createPcmStream`, `resamplePcm` (#820).** Base
  da épica #826 (VAD, transcrição, classificação no navegador), sem `onnxruntime-web`.
  `decodeAudioToPcm(blob, { sampleRate: 16_000 })` decodifica o que o navegador toca, faz a média
  dos canais (o `MediaRecorder` do Chromium grava Opus estéreo mesmo de microfone mono) e converte
  com um sinc janelado por Kaiser próprio. `createPcmStream(mic, { frameSize: 512, onFrame })`
  converte e fatia num `AudioWorklet`, com o **mesmo** filtro. `framePcm` corta um arquivo em
  quadros com o último completado por zeros. O reamostrador do navegador perde −5 dB a 7 kHz e só
  atenua −20 dB a 9 kHz no 48 → 16 kHz (Chromium 159, `OfflineAudioContext` de 16 kHz); o do SDK
  fica em −0,01 dB e −94 dB, e converte 30 s em 350 ms (Node 24, `vitest`). E2E no Chromium: webm do
  `MediaRecorder` decodificado no tom certo, e o stream ao vivo sem perder nem repetir quadro
  (`e2e/audio-pcm.spec.ts`).
- **Subpath `tempest-react-sdk/pcm-worklet.js`.** Worklet segue o `script-src`, e o CSP do
  `tempestCsp()` recusa o processador inline por `blob:` com um `AbortError` que não diz o motivo
  (medido no Chromium 159). O build grava o mesmo módulo em `dist/pcm-worklet.js`
  (`scripts/write-pcm-worklet.mjs`, a partir do `pcmWorkletSource()`), e o `createPcmStream` troca
  o `AbortError` por um erro que manda passar `workletUrl` de
  `tempest-react-sdk/pcm-worklet.js?url`. Coberto sob esse CSP no e2e.

- **Subpath `tempest-react-sdk/speech`: Whisper no aparelho, com fallback para o servidor (#823).**
  `createSpeechToText({ loadModel, server, isServerAvailable, language })` transcreve no navegador
  e manda ao servidor do app quando o aparelho não aguenta. A decisão é medida a cada chamada:
  o aparelho tem um prazo de duração do áudio × `realtimeFactor` (mínimo `minBudgetMs`); se
  estourar, a execução é cancelada entre passos do decoder, o servidor responde e o aparelho fica
  marcado como lento por 7 dias. Com o modelo ainda não carregado, o servidor responde enquanto ele
  baixa em segundo plano. `result.source` e `result.reason` dizem a rota e o porquê. Texto em loop
  conta como falha: razão de compressão acima de 2,4 (o teste do Whisper de referência) marca
  `Transcription.degenerate`. No Chromium 159 com WebGPU num ambiente headless, o whisper-tiny
  fp16 "terminou" com `"Wars!!!!…"` por 224 tokens (razão 14,9; fala real 1,0–1,34).
  `loadWhisper({ baseUrl, dtype, providers, onProgress })` lê o export `onnx-community/whisper-*`
  com cache em Cache Storage e decodificação gulosa com KV-cache. `assessSpeechDevice()` descarta
  só o impossível (sem WASM SIMD, `deviceMemory` < 2 GiB). Feito sobre o `onnxruntime-web` (peer
  opcional) em vez do `@huggingface/transformers@4.3.2`, que fixa o próprio `onnxruntime-web`
  `1.31.0-dev` (segundo runtime em app com `/vision`/`/tabular`) e traz `onnxruntime-node` e
  `sharp` nativos. Medido com `WHISPER_MODEL_DIR=… node scripts/bench-whisper.mjs` (Chromium 159,
  desktop, WASM com threads, whisper-tiny int8): 11 s de fala transcritos palavra por palavra em
  778 ms; carga de 43,3 MB em 1 266 ms, 343 ms do cache. **Não medido num Android de entrada.**
  E2E opt-in `e2e/speech-whisper.spec.ts` (`WHISPER_MODEL_DIR`).
- **`logMelSpectrogram` com os presets `WHISPER_LOG_MEL_80` / `WHISPER_LOG_MEL_128`** (parte da
  #821). FFT de raiz mista (o `n_fft` 400 do Whisper não é potência de 2), filtros mel Slaney e
  a escala do Whisper. Diferença máxima de 1,2e-7 contra um port numpy de
  `whisper.audio.log_mel_spectrogram`, conferido com o `transformers.WhisperFeatureExtractor`
  (`uv run --with numpy --with librosa python scripts/gen-log-mel-fixture.py`); 30 s em 83 ms no
  Node 24.
- **`fetchModelBytes` (`/tabular`) ganhou `onProgress`**, usado pelo `/speech` para mostrar o
  download de dezenas de MB.
- **`scripts/bench-whisper-wer.mjs`: WER do Whisper no aparelho sobre uma pasta de gravações.**
  Aceita qualquer pasta com `transcripts.tsv` (`arquivo<TAB>texto`), o formato para medir com as
  gravações reais de um app. Primeira medição em português (FLEURS `pt_br` dev, 30 frases, 363 s,
  Chromium 159, int8): **whisper-tiny 34,0 % de WER**, **whisper-base 15,9 %**, fatores de tempo real
  0,071 e 0,109, nenhuma saída degenerada. A doc do `/speech` passa a recomendar o base para
  português.
- **`prompt` no `/speech`: vocabulário esperado (nomes de cidade, produtos) para as duas rotas.**
  O Whisper recebe o texto atrás de `<|startofprev|>` (o `initial_prompt` do openai-whisper); o
  callback `server` recebe em `context.prompt`. O tokenizer ganhou o encode BPE de bytes, idêntico ao
  `tokenizers` do Hugging Face no vocabulário real do Whisper (`tokenizer.parity.test.ts`). Medido
  no whisper-base int8, nas mesmas 30 frases do FLEURS: WER de 15,9 % sem prompt, **11,2 %** com os
  nomes próprios das frases e 14,3 % com cidades que não aparecem, sem nenhuma saída degenerada
  (`PROMPT=… node scripts/bench-whisper-wer.mjs`).
- **`createSpeechToText<TServer>`: o servidor pode devolver mais que o texto.** Para backend que
  transcreve **e** interpreta (a busca por voz do transport devolve a rota pronta), `server` resolve
  na resposta inteira, `serverText` aponta o texto, e a resposta volta intacta em
  `SpeechResult.server` (`null` quando o aparelho respondeu). Sem isso, o app jogaria fora a
  interpretação do servidor e reenviaria o texto. Resposta que não é `string` sem `serverText` é
  recusada com um erro que diz o que passar.
- **`loadWhisper({ ortAssetsUrl })` e `configureOrtAssets` / `ortAssetUrls` reexportados pelo
  `/speech`.** O ONNX Runtime Web não embute os `.wasm`; num app empacotado a sessão falha com
  `Aborted(both async and sync fetching of the wasm failed)`. O `loadWhisper` aplica
  `env.wasm.wasmPaths` a partir da opção ou do `configureOrtAssets` global (o mesmo do `/tabular`).
  A doc do `/speech` ganhou o passo "Sirva o runtime", que faltava.
- **`ISOLATION=0` nos scripts de bench do Whisper**, para medir sem COOP/COEP (uma thread). whisper-base
  nas 30 frases do FLEURS: fator de tempo real 0,109 com threads, **0,248** sem, mesmo WER.
- **Plugin `tempestOrtAssets()` no `tempest-react-sdk/vite`.** Serve os `.wasm` do ONNX Runtime Web
  (`/speech`, `/tabular`, `/vision`) da origem do app: middleware no `vite dev` e emissão em
  `dist/ort/` no build, a partir do `onnxruntime-web` que o app instalou. Falha no boot nomeando o
  pacote ausente ou o arquivo que a versão instalada não traz. Substitui o passo "copie os
  binários" que a doc do `/tabular` mandava cada app fazer à mão, e que faltava na do `/speech`. Também
  configura `worker.format: "es"` (salvo escolha do app): com o default IIFE do Vite, o build de um
  app com `loadWhisper({ worker })` quebrava com `Invalid value "iife" for option "worker.format"`,
  achado adotando no transport-frontend.
- **`loadWhisper({ worker })` + `exposeWhisperWorker()`: Whisper fora da thread principal.** O
  backend WASM do ONNX Runtime calcula na thread que o chama, e na página a tela congelava a
  transcrição inteira. Medido no Chromium 159 (whisper-tiny int8, 11 s): **3 frames desenhados em
  724 ms na página contra 45 em 715 ms no worker**; numa thread, 2 contra 86 em ~1,42 s. Mesmo
  tempo e mesmo texto (`WHISPER_MODEL_DIR=… node scripts/bench-whisper-worker.mjs`). O arquivo do
  worker é uma linha; o `WhisperModel` devolvido tem a mesma interface, então o `createSpeechToText`
  (prazo, fallback) funciona igual. A gravação é decodificada na página (worker não tem
  `OfflineAudioContext`) e as amostras são transferidas sem cópia. O `env.wasm.proxy` do ORT não
  serve: transfere os buffers de entrada e o decoder reusa a saída do encoder a cada passo
  (`DataCloneError: An ArrayBuffer is detached`).
- **`loadWhisper({ persistStorage: true })`**: pede `navigator.storage.persist()` antes de baixar
  o modelo. Default `false`, como o resto do SDK, porque o Firefox responde com um prompt de
  permissão.
- **Silero VAD no `/speech` (#822): `loadSileroVad`, `createSpeechDetector`, `detectSpeechSegments`.**
  Detecção de fala por modelo (Silero v5, ~2 MB, MIT) no lugar do limiar de energia.
  `createSpeechDetector` tem o mesmo formato `{ speaking, stop }` do `monitorVoiceActivity`, sobre
  o `createPcmStream`; `detectSpeechSegments` porta o `get_speech_timestamps` do silero-vad. Os
  tamanhos de quadro e contexto (512 + 64) e os defaults de segmentação são constantes portadas da
  fonte. Medido em 10 frases do FLEURS `pt_br` com rótulo do sinal limpo, acurácia por quadro:
  ruído branco 0/5/10 dB **87,9/89,1/89,3 %** contra 60,9/64,4/61,4 % da energia com defaults;
  babble (fala de fundo) 74,2/70,7/77,3 % contra 59–63 %, com recall de 95–98 %; sinal limpo 89,5 %
  contra 63,6 %. Custo de 0,16 ms por quadro de 32 ms (WASM, 1 thread). Reprodução:
  `scripts/gen-vad-fixtures.py` + `scripts/bench-vad.mjs`. No Chromium, com microfone falso, o
  detector ligou no começo da fala, desligou depois de 1 s de silêncio e processou 281/281 quadros.
- **Classificação de som e executor genérico no `/speech` (#824, #821): `loadSoundClassifier`,
  `createSoundMonitor`, `loadAudioModel`.** YAMNet (521 classes do AudioSet, ~16 MB, Apache-2.0)
  na exportação tf2onnx, que recebe a onda crua e calcula o log-mel por dentro. Por isso o preset de
  log-mel do YAMNet que a #821 previa não é necessário. Conferido no modelo real (teste opt-in
  `YAMNET_MODEL_DIR`): tom de 1 kHz → "Beep, bleep" 0,92; silêncio → "Silence" 1,00; fala do FLEURS →
  "Speech" 0,73; 14 s em 146 ms (WASM, Node 24). `createSoundMonitor` classifica janelas de ~1 s a cada
  0,5 s, com média móvel e histerese por classe. `loadAudioModel` roda modelo próprio: decodifica,
  reamostra e, se pedido, calcula o log-mel com a `LogMelConfig` do treino; devolve as saídas como
  vieram. Parser de CSV (RFC 4180) para o class map, que tem nomes com vírgula entre aspas.

### Budgets

- **#820, medido com `npm run build && npx size-limit --json` sobre a `main` em `d9b1271` e sobre
  este branch**, bytes brotli: `ceiling: full barrel ESM` 182 391 → 184 251 (+1 860 B, teto 183 →
  184,8 kB); `ceiling: full barrel CJS` 216 224 → 218 381 (+2 157 B, teto 216,8 → 219 kB). Os bytes
  são o reamostrador, a decodificação e o `createPcmStream`; fatia nova `slice: audio PCM for
models` com 2 281 B (teto 2,4 kB). Nenhuma fatia existente variou mais que o ruído (≤ 41 B).

- **#823, medido com `npm run build && npx size-limit --json` sobre a `main` em `11c6d2d` e sobre
  este branch**, bytes brotli: `ceiling: full barrel ESM` 184 251 → 185 188 (+937 B, teto 184,8 →
  185,8 kB); `ceiling: full barrel CJS` 218 381 → 219 634 (+1 253 B, teto 219 → 220,3 kB); `tabular
entry` 4 795 → 4 944 (+149 B, o progresso de download, dentro do teto). Fatias novas: `slice:
on-device speech` 5 958 B (teto 6,3 kB, sem o `onnxruntime-web`) e `slice: log-mel spectrogram`
  1 276 B (teto 1,4 kB).
- **`prompt` do `/speech` medido com `npm run build && npx size-limit --json`**: `slice: on-device
speech` 5 958 → 6 376 B (teto 6 3 → 6 6 kB). Os bytes são o encode BPE (pré-tokenização e merges
  por rank) que o prompt precisa.
- **Worker do `/speech` medido com `npm run build && npx size-limit --json`**: `slice: on-device speech` 6 376 → 6 965 B (teto 6 6 → 7 2 kB) o cliente do worker que o `loadWhisper` carrega junto.
- **#822 medido com `npm run build && npx size-limit --json`**: fatia nova `slice: Silero VAD` com 3,569 B (teto 3,8 kB, sem o `onnxruntime-web`); as fatias existentes não mudam.

## [0.95.1] — 2026-11-26

### Corrigido

- **`<PerfHud>` passa a ser um único landmark.** Na 0.95.0 os blocos "Último toque" e
  "Interações" eram `<section>` nomeadas, ou seja, landmarks `region`: dois HUDs na mesma página
  repetiam três landmarks, e o axe da gallery subiu `landmark-unique` de 3 para 6 quando a seção
  `perf` ganhou um segundo HUD. Os blocos viraram grupos com o rótulo visível; o `<aside>` é o
  único landmark, e um segundo HUD recebe `aria-label` próprio, que substitui o título como nome.
- **`InteractionReport.spans` lista o pai antes dos filhos também com `mark()`.** Na 0.95.0 a
  ordem era por instante de início, e um `mark()` registra uma duração já medida, com início
  retroativo: dentro de um `span`, ele podia vir antes do pai (`["a/b", "a"]`, visto instalando a
  0.95.0 do npm num projeto limpo), e o `<PerfHud>` desenhava o filho acima do pai. A ordem agora é
  a de abertura; `startMs` continua sendo o instante real.
- A seção `perf` da gallery abre com um HUD alimentado por um relatório gravado dos próprios
  botões no Chromium 159, e o `docs-shots` remove `getBattery` e `PressureObserver` junto das
  outras fontes de variação: a captura da doc mostra a cascata completa e não muda entre execuções
  (segunda rodada do `npm run docs:shots -- --only=perf --check`: 0 mudanças).

## [0.95.0] — 2026-11-26

### Adicionado

- **`createPerfMonitor`: tempo por etapa de cada interação, custo de CPU e bateria, no mesmo
  relatório, em dev e em produção.** `perf.trace("checkout")` abre um trace; `span` /
  `spanSync` / `mark` registram etapas aninhadas (`pagar/cobrar`), cada uma com `startMs`,
  `durationMs`, `failed` e `longFrameMs` (a parte dos frames longos ≥ 50 ms que a sobrepõe,
  via `long-animation-frame`, com fallback para `longtask`). `end()` devolve o
  `InteractionReport` com `cpu.peakPressure` (Compute Pressure), bateria no início e no fim, e
  `input` — o gesto que disparou o trace, quebrado em atraso de input / handler / pintura (Event
  Timing). A bateria vira **taxa de descarga da sessão em %/h**, medida de degrau a degrau de 1 %:
  o navegador não resolve o custo de uma interação isolada, e a doc diz isso. Toda etapa vira um
  `performance.measure()` numa trilha "Tempest" do DevTools (`devtools: false` desliga). Em
  produção, `sampleRate` + `onReport` e `perfReportToEvent(report)` achatam o relatório num
  `TelemetryEvent` (`span.<path>.ms`, `longFrameMs`, `inputDelayMs`…), com `null` onde o navegador
  não expõe. `usePerfMonitor(monitor)` assina o snapshot via `useSyncExternalStore`. APIs sondadas
  no Chromium 159 com Playwright (`PerformanceObserver.supportedEntryTypes`, `typeof
navigator.getBattery`, `typeof PressureObserver`) em 26/11/2026; Safari/Firefox ficam com tempo
  e latência de toque, o resto `null`.
- **`<PerfHud>`**: overlay apresentacional do monitor — bateria e %/h, pressão de CPU, latência do
  último toque em barra empilhada e cascata das últimas interações por etapa. `<details>` nativo,
  fechado por padrão; `position` nos quatro cantos ou `"inline"`; textos PT-BR substituíveis por
  `labels`. Seção `perf` na gallery com interações reais. Doc nova:
  `docs/perf-monitor.md` (+ `.en.md`).

### Corrigido

- **CSS do SDK agora usa Cascade Layers (`@layer tempest.reset, tempest.components,
tempest.utilities;`) para que overrides do app vençam sempre com a mesma especificidade (#809).**
  Como cada módulo de componente importa seu `styles/component/<X>.css` como efeito colateral, a
  folha do componente pode entrar no documento depois do CSS do app (inclusive em rotas lazy ou
  mesmo quando `styles.css` já foi importado no entry) e vencer classes passadas em
  `className`/`wrapperClassName` no empate de especificidade. Agora `reset`/`scoped` entram em
  `tempest.reset`, componentes/grupos em `tempest.components` e `utilities.css` em
  `tempest.utilities`, colocando qualquer regra sem `@layer` do app acima sempre e preservando
  `reset < components < utilities` dentro do SDK. As folhas de tokens (`tokens.css` e `inverse.css`)
  ficam intencionalmente fora de `@layer` para que um `:root` do app não esmague
  `[data-tempest-theme="dark"]` nem `[data-tempest-tone="inverse"]`. Guard adicionado em
  `scripts/check-dist-guards.mjs` e validação em browser real em `e2e/css-cascade-layers.spec.ts`.
- **`SearchBar` ganhou a prop `fullWidth`** (#809), removendo o teto padrão de `360px` do wrapper
  no mesmo padrão de `Button`, `SegmentedControl`, `ShareButton` e `Center`.
- **`TrajectoryMap` com `tileUrl` agora desenha tiles `{z}/{x}/{y}` direto no SVG e respeita
  `markers` / `onMarkerClick` (#808).** Antes, `dist/geo/leaflet-map.js` chamava
  `import(/* @vite-ignore */ "leaflet")`, o que impedia o Vite de reescrever o especificador e
  mostrava sempre `"Leaflet não encontrado"` mesmo com `leaflet` instalado; além disso,
  `<LeafletTrajectory>` não recebia `markers` nem `onMarkerClick` e enquadrava em `[0, 0]` quando
  `points` era vazio. O `TrajectoryMap` agora usa o mesmo motor de tiles nativo (`fitLiveView`,
  `projectLive`, `tilesForView`, `kmPerPixel`) do `LiveRouteMap`, adiciona a prop opcional
  `tileMaxZoom` (default `19`), renderiza `tileAttribution` e usa `role="region"` quando há
  `onMarkerClick`. O peer opcional `leaflet` (e sua checagem no `tempest doctor`) foi removido.

### Budgets

- **`createPerfMonitor` + `<PerfHud>`, medido com `npm run build && npx size-limit --json` sobre a
  `main` em `566eac4` e sobre este branch**, bytes brotli: `ceiling: full barrel ESM` 178 937 →
  182 488 (+3 551 B, teto 179,4 → 183 kB); `ceiling: full barrel CJS` 212 021 → 216 249 (+4 228 B,
  teto 212,6 → 216,8 kB); `styles.css` 32 851 → 33 574 (+723 B, teto 32,9 → 33,7 kB). Os bytes são
  o monitor (trace, long frames, pressão, bateria, Event Timing) e a folha do HUD; nenhuma fatia
  existente importa o módulo. `slice: auth screens` 9 285 → 9 303 (+18 B, teto 9 300 → 9 350 B):
  ruído de brotli/ordem de módulos, que nas outras fatias foi de −15 a +37 B — a fatia já estava a
  15 B do teto na `main`. Fatias novas: `slice: perf monitor` 2 350 B (teto 2,45 kB) e
  `slice: PerfHud` 4 408 B (teto 4,6 kB).
- **#809, medido com `npm run build && npx size-limit --json` sobre a `main` em `5be3750` e sobre
  este branch**, bytes brotli: `styles.css` 32 886 → 32 862 (−24 B); `styles/core.css` 3 307 →
  3 335 (+28 B); `styles: foundation without the global reset` 3 052 → 3 073 (+21 B);
  `styles: a typical app (core + 12 components)` 9 337 → 9 668 (+331 B); `utilities.css` 1 360 →
  1 386 (+26 B); `styles/forms.css` 6 354 → 6 407 (+53 B, teto 6,4 → 6,5 kB); `ceiling: full barrel
ESM` 178 579 → 178 937 (teto 179,4 kB, sem mudança); `ceiling: full barrel CJS` 211 912 → 212 021
  (teto 212,6 kB, sem mudança). Os +53 B em `styles/forms.css` compram o embrulho em
  `@layer tempest.components` e a regra `.fullWidth` do `SearchBar`.
- **#808, medido com `npm run build && npx size-limit --json` sobre a `main` em `ec1d50b` e sobre
  este branch**, bytes brotli: `slice: geo` 3 810 → 3 387 (−423 B); `slice: LiveRouteMap`
  9 296 → 9 262 (−34 B); `ceiling: full barrel ESM` 179 263 → 178 673 (−590 B);
  `ceiling: full barrel CJS` 212 483 → 211 864 (−619 B). Nenhum teto precisou subir.

## [0.94.0] — 2026-11-23

### Adicionado

- **`useShare()`, `ShareActions`, `ShareButton` e `whatsAppShareUrl` — divulgar um link com
  prévia no WhatsApp** (#800). O fluxo que cada app reescrevia em volta do `share()`, tirado do
  BusCar (TempestTecnology/transport-frontend#217).
- **`useShare()`** devolve `{ canShare, canShareFiles, share, copyLink, prefetchImage }`. O
  `share(content)` **nunca rejeita** e resolve `"shared"`, `"cancelled"`, `"unsupported"` ou
  `"failed"`: `AbortError` é `"cancelled"`, e um `NotAllowedError` vira `"failed"` com o erro em
  `onError` — não `"unsupported"`, que faria o app esconder o botão num navegador que compartilha.
  A imagem (`imageUrl`) só é baixada onde `canShare({ files })` aceita (perguntado com um PNG
  vazio, antes de qualquer request), vai como `File` com o link dentro do texto, e qualquer falha
  — rede, não-2xx, tipo recusado, mais de `imageTimeoutMs` (3 s) — compartilha sem ela. O
  `prefetchImage` existe porque a ativação do clique expira: medido no Chromium 159 headless do
  Playwright, `navigator.userActivation.isActive` continua `true` depois de um `await fetch` de
  4,5 s e vira `false` depois de 5,5 s, em desktop e com emulação de Pixel 7.
- **`ShareActions`**: WhatsApp (`<a>` para `wa.me/?text=…`), folha do sistema (só onde
  `navigator.share` existe) e "Copiar link" (Clipboard API → `execCommand` → campo selecionado).
  **`ShareButton`**: um botão só — folha do sistema onde existe Web Share, link `wa.me` rotulado
  "Compartilhar no WhatsApp" onde não existe. A escolha é **por capacidade**, nunca por user
  agent. Textos por `tempest.share.*` no `TEMPEST_MESSAGES` (pt-BR e en).
- **`whatsAppShareUrl(text)`** em `/br`: `https://wa.me/?text=…`, o link sem destinatário que
  abre o seletor de conversa. `whatsAppUrl` continua exigindo número.
- Receita **"Compartilhar com prévia no WhatsApp"** (`docs/recipes/share-whatsapp.md`), com a
  página Open Graph no backend (tempest-fastapi-sdk#814) e o nginx.

### Corrigido

- **`useClipboard` reportava cópia quando o navegador recusava.** O fallback ignorava o retorno de
  `execCommand("copy")`, então um `false` virava `copied: true`; e uma Clipboard API que
  **rejeita** (navegador interno sem permissão) ia direto para `false` sem tentar o
  `execCommand`. Agora `useClipboard`, `InstallCopyLink` e `useShare().copyLink` usam a mesma
  cadeia (a do `InstallCopyLink`, extraída): Clipboard API → `execCommand` honrando o retorno.
- **`captureFrame` lia o vídeo antes de ele ter um frame legível** (#795). O Chromium sobe o
  `readyState` — e dispara `loadeddata` — antes de o player ter um frame que o `createImageBitmap`
  consiga ler, e a captura saía com `ImageDecodeError` ("The image source is not usable"). Era
  raro com `preload="auto"` (2 de 30 leituras dentro do `loadeddata`, legíveis 11–94 ms depois) e
  **permanente** com vídeo pausado em `preload="metadata"`, que nunca decodifica frame sozinho.
  Agora, quando a leitura é recusada, um vídeo pausado recebe **um** seek para a posição onde já
  está (dispara `seeking`/`seeked`, não move o player) e a leitura se repete a cada ~16 ms,
  honrando `signal` e `timeoutMs`; esgotado o prazo sai `FrameSeekError` com o `readyState` e a
  rejeição original em `cause`. Outras falhas de leitura seguem imediatas. Medido com N=60 no
  Chromium do Playwright (captura de `preload="metadata"` no `loadedmetadata`): 60/60 falhas antes,
  0/60 depois. Estrangular CPU (`Emulation.setCPUThrottlingRate`, como no #680) **não** reproduz
  (0/30 a 20×): a corrida é a página à frente do pipeline de mídia.
- **`create-tempest-auth.restore-tabs.test.ts` deixa de gerar `SessionSupersededError` não
  tratado sob carga (#803).** Defeito do teste, não do SDK: o último caso guardava as promises de
  `tab1.restore()`/`tab2.restore()` sem handler durante o `setTimeout` de 7 ms e o `logout()`, e a
  de `tab1` às vezes rejeitava antes do `await expect(first).rejects`. Medido com um
  `process.on("unhandledRejection")` que identifica a promise: 239 rejeições soltas em 48 000
  execuções (3 rodadas de 16 cópias × 1000 do caso, 16 processos de CPU ocupada em 24 núcleos),
  **todas** na promise devolvida ao teste e **nenhuma** em promise interna do SDK (`trackSignIn`
  já aguarda a sua, e `awaitLogins` usa `Promise.allSettled`). O caso agora observa as duas com
  `Promise.allSettled` no instante em que começam: 0 em 48 000 no mesmo método. Sem mudança no
  pacote publicado.

### Budgets

- **#795, medido com `npm run build && npx size-limit --json` sobre a `main` em `0423868` e sobre
  este branch**, bytes brotli: `slice: imaging — captureFrame alone` 2 372 → 2 566 (teto 2,5 → 2,7
  kB); `imaging entry` 3 637 → 3 833 (teto 5 kB, sem mudança). Os bytes compram a leitura que
  espera o primeiro frame legível e o seek que o destrava.
- **Medido com `npm run build && npx size-limit --json` sobre a `main` em `6541473` e sobre este
  branch**, bytes brotli: `ceiling: full barrel ESM` 177 629 → 179 263 (teto 177,8 → 179,4 kB);
  `ceiling: full barrel CJS` 210 283 → 212 483 (teto 210,7 → 212,6 kB). Os bytes compram dois
  componentes, um hook e uma tabela de textos; ninguém importa o barrel inteiro.
- Fatias novas: `{ useShare }` 1 055 B (teto 1,2 kB); `{ ShareActions, ShareButton }` 3 748 B (teto
  4,2 kB). `slice: WhatsApp deep link` passa a importar `whatsAppShareUrl` também: 223 → 253 B
  (teto 300 B, sem mudança). `{ Button }` continua 1 388 B.

## [0.93.0] — 2026-11-23

### Segurança

- **`createTempestAuth`: desfazer um `login()` cujo `mePath` falhou não revoga nem limpa mais a
  sessão que outra aba acabou de instalar** (auditoria run-19 §3.1, regressão do #752). O desfazer
  do #748 revogava e limpava o que o armazenamento compartilhado guardava sem antes segui-lo, como o
  `logout()` faz desde o #524. Com a aba 1 em `login(A)` esperando o `/me`, a aba 2 entrando como B
  e o `/me` da aba 1 falhando antes de o evento `storage` chegar, medido na 808393e: o `logoutPath`
  recebia `Bearer tok-A` com `ref-B`, o armazenamento ficava `{ user: null, token: null }` sem
  refresh token e a aba 2 rodava `onSessionEnd` `"logout"` com `elsewhere: true` — B saía de todas
  as abas e era revogado no servidor. O mesmo valia para `restore()` e para o modo cookie. O
  `fetchUser` agora segue o armazenamento também na falha, como já fazia no sucesso: a entrada
  substituída por outra aba termina com `"switch"` e `elsewhere: true`, o `login()` rejeita com
  `SessionSupersededError` e a sessão de B não é revogada nem limpa. Entrada sozinha cujo `/me` falha continua
  sendo desfeita
  (`npx vitest run src/auth/create-tempest-auth.undo-sign-in-tabs.test.ts`; três dos cinco testes
  falham sem a correção).

### Budgets

- **Auditoria run-19 §3.1, medido com `npm run build && npx size-limit --json` sobre a `main` em
  `808393e` e sobre este branch**, bytes brotli: `ceiling: full barrel CJS` 210 503 → 210 553 (teto
  210,6 kB, dentro); `ceiling: full barrel ESM` 177 722 → 177 399 (teto 177,8 kB, dentro). Nenhum
  teto mudou; as fatias não se mexeram.
- **`createOfflineSync` com `attachments`: o dono da entrada é conferido de novo durante o upload
  dos anexos** (regressão do #794, auditoria de segurança run-19). O `push()` conferia
  `ownership(entry)` uma vez e depois aguardava o upload dos anexos, cujo `isCurrent` só olhava a
  geração da sessão, e chamava o `deliver` sem nova conferência; na 0.92.0 a conferência era seguida
  de forma síncrona pelo `deliver`. Uma troca de conta durante a janela do upload — noutra aba, ou num
  login depois do token vencido sem `resetWatermark()`/`clearOutbox()` — mandava os arquivos que
  faltavam e a entrada de carlos com a sessão de ana (ou sem sessão). Agora o `isCurrent` exige
  também `ownership(entry) === "deliver"`, lido depois de cada `await` da fase (`list`, `upload`,
  import do cliente tus, cada upload) e logo antes do `deliver`; quando a entrada deixou de ser do
  principal atual, ela segue o `foreignEntries` como na conferência de antes: `"hold"` conta em
  `summary.held` e segura as próximas entradas do registro, `"drop"` apaga sem envio e conta em
  `summary.dropped`. O `getPrincipal` do motor passa a valer também para o upload cujas opções não
  trazem `getPrincipal` nem o `getToken` do preset, então o arquivo em envio para antes do próximo
  chunk com `ResumableUploadSupersededError` em vez de terminar com o token da conta nova. Efeito
  colateral: um registro de retomada gravado pela 0.93.0 com binding só de `getToken` recomeça uma
  vez. Medido com `npx vitest run src/offline/create-offline-sync.attachments-owner.test.ts`: na
  `main` 6 de 7 casos reprovam (`POST@ana`, `PATCH@ana`, `deliver:v1@ana`, `deliver:v1@null`); o
  controle (troca antes do flush) passa nos dois lados.

### Budgets

- **Re-checagem do dono no upload de anexos, medido com `npm run build && npx size-limit --json`
  sobre a `main` em `808393e` e sobre este branch**, em bytes brotli: `slice: offline + PWA surface`
  6 091 → 6 239 (teto 6.2 kB → 6.3 kB); `ceiling: full barrel CJS` 210 503 → 210 634 (teto 210.6 kB
  → 210.7 kB). `ceiling: full barrel ESM` 177 722 → 177 701, teto mantido.

### Adicionado

- **`StorageFullError` e `isQuotaExceededError`: escrita do `OfflineStore` recusada por falta de
  espaço vira um erro tipado** (parte de #726). Toda escrita do store (`put`, `bulkPut`, `update`,
  `updateMany`, `delete`, `clear`) — e por tabela o `createOfflineDatabase`, e o `enqueue` do
  `createOfflineSync`, cuja outbox é um store — rejeita com `StorageFullError`, com o erro original
  em `cause`, para o app avisar "memória cheia, sincronize antes de continuar". A issue dizia que o
  erro saía como `QuotaExceededError` cru; medido no Chromium 159 com a cota da origem em 1 MiB
  (`Storage.overrideQuotaForOrigin`) e um registro de 4 MiB, as quatro escritas rejeitavam com o
  **`AbortError`** do Dexie, com o `QuotaExceededError` só no `inner`: a cota é cobrada no commit.
  Testar `name === "QuotaExceededError"` não pegava nenhuma. `isQuotaExceededError` reconhece essa
  forma, o `QuotaExceededError` do Dexie e do navegador, `BulkError`/`ModifyError` com a cota em
  `failures` e cadeias de `cause`, e serve para escrita feita por `raw`/`db`, que não converte
  (`npx vitest run src/offline/create-offline-store.quota.test.ts src/offline/storage-full-error.test.ts`).
  A receita [App de campo offline](docs/recipes/field-app-offline.md) separa "memória cheia" de
  "foto ruim" no `catch` da câmera.
- **`<StorageUsage>`: exibe uso, quota e bytes pendentes de envio do armazenamento do navegador**
  (parte de #726). Recebe tudo por prop (`usage`, `quota`, `pendingBytes`, `persisted`, `warnAt`,
  `onRequestPersist`) e não lê `navigator.storage` sozinho: o app decide o limite e o momento de
  pedir persistência. Mostra "X de Y usados · Z pendentes de envio" (bytes por `formatBytes`), avisa
  quando `usage / quota >= warnAt` e quando há pendências num armazenamento não permanente, e troca a
  barra por uma frase quando o navegador não informa os números (`null`). A barra é `role="meter"`
  com `aria-valuetext`; os avisos, `role="status"`. A seção 4 de [PWA](docs/pwa.md) troca o medidor
  escrito à mão (`<progress>` + `toFixed`) pelo componente. Doc em
  [Status & feedback](docs/components/feedback.md#storageusage) e cenários na seção `pwa` da
  gallery.
- **`createQueryClient(defaultOptions?)`: o `QueryClient` com os defaults do SDK, para usar fora do
  React** (#741). O `QueryProvider` criava o client por dentro e o deixava preso lá; o app que
  precisava dele no `onSessionEnd` (`queryClient.clear()`), no `persistQueryClientOffline` ou num
  prefetch fazia `new QueryClient({ … })` e redigitava `STALE_TIME.DEFAULT`, `CACHE_TIME.DEFAULT`,
  `shouldRetryQuery`, `refetchOnWindowFocus: false` e `mutations.retry: 0` — a receita
  [app de gestão](docs/recipes/example-management-app.md) fazia exatamente isso. O `QueryProvider`
  passa a criar o seu client por ela, então os dois não divergem. O `networkMode` continua o
  `"online"` do TanStack, de propósito (abaixo).
- **`useDeleteMany(resource, options?)` e `DataProvider.deleteMany` (opcional)** (#715). Excluir uma
  seleção com um `useDelete().mutateAsync` por id custava uma invalidação por id, e cada uma refazia
  o `GET` da lista montada: medido com 10 ids, 10 `invalidateQueries` e 10 `getList`
  (`npx vitest run src/data/use-resource.test.tsx -t "ten ids"` fixa o depois: 1 e 1). O hook
  invalida a lista uma vez e resolve com `{ deleted, failed }`, cada id com o próprio resultado; só
  rejeita quando a chamada do provider inteira falha. `createDataProvider` implementa `deleteMany`
  como um `DELETE` por id em paralelo; provider escrito à mão sem ele continua compilando, e o hook
  cai no mesmo `deleteOne` por id. A receita [Painel CRUD](docs/recipes/admin-crud.md) troca o
  `Promise.allSettled` sobre `mutateAsync` pelo hook.
- **Doc: query que lê só o IndexedDB leva `networkMode: "always"`** (#723), com a medição. Offline,
  no `networkMode` padrão a `queryFn` rodou **0** vezes (`pending`/`paused`); com `"always"` ou
  `"offlineFirst"`, 1 vez e `success` (`npx vitest run src/query/create-query-client.test.tsx`). A
  issue estava certa sobre a causa; a proposta de expor a opção no `QueryProvider` já estava
  atendida (`defaultOptions.queries.networkMode` sempre funcionou), e trocar o default do client
  inteiro faria as queries que vão à rede dispararem offline e falharem em vez de pausar. O SDK não
  tem hook de leitura do IndexedDB em que a opção pudesse morar; as receitas offline apontam para a
  seção nova de [Query](docs/query.md).

### Corrigido

- **`useCreate`/`useUpdate`/`useDelete`: o `onSuccess` do app não anula mais a invalidação do
  cache** (#699). Os hooks montavam o próprio `onSuccess` e espalhavam `...options` **por cima**:
  com `onSuccess` do app, medido **0** chamadas a `invalidateQueries` nos três, e a lista ficava
  velha depois de criar, editar ou excluir — contra a doc, que prometia o callback "depois da
  invalidação". Agora o `onSuccess` do app é separado das opções e roda depois de o SDK disparar a
  invalidação; o valor que ele devolve volta ao TanStack, então um `onSuccess` assíncrono ainda
  segura o `isPending`. A receita [Painel CRUD](docs/recipes/admin-crud.md) deixa de apresentar o
  `mutate(vars, callbacks)` como contorno.
- **`listQueryKey(resource)` sem `params` invalida todas as listas do recurso** (#700). Devolvia
  `["data", resource, "list", undefined]`, e o quarto elemento `undefined` não casa por prefixo:
  `invalidateQueries({ queryKey: listQueryKey("posts") })` — o exemplo da doc — alcançava **0** das
  listas montadas com paginação. Agora devolve `["data", resource, "list"]`; com `params`, a chave
  não muda. Os hooks passam a invalidar por `listQueryKey(resource)` em vez do literal. Efeito
  colateral: a chave do `useList(resource)` **sem** params muda de hash, então essa entrada de um
  cache persistido pela versão anterior não é reaproveitada (um fetch, uma vez).

### Corrigido

- **`<SyncStatusBadge sync={...}>` aceita o motor tipado** (#718). A prop era
  `OfflineSync<unknown>`, e o motor é invariante no payload (o `enqueue` o recebe como parâmetro):
  com `strict`, todo `OfflineSync<Visit>` reprovava com TS2322 em `sync={...}` — reproduzido com
  `npx tsc --noEmit -p tsconfig.json` sobre um arquivo com `createOfflineSync<Visit>`. A prop passa a
  ser `SyncStatusSource` (`Pick<OfflineSync<unknown>, "getState" | "subscribe">`, exportado da
  raiz), só o que o badge lê. `useSyncStatus` recebe o mesmo tipo e **perde o parâmetro de tipo**
  `TPayload`, que nada lia: quem escrevia `useSyncStatus<Visit>(sync)` tira o `<Visit>`. A receita
  **App de campo offline** troca o contorno (`useSyncStatus` + `tone`/`pending`) por
  `sync={visitSync}`. O exemplo de `docs/components/feedback.md` com `OfflineSync<Nota>` passava no
  guard só porque o `@/` não resolve lá (#691); agora ele compila de verdade.
- **Doc: `store.save(...)` não existe** (#719). Os exemplos de conflito em `docs/offline-sync.md`
  e `docs/pwa.md` (PT e EN) e o JSDoc de `lastWriteWins`/`higherVersionWins`/`createOfflineSync`
  chamavam `save`/`remove`, que o `OfflineStore` não tem — é `put`/`delete`. A issue dizia que os
  blocos não tinham `import`; tinham. O guard os compilava, mas `store`/`analyses` não estavam
  declarados, e o "Cannot find name" (TS2552) e o `dto` implícito (TS7006) caem no filtro de
  fragmento — o `.save` nunca era checado. Os blocos agora criam o store com `createOfflineStore`, e
  o guard reprova `save` (TS2339) se ele voltar.
- **JSDoc do `useOfflineSync` passava `syncing`/`phase` ao `<SyncStatusBadge>`** (#720), props que
  ele não tem (TS2322); em JS puro o badge ficava em `idle` com pendências na fila. O `@example`
  agora usa `sync={notesSync}` e o `flush` do hook.
- **`createOfflineSync({ coalesce })`: edições do mesmo registro saem num `deliver` só** (#725).
  Medido antes da mudança: um `create` seguido de nove `update` do mesmo registro chamava o
  `deliver` **10 vezes** (`npx vitest run src/offline/create-offline-sync.coalesce.test.ts`, caso
  "still delivers one request per entry when coalesce is off"). Com `coalesce: true`, cada
  sequência de `create`/`update` de um registro (mesmo dono) vira **uma** entrega com o `op`, o
  `id` e o `attempts` da entrada mais antiga e o `payload` da mais nova; com uma função
  `(acumulado, proximo) => payload` o app junta patches parciais. `delete` nunca entra no fold e
  fecha a sequência, entradas de donos diferentes não se juntam, e o fold acontece na entrega — o
  que foi enfileirado com o registro no ar fica para o próximo flush em vez de ser apagado junto.
  `SyncRunSummary.coalesced` conta as entradas absorvidas; na falha só a mais antiga ganha
  `attempts` e as outras contam em `deferred`. Tipo novo `OutboxCoalesce`. Default `false`: sem a
  opção, nada muda. A receita **App de campo offline** liga a opção.

### Budgets

- **Budgets remedidos sobre a soma com a `main` ao mergear #794** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 177 722 B (teto 177.1 kB → 177.8 kB); `ceiling: full barrel CJS` 210 503 B (teto 209.8 kB → 210.6 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #792** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 177 041 B (teto 176.6 kB → 177.1 kB); `ceiling: full barrel CJS` 209 749 B (teto 209.3 kB → 209.8 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #793** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 176 472 B (teto 176.4 kB → 176.6 kB); `ceiling: full barrel CJS` 209 191 B (teto 208.7 kB → 209.3 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #765** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 175 424 B (teto 175.1 kB → 175.5 kB); `ceiling: full barrel CJS` 207 557 B (teto 207 kB → 207.7 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #764** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 175 039 B (teto 173.9 kB → 175.1 kB); `ceiling: full barrel CJS` 206 910 B (teto 205.6 kB → 207 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #765** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 174 283 B (teto 173.9 kB → 174.4 kB); `ceiling: full barrel CJS` 206 043 B (teto 205.6 kB → 206.1 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #763** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 173 758 B (teto 173.7 kB → 173.9 kB); `ceiling: full barrel CJS` 205 543 B (teto 205.4 kB → 205.6 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #762** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 173 559 B (teto 173.3 kB → 173.7 kB); `ceiling: full barrel CJS` 205 275 B (teto 204.9 kB → 205.4 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **#726 (`StorageFullError`), medido com `npm run build && npx size-limit --json` sobre a `main` em
  `9770a39` e sobre este branch**, em bytes brotli: `slice: offline + PWA surface` 5 366 → 5 577
  (teto 6 kB, dentro); `ceiling: full barrel ESM` 173 112 → 173 276 (teto 173,3 kB, dentro);
  `ceiling: full barrel CJS` 204 565 → 204 726 (teto 204,9 kB, dentro). `slice: device capture`
  5 744 → 5 757 passou do teto de 5,75 kB sem carregar código novo: o bundle do size-limit dessa
  fatia tem os **mesmos 17 134 bytes** minificados nos dois lados, e só os nomes curtos que o esbuild
  dá a quatro identificadores mudam (`C`/`I` → `E`/`F`), o que muda o brotli em 13 B (conferido com
  `npx size-limit --save-bundle <dir>` com só essa entrada no `.size-limit.checks.json`, e `diff`
  dos dois `index.js`). Teto 5,75 → 5,8 kB.
- **`<StorageUsage>` (parte de #726), medido com `npm run build && npx size-limit --json` sobre a
  `main` em `6a716c5` e sobre este branch**, bytes brotli: `ceiling: full barrel ESM` 173 112 →
  173 576 (teto 173,3 → 173,6 kB); `ceiling: full barrel CJS` 204 565 → 205 444 (teto 204,9 →
  205,5 kB); `styles.css` 32 526 → 32 658 (teto 32,6 → 32,7 kB). Os bytes são o componente novo e a
  folha dele; nenhuma fatia existente o alcança.
- **Budgets remedidos sobre a soma com a `main` ao mergear #752** (`npm run build && npx size-limit --json`): `ceiling: full barrel CJS` 204 834 B (teto 204.8 kB → 204.9 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #756** (`npm run build && npx size-limit --json`): `ceiling: full barrel CJS` 204 660 B (teto 204.5 kB → 204.8 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #753** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 173 161 B (teto 172.8 kB → 173.3 kB); `ceiling: full barrel CJS` 204 436 B (teto 204.3 kB → 204.5 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **#725, medido com `npm run build && npx size-limit --json` sobre a `main` em `71727a7` e sobre
  este branch**, em bytes brotli: `slice: offline + PWA surface` 5 061 → 5 298 (teto 6 kB, dentro);
  `ceiling: full barrel ESM` 172 596 → 172 765 (teto 172,7 → 172,8 kB); `ceiling: full barrel CJS`
  203 908 → 204 290 (teto 204 → 204,3 kB). Os bytes são o agrupamento e o fold do `coalesce`.
- **`createOfflineSync`: `foreignEntries: "hold"` para aparelho compartilhado** (#724). Com
  `getPrincipal`, a entrada de outro dono era sempre apagada sem envio (`summary.dropped`):
  reproduzido em 22/11/2026 (`npx vitest run src/offline/create-offline-sync.owner.test.ts`), o
  técnico A enfileira 3 vistorias e sai (`held: 3`), B entra e sincroniza (`dropped: 3`), A volta e
  nada é entregue — fila zerada. Com `foreignEntries: "hold"` a entrada de outro dono fica na fila
  (`summary.held`) e sai quando ele entrar de novo, com a sessão dele; o padrão continua `"drop"`.
  Em nenhuma das duas ela sai com a sessão de outra pessoa. `pendingCount()`/`SyncState.pending`
  contam as seguradas. A receita **App de campo offline** liga a opção e troca o `ConfirmDialog` do
  logout por um botão simples.
- **`OfflineStore.listBy(índice, valor, owner?, options?)`** (#728). Lista por outro campo indexado
  pelo índice do IndexedDB, ainda presa ao dono, com as mesmas `ListOptions` do `list`. A issue dizia
  que o store "não lista por outro índice"; listava, por `list(owner, { filter })`, mas lendo todo
  registro do dono — medido em 22/11/2026 com 2000 fotos de 2 donos, o predicado rodou 1000 vezes
  para achar 20. E o contorno da receita, `photos.raw.where("visit_id")`, usava o índice mas **não**
  o dono: devolvia as fotos de outro técnico com a mesma visita. Índice não declarado rejeita com o
  `SchemaError` do Dexie. Disponível também nos stores do `createOfflineDatabase`.

### Corrigido

- **`createOfflineSync`: uma entrada segurada segura as seguintes do mesmo registro.** Com
  `getPrincipal`, a entrada do dono segurada enquanto ninguém está logado não bloqueava as
  seguintes do mesmo registro: uma edição feita deslogado era entregue **antes** da do dono, e a
  dele, mais velha, a sobrescrevia no servidor quando ele voltasse — a mesma perda silenciosa que a
  ordem por registro existe para evitar. Agora a entrada segurada bloqueia o registro como uma
  falha, e as seguintes contam em `summary.deferred`. Fixado em
  `create-offline-sync.owner.test.ts` ("does not deliver a signed-out edit ahead of the owner's held
  edit of the same record"), que falha sem a correção.

### Budgets

- **#724 + #728, medido com `npm run build && npx size-limit --json` sobre a `main` em `71727a7` e
  sobre este branch**, bytes brotli: `ceiling: full barrel CJS` 203 908 → 204 155 (teto 204 →
  204,2 kB); `ceiling: full barrel ESM` 172 596 → 172 695 (teto 172,7 kB, dentro); `slice: offline +
PWA surface` 5,06 → 5,14 kB (teto 6 kB, dentro). Os bytes são o `listBy` e a política
  `foreignEntries`.

### Segurança

- **`createApiClient`: 401 de request sem token cujo `refresh` falha depois de `login(B)` não
  desloga mais B** (#696, auditoria run-18 §3.1). O `catch` em volta do `refresh()` só recusava o
  401 quando outra sessão tinha sido instalada desde a tentativa, e essa checagem começava por
  `sessionEndedSince`, que devolve `false` para toda tentativa sem token. Num `ApiClient` próprio
  (sem `createTempestAuth`), uma request deslogada que levava 401 disparava o `refresh`; se o
  `login(B)` terminava durante ele e o refresh falhava, o cliente chamava `onUnauthorized` — e o
  `() => logout()` da doc encerrava a sessão de B por uma request anterior a ela. A checagem agora
  usa `epochMovedSince`, que conta tentativas com e sem token: a request rejeita com
  `SessionSupersededError` e `onUnauthorized` não roda. O refresh que falha sem ninguém entrar
  continua deixando o 401 e chamando `onUnauthorized` (#646). O preset `createTempestAuth` não era
  afetado.

### Corrigido

- **`createTempestAuth`: `login()` cujo `mePath` falha não deixa mais token instalado com usuário
  `null`** (#748). O `login()` instalava o token e o refresh token e só então buscava o usuário; se
  o `GET` do `mePath` falhava, ele rejeitava com o erro, mas a sessão ficava — medido na 71727a7
  com um `/me` respondendo 500: `token: "tok-B"`, `user: null`, `isAuthenticated: true` e
  `tempest-auth-refresh` guardado. Um guard que olha só o token (ou o `isAuthenticated`) deixava
  entrar uma sessão sem usuário. Agora a entrada é desfeita antes de o `login()` rejeitar: o refresh
  token novo é revogado (`logoutPath`, modo body), store e refresh token são limpos e o
  `onSessionEnd` roda com `"expired"` para ela. Vale para `restore()` e para a troca de conta que um
  `refresh()` detecta, que passam pelo mesmo caminho. Um `SessionSupersededError` no `/me` continua
  sem mexer na sessão instalada por quem a moveu. A receita "Exemplo integrado: app de gestão" (PT
  e EN) explica que o guard de token e usuário cobre só o instante antes do `/me` responder.

### Corrigido

- **Scaffold: o guard do `/dashboard` reage ao logout** (#738). O `src/routes.tsx` do
  `create-tempest-app` lia a sessão com `guard: () => useAuth.getState().isAuthenticated`, que não
  assina a store. O layout re-renderiza no logout, mas o React Router devolve ao `<Outlet />` o
  mesmo elemento da última troca de rota, então o React pula a subárvore guardada e o guard não
  roda de novo. Medido num app gerado da 0.92.0 (`vite` + Chromium headless, script
  `@playwright/test`: login de demonstração → `/dashboard` → Logout): a URL continuava
  `/dashboard` e a tela mostrava `Signed in as ().`; com o guard por hook, a mesma sequência termina
  em `/login`. O template agora usa `guard: function useSignedIn() { return
useAuth.use.isAuthenticated(); }` (nomeada `use…` por causa do `react-hooks/rules-of-hooks`), e
  vale também para o `401` que chega no `onUnauthorized`. A causa não estava só no template: o
  tutorial (`routing`, `state`, `auth-flow`), `routing.md`, `state.md`, o README e a docstring do
  `defineRoutes` ensinavam `getState()` no guard, e o tutorial afirmava que o guard roda fora do
  ciclo de hooks e que o logout manual mandava de volta ao login — as duas frases eram falsas. As
  páginas passam a ensinar o hook; `src/router/guard-reactivity.test.tsx` fixa os dois
  comportamentos (hook redireciona, `getState()` deixa a tela aberta) e
  `test/scaffold-template.test.ts` impede o template de voltar ao `getState()`.

### Corrigido

- **Scaffold: o `package.json` gerado declara `@tanstack/react-query`, `react-hook-form` e `zod`**
  (#747). A documentação importa os três direto do código do app, e o template não os declarava.
  No npm e no yarn o import resolvia por acaso, pela cópia que o SDK deixa na raiz do
  `node_modules`; no pnpm, que só expõe o que o app declara, um scaffold da 0.92.0 reprovava o `tsc`
  com `TS2307: Cannot find module` em `@tanstack/react-query`, `react-hook-form`, `zod` e
  `lucide-react` (medido em 22/11/2026: `create-tempest-app .` sobre o tarball, `npx pnpm@9 install`,
  `npx tsc --noEmit` num arquivo que importa os quatro). A issue citava dois pacotes; a varredura
  das docs (`grep -rlE 'from "<pacote>"' docs`) acha 18 páginas importando `zod`, 18
  `@tanstack/react-query`, 3 `react-hook-form` e 14 `lucide-react`. Os três primeiros passam a ser
  declarados **na faixa do próprio SDK**, então o npm instala uma cópia só de cada (`npm ls`
  mostra os do SDK como `deduped`) — o que importa para os dois que carregam contexto React. O
  `lucide-react` fica de fora, como o `docs/icons.md` já prescreve. Com o template novo, o mesmo
  scaffold instala, passa no `tsc`, no `eslint` e no `npm run build` em npm e em pnpm.
  `test/scaffold-template.test.ts` varre as docs e reprova dependência do SDK importada por elas e
  não declarada, e faixa do template diferente da do SDK.
- **`create-tempest-app .` mantém a dependência que o projeto já declara.** O merge num
  `package.json` existente deixava o template vencer, ao contrário do que o `docs/scaffold.md`
  promete; com o `zod` no template, um projeto em `zod ^3` seria reescrito para `^4` sem aviso.
  Agora a versão do projeto vence; o `tempest-react-sdk` continua fixado na versão do SDK que roda
  o scaffold. A receita do app de gestão deixa de mandar instalar `zod` e `@tanstack/react-query`.

### Corrigido

- **Scaffold `--pwa`: o background sync do worker não enfileira mais o que a página já reenvia**
  (#727). O `src/sw.ts` gerado casava toda mutação do `/api/` da própria origem. Reproduzido com o
  `installBackgroundSync` real e o `match` da 0.92.0 (`test/scaffold-pwa-background-sync.test.ts`):
  um `PATCH` tus que falha offline fica na fila com o corpo inteiro do chunk (1 MiB no teste; o
  padrão do `createResumableUpload` é 5 MiB, guardado de novo a cada tentativa) e o `Upload-Offset`
  de quando falhou, e é reenviado depois de o cliente de upload já ter relido o offset com `HEAD` e
  seguido sozinho. A issue tinha a outbox no lugar certo, mas o efeito é maior que "envia em dobro":
  o worker reenvia, na ordem dele, cada tentativa feita offline, inclusive versões que a outbox já
  superou, por cima da política de conflito dela. O template ganha `src/sw-sync-scope.ts`, com
  `queuesInTheWorker`, que nunca enfileira requisição tus (`Tus-Resumable`) nem um prefixo de
  `RETRIED_BY_THE_PAGE` — que nasce vazio, para o app acrescentar o que a outbox entrega. A seção de
  background sync do `scaffold.md` explica a combinação, e a receita do app de campo troca o aviso
  de contorno por um ponteiro para ela. Um scaffold `--pwa` com o template novo instala e builda
  (`npm run build`, `dist/sw.js` de 17,01 kB).

### Corrigido

- **`useCameraStream` sai na raiz e não exige mais o `onnxruntime-web` (#721).** O hook só existia
  no `/vision`, que importa o ONNX Runtime estaticamente: quem só queria a câmera precisava instalar
  o peer. Medido num consumidor limpo (tarball da `main` em `71727a7`, npm 11, sem
  `onnxruntime-web`; `import { useCameraStream } from "tempest-react-sdk/vision"`): o esbuild
  (`--bundle --loader:.css=empty`) falha com 2× `Could not resolve "onnxruntime-web"`, o Node cru com
  `--import tempest-react-sdk/node-css-loader` e o Vitest do app (config do `createViteConfig`)
  falham ao carregar o módulo; o `vite build` 8 passa, mas com 4 avisos `IMPORT_IS_UNDEFINED`. Com
  `import { useCameraStream } from "tempest-react-sdk"` e o tarball deste branch, os quatro passam
  sem aviso. O módulo mudou de `src/vision/` para `src/capture/` (o `useBarcodeScanner` já o usava
  de lá); o `/vision` reexporta **a mesma função**, então quem importa dele não muda nada. Novo
  invariante no `scripts/check-dist-guards.mjs`: a entrada raiz não alcança módulo que importe
  `onnxruntime-web` (e o `/vision` precisa alcançar, para o guard não ficar vazio); o
  `smoke-imports.mjs` do tarball passa a exigir `useCameraStream` na raiz. A receita
  [App de campo offline](docs/recipes/field-app-offline.md) importa o hook da raiz.

### Budgets

- **#721, medido com `npm run build && npx size-limit --json` sobre a `main` em `71727a7` e sobre
  este branch**, em bytes brotli: `ceiling: full barrel CJS` 203 908 → 204 132 (teto 204 →
  204,2 kB), pelo `useCameraStream` e seus tipos no barrel; `slice: createZip + writeXlsx` 6 938 →
  6 943 (teto 6,94 → 6,95 kB) sem código novo na fatia — a ordem dos módulos no barrel mudou e o
  minificador renomeou diferente. `slice: device capture` 5 735 → 5 744 (teto 5,75 kB, dentro).
- **`FileUpload` e `Dropzone`: prop `capture` para abrir a câmera do celular (#722).** Vai direto
  para o `<input type="file">` (`"environment"`, `"user"` ou `true`, o tipo do próprio React): no
  celular pula o seletor e abre o app de câmera do sistema, com foco, flash e resolução total e sem
  pedido de permissão; no desktop o navegador ignora e abre o seletor de sempre. Antes nenhum dos
  dois repassava atributo nenhum além de `accept`/`multiple`/`disabled` ao input (não há
  `...rest`), então o único caminho era um `<input capture>` cru — o que a receita
  [App de campo offline](docs/recipes/field-app-offline.md) fazia, com um `Button` e um `ref` para
  abri-lo. A receita agora usa `<Dropzone capture="environment">`. Sem mudança de pixel: o input
  continua escondido.

### Budgets

- **#722, medido com `npm run build && npx size-limit --json` sobre a `main` em `71727a7` e sobre
  este branch**, em bytes brotli: `ceiling: full barrel CJS` 203 908 → 204 221 (teto 204 →
  204,3 kB) pelos dois props e seus JSDoc no `.cjs` sem tree-shaking; `ceiling: full barrel ESM`
  172 596 → 172 439 (teto 172,7 kB, dentro).
- **`/vite`: `tempestThemeInit()` injeta o script anti-flash do tema no `index.html`** (#734). O
  `themeInitScript()` precisava ser colado à mão no `<head>`, e nem o template do
  `create-tempest-app` o tinha: medido no app gerado pela 0.92.0 (`vite build` + `vite preview`,
  Chromium, `localStorage["tempest-theme"] = "dark"`, 5 cargas), no primeiro
  `requestAnimationFrame` o `data-tempest-theme` não existia e o `body` pintava
  `rgb(255, 255, 255)` nas 5. O plugin põe o script no topo do `<head>` (antes de qualquer folha),
  no `vite dev` e no build; o `tempestCsp()`, que roda como transform `post`, o libera pelo SHA-256,
  sem `'unsafe-inline'` (teste com `vite build` real). Página que já tem o mesmo trecho não ganha
  segundo. Os dois templates (`template/` e `template-pwa/`) passam a ligar
  `plugins: [tempestThemeInit(), tempestCsp()]`; com o plugin, o primeiro quadro do app gerado já
  sai com o atributo `dark` e o `body` em `rgb(11, 13, 18)` nas 5 cargas, sem erro de CSP no console. `themeInitScript` mudou de arquivo
  (`theme/theme-init-script.ts`) para o `/vite` não arrastar o `storage` do navegador; o export é o
  mesmo.
- **`formatShortcut` e `isApplePlatform`** (#733): o rótulo do atalho na convenção do sistema
  (`⌘K` / `⇧⌘P` no Mac, iPhone e iPad; `Ctrl+K` / `Ctrl+Shift+P` no resto), a partir do mesmo
  objeto `KeyboardShortcut` que o `useKeyboardShortcut` escuta. A receita da paleta ⌘K testava
  `navigator.userAgent` à mão.

### Mudado

- **`useKeyboardShortcut`: atalho com Ctrl/Cmd dispara com o foco num campo e cancela a ação do
  navegador** (#729). Medido no jsdom sobre a 0.92.0: `{ key: "k", mod: true }` com o foco num
  `<input>` não chamava o handler, e o `keydown` casado saía com `defaultPrevented: false` (Ctrl+K
  foca a busca do Chrome e do Firefox). Toda paleta repetia `event.preventDefault()` e
  `{ ignoreInput: false }`. Agora os defaults seguem o modificador: com `ctrl`/`meta`/`mod`,
  `ignoreInput: false` e `preventDefault: true`; com `alt`, só `preventDefault: true`; tecla sem
  modificador fica como era (ignorada em campo, sem `preventDefault`). Opção nova
  `preventDefault`. **Quem liga uma combinação de edição** (`mod+z`, `mod+a`, `mod+c`) e quer
  manter a do campo passa `{ ignoreInput: true }`.
- **`ThemeProvider`: `themeColor` cria a `<meta name="theme-color">` quando ela falta** (#735).
  Antes a prop não fazia nada, em silêncio, numa página sem a tag — o `index.html` do template
  base é uma delas.

### Budgets

- Medidos com `npm run build && npx size-limit --json`, `main` (71727a7) → este branch:
  `slice: typical app` 12 842 → 12 959 B (teto 12.94 → 13 kB; o `AppProviders` monta o
  `ThemeProvider`, que agora cria a meta `theme-color`); `ceiling: full barrel ESM` 172 596 →
  173 096 B (teto 172.7 → 173.2 kB); `ceiling: full barrel CJS` 203 908 → 204 597 B (teto 204 →
  204.7 kB). O resto do barrel cresce com `formatShortcut`/`isApplePlatform` e as opções do
  `useKeyboardShortcut`.

### Documentação

- `components/advanced-essentials.md`: o tip da paleta usava `useKeyboardShortcut("mod+k", …)`, mas o
  hook recebe objeto (#736); virou exemplo completo, que o guard compila.
- Receitas `command-palette.md` e `dark-mode.md` (PT e EN) sem os contornos: nem
  `preventDefault`/`ignoreInput` à mão, nem detecção de plataforma, nem script colado no
  `index.html`, nem meta `theme-color` obrigatória.
- **`LiveRouteMap`: `vehicle.stale` para posição velha** (#702). A van com quatro minutos de idade
  era desenhada igual à ao vivo — mesma cor, mesmo halo, mesmo nome falado. Com `stale: true` o
  veículo fica onde foi visto por último, em `--tempest-live-route-stale` (padrão
  `--tempest-text-muted`), sem halo, e o nome acessível ganha `staleLabel` (padrão
  `"posição desatualizada"`). O mapa não ganhou relógio: quem decide "velho" é o app, que já tem o
  `timestamp` e um `now`. Medido no Chromium headless (Playwright isolado sobre a gallery buildada,
  390 e 1280 px, ida-e-volta claro → escuro → claro igual): corpo contra o fundo do mapa 6,92:1
  (claro) / 7,43:1 (escuro), seta sobre o corpo 7,30 / 8,39:1.
- **`LiveRouteMarker.visited` e `visitedLabel` no mapa** (#703). Parada já atendida ficava idêntica
  à que vem pela frente; a receita escrevia "(já atendida)" no `label`. Agora o marcador mantém o
  tipo e é pintado em `--tempest-live-route-visited` (padrão `--tempest-text-muted`), com
  `glyphText`/`icon` em `--tempest-live-route-visited-ink` (padrão `--tempest-surface`), e o nome
  falado ganha `visitedLabel` (padrão `"visita concluída"`). Mesmas medidas do item acima (6,92 /
  7,43:1 contra o fundo, 7,30 / 8,39:1 do número). A separação da parada pendente é de matiz
  (azul × cinza, 1,49 / 1,72:1 de luminância) e o estado também vai no nome falado.
- **`LiveRouteMapLegend`: símbolo `"badge"`, e `visited`/`stale` nos itens** (#707). A legenda não
  tinha como explicar o número sobre a parada. O selo da legenda e o do mapa saem do mesmo
  `BadgeShape` (mesmo token, mesma largura de `"99+"`; medido no browser: mesmo `fill`, texto
  10,46:1). `visited` vale para os tipos de marcador e `stale` para o veículo.
- **`RelativeTime`: `now` e `updateEvery`** (#705). Sem nada que re-renderizasse, o texto ficava
  parado — medido com timers falsos: 5 min depois, ainda "agora há pouco". `now` usa o relógio do
  app; `updateEvery` (ms) liga um intervalo interno, opt-in para uma lista não acordar a página
  uma vez por linha. No Chromium, `updateEvery={1000}` foi de "51 s atrás" a "54 s atrás" em 3 s.
- **`ApiClient.wsUrl(path, params?)`** (#706): o `url()` com `http:` → `ws:` e `https:` → `wss:`,
  mesmo `baseURL`, `prefix` e query; lança `TypeError` na chamada para esquema sem par de
  WebSocket (`blob:`, `data:`), que o `.replace(/^http/, "ws")` à mão deixava passar. É método
  obrigatório da interface: um mock de `ApiClient` escrito à mão precisa ganhar `wsUrl`, como
  precisou de `url` na 0.80.0 (`docs/http.md`).
- **`usePositionTracker`/`createPositionTracker`: `onPoint(point)`** (#708), chamado uma vez por
  ponto aceito, na ordem. Um `useEffect` sobre `lastPoint` perde pontos: com duas leituras no
  mesmo `act`, o efeito viu `[2, 3]` de `[1, 2, 3]` e o `onPoint` viu os três
  (`src/geo/use-position-tracker.test.tsx`).

### Corrigido

- **`createWebSocket`/`useWebSocket`: o ping do servidor recusado pelo `schema` não dispara mais
  `onValidationError`** (#704). Reproduzido: com um schema sem o ping, cada `{"type":"ping"}`
  chamava o `onValidationError` uma vez (e o aviso de desenvolvimento, sem ele) — um falso "o
  backend mudou o contrato" a cada heartbeat do `tempest-fastapi-sdk`. Com `respondToPing` ligado,
  o ping é reconhecido antes da validação e a recusa é silenciosa; o `pong` sai como antes, um ping
  que o schema declara continua chegando no `onMessage`, e com `respondToPing: false` a recusa
  volta a ser reportada.

### Documentação

- Receita **Viagem ao vivo** (PT e EN) sem os contornos: o ping saiu do schema, `liveTripUrl` usa
  `api.wsUrl()`, as paradas atendidas usam `visited` (o "(já atendida)" saiu do `label`), o mapa do
  passageiro recebe `stale`, o `SignalStatus` usa `<RelativeTime now>`, a tela do motorista
  transmite pelo `onPoint` e as legendas ganharam `badge`, `visited` e `stale`.

### Budgets

Medido com `npm run build && npx size-limit --json` na `main` (`71727a7`) e no branch, mesma
máquina:

| Check                    | `main`    | branch                                         | Teto              |
| ------------------------ | --------- | ---------------------------------------------- | ----------------- |
| slice: typical app       | 12 842 B  | 13 006 B (+164)                                | 12,94 → 13,1 kB   |
| slice: http client       | 5 922 B   | 5 995 B (+73, `wsUrl`)                         | 5,95 → 6,05 kB    |
| slice: LiveRouteMap      | 9 083 B   | 9 309 B (+226, `stale`/`visited`/`BadgeShape`) | 9,2 → 9,4 kB      |
| ceiling: full barrel ESM | 172 596 B | 172 947 B (+351)                               | 172,7 → 173,05 kB |
| ceiling: full barrel CJS | 203 908 B | 204 635 B (+727)                               | 204 → 204,75 kB   |
| styles.css               | 32 526 B  | 32 620 B (+94, `.visited`/`.vehicleStale`)     | 32,6 → 32,7 kB    |

- **`DataTable`: seleção de linhas e coluna de ações** (#711). `selectable` + `selectedKeys` +
  `onSelectionChange` (controlados, os três juntos ou o `tsc` reprova) põem uma coluna de checkbox;
  o do cabeçalho age na página visível, fica `indeterminate` quando só parte está marcada e preserva
  as chaves de outras páginas. `rowActions` põe uma coluna final de ações. Nenhuma das duas usa um
  campo de `T` como `key`: a receita do admin emprestava `sku` e `id`, e emprestar a mesma chave
  duas vezes gera 4 avisos `Encountered two children with the same key` do React num render de 3
  linhas (medido no jsdom). Clique no checkbox ou na coluna de ações não chega a `onRowClick`, nem
  vindo de um menu em portal. Labels em PT-BR: `selectionLabel`, `selectAllLabel`, `rowActionsLabel`.
- **`DataTable`: busca e ordenação controladas** (#712). `search` (com `onSearchChange`) e `sort`
  (com `onSortChange`). A caixa abre com o termo e acompanha quando ele muda por fora; a seta segue
  `sort` a cada render. Medido antes: trocar `initialSort` de `asc` para `desc` depois da montagem
  deixava a primeira linha em "Ana" — `initialSort` continua lido só na montagem, e um teste fixa
  isso. `searchDebounceMs` mostra cada tecla e publica o termo depois da pausa (uma requisição por
  busca no modo servidor).
- **`DataTable` repassa `stackOnMobile`, `onRowClick` e `scrollLabel` ao `Table`** (#713), e a coluna
  ganha `className`. Eram as quatro props do `Table`/`TableColumn` que o `DataTable` descartava.
  Validando os cartões no Chromium a 390 px apareceu o defeito maior: coluna `sortable` tem o
  cabeçalho dentro de um botão, o `Table` só escrevia `data-label` para cabeçalho string, e o cartão
  mostrava o valor sem o nome ao lado. `TableColumn` ganha `label` (default: o `header` quando é
  texto), e o `DataTable` o preenche.
- **`DataTable`: `searchPlaceholder` e `searchLabel`** (#732). A caixa não tinha nome acessível
  (`aria-label` nulo, só o placeholder `"Buscar..."`); o default agora é `"Buscar na tabela"`.
- **`useUrlState`** (#714): estado de tela na URL, tipado pelos defaults, com as escritas do mesmo
  tique acumuladas numa navegação só. Medido com `react-router` 8.5.2: duas chamadas de
  `setSearchParams` no mesmo clique, mesmo na forma de função, partindo de `?pagina=3`, terminam em
  `?pagina=1` — a primeira escrita some. É o que o `DataTable` faz ao trocar o tamanho da página
  (`onPageSizeChange` e depois `onPageChange(1)`). Com `useUrlState` a URL fica `?por_pagina=50`
  (teste em `src/router/use-url-state.test.tsx`).
- **`usePaginatedQuery`: página controlada** (#714). `page` + `onPageChange`; nesse modo `setPage`,
  `next` e `prev` reportam, e uma `queryKey` nova não volta a página (quem é dono a volta).
- **`Command`: prop `label`** (#731) para o nome acessível do diálogo, agora também aplicado ao
  input de busca.

### Mudado

- **Busca sem acento em `Command`, `DataTable` e `useClientFilter`** (#730). Os três só usavam
  `toLowerCase`: "joao" não achava "João" e "usuarios" não achava "Usuários" (reproduzido no jsdom:
  0 opções no `Command`, 0 linhas no `DataTable`). Agora comparam sem diacríticos (`NFD` + remoção
  das marcas). O predicado customizado do `useClientFilter` continua recebendo o termo só em
  minúsculas. `Combobox` e `MultiSelect` têm o mesmo `toLowerCase` e ficam para outro PR.
- **`Command`: textos padrão em PT-BR** (#731). `placeholder` `"Digite um comando…"`,
  `emptyMessage` `"Nenhum resultado"` e nome acessível `"Paleta de comandos"`, no lugar de
  `"Type a command…"`, `"No results"` e `"Command palette"`.

### Corrigido

- **Cabeçalho ordenável do `DataTable` em caixa alta, como o resto** (#716). O texto do cabeçalho
  ordenável fica dentro de um `<button>`, e o user-agent zera `text-transform` em botão: medido no
  Chromium da gallery, os cabeçalhos ordenáveis saíam com `text-transform: none` ("Nome") ao lado
  de "CATEGORIA". O `.sortButton` herda `text-transform` e `letter-spacing`.
- **`Drawer`, `Modal` e `Command` declaram a fonte do SDK** (#716). Eles vão para o `body` em
  portal e herdavam a fonte dele; o SDK não aplica fonte no `body` (decisão do app). Num app que
  também não aplica, o título do `Drawer` saía em `"Times New Roman"` (medido no Chromium, com a
  fonte do `body` da gallery removida). O `BottomSheet` já declarava; os três agora também, e
  `test/portal-inheritance.test.ts` guarda os quatro.
- **`applyApiFieldErrors(form, error, options?)`** — copia o `error.fields` de um `422` para os
  campos de qualquer formulário (`useZodForm` ou `useForm`), não só do `AuthForm` (#742). Marca só
  nomes que o formulário tem (por padrão, os que `getValues` não devolve `undefined`; ou a lista
  de `fields`), foca o primeiro (`focus: false` desliga) e devolve `{ marked, unmatched }`, com
  as mensagens que não casaram chaveadas pelo nome. É a regra que era privada do `AuthForm`, que
  agora usa o helper sem mudar de comportamento. Medido: três receitas reescreviam o laço de
  `setError`, e discordavam — `br-signup-checkout` marcava todo nome (inclusive input que não
  existe), `example-management-app` filtrava por uma lista fixa à parte do schema,
  `admin-crud` por `field in EMPTY_PRODUCT`; nenhuma focava. As três (PT e EN) e
  `integration-fastapi` passam a usar o helper.
- **`formatTime(value, options?)`** — `HH:mm` em pt-BR, ao lado de `formatDate` e
  `formatDateTime`, no mesmo cache de `Intl` (#709). Lê três formas: instante (`Date` ou ISO com
  hora, convertido para o fuso local), hora do dia de uma coluna `time` (`"14:30:00"` →
  `"14:30"`, sem conversão — `new Date("14:30:00")` é `Invalid Date`, então o formatador que a
  receita montava à mão nem servia para esse campo) e data sem hora, que responde `""` em vez de
  inventar `"00:00"`. Ausente responde `"—"`, como os irmãos. A receita **Viagem ao vivo** (PT e
  EN) troca o `Intl.DateTimeFormat` próprio (`formatClock`) por ele.
- **`Select` ganha `clearable`** (#743): a entrada do `placeholder` fica habilitada e visível no
  topo da lista, e um campo opcional volta a `""` depois de escolhido. Sem `clearable` a entrada
  continua `disabled hidden`, o certo para campo obrigatório. Medição: a issue pedia "não precisar
  declarar uma opção com valor vazio", mas essa opção já existe (`withEmptyOption`) e é a certa
  quando o vazio tem nome — o "Particular" da receita **Exemplo integrado: app de gestão**, que
  passa a usá-la (PT e EN). O que faltava era o vazio que só quer dizer "não escolhido". Validado
  no Chromium headless (Playwright, gallery em `:5183`, 390 e 1280 px): escolher a entrada do
  placeholder devolve `""` e o controle volta a mostrar o placeholder. Gallery ganhou o exemplo
  "Select — placeholder que volta ao vazio".

### Mudado

- **`useZodForm` tipa os campos pela entrada do schema e o submit pela saída** (#717). Campos,
  `defaultValues`, `watch`, `setValue` e `setError` usam `z.input`; o `handleSubmit` recebe
  `z.output` (o que o resolver já entregava em runtime). Select obrigatório que abre vazio vira
  `z.union([z.enum(X), z.literal("")]).refine((value) => value !== "", msg)`: a entrada aceita o
  `""` e a saída fica só com o enum. Medição: a issue dizia que o predicado de tipo "quebrava o
  default"; o que quebrava era o tipo do formulário ser a **saída**. O contorno da receita
  (`value.length > 0`, sem predicado) compilava, mas deixava `""` no tipo que o `save` recebia. E
  havia um defeito maior: o tipo do formulário era **inferido do `defaultValues`** —
  `{ status: "" }` tipava o campo como `string` e perdia o enum. `options` agora é `NoInfer`, e o
  tipo vem só do schema. **Mudança de tipo:** valor inicial anotado com `z.infer` num schema com
  `z.coerce`, `.default()` ou refine com predicado passa a pedir `z.input`; campo de
  `z.coerce.number()` é `unknown` no `watch` (é o texto do input). A receita **Painel CRUD
  (admin)** (PT e EN) troca `value.length > 0` por `value !== ""` e anota os iniciais com
  `z.input`.

### Corrigido

- **`Select` não controlado com `placeholder` abria na primeira opção** (#743, achado ao medir). O
  algoritmo de seleção do HTML pula a entrada `disabled` do placeholder e seleciona a primeira
  opção habilitada: medido no Chromium (Playwright headless, a marcação antiga) e no jsdom,
  `select.value === "a"`. `<Select placeholder="Selecione" options={…} />` sem `value` nem
  `defaultValue` mostrava a primeira opção, e o submit mandava um valor que ninguém escolheu.
  Agora começa em `""`; `value`/`defaultValue` explícitos continuam valendo.
- **`formatDate`, `formatDateTime` e o `formatDate` do `createI18n`/`useI18n` mostravam o dia
  anterior para data sem hora no Brasil** (#701). `"2026-11-16"` passava por `new Date`, que lê
  meia-noite **UTC**; medido com `TZ=America/Sao_Paulo`: `formatDate` → `15/11/2026`,
  `formatDateTime` → `15/11/2026, 21:00`, `i18n.formatDate` → `15/11/2026`. A issue citava só os
  dois `formatDate`; o `formatDateTime` errava igual, e ainda mostrava uma hora que não existia.
  Agora `yyyy-MM-dd` é dia do calendário: é montado em UTC e formatado com `timeZone: "UTC"`, o
  mesmo dia em qualquer fuso (testado em `America/Sao_Paulo` e `Asia/Tokyo`). A correção proposta
  na issue (`new Date(ano, mês - 1, dia)`, meia-noite local) foi descartada porque o
  `formatDate` do i18n aceita `timeZone`: com um fuso a leste de UTC, a meia-noite local voltaria
  um dia de novo. Por isso o `timeZone` do chamador é ignorado só para data sem hora; instante
  continua no fuso pedido. Dia que o mês não tem (`"2026-02-30"`) passa a responder `""` em vez
  de virar `01/03/2026`. A receita **Exemplo integrado: app de gestão** (PT e EN) perde o
  `timeZone: "UTC"` que contornava o defeito.

### Budgets

- **#701, #742 e #743, medido com `npm run build && npx size-limit --json` sobre a `main` em
  `71727a7` e sobre este branch**, em bytes brotli: `slice: typical app (shell + 5 components +
http + auth + hook)` 12 842 → 13 097 (teto 12,94 → 13,1 kB) — o `AppProviders` alcança o
  `createI18n`, e o `formatDate` dele agora carrega `utils/calendar-date.js` (401 B minificados,
  medido com o metafile do esbuild: é o único módulo que muda na fatia); `ceiling: full barrel
ESM` 172 596 → 173 069 (teto 172,7 → 173,1 kB); `ceiling: full barrel CJS` 203 908 → 204 687
  (teto 204 → 204,7 kB). `slice: auth screens` 8 947 → 9 030, dentro do teto.

### Adicionado

- **`/charts`: `labels` separa o nome da série da chave do dado** (#739). A legenda e o tooltip
  mostravam a própria chave de `categories`, e para traduzir a receita do app de gestão remontava cada
  linha com a frase traduzida como chave (`[t("…")]: day.done`). Agora
  `labels={{ done: t("series.done") }}` vira o `name` de cada série e os dados ficam com as chaves da
  API. Vale para `AreaChart`, `BarChart`, `LineChart` e `RadarChart`; categoria sem entrada mostra a
  chave. Teste: `series-labels.test.tsx`.
- **`/charts`: `yAxisWidth` e `yAxisFormatter` nos gráficos cartesianos** (#740). `yAxisWidth`
  (default `"auto"`) e `yAxisFormatter` (formata só o eixo; default `valueFormatter`), para o eixo
  levar `R$ 186 mil` enquanto o tooltip mostra `R$ 186.430,00`. Tipos novos: `ValueAxisProps`,
  `CartesianAxisChartProps`.
- **`Stat`: `higherIsBetter`** (#745). Com `false`, a alta pinta de vermelho e a queda de verde —
  taxa de faltas, churn, tempo de resposta. A direção (`trend`, texto do delta) não muda. O delta
  ganha `data-trend` e `data-tone` (`positive`/`negative`/`neutral`). Contraste medido no Chromium,
  transições desligadas, ida e volta claro → escuro → claro: alta ruim 9,51:1 (claro) / 6,48:1
  (escuro); queda boa 8,65:1 / 10,28:1 — são os tokens `--tempest-danger-fg`/`--tempest-success-fg`
  de antes.
- **`BottomNavigation`: `href` e `match="route"`, o mesmo contrato de item da `Sidebar`** (#744).
  Item com `href` vira `<a>` (clique simples vai para `onChange` sem recarregar; ctrl/cmd-clique fica
  com o navegador; `disabled` e esquema fora da allowlist do `safeLinkUrl` continuam botão), e
  `match="route"` acende o `href` mais longo que cobre o `pathname`, pela regra do `activeNavKey`.
  `onChange` e `value` passam a ser opcionais. A receita do app de gestão deixa de calcular o item
  ativo com `activeNavKey`.
- **Textos padrão dos componentes passam pelo i18n, com tabela embutida em pt-BR e en** (#746,
  parcial). `ErrorState`, `ConfirmDialog`, `Spinner`, `Pagination` (com plural), `Modal`, `Drawer`,
  `Banner`, `Alert`, `Tag`, `SearchBar` e os landmarks de `BottomNavigation`/`Sidebar` leem
  `tempest.*` do catálogo do app; na falta, respondem em inglês com locale `en`/`en-*` e em pt-BR
  nos outros casos e sem provider — o que todo app via antes. Prop explícita continua vencendo.
  `TEMPEST_MESSAGES` (raiz) exporta a tabela para quem traduz para um terceiro idioma. Cada
  componente importa só a própria tabela, então a fatia que renderiza um `ErrorState` leva três
  frases, não o catálogo inteiro. Ainda fora: `DataTable`, `Table`, `Command`, `Chat`, `FilterBar`,
  auth, captura e PWA, entre outros — a #746 segue aberta.

### Corrigido

- **`Card`: blocos irmãos não encostam mais um no outro** (#710). Medido no Chromium (390 e 1280 px,
  claro e escuro): `Stat` seguido de `Timeline` dentro de um `Card` ficavam a **0 px**. A causa não
  era o `Stat` nem a `Timeline`: todo componente do SDK zera a própria margem e o corpo do `Card` é
  um bloco simples, então **quaisquer** dois blocos encostavam — 12 dos 61 `<Card>` de docs, gallery
  e templates têm mais de um filho direto. Agora filhos em bloco ficam a `--tempest-space-4` (16 px),
  por `margin-block-start` (conteúdo inline continua na mesma linha; `flush` fica sem espaçamento).
- **`/charts`: o eixo Y cortava valor formatado longo** (#740). Medido no Chromium: com
  `valueFormatter` em BRL, `"R$ 50.000"` começava 10 px e `"R$ 200.000"` 18 px **antes** da borda do
  SVG — em 390 **e** em 1280 px, não só no celular como a issue e a receita diziam: o recharts
  reserva 60 px fixos. Com o novo default `yAxisWidth="auto"`, o rótulo mais longo começa 5 px dentro
  do gráfico. A dica da receita ("notação compacta cabe no eixo do celular") vira `yAxisFormatter`.
- **`Alert`: o rótulo do botão fechar era `"Dismiss"`, em inglês, num SDK pt-BR.** Agora vem de
  `tempest.common.close` ("Fechar" / "Close").

### Alterado

- **Peer `recharts` sobe para `^3.2.0`** (era `^2.0.0 || ^3.0.0`). O `width="auto"` do `YAxis`
  existe a partir do 3.2.0: o `YAxis` do 2.15.4 soma a largura como número e o do 3.0.0/3.1.0 não
  trata `"auto"` (conferido no código publicado de cada versão, `npm pack recharts@<v>`). Nenhuma
  versão 2.x era exercitada pela suíte — o dev dep é 3.11.

### Budgets

- **#710/#739/#740/#744/#745/#746, medido com `npm run build && npx size-limit --json` sobre a
  `main` em `71727a7` e sobre este branch**, bytes brotli: `slice: typical app` 12 842 → 13 139
  (teto 12,94 → 13,2 kB); `slice: auth screens` 8 947 → 9 203 (teto 9,2 → 9,3 kB); `slice: Pix
checkout screen` 6 280 → 6 550 (teto 6,4 → 6,6 kB); `slice: DataTable with inline editing` 6 001 →
  6 422 (teto 6,1 → 6,45 kB); `ceiling: full barrel ESM` 172 596 → 173 420 (teto 172,7 → 173,5 kB);
  `ceiling: full barrel CJS` 203 908 → 205 394 (teto 204 → 205,5 kB); `charts entry` 1 784 → 1 855
  (teto 3 kB, dentro). O custo é o contexto do i18n e as frases em dois idiomas de cada componente
  da fatia (a `Pagination`, no `DataTable`, leva sete). A primeira versão, com uma tabela única,
  custava +656 B na fatia `typical app`; separar por componente baixou para +297 B.
- **Tetos do barrel remedidos sobre a soma com a `main` em `50a4572`** (`npm run build && npx size-limit --json`):
  `ceiling: full barrel ESM` 173 520 B (teto 173,5 → 173,6 kB); `ceiling: full barrel CJS` 205 729 B
  (teto 205,5 → 205,8 kB). Só os tetos do barrel; as fatias seguem dentro dos tetos acima.

### Interno

- **Gallery: demos de `Stat` com polaridade dentro de `Card`, `BottomNavigation` por rota e
  `LineChart`/`BarChart` com `labels` e eixo compacto**, mais `e2e/card-chart-layout.spec.ts`, que mede
  no Chromium (390 e 1280 px) o espaço de 16 px entre `Stat` e `Timeline` num `Card` e que nenhum
  rótulo do eixo Y começa fora do gráfico. O `e2e/axe-baseline.json` sobe `incomplete ·
color-contrast` em 19–22 nós por célula (98 → 117 em 1280, 112 → 132/134 em 390): são os 22 textos
  SVG do gráfico novo, que o axe não consegue avaliar ("background could not be determined"). Medindo
  à mão, o texto do eixo fica a 3,38:1 no tema escuro porque os gráficos não aplicam
  `--tempest-chart-axis` — registrado na #766.
- **`make docs-deploy` para antes do push quando o GitHub Pages não publicaria a `gh-pages`.** O
  Pages publica a branch pelo workflow embutido `pages-build-deployment`, que roda no Actions; com o
  Actions desligado (13 a 22/11/2026) o push entrava, nenhum build acontecia e o script terminava com
  `✓ site na gh-pages` — o site ficou no deploy de 02/11/2026. O `scripts/pages-check.sh` novo
  confere, só lendo (`gh api`), repositório público, fonte do Pages na `gh-pages` e Actions ligado
  com `allowed_actions=selected` só para as actions da GitHub, e mostra o comando que corrige cada
  item; `DRY_RUN=1` só mostra. `docs/release.md` troca o item 5 do checklist do dono ("desligar o
  Actions") pela exceção do Pages. Sem mudança no pacote publicado.
- **`offline-persistence.lifetime.test.ts` deixa de estourar 5 s sob carga (#692).** Não era
  lentidão: o teste passa em ~150–350 ms ou trava em 5 000 ms, nada entre os dois. A replay que os
  casos run-12 C1 fixam exige que o `401` do pedido sem token chegue **enquanto** o `login()`/
  `refresh()` está pendente, e o backend falso garantia isso só pelo relógio (`401` em 15 ms,
  sign-in em 30 ms; ~20 ms de folga medidos em máquina ociosa). Sob carga a ordem invertia, o
  client recusava a replay como deve (run-17) e o `vi.waitFor` esperava até o timeout do teste. O
  backend agora ordena os dois — o `401` espera um sign-in ter chegado e o sign-in só responde
  depois do `401` — e o `waitFor` desce para 2 s, então uma replay que não sai reprova com
  `expected [ 'none' ] to have a length of 2` em vez de `TestTimeoutError`. Medido com 12 cópias
  do arquivo da `main` e 12 do branch em paralelo (`npx vitest run <arquivo>`), por rodada, quatro
  rodadas: na `main`, 32 de 48 execuções falharam (em três casos); no branch, 0 de 48. Forçando a ordem (`401`
  em 0 ms ou em 60 ms), a `main` reprova 2 e 5 casos; o branch passa os 17. Sem mudança no pacote
  publicado.

### Budgets

- **`ceiling: full barrel CJS` sobe de 204 kB para 204,3 kB** pelo `useDeleteMany`, o
  `DataProvider.deleteMany` e o `createQueryClient` (`npm run build && npx size-limit --json`):
  204 232 B neste branch, contra 203 908 B medidos na `main` ao mergear o #693 (+324 B). O barrel
  ESM mede 172 671 B, dentro do teto de 172,7 kB; nenhuma fatia mudou de teto.

### Budgets

- **#696, medido com `npm run build && npx size-limit --json` sobre `origin/main` em `71727a7` e sobre
  este branch**, em bytes brotli: `slice: typical app (shell + 5 components + http + auth + hook)`
  12 842 → 12 945 (teto 12,94 → 12,95 kB); `ceiling: full barrel ESM` 172 596 → 172 788 (teto
  172,7 → 172,8 kB); `ceiling: full barrel CJS` 203 908 → 204 026 (teto 204 → 204,1 kB);
  `slice: http client` 5 922 → 5 926, dentro do teto. O `dist` difere em **um** identificador
  minificado (`D(e)` → `O(e)` em `dist/http/api-client.js`); trocar só esse arquivo no `dist` da
  `main` reproduz os +103 B do `typical app`, então o salto é do brotli sobre o bundle do esbuild,
  não código novo.
- **Soma de #765 com a `main` (fila de merge)** (`npm run build && npx size-limit --json` sobre `origin/main` em
  `12a29a8` + este branch, bytes brotli): `slice: typical app` 13 192 B (teto 13,1 → 13,2 kB);
  `slice: device capture` 5 757 B (teto 5,75 → 5,8 kB). Nenhum dos dois estourava sozinho.

### Budgets

- **Quatro tetos sobem pela seleção, ações e busca controlada do `DataTable` e pelo `useUrlState`**
  (`npm run build && npx size-limit --json`, bytes brotli): `slice: DataTable with inline editing +
server mode` 7 185 (teto 6,1 → 7,3 kB; dos ~1,08 kB acima do teto antigo, 757 B são o `Checkbox`
  que a coluna de seleção monta e 328 B o `VisuallyHidden` do cabeçalho de ações, medidos isolados
  com esbuild + brotli sobre o mesmo `dist/`); `ceiling: full barrel ESM` 173 686 (teto 172,7 →
  173,9 kB); `ceiling: full barrel CJS` 205 381 (teto 204 → 205,6 kB); `styles.css` 32 610 (teto
  32,6 → 32,7 kB, a fonte declarada em `Drawer`/`Modal`/`Command` e as regras das colunas novas).
- **Soma de #767 com a `main` (fila de merge)** (`npm run build && npx size-limit --json` sobre `origin/main` com #764 e #765 + este branch, bytes brotli): `slice: typical app` 13 376 B (teto 13.2 kB → 13.5 kB); `slice: DataTable with inline editing + server mode` 7 605 B (teto 7.3 KB → 7.7 kB); `slice: createZip + writeXlsx` 6 962 B (teto 6.95 KB → 7.1 kB); `ceiling: full barrel ESM` 176 264 B (teto 175.5 kB → 176.4 kB); `ceiling: full barrel CJS` 208 649 B (teto 207.7 kB → 208.7 kB). Nenhum estourava sozinho.
- **Soma de #792 com a `main` (fila de merge)** (`npm run build && npx size-limit --json` sobre `origin/main` com #793 + este branch, bytes brotli): `slice: createZip` 5 851 B (teto 5.85 KB → 6.0 kB); `styles.css` 32 785 B (teto 32.7 kB → 32.9 kB). Nenhum estourava sozinho.

### Adicionado

- **`createOfflineSync({ attachments })`: arquivos da entrada sobem antes do `deliver`** (#726,
  fatia 2). `list(entry)` lê do store do app os anexos (`{ id, blob, uploadedUrl }`), `upload(anexo)`
  devolve as opções do `createResumableUpload` (`key` padrão `outbox-attachment:<id>`) e
  `onUploaded(anexo, url)` grava a URL — e é onde o app libera o blob. O motor sobe os pendentes, um
  por um, e entrega as URLs em `entry.attachments`. A issue propunha uma entrada de outbox para o
  arquivo; reproduzido em 22/11/2026, isso quebra a ordem: o motor só ordena entradas do mesmo
  registro, e com a foto falhando a visita que aponta para ela foi entregue mesmo assim
  (`npx vitest run src/offline/create-offline-sync.attachments.test.ts -t "separate record"`:
  `succeeded: 1, failed: 1`, visita no servidor sem a foto). Como anexo, upload recusado ou `start()`
  que resolve `null` é falha da entrada (`attempts`, bloqueio por registro, retry), queda retoma do
  offset, entrada segurada pelo dono não sobe nada, e `coalesce` lista a entrada juntada. Logout no
  meio do upload para o run antes do `deliver` e não chama o `onUploaded`. O blob fica no store do
  app; a outbox não guarda cópia. O tus client entra por `import()`: o motor sem anexos não o
  carrega.
- **`SyncState` ganha `uploadedBytes`, `totalBytes`, `pendingBytes` e `persisted`.** Os dois
  primeiros acompanham o anexo em envio; `pendingBytes` soma, pelo `list()` de cada entrada da fila,
  os anexos que ainda não subiram (cada arquivo uma vez); `persisted` lê
  `navigator.storage.persisted()` (`null` sem a API). O motor **não** chama
  `requestPersistentStorage()`, porque no Firefox isso abre pedido de permissão — o app pede no
  login. Os quatro campos são obrigatórios no tipo: um `SyncState` montado à mão (mock de teste)
  passa a precisar deles.
- **Receita App de campo offline (PT e EN):** o `uploadPendingPhotos` manual (23 linhas chamadas
  de dentro do `deliver`) vira a opção `attachments` — o `sync.ts` da receita vai de 135 para 130
  linhas, e o que sai dele (ordem, retry, retomada, dono) passa a ser coberto pela suíte do SDK; o `onUploaded` troca o blob por `null` e a grade mostra uma
  miniatura de 480 px gerada com `resizeImage`; o `signIn` chama `requestPersistentStorage()`; o
  `StorageGuard` mostra `pendingBytes` junto do `useStorageEstimate`, e o `SyncPanel`, a barra do
  envio em andamento. A compressão antes do `put` continua o `compress` com `maxBytes: 400_000`:
  medido em 22/11/2026 no Chromium 159 headless, sobre uma imagem sintética de 12 MP (4032×3024,
  JPEG 0,92) em três níveis de detalhe, o original de 2 705 / 3 807 / 5 085 KB vira 214 / 230 /
  334 KB com `resizeImage({ width: 1600, type: "image/webp" })` e 343 / 388 / 393 KB com o
  `compress` da receita — o `compress` fica porque garante o teto de bytes. Método no PR.

### Budgets

- **#726, medido com `npm run build && npx size-limit --json` sobre a `main` em `6a716c5` e sobre
  este branch mergeado com ela**, em bytes brotli: `slice: offline + PWA surface` 5 366 → 5 869
  (teto 6 kB, dentro); `ceiling: full barrel ESM` 173 112 → 173 443 (teto 173,3 → 173,5 kB);
  `ceiling: full barrel CJS` 204 565 → 205 063 (teto 204,9 → 205,1 kB). Os bytes são o
  `outbox-attachments` e os quatro campos novos do `SyncState`.
- **O `.size-limit.js` marca como externo o `import()` do tus client feito pela outbox.** Sem
  isso o esbuild, que não divide o bundle, embutia o `http/resumable-upload` com cada módulo que
  ele alcança embrulhado num init preguiçoso — o núcleo de `http/` perdia o tree-shaking e
  fatias que nem tocam a outbox subiam: `slice: http client` +139 B (estourava o teto),
  `slice: resumable upload (tus client)` +152 B, `slice: offline + PWA surface` +5,1 kB. Num app
  Vite 8 que importa só `{ createOfflineSync }`, o tus client sai num chunk preguiçoso de
  5 179 B br e o chunk de entrada cresce 1 063 B br contra a `main` (build de produção, brotli
  do `node:zlib`). O tus client segue orçado pela fatia `resumable upload`, que o importa
  estático.
- **Soma de #794 com a `main` (fila de merge)** (`npm run build && npx size-limit --json` sobre `origin/main` com #792 e #793 + este branch, bytes brotli): `slice: offline + PWA surface` 6 091 B (teto 6 KB → 6.2 kB). Nenhum estourava sozinho.

## [0.92.0] — 2026-11-21

### Corrigido

- **`/imaging`: `captureFrame` de vídeo tocando não desiste mais da confirmação depois de 200 ms**
  (#680). A espera pelo próximo frame apresentado (`requestVideoFrameCallback`) tinha uma janela
  fixa de 200 ms, e com a CPU disputada o primeiro frame depois do `play()` chega mais tarde: medido
  no Chromium em 20/11/2026, 43–272 ms em 12 execuções com a máquina carregada (4 acima de 200 ms),
  e com `Emulation.setCPUThrottlingRate` a captura de um vídeo que **estava tocando** saía
  `confirmed: false` em 7 de 20 execuções a 10× e 13 de 20 a 20×. Era a causa do e2e intermitente
  `captureFrame › confirms the frame when the video is playing`. Agora a espera termina num evento:
  no frame (`confirmed: true`), ou no instante em que o vídeo pausa, termina, trava (`waiting`),
  perde a fonte (`emptied`) ou a aba fica oculta (`confirmed: false`, sem esperar nada se ela já
  está oculta). O `timeoutMs` da captura (default 3000) é o último recurso, e alcançá-lo nesse
  caminho continua não sendo erro. O `signal` passa a abortar também essa espera.

### Segurança

- **`createApiClient`: falha de rede na repetição depois do `refresh` não desloga mais** (#684,
  auditoria run-17 §5). O `catch` em volta do `refresh()` também pegava o envio da repetição: com o
  `refresh` resolvido (a sessão está viva) e a rede caindo na repetição, o cliente chamava
  `onUnauthorized` e rejeitava com o 401 da primeira tentativa — num app cujo `onUnauthorized`
  desloga, um soluço de rede logo depois do refresh encerrava uma sessão válida. A repetição agora
  sai fora desse `try`: o erro de rede chega ao chamador como numa primeira tentativa, e
  `onUnauthorized` só roda quando o próprio `refresh` falha. Teste:
  `api-client.resilience.test.ts` › "rejects with the network error and does not sign out".
- **`createZip` recusa segmento feito só de pontos e espaços** (#684, auditoria run-17 §5). `...`,
  `.. ` e ` ` passavam por todas as checagens. O Win32 apara ponto e espaço no fim de um segmento,
  então `.. ` pode voltar a ser `..` e `... `, um segmento vazio, conforme o extrator — o SDK não
  deve depender disso, e nenhum arquivo de verdade tem esse nome. A checagem roda também sobre o
  nome dobrado (NFKC + best-fit), então `．．．/x` e `..\u3000/x` caem junto. O `.` sozinho
  (`./leia-me.txt`) e ponto dentro de nome (`..config`, `a..b.txt`) seguem aceitos. Teste:
  `zip.test.ts` › "refuses a segment of only dots and spaces".
- **Telemetria: `platformVersion` das Client Hints com o formato das versões reais** (#684,
  auditoria run-17 §5). A allowlist do #657 aceitava até quatro grupos de até cinco dígitos — um
  canal de 23 caracteres de dígitos arbitrários até o `os_version`. Toda versão que o
  `applyDeviceHints` lê (Android `Build.VERSION.RELEASE`, Windows `UniversalApiContract`, macOS) cabe
  em até três grupos de até três dígitos, sem zero à esquerda; agora é esse o formato. O que não
  passa é ignorado, e fica a versão do user agent, como antes. Teste: `device-facts.test.ts` ›
  "platformVersion shape (#684)".
- **Upload resumível: `abort({ discard: true })` só apaga o registro do próprio upload** (#684,
  auditoria run-17 §5). Um handle amarrado só a um `getToken` próprio — sem `getPrincipal`, sem o
  getter do `createTempestAuth`, sem `clear()` no fim da sessão — não enxerga a troca de conta, e o
  descarte dele depois da troca apagava o que estivesse sob o fingerprint do arquivo: o registro de
  retomada que a conta B gravou para o mesmo arquivo, e o upload de B recomeçava do zero. Agora um
  handle que já rodou apaga só o registro com a **própria** `Idempotency-Key` (por `deleteIf`
  quando o storage tem). O `DELETE` desse handle ainda sai para a URL de upload de A com a
  credencial atual — essa metade só o servidor recusa, e continua documentada com o aviso de dev. Um
  handle que nunca rodou segue apagando o registro do arquivo. Teste:
  `resumable-upload.session.test.ts` › "discard of a token-bound handle keeps another run's
  record".

### Budgets

- **Budgets remedidos sobre a soma com a `main` ao mergear #693** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 172 596 B (teto 172.1 kB → 172.7 kB); `ceiling: full barrel CJS` 203 908 B (teto 203.5 kB → 204 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Sete checagens sobem pelos quatro reforços do #684** (`npm run build && npx size-limit --json`
  sobre a `main` em `4108734` e sobre este branch, bytes brotli): `slice: typical app (shell + 5
components + http + auth + hook)` 12 920 → 12 931 (teto 12,93 → 12,94 kB); `slice: http client`
  5 933 → 5 942 (teto 5,94 → 5,95 kB); `slice: device facts` 1 249 → 1 255 (teto 1,25 → 1,26 kB);
  `slice: resumable upload` 5 377 → 5 418 (teto 5,4 → 5,42 kB); `slice: createZip` 5 779 → 5 807
  (teto 5,8 → 5,81 kB); `slice: createZip + writeXlsx` 6 892 → 6 938 (teto 6,9 → 6,94 kB);
  `ceiling: full barrel ESM` 170 920 → 171 095 (teto 171 → 171,1 kB). `ceiling: full barrel CJS`
  202 112 → 202 194, dentro do teto.

### Adicionado

- **`MoneyInput` estilo banco: `nullable`, `name`, `maxCents` e cursor no fim** (#687). Medido
  contra a 0.91.0 no Chromium (gallery, Playwright headless): com `R$ 12,34` e o cursor depois do
  `1`, digitar `5` dava **`R$ 152,34`** (em vez de `R$ 123,45`) e o Backspace apagava o `1`
  (`R$ 52,34`); apagar tudo voltava a `R$ 0,00` sem placeholder; `name` ia para o campo visível,
  então o `FormData` lia `"R$ 12,34"`; e 20 dígitos digitados apareciam como
  `R$ 123.456.789.012.345.660,00` (passou de `Number.MAX_SAFE_INTEGER`). Colar já aproveitava só os
  dígitos — esse item da issue estava certo. Agora: o cursor volta ao fim no foco, clique e seta
  (seleção não colapsada continua valendo, para selecionar tudo e colar); `nullable` troca o
  contrato para `value: number | null` / `onChange(cents: number | null)` — vazio ou só zeros
  entrega `null` e mostra o placeholder; `name` renderiza um `<input type="hidden">` com o valor cru
  (`nameFormat: "cents"` padrão, `"1234"`, ou `"decimal"`, `"12.34"`) e o campo visível fica sem
  `name`; `maxCents` ignora o dígito que passaria do teto (padrão `Number.MAX_SAFE_INTEGER`).
  `value`/`onChange` viram opcionais, como nos outros inputs mascarados, então
  `<FormField><MoneyInput /></FormField>` passa a compilar.
- **`useMoneyMask({ value, onChange, maxCents, currency, locale })`** (#687): a máscara sem moldura,
  para espalhar em qualquer `<input>` (`{ type, inputMode, value, onChange, onFocus, onClick,
onSelect }`). O `MoneyInput` é esse hook dentro do `<Input>`.
- **`centsFromDigits(text, maxCents?)`** (#687): a regra pura de leitura — cada dígito é uma casa de
  centavo, o resto é ignorado, nenhum dígito ou só zeros é `null`.
- **`formatCents(cents, { currency, locale, fallback })`** (#687): formata centavos inteiros a
  partir dos dígitos. A issue pedia um `formatCentsBRL`; não entrou com esse nome porque seria o
  `formatCurrency(cents / 100)` de novo, e essa divisão perde o último centavo no topo da faixa
  segura (`9007199254740991` → `…409,90`; os dígitos dizem `…409,91`, medido no Node 24 com
  `Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })`). `formatCents` monta a
  string decimal e o `Intl` a formata exata; BRL/pt-BR é o padrão.

### Alterado

- **`MoneyInputProps` vira um `type` (união por `nullable`)**, não mais `interface`: quem fazia
  `interface X extends MoneyInputProps` passa a usar `type X = MoneyInputProps & {...}`. Sem
  `nullable`, o comportamento em tela é o de antes — `useState(0)` continua compilando e nunca
  recebe `null`.

### Budgets

- **#687, medido com `npm run build && npx size-limit --json` sobre a `main` em `4108734` e sobre este
  branch**, em bytes brotli: `slice: forms + BR masks` 2 229 → 2 846 (teto 3 kB, dentro);
  `ceiling: full barrel ESM` 170 920 → 171 484 (teto 171 → 171,5 kB); `ceiling: full barrel CJS`
  202 112 → 202 679 (teto 202,2 → 202,7 kB). O `MoneyInput` saiu de `masked-inputs.tsx` para
  `money-input.tsx`: o `forwardRef` não é removido pelo tree-shaking, então o `AuthFieldControl`
  (que importa `CPFInput`/`CNPJInput`/`PhoneInput` dali) carregava o `MoneyInput` junto —
  `slice: auth screens` cai de 9 192 → 8 946.
- **Soma de #684 + #687, remedida na fila de merge** (`npm run build && npx size-limit --json` sobre
  `origin/main` em `e336619` + este branch, bytes brotli): `slice: createZip` 5 807 → 5 847 (teto
  5,81 → 5,85 kB) — o #687 não toca o `zip.ts`, os 40 B só aparecem na soma dos dois;
  `ceiling: full barrel CJS` 202 679 → 203 015 (teto 202,7 → 203,1 kB).

### Adicionado

- **`LiveRouteMap`: destaque, texto e ícone no glifo, e `markerScale`** (#688). Quatro campos novos,
  pedidos pelo mapa ao vivo do BusCar: `LiveRouteMarker.emphasis` (glifo 1,4× maior com halo na cor
  do tipo — o "Seu embarque" entre as paradas), `glyphText` (texto curto dentro do glifo, como a
  ordem da parada; o `badge` continua livre para a contagem), `icon` (SVG numa caixa 24×24, pintado
  por `currentColor` — `<Flag />` do `lucide-react` vira a bandeira de chegada) e `markerScale` no
  mapa (escala forma, badge e anel de foco num `<g>` interno, porque o `transform` do `<g>` externo
  já posiciona). Com `glyphText`/`icon` a parada cresce de 16 para 20 px para o texto caber em 12 px.
  O `badge` passou a ser desenhado fora do botão (o número já está no nome acessível): dentro dele,
  `glyphText` "2" + badge "3" viravam o rótulo visível "23", e o axe reprovava label-in-name
  (WCAG 2.5.3). As tintas do texto medem 8,65 / 5,17 / 4,83:1 (origem, parada, destino) no tema claro e 10,28 /
  5,25 / 5,13:1 no escuro, no Chromium e num teste que lê o `colors.css`.
- **`LiveRouteMapLegend`** (#688): legenda que desenha os **mesmos** glifos do mapa (`MarkerShape`
  e `VehicleShape` compartilhados, mesmas classes e tokens), com `items` (`symbol`, `label`,
  `emphasis?`, `glyphText?`, `icon?`), `markerScale` e `label`. Sem `items`, lista os seis símbolos
  em PT-BR. Tipos novos: `LiveRouteLegendItem`, `LiveRouteLegendSymbol`, `LiveRouteMapLegendProps`.
- **Doc: as variáveis CSS que o `LiveRouteMap` lê**, numa tabela, com quatro tokens novos de
  componente: `--tempest-live-route-badge` / `-badge-text` e `--tempest-live-route-{origin,stop,
destination}-ink`.

### Corrigido

- **Marcador do `LiveRouteMap` tinha alvo de toque de 16 px** (#688). Medido no Chromium sobre a
  gallery da 0.91.0 (`elementFromPoint` em 16 direções, a cada 2 px): a parada só respondia dentro
  do disco de 16 px e num anel de 3 px a 16 px do centro — o traço transparente do anel de foco —,
  com zona morta entre os dois. Agora um círculo invisível de **44 px** (WCAG 2.2 SC 2.5.5) recebe
  o toque em qualquer `markerScale`; medido depois: 42–44 px sólidos (amostragem de 1 px). Por isso o
  `markerScale` padrão continua `1` — a issue pedia a escala para conseguir tocar, e o defeito era
  o alvo, não o desenho.
- **O número do `badge` sumia num tema parcial** (#688). O selo era `--tempest-text` de fundo com o
  número em `--tempest-bg`: 17,75:1 no tema claro do SDK e 17,51:1 no escuro — o tema do próprio
  SDK nunca falhou. Mas o contraste dependia de dois tokens que o app troca separados, e um tema
  que clareou `--tempest-text` sem mexer em `--tempest-bg` deu **1,11:1** (o caso do BusCar,
  reproduzido no Chromium). Documentar a dependência seria aviso no lugar de correção: o selo
  passou ao par neutro fixo do `Badge` sólido (`--tempest-gray-700` + `--tempest-neutral-on-solid`),
  **10,46:1** nos dois temas e com o tema parcial. No tema escuro o selo deixa de ser claro e passa
  a cinza-escuro com número branco.

### Budgets

- **`slice: LiveRouteMap` sobe pela simbologia** (#688, `npm run build && npx size-limit --json`
  sobre a `main` em `4108734` e sobre este branch, em bytes brotli): 8 395 → 9 118 B (teto 8,4 →
  9,2 kB). A legenda fica fora dessa fatia. `ceiling: full barrel ESM` 170 920 → 171 942 B (teto 171
  → 172,1 kB); `ceiling: full barrel CJS` 202 112 → 203 456 B (teto 202,2 → 203,5 kB); `styles.css`
  32 355 → 32 526 B (teto 32,4 → 32,6 kB). `slice: AIChat` 11 253 → 11 334 B (teto 11,31 → 11,4 kB)
  sem código novo: o bundle minificado tem os mesmos 32 279 B dos dois lados e só troca a atribuição
  de identificadores, o que mexe no brotli.

## [0.91.0] — 2026-11-20

### Adicionado

- **`/br`: coordenada da sede do município — `municipalitySeat(id)`** (#677). Até aqui o `/br` só
  tinha o centróide do **território**, e quem marcava a cidade no mapa caía longe dela: no mapa ao
  vivo do BusCar o marcador de Picos ficava a ~6 km da cidade, fora da linha da rota. Medido sobre
  5570 dos 5571 municípios, os que têm as duas coordenadas (`node` sobre `br-centroids.json` × CSV fixado,
  haversine): centróide × sede tem mediana **5,6 km**, p90 **20,9 km**, p99 93 km, 3067 a mais de
  5 km, e Altamira (PA) a 410 km. Fonte: `kelvins/municipios-brasileiros` (MIT), a mesma do
  `tempest-fastapi-sdk`, fixada pelo commit `503e2f70` e pelo SHA-256 do CSV — conferido linha a
  linha contra o `_br_municipalities_data.py` do backend: **0 de 5571** coordenadas diferentes.
  Novo gerador `scripts/gen-br-seats.mjs` (rodado pelo `npm run gen:geodata`) baixa com teto de
  tamanho, confere o hash, faz parse estrito do CSV e grava `src/br/data/br-seats.json` com a
  licença MIT dentro (`source.licenseText`). Nome e UF continuam do IBGE, unidos pelo código.
  **5 sedes da fonte caem fora do próprio município** (Pau d'Arco/PA a 750 km, Cerro Azul/PR a
  360 km, Alto Paraíso/PR 288 km, São Sebastião da Vargem Alegre/MG 157 km, São Caetano/PE 6,8 km
  fora da divisa): para essas o dado traz o centróide, listado em `centroidFallback` e fixado no
  guard. Boa Esperança do Norte (MT), sem malha e portanto sem centróide, ganha coordenada pela
  sede. Tipos novos: `MunicipalityPoint` (com o campo `point: "seat" | "centroid"` dizendo qual
  coordenada a linha carrega), `MunicipalityPointKind` e `MunicipalityPointOptions`.
  `MunicipalityCentroid` vira alias depreciado de `MunicipalityPoint`.

### Alterado

- **`geocodeMunicipality`, `searchMunicipalities`, `nearestMunicipality` e o `MunicipalitySearch`
  respondem com a sede por padrão** (#677). Todo uso documentado delas é "marcar a cidade",
  "distância até a cidade" ou "mais perto de mim", e para isso o centróide estava errado por
  quilômetros — um aviso na doc não resolveria. Antes: `geocodeMunicipality("Picos", "PI")` →
  `-7.0567, -41.5176` (centróide). Depois: `-7.07721, -41.467, point: "seat"`. Cada linha ganhou
  `point`. **Migração**: quem precisa do centróide (enquadrar, rotular, choropleth) passa
  `{ point: "centroid" }` — `geocodeMunicipality(nome, uf, { point: "centroid" })`,
  `searchMunicipalities(q, { point: "centroid" })`, `nearestMunicipality(coord, { point:
"centroid" })` — ou chama `municipalityCentroid(id)`, que não mudou, assim como `stateCentroid` e
  `reverseGeocode` (que segue usando o centróide para escolher a UF candidata e no fallback).

- **`lucide-react` 1.41 → 1.77, com piso `^1.77.0` na dependência e o registro de ícones
  regerado.** São **2409 slugs** (2098 canônicos + 311 aliases) em 53 shards, contra 2065 (1807 + 258) em 46. Nenhum slug some — os 2065 antigos continuam todos no registro (`comm` entre o
  `docs/assets/icon-slugs.csv` da `main` e o novo) —, mas o lucide **renomeou 45 canônicos**, que
  viraram alias: `circle-alert` → `circle-exclamation-point`, `triangle-alert` →
  `triangle-exclamation-point`, `building-2` → `building-complex`, `music` → `eighth-notes`,
  `bold` → `letter-b`, `heading` → `letter-h`, entre outros (lista inteira no CSV, coluna
  `canonical`). O que o consumidor vê: `<Icon>` renderiza o mesmo desenho pelos dois nomes, mas
  `normalizeIconName`, `resolveIconAlias`, o `onChange` do `IconPicker` e o `materialToLucide`
  passam a devolver o **nome novo** — `normalizeIconName("alert-circle")` era `"circle-alert"` e
  agora é `"circle-exclamation-point"`. Quem compara o slug devolvido com uma string fixa precisa
  atualizar a string; o valor gravado no banco continua resolvendo. `materialToLucide` aponta
  `business`, `error`, `error_outline`, `music_note`, `report_problem`, `warning` e
  `warning_amber` para os canônicos novos (o guard "nenhum par mira alias depreciado" pegou os
  sete). **Por que o piso subiu** (era `^1.31.0`, gerado da 1.41 sem subir): as tabelas e o módulo
  do `tempestIcons()` importam o ícone **por nome** do `lucide-react` do app, e
  `CircleExclamationPoint` não existe num lucide resolvido dentro do range antigo — o app que já
  tinha um lucide mais velho travado no lock quebrava no import. O `scripts/gen-icons.mjs` passou a
  ler o formato que o lucide 1.77 emite (`const __iconData = { name: "…" }` +
  `createLucideIcon(__iconData)`), em vez de falhar com "2098 icon module(s) matched neither the
  canonical nor the alias shape".
- **`template/` sem o `overrides` de `minimatch`; piso do `typescript-eslint` em `^8.73.0`.** O
  `typescript-eslint` 8.73.0 é o primeiro estável cujo `typescript-estree` declara
  `minimatch ^11.0.1` (o 8.72.2 declara `^10.2.2`; `npm view
@typescript-eslint/typescript-estree@<v> dependencies.minimatch`), então o piso faz o que o
  override fazia desde a 0.86.0 (GHSA-g3hv-75wg-m249). O override saiu também do `package.json` da
  raiz; o do `@microsoft/api-extractor` fica, porque o 7.60.1 ainda fixa `minimatch 10.2.3`. O
  scaffold também sobe `react`/`react-dom` ^19.3.1, `react-router` ^8.5.2, `@types/react(-dom)`
  ^19.3.0, `@vitejs/plugin-react` ^6.3.0, `eslint-plugin-react-refresh` ^0.5.8, `globals`
  ^17.14.0, `prettier` ^3.10.1 e `vite` ^8.3.8; o `template-pwa/` pede `sharp` ^0.35.5. O
  `typescript` do template continua `~6.0.3` — ver `docs/internal/decisions.md` (TypeScript 7).
  O teste `test/scaffold-template.test.ts` que reprovava "quando o upstream corrigir" foi
  reescrito: agora afirma que o override não existe e que o piso garante o `minimatch` corrigido.

### Budgets

- **`slice: http client` e `slice: typical app` sobem com a checagem de época antes do ciclo de 401**
  (auditoria run-17). As duas estavam no teto exato sobre a `main`. Antes/depois com
  `npm run build && npx size-limit --json` sobre a `main` em `bd0a15c` e sobre este branch, em bytes
  brotli: `slice: http client` 5 900 → 5 933 (teto 5,9 → 5,94 kB); `slice: typical app (shell + 5
components + http + auth + hook)` 12 898 → 12 920 (teto 12,9 → 12,93 kB). `slice: resumable upload`
  5 385 → 5 377, dentro do teto.

- **Ícones e `VideoPlayer` sobem com o `lucide-react` 1.77**, que emite cada ícone com o nome e o
  tamanho junto do desenho (`__iconData`) — só as checagens que medem lucide mudaram. Antes/depois
  com `npm run build && npx size-limit --json` sobre a `main` em `3576adc` e sobre este branch, em
  bytes brotli: `slice: VideoPlayer` 4 017 → 4 767 (teto 4,5 → 4,8 kB); `slice: icons — {
validateIconName }` 9 255 → 10 750 (teto 9,5 → 10,8 kB, a lista tem 2409 slugs em vez de 2065);
  `ceiling: icons — { IconPicker }` 23 947 → 27 343 (teto 25 → 27,4 kB); `{ Icon }` com todos os
  shards 137 166 → 161 319 (teto 140 → 162 kB, 53 shards); superfície inteira de `/icons` 145 501 →
  170 666 (teto 148 → 171 kB). O maior shard passou a ser o `shard-06` (6 627 B; o `shard-43`, que
  a checagem apontava, mede 4 069), e o teto dele foi de 5,5 para 6,7 kB — medido com cada um dos
  53 shards como entrada própria do `size-limit`: menor 3 228 B (`shard-52`, 18 ícones), mediana
  5 177 B. `slice: icons — the Material Symbols bridge` 2 027 → 2 043, dentro do teto. Nenhuma
  outra das 61 checagens mudou um byte.

- **`br entry` sobe com o índice de sedes**, um chunk lazy próprio (`br-seats`), carregado só por
  quem pede a sede — quem usa o centróide continua baixando só o `br-centroids`, e o barrel síncrono
  não muda (`npm run build && npx size-limit --json` sobre a `main` em `d205818` e sobre este
  branch): 503 232 → 544 536 B, teto 515 → 545 kB. O chunk sozinho: 385 667 B de JS, 103 348 B
  gzip, 80 184 B brotli (o de centróides: 101 579 / 79 122). Juntar a sede ao `br-centroids` foi
  medido e rejeitado: 138 kB gzip para todo usuário de geocode, contra os 99 kB de hoje.
  `slice: BR payment rails` 9 933 → 9 941 B, dentro do teto.

### Segurança

- **`createApiClient`: o `401` de uma sessão que já acabou não chama mais `refresh` nem
  `onUnauthorized`** (auditoria run-17, low). O cliente lia `endedOnArrival` e mesmo assim rodava o
  ciclo de 401: num `createApiClient` próprio (fora do `createTempestAuth`, que já comparava a
  época), o 401 atrasado da conta A que chegava depois de `logout()` + `login(B)` chamava o
  `onUnauthorized` que desloga — e derrubava a sessão de B —, ou rodava o `refresh` com o contexto
  de A sob B. O mesmo valia para o 401 da **repetição** depois do refresh e para o 401 de uma
  request **sem token** que chegava depois do `login(B)`. Agora a época é comparada na chegada,
  antes de qualquer hook — no primeiro 401 e no da repetição —, e a request rejeita com
  `SessionSupersededError`. A regra do #646 fica: um 401 cujo **próprio** tratamento encerra a
  sessão (refresh que falha e desloga, `onUnauthorized` que chama `logout()`) continua rejeitando
  com o 401. **4 dos 5 testes novos falham sobre a `main` em `bd0a15c`** (o quinto é o controle da
  sessão corrente) — `src/http/api-client.unauthorized-session.test.ts`.
- **`createResumableUpload`: o `abort({ discard: true })` de um handle sem vínculo guardado de antes
  de um `clear()` não apaga mais o registro da sessão seguinte** (auditoria run-17, low). Num upload
  por cookie ou anônimo (sem `getToken` nem `getPrincipal`), o `ownerMoved()` respondia "não mudou"
  sem olhar a geração do `clear()`: o descarte mandava o `DELETE` com os cookies de B e apagava o
  registro de B, que fica sob a mesma chave para o mesmo arquivo. Agora todo handle já anexado é
  conferido contra o `clear()`, e um `getPrincipal` que lança conta como dono mudado em vez de
  fazer o `abort()` rejeitar. **2 dos 3 testes novos falham sobre a `main` em `bd0a15c`** (o
  terceiro é o controle sem `clear()`) — `src/http/resumable-upload.clear.test.ts`.
- **`persistQueryClientOffline`: o `setQueryData` feito deslogado depois de uma sessão não vai mais
  para o snapshot** (#653, auditoria run-14 U7 / run-15). Uma promise do app iniciada na sessão de A
  que gravava dados de A com `setQueryData` depois do `logout()` e do `clear({ resetClient: true })`
  — quando nenhum handle observava o client — era gravada com a impressão de B pelo handle criado
  no login de B (medido na 0.90.0: linha com o dono de B e `a-late: ["private-of-A"]`; com o handle
  novo criado logo após o logout, também no snapshot anônimo do intervalo). Agora o client é
  observado desde o primeiro handle com `auth` ou `getPrincipal`, e a query escrita por
  `setQueryData` (`action.manual` do TanStack, fixado em teste) com ninguém logado, depois que
  alguém esteve, fica fora de todo snapshot até um fetch substituir o dado. Só ela sai: B continua
  persistindo, e query buscada no intervalo (catálogo público) também. A proposta da issue —
  encerrar a anotação inteira — foi medida e rejeitada: B deixava de persistir em 4 de 4 cenários
  com escrita no intervalo, inclusive o carrinho de visitante. Custo documentado: `setQueryData`
  de visitante depois de um logout só persiste depois de buscado de novo.

### Budgets

- **`slice: road map-matching` sobe pelo limite com tempo** (#667, `npm run build && npx size-limit
--json` sobre a `main` em `d205818` e sobre este branch): 3 585 → 3 673 B (teto 3,6 → 3,7 kB).
  `slice: LiveRouteMap` 8 277 → 8 395 B (teto 8,4 kB), `ceiling: full barrel ESM` 170 903 →
  170 917 B e `CJS` 202 140 → 202 195 B seguem nos tetos.
- **Budgets remedidos sobre a soma com a `main` ao mergear #675** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 170 903 B (teto 170.3 kB → 171 kB); `ceiling: full barrel CJS` 202 140 B (teto 201.4 kB → 202.2 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #674** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 169 738 B (teto 169.7 kB → 169.8 kB); `ceiling: full barrel CJS` 201 024 B (teto 200.9 kB → 201.1 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Tetos do barrel sobem pelo observador do client** (`npm run build && npx size-limit --json` sobre
  a `main` em `d272b88` e sobre este branch): `ceiling: full barrel ESM` 168 996 → 169 220 B (teto
  169,1 → 169,3 kB); `ceiling: full barrel CJS` 200 182 → 200 738 B (teto 200,2 → 200,8 kB).
- **`createApiClient`: `refresh()` que lança depois de uma troca de conta não entrega mais o 401 da
  conta anterior** (#657, auditoria run-16 §6). Com um `refresh` próprio, `logout()` + `login(B)`
  durante o hook e o hook rejeitando em seguida, a request rejeitava com o `TempestApiError` de A
  (envelope `detail`/`code` no `onError` de B) e chamava o `onUnauthorized` sob B — um
  `onUnauthorized` que chama `logout()` derrubava a sessão de B. Agora rejeita com
  `SessionSupersededError`, sem chamar `onUnauthorized`. O sinal é a credencial que ficou: época
  mudou **e** o token atual não é o da request nem vazio. Refresh que falha e desloga (sem token) e
  `onUnauthorized` que chama `logout()` continuam rejeitando com o 401 (regra do #646). O mesmo vale
  quando a troca acontece enquanto o `onUnauthorized` aguarda.
- **`createResumableUpload`: `abort()` sem `discard` depois de uma troca de conta esquece o registro
  da conta anterior** (#657, run-16 §6). Com chunk em voo ou com o handle pausado, o `abort()` sem
  `discard` voltava antes de apagar o registro, e a URL de upload e a `Idempotency-Key` de A
  ficavam no storage de B até um `clear()`. Agora, quando o dono que anexou o run mudou
  (`getPrincipal`/sessão do preset trocou, ou o storage foi limpo), o registro **deste** upload é
  apagado como numa supersessão; registro que B gravou sob a mesma chave fica, e nada vai ao
  servidor. Na mesma sessão, o `abort()` sem `discard` continua guardando o ponto de retomada.
- **`ResumableUploadStorage.deleteIf` (opcional): esquecer o registro de uma conta que saiu numa
  operação só** (#657, run-16 §6). O `forgetSupersededRecord` lia o registro, comparava dono e
  `Idempotency-Key` e apagava a chave numa segunda chamada; com um storage assíncrono, um registro
  que a conta seguinte gravou entre as duas era o apagado, e o upload dela recomeçava. Quando o
  storage tem `deleteIf(key, matches)`, a comparação e a remoção vão numa chamada; o
  `createLocalUploadStorage()` já o implementa. Storage sem `deleteIf` continua no `get` + `delete`.
- **Aviso em dev para upload sem vínculo de sessão** (#657, run-16 §6). `uploadWithProgress` com
  `getToken` que não é o getter do `createTempestAuth` e sem `sessionKey`, e `createResumableUpload`
  com esse `getToken` e sem `getPrincipal`, ficam sem vínculo de sessão (documentado): a resposta
  que chega depois de uma troca de conta vai para a conta nova, e o run resumível não percebe a
  troca no meio. Nada avisava quem escreveu `() => auth.getToken()`. Agora um build de
  desenvolvimento dá um `console.warn` por getter, no mesmo padrão do
  `provideBackgroundSyncCredentials()` sem `getPrincipal`; produção fica em silêncio.
- **`createDeviceFacts`: `platformVersion` das Client Hints passa por allowlist** (#657, run-16 §6).
  A versão vinha interpolada como chegava, e um navegador/WebView que respondesse `"14 user=alice"`
  subia `os_version: "Android 14 user=alice"` (no macOS, `"macOS …"`; no Windows o `parseInt` lia
  um major de texto livre). Agora só passa número com ponto (`^\d{1,5}(\.\d{1,5}){0,3}$`, o
  formato de `14.0.0`/`15.0.0`/`14.2.1`); o resto é ignorado e fica a versão do user agent, como já
  acontecia com o modelo (#644).
- **`device_model`: teto de 40 caracteres mantido, por medição (decisão, sem mudança de
  comportamento)** (#657, run-16 §6). Sobre os 44 809 modelos distintos da lista de aparelhos do
  Google Play que passam a allowlist: teto 30 derrubaria 41 modelos reais, 24 derrubaria 251;
  exigir dígito derrubaria 4 334, dígito ou hífen 4 108. Modelo real também é texto livre
  (`HTC Sensation XE with Beats Audio Z715a`, 39), então nenhuma regra de forma separa um nome
  curto com número de um modelo. Método em `docs/internal/decisions.md`; um teste fixa modelos
  reais longos e sem dígito.
- **`createZip` recusa sósias Unicode que formam zip-slip** (#657, run-16 §6). `．．/x` (U+FF0E),
  `．．＼x` (U+FF3C), `..∕x` (U+2215), `‥/x` / `․․/x` (U+2025/U+2024), `..¥x` (U+00A5) passavam
  pelas checagens ASCII; um extrator que aplica NFKC, ou que converte o nome para a página de
  código ANSI do Windows com _best-fit_ (`WideCharToMultiByte`), devolve `.`, `/`, `\` ou `:` e o
  nome escapa da pasta. Decidido recusar, não só documentar: o nome agora é dobrado (tabela
  _best-fit_ portada de `WindowsBestFit` da Unicode, NFKC, `\` como separador) e recusado se virar
  caminho absoluto, letra de drive ou segmento `..`. Sósia que não forma escape
  (`recibo ¥1000.pdf`, `a．b.jpg`) passa como está, então nome legítimo em japonês ou com moeda
  segue funcionando.
- **Regra para a request deslogada repetida com o token de um `login()` (decisão, sem mudança de
  comportamento)** (#657, run-16 §6). O ciclo de 401 do `createTempestAuth` (`refreshFor`) repete
  uma request anônima com o token do login que estava em voo (#496); o `retry` do
  `createApiClient` recusa o mesmo formato (#655). A divergência fica, de propósito: um 401 diz que
  a request anônima não fez nada e precisa de sessão; uma falha de `retry` não diz nada sobre
  credencial e pode ter sido executada. Request que saiu **com** token nunca repete em outra
  sessão por nenhum dos dois. Documentado em `docs/auth.md`/`.en.md` e fixado em
  `src/auth/create-tempest-auth.replay-rule.test.ts`.

### Corrigido

- **`deepEqual` (de `useDeepMemo` e `useDraftFilters`) compara buracos de array** (#657, run-16 §6).
  O `every` pulava buracos: `deepEqual(new Array(1), ["x"])` dava `true` e o inverso `false`, e o
  `useDeepMemo` devolvia a referência antiga quando um buraco era preenchido. Agora a comparação é
  índice a índice, e um buraco só é igual a outro buraco — distinto de um índice com `undefined`,
  como uma chave ausente já era distinta (#645). Só correção de UI.

### Budgets

- **Hardening da run-16 (#657)**, medido com `npm run build && npx size-limit --json` sobre a `main`
  em `d272b88` e sobre este branch: `slice: http client` 5 722 → 5 900 B (teto 5,8 → 5,9 kB; o
  aviso de dev do `uploadWithProgress` e o `sessionReplacedSince`); `slice: resumable upload`
  5 150 → 5 385 B (teto 5,2 → 5,4 kB; `deleteIf`, `abort()` e o aviso de dev); `slice: createZip`
  5 619 → 5 779 B (teto 5,65 → 5,8 kB) e `createZip + writeXlsx` 6 723 → 6 892 B (teto 6,75 →
  6,9 kB), pela tabela _best-fit_ e a dobra NFKC; `ceiling: full barrel ESM` 168 996 → 169 677 B
  (teto 169,1 → 169,7 kB); `ceiling: full barrel CJS` 200 182 → 200 877 B (teto 200,2 → 200,9 kB).
  `typical app` (12 877 → 12 898 B) e `device facts` (1 219 → 1 249 B) seguem nos tetos.

### Adicionado

- **Map-matching com fonte esparsa: posição com `timestamp`** (#667). `matchToRoads`,
  `createRoadMatcher` e o `LiveRouteMap` com `roads` aceitam o tempo de cada posição (tipo novo
  `RoadFix`; `TrackPoint` serve como está), e com tempo nas duas posições o desvio máximo vira
  `maxDetourM + detourPerSecondM · min(Δt, maxIntervalS)`. Opções novas em `ROAD_MATCH_DEFAULTS`,
  escolhidas por medição: `detourPerSecondM` 2 e `maxIntervalS` 60. Sem `timestamp` o resultado é
  idêntico ao de antes. Medido (`npm run build && node scripts/bench-br-osm.mjs [cache-dir]`,
  corridas de 1 Hz raleadas): quebras por 1000 posições a 5 / 10 / 30 s de 5,7 / 10,1 / 24,2 para
  5,4 / 8,9 / 13,8, e **0 / 0 / 0** nas corridas a ≥ 6 m/s (eram 0,8 / 1,5 / 9,3), com a rota a
  mais em 1,3% → 1,6% a 5 s (o desvio fixo de 1000 m dava 6,1%). O que sobra de quebra é contramão
  (0,3 / 0,6 / 0 com todas as ruas em mão dupla). Kubicka a 1 Hz sem regressão (92,33% → 92,34% de
  rua certa com tempo; `npm run build && node --expose-gc scripts/bench-map-matching.mjs`).
- **`LiveRouteMap` encaixa o veículo na rua: prop `roads`** (resto da fase 2 do #667). Com um grafo
  do `createRoadGraph`, o mapa (1) desenha as ruas como camada vetorial por baixo de rota e trilha,
  offline, sem tiles; (2) passa cada `vehicle.position` por um `createRoadMatcher` interno (padrões
  medidos, `lag` 5) e desenha o veículo no ponto encaixado, com a seta na direção da aresta quando a
  posição não traz `heading`; (3) desenha a `trail` pelas ruas encaixadas (`matchToRoads`), dobrando
  a esquina. **Sem código no app**: `vehicle.position` continua sendo a posição crua. Callback
  opcional **`onMatch`** recebe cada encaixe (a aresta do app com seus metadados, o ponto, a
  distância) ou `null`. Sem rua a até 200 m, o veículo aparece na posição crua com um anel
  tracejado no lugar do halo — nunca some. Sem `roads`, nada muda (teste fixa: camada ausente,
  trilha `polyline` crua, matcher nunca carregado). `LiveRouteMap`/`LiveRouteMapProps` ficaram
  genéricos na aresta (`<E extends RoadEdge>`), inferida do `roads`. Ruas com tokens próprios
  sobrescrevíveis, `--tempest-live-route-road` (padrão `--tempest-bg`) e
  `--tempest-live-route-road-casing` (padrão `--tempest-text-subtle`); contraste medido no
  Chromium, sem `transition`: borda da rua × fundo do mapa **4,48:1** claro / **4,24:1** escuro;
  trilha × leito 4,83 / 5,28; rota × leito 7,69 / 9,11; anel tracejado × fundo 4,35 / 4,31 (piso
  não-textual 3:1). Na gallery (`#ex-live-route-roads`, posições com ruído lateral de até 12 m,
  várias mais perto da rua paralela a 22 m), as 18 posições da avenida ficaram na avenida em
  390×844 e 1280×800, claro e escuro, com e sem `prefers-reduced-motion`. Doc em `docs/geo.md`.

### Budgets

- **O matcher entra por import dinâmico** (`src/geo/live-route-snap.ts`), então quem não passa
  `roads` não o baixa. Medido sobre o `dist` com esbuild (`bundle` + `minify`, CSS como módulo
  vazio, import dinâmico `external` — o chunk que o bundler do app separa; a build da gallery, em
  Vite, emite `live-route-snap-*.js` à parte), brotli: `{ LiveRouteMap }` **4 671 → 5 334 B** de
  saída; com o matcher no mesmo arquivo seriam 8 416 B.
- **`slice: LiveRouteMap` vira teto com o matcher embutido**, como a fatia `Chat`: o `size-limit`
  não faz splitting e inlina o import dinâmico (`npm run build && npx size-limit --json` sobre a
  `main` em `d272b88` e sobre este branch): 4 658 → 8 277 B, teto 4,9 → 8,4 kB.
- **Barris e folha**: `ceiling: full barrel ESM` 168 996 → 170 147 B (teto 169,1 → 170,3 kB);
  `ceiling: full barrel CJS` 200 182 → 201 334 B (teto 200,2 → 201,4 kB); `styles.css` 32 252 →
  32 355 B (teto 32,3 → 32,4 kB). `slice: road map-matching` 3 495 → 3 585 B e `slice: geo`
  3 800 → 3 806 B sem mudança de código nessas fatias: o esbuild passa a embrulhar o
  `map-matching` em inicialização preguiçosa por ele ser alvo de import dinâmico (o arquivo
  `dist/geo/map-matching.js` é byte a byte o mesmo); os tetos não mudam.

### Interno

- **Dependências de desenvolvimento na versão mais nova dentro da major** (auditoria de
  20/11/2026; `npm outdated` e `npm audit` com 0 vulnerabilidades antes e depois, na raiz e na
  gallery): `@microsoft/api-extractor` 7.59 → 7.60.1, `@playwright/test` 1.63 → 1.65.1,
  `@tanstack/react-query` 5.102 → 5.108.1, `@testing-library/user-event` 14.6.7 → 14.6.13,
  `@tiptap/*` 3.31 → 3.35.0, `@types/node` 26.4 → 26.6.6, `@types/react(-dom)` → 19.3.0,
  `@vitejs/plugin-react` 6.1 → 6.3.0, `axe-core` 4.13 → 4.14.1, `dexie` 4.4.5 → 4.4.7,
  `eslint-plugin-react-refresh` 0.5.6 → 0.5.8, `fake-indexeddb` 6.2.5 → 6.2.8, `globals` 17.12 →
  17.14.0, `jsdom` 30.0.1 → 30.1.3, `lint-staged` 17.4 → 17.6.1, `onnxruntime-web` 1.29 → 1.31.1,
  `prettier` 3.9.6 → 3.10.1, `react`/`react-dom` 19.2.8 → 19.3.1, `react-hook-form` 7.87 → 7.92.0,
  `react-router` 8.3.1 → 8.5.2, `recharts` 3.10 → 3.11.0, `size-limit` 13.0.3 → 13.1.1,
  `typescript-eslint` 8.69 → 8.73.0, `vite` 8.3.5 → 8.3.8, `vite-plugin-dts` 5.1.0 → 5.1.2,
  `zustand` 5.0.15 → 5.1.0. Os pisos do `devDependencies` acompanham. Nenhum range de `peer` nem
  de dependência de runtime mudou, fora o `lucide-react` (ver **Alterado**). O jsdom 30.1 passou a
  devolver o `background` computado por extenso (`rgb(255, 0, 0) none repeat scroll …`): o teste
  do `ScrollArea` que conferia o `style` repassado lê agora a declaração inline. Ficam para PRs
  próprios as majors `vitest`/`@vitest/coverage-v8` 5, `jsdom` 31, `@testing-library/jest-dom` 8
  e `size-limit` 14; o TypeScript 7 fica de fora (decisão registrada em
  `docs/internal/decisions.md`).
- **`axe-core` 4.14 liga a regra `label-content-name-mismatch` (WCAG 2.5.3) por padrão, e o
  baseline do sweep da gallery ganhou 41 `incomplete` dela em cada célula** (`e2e/axe-baseline.json`).
  Os 41 nós são todos botões só com glifo e nome em `aria-label` — `‹`/`›` (mês do `DatePicker`,
  página, slide), `×` (remover chip/filtro, fechar, descartar notificação), `−`/`+` do
  `NumberInput`, `«`/`»`/`‹`/`›` do `Transfer`, `👁` do campo de senha, `+` do FAB. O axe não decide
  se um símbolo é texto e devolve `incomplete` ("Unable to determine if the visible text is part of
  the accessible name"); a regra **não** acusou nenhuma violação na gallery. Não é defeito do SDK:
  o Understanding do SC 2.5.3 diz que texto "used in a symbolic manner" não é rótulo visível, e cita
  justamente o `>` como seta de "Next". Medido numa página isolada com o axe 4.14.1: envolver o glifo
  em `<span aria-hidden="true">` **não** muda o resultado (continua `incomplete`), enquanto
  `aria-label="Enviar agora"` sobre o texto "Salvar" vira violação — a regra pega o caso real.

- **`overrides.rolldown` continua em 1.2.14.** O `vite` 8.3.8 pede `rolldown ~1.2.18`; sem o
  override o lock resolve 1.2.19, e o `dist/styles/core.css` volta a ter o CSS de todo componente:
  269 102 B contra 17 864 B (`npm run build && stat -c %s dist/styles/core.css`, com e sem o
  override, em 20/11/2026). O build com o 1.2.14 sob o vite 8.3.8 passa com os guards de dist.
- **Toolchain de teste nas majors novas: `vitest` e `@vitest/coverage-v8` 4.1.12 → 5.1.1, `jsdom`
  30.0.1 → 31.0.1, `@testing-library/jest-dom` 7.0.1 → 8.0.0** (só `devDependencies`; o pacote
  publicado não muda). Adaptações, cada uma pelo que a fonte primária diz (guia de migração do
  Vitest 5 e release notes do jest-dom 8, que só suporta Vitest ≥ 5):
  - o `tsconfig.json` passa a carregar `@testing-library/jest-dom/vitest` no `types`: o Vitest 5
    não lê mais matcher declarado no `jest.Matchers` global, e com a raiz do jest-dom todo
    `toBeInTheDocument` virava erro de tipo;
  - o Vitest 5 limpa os mocks antes de cada teste (`clearMocks: true` por padrão). Um teste do
    `/neural` conferia `addModule` em `FakeAudioContext.instances`, lista estática com os contextos
    dos testes anteriores, e só passava porque os mocks deles ainda tinham uma chamada — agora
    confere os dois contextos que ele cria;
  - o jsdom 31 serializa estilo inline como o CSSOM manda: número com 6 dígitos significativos
    (`aspect-ratio: 1.33333 / 1`, `width: 33.3333%`), `0` com unidade em `minmax(0px, 1fr)`,
    `translateX(0%)` sem o `-0` e `translate(40px)` sem o `0px` do eixo y. As asserções de
    `AspectRatio`, `BarList`, `Carousel`, `FilterPanel`, `Form`, `Grid`, `ImageCropper` e
    `VideoPlayer` foram para a forma nova; nenhum componente mudou. O `ScrollArea` lê o `style`
    inline em vez do `background` computado (por extenso desde o jsdom 30.1).

  Cobertura com `npm run test:coverage` no branch: 99,12% linhas / 98,29% statements / 99,14%
  funções / 95,55% branches, acima dos pisos 99/98/99/95; 9519 testes em 733 arquivos.
  **Vitest do consumidor**: o SDK não declara faixa de Vitest (quem escolhe é o app), então o
  `scripts/smoke-vitest.sh` passou a rodar todos os cenários no Vitest 4 **e** no 5 — o
  `tempestVitest()` funciona nos dois (4.1.12 e 5.1.1, sobre o tarball da 0.90.0), e sem ele os
  dois caem no `Unknown file extension ".css"`, como a doc afirma.

- **`size-limit` 13.0.3 → 14.3.0, medindo com `@size-limit/esbuild` + `@size-limit/file` 14.3.0 no
  lugar do `@size-limit/preset-small-lib`** (só `devDependencies`). O preset 14 trocou o esbuild
  pelo rolldown, e as 61 checagens remedidas com ele sobre o mesmo `dist` (`npm run build && npx
size-limit --json`, `main` em `3576adc`) mudaram de método, não de código: o rolldown recusa CSS
  (`UNSUPPORTED_FEATURE`), então as folhas passam a ser medidas cruas (`utilities.css` 1 360 → 3 451
  B, `styles/inverse.css` 1 655 → 3 053), e o JS vai de −25 046 B (barrel CJS 202 195 → 177 149) a
  +11 120 (`{ IconPicker }` 23 947 → 35 067) e +88 787 (`br entry` 544 536 → 633 323). Com o plugin
  de esbuild, as 61 checagens dão o mesmo byte que no size-limit 13 — nenhum teto mudou. Decisão e o
  que a reabre em `docs/internal/decisions.md`. O `esbuild` entra explícito no `devDependencies`
  (^0.28.2): o `tempestPwaDevSw` o importa em `dev` e o `tsc -b` do build o resolvia só porque o
  size-limit 13 o trazia — com o 14 sem ele, o build falhava em `Cannot find module 'esbuild'`.

## [0.90.0] — 2026-11-19

### Adicionado

- **Encaixe na rua por HMM: `createRoadGraph`, `matchToRoads` e `createRoadMatcher`** (fase 2 do
  #667). Funções puras em `src/geo/`, agnósticas de fonte: o grafo é `nodes` (coordenadas) +
  `edges` (pares de índices, dirigidos, com `twoWay` opcional e os metadados do app, devolvidos
  intactos em cada encaixe). `matchToRoads` é o modelo de Newson & Krumm (2009) com Viterbi —
  emissão gaussiana na distância, transição exponencial em `|linha reta − distância pela rede|`,
  Dijkstra limitado, quebra da cadeia em vez de falha, descarte de posições a menos de `2σ` da
  anterior (devolvidas projetadas na aresta da anterior, com `inferred: true`) — e devolve a aresta
  de cada posição e a rota inferida, com as arestas entre posições. `createRoadMatcher` é o mesmo
  modelo posição a posição, com Viterbi de atraso fixo (`lag`), para o mapa ao vivo. Padrões
  (`ROAD_MATCH_DEFAULTS`, `ROAD_MATCHER_DEFAULT_LAG`) escolhidos por varredura com
  `npm run build && node --expose-gc scripts/bench-map-matching.mjs` sobre os 100 trajetos do
  dataset de Kubicka et al.: **rua certa em 92,33% das 247 251 posições, 98,53% fora dos 3 trajetos
  marcados `hives`** (pátios sem rua no recorte do OSM), contra 85,7% do encaixe na rua mais próxima;
  99,27% do comprimento da rota recuperado; 8,1 µs por posição. Doc em `docs/geo.md`.
- **`scripts/bench-map-matching.mjs`** e **`scripts/kubicka-dataset.mjs`**: o bench da fase 2 e o
  carregador do dataset, agora compartilhado com o `scripts/bench-gps-map.mjs` da fase 0.

### Budgets

- **Fatia nova `slice: road map-matching`** (`{ createRoadGraph, matchToRoads, createRoadMatcher }`):
  3 495 B, teto 3,6 kB. A fatia `geo` não carrega o matcher (3 795 → 3 800 B).
- **Tetos do barrel sobem pelo matcher** (`npm run build && npx size-limit --json` sobre a `main` em
  `56e3f4a` e sobre este branch): `ceiling: full barrel ESM` 166 146 → 168 996 B (teto 166,2 →
  169,1 kB); `ceiling: full barrel CJS` 196 698 → 200 182 B (teto 196,8 → 200,2 kB). Os bytes são o
  modelo inteiro (índice espacial, Dijkstra, Viterbi em lote e incremental), que só quem importa
  paga.

## [0.89.0] — 2026-11-19

### Adicionado

- **`TrackPoint.speed` e `TrackPoint.heading`** (#662): o `createPositionTracker` /
  `usePositionTracker` copia `coords.speed` (m/s, a unidade do navegador) e `coords.heading`
  (graus) para cada ponto, com `null` quando o aparelho não informa ou manda valor não finito — o
  `heading` `NaN` de aparelho parado vira `null`. Opcionais no tipo, então trajetória montada à mão
  ou guardada antes continua válida.
- **`lastError` no `createPositionTracker` e no `usePositionTracker`** (#662): o erro por trás do
  `status` `"error"`, para a tela separar recusa (`code === 1`) de sinal perdido (`2`/`3`). Volta a
  `null` na recuperação, no `start()`, no `stop()` e no `clear()`.

### Corrigido

- **`createPositionTracker`: o `status` não fica mais preso em `"error"` depois de um erro
  passageiro do GPS** (#662). Um `POSITION_UNAVAILABLE` ou `TIMEOUT` punha o status em `"error"` e
  as leituras seguintes do `watchPosition`, ainda ativo, não o devolviam a `"tracking"`. Agora
  qualquer leitura recupera — inclusive uma que o filtro `minDistanceKm` descarta, porque ela já
  prova que o sinal voltou. `TIMEOUT` repetido mantém `"error"` e chama `onError` a cada vez.
  `PERMISSION_DENIED` continua terminal e agora também libera o watch morto, então `start()` volta
  a funcionar depois de o usuário liberar a permissão (antes era no-op até um `stop()`). Leitura ou
  erro que chega depois do `stop()` é ignorado. Testes em `src/geo/create-position-tracker.test.ts`
  e `src/geo/use-position-tracker.test.tsx` — **os 15 novos falham sobre a `main` em
  `0053a1f`**.

### Budgets

- **Budgets remedidos sobre a soma com a `main` ao mergear #665** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 166 146 B (teto 165 kB → 166.2 kB); `ceiling: full barrel CJS` 196 698 B (teto 195.7 kB → 196.8 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #664** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 162 755 B (teto 162.6 kB → 162.9 kB); `ceiling: full barrel CJS` 193 003 B (teto 193 kB → 193.1 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Recuperação do `createPositionTracker`, `lastError` e `speed`/`heading` (#662): barrel CJS
  191,9 → 192,0 kB.** Medido com `npm run build && npx size-limit --json` sobre a `main` em
  `0053a1f` e sobre este branch: 191 795 → 191 932 B (+137). As demais fatias seguem nos tetos.
- **`useInstallPrompt`: método `"open-in-browser"` para o navegador interno de apps** (#661). Link
  aberto dentro do WhatsApp, Instagram, Facebook, Messenger, TikTok, LinkedIn, Snapchat, LINE,
  Threads, X, WeChat ou Telegram resolve `"open-in-browser"` na hora, antes de `"ios"` e sem
  esperar o timer do `"manual"` — no iOS **e** no Android. Medido antes sobre a `main` em `0053a1f`
  com UAs reais: Instagram e WhatsApp no iPhone resolviam `"ios"` (Compartilhar → Adicionar à Tela
  de Início, que só o Safari tem), e o Instagram no Android ficava em `"none"` por 3 s e depois
  caía no `"manual"` apontando um menu sem "Instalar app". Safari, Chrome (`CriOS`), Firefox
  (`FxiOS`) e Edge (`EdgiOS`) do iOS continuam `"ios"`; Chrome do Android continua `"native"`. O
  resultado ganha `isInAppBrowser`. O nome é `"open-in-browser"`, e não `"ios-in-app"`, porque
  descreve a ação que a UI puxa e vale nas duas plataformas.
- **`isInAppBrowser()` e `IN_APP_BROWSERS`** exportados. A detecção é pelo token de cada app
  (`FBAN`/`FBAV`/`FB_IAB`/`MetaIAB`, `Instagram`, `Barcelona`, `WAiOS`/`WA4A`, `Line/`,
  `musical_ly`/`BytedanceWebview`/`trill_`, `LinkedInApp`, `Snapchat/`, `Twitter for`,
  `MicroMessenger/`), pelos globais do web view do Telegram e, no iOS, por UA WebKit sem `Safari/`
  fora do modo standalone. A regra "sem `Safari/`" sozinha, proposta na issue, deixaria passar
  WhatsApp, Instagram 393, Facebook (`MetaIAB`), TikTok e Snapchat, cujos UAs atuais trazem
  `Safari/`. 36 UAs reais (ua-parser-js `8b7f928` e inapp-spy `bd32bfd`, com a fonte ao lado de
  cada um) em `src/hooks/in-app-browser.test.tsx`.
- **`InstallButton` e `InstallBanner` cobrem o navegador interno sem mudança no app**: o
  `defaultInstallHint` mostra "Toque em ⋯ e escolha Abrir no Safari" no iPhone e o link **Abra no
  Chrome** (`intent://`) no Android, mais o botão **Copiar link**.
- **`InstallCopyLink`**: botão "Copiar link" que tenta `navigator.clipboard.writeText`, depois
  `execCommand("copy")` — o navegador interno costuma negar a Clipboard API — e, se nada
  funcionar, mostra o endereço num campo somente leitura já selecionado. Textos PT-BR por padrão,
  traduzíveis por `labels`.
- **`renderHint` que devolve `null` ou `undefined` cai no `defaultInstallHint`**, para um
  renderizador escrito só para `"ios"` e `"manual"` não deixar o botão "Como instalar" vazio
  dentro do Instagram.

### Budgets

- Medido com `npx size-limit --json` sobre a `main` em `0053a1f` e sobre este branch, os dois
  buildados (#661): barrel ESM 161 671 → 162 581 B (teto 161,9 → 162,6 kB), barrel CJS 191 795 →
  192 988 B (191,9 → 193 kB), `styles.css` 31 557 → 31 645 B (31,6 → 31,65 kB; as regras do
  `InstallCopyLink`), e `AIChat` 11 284 → 11 308 B (11,3 → 11,31 kB). O `AIChat` não carrega nada
  novo — um bundle esbuild de `{ AIChat }` não tem `WAiOS`, `Copiar link` nem `TelegramWebview`; os
  24 B são ruído de minificação e brotli, da mesma ordem dos ±20 B que outras fatias variaram para
  os dois lados. Fatia `offline + PWA surface`: 5 067 → 5 076 B, dentro dos 6 kB.
- **`LiveRouteMap`: mapa de viagem ao vivo** (#660). Rota planejada (`route`, tracejada) e trilha
  percorrida (`trail`, sólida) ao mesmo tempo; veículo (`vehicle: { position, heading?, label? }`)
  com seta de direção, deslizando entre duas posições (`animationMs`, padrão 600 ms; pula sob
  `prefers-reduced-motion`); marcadores com `kind` (origem/parada/destino, forma e cor por tipo),
  `badge` numérico e `content?: ReactNode`, que abre por clique, toque, `Enter` ou `Espaço`, com
  foco no painel e `Esc` devolvendo o foco ao marcador; `etaLabel` anunciado numa região `status`
  para leitor de tela (o app calcula, o mapa só diz). Com `follow`, uma posição nova **não
  reenquadra** o mapa: ele só desliza, no mesmo zoom, quando o veículo chega a 20% da borda; arrastar
  pausa o seguir e mostra **Recentralizar**. O enquadramento sai só de `route` + `markers`, então
  nenhuma posição do veículo dá zoom-out. SVG sem tiles e sem rede por padrão (offline e teste);
  `tileUrl` desenha tiles do **seu** servidor na mesma projeção, sem Leaflet. Componente novo em vez
  de estender o `TrajectoryMap`: aquele plota uma trajetória gravada, reenquadra a cada mudança e é
  `role="img"` (filhos interativos somem da árvore de acessibilidade); o mapa ao vivo precisa de
  view persistente, arrasto e marcadores operáveis. A política de enquadramento é função pura
  (`src/geo/live-route-view.ts`, 23 testes) e o `TrajectoryMap` não mudou de comportamento — só
  passou a importar a barra de escala de `src/geo/scale.ts`, compartilhada.

### Budgets

- **`LiveRouteMap` (#660): fatia nova `slice: LiveRouteMap` com teto de 4,9 kB; barrel ESM 161,9 →
  165 kB, barrel CJS 191,9 → 195,7 kB, `styles.css` 31,6 → 32,3 kB.** Medido com
  `npm run build && npx size-limit --json` sobre a `main` em `0053a1f` e sobre o branch: a fatia
  `{ LiveRouteMap }` pesa 4 658 B; ESM 161 671 → 164 815 B (+3 144), CJS 191 795 → 195 556 B
  (+3 761), `styles.css` 31 557 → 32 177 B (+620). `slice: geo` 3 685 → 3 688 B: quem importa só o
  `TrajectoryMap` não carrega o mapa ao vivo.

## [0.88.0] — 2026-11-16

### Segurança

- **`createApiClient`: um `refresh()` que resolve depois de a sessão acabar não repete mais a
  request com a credencial da conta nova.** Achado da auditoria `security-audit` quick **run-16**
  (low), pré-tag da 0.88.0. Num `createApiClient` sem o `createTempestAuth`, com `getSessionEpoch`
  e um hook `refresh` que ignora o `context` (uso documentado), um `logout()` + `login(B)` durante o
  refresh reenviava o `POST` da conta A com o bearer de B, e a resposta de B resolvia na
  continuação de A. Agora, se a sessão da tentativa rejeitada acabou quando o `refresh` resolve, a
  request rejeita com `SessionSupersededError` sem repetir. O `createTempestAuth` já se protegia
  dentro do próprio refresh. Testes em `src/http/api-client.session-epoch.test.ts` — **3 dos 4
  novos falham sobre a `main` em `e1713b5`**.
- **`createResumableUpload`: `abort({ discard: true })` num handle de antes da troca de conta não
  manda mais o `DELETE` com o bearer da conta nova nem apaga o registro dela.** Unidade adiada da
  run-16, validada aqui: o descarte enviava o `DELETE` com a credencial de quem estava logado e
  apagava o registro sob o fingerprint do arquivo sem conferir de quem era — a chave padrão é a
  mesma para o mesmo arquivo, então podia ser o registro de retomada de B. Com o dono mudado
  (`getPrincipal`/sessão ou storage limpo), o descarte só esquece o registro deste upload, como
  uma supersessão, e nada vai ao servidor. Testes em `src/http/resumable-upload.session.test.ts` —
  **2 dos 3 novos falham sobre `e1713b5`**.

- **`createDeviceFacts`: `device_model` só aceita texto com formato de modelo** (auditoria run-15,
  §6, #644). O `parseAndroid` pegava o trecho inteiro do user agent depois de `Android[ ver];`, e
  um WebView ou UA customizado punha texto livre no relato — `user=alice@example.com
token=abc123` chegava em `device_model`; o `model` das Client Hints passava igual. Agora as duas
  fontes passam por uma allowlist (letras, dígitos, espaço e `._()+-`, começando por letra ou
  dígito, até 40 caracteres), fixada com modelos reais; fora dela o modelo é omitido. De quebra, o
  modelo da Motorola (`moto g(60)`) deixou de ser cortado em `moto g(60` pelo `)` interno.
- **`createAppErrorReporter` com `getToken`: `device_id` não vai mais em relato anônimo** (auditoria
  run-15, §6, #644). O id do aparelho sobrevive ao logout e ia também nos envios sem Bearer (antes
  do login, depois do logout, relato de outra sessão), deixando o backend ligar o relato anônimo
  aos atribuídos do mesmo aparelho. Agora todo envio sem Bearer sai sem `device_id`, sem passo do
  app no logout. Sem `getToken` nada é atribuído e o id continua indo sempre.

### Adicionado

- **`useMicrophone`: `messages` — o texto do erro por `kind`, na língua do app (#640).**
  `messages?: Partial<Record<MediaAccessErrorKind, string>>` troca o `error.message` dos `kind`
  listados; os outros mantêm a frase em inglês e o `kind` não muda. Mesmo contrato do `messages`
  do `useCameraStream` (#617): a troca é aplicada na leitura do erro, então mudar de língua com o
  erro na tela re-rotula na hora, sem pedir o microfone de novo. `useAudioRecorder` e
  `createAudioRecorder` recebem só o stream e nunca mostram o erro do microfone — nada a repassar.
  Doc em `docs/audio.md` e `.en.md`.

- **`useScreenCapture`: `messages` — o texto do erro por `kind`, na língua do app (#641).**
  `messages?: Partial<Record<MediaAccessErrorKind, string>>`, mesmo contrato do `useCameraStream`
  (#617): troca o `error.message` dos `kind` listados, os outros mantêm a frase em inglês, o `kind`
  não muda e a troca é aplicada na leitura do erro (mudar de língua re-rotula sem reabrir o
  seletor). A issue partia de que o bloqueio de gravação de tela do macOS vira `permission-denied`
  com texto de "browser settings"; o código diz outra coisa: `NotAllowedError` em `getDisplayMedia`
  é tratado como **cancelamento** (`error` fica `null`, chama `onCancelled`), e `permission-denied`
  só vem de `SecurityError`. Por isso `messages` não alcança o caso do macOS, e um teste fixa isso.
  Nenhum `kind` novo: separar o bloqueio do sistema do seletor fechado depende de medir nome e
  `message` do erro no Chrome, Safari e Firefox no macOS, e essa medição fica **pendente** (sem
  browser macOS disponível). Nenhum componente do SDK mostra o erro do `useScreenCapture` ou do
  `useVideoRecorder` — nada a localizar além do hook. Doc em `docs/device-capture.md` e `.en.md`.

### Corrigido

- **Regra interna de clique em link aceita `target` em qualquer caixa** (#645). O helper interno
  que decide se o clique de um `Sidebar`/`NavigationMenu`/`Breadcrumbs` vai para o router só
  reconhecia `_self` exato; a palavra-chave é case-insensitive no HTML, então `_SELF` ou `_Self`
  deixaria o browser recarregar o documento inteiro. Inalcançável hoje (nenhum componente do SDK
  renderiza `target` no link), corrigido antes que um passe a renderizar.
- **`useDraftFilters` e `useDeepMemo` comparam objeto pelo conjunto de chaves** (#645). A igualdade
  estrutural conferia só a contagem de chaves, então `{ a: undefined }` era igual a
  `{ b: undefined }` — trocar um filtro opcional por outro deixava `isDirty` em `false` e o
  `useDeepMemo` devolvia a referência antiga. Agora cada chave de um precisa existir no outro
  (`Object.hasOwn`).

- **`AudioRecorder`: o erro do microfone saía em inglês num gravador em pt-BR (#640).** O `locale`
  padrão é `"pt-BR"`, mas a linha de status mostrava o `error.message` do `useMicrophone` cru —
  "Microphone permission denied. Enable access in your browser settings." quando o usuário negava
  no prompt (reproduzido na `main` com `NotAllowedError` no `getUserMedia`). Agora o componente
  traz as seis frases por `kind` nas strings do `locale` e as repassa como `messages`; `locale="en"`
  mantém o inglês. O teste que fixava `/in use by another app/` sob pt-BR foi reescrito (com o
  porquê no corpo) para afirmar a frase em português.

### Budgets

- **Guard do `abort({ discard: true })` (run-16): `slice: resumable upload` 5,15 → 5,2 kB.**
  Medido com `npm run build && npx size-limit --json` sobre a `main` em `e1713b5` e sobre o
  branch: 5 116 → 5 158 B (+42). `http client` 5 703 → 5 709 B e `typical app` 12 882 → 12 871 B
  seguem nos tetos.

- **Budgets remedidos sobre a soma com a `main` ao mergear #650** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 161 782 B (teto 161.7 kB → 161.9 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #654** (`npm run build && npx size-limit --json`): `ceiling: full barrel ESM` 161 616 B (teto 161.4 kB → 161.7 kB); `ceiling: full barrel CJS` 191 794 B (teto 191.7 kB → 191.9 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Budgets remedidos sobre a soma com a `main` ao mergear #655** (`npm run build && npx size-limit --json`): `slice: http client` 5 703 B (teto 5.7 kB → 5.8 kB); `ceiling: full barrel CJS` 191 620 B (teto 191.5 kB → 191.7 kB). Só tetos do barrel e budgets que os dois lados do merge mexeram.
- **Allowlist do modelo e `device_id` só com Bearer (#644): barrel ESM 161,2 → 161,4 kB.**
  Medido com `npm run build && npx size-limit --json` sobre a `main` em `b3b9337` e sobre este
  branch: ESM 161 069 → 161 341 B (+272), acima do teto em 141 B. As fatias tocadas seguem dentro
  do limite: `device facts` 1 159 → 1 240 B (+81), `app error reporter` 2 316 → 2 349 B (+33); CJS
  191 299 → 191 324 B (+25).
- **`uploadWithProgress` e `createResumableUpload`: resposta de sessão encerrada não chega mais à
  continuação da conta seguinte** (auditoria run-15 §7, #642). Os dois uploads não tinham o vínculo
  de época que o `createApiClient` ganhou no #609: a resposta de um upload de A que chegava depois
  de `logout()` + `login(B)` resolvia (ou rejeitava com o envelope de erro de A) no `onSuccess`/
  `onError` de B. Agora o `uploadWithProgress` que saiu com token de `getToken` rejeita com
  `SessionSupersededError` quando a sessão mudou antes de a resposta chegar, sucesso ou erro, nos
  dois transportes (XHR e `redirect: "error"`). A sessão vem sozinha do `getToken: auth.getToken`
  do `createTempestAuth`; opção nova `sessionKey` para um wrapper (`sessionKey: auth.sessionKey`) ou
  qualquer outra identidade. Upload sem token e refresh do token durante o upload seguem
  resolvendo. No `createResumableUpload` a checagem de dono, antes só feita antes de cada request,
  roda também quando cada resposta chega: chunk ou criação recusados depois da troca rejeitam com
  `ResumableUploadSupersededError` em vez do `TempestApiError` de A, e um `HEAD` respondido depois
  da troca não cai mais na criação com o bearer de B e a `Idempotency-Key` de A. Na parada por
  `reason: "principal"` o registro que o run gravou para A é **apagado** (guarda a URL do upload
  de A, que muitos servidores tus tratam como credencial, no storage de B, e ninguém mais pode
  usá-lo); um registro que B gravou na mesma chave fica. O teste de 0.78.0 que fixava o registro de
  A intacto (`resumable-upload.test.ts`) foi invertido. Reproduzido em
  `src/http/upload-with-progress.session.test.ts` e `src/http/resumable-upload.session.test.ts`
  (`npx vitest run src/http/upload-with-progress.session.test.ts src/http/resumable-upload.session.test.ts`):
  22 testes novos, 14 falham na `main` b3b9337 (10 de 16 no `uploadWithProgress`, 4 de 6 no
  resumível); os outros 8 são controles (sem token, rotação, erro da sessão vigente, registro de B).

- A checagem de sessão custa bytes (`npm run build && npx size-limit --json`, medido contra a
  `main` b3b9337): "http client" 5519 → 5644 B (teto 5,6 → 5,65 kB), "resumable upload" 5051 →
  5116 B (teto 5,1 → 5,15 KB) e o barrel CJS 191299 → 191439 B (teto 191,4 → 191,5 kB).
- **`createApiClient` com `retry` e `getSessionEpoch`: a repetição não sai mais com o bearer da
  próxima conta** (auditoria run-15 §6, #643). O `retry` chamava a tentativa de novo a cada
  repetição, e a tentativa lê o token na saída: com `logout()` + `login(B)` durante o backoff, a
  repetição de uma request de A saía com o bearer de B e resolvia na continuação que A começou; com
  um `shouldRetry` que repete escrita, o `POST` de A rodava na conta de B. A checagem de época do
  #609 não pegava, porque cada tentativa compara com a época do **próprio** envio. Agora a sessão
  da primeira tentativa é a da request: se ela acabou, ou se a repetição pegaria um token que a
  primeira não tinha (login no meio de uma request deslogada), a repetição não é enviada e a request
  rejeita com `SessionSupersededError`. Request com `skipAuth`, ou deslogada nas duas pontas, segue
  repetindo. Um `SessionSupersededError` nunca é repetido, mesmo sob `shouldRetry: () => true` — na
  `main` ele era, e a repetição de A resolvia como B. Um `401` cujo `onUnauthorized` encerra a sessão
  continua rejeitando com o `401` (regra do #646), sem repetição. Cliente só com cookie
  (`withCredentials`, sem `getToken`) segue sem essa proteção, agora documentado: sem token, o cliente
  não distingue request deslogada de logada, e estender a checagem para todo `withCredentials`
  rejeitaria toda request anônima em voo num login do `createTempestAuth` com cookie. Reproduzido
  com `npx vitest run src/http/api-client.retry-session.test.ts`: 10 testes, 6 falham na `main`
  (`b3b9337`) — medido lá, os headers enviados foram `["Bearer A-token", "Bearer B-token"]` no
  `GET` e no `POST`.

- A checagem custa bytes no cliente HTTP (`npm run build && npx size-limit --json`, medido contra a
  `main` em `b3b9337`): a fatia "typical app" foi de 12,78 kB a 12,88 kB (teto 12,8 → 12,9 kB) e a
  fatia "http client" de 5,52 kB a 5,61 kB (teto 5,6 → 5,7 kB).
- **`createZip` recusa nome de entrada que escapa da pasta de extração** (#645). Segmento `..` (no início ou no meio), caminho absoluto (`/x`), letra de drive (`C:\x`, `C:/x`, `C:x`), barra invertida e NUL eram gravados como vieram, e um extrator ingênuo sofria _zip-slip_. Agora lançam `TypeError` antes de ler qualquer byte, como já acontecia com caminho vazio ou repetido; o nome não é normalizado em silêncio. Subpastas com `/` continuam.

- **`slice: createZip`** 5,6 → 5,65 kB e **`slice: createZip + writeXlsx`** 6,7 → 6,75 kB: a
  validação de nomes do `createZip` (#645) custa +159 B / +160 B br. Medido com
  `npm run build && npx size-limit --json`: 5457 → 5616 B e 6550 → 6710 B contra a `origin/main`.

## [0.87.0] — 2026-11-15

### Segurança

- **`persistQueryClientOffline` com `auth`: reset antes do logout não grava mais dados de A sob B**
  (auditoria run-14, C1, #609). O `clear({ resetClient: true })` apagava a linhagem de sessões do
  `QueryClient` mesmo com A ainda logado, e o handle encerrado já não observava a sessão: uma query
  de A que caísse entre o reset e o `logout()` (refetch, intervalo, foco, prefetch) chegava ao
  handle criado no login de B como dado anônimo e era gravada com a impressão de B, para o próximo
  boot de B hidratar. Agora o reset só apaga a linhagem quando ninguém está logado; com sessão
  instalada ela fica marcada como encerrada até um handle ser criado com o client vazio. Reset no
  `onSessionEnd` ou depois do `logout()` (o caminho documentado) segue igual.
- **`createApiClient` com `getSessionEpoch` (o `auth.api` do `createTempestAuth`): resposta de
  sessão encerrada rejeita com `SessionSupersededError`** (auditoria run-14, U7, #609). Uma request
  que saiu com o token de uma sessão que acabou antes de a resposta chegar resolvia normalmente: uma
  `mutation` de A iniciada antes do `logout()` rodava o `onSuccess` já na sessão de B, e o
  `setQueryData` punha os dados de A na tela de B e no snapshot offline com a impressão de B. A
  checagem fica no cliente HTTP, não na persistência, porque só ele sabe a época em que a request
  **saiu**; vale para qualquer continuação, não só para o cache. Request que saiu sem token segue
  resolvendo. O que não passa pelo `auth.api` (um `fetch` próprio) continua com o app. Quatro
  testes do `offline-persistence.lifetime.test.ts` (run-12/run-13) tinham como pré-condição a
  resposta de A resolvendo depois do fim da sessão: a asserção foi invertida para
  `SessionSupersededError`, e o "nada fica para o boot deslogado" continua valendo. Reproduzido em
  `src/query/offline-persistence.session-end.test.ts` e `src/http/api-client.session-epoch.test.ts`
  (`npx vitest run src/query/offline-persistence.session-end.test.ts src/http/api-client.session-epoch.test.ts`).
  A checagem custa bytes no cliente HTTP (`npx size-limit`): a fatia "typical app" foi a 12,64 kB
  (teto 12,6 → 12,7 kB) e o barrel CJS a 187,82 kB (teto 187,8 → 187,9 kB).
- **Push com o destino só em `data.url` não abre mais `/` em silêncio (#613).** Desde a 0.82.0 o
  `installPushHandler` grava o `url` de topo por cima de `payload.data` (#534), então quem mandava o
  destino só em `data.url` — o formato que a 0.81.0 respeitava — passou a abrir `"/"` sem erro nem
  aviso. A regra de segurança fica: `data.url` continua **não** sendo lido como destino. O que muda é
  que o primeiro payload nesse formato (`data.url` string e nenhum `url` de topo, avaliado depois do
  `transform`) loga **um** `console.warn` por worker, sem repetir a URL. O aviso não passa pelo
  `isDevBuild()`: o push real costuma chegar primeiro num build de produção, e num worker que nenhum
  bundler compilou o `isDevBuild()` responde `false` — os dois lugares onde a quebra aparece.
  Reproduzido com `npx vitest run src/sw/create-push-handler.data-url.test.ts` sobre a `main`: o
  clique com `{ data: { url: "/broadcasts/42" } }` abre `"/"` e 4 dos 11 casos novos falhavam (nenhum
  `console.warn`). **Migração** (do servidor, também na receita de push):
  `{ "title": "Novo aviso", "data": { "url": "/avisos/42" } }` passa a ser
  `{ "title": "Novo aviso", "url": "/avisos/42", "data": {} }`. Budget (`npx size-limit`, `main`
  → branch): teto do barrel ESM 157,8 → 158,1 kB, sobe 157,9 → 158,2 kB; barrel CJS 187,74 → 187,72
  kB, sem mudança. O `scripts/check-dist-guards.mjs` ganha `sw/create-push-handler` na lista de
  módulos que falam fora do `isDevBuild()`, com o motivo acima.
- **`AppShell`: a `AppBar` sticky renderizada pela página não rola mais junto com o conteúdo
  (#611).** O `<main>` do shell tinha `overflow-x: auto`, que força o `overflow-y` computado a
  `auto` e o transforma no scroll container de todo sticky dentro dele — só que quem rola é a
  janela. Medido no Chromium, a 390×844 e a 1280×800: a barra ficava em `top: -600px` depois de
  `scrollTo(0, 600)`; agora fica em `top: 0`. O `.main` passa a usar `overflow-x: clip`, que corta
  o excesso horizontal sem criar scroll container. A issue propunha também tirar o overflow
  (`visible`): resolve o sticky, mas um bloco de 1500px sem região própria passou a arrastar a
  página inteira (`scrollWidth` 1500 a 390px, 1700 a 1280px) — o que empurra o app para
  `body { overflow-x: hidden }`, que mata o sticky de novo. Com `clip` a página fica na largura da
  viewport. **Mudança de comportamento**: um filho mais largo que o `<main>` sem região de scroll
  própria passa a ser cortado na borda em vez de rolar dentro do `<main>`; `Table`/`DataTable`
  não mudam (rolam na própria região: 1186px de uma tabela de 12 colunas nos três valores). Envolva
  conteúdo largo seu num `overflow-x: auto` ou em `.tempest-scroll-x`. Guard:
  `e2e/app-shell-sticky.spec.ts`.

- **`createApiClient`: resposta de erro de uma sessão encerrada também rejeita com
  `SessionSupersededError`.** Achado da auditoria `security-audit` quick **run-15** (low), checagem
  antes da tag da 0.87.0: a checagem de época do #609 só rodava em resposta 2xx. Um `404`/`409`/
  `422`/`500` a uma request da conta A que chegava depois de `logout()` + `login(B)` virava
  `TempestApiError` com o envelope de A (`detail`, `code`, erros de campo) e chegava ao `onError`
  de B. Agora os dois caminhos de erro do `attempt()` (a resposta não-ok e o `401` de um `refresh`
  que falhou) passam pela mesma checagem, com a época lida **na chegada** da resposta: um `401` cujo próprio tratamento encerra a sessão (`refresh()` que falha e desloga, `onUnauthorized` que chama `logout()`) continua rejeitando com o `401`, como antes. Request sem token continua
  rejeitando com o erro da API. Testes em `src/http/api-client.session-epoch.test.ts` — **5 dos 9 novos falham sobre a `main` em `b0c482d`** (`npx vitest run src/http/api-client.session-epoch.test.ts`).

### Adicionado

- **`formatPercent` ganha `mode: "truncate"`** (#623). Arredondado, 0,99996 com duas casas vira
  `"100,00%"` — em confiança de modelo isso lê como certeza; truncado vira `"99,99%"`. O corte não
  usa `Math.trunc(valor * 10 ** n)`: medido sobre toda fração `i / 10000`, essa forma erra 573 de
  10001 valores com duas casas (`0.57 * 10000` é `5699.999999999999` → `"56,99%"`) e 3 de 101 com
  zero casas (`0.29 * 100`). O SDK desloca o expoente da representação textual (`"0.57e4"`), que dá
  o inteiro exato — zero erros nas mesmas grades. O padrão continua `"round"`; `-0` vira `0`.
- **`relativeDayLabel(data, options?)`** (#623): `"Hoje"`, `"Ontem"` ou a data (`dd/MM/yyyy`),
  para cabeçalho de lista agrupada por dia. Compara pelo dia do calendário **local** (não por
  `agora - 24h`, que erra em dia de horário de verão), lê `yyyy-MM-dd` puro como data local, e
  aceita `locale` (`"pt-BR"`/`"en"`), `now`, `labels` e `fallback`, como os irmãos `relativeTime` e
  `formatDate`. Tipos `RelativeDayLabelOptions` e `RelativeDayLabels`.

- **`RouteGuard`/rota guardada: `preserveFrom` e `useReturnTo` — voltar para onde estava depois
  do login (#616).** `preserveFrom` (no `<RouteGuard>` e no `TempestRouteObject`, padrão `false`)
  faz o redirect levar `state: { from: pathname + search + hash }`; `useReturnTo(fallback = "/")`
  lê esse `from` na tela de login e o devolve **só se for caminho relativo da mesma origem** —
  `https://…`, `//host`, `/\host`, caractere de controle e `javascript:` viram o `fallback`. A
  leitura validada é superfície, não aviso na doc: o `from` vem do `history.state`, e seguido sem
  checagem é open redirect. Medido no `react-router` 8.3.1: `navigate("https://evil.example")`
  lança `External navigation is not allowed` (a tela quebra), e `window.location.assign(from)`
  redireciona de fato. Optou-se por `preserveFrom` em vez de `state?: unknown` livre: cobre o
  caso com uma prop booleana e fixa a forma `{ from }` que o `useReturnTo` lê. Doc em
  `docs/routing.md` e `.en.md`.
- **`useCameraStream`: `messages` — o texto do erro por `kind`, na língua do app (#617).**
  `messages?: Partial<Record<CameraStreamErrorKind, string>>` troca o `error.message` dos `kind`
  listados; os outros mantêm a frase em inglês e o `kind` não muda. A troca é aplicada na leitura
  do erro, não na captura: mudar de língua com o erro na tela re-rotula na hora, sem reabrir a
  câmera. Segue a convenção dos componentes (`labels?: Partial<…>` por instância), não o
  `I18nProvider` — nenhum componente ou hook do SDK lê o contexto de i18n. O `useBarcodeScanner`
  repassa o mesmo mapa como `cameraMessages`.
- **`useDraftFilters().discard()`** (#614): devolve o rascunho ao valor aplicado sem publicar e
  sem chamar `onApply` — o "Cancelar"/tocar fora de um bottom sheet de filtros, e o que chamar ao
  abri-lo. "Limpar sem aplicar" é `set(() => inicial)`, documentado no padrão bottom sheet em
  `docs/hooks.md`; não há `clearDraft()` separado.
- **`PostInstallPrompt`** (#620): overlay na aba do navegador depois que o app é instalado a
  partir dela (abre no `installed` de `useBeforeInstallPrompt` — prompt aceito ou `appinstalled`),
  com "Fechar esta aba" e "Continuar no navegador" (`onContinue`; `Escape` e clique fora contam
  como continuar). **Sem botão "Abrir o app"**: nenhuma API web abre o PWA instalado a partir da
  aba. O botão de fechar só aparece quando o navegador vai deixar o script fechar a aba — medido no
  Chromium 153 headless: aba aberta direto na URL fecha com `history.length` 1 e deixa de fechar
  depois de um único `pushState`; aba aberta por `window.open` fecha sempre. Fora disso, ou se o
  `close()` for ignorado, mostra `closeBlockedMessage`. Safari e Firefox não disparam
  `appinstalled`, então ali o overlay não abre.

- **`createDeviceFacts`: o `device` do `createAppErrorReporter` pronto, sem o user agent cru**
  (#621). Devolve o getter que a opção `device` espera, com `platform` (`"web"` por padrão; shell
  nativo passa o seu), `os_version` grosso (`"Android 11"`, `"iOS 17.2.1"`, `"iPadOS 16.6"`,
  `"Windows"`, `"macOS"`), `device_model` (modelo Android quando o UA ainda traz;
  `"iPhone"`/`"iPad"`), `app_version` e um `device_id` UUID v4 **aleatório** (`crypto.randomUUID`,
  ou `getRandomValues` fora de contexto seguro; sem Web Crypto, nenhum id — nunca `Math.random`).
  O id fica em `localStorage`; storage que lança vira id em memória na sessão, e valor guardado que
  não é UUID v4 é substituído, nunca enviado. A issue pedia "modelo Android descartando o `K`"; a
  medição mostra que o defeito é maior: o UA reduzido do Chrome manda `Linux; Android 10; K` em
  **todo** Android, então a versão também é mentira — a forma reduzida vira só `"Android"`, e o
  getter pergunta uma vez às User-Agent Client Hints (`getHighEntropyValues(["platformVersion",
"model"])`) para recuperar `"Android 14"` + modelo (e `"Windows 10"`/`"Windows 11"`). iPad em
  modo desktop (UA de Mac) é reconhecido por `maxTouchPoints > 1`. A doc da telemetria trocava
  `os_version: navigator.userAgent` — o UA cru, contra a própria regra — por `createDeviceFacts`.
  Fatia nova no `size-limit`: `{ createDeviceFacts }` = 1,16 kB br; os tetos do barrel inteiro sobem
  158,3 → 159,2 kB (ESM) e 188,1 → 189,2 kB (CJS), medidos 159,13 / 189,16 kB com `npx size-limit` sobre a `main` em `5f7e537`
  — os ~0,8–1,1 kB são a função nova, que só pesa para quem a importa.
- **`createZip`: `.zip` com progresso, sem travar a tela — o par do `writeXlsx`** (#622).
  `createZip(entries, { onProgress, level, signal })` → `Promise<Blob>` (`application/zip`); cada
  entrada é `{ path, data: Blob | Uint8Array | string, level? }`. Usa o `Zip` em streaming do
  `fflate`, alimentado em blocos de 64 KB, em fatias de ~8 ms que cedem a vez por `MessageChannel`;
  o progresso é em bytes de entrada, com o `total` conhecido antes do primeiro byte. Formatos já
  comprimidos (JPEG, PNG, WebP, MP4, ZIP, XLSX, …) são **guardados** (nível 0) pela extensão;
  `level` na entrada vence. Caminho vazio ou repetido lança `TypeError`; `signal` cancela no meio.
  A issue pedia o `zip()` assíncrono do `fflate` (com worker); a medição o descartou — sobre 8,4 MB
  (4 MB de CSV + 20 × 200 KB aleatórios, nível 6, Node 24, cinco rodadas de
  `node scripts/bench-zip.mjs 5`, script novo): `zipSync` 131–232 ms travando tudo; `zip()` com
  worker 576–962 ms, travada de 32–145 ms e sem progresso até um arquivo inteiro acabar;
  `createZip` 178–275 ms com travada de 12–30 ms, e 48–70 ms (travada 11–14 ms) guardando as
  "fotos". A issue pedia também subpath próprio; não precisa — o `preserveModules` já separa
  (`{ cn }` continua 203 B). Fatias novas no `size-limit` **com o `fflate` contado**:
  `{ createZip }` 5,46 kB br, `{ createZip, writeXlsx }` 6,55 kB. Os tetos do barrel inteiro sobem
  158,3 → 158,9 kB (ESM) e 188,1 → 188,7 kB (CJS), medidos 158,84 / 188,63 kB com `npx size-limit`
  — os ~0,5 kB são a função nova, que só pesa para quem a importa.

- **`ConfirmDialog`: `confirmIcon`** (#615) — ícone à esquerda do rótulo do botão de confirmar,
  repassado como `leftIcon` do `Button` (a mesma prop que o `Button` já aceita). Decorativo: o nome
  acessível continua sendo o `confirmLabel`. Era o que mantinha um `ExitModal` próprio no FAMACHApp
  só para pôr o `LogOut` no "Sair".

- **`shareOrDownloadBlob` aceita `text` e `textOnlyFallback`** (#618). `text` vai na mesma sheet
  do arquivo. Num browser que tem Web Share mas recusa o arquivo (`canShare({ files })` falso), a
  função abre uma sheet só com o texto e **depois baixa o arquivo** — ordem arquivo + texto → só
  texto → download. O download não é trocado pelo texto: nesse browser o arquivo sempre foi
  baixado, e trocá-lo faria o usuário que escolhe "Mail" receber a legenda sem a foto. Por isso o
  padrão `textOnlyFallback: true` (quando há `text`) não tira nada de ninguém; `false` volta ao
  download direto. Cancelar a sheet do arquivo continua não baixando; erro real no
  compartilhamento do arquivo pula a sheet de texto (o gesto já foi consumido). O retorno continua
  `Promise<void>`.

### Corrigido

- **`InstallBanner`: `visible`, `position` e `guide` (#619).** `visible={false}` esconde sem
  desmontar — com `{mostrar && <InstallBanner />}` a dispensa sem `storageKey`, que vive no estado
  do componente, era esquecida e o banner voltava na rota seguinte; o SDK não lê a rota sozinho,
  então não exige contexto de router. `position="bottom"` prende o banner ao rodapé (fixo,
  centralizado, até `32rem`) acima da safe area e de `--tempest-bottom-nav-height`; o default
  `"inline"` mantém o comportamento anterior. `guide` é um nó renderizado depois da instrução
  `"ios"`/`"manual"` — nó e não `href`, para o app passar o `Link` do router. Tipo novo
  `InstallBannerPosition`. O `role="region"` pedido na issue já estava no componente.
- **`AppShell` publica `--tempest-bottom-nav-height` no `<html>`** enquanto a `bottomNav` está na
  tela (altura medida por `ResizeObserver`, safe area incluída) e remove a variável quando a barra
  sai. É o que deixa o `InstallBanner position="bottom"` acima da barra do SDK sem configuração.
  Medido em Chromium headless na gallery (seção `pwa`, "Abrir app de exemplo"): a 390×844 a
  variável vale `57px` e o banner termina 12 px acima do topo da barra, claro e escuro; a 1280×800
  a barra sai, a variável some e o banner fica a 12 px do rodapé.
- **Tetos do `size-limit` (#619): barrel CJS 188,4 → 188,6 kB e `styles.css` 31,5 → 31,6 kB.**
  `npm run build && npx size-limit --json` na `main` em `5ddf9a2` contra este branch com ela
  mergeada: CJS 188 311 → 188 468 B (+157 B), `styles.css` 31 451 → 31 531 B (+80 B:
  `position="bottom"` e o `guide`), ESM 158 496 → 158 573 B (+77 B, dentro do teto). Os bytes são
  a flag de instalação no hook, o `ResizeObserver` do `AppShell` e as três props do banner; as
  fatias importadas continuam dentro dos budgets.

- **`BarcodeScanner`: o erro da câmera saía em inglês num leitor em pt-BR.** O `locale` padrão é
  `"pt-BR"`, mas o overlay mostrava o `error.message` do `useCameraStream` cru — "Camera
  permission denied. Enable access in your browser settings." ao lado do botão "Tentar de novo".
  O próprio teste do componente fixava a frase em inglês; ele foi reescrito (com o porquê no
  corpo) para afirmar a mensagem em pt-BR, e um teste novo fixa o inglês sob `locale="en"`. Doc em
  `docs/vision.md`, `docs/device-capture.md` e `.en.md` — o aviso "traduza na sua camada de i18n"
  saiu, porque virou superfície.
- **`Sidebar`: item com `href` não recarrega mais a página inteira quando há `onChange` (#612).**
  O `<a href>` chamava `onChange` sem `preventDefault`, então o clique esquerdo navegava duas
  vezes: o router do app trocava a rota e o navegador seguia o `href` em seguida, recarregando o
  documento e derrubando todo estado em memória (no FAMACHApp, o access token — cada clique levava
  para `/login`). Agora o clique primário sem modificador num `<a>` com `onChange` chama
  `preventDefault()` e dispara `onChange`; ctrl/meta/shift/alt-click, botão diferente do primário e
  `target` que não seja `_self` ficam com o navegador (nova aba, nova janela, download) e **não**
  disparam `onChange`, para a aba atual não mudar junto. Sem `onChange`, o `href` é seguido como em
  qualquer link. O JSDoc do `href`, que prometia o contrário, foi corrigido.
- **`NavigationMenu` (`href` + `onSelect`) tinha o mesmo defeito** e segue a mesma regra; o painel
  fecha nos dois casos. **`Breadcrumbs` (`href` + `onClick`)** já chamava `preventDefault`, mas em
  todo clique — ctrl-click não abria nova aba; agora o clique com modificador fica com o navegador e
  não chama `onClick`. As três usam o mesmo helper interno (`src/utils/link-click.ts`).
  `NavigationRail` e `BottomNavigation` não renderizam `href` e não mudam.
- **Teto do barrel ESM no `size-limit` sobe de 157,9 kB para 158,3 kB.** O helper e o JSDoc das
  três entradas somam ~150 B ao barrel inteiro (158,05 kB medido com `npx size-limit` nesta
  branch); as fatias importadas continuam dentro dos budgets.
- **`useDraftFilters` e `useDeepMemo`: `Set`, `Map`, `Date` e afins deixam de comparar iguais
  (#614).** A comparação estrutural compartilhada olhava só `Object.keys`, e
  `Object.keys(new Set(["ovino"]))` é `[]`: `new Set(["ovino"])` e `new Set(["caprino"])` eram
  iguais, então um filtro de seleção múltipla em `Set` nunca ficava `isDirty` e o `apply()` não
  publicava. Medido na 0.86.0 com os testes novos de `src/hooks/use-deep-memo.test.tsx` e
  `src/hooks/use-draft-filters.test.tsx` (`npx vitest run src/hooks/use-deep-memo.test.tsx
src/hooks/use-draft-filters.test.tsx`): 13 falhas antes, 0 depois. Agora valores de protótipo
  diferente nunca são iguais (`new Set()` não é `{}`, `Uint8Array` não é `Int8Array`); `Set`
  compara membros por SameValueZero (como `Set.has`), `Map` compara chaves por SameValueZero e
  valores estruturalmente, `Date` pelo instante, `RegExp` por `source` + `flags`, `ArrayBuffer`,
  `DataView` e arrays tipados byte a byte; instância sem chave própria enumerável (`URL`, `Blob`,
  `File`, `Error`) só é igual a si mesma. Objeto literal, array e instância de classe com campos
  continuam comparados como antes.

- **`ConfirmDialog`: com `loading`, o diálogo não fecha mais** (#615). O Cancelar já ficava
  desabilitado, mas o `Modal` por baixo continuava com `onClose={onCancel}`: `Esc`, clique no backdrop
  e o × chamavam `onCancel` com a confirmação em voo — num logout que revoga a sessão no servidor, a
  tela dizia "cancelado" e o usuário saía mesmo assim. Durante `loading` o `Modal` recebe
  `closeOnEsc={false}`, `closeOnBackdrop={false}` e `hideCloseButton`; com o `Esc` desligado o diálogo
  ainda engole a tecla, então ela também não cai no modal de baixo. A trava deriva de `loading`, sem
  prop nova. O `useModals().confirm()` herda a correção: até aqui, `Esc` durante um `onConfirm`
  assíncrono chamava `onCancel` **e** fechava o diálogo antes de a promise resolver.

### Budgets

- **Época de sessão nas respostas de erro (run-15): `slice: http client` 5,5 → 5,6 kB,
  `slice: typical app` 12,7 → 12,8 kB, barrel CJS 191,2 → 191,4 kB.** Medido com
  `npm run build && npx size-limit --json` sobre a `main` em `b0c482d` e sobre este branch:
  `http client` 5 476 → 5 519 B (+43), `typical app` 12 683 → 12 777 B (+94), CJS 191 097 →
  191 299 B (+202); ESM 161 109 → 161 069 B (reminificação). É o `failure()` e a leitura da
  época na chegada da resposta, no caminho que toda request percorre.

- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #639** (`npm run build && npx size-limit --json`): ESM 161 109 B (teto 160.7 kB → 161.2 kB); CJS 191 097 B (teto 190.9 kB → 191.2 kB). Nenhuma fatia importada mudou de teto.
- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #635** (`npm run build && npx size-limit --json`): ESM 160 629 B (teto 160.5 kB → 160.7 kB); CJS 190 792 B (teto 190.4 kB → 190.9 kB). Nenhuma fatia importada mudou de teto.
- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #638** (`npm run build && npx size-limit --json`): ESM 160 406 B (teto 160.2 kB → 160.5 kB). Nenhuma fatia importada mudou de teto.
- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #634** (`npm run build && npx size-limit --json`): ESM 160 112 B (teto 160.1 kB → 160.2 kB); CJS 190 266 B (teto 190.2 kB → 190.4 kB). Nenhuma fatia importada mudou de teto.
- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #637** (`npm run build && npx size-limit --json`): ESM 159 954 B (teto 159.5 kB → 160.1 kB); CJS 190 119 B (teto 189.7 kB → 190.2 kB). Nenhuma fatia importada mudou de teto.
- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #633** (`npm run build && npx size-limit --json`): ESM 159 379 B (teto 159.2 KB → 159.5 kB); CJS 189 644 B (teto 189.2 KB → 189.7 kB). Nenhuma fatia importada mudou de teto.
- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #636** (`npm run build && npx size-limit --json`): ESM 158 691 B (teto 158.6 kB → 158.8 kB); CJS 188 665 B (teto 188.4 kB → 188.8 kB). Nenhuma fatia importada mudou de teto.
- **#623: barrel CJS 187,8 → 188,1 kB** (`npm run build && npx size-limit --json`,
  `src/utils/format.ts`, `relative-time.ts` e `index.ts` da `main` em `9d5c28a` contra os deste
  branch, mesmo resto da árvore): CJS 187 674 → 188 049 B (+375 B; a `main` tinha 126 B de folga) —
  os bytes são o `relativeDayLabel` com os rótulos pt-BR/en e o corte decimal do `mode: "truncate"`,
  que o barrel CJS carrega sem tree-shaking. ESM 158 046 → 158 019 B (reminificação; budget 158,3 kB
  mantido). Nenhuma fatia importada passou de ±35 B.

- **Tetos do barrel remedidos sobre a soma com a `main` ao mergear #629** (`npm run build && npx size-limit --json`): ESM 158 496 B (teto 158.3 KB → 158.6 kB); CJS 188 311 B (teto 188.1 KB → 188.4 kB). Nenhuma fatia importada mudou de teto.
- **`preserveFrom` + `useReturnTo` (#616): barrel ESM 158,3 → 158,5 kB, CJS 188,1 → 188,3 kB**
  (`npm run build && npx size-limit --json`, `main` em `300d0a0` contra este branch): ESM
  158 263 → 158 374 B (+111 B), CJS 187 970 → 188 255 B (+285 B). `slice: typical app` 12 637 →
  12 698 B (+61 B, o `AppRouter` arrasta o `RouteGuard`), dentro do teto de 12,7 kB já na `main`.
- **Mensagens por `kind` na câmera (#617): barrel ESM 158,3 → 158,6 kB, CJS 188,1 → 188,4 kB**
  (`npm run build && npx size-limit --json`, `main` em `300d0a0` contra este branch): ESM
  158 263 → 158 533 B (+270 B), CJS 187 970 → 188 256 B (+286 B). O grosso são as seis frases
  pt-BR do `BarcodeScanner`: a fatia `device capture` vai de 5 465 para 5 708 B (+243 B, dentro do
  budget); `vision entry` 16 508 → 16 526 B (+18 B, o `useMemo` do `messages`).
- **`deepEqual` com `Set`/`Map`/`Date` e `discard()` (#614): barrel ESM 157,9 → 158,2 kB**
  (`npm run build && npx size-limit --json`, `src/hooks/use-deep-memo.ts` e
  `src/hooks/use-draft-filters.ts` da `main` em `9d5c28a` contra os deste branch, mesmo resto da
  árvore): ESM 157 796 → 158 113 B (+317 B; havia 104 B de folga); CJS 187 741 → 187 711 B
  (reminificação; budget 187,8 kB mantido). Nenhuma fatia importada mudou (`admin plumbing`
  2 218 B nos dois).
- **Soma de #612 + #614 remedida sobre a `main` em `578c071`** (`npm run build && npx size-limit
--json`): barrel ESM 158 075 B, dentro do teto de 158,3 kB do #612; barrel CJS 188 084 B estoura
  187,8 kB e sobe para 188,1 kB. Nenhuma fatia importada mudou.
- **`PostInstallPrompt` (#620): barrel ESM 158,6 → 158,7 kB e CJS 188,4 → 188,8 kB.**
  `npm run build && npx size-limit --json` na `main` em `5ddf9a2` contra este branch com ela
  mergeada: ESM 158 496 → 158 659 B (+163 B), CJS 188 311 → 188 750 B (+439 B; o CJS reminifica e
  oscila — sobre `5f7e537` o mesmo componente media +215 B), `styles.css` 31 451 → 31 472 B
  (dentro do teto). É o componente novo exportado da raiz; nenhuma fatia importada mudou.

## [0.86.0] — 2026-11-15

### Segurança

- **`create-tempest-app`: o app gerado nasce com `npm audit` limpo.** Até a 0.85.0 o primeiro
  `npm install` de um projeto novo mostrava 7 avisos moderados (GHSA-g3hv-75wg-m249,
  `minimatch >=7.0.0 <11.0.1`, DoS por amplificação de globparts): o
  `@typescript-eslint/typescript-estree@8.72.2`, `latest` do `typescript-eslint`, ainda declara
  `minimatch ^10.2.2`, e a 10.x não tem correção. O `npm audit fix --force` sugerido **rebaixava** o
  `typescript-eslint` para 8.36.0 — não rode. O risco real é baixo (dev-only; o único uso é casar
  o `allowDefaultProject` do próprio projeto), mas o aviso aparecia em todo scaffold. O
  `template/package.json` agora traz um `overrides` escopado
  (`"@typescript-eslint/typescript-estree": { "minimatch": "^11.0.1" }` — escopado porque um
  `"minimatch"` de topo arrastaria consumidores de `minimatch@3`/`9` para uma major que eles não
  conhecem) e sobe o piso do `eslint` para `^10.15.0` (a primeira com `minimatch ^11`). O merge
  mode (`create-tempest-app .` num projeto existente) carrega os `overrides` do template; um override
  que o projeto já declara para o mesmo pacote vence. A correção já está no canary
  `8.72.3-alpha.8` do `typescript-eslint` (`minimatch ^11.0.1`); `test/scaffold-template.test.ts`
  reprova assim que o `typescript-eslint` instalado declarar a 11, pedindo para apagar o override.
  **Projeto já criado**: cole o mesmo bloco `overrides` no `package.json` e rode
  `rm -rf node_modules package-lock.json && npm install` (com o lockfile antigo a 10.2.6 fica,
  marcada `invalid`).
- **Novo smoke `scripts/smoke-scaffold-audit.sh`** no `make check` e no `release-pack.sh`: roda a
  CLI do tarball numa pasta vazia, aponta `tempest-react-sdk` para o próprio tarball, resolve a
  árvore com `npm install --package-lock-only` e reprova em qualquer aviso moderado ou pior. Nenhum
  gate olhava a árvore que o template resolve — o lockfile do SDK não é o do consumidor. Usa o
  registry, então um advisory novo reprova o próximo `make check`: o template se corrige antes de
  chegar em alguém. Medido (Node 24.15, npm 11.12.1): 22 s; sobre o template da `main` em `56eebd1`
  reprova com os 7 avisos.
- O repositório do SDK também zerou o `npm audit` (eram 10 moderados): o mesmo override, um para o
  `@microsoft/api-extractor@7.59.0` (via `vite-plugin-dts`; a `latest` 7.60.1 ainda fixa
  `minimatch 10.2.3`) e `eslint` 10.10.0 → 10.15.0 no lockfile.

## [0.85.0] — 2026-11-14

### Segurança

- **`Markdown`: algumas centenas de `[` antes de um `](url)` não derrubam mais a árvore React.**
  Regressão do #599, **ainda não publicada** (a 0.84.0 não tem o defeito); achada pela auditoria
  de segurança antes do corte da 0.85.0 (run-11, C1, severidade média). O parser novo lia cada
  link por inteiro, rótulo parseado incluso, antes de decidir se ele cabia onde começava. Todos os
  `[` antes de um mesmo `]` dividem a mesma cauda, então cada um parseava o rótulo do seguinte, uma
  chamada recursiva por `[`: `"[".repeat(5000) + "a](https://x.dev)"` e os 9 KB de
  `"[a ".repeat(3000) + "doc](https://x.dev)"` lançavam `RangeError: Maximum call stack size
exceeded` de dentro do `render`, e sem error boundary o app inteiro desmontava para quem só
  abriu o comentário. Abaixo do limite da pilha o custo era quadrático (500 / 1000 / 1500 `[`:
  5,4 / 17,6 / 50,1 ms). Agora ler um átomo só acha onde ele termina; o nó, e com ele o parse do
  rótulo, é montado quando o link é aceito, e todo `[` depois do primeiro custa O(1). O
  aninhamento inline tem teto dado pela gramática — um rótulo termina no primeiro `]`, então link
  aceito não contém outro link, e nenhum tipo de ênfase aninha a si mesmo —, por isso não há teto
  numérico a calibrar; um teste aleatório (300 textos de 400 peças) fixa a profundidade máxima.
  A mesma sondagem achou o outro quadrático da auditoria: um autolink que começa dentro de um
  rótulo e termina depois dele rodava a regex do `<` até o `>` a partir de **cada** `<`
  (`"[" + "<https://".repeat(10000) + "](u)>"`: 373,5 ms, 4× a cada dobro). A regex agora casa só
  o esquema; o fim vem da tabela de próximo `>`/espaço que já existia — 4,0 ms. Junto, um autolink
  dentro de um rótulo de link volta a ser texto (`<a>` dentro de `<a>` é HTML inválido; na 0.84.0
  o rótulo era todo texto). `safeLinkUrl`/`safeImageUrl` continuam aplicados em toda
  profundidade (teste com `javascript:` dentro de `***~~_[…](…)_~~***`). Testes:
  `src/components/Markdown/*.test.ts(x)` — **13 dos novos falham sobre a `main` em `05293bc`**
  (`npx vitest run src/components/Markdown`), entre eles `"[".repeat(50_000) + "a](u)"` e os 9 KB
  no teto de tempo do #437. Medição (Node 24.15, mediana de 3, `node perf.mjs v084 main branch`
  sobre cópias de `markdown-parse.ts` da `v0.84.0`, da `main` e deste branch):

  | entrada                                     | 0.84.0 | `main`     | agora  |
  | ------------------------------------------- | ------ | ---------- | ------ |
  | `"[".repeat(5000) + "a](https://x.dev)"`    | 2,2 ms | RangeError | 1,1 ms |
  | `"[".repeat(50000) + "a](u)"`               | 7,3 ms | RangeError | 9,8 ms |
  | `"[a ".repeat(3000) + "doc](…)"` (9 KB)     | 0,8 ms | RangeError | 0,6 ms |
  | `"[a ".repeat(20000) + "b](u)"`             | 2,1 ms | RangeError | 3,2 ms |
  | `"**[_".repeat(5000) + "a](u)_**"`          | 1,2 ms | RangeError | 1,3 ms |
  | `"[".repeat(1500) + "a](u)"`                | 0,1 ms | 50,1 ms    | 0,3 ms |
  | `"[" + "<https://".repeat(10000) + "](u)>"` | 1,4 ms | 373,5 ms   | 4,0 ms |

  Sem mudança de API.

- **`createTempestAuth`: a troca de conta de um `refresh()` relê a época antes de instalar
  (#591).** Desde o #579, o `rotate()` instala a sessão de outra conta depois que o
  `navigator.locks.request()` resolve, e a última checagem de época ficava dentro do lock. Com um
  `LockManager` que resolve uma task depois do callback, um `logout()` nesse intervalo terminava
  com o token de B instalado, e um `login(C)` terminava como B com o usuário B (medido em
  `08c3b91`). Agora a época é relida antes da troca: quem chegou no intervalo vence, o refresh
  rejeita com `SessionSupersededError` e o refresh token resgatado é revogado no modo body.
  **Alcançabilidade:** em navegador real a janela não passa de microtasks — o snippet da issue,
  200 execuções por variante (lock livre, lock disputado, `await` dentro do callback, com
  `signal`) em `http://localhost:5591` via `@playwright/test`, deu `cb,resolved,task` em 200/200
  no Chromium 153, Firefox 155 e WebKit 26.6: o `request()` resolve antes da task seguinte. É
  hardening, sem depender dessa ordem. Testes em `src/auth/create-tempest-auth.subject.test.ts`
  (os 3 marcados `#591` falham sobre a `main` em `08c3b91`;
  `npx vitest run src/auth/create-tempest-auth.subject.test.ts`). Sem mudança de API.

- **`persistQueryClientOffline`: cache gravado antes de saber quem está logado não vira anônimo nem
  passa para a próxima conta (#590).** Com `getPrincipal`, `null`/`undefined` eram a única resposta
  possível antes do `/me` de um app com sessão por cookie, e liam como "ninguém": a gravação da
  primeira janela carimbava as respostas de A como `p:anonymous`, o boot deslogado seguinte as
  hidratava e, quando B logava, o mesmo handle as recarimbava como de B. Reproduzido no vitest
  (jsdom + fake-indexeddb, `throttleMs: 30`): o boot deslogado restaurava `["A-order-1"]` e o boot
  posterior de `user-b` também. Duas mudanças:
  - **Opção nova `isPrincipalKnown`.** O contrato de `getPrincipal` **não** muda (`null` e
    `undefined` continuam "ninguém", como em todo `getPrincipal` do SDK — redefinir `undefined` como
    "carregando" quebraria em silêncio o `() => user?.id` que a doc do PWA e o template usam).
    Enquanto `isPrincipalKnown()` for `false` (ou lançar), nada é gravado e a gravação é reagendada,
    mudança no cache não prende o dono e o `restore()` não hidrata nada. Sem a opção, nada muda.
  - **Handle que hidratou snapshot anônimo apaga a linha em vez de recarimbá-la** quando alguém
    loga nele, com **um** `console.warn` em dev. Vale sem configurar nada e fecha a metade
    "vaza para B" do achado; a metade "boot deslogado vê o cache de A" só se fecha com
    `isPrincipalKnown`, porque sem ela a biblioteca não tem como saber que o `null` era provisório.
    Testes: `src/query/offline-persistence.unknown-principal.test.ts` (6 de 11 falham sobre a `main`
    em `08c3b91`, entre eles o Q1 da issue; o controle Q2 passa nas duas;
    `npx vitest run src/query/offline-persistence.unknown-principal.test.ts`). Os testes do #563/#580
    em `offline-persistence.owner.test.ts` seguem verdes sem alteração. **Migração:** app com cookie
    passa `isPrincipalKnown: () => meResolved` e chama `restore()` depois do `/me`. App de visitante
    que restaura um snapshot anônimo e depois faz login no mesmo handle deixa de persistir aquela
    sessão (a linha é apagada): crie um handle novo no login, como a doc já orientava. Tamanho
    (`npm run build && npx size-limit --json`, contra a `main` em `08c3b91`): barrel ESM 156 692 →
    156 709 B, CJS 186 508 → 186 584 B; budgets inalterados.

- **`persistQueryClientOffline({ auth })`: login que termina antes do `/me` não deixa o cache como
  anônimo.** Corrige um caminho ainda não publicado, aberto pela opção `auth` do #596 (achado C2,
  baixo, da auditoria `security-audit` run-11). O `login()` instala o token de A antes do `/me`;
  as queries de A que resolvem nesse intervalo, com `isSessionKnown()` `false`, não prendiam o
  dono. Se a sessão acabasse antes do `/me` responder (logout em outra aba, ou `logout()` na
  mesma aba sem `persistence.clear()`), a gravação seguinte carimbava as respostas de A como
  `p:anonymous` e o próximo boot deslogado no mesmo perfil hidratava `["A-order-1"]`. Maior que o
  achado: um segundo `login()` por cima do primeiro, no mesmo intervalo, carimbava as respostas da
  primeira sessão com a chave da segunda. Agora o handle anota a `sessionKey()` vista na mudança de
  cache enquanto a sessão é desconhecida; quando a que se firma é outra ou ninguém, a gravação
  apaga a linha. A mesma sessão se firmando grava como antes. Sem `auth` nada muda: o que um
  `getPrincipal` próprio responde com `isPrincipalKnown` `false` continua sem valer (#590).
  **Decisão:** a opção `auth` **não** chama `clear()` sozinha no fim da sessão. Com a correção, os
  três caminhos já apagam a linha na próxima gravação, e o `clear()` encerra o handle — fazê-lo
  sozinho obrigaria todo app a recriar o handle a cada logout. Continue chamando
  `persistence.clear()` no logout, que também para de persistir na hora. Testes em
  `src/query/offline-persistence.auth.test.ts` (3 de 4 novos falham sobre a `main` em `05293bc`,
  o controle da sessão que se firma passa nas duas; os testes do #563/#580/#590/#596 seguem
  verdes sem alteração; `npx vitest run src/query/`). Sem mudança de API.

- **`persistQueryClientOffline({ auth })`: toda sessão instalada enquanto o cache vive conta, não
  só a que uma mudança de cache viu.** Terceira variante do mesmo desenho (#590 → C2 da run-11, no
  item acima → esta), achado C1 (baixo) da auditoria `security-audit` run-12, num caminho ainda
  não publicado. O api client repete com o bearer de um `login()` ou do `refresh()` do boot em voo
  a requisição que saiu **sem token** e levou `401`. Se a sessão de A acabava antes da resposta
  chegar (logout em outra aba, `logout()` sem `clear()`), ninguém estava logado nem na saída nem na
  chegada: o handle nunca soube que A existiu — o item acima tratava `null` anotado como nada
  anotado, e uma requisição que saiu deslogada não anotava nada —, e a gravação carimbava a
  resposta de A como `p:anonymous` para o próximo boot deslogado, contra o que a doc prometia.
  Reproduzido nas quatro variantes da auditoria (requisição durante o `login()`, requisição
  deslogada e `login()` depois, `refresh()` do boot, requisição deslogada e `refresh()` de cookie
  depois): o boot deslogado hidratava `["A-private-order"]`. **Correção estrutural, não mais um
  remendo:** o preset agora avisa cada mudança de sessão (o `sessionKey` entra no mesmo
  `WeakMap` de identidade que o `api` e o `getToken` já usavam) e o handle anota cada sessão
  instalada numa linhagem **do `QueryClient`**; quando uma segunda sessão, ou ninguém depois de
  uma, é instalada, toda gravação apaga a linha e o `restore()` não hidrata nada. Ninguém seguido
  de uma sessão não é fim (dado de visitante não é de conta nenhuma), e a rotação do token mantém
  a chave. O mecanismo do item acima (`unknownWindowSession` + sentinela `p:superseded`) saiu: a
  linhagem cobre os três casos dele. **Custo, deliberado:** depois de uma sessão que acaba sem
  `clear()` (inclusive a sessão salva que venceu no boot), a próxima não persiste naquele
  carregamento até o client ser zerado ou a página recarregar — zerar sozinho quando o cache
  esvazia reabriria o app que busca com `auth.api` e grava com `setQueryData`. **Limite, escrito
  na doc:** um objeto de sessão próprio em `auth` (não o preset) não avisa instalação e só é lido
  em mudança de cache, gravação e restore. Testes em
  `src/query/offline-persistence.lifetime.test.ts`: **6 de 10 falham sobre a `main` em
  `3202295`** (as quatro variantes, o `sessionKey()` que lança e o handle novo sobre o client com
  a sessão encerrada); os controles — sessão que fica logada grava como dela, dado de visitante
  antes do login, client zerado e `clear()` antes do handle novo — passam nos dois. Sem a
  assinatura do preset as quatro variantes voltam a falhar. As suítes do #563/#580/#590/#596/C2
  seguem verdes; só as duas asserções do texto do aviso mudaram, abaixo
  (`npx vitest run src/query/ src/auth/`: 376 testes). Sem mudança de API. Junto, dois
  hardenings da mesma auditoria:
  - **Handle novo sobre o mesmo client não herda a sessão encerrada.** O `console.warn` de dev
    mandava "criar um handle novo depois do login"; no mesmo `QueryClient`, o handle novo
    carimbava as respostas de A, ainda em memória, como de B (P7b). Como a linhagem é do client,
    o handle novo continua apagando até o client ser zerado — `clear()` do handle anterior, ou um
    handle criado com o client vazio. O aviso agora manda chamar `clear({ resetClient: true })`
    antes de criar o handle novo (os dois testes que fixavam o texto antigo foram reescritos, com
    o porquê). Só com `getPrincipal`, sem `auth`, zerar o client continua com o app; a doc diz
    isso.
  - **`sessionKey()` que lança conta como desconhecida**, e nada é gravado (antes contava como
    ninguém e carimbava `p:anonymous`, P8).
  - **`clear()` sem `resetClient` não apaga mais a linhagem do client** (auditoria run-13, C1,
    baixo; a `main` em `3202295` vaza igual). O `QueryClient` em memória ainda guardava as
    respostas de A, e o handle novo que a doc manda criar no login começava uma linhagem nova,
    adotava B como primeira sessão e gravava as respostas de A com a impressão de B — que o
    `restore()` do próximo boot de B hidratava. Reproduzido nas três formas da auditoria:
    `logout()` + `clear()` e login de B; logout em outra aba, login de B e `clear()`; e duas `key`
    no mesmo client, em que o `clear()` de uma apagava a linhagem da outra e reabria o C1 da
    run-12 nela (linha `p:anonymous` com o dado de A). Agora só o reset apaga a linhagem — depois
    do `queryClient.clear()` do `clear({ resetClient: true })`, ou num handle criado com o client
    vazio —; o `clear()` sem reset a marca como encerrada. Junto, o N3 da mesma auditoria: com
    `auth`, `flush()` depois de `unsubscribe()` não grava (o handle deixou de ver as sessões e
    gravava o dado de A sob B). O handle criado sobre um client que **já** guarda respostas
    continua sem saber de quem elas são; a doc manda criá-lo no boot. A frase "Com `auth` a
    biblioteca garante isso" de `docs/query.md` foi corrigida para dizer o que é garantido.
    Testes em `src/query/offline-persistence.lifetime.test.ts`: **5 de 7 novos falham sobre
    `7e71acd`** (as três formas, `clear()` antes do `logout()` e o `flush()` desacoplado); os
    controles — `clear({ resetClient: true })` persiste só B, client esvaziado à mão antes do
    handle novo — passam nos dois (`npx vitest run src/query/ src/auth/`: 383 testes, nenhum
    teste existente alterado). **Migração:** app com `auth` que chama `clear()` sem `resetClient`
    e mantém queries públicas no client deixa de persistir a sessão seguinte naquele
    carregamento; use `clear({ resetClient: true })` ou esvazie o client antes do handle novo.

- **`src/payments`: hardening do checkout da 0.84.0 (#592).** Quatro bordas da auditoria
  `security-audit` (run-10), nenhuma mostrando "pago" sem o backend dizer `paid`. Testes novos
  em `src/payments/*.test.ts(x)`: **17 de 77 falham sobre a `main` em `08c3b91`**
  (`npx vitest run src/payments`).
  - **Status com nome de protótipo vira `unknown`.** `describeCardCharge` e `<PixCheckout>` usavam
    `in`/lookup em objeto literal: `status: "toString"` (ou `constructor`, `__proto__`,
    `hasOwnProperty`, `valueOf`) passava como conhecido — `describeCardCharge` devolvia
    `tone`/`title`/`canRetry` `undefined`, e o `<PixCheckout>` renderizava
    `data-status="constructor"` com o bloco de estado vazio. Maior que a issue: um
    `status_detail: "toString"` devolvia uma **função** como `message` mesmo com status
    conhecido (`pending`). Agora só chave própria conta (`Object.hasOwn`): o status vira
    `unknown` ("Verificando o pagamento") e o detalhe cai no texto do status.
  - **`tokenize` amarra o token à cotação.** O token do Mercado Pago traz `first_six_digits`
    (o iframe dos Secure Fields devolve o JSON de `POST /v1/card_tokens` como veio, lido em
    `secure-fields.mercadopago.com` em 14/11/2026; o campo é o `CardTokenResponse` do SDK Node
    `mercadopago` 3.6.2), e o `binChange` manda **8** dígitos com debounce dentro do iframe. Se
    os 6 primeiros não forem o BIN cotado, `tokenize` rejeita. Trocar a `publicKey` agora
    esquece BIN, bandeira e parcelas do cartão anterior — antes, os campos novos e vazios
    voltavam a cotar o BIN antigo. Novo tipo `MercadoPagoCardToken`;
    `MercadoPagoLike.fields.createCardToken` resolve com ele (um fake que devolve `{ id }`
    continua válido).
  - **`usePixCharge` não deixa um `expired` atrasado substituir `paid`.** De `paid` a cobrança
    só sai para `refunded`/`charged_back`, e uma atualização de outro `provider` com o mesmo
    `provider_charge_id` é ignorada (e trocar o `provider` do `initial` reinicia o
    acompanhamento). `expired` → `paid` continua aceito.
  - **Confiança do `loadMercadoPago` documentada**, sem código: um `window.MercadoPago` já
    definido e um `src` trocado não são conferíveis de dentro da página (script sem versão, sem
    hash SRI estável), e o controle real é a CSP `script-src`. Seção nova em `docs/payments`.

  **Migração:** `tokenize` pode rejeitar **depois** de criar o token (o token de uso único é
  descartado) — mostre o erro e deixe o pagador enviar de novo quando as parcelas novas
  chegarem. Quem dependia de `usePixCharge` sair de `paid` para `expired`/`cancelled`/`failed`,
  ou de aceitar atualização de outro `provider`, deixa de ver essas transições.

### Adicionado

- **`auth.isSessionKnown()` e a opção `auth` de `persistQueryClientOffline` (#596).** O #590 deixou
  o cache offline seguro só para quem passasse `isPrincipalKnown` à mão — a proteção era uma frase
  da doc. Agora o `createTempestAuth` diz por conta própria quando a sessão ainda está sendo
  decidida: `isSessionKnown()` é `false` com um `login()`, um `restore()` ou uma troca de conta em
  voo e com o `refresh()` do boot restaurando a sessão sem token instalado; `true` no resto, logado
  ou deslogado. `persistQueryClientOffline({ queryClient, auth })` usa `auth.sessionKey()` como
  principal (o cache é de um login: sobrevive a reload e rotação, login novo começa frio) e só
  grava, prende o dono ou restaura com a sessão conhecida; com `getPrincipal` próprio junto,
  sessão instalada com principal vazio (perfil ainda não carregado) também conta como
  desconhecida. Aceite da issue — app de cookie com `createTempestAuth` + persistência, sem
  `isPrincipalKnown`, aba fechada antes do `/me`, boot deslogado — restaura `undefined` em vez de
  `["A-order-1"]`. Testes em `src/query/offline-persistence.auth.test.ts` (3 de 6 falham sobre a
  `main` em `b99a0c6`; os outros 3 são controles: restore do mesmo login no reload, e os dois do
  `isSessionKnown` durante login e rotação, que passam também lá por não existir a opção;
  `npx vitest run src/query/offline-persistence.auth.test.ts`). Opção nova, nada muda para quem
  não a passa. Outros consumidores de `getPrincipal` (`createOfflineSync`, `createWebSocket`/
  `useWebSocket`, `createResumableUpload`, `provideBackgroundSyncCredentials`, a fila de
  telemetria) **não** foram ligados: nenhum hidrata dado para o próximo boot — com o principal
  desconhecido eles seguram ou descartam o item, nunca o entregam a outra conta —, e o upload
  resumível já lê a sessão do `getToken` do preset. O `template-pwa` não usa
  `persistQueryClientOffline` nem `createTempestAuth`, então não muda.

### Corrigido

- **`createTempestAuth`: duas abas chamando `restore()` juntas resgatam uma vez só (#594).** O
  resgate do `restore()` rodava sob o lock de refresh, mas o par novo só era gravado no
  `replaceSession`, depois de soltar o lock e depois do `onSessionEnd`. A aba que esperava atrás
  dele resgatava de novo: medido em `b99a0c6` com dois presets em modo body, `fakeLocks` e um
  backend com detecção de reuso, a segunda aba apresentou **nenhum** refresh token (o teardown da
  primeira já tinha limpado o storage) e o `restore()` dela rejeitou com `401`; com o storage
  ainda não limpo, apresentaria o `ref-1` já gasto e o backend revogaria a família — o que a
  issue mediu. O mesmo valia para um `refresh()` que esperava atrás do `restore()`, e para a
  troca de conta de um `refresh()` (#579), instalada pelo mesmo caminho. Agora o resgate que vai
  virar login segura um segundo Web Lock da origem (`tempest-react-sdk:<storeName>:sign-in`) do
  pedido até a instalação; o lock de refresh continua cobrindo só o round trip, então o hook e o
  `/me` não prendem as outras abas. Quem acha esse lock ocupado não resgata: um `restore()` espera
  e **adota** a sessão instalada (a sua, se havia, termina com `"switch"` e `elsewhere: true`) e
  resolve com o mesmo usuário; um `refresh()` espera, segue a sessão nova e rejeita com
  `SessionSupersededError`. Fail-open como o lock de refresh: sem a API, ou depois de 10 s, segue
  como antes. Testes em `src/auth/create-tempest-auth.restore-tabs.test.ts` (4 de 5 falham sobre
  a `main` em `b99a0c6`; o controle "restore depois de uma rotação resgata o token rodado" passa
  nas duas; `npx vitest run src/auth/create-tempest-auth.restore-tabs.test.ts`). O teste do
  run-7 em `create-tempest-auth.refresh-lock.test.ts` que listava os locks pedidos foi reescrito
  para incluir o lock de login. Sem mudança de API.

- **`createTempestAuth`: login explícito vence a troca de conta implícita de um `refresh()`
  (#595, decisão do dono em 14/11/2026).** Com um `login(C)` em voo, um `refresh()` que resgatava
  o refresh credential de outra conta (B) e respondia antes trocava para B: a troca movia a época,
  e o `login(C)` que chegava depois era descartado como `SessionSupersededError` — o usuário pedia
  C e terminava como B (medido em `b99a0c6`). Agora, enquanto houver um `login()` em voo, a troca
  é descartada pelo mesmo caminho do #591: o refresh token de B é revogado no modo body, o
  `refresh()` rejeita com `SessionSupersededError` e o `login(C)` instala C. Só `login()` conta:
  `restore()` e a própria troca continuam fora (o `loginsInFlight`, usado pelo `401` sem token,
  não muda). Testes em `src/auth/create-tempest-auth.explicit-login.test.ts` (3 de 5 falham sobre
  a `main` em `b99a0c6`: login primeiro com a troca chegando antes, a revogação de B e o login
  recusado que mantém A; os dois controles — troca já em teardown quando o login começa, troca já
  instalada — passam nas duas; `npx vitest run src/auth/create-tempest-auth.explicit-login.test.ts`).
  **Migração:** quem dependia de "a primeira resposta vence" vê o `refresh()` rejeitar como
  superado durante um `login()`; a sessão final passa a ser a do login.

- **`Markdown`: link dentro de ênfase não some mais (#599).** `**[texto](url)**` renderizava
  `<strong></strong>` vazio e o texto do link sumia. A causa não era o parser, como a issue supunha:
  ele já devolvia `strong > link`; quem descartava era o render, que só tratava link no primeiro
  nível do parágrafo e caía num `default: return null` para link aninhado. Maior que a issue: valia
  para link e autolink dentro de `*`, `_`, `__`, `~~` e `***`, em parágrafo, heading, célula de
  tabela e item de lista. Agora todo nó inline tem seu braço no mesmo render, em qualquer
  profundidade, `linkProps` incluso, e o `default` é um `never` — nó novo sem render vira erro de
  tipo. A sondagem da família achou três defeitos do parser ao lado, também corrigidos (a ênfase
  passou a pular código, link, imagem e autolink inteiros ao procurar o fechamento, e a ler a
  corrida de marcadores pelo comprimento):
  - `***x***` era `<strong>*x</strong>*` (asterisco solto); agora é itálico em volta de negrito.
  - `*a **b** c*` virava três itálicos e o negrito sumia; agora é negrito dentro do itálico.
  - `_veja [doc](https://x.com/a_b) aqui_` fechava o itálico no `_` da URL e mostrava o Markdown
    cru; o mesmo para ``**a `x**y` b**`` e `_ver <https://x.com/a_b>_`. Agora o marcador dentro
    de código, link, imagem e autolink não fecha a ênfase.

  Link recusado pela allowlist dentro de negrito continua texto em negrito (já era assim; fixado
  em teste). Testes: `src/components/Markdown/*.test.ts(x)` — **14 dos novos falham sobre a `main`
  em `b99a0c6`** (`npx vitest run src/components/Markdown`). Validado no Chromium (Playwright MCP)
  a 390 px tema claro e 1280 px tema escuro: zero ênfase vazia, os 12 links presentes, sem overflow,
  console limpo. **Custo continua linear**: seis formas hostis novas entraram no teto de tempo do
  #437 em `markdown-parse.test.ts`; 19 formas de 200 KB levam de 0,3 a 21 ms contra 0,4 a 17 ms
  na `main`, e 40 textos aleatórios de 200 KB (marcadores, colchetes, parênteses, crase, `<>!`,
  espaço, letra, quebra) pioram de 9,3 para 16,8 ms no pior caso (Node 24, mínimo de 3 execuções,
  sonda descartável comparando os dois parsers). Mudança de saída para quem dependia do
  comportamento antigo: `*a**` passa a ser texto (antes era itálico `a` seguido de `*`), e
  `2 * 3 * 4` continua itálico como antes. O parse do rótulo de link desta entrada estourava a
  pilha com milhares de `[` antes de um `](url)` — corrigido antes do lançamento, ver
  `### Segurança`.

### Budgets

- **Linhagem que sobrevive ao `clear()` sem reset (auditoria run-13 C1): barrel CJS 187,7 →
  187,8 kB** (`npm run build && npx size-limit --json`, `src/query/offline-persistence.ts` de
  `7e71acd` contra o deste branch, mesmo resto da árvore): CJS 187 593 → 187 741 B (+148 B; havia
  107 B de folga); ESM 157 879 → 157 796 B (reminificação; budget 157,9 kB mantido). Nenhuma
  fatia importada mudou.

- **Linhagem de sessão do cache de query (auditoria run-12 C1): barrel ESM 157,8 → 157,9 kB**
  (`npm run build && npx size-limit --json`, `src/query/offline-persistence.ts` e
  `src/auth/create-tempest-auth.ts` da `main` em `3202295` contra os deste branch, mesmo resto da
  árvore): ESM 157 680 → 157 879 B (+199 B; a `main` tinha 120 B de folga); CJS 187 427 →
  187 593 B (+166 B, budget 187,7 kB mantido). Nenhuma fatia importada mudou.

- **Login que termina antes do `/me` (auditoria run-11 C2): barrel CJS 187,4 → 187,7 kB**
  (`npm run build && npx size-limit --json`, `src/query/offline-persistence.ts` da `main` em
  `05293bc` contra o deste branch, mesmo resto da árvore): CJS 187 377 → 187 630 B (+253 B; a
  `main` tinha 23 B de folga); ESM 157 756 → 157 648 B (reminificação; budget 157,8 kB mantido).
  Nenhuma fatia importada mudou.

- **Correção do rótulo de link do `Markdown`, sem mudar limite** (`npm run build &&
npx size-limit --json`, contra a `main` em `05293bc`): CJS 187 377 → 187 413 B (+36 B); ESM
  157 756 → 157 783 B (+27 B, budget 157,8 kB mantido); fatia do `AIChat` 11 219 → 11 267 B (+48 B,
  budget 11,3 kB mantido). Os bytes são o montador adiado de cada átomo e o esquema do autolink
  lido separado do fim.
  Somado ao fix do cache de query na `main` (`5478495`), remedido no merge: barrel ESM 157 680 B
  (budget 157,8 kB), CJS 187 427 B (budget 187,7 kB, já subido por aquele fix).

- **#596: barrel CJS 187,1 → 187,2 kB** (`npm run build && npx size-limit --json`, sobre o
  #595): CJS 187 061 → 187 133 B (+72 B); ESM 157 215 → 157 224 B (+9 B, budget 157,4 kB
  mantido). Contra a `main` em `b99a0c6`, somando #594, #595 e #596: ESM 156 964 → 157 224 B
  (+260 B), CJS 186 505 → 187 133 B (+628 B). As fatias medidas não mudam — nenhuma importa
  `createTempestAuth`, e a de offline + PWA continua em 5 061 B.
- **#595: barrel CJS 186,9 → 187,1 kB** (`npm run build && npx size-limit --json`, sobre o
  #594): CJS 186 843 → 187 061 B (+218 B); ESM 157 310 → 157 215 B (reminificação; budget
  157,4 kB mantido). Contra a `main` em `b99a0c6`: ESM 156 964 → 157 215 B, CJS 186 505 →
  187 061 B.
- **#594: barrel ESM 157 → 157,4 kB e CJS 186,6 → 186,9 kB** (`npm run build && npx size-limit
--json`, contra a `main` em `b99a0c6`): barrel ESM 156 964 → 157 310 B (+346 B), CJS 186 505 →
  186 843 B (+338 B) — o lock de login e a adoção do `restore()`. Nenhuma fatia do
  `size-limit` importa `createTempestAuth`; as demais não mudam.

- **#599: fatia do `AIChat` 11 → 11,3 kB, barrel ESM 157,4 → 157,8 kB, CJS 187,2 → 187,4 kB**
  (`npm run build && npx size-limit --json`, contra a `main` em `b99a0c6`): fatia do `AIChat`
  (que puxa `Markdown`) 10 867 → 11 219 B (+352 B); barrel ESM 156 964 → 157 097 B (+133 B); CJS
  186 505 → 186 973 B (+468 B). Os bytes compram o parser inline que aninha e pula átomos ao fechar
  ênfase (tabelas de próximo índice, memo de átomo e de cauda de link para manter o custo linear).
  Somado ao #594, #595 e #596 na `main` (`371c58a`), remedido no merge: barrel ESM 157 756 B
  (budget 157,8 kB), CJS 187 377 B (budget 187,4 kB).

- **#592: barrel ESM 156,8 → 157 kB** (`npm run build && npx size-limit --json`, contra a `main` em
  `08c3b91`): fatia do cartão (`useMercadoPagoCard` + `describeCardCharge`) 2383 → 2482 B (+99 B,
  budget 2,5 kB); fatia do Pix (`PixCheckout` + `usePixCharge`) 6211 → 6294 B (+83 B); barrel
  ESM 156 692 → 156 526 B e CJS 186 508 → 186 344 B. A primeira versão da mensagem de recusa do
  `tokenize` passava o budget do cartão por 5 B (2505 B); foi encurtada em vez de subir o limite.
  Somado ao #590 e ao #591 na `main` (`1c0e857`), remedido no merge: barrel ESM 156 964 B (budget
  156,8 → 157 kB), CJS 186 505 B (budget 186,6 kB, sem mudança). Isolado o #592 encolhe o barrel;
  o estouro vem da reminificação do bundle somado.

## [0.84.0] — 2026-11-14

### Breaking

- **`uploadWithProgress` com `headers` fixos e sem `onProgress` não segue mais redirect (#570).**
  Sem `redirect` na chamada, o padrão passa a ser `"error"` (`fetch` com `redirect: "manual"`)
  quando os `headers` levam algo além de `Authorization`, `X-Request-ID`, `Content-Type` e
  `X-CSRF-Token` **e** não há `onProgress`; nos outros casos continua `"follow"` (XHR com
  progresso), e um `redirect` explícito sempre vence. O XHR só compra progresso, e o vazamento é o
  preço dele: medido com o `uploadWithProgress` do `dist/` (`npm run build`, página em
  `127.0.0.1:5540` com `X-Api-Key`, `getToken` e `csrf: true`, a `url` respondendo
  `301`/`302`/`303`/`307`/`308` para `localhost:5541`, que ecoa os headers), em Chromium 153,
  Firefox 155 e WebKit 26.6 — não só no Chrome 150 da 0.83.0 —, o caminho XHR entregou
  `X-Api-Key` e `X-CSRF-Token` ao outro host nos 5 códigos dos 3 motores (o corpo de 2048 B no
  `307`/`308`; o `Authorization`, nunca). Com o padrão novo e sem `onProgress`: **0** requisições
  ao outro host nos 15 casos, todos rejeitando com `REDIRECT_REFUSED`. Quem passa `onProgress`
  segue igual. O `X-CSRF-Token` não dispara a troca pelo mesmo motivo do `createApiClient` (#560).
  Testes: `src/http/upload-with-progress.default-redirect.test.ts` (4 de 8 falham sobre a `main`
  em `8440e87`, com a chamada indo por XHR;
  `npx vitest run src/http/upload-with-progress.default-redirect.test.ts`); o teste do caminho XHR
  em `upload-with-progress.redirect.test.ts`, que usava exatamente essa combinação, foi reescrito
  para pedir progresso, com o porquê. **Migração:** nessa combinação, o `307` de barra final do
  FastAPI (mesma origem) passa a rejeitar com `TempestApiError` `code: "REDIRECT_REFUSED"` — o
  navegador devolve o redirect parado como resposta opaca, sem `Location`. Corrija a URL (com a
  barra final) ou passe `redirect: "follow"`.

### Segurança

- **`createTempestAuth`: o `refresh()` que resgata o cookie de outra conta é troca de conta, não
  rotação (#579).** Com a sessão de A ainda instalada, um `refresh()` que resgatava o cookie de B —
  deixado por um callback de OAuth, ou por outra aba com `storage: "session"` — mantinha a linhagem
  de A. O defeito é maior que o da issue: além de `sessionKey()` responder a chave de A para B (o
  upload resumível de B mandava `HEAD`/`PATCH` para a URL do upload de A com o Bearer de B e a
  `Idempotency-Key` de A), o store guardava o usuário de A ao lado do token de B, e a request de A
  que disparou o refresh era **repetida como B** (`{ acting_as: "B" }` no teste). Reproduzido em 5
  testes que falham sobre a `main` (`8e18770`) e passam com a correção
  (`npx vitest run src/auth/create-tempest-auth.subject.test.ts src/http/resumable-upload.session.test.ts`).
  Agora, quando o token guardado e o resgatado são JWT com `sub` e os `sub` diferem, o resgate vira
  troca de conta, como um `login()`: `onSessionEnd` com `"switch"`, epoch e linhagem novos, usuário
  carregado (`parseUser`, depois `mePath`), e a request de A rejeita com `SessionSupersededError` em
  vez de sair como B. Rotação da mesma conta (mesmo `sub`) segue igual: mesma chave, nenhum
  `onSessionEnd`, o upload retoma. Token opaco não tem sujeito para comparar e continua contando como
  rotação — comparar o usuário do `mePath` custaria uma request por rotação e reabriria o #544 —; para
  ele existe o `auth.restore()` (abaixo). **Migração:** nada para quem usa JWT com `sub`; o
  `onSessionEnd` passa a rodar com `"switch"` nesse caso, que antes era silencioso. Com token opaco,
  chame `auth.restore()` na rota de callback de OAuth/magic link em vez de `auth.refresh()`.

- **Upload resumível: o `clear()` do fim de sessão encerra também o handle pausado (#528).** O
  `createLocalUploadStorage().clear()` no `onSessionEnd` é o único teardown que alcança uma sessão
  que o SDK não enxerga — cookie HttpOnly, sem `getToken` nem `getPrincipal`. Ele já apagava os
  registros e parava o run em andamento (`reason: "cleared"`), mas o handle **pausado** antes dele
  guardava em memória a `Idempotency-Key` da sessão anterior, e o `resume()` da conta seguinte criava
  o upload com ela — um servidor cujo store de idempotência não escopa por quem chama devolve com
  isso o upload da conta anterior. Agora um `clear()` desde o último attach faz o handle recomeçar
  como depois de um `abort()`: URL e chave em memória descartadas, `POST` com chave nova. 3 dos 5
  testes de `src/http/resumable-upload.clear.test.ts` falham sobre a `main` (`c16aae0`) — cookie,
  token e `getPrincipal`, os três com a chave de A no `POST` de B
  (`npx vitest run src/http/resumable-upload.clear.test.ts`). O bloqueio da issue, lido no
  tempest-fastapi-sdk 0.345.0 (`e9e02b52`): ele **não tem servidor tus** (nenhum handler de
  `Upload-Offset`/`Tus-Resumable` no pacote), então quem autoriza `HEAD`/`PATCH` na URL de upload é o
  servidor implantado; e o `IdempotencyMiddleware` escopa a chave pelo digest de `Authorization`,
  `Cookie`, `X-Token` e `X-API-Key` (`api/middlewares/idempotency.py`, `_credentials.py`), então a
  chave de A repetida por B não devolve o upload de A ali. O registro sem dono de uma sessão por
  cookie **sem** `clear()` continua sendo retomado por quem vier depois — o SDK não tem de onde ler a
  troca de conta; a doc diz o que basta (`clear()` no fim de sessão, ou `getPrincipal`). **Migração:**
  nada; o `abort()` que a doc mandava chamar junto com o `clear()` para sessão por cookie deixa de ser
  necessário com o `storage` padrão.

### Adicionado

- **`auth.restore()` no `createTempestAuth` (#579).** Resgata o refresh credential como **login
  novo**: o que ele trouxer substitui a sessão instalada (`onSessionEnd` `"switch"` se havia uma),
  com linhagem nova e usuário carregado; resolve com o usuário, como o `login()`. Resgate que falha
  deixa a sessão intacta; `logout()`/`login()` durante ele o supera. É a chamada para o ponto em que
  o app sabe que houve login fora do `login()` — o boot continua com `refresh()`. Doc em
  `docs/auth.md` → "Login fora do `login()`".

- **Módulo `payments`: metade frontend do checkout do Mercado Pago, Pix e cartão (#455).**
  `<PixCheckout>` mostra valor, QR, copia-e-cola com botão e contagem até `expires_at`, e só
  **renderiza** o estado que o backend reporta — com o prazo vencido e o backend ainda `pending`,
  esconde o QR e diz que está confirmando, não que expirou. O QR vem de `qr_code_base64` só quando é
  Base64 válido; sem ele (OpenPix), é desenhado localmente do `br_code`. `usePixCharge` segue a
  cobrança por `refresh` (polling sequencial, sem requisição sobreposta) e/ou `subscribe` (SSE/WS),
  para no estado final, ignora resposta de outra cobrança e nunca volta de final para não-final.
  `useMercadoPagoCard` tokeniza com os **Secure Fields** do MercadoPago.js (carregado em runtime de
  `sdk.mercadopago.com/js/v2` por `loadMercadoPago`, uma tag por documento, falha não fica em cache;
  não é dependência npm): número, validade e CVV ficam nos iframes do Mercado Pago, e `tokenize`
  devolve só `{ token, payment_method_id, installments }` — recusa antes de chamar o provedor se a
  bandeira não foi identificada ou se a parcela não é uma das oferecidas. Parcelas pelo BIN com o
  `recommended_message` do provedor. `describeCardCharge` + `CARD_STATUS_DETAIL_MESSAGES` traduzem
  `status`/`status_detail` em texto PT-BR (portado da tabela "Status da transação" da API de Orders,
  lida em 14/11/2026); recusa é resposta (`failed`), `waiting_capture` é `authorized`, e um detalhe
  que contradiz o status é ignorado. Tipos (`PixCharge`, `CardCharge`, `CardChargeRequest`,
  `PaymentStatus`) espelham `tempest_fastapi_sdk/integrations/payment/base.py` (`origin/main`
  `ec51a886`, linhas 31/200/514/561). Doc nova em `docs/payments.md`, seção `payments-checkout` na
  gallery. Validado em Chromium (Playwright MCP) a 390 px e 1280 px, claro e escuro, sem overflow
  horizontal e sem erro de console da seção.

### Corrigido

- **`installPrecache` serve offline o asset gravado com `Vary` (#582).** O `install` grava cada URL
  do manifest por uma requisição sem headers, e o `fetch` buscava a entrada com `cache.match(request)`
  — que respeita o `Vary` da resposta contra os headers da requisição da página. Com `Vary: Origin`
  (`vite preview`, middleware de CORS, CDN), o `<script type="module" crossorigin>` do Vite, que
  manda `Origin`, nunca casava. O defeito é maior que o da issue: `Vary: Accept` quebra igual (a
  folha de estilo manda `Accept: text/css,…`, o script `Accept: */*`, e a entrada foi gravada sem
  `Accept`), e online o precache também era ignorado — todo asset ia para a rede. Medido no Chromium
  do Playwright (worker de `src/sw/cache.ts` empacotado com esbuild, servidor Node em `127.0.0.1:5582`
  respondendo `Vary` em `/assets/*`, servidor derrubado antes do reload): na `main` (`8e18770`),
  `Vary: Origin`, `Vary: Accept` e `Vary: Origin, Accept` deixam o JS e o CSS em
  `net::ERR_FAILED` offline (sem `Vary` e com `Vary: Accept-Encoding`, funciona), e o reload
  controlado online pede os 2 assets de novo à rede; com a correção, os 4 casos carregam JS e CSS
  offline e o reload online não toca a rede. O fallback de navegação não era afetado (casa por string,
  sem headers, nos dois lados). Agora o precache casa com `{ ignoreVary: true }`: ele tem uma entrada
  por URL, gravada pelo próprio worker e nunca para uma credencial. O `installRuntimeCache` continua
  respeitando `Vary`, que é o que separa as contas no `cacheAuthenticated` — fixado por teste. 2
  testes novos em `src/sw/cache.test.ts` falham na `main` e passam aqui
  (`npx vitest run src/sw/cache.test.ts`), com o fake de `Cache` agora respeitando `Vary` e
  `ignoreVary` como o `Cache.match` real.

- **`persistQueryClientOffline` com `getPrincipal` prende o handle ao dono no momento em que o dado
  chega ao cache, não só na gravação (#580).** O #563 prendia o handle na primeira gravação ou no
  primeiro restore, mas a gravação tem throttle: num banco vazio, se a sessão de A vencia dentro da
  primeira janela, a gravação lia "ninguém", carimbava as respostas de A com `p:anonymous`, o próximo
  boot deslogado as hidratava e quem entrasse como B em seguida as regravava como suas. O defeito é
  maior que o da issue: se B entrava na mesma aba dentro da janela, a gravação carimbava os dados de
  A direto como de B. Reproduzido em 3 testes de `src/query/offline-persistence.owner.test.ts`
  (`npx vitest run src/query/offline-persistence.owner.test.ts` → 3 failed | 21 passed na `main`
  `8e18770`, 24 passed aqui). Agora todo evento do cache num handle ainda solto lê o `getPrincipal`
  e prende o handle a quem estiver logado; a gravação seguinte com outro dono apaga a linha, como no
  #563. Evento sem ninguém logado não prende, então o app com cookie que só conhece o usuário depois
  do `/me` continua persistindo (teste próprio); sem `getPrincipal`, nada muda. **Migração:** app que
  reaproveita o handle numa troca de conta antes da primeira gravação passa a não persistir para a
  conta nova, como já acontecia depois dela desde a 0.83.0 — crie um handle novo no login.

### Budgets

- **Barris inteiros, pela correção do #582.** `npm run build && npx size-limit --json`, com
  `src/sw/cache.ts` da `main` (`8e18770`) contra o deste branch, mesmo resto da árvore: barrel ESM
  152 588 → 152 633 B (+45 B, budget 152,6 → 152,7 kB), barrel CJS 181 937 → 182 138 B (+201 B,
  budget 182 → 182,2 kB; a diferença no fonte é só `{ ignoreVary: true }`, o resto é o gzip
  reagrupando o arquivo — medido duas vezes, determinístico). Nenhuma fatia importada mudou.

- **Teto do barrel inteiro: ESM 152,7 → 152,8 kB, CJS 182,2 → 182,3 kB (#580).** Medido com
  `npm run build && npx size-limit --json`, `src/query/offline-persistence.ts` da `main` (`8e18770`)
  contra o deste branch: barrel ESM 152 588 → 152 712 B (+124 B), CJS 181 937 → 182 149 B (+212 B);
  o módulo `dist/query/offline-persistence.js` encolheu 2739 → 2728 B (`wc -c`), e nenhuma fatia
  importada mudou. A diferença no barrel é da reminificação do bundle inteiro, não do código novo.
  Somado ao #582 na `main` (`bb8e779`), remedido no merge: ESM 152 779 B (budget 152,8 kB), CJS
  182 280 B (budget 182,3 kB).

- **Barris inteiros: ESM 152,8 → 153,1 kB, CJS 182,3 → 182,6 kB (#579).** Medido com
  `npm run build && npx size-limit --json`, `src/auth/create-tempest-auth.ts` da `main` (`8e18770`)
  contra o deste branch: barril ESM 152 588 → 153 018 B (+430 B), barril CJS 181 937 → 182 393 B
  (+456 B); nenhuma fatia importada mudou. Somado ao #582 e ao #580 na `main` (`1a311a3`), remedido
  no merge: ESM 153 045 B (budget 153,1 kB), CJS 182 527 B (budget 182,6 kB).

- **Barril ESM 153,1 → 153,2 kB (#528).** `npm run build && npx size-limit --json`, `main`
  (`c16aae0`) contra este branch: barril ESM 153 045 → 153 144 B (+99 B), barril CJS 182 527 →
  182 399 B (−128 B), fatia do upload resumível 5046 → 5051 B (+5 B, o código novo). A diferença
  nos barris é a recompressão do bundle inteiro.

- **Módulo `payments` (#455): duas fatias novas, barris e `styles.css` remedidos.** Medido com
  `npm run build && npx size-limit --json`, barrel raiz da `main` (`c16aae0`, sem
  `export * from "./payments"`) contra o deste branch: barril ESM 153 045 → 156 408 B (+3363 B,
  budget 153,1 → 156,8 kB após o merge), CJS 182 527 → 186 297 B (+3770 B, budget 182,6 → 186,4 kB),
  `styles.css` 31 223 → 31 451 B (+228 B, budget 31,3 → 31,5 kB); fatias existentes mudaram ±50 B
  (reagrupamento do gzip). Fatias novas: `{ PixCheckout, usePixCharge }` 6211 B (budget 6,4 kB —
  3,2 kB são o encoder do `QRCode`, que só roda quando o provedor não manda Base64) e
  `{ useMercadoPagoCard, describeCardCharge }` 2383 B (budget 2,5 kB; o MercadoPago.js não entra no
  bundle). Somado ao #528 na `main` (`8440e87`), remedido no merge: ESM 156 714 B (budget
  156,8 kB), CJS 186 279 B (budget 186,4 kB, mantido); fatias do `payments` inalteradas.

- **Fatia do http client 5,4 → 5,5 kB (#570).** `npm run build && npx size-limit --json`, com
  `src/http/upload-with-progress.ts` da `main` (`8440e87`) contra o deste branch, mesmo resto da
  árvore: fatia do http client 5349 → 5421 B (+72 B, a escolha do padrão); barril ESM 153 144 →
  153 035 B (−109 B), CJS 182 399 → 182 370 B (−29 B). Nenhuma outra fatia mudou. Somado ao #455 na
  `main` (`d2b9590`), remedido no merge: barril ESM 156 692 B (budget 156,8 kB, sem mudança), CJS
  186 508 B (budget 186,4 → 186,6 kB).

## [0.83.0] — 2026-11-13

### Breaking

- **`persistQueryClientOffline` com `getPrincipal` prende o handle ao primeiro dono logado e apaga o
  snapshot quando outro dono grava (#563).** O vínculo de dono da 0.82.0 (#531) carimbava cada
  gravação com quem estivesse logado _naquele momento_, mas o snapshot é o cache em memória inteiro:
  um token que vencia sem `clear()` fazia a próxima gravação carimbar as respostas de A com dono
  `null`, que o `restore()` sem ninguém logado aceitava (`null === null`) e o B lia depois de entrar.
  O defeito é maior que o da issue: a troca direta A → B no mesmo handle carimbava os dados de A como
  de B, e B os hidratava no boot seguinte. Reproduzido em 4 testes de
  `src/query/offline-persistence.owner.test.ts` que falham sobre a `main` (`ca630df`) e passam com a
  correção (`npx vitest run src/query/offline-persistence.owner.test.ts` → 5 failed | 14 passed na
  `main`, 19 passed aqui; o quinto é o aviso de dev novo). Agora o handle se prende ao primeiro dono
  logado que ele grava ou restaura, e uma gravação com outro dono — ninguém ou outra conta —
  **apaga** a linha; o mesmo dono voltando grava de novo. Recusar no `restore()` todo snapshot sem
  dono foi descartado: quebraria app que persiste dado de visitante. Gravação antes de alguém logar
  continua anônima e restaurável; sem `getPrincipal`, nada muda. Os outros stores com dono do #551
  (outbox do `createOfflineSync`, buffer do `createWebSocket`) não têm a mesma brecha: carimbam cada
  item na criação, e item sem dono só sai enquanto ninguém está logado — outra conta o descarta.
  **Migração:** (1) app que troca de conta sem `clear()` e reaproveita o handle para de persistir
  para a conta nova — crie um handle novo no login (em build de dev, um `console.warn` avisa); (2)
  snapshot anônimo gravado pela 0.82.0 não é restaurado (não dá para separá-lo de uma sessão vencida;
  agora o anônimo leva o carimbo `"p:anonymous"`): um boot frio, uma vez. Tamanho
  (`npm run build && npx size-limit --json`, `src/query/offline-persistence.ts` da `main` contra o
  deste branch): barrel CJS inteiro 181 139 → 181 252 B (+113 B, budget 181,2 → 181,3 kB), barrel
  ESM 151 948 → 151 954 B (+6 B); nenhuma fatia importada mudou.

- **`createResumableUpload` com `headers` fixos não segue redirect (#564).** A issue era
  `needs_validation`; validado no Chrome 150 (Chromium do Playwright MCP) com o
  `createResumableUpload` do tarball (`npm pack` + esbuild), servidor `http.server` em
  `127.0.0.1:5340` respondendo `301`/`302`/`303`/`307`/`308` para `localhost:5341`, que ecoa os
  headers com CORS: o `X-Api-Key` dos `headers` fixos **chegou** à outra origem nos 5 códigos, no
  `POST` de criação e no `PATCH` do chunk (junto com os bytes); o `X-CSRF-Token` também; o
  `Authorization` o navegador tirou. O XHR não tem modo `redirect`, e o `responseURL`
  (legível, medido: `http://localhost:5341/files/1`) só diz para onde a requisição foi depois que o
  header já saiu — não serve de correção. Agora a requisição que leva os `headers` fixos (dentro do
  escopo) sai por `fetch` com `redirect: "manual"`, e um redirect vira `TempestApiError` com
  `code: "REDIRECT_REFUSED"`, sem retentativa, como no `createApiClient` (#554). Remedido: **0** das
  10 combinações (5 códigos × redirect no `PATCH` e na criação) chegou à outra origem. Sem `headers`
  fixos nada muda (XHR). O `X-CSRF-Token` sozinho não troca o transporte, seguindo a decisão do
  #554. Testes em `src/http/resumable-upload.test.ts` ("the static headers never follow a
  redirect"; 3 falham na `main`). **Migração:** com `headers` fixos, (1) o `onProgress` avança uma
  vez por chunk confirmado, não durante o chunk — baixe o `chunkSize` para uma barra mais fina, ou
  mande a credencial pelo `getToken`, que mantém o XHR; (2) servidor que responde criação ou chunk
  com redirect, mesmo de mesma origem (o `307` de barra final do FastAPI), passa a falhar com
  `REDIRECT_REFUSED` — aponte o `endpoint` para a URL final.
  Tamanho (`npm run build && npx size-limit --json`, contra a `origin/main` em `ca630df`): fatia
  `resumable upload` 4657 → 4948 B, e, remedido sobre a `main` já com #566 e
  #567, barril ESM 151 902 B (dentro do teto de 152 KB, ruído do brotli) e CJS 181 252 → 181 410 B;
  tetos subidos para 5 KB (resumable) e 181,5 KB (CJS).

- **`tempestPwaDevSw()` passa a empacotar o service worker no `vite build`, e o build falha quando
  o PWA sairia quebrado (#573).** Medido num app mínimo com `tempestPwaManifest()` +
  `tempestPwaDevSw()` sobre a `main` (`2df6e4b`), `npx vite build`: exit 0, `dist/` com
  `precache-manifest.json` e **sem** `sw.js` — o registro dá 404 em produção e
  `navigator.serviceWorker.ready` nunca resolve. O mesmo build listava `/manifest.webmanifest` (de
  `additionalUrls`) no precache sem o arquivo existir: o manifesto real saiu com hash em
  `assets/manifest-*.webmanifest`. Agora o plugin (antes `apply: "serve"`) também roda no build e
  emite `swSrc` em `swUrl` como worker clássico (IIFE), com o `build()` do próprio Vite — o esbuild
  é peer opcional no Vite 8 — e o `import.meta.env` do app. A primeira linha do `sw.js` carrega a
  `version` do precache, para cada deploy que muda o precache gerar um worker byte a byte diferente
  e o navegador reinstalar. O `tempestPwaManifest()` derruba o build quando nenhum worker sai no
  `swUrl` (ou `/sw.js`) e quando um item de `additionalUrls` não está em `public/` nem no bundle
  (URLs `http(s):` ficam fora). 14 dos 15 testes novos de `src/vite/pwa-worker-build.test.ts` (8 com
  `vite build` real) falham sobre a `main` e passam aqui (`npx vitest run src/vite`).
  **Migração:** (1) quem gera o worker num passo separado depois do build (`build:sw` do
  `template-pwa`, `vite-plugin-pwa`) passa `tempestPwaDevSw({ build: false })` ou, sem o plugin de
  dev, `tempestPwaManifest({ serviceWorker: false })` — ou apaga o `build:sw`, agora redundante;
  (2) item de `additionalUrls` que não existe sai da lista. Só o subpath `/vite` (Node) mudou;
  nenhuma fatia do `size-limit` o importa.

### Segurança

- **`make release-tag` falha fechado quando o npm serve, sob a versão, um artefato que não é o
  tarball testado** (auditoria pré-tag run-9, achado 1). Numa retomada (versão já servida), o
  script pulava o publish sem comparar bytes, empurrava a tag e criava o GitHub Release com
  `--latest`, e só no fim comparava a integridade — mandando anexar o tarball do próprio registry.
  Sem provenance, a tag e o Release são a única atestação de que o pacote saiu deste commit. Agora
  `dist.integrity` é conferido contra o sha512 do tarball dos smokes na retomada e depois do
  read-back, antes de qualquer tag ou Release; divergência sai 1 com instrução de investigar.
  Medido com `npx vitest run test/release-workflow.test.ts`: os 2 testes novos/reescritos falham
  sobre o script anterior e passam agora (60/60). **Migração:** nenhuma para quem consome o pacote.

- **Sessão restaurada por `refresh()` ganha `sessionKey()` própria (#561, C2).** O restore do boot
  por cookie e o callback de OAuth não criavam linhagem, e toda sessão assim respondia a constante
  `"unlineaged"`. Reproduzido: a conta A restaurada deixava um upload com
  `getToken: auth.getToken` pela metade, saía, e a conta B restaurada do mesmo jeito mandava
  `HEAD`/`PATCH` para a URL de A com o Bearer de B e a `Idempotency-Key` de A. Agora a redenção
  que instala sessão onde não havia nenhuma cria linhagem antes do token, como o `login()`; a
  constante sumiu, e a sessão gravada antes da linhagem existir ganha uma chave em memória, por
  epoch (sobrevive à rotação, muda no fim/troca, nunca é a de outra sessão) — gravar linhagem para
  ela faria as outras abas enxergarem troca de conta. Cross-tab medido com dois presets sobre o
  mesmo `localStorage`: restore em sequência, juntos sob o Web Lock e juntos sem lock — mesma
  chave nas duas abas e **nenhum** `onSessionEnd` (o comportamento sem lock é o mesmo da `main`).
  Testes em `src/auth/create-tempest-auth.restore.test.ts` e
  `src/http/resumable-upload.session.test.ts` (4 falham na `main`;
  `npx vitest run src/auth/create-tempest-auth.restore.test.ts src/http/resumable-upload.session.test.ts`).
  O teste que fixava `"unlineaged"` em `src/sse/session-auth.test.tsx` foi invertido, com o porquê.
  **Migração:** quem comparava `sessionKey()` com `"unlineaged"` não acha mais a constante; uma
  sessão antiga sem linhagem troca de chave a cada reload, então um upload amarrado a ela recomeça
  em vez de retomar até o próximo `login()`.

- **`abort()` encerra a exceção do registro próprio no upload resumível (#561, C3).** Um handle
  amarrado a token (getter próprio, sem `getPrincipal`) retomava o próprio registro mesmo com outro
  token — inclusive depois do `abort()` que a doc manda chamar no `onSessionEnd`: o `resume()`
  levava o Bearer de B à URL de A, com a `Idempotency-Key` de A. A correção sugerida na issue
  (isentar só quando o fingerprint do dono não mudou) não fecha nada: o fingerprint de um registro
  amarrado a token muda a cada refresh, então a exceção não cobriria nem a rotação que ela existe
  para cobrir (o teste "survives a token refresh inside one handle" quebraria). Agora um
  `start()`/`resume()` depois de `abort()` anexa como um handle novo: descarta URL e
  `Idempotency-Key` da memória e só retoma o registro carimbado pelo dono atual. Testes em
  `src/http/resumable-upload.test.ts` (2 falham na `main`). **Migração:** nenhuma — retomar depois
  do `abort()` com o mesmo token continua funcionando.

- **Release e docs saem da máquina do mantenedor, sem GitHub Actions; versões novas vão para o npm
  sem provenance.** Regra do dono desde 13/11/2026: Actions só em repositório da org `7rc` (a conta
  foi travada por cobrança em 09/11 e nada publicava). `release-npm.yml` e `docs.yml` foram
  apagados — desligados, voltavam com um clique. `make release-tag TAG=X.Y.Z` agora publica: confere
  `npm whoami` (sem login, para antes de buildar) e `gh auth status`, acha o commit do merge na
  `main`, roda o guard de ref e a regra do dist-tag **copiados de `origin/main`** (#472, #527) contra
  o `latest` do registry, builda/testa/smoka o commit num worktree descartável
  (`scripts/release-pack.sh`), relê o `latest`, roda `npm publish <tarball> --tag <dist-tag>` com a
  credencial npm local, faz o read-back (30 min), empurra a tag e cria o GitHub Release com
  `gh release create --verify-tag`, anexando o tarball só se o sha512 dele é o `dist.integrity` do
  npm. Rodar de novo retoma uma run que parou no meio. `make docs-deploy` builda a `origin/main` com
  `docs/requirements.txt --require-hashes` num venv descartável, `mkdocs build --strict`, confere as
  duas línguas e empurra esse build para a `gh-pages` (`ghp-import`); medido: `time DRY_RUN=1 make
docs-deploy` → ~13 s, deploy real conferido contra um `origin` bare local. O smoke de bundler +
  Node cru virou `scripts/smoke-bundle.sh` e entrou no `make check`. Provenance exige OIDC de CI e
  não existe localmente: a procedência passa a se conferir pelo GitHub Release (commit da tag +
  tarball com o `dist.integrity` do npm). `BACKPORT_LINES` (#527) deixa de ser variável do
  repositório e vira opção da linha de comando de quem publica. `test/release-workflow.test.ts`
  (81 testes com o `test/ci-policy.test.ts`) roda o fluxo inteiro numa fixture com `origin` bare,
  `npm` e `gh` falsos; sobre a `main` (`2df6e4b`), 46 deles falham
  (`npx vitest run test/release-workflow.test.ts test/ci-policy.test.ts`). **Migração (dono):**
  trocar a fonte do Pages para a branch `gh-pages` depois do primeiro `make docs-deploy`, remover o
  Trusted Publisher e o secret `NPM_TOKEN`, ligar 2FA de publish no npm e desligar Actions no
  repositório — checklist em `docs/release.md`. Consumidor: nada muda.

- **`uploadWithProgress` não entrega mais a resposta de outra origem como resultado, e ganha
  `redirect: "error"` (#570).** Validado no Chrome 150 (Chromium do Playwright MCP) com o
  `uploadWithProgress` empacotado por esbuild a partir de `src/`: página e `url` em
  `127.0.0.1:5470` respondendo `301`/`302`/`303`/`307`/`308` para `localhost:5471`, que ecoa os
  headers com CORS. O XHR seguiu os cinco: o `X-Api-Key` dos `headers` e o `X-CSRF-Token` do SDK
  **chegaram** ao outro host nos cinco, o corpo (2048 B) no `307`/`308`; só o `Authorization` o
  navegador tirou — e a promise **resolvia** com a resposta do outro host. Impedir o envio sem
  perder o progresso não é possível no navegador: o XHR não tem modo `redirect`, e um `fetch` com
  corpo em stream (que daria progresso) falha no Chrome por HTTP/1.1 (`TypeError: Failed to fetch`,
  medido) e não existe no Firefox/Safari. Trocar o padrão para `fetch` como no #568 tiraria o
  progresso, que é o motivo do helper — descartado. Agora: (1) no padrão (`redirect: "follow"`), uma
  resposta cujo `responseURL` está em outra origem que a da `url` rejeita com `TempestApiError`
  `code: "REDIRECT_REFUSED"` (status da resposta) — o outro host não entrega ao app uma URL para
  gravar; (2) `redirect: "error"` manda por `fetch` com `redirect: "manual"`, recusa todo redirect
  com `REDIRECT_REFUSED` antes de sair, e chama `onProgress` uma vez, ao fim. Remedido: no padrão,
  os 5 códigos rejeitam com `REDIRECT_REFUSED` (o header ainda chega lá — limite do XHR, documentado
  em `docs/http.md`); com `redirect: "error"`, **0** requisições ao outro host nos 5. Testes em
  `src/http/upload-with-progress.redirect.test.ts` (9 de 11 falham na `main`;
  `npx vitest run src/http/upload-with-progress.redirect.test.ts`). **Migração:** upload cujo
  servidor redireciona de propósito para outra origem e cuja resposta o app usa passa a rejeitar
  com `REDIRECT_REFUSED` — chame a URL final. Redirect de mesma origem (o `307` de barra final do
  FastAPI) segue funcionando no padrão.

### Corrigido

- **`installPrecache` volta a servir o app offline depois que o navegador reinicia o service worker
  (#572).** O nome do cache e os caminhos pré-cacheados eram variáveis do módulo preenchidas só no
  `install`, que o restart não repete. Reproduzido em `src/sw/cache.restart.test.ts` (o restart é
  `vi.resetModules()` + reimport com a mesma Cache Storage, sem `install`): sobre a `main`
  (`2df6e4b`), `npx vitest run src/sw/cache.restart.test.ts` dá 9 failed | 2 passed; aqui, 11
  passed. O defeito é maior que o da issue: além da navegação offline ("offline and no cached app
  shell") e dos assets indo para a rede, um `activate` numa execução sem `install` — worker em espera
  ativado depois de um restart — apagava **todos** os `tempest-precache-*`, inclusive o da versão que
  estava ativando, e um caminho pré-cacheado que uma rota de `installRuntimeCache` também atendia
  disparava um segundo `respondWith` (`InvalidStateError`) já na execução que instalou.
  Medido no Chrome 150 (Playwright, `ServiceWorker.stopAllWorkers` pelo CDP)
  com um `sw.js` de `installPrecache()` empacotado por esbuild a partir de `src/sw/cache.ts`, servido
  por `http.server` e com o servidor derrubado para simular offline: antes do stop a navegação
  offline abre o shell nas duas versões; depois do stop, a da `main` falha com `net::ERR_FAILED` (e
  deixa um cache de nome `""` criado pelo `caches.open("")`), a deste branch abre o shell com o
  `app.js` pré-cacheado. Agora o `install` e o `activate` gravam, numa entrada
  `/__tempest-precache-state__` dentro do cache versionado, quando aquela versão foi instalada e
  ativada; o worker reiniciado lê de volta a versão ativa e os caminhos dela da Cache Storage, o
  `activate` só apaga versões antigas quando sabe qual está ativando, e o precache ignora o evento
  que uma rota de runtime já respondeu. Na primeira requisição depois do restart, enquanto os
  caminhos ainda estão sendo lidos, um `GET` da mesma origem fora do precache vai para a rede por
  `fetch(request)` dentro do worker. **Migração:** nenhuma; o primeiro `activate` com esta versão
  apaga os precaches gravados pela 0.82.0, como já fazia na troca de versão. As rotas de
  `installRuntimeCache` não têm o problema: chegam por argumento no topo do `sw.js` e são refeitas a
  cada avaliação.
  Tamanho (`npm run build && npx size-limit --json`, `src/sw/cache.ts` da `main` contra o deste
  branch): barrel ESM inteiro 151 902 → 152 470 B (+568 B, budget 152 → 152,5 kB), barrel CJS
  inteiro 181 410 → 181 894 B (+484 B, budget 181,5 → 181,9 kB); nenhuma fatia importada mudou.

- **`tempest gen api`: o guard de `__proto__` do #533 era contornado por propriedade com nome de
  palavra-chave (#562).** O `checkSchema` lia o mapa `properties` como se fosse um schema e pulava as
  chaves `pattern` e `default` também ali. Medido sobre a `main` (`ca630df`), com uma propriedade de
  nome N contendo, em quatro specs, um `__proto__` obrigatório, um `default` com `__proto__`, um
  `pattern` inválido (`"("`) e um `pattern` com quantificador aninhado: `pattern` passava nos quatro
  (o Zod gerado aceitava `{pattern: {}}` sem validar o campo), `default` passava nos dois de regex e
  só pegava os de `__proto__` por acaso, com caminho e mensagem errados (`at properties`, "the default
  value"), e `$ref` derrubava o gerador com `ref.lastIndexOf is not a function` (`collectRefs` lia o
  schema da propriedade como referência). As outras 12 palavras-chave testadas (`enum`, `items`,
  `properties`, `additionalProperties`, `allOf`, `anyOf`, `oneOf`, `required`, `type`, `example`,
  `not`, `const`) já eram conferidas. Agora as entradas de `properties`, `patternProperties`,
  `dependentSchemas`, `$defs` e `definitions` são sempre percorridas como schema, e só `$ref` string
  é referência: os 15 nomes dão o mesmo resultado que um nome comum (`x`) nas quatro specs, e uma propriedade chamada `$ref`
  gera normalmente. Método: script em scratchpad sobre `generate()` + 49 testes novos em
  `bin/lib/openapi/generate.hostile.test.mjs` (13 falham na `main`;
  `npx vitest run bin/lib/openapi/generate.hostile.test.mjs`). Spec que já gerava continua gerando
  igual; passa a falhar só o que escondia um destes defeitos — o contrato já anunciado no #533.

- **`createResumableUpload` não entra mais em loop quando o `PATCH` confirma sem avançar o
  `Upload-Offset` (#569).** Reproduzido em `src/http/resumable-upload.offset.test.ts` com um
  servidor fake que responde `204` (ou `200`) ecoando o offset enviado: na `main` o loop não termina
  sozinho — o teste o para por um contador de 60 requisições — com `retries: 0` e com o padrão;
  6 de 7 testes falham na `main` (o sétimo é o controle de escrita parcial que avança). A causa: o
  loop aceitava a resposta como sucesso, e cada volta do `while` ganhava um orçamento de `retry` novo
  que nunca era gasto. O tus 1.0.0 manda o offset novo ser "a soma do offset antes do `PATCH` e dos
  bytes recebidos"; o `tus-js-client` também não confere, mas só recarrega o contador de
  retentativa quando o offset anda. Agora offset igual ou menor que o enviado vira `TempestApiError`
  com `code: "UPLOAD_OFFSET_STALLED"` (status da resposta), contado como falha do chunk: a próxima
  tentativa relê o offset com `HEAD` (o servidor pode ter gravado e só respondido mal) e o upload
  rejeita quando o `retries` acaba — `retries: 0` manda 1 `PATCH`, o padrão 5. Recusar sem
  retentativa foi descartado por perder esse caso. `Upload-Offset` ausente continua tolerado (assume
  o fim do chunk). **Migração:** nenhuma para servidor tus conforme.

### Budgets

- **#569 e #570** (`npm run build && npx size-limit --json`, `src/http/resumable-upload.ts` e
  `src/http/upload-with-progress.ts` da `origin/main` em `2df6e4b` contra os deste branch): fatia
  `http client` 5040 → 5349 B (+309 B, o caminho `fetch` do `redirect: "error"`; teto 5,06 → 5,4 KB),
  `resumable upload` 4948 → 5046 B (+98 B; teto 5 → 5,1 KB), e, remedido sobre a `main` já com #575 e
  #576, barril ESM 152 470 → 152 588 B (teto 152,5 → 152,6 KB) e CJS 181 894 → 181 937 B (teto 181,9 →
  182 KB).

## [0.82.0] — 2026-11-02

### Breaking

- **`createApiClient` não segue redirect numa requisição que leva os `headers` fixos do cliente
  (#554).** A issue dizia que o Chrome leva o `Authorization` num redirect para outra origem; medido
  no Chrome 150 (Chromium do Playwright e Google Chrome estável), com `fetch` e XHR, em
  `301`/`302`/`303`/`307`/`308` de `127.0.0.1:5301` para `localhost:5302`, o header **não chega** —
  o caniuse/MDN (`version_added: false`) está velho. O vazamento real era outro: o navegador só tira o
  `Authorization`, e um `X-Api-Key` nos `headers` fixos (credencial desde o #530) chegava ao outro
  host nos mesmos redirects. Agora uma requisição dentro do escopo com `headers` fixos sai com
  `redirect: "manual"`, e um redirect como resposta vira `TempestApiError` com
  `code: "REDIRECT_REFUSED"` (fora da política de retry). Seguir à mão o de mesma origem foi medido e
  descartado: o `redirect: "manual"` do navegador devolve `opaqueredirect`, status `0`, `Location`
  `null`. Medição: servidores `http.server` em duas origens + `fetch`/XHR no Playwright MCP; teste em
  `src/http/api-client.redirect.test.ts` (8 casos falham na `main`). **Migração:** quem tem
  `headers` no `createApiClient` e depende do `307` de barra final do FastAPI (medido: `Location`
  absoluto na mesma origem, `http://api.local:8000/items/`) chama a URL final (`/items/`) ou passa
  `redirect: "follow"` na chamada. Cliente só com `getToken` não muda. `X-CSRF-Token` e o XHR dos
  uploads continuam seguindo o redirect — o porquê está em `docs/http.md`.
  Tamanho (`npm run build && npx size-limit --json`, contra a `origin/main` em `cfb92c2`): fatia
  `http client` 4896 → 5040 B, `typical app` 12426 → 12581 B, e, remedido sobre a `main` já com
  #559, barril ESM 151 687 → 151 948 B e CJS 181 051 → 181 139 B; tetos subidos para 5,06 KB, 12,6 kB,
  152 KB e 181,2 KB.

- **`tempest gen api` recusa spec que gerava código enganoso, e `create-tempest-app <nome>` recusa
  destino que é symlink (#533).** Passam a falhar, antes da primeira escrita: path key que não
  começa com `/` (`https://outro.example/x`) ou que tem segmento `.`/`..` (inclusive `%2e` e `\`);
  propriedade chamada `__proto__`; chave `__proto__` dentro de `default`; e, no scaffold,
  `create-tempest-app my-app` com `my-app` sendo link simbólico. **Migração:** nenhuma para spec
  válido — o OpenAPI exige path relativo começando com `/`. Se o seu falhar, corrija o path no
  backend (a origem vai no `baseURL` do `createApiClient`) ou renomeie a propriedade
  (`alias` no Pydantic); no scaffold, passe o caminho real da pasta em vez do link.

- **`createTempestAuth`: a troca de conta no modo corpo revoga a sessão substituída, e um novo
  login da mesma conta em outra aba conta como troca.** Ver Segurança (#544 e notas da run-7). Com
  `logoutPath` e sem `withCredentials`, um `login()` que substitui uma sessão viva manda
  `POST logoutPath` com o refresh token dela (e o access token dela no bearer) — antes, nada; o
  token ficava resgatável até expirar. E como a continuidade entre abas passou a ser a linhagem do
  login, não o usuário, um `login()` da **mesma** conta numa aba agora encerra a sessão nas outras
  com `onSessionEnd({ reason: "switch", elsewhere: true })` — antes era adotado como renovação, sem
  hook. **Migração:** se a sua rota de `logoutPath` revoga **todas** as sessões do usuário (e não
  só a família do token recebido, como o tempest-fastapi-sdk), um re-login da mesma conta no modo
  corpo derruba a sessão nova — restrinja a rota ao token recebido. Hook que não pode rodar num
  re-login da mesma conta compara `session.user` com o usuário novo.

- **`installRuntimeCache` deixa passar direto o `fetch` CORS com `credentials: "include"` (#531).**
  O worker não enxerga `Cookie`, então um `GET` de API com sessão por cookie que casava uma rota
  era gravado por URL e servido offline para a próxima conta do navegador. O que ele enxerga é o
  `fetch` que pede cookie explicitamente — `mode: "cors"` + `credentials: "include"`, exatamente o
  que o `ApiClient` manda com `withCredentials`, inclusive na própria origem —, e agora essa
  requisição é tratada como credenciada: passa direto para a rede, como a que leva
  `Authorization`. A sugestão da issue de bloquear todo `credentials: "include"` foi medida e
  recusada: `<img>`, `<audio>` e `<video>` mandam `include` em modo `no-cors`, então ela desligaria o
  cache de mídia; o teste existente que fixava isso foi reescrito para o `no-cors` real, e não
  apagado. `fetch` simples na mesma origem (`credentials: "same-origin"`) continua invisível — a
  doc diz o que cobre esse caso. Reproduzido antes da correção em `src/sw/cache.test.ts`
  (`npx vitest run src/sw/cache.test.ts`: o `GET /api/me` com `include` era servido pela rota).
  **Migração:** rota que **quer** cachear a API por cookie liga `cacheAuthenticated: true` — a
  entrada fica por URL (não há header para o `Vary`), então chame `clearSessionData()` no logout.

- **`href` de navegação passa pela lista do `safeLinkUrl` (#534).** `Button`, `Breadcrumbs`,
  `NavigationMenu`, `Sidebar`, os `links` dos presets do `AuthForm` e o `back` do `AuthPage`
  escreviam o `href` como vinha. Medido com `npx vitest run src/components/link-href-vetting.test.tsx`
  sobre as fontes da `main` em `b054c16`: 25 dos 28 casos de componente falhavam (os 3 restantes fixam o caminho seguro) — `javascript:`,
  `JaVaScRiPt:`, `java\tscript:` e `" javascript:"` chegavam ao DOM nos seis componentes (no React
  19 como o stub `javascript:throw…`, no React 18 — dentro do peer range — como vieram, clicáveis).
  Agora só `http:`, `https:`, `mailto:`, `tel:`, `sms:` e URL relativa viram link, e a URL sai
  **como foi passada** (um caminho com espaço continua com espaço). Fora da lista: `Button` vira o
  link inerte `aria-disabled` do caso desabilitado; item de `Sidebar`/`NavigationMenu` vira
  `<button>`; item de `Breadcrumbs` vira texto (ou continua clicável pelo `onClick`); link do
  `AuthForm` some, como rota não passada; `back` do `AuthPage` cai no `onClick` ou some.
  **Migração:** link para esquema próprio (`whatsapp:`, `intent:`, deep link de app) no `Button` vai
  pelo `ButtonSlot` com o seu `<a>`; num item de menu, use `onSelect`/`onChange` e navegue no
  handler.
- **Clique em notificação só abre página da própria origem por padrão (#534).** Duas mudanças no
  `tempest-react-sdk/sw`: o `installPushHandler` espalha `payload.data` **antes** de gravar `url` e
  `actionUrls` — até a 0.81.0 era depois, e `data.url` sobrescrevia o destino declarado — e o
  resolver padrão do `installNotificationClickHandler` troca por `"/"` toda URL de outra origem ou
  com esquema que não seja `http(s)` (`//host`, `javascript:`, `data:`). Um `resolveUrl` próprio
  continua podendo abrir outra origem `http(s)`; esquema diferente disso vira `"/"` nele também.
  Medido com `npx vitest run src/sw/create-push-handler.test.ts` sobre a `main`: 9 dos 10 casos novos
  falhavam (o primeiro gravava `url: "https://evil.test/phish"`). **Migração:** quem punha o
  destino em `data.url` passa a mandá-lo no `url` de topo; app cujo clique abre outra origem passa
  um `resolveUrl` que decida qual.
- **`getList` do data provider: `pagination` e `sort` ganham de filtro com o mesmo nome (#534).**
  Os `filters` eram copiados depois, então `filters: { page: 1 }` vindo do estado de filtros de uma
  tabela prendia toda requisição na página 1. Agora entram antes. Sem `pagination`/`sort`, o filtro
  continua indo como veio. **Migração:** quem usava um filtro para forçar `page`/`size` passa o
  valor em `pagination`.

- **`uploadWithProgress` não manda mais o bearer para outra origem sem `credentialOrigin` (#530).**
  Sem `credentialOrigin`, o escopo do `Authorization` passa a ser a origem da página
  (`location.origin`) — o mesmo que o `csrf` já tinha. Até a 0.81.0 o token ia para qualquer `url`.
  **Migração:** upload para uma API em outra origem declara
  `uploadWithProgress({ url, getToken, credentialOrigin: import.meta.env.VITE_API_URL })`
  (e `trustedOrigins` para um storage que precisa do token). URL relativa ou da mesma origem não
  muda.
- **`headers` fixos do `createApiClient` e do `createResumableUpload` seguem o escopo da
  credencial (#530).** Um `X-Api-Key` em `createApiClient({ headers })` ia para toda URL absoluta
  de outra origem, e em `createResumableUpload({ headers })` para um `Location` em outro host.
  Agora vão só para a origem da `baseURL`/`endpoint` e as `trustedOrigins`; os headers do tus e os
  `headers` passados numa chamada específica continuam saindo. **Migração:** segundo host que
  precisa desses headers entra em `trustedOrigins`.
- **Registro de upload resumível sem `getPrincipal` fica preso ao token (#528).** Com `getToken` e
  sem `getPrincipal`, o registro é carimbado com uma impressão digital de mão única do token
  (`owner: "t:…"`) e o de outro token — ou sem carimbo — é apagado em vez de retomado. Até a 0.81.0
  o registro de A era adotado por B: `HEAD`/`PATCH` com o token de B na URL de A e a
  `Idempotency-Key` de A reaproveitada; o teste que afirmava isso ("keeps resuming any record
  without getPrincipal, as before 0.78.0") foi invertido. O carimbo é refeito a cada gravação e o
  próprio handle continua depois de um refresh, mas um reload após um refresh sem chunk gravado
  recomeça do zero, e registros gravados antes desta versão (sem carimbo) recomeçam uma vez.
  **Migração:** passe `getPrincipal` para retomar através de refresh do token; sessão por cookie
  (sem `getToken`) continua sem dono e precisa de `getPrincipal` para essa proteção.

- **Stream SSE por ticket e upload resumível se amarram sozinhos à sessão do `createTempestAuth`
  (#555, #522, #528).** O `sessionKey` do #550 era opt-in: app que não passava continuava recebendo
  os eventos de A depois de trocar para B na mesma aba. Agora o `api` e o `getToken` que o
  `createTempestAuth` devolve carregam a sessão do preset (num `WeakMap` interno — nada muda no
  tipo `ApiClient`), e quem os recebe a lê sozinho. A chave é a **linhagem** do #549
  (`auth.sessionKey()`): muda no `login()` (mesmo da mesma conta), no login/logout de outra aba e no
  fim da sessão, e **não** muda na rotação do token. `useTicketEventStream({ client: auth.api })`
  sem `sessionKey`: a troca fecha o stream de A, zera `lastMessage` e pede ticket para B; a
  rotação não reabre; deslogado o stream fica `idle` sem pedir ticket. `createTicketEventStream`
  com o mesmo cliente fecha o stream **na hora** da troca (não só no próximo frame), fica fechado
  deslogado e para de seguir no `close()`. `createResumableUpload({ getToken: auth.getToken })`
  usa a sessão como `getPrincipal`: o reload depois de uma rotação retoma, e a troca de conta com o
  upload rodando rejeita com `ResumableUploadSupersededError("principal")`. Medido na `main` em
  `cfb92c2` com `npx vitest run src/sse/session-auth.test.tsx` (12 dos 15 casos falhavam; o de troca
  falhava com o stream de A ainda sendo o único `EventSource`, aberto; o de rotação só falhava por
  chamar `auth.sessionKey()`, que não existia — a rotação nunca reabriu, e o teste fixa que continue
  assim; os 3 que passavam fixam o que não muda: cliente próprio, `sessionKey` explícito e `close()`) e
  `npx vitest run src/http/resumable-upload.session.test.ts` (2 de 4 falhavam: com um `login()` de B
  entre o 1º e o 2º `PATCH`, o upload **terminava**, os dois `PATCH` seguintes levando
  `Bearer B-tok-1` para a URL do upload de A; e o reload depois de um refresh recomeçava com `POST`).
  De quebra, `createEventStream` com `url` função não chama mais a função quando o stream foi
  fechado no mesmo tick em que nasceu — antes o ticket era pedido e descartado.
  **Migração:** nada para quem passa `sessionKey` (ele sempre ganha) ou usa cliente próprio. Com
  `client: auth.api`, um stream montado deslogado passa a ficar `idle` em vez de ir a `"error"` com
  o `401` do ticket. Com `getToken: auth.getToken`, um upload que precisa sobreviver a uma troca de
  conta — não deveria — passa a rejeitar; e um novo `login()` na mesma conta recomeça o upload
  (já recomeçava pelo token novo): para retomar através de logins passe `getPrincipal` com o id do
  usuário. Um wrapper `() => auth.getToken()` continua amarrado ao token, como antes — e continua
  **sem** perceber a troca no meio do run. Sessão só por cookie fora do `createTempestAuth` (sem
  `getToken`) continua sem dono: o SDK não tem de onde ler quem está logado, e `getPrincipal`
  segue sendo a única amarra (#528 fica aberta por isso).

### Segurança

- **Release: o guard não confia mais no commit taggeado nem numa branch `release-*` recém-criada
  (#527, #472).** Medido em fixture git na `b054c16` (sem rede), com
  `npx vitest run test/release-workflow.test.ts`: uma `release-0.79` nova com um commit não
  revisado e a tag `v0.79.50` (`latest` em 0.80.0) passava com código 0 e `dist_tag=release-0.79`,
  e um commit que reescrevia o próprio `check-release-ref.sh` passava com `dist_tag=latest`, porque
  o workflow rodava a cópia do commit da tag. A parte de código da #472 já estava resolvida (tag
  fora da `main` e backport para `latest` saem com código 1 desde a 0.79.0). Agora o job `build`
  roda o guard e o `release-dist-tag.sh` **copiados de `origin/main`**, e backport só passa para
  linha aberta na variável de repositório `RELEASE_BACKPORT_LINES`. Os 8 testes novos ou
  reescritos falhavam contra a `main`. **Limite, escrito em `docs/release.md`:** num tag push o
  `release-npm.yml` vem do commit da tag, então o guard barra engano, não um ator que empurra tag;
  a fronteira é o environment `npm-release` com revisor e o Trusted Publisher amarrado a ele —
  lidos em 01/11/2026 com `gh api`, **desligados**, e o checklist do dono diz o que ligar.
  **Migração (mantenedor):** para publicar um backport, ponha `release-<maj>.<min>` em
  `RELEASE_BACKPORT_LINES` (_Settings → Secrets and variables → Actions → Variables_) antes da tag.
- **Workflows e publish com menos privilégio e código fixado (#532).** O `docs.yml` dava
  `pages: write` e `id-token: write` ao workflow inteiro, alcançando o job que roda
  `pip install` sem pin e os plugins do mkdocs; agora começa de `permissions: {}`, o `build` só tem
  `contents: read` e o `deploy` leva Pages e OIDC. Suas cinco actions saem de tag mutável para SHA
  (as mesmas versões que as tags resolviam, mais `checkout`/`setup-node` iguais aos do
  `release-npm.yml`), com `persist-credentials: false`. O `docs/requirements.txt` vira 30 pacotes
  com hash (`uv pip compile --generate-hashes`, cooldown de 14 dias) e é instalado com
  `--require-hashes` — instalado e conferido com `mkdocs build --strict` no Python 3.12. O job
  `publish` baixa o npm 12.2.0 por URL, confere o `sha512` fixado e instala `--offline` (simulado
  localmente: hash certo instala 12.2.0, hash errado sai 1 antes de instalar). O
  `make publish` **recusa**: publicava da máquina com token de vida longa, sem guard, smoke,
  provenance nem Release. Guardas em `test/ci-policy.test.ts` (6 testes que falhavam contra a
  `main`). **Migração (mantenedor):** não há publish local; publique por `make release` +
  `make release-tag`, e revogue o secret `NPM_TOKEN` legado (item 5 do checklist).

- **Hardening do `create-tempest-app` e do `tempest gen api` contra spec hostil (#533).** Medido na
  `main` antes da correção, com um spec montado para isso (os testes novos em
  `bin/lib/openapi/generate.hostile.test.mjs`, `bin/tempest-gen.test.mjs` e
  `bin/create-tempest-app.e2e.test.mjs` — 17 falhavam, `npx vitest run bin/`):
  - a tag `"a\u001b]0;PWNED\u0007"` era impressa crua depois de `✓ Generated` — escape OSC que
    troca o título do terminal; OSC 8 imprimia link com alvo escondido. O `JSON.stringify` das
    mensagens de erro escapa C0 mas deixa C1 (`\u009b`, CSI de 8 bits) cru. Agora tags, avisos e
    erros passam por `terminalText`, que remove C0/C1 (menos tab e LF), e o comentário gerado
    também perde esses caracteres. A dica de uso no fim imprimia `@/api/<tag crua>` — errada para
    `"Items API"` (a pasta é `items-api`, a classe `ItemsApiService`); agora usa a pasta e a
    classe geradas.
  - a path key `https://other.example/x` virava `this.api.get("https://other.example/x")`, que o
    `buildApiUrl` repassa intacta: o bearer era retido pelo `isTrustedCredentialTarget`, mas body
    e cookies (com `credentials: "include"`) iam junto. `/../y` virava `get("/../y")`. Recusados.
  - `properties: { "__proto__": … }` virava `z.object({ "__proto__": z.string() })`, cujo shape
    ficava sem o campo (`Object.keys(shape)` = `["x"]`), e um `required` aceitava `{}`. Escrever
    como chave computada não resolve: o Zod 4.6.7 descarta `__proto__` mesmo assim (aceitou `5`
    para um `z.string()` obrigatório). Recusado.
  - `pattern: "^(a+)+$"` virava `new RegExp(...)` sem aviso; no V8 ele leva 873 ms em 28
    caracteres e dobra a cada um (`/^(a+)+$/.test("a".repeat(28) + "!")`, Node 24.15). Agora o
    gerador marca quantificador aninhado com aviso `!` e gera normalmente — é heurística, não
    prova, então não reprova a geração.
  - o scaffold com `my-app -> ../outro` (link para pasta vazia) escrevia o template no alvo do
    link. Recusado, como o modo merge já fazia com symlink no destino.
  - A janela check-then-write (TOCTOU) entre a checagem de contenção e a escrita continua: o Node
    não tem walk `openat`/`O_NOFOLLOW`, e o processo que ganharia a corrida já escreve no projeto
    do usuário. Fica documentada como risco aceito no `create-tempest-app.mjs` e no
    `bin/lib/fs/contain.mjs`.

- **Aba sem usuário carregado adotava o token de outra conta que entrou durante o `/me` (#544).**
  Reproduzido antes da correção em `src/auth/create-tempest-auth.lineage.test.ts`, com
  `npx vitest run src/auth/create-tempest-auth.lineage.test.ts` (6 dos 11 casos falhavam em
  `b054c16`): a aba 1 terminava com `{ user: A, token: "B-tok-1" }` no store e no `localStorage`, e
  `GET /api/orders` respondia `acting_as: "B"`. A issue acertou a causa (`null === null` no
  `followSharedSession`), mas o defeito era maior: **sem** o evento `storage` ter chegado, o `/me` da
  aba 1 gravava `{ user: A, token: "A-tok-1" }` ao lado do refresh token `B-ref-1`, e a aba de **B**,
  ao seguir essa gravação, passava a mostrar A com o refresh token de B. Agora o `login()` cria uma
  **linhagem de sessão** (`<storeName>-lineage`), mantida em toda renovação e limpa no fim da
  sessão, e é ela — não o usuário — que decide se a sessão guardada continua a da aba. O
  `fetchUser` segue o storage compartilhado antes de gravar o perfil e o descarta se a sessão mudou
  de linhagem. A amarração ao token sugerida na issue **não** foi feita: uma renovação da mesma
  sessão em outra aba durante o `/me` muda o token e faria um login bem-sucedido rejeitar — o teste
  "adopts a rotation made by another tab before its own user loaded" fixa isso. Exigir
  `user !== null` também não: transformaria toda renovação sem modelo de usuário em troca de conta.
  Sessão gravada antes da linhagem existir segue a regra antiga até o próximo login. Os 16 testes de
  `create-tempest-auth.cross-tab.test.ts` continuam verdes sem alteração.
- **Duas abas resgatavam o mesmo refresh token ao mesmo tempo** (nota da run-7). Com backend que
  detecta reuso — o tempest-fastapi-sdk detecta —, o segundo resgate revoga a família e derruba a
  sessão em todas as abas; o gatilho comum é o navegador reabrindo várias abas, cada uma chamando
  `refresh()` no boot. Medido em `src/auth/create-tempest-auth.refresh-lock.test.ts` (o primeiro
  caso é a linha de base, sem a API): dois presets apresentaram `ref-1`, a família foi revogada e
  nenhum refresh token ficou vivo. Agora, com `storage: "local"`, o resgate roda sob um Web Lock da
  origem (`navigator.locks`), e a aba que esperou adota o token que a outra trouxe: um resgate só.
  Fail-open: sem a API, com erro ao adquirir ou depois de 10 s esperando, resgata sem o lock, como
  antes.
- **A troca de conta não revogava o refresh token da sessão substituída** (nota da run-7). Ver
  Breaking. No modo cookie continua sem revogar: o cookie no navegador já é o da conta nova.
- **`withCredentials` sem `logoutPath` avisa em build de dev** (item de `src/auth` da #531). Medido
  com o `cookieBackend` de `create-tempest-auth.cookie.test.ts`: login, `logout()`, preset novo e
  `refresh()` restauram `A-tok-cookie-1` — o `logout()` não alcança o cookie HttpOnly. **Aviso, não
  exigência:** exigir `logoutPath` quebraria app cujo backend não revoga (refresh token stateless,
  sem rota) sem fechar nada para ele, e recusar o `refresh()` do boot depois do logout quebraria o
  login que grava o cookie fora do `login()` (callback de OAuth). Uma vez por `storeName`.
- **Tamanho:** os tetos do barrel inteiro sobem — ESM 150,1 → 150,4 kB (150 003 → 150 376 B br, sobre a `main` já
  com #548) e CJS 179,4 → 179,6 kB (179 282 → 179 534 B), medido com `npm run build && npx size-limit --json`
  contra `origin/main` (`b054c16`). Nenhuma fatia mudou.

- **Stream SSE por ticket continuava entregando os eventos do usuário anterior depois de uma troca
  de conta na mesma aba (#522).** Um stream aberto por `useTicketEventStream` sob o usuário A ficava
  aberto e entregava os eventos de A ao `onMessage` (e ao `lastMessage`) depois que a aba passava
  para o usuário B, se `enabled` não passasse por `false` no meio: as deps do efeito eram só
  `[url, enabled]`. A dúvida da issue sobre o backend foi resolvida lendo o `tempest-fastapi-sdk`
  (`origin/main` em `31002afa`): o `make_sse_router` confere o ticket **só na abertura**, o
  `SSEBroker` só desregistra o stream quando o cliente desconecta, e nem o logout nem o
  `revoke_user_sessions`/`revoke_refresh_token` tocam o broker — o servidor nunca derruba um stream
  aberto, então quem fecha é o cliente. Nova opção **`sessionKey`**: no `useEventStream` e no
  `useTicketEventStream` é um valor primitivo (o id do usuário) que entra nas deps — a troca fecha o
  stream, zera `lastMessage` e pede ticket novo; no `createEventStream` e no
  `createTicketEventStream` é uma função lida a cada conexão, quando a URL resolve e antes de cada
  frame — frame que chega com a chave trocada é descartado e o stream reconecta para a sessão atual,
  e uma URL (ticket) resolvida enquanto a chave mudava é descartada. Novo tipo exportado
  `SessionKey`. Reproduzido antes da correção em `src/sse/session-key.test.tsx` (9 dos 12 casos
  falhavam; os 3 restantes fixam que nada muda com a chave estável), com
  `npx vitest run src/sse/session-key.test.tsx`. Opt-in, sem default automático: o epoch de sessão
  do `createTempestAuth` não é público (`TempestAuth`/`ApiClient` não o expõem), então o hook não
  tem de onde ler a sessão sozinho. **Migração:** nenhuma obrigatória; app com login passa
  `sessionKey: user?.id ?? null` ao hook do stream. De carona, o `createEventStream` passa a ignorar
  frame de um `EventSource` que já não é o atual (fechado por `close()` ou trocado numa reconexão):
  sem isso, a conferência de sessão reabriria um controller já fechado. No browser um `EventSource`
  fechado não dispara, então só muda para quem simula a fonte em teste; o teste
  `drops messages that arrive after close`, que pelo nome já devia descartar mas afirmava uma
  entrega, foi invertido. **Tamanho:** sobre a `main` já com #549, o barrel ESM fica dentro do teto (150 376 → 150 327 B br, ruído
  do brotli) e o CJS sobe 179 534 → 179 659 B (+125, teto 179,6 → 179,7 kB), medido com
  `npm run build && npx size-limit --json` na `main` e nesta branch atualizada; nenhuma fatia por
  import mudou.

- **Estado local amarrado ao dono da sessão (#531).** Três filas e um snapshot sobreviviam à
  troca de conta quando o app não limpava no logout (token vencido, crash, aba fechada logada).
  Cada um ganha `getPrincipal` opcional — o mesmo contrato do `createAppErrorReporter`: id estável e
  não secreto, lido de forma síncrona, guardado só como impressão de 64 bits (`p:<16 hex>`), e
  getter que lança ou devolve `Promise` lê como "ninguém". Sem a opção, nada muda.
  - **`persistQueryClientOffline`**: cada gravação carimba o snapshot; `restore()` só hidrata o do
    **mesmo** dono. O de outra pessoa é ignorado, não apagado (app com cookie que só conhece o
    usuário depois do `/me` não perde o próprio cache), e a próxima gravação o substitui.
  - **`createOfflineSync`**: `OutboxEntry.owner` carimbado no `enqueue`; no flush, entrada do mesmo
    dono sai, entrada de alguém com ninguém logado fica (`summary.held`) e entrada de outra pessoa
    é apagada sem envio (`summary.dropped`). Entrada sem carimbo (de antes da opção) sai como antes.
    A cerca de sessão do #525 cobria só quem chamava `clearOutbox()`.
  - **`createWebSocket` / `useWebSocket`**: payload bufferizado por `queueWhileClosed` leva o dono, e
    no `open` seguinte só sai o do mesmo dono. Socket por cookie reabre o handshake como quem
    estiver logado na reconexão, então o frame de A saía com o cookie de B se o app não fechasse o
    socket no logout.
  - **`provideBackgroundSyncCredentials` sem `getPrincipal`** avisa em build de desenvolvimento: as
    entradas ficam "sem dono" e saem com a sessão de quem responder. A outra sugestão da issue —
    tratar entrada credenciada sem dono como "desconhecida" — foi descartada por não mudar nada: o
    "desconhecido" é reenviado justamente quando nenhuma aba reporta principal, que é a página sem
    `getPrincipal`.

  Reproduzido antes da correção: 13 casos falhavam em `src/query/offline-persistence.owner.test.ts`,
  `src/offline/create-offline-sync.owner.test.ts`, `src/ws/create-web-socket.owner.test.ts` e
  `src/sw/background-sync.unbound.test.ts` (`npx vitest run <arquivo>`); o primeiro de cada um
  hidratava, entregava ou enviava o dado de A na sessão de B.

- **`template-pwa` limpa o dispositivo quando a conta sai (#531).** O `src/sw.ts` do scaffold
  mandava chamar `clearSessionData()` no logout, e nenhum caminho do scaffold chamava. O
  `src/pwa.tsx` agora observa o auth store: quando a conta logada some — botão Sair, `401` no
  `onUnauthorized` ou outra conta entrando por cima —, ele chama `clearSessionData()` e cancela a
  inscrição de push no navegador, para o próximo usuário do aparelho não receber as notificações
  do anterior. Refresh de token mantém o usuário e não limpa nada. Guard em
  `test/scaffold-template.test.ts`. O `template/` sem PWA não tem service worker, então não há
  cache de runtime nem fila para limpar.

- **Escopo da credencial fecha por padrão (#530).** Medido em `b054c16` com
  `npx vitest run src/http/credential-scope.hardening.test.ts src/http/resumable-upload.test.ts src/oauth/GoogleSignIn.test.tsx`:
  15 casos falhavam em `b054c16` (8 + 6 + 1).
  - `isTrustedCredentialTarget` devolvia `true` para alvo que não parseia (`"http://[bad"`) e para
    origem opaca (`data:`); agora `false`. Alvo relativo fora de qualquer contexto continua
    permitido.
  - O alvo é resolvido contra o `document.baseURI` (para onde o XHR/`fetch` mandam) e a referência
    contra o endereço da página: um `<base href>` injetado não faz mais um par `url`/
    `credentialOrigin` relativo comparar igual enquanto a requisição vai para o host do `<base>`.
  - Um `401` de origem fora do escopo é lançado sem `refresh()` nem `onUnauthorized()` (antes:
    `refresh` 1 vez, `onUnauthorized` 1 vez para `https://evil.test`).
  - `createResumableUpload` resolve um `Location` relativo contra o `endpoint` (RFC 9110), não
    contra a página: `Location: /files/abc` de `https://tus.acme.com/files/` ia para a origem do
    app.
  - **Tamanho** (`npm run build && npx size-limit --json`, `b054c16` → esta mudança, B brotli):
    fatia http client 4778 → 4896 (+118), resumable upload 4458 → 4607 (+149), app típico
    12 158 → 12 308 (+150) na mesma base; remedido sobre a `main` já com #552: typical app
    12 303 → 12 426 (+123), barrel ESM 151 071 → 151 314 (+243), CJS 180 205 → 180 801 (+596).
    Tetos: http client 4,91 kB, resumable upload 4,65 kB, typical app 12,35 → 12,45 kB, barrel ESM
    151,1 → 151,4 kB, CJS 180,3 → 180,9 kB.

### Adicionado

- **`auth.sessionKey()` no `createTempestAuth` (#555).** A sessão como chave: a linhagem do login
  enquanto há alguém logado, `null` quando não há — muda no `login()`, não muda na rotação. É o que o
  SSE e o upload resumível leem do `auth.api`/`auth.getToken`; para outro recurso por sessão, passe
  como `sessionKey`/`getPrincipal`. Sessão sem linhagem (gravada antes do #549, ou restaurada do
  cookie sem `login()` neste storage) responde a constante `"unlineaged"`.

- **Aviso em desenvolvimento quando um `gap` numérico parece pixel (#536).** `Stack`, `Grid`,
  `Form`, `FormSection`, `FormRow` e `FormActions` leem `gap` numérico como passo da escala de 4px
  — `gap={24}` virava um buraco de 96px sem erro nem aviso. Agora, em build de desenvolvimento
  (`isDevBuild()`), um número acima de `12` (48px) loga **uma vez por valor**
  `<Stack gap={24}> renders a 96px gap: numeric gap counts 4px steps, not pixels. For 24px use gap={6}. For 96px on purpose, pass gap="96px".`
  O limite saiu da medição, não da issue (que sugeria `> 16`, deixando passar o `gap={16}` → 64px,
  o gap em pixel mais comum): as classes `tempest-gap-*` param em `12`, nenhuma folha do SDK usa
  `gap` acima de `--tempest-space-12`, e os 125 `gap` numéricos literais de `src/`, `docs/`,
  `examples/gallery/src`, `template/` e `template-pwa/` vão até `8`
  (`grep -rhoE "gap=\{[^}]*\}+" src examples/gallery/src docs template template-pwa`). String nunca
  avisa — é a saída para quem quer mesmo 96px (`gap="96px"`, `gap="var(--tempest-space-24)"`) — e
  produção fica em silêncio. Nada muda no valor renderizado. Teste:
  `npx vitest run src/components/Layout/gap.test.tsx` (10 dos 13 casos falhavam na `main`; os 3 que
  passavam são os de silêncio). A opção de tipar a escala (`gap?: SpaceToken | string`) ficou de
  fora: é breaking, e fica para uma major.

- **`acceptPeer` no `createPeerMesh` (#534).** A mesh responde qualquer oferta que chega no
  `accept` — é o fluxo documentado, o lado que responde conhece o par pela oferta —, o que deixa a
  publicação de microfone e câmera dependendo só do servidor de sinalização. `acceptPeer(peerId)`
  devolvendo `false` recusa a oferta de par sem link: não abre conexão, não responde e chama
  `onNotice("offer_refused")`. Par adicionado com `addPeer` não é consultado. Sem a opção, nada muda.

- **`<GoogleSignIn nonce>`** repassa o nonce emitido pelo servidor ao `GoogleLogin`, para o
  backend prender o ID token a ele (#530). Antes o wrapper descartava a prop.

- **`tempest doctor` avisa quando o Vitest vai importar o SDK sem o `tempestVitest()` (#556).**
  Num projeto com o SDK e o `vitest` instalado, a seção _Integration_ lê a config que o Vitest
  carrega — a mesma ordem dele, `vitest.config.{ts,mts,cts,js,mjs,cjs}` e depois `vite.config.*`,
  fixada em teste contra o `node_modules/vitest` instalado — e avisa quando ela não tem
  `tempestVitest`, `createViteConfig`, `inline: true` nem `"tempest-react-sdk"` numa lista de
  `inline`, ou quando não há config nenhuma. Heurística de texto (comentário não conta), sem
  executar a config; `vitest.config` com `mergeConfig` sobre um `vite.config` que usa
  `createViteConfig` passa. Projeto sem o SDK ou sem Vitest não ganha linha. Aviso, não falha: o
  exit code não muda. Teste: `npx vitest run bin/lib/doctor` (os 2 casos novos do
  `doctor.e2e.test.mjs` que esperam a linha falhavam com o `bin/tempest.mjs` da `main`).
- **O smoke do tarball exige que o Vitest sem plugin falhe (#556).** `scripts/smoke-vitest.sh`
  ganhou, no projeto sem `@vitejs/plugin-react`, dois cenários antes do `tempestVitest()`: um
  `vitest.config.ts` sem o plugin e nenhuma config. Os dois precisam cair com
  `Unknown file extension ".css"`; se passarem, o smoke reprova e a doc (README, Testes com Vitest,
  `doctor`) é revista. Medido com o tarball da `main` (0.81.0 + `[Unreleased]`), Vitest 4.1.12,
  Node 24.15.0: `scripts/smoke-vitest.sh tempest-react-sdk-0.81.0.tgz` → 2a e 2b falham como
  esperado, 1 e 2 passam.

### Corrigido

- **README dizia "Vitest needs nothing." (#535).** Só vale quando o Vitest lê o `createViteConfig`,
  que liga o `tempestVitest()`. Reproduzido com o tarball da 0.81.0 num projeto descartável
  (Vitest 4.1.12, Node 24): `vitest.config.ts` com `defineConfig` do `vitest/config`, um
  `vite.config.ts` com `defineConfig` do `vite` e **nenhuma config** caem os três com
  `Unknown file extension ".css"`; com `plugins: [tempestVitest()]`, 1 passed. O defeito é um pouco
  maior que o da issue: não é só o `vitest.config.ts` próprio, é todo arranjo que não passa pelo
  `createViteConfig`. O README agora diz isso e aponta para "Testes com Vitest" do site, que já
  estava certo.

- **Resposta com `Vary: *` virava falha no cache de runtime (#534).** O Cache API rejeita esse
  `put` com `TypeError`, e a rejeição escapava da estratégia: o `network-first` caía no fallback
  offline, o `cache-first` falhava e o `stale-while-revalidate` não respondia — com a resposta da
  rede em mãos. Agora ela é servida e só não é gravada. Reproduzido com o fake de cache rejeitando
  como a spec (`npx vitest run src/sw/cache.test.ts`: 4 casos falhavam).

- **Tamanho:** os tetos do barrel inteiro sobem — ESM 150,4 → 150,8 kB (150 327 → 150 701 B br, sobre a
  `main` já com #550) e CJS 179,7 → 180,1 kB (179 659 → 180 042 B br); a fatia offline + PWA vai de 4 747 para 5 064 B,
  dentro dos 6 kB. Medido com `npm run build && npx size-limit --json` sobre a `origin/main`
  (`b054c16`) e sobre esta branch.

- **`useCan` devolvia por um frame a resposta do recurso anterior (#534).** No render entre a troca
  dos params e o efeito que refaz a checagem, o hook devolvia o `allowed` antigo com
  `isLoading: false`, e o `<Can>` mostrava os filhos do recurso novo. A resposta agora fica guardada
  com o `control` e os params que responde; o primeiro render com params novos (ou `control` novo)
  lê `{ allowed: false, isLoading: true }`. Reproduzido em `src/access/use-can.test.tsx` (2 casos
  falhavam na `main`).
- **`themeInitScript` seguro para inline com qualquer opção (#534).** `storageKey`/`defaultTheme`
  entravam por `JSON.stringify`, que não escapa `</script>`: parseando o HTML resultante com
  `DOMParser`, uma `storageKey` `"</script><script>…</script>"` gerava dois `<script>`. Agora `<`,
  `>`, `&`, U+2028 e U+2029 viram `\uXXXX` (`npx vitest run src/theme/initial-theme.test.ts`).
- **`deepMerge` pula `__proto__`, `constructor` e `prototype` (#534).** Uma chave `__proto__` vinda
  de `JSON.parse` trocava o protótipo do objeto retornado (sem poluição global). Medido em
  `src/utils/objects.test.ts`: 3 casos falhavam na `main`.
- **`validateForm`/`zodResolver` perdiam a mensagem de campo com nome de membro de
  `Object.prototype` (#534).** `constructor`/`toString` pareciam já ter erro por herança; um issue em
  `__proto__` (possível só via `superRefine` — medido: o zod 4.6.7 não reporta issue para uma chave
  `__proto__` do shape) trocava o protótipo do mapa. Erros agora são propriedades próprias.
- **`decompressFromString` limita a saída a 64 MiB (#534).** O fflate dimensiona a saída pelo
  trailer do gzip e nunca passa dele (medido: payload de 1 MB com trailer de 10 bytes inflou para
  exatamente 10), então recusar trailer acima do limite limita a alocação antes de inflar. Razão
  medida do deflate: 20 MB de `"A"` → 19 551 B (1023:1).
- **`CompactPredictor` recusa árvore malformada no `create` (#534).** O percurso não tem limite de
  passos, então um filho apontando para trás travava a aba no primeiro `predict`, e um índice fora
  do array respondia `NaN`. O `create` agora prova `nó < filho < fim da árvore` (invariante do
  scikit-learn — 0 violações em 1 761 nós dos fixtures) e lança `CompactFormatError`.
- **`loadEdgePackage` confere o `sha256` do manifesto (#534).** O cache é por URL e cache-first;
  modelo republicado no mesmo nome continuava respondendo com os bytes antigos ao lado do manifesto
  novo. Divergência refaz o download uma vez (trocando a entrada do cache); a segunda lança
  `ModelFetchError`. Não conferido: `cache: false` (o runtime busca a URL sozinho) e contexto não
  seguro (sem `crypto.subtle`).

### Budgets

- Teto do `slice: resumable upload` 4,65 → 4,7 kB, do barrel ESM 151,4 → 151,75 kB e do CJS
  180,9 → 181,1 kB, pela sessão do `createTempestAuth` no SSE e no upload (#555). Medido com
  `npm run build && npx size-limit --json` na `main` em `cfb92c2` e na mesma árvore com a mudança:
  `slice: resumable upload` 4607 → 4657 B (+50, o `WeakMap` da sessão e a leitura dela no
  `getToken`), barrel ESM 151 314 → 151 687 B (+373) e CJS 180 801 → 181 051 B (+250). Nenhuma outra
  fatia mudou.

- Teto do barrel ESM 149,9 → 150,1 kB e CJS 178,9 → 179,4 kB, pelo aviso de `gap` (#536). Medido
  com `npm run build && npx size-limit --json` na `main` em `b054c16` e na mesma árvore com a
  mudança: barrel ESM 149 789 → 150 003 B (+214) e CJS 178 824 → 179 282 B (+458);
  `slice: auth screens` 8753 → 8967 B (+214, dentro do limite de 9,2 kB, pelo `Form`). Nenhuma
  outra fatia mudou.

- Medido com `npm run build && npx size-limit --json` sobre as fontes da `main` em `b054c16` e na
  mesma árvore com o #534: `slice: Button` 1203 → 1390 B (+187, teto 1,3 → 1,4 kB), `slice: typical
app` 12 158 → 12 303 B (+145, teto 12,2 → 12,35 kB), `slice: createPeerMesh` 3394 → 3412 B (+18,
  teto 3,4 → 3,45 kB), barrel ESM 150 701 → 151 071 B (+370, teto 150,8 → 151,1 kB) e CJS
  180 042 → 180 205 B (+163, teto 180,1 → 180,3 kB), os dois remedidos sobre a `main` já com #551. O custo é o `safeLinkUrl` entrando em `Button` e nos
  componentes de navegação; o leitor compacto do `tabular` sobe 1499 → 1827 B com a validação das
  árvores, dentro do teto de 3 kB.

### Decidido sem mudança de código (#530)

- `uploadPresignedPost` com `max_bytes` não numérico: medido, uma string numérica (`"4"`) já
  compara como número e recusa o arquivo de 5 bytes; ausente (boto3 puro não manda) pula só a
  pré-checagem, e quem limita é o `content-length-range` assinado. Fechar quebraria esse uso;
  documentado no JSDoc e fixado em teste.
- Redirect cross-origin com bearer: o default `redirect` não muda, porque o `307` de barra final
  do FastAPI é o redirect comum e legítimo. Documentado em `docs/http.md` com `{ redirect: "error" }`
  por chamada para URL que veio da rede (Chrome não consta no caniuse como removendo o header,
  consultado em 01/11/2026).

### Decidido sem mudança de código (#556)

- **Condição `"node"` para as folhas de componente não entra.** Medido sobre a cópia descartável do
  tarball (`npm pack`, Vitest 4.1.12, Vite 8, Node 24.15.0):
  - **No `exports`, como a issue propõe, não muda nada**: cada `*.module.js` importa a folha por
    caminho **relativo** (`import "../../styles/component/Button.css"`), e condição de `exports`
    só vale para especificador de pacote. Vitest sem plugin e `node` sem loader continuam caindo
    no `.css`.
  - **Pelo campo `imports`** (`"#tempest-css/*": { "node": vazio, "default": a folha }`, com as 264
    importações reescritas): Vitest sem plugin passa, `node`/`require` sem loader passam, SSR
    externalizado do Vite renderiza, e o build de cliente do Vite sai **byte a byte igual**
    (5515 B de CSS, mesmo sha256). Mas o Vitest **com** `tempestVitest()` e `css: true` perde
    todas as folhas (126 `<style>` → 0): o Vitest resolve o pacote inlined com a condição `node`,
    e teste de estilo computado passa a ver componente sem CSS — sem erro. O mesmo vale para o SSR
    em dev do Vite, que coleta CSS do grafo SSR (não medido). Troca uma falha barulhenta e
    documentada por uma silenciosa; fica o plugin, agora vigiado pelo `doctor` e pelo smoke.
    Registro em `docs/internal/decisions.md`.

## [0.81.0] — 2026-11-01

### Breaking

- **`TempestSessionEnd` ganha `elsewhere: boolean` e `TempestAuth` ganha `dispose()`** (ver
  Corrigido, #524). Só quebra tipo, e só para quem monta esses objetos à mão — tipicamente um mock
  de teste. **Migração:** acrescente `elsewhere: false` ao objeto passado ao seu `onSessionEnd` e
  `dispose: () => {}` ao objeto que finge ser o preset. Quem usa `createTempestAuth` não muda nada.

### Segurança

- **Replay do background sync reaplicava o bearer do app em requisição para outra origem (#523).**
  No replay, o `defaultBeforeReplay` reaplicava a credencial devolvida pela página a todo header
  de credencial que a requisição original levava, conferindo só o **nome** — e o JSDoc do
  `provideBackgroundSyncCredentials` dizia que devolver `Authorization` para toda URL era seguro.
  Com o `match` do `template-pwa` (`/api/` em qualquer origem) e o provedor dele (bearer para
  qualquer URL), um `POST https://third.party/api/hooks` com `Authorization: Bearer THIRD` que
  falhou offline saía no replay com `Authorization: Bearer APP`. Reproduzido antes da correção em
  `src/sw/background-sync.credential-scope.test.ts` (4 dos 7 casos falhavam; o primeiro recebia
  `["Bearer APP"]`), com `npx vitest run src/sw/background-sync.credential-scope.test.ts`. A issue
  acertou a causa; o defeito era um pouco maior: um `beforeReplay` próprio também podia mandar
  credencial para qualquer origem, então a regra mora no `replayQueue`, não só no hook padrão.
  Agora o replay usa a regra do `ApiClient` (`isTrustedCredentialTarget`): credencial só vai para a
  origem do worker e para a nova opção **`trustedOrigins`** do `installBackgroundSync`. Entrada que
  levava header de credencial para outra origem é **descartada** antes do `beforeReplay`, sem
  perguntar à página — reenviá-la sem a credencial seria uma requisição que o app nunca fez; e o
  `Request` devolvido por qualquer `beforeReplay` com header de `credentialHeaders` para outra
  origem também é descartado. Em build de desenvolvimento, um aviso por origem e por replay.
  Entrada sem header de credencial não muda. O `template-pwa` passa a casar só a própria origem.
  **Migração:** app cuja API mora em outra origem que a do service worker e que reenvia mutações
  autenticadas declara a origem —
  `installBackgroundSync({ match, trustedOrigins: ["https://api.exemplo.com"] })`; sem isso, essas
  entradas são descartadas no replay (o console de desenvolvimento diz qual origem faltou).
  **Tamanho:** os tetos do barrel inteiro sobem — ESM 146,6 → 147 kB (146 539 → 146 956 B br) e
  CJS 175,1 → 175,3 kB (175 014 → 175 266 B br), medidos com `npm run build && npx size-limit
--json` contra a `origin/main`; nenhum outro check do `size-limit` mudou. O ESM tinha 61 B de folga, menos do
  que a regra de escopo e o aviso custam.

### Adicionado

- **Telas de autenticação: `AuthPage` + `AuthForm` e os presets `LoginForm`, `SignUpForm`,
  `ForgotPasswordForm` e `ResetPasswordForm`.** Dois apps em produção (transport-frontend e
  alofans-frontend) montavam à mão o mesmo `AuthWrapper` — topo colorido com logo e "Voltar", folha
  branca de cantos arredondados no celular, 50/50 no desktop a partir de 768 px — e o mesmo formulário
  com `useZodForm`, olho na senha e o laço que copia o `fields` do 422 de volta para os inputs. Agora o
  app passa a marca e a **lista de campos**:
  - `AuthPage` — a casca: `brand`, `title` (heading, nível em `headingLevel`), `subtitle`, `back`
    (rota ou `{ to, label, onClick }`, sempre rotulado), `footer`, `aside` (`background` aceita
    qualquer CSS, inclusive gradiente; padrão `var(--tempest-primary)`), `variant: "split" | "card"`
    (o `card` é o login de painel administrativo) e `breakpoint` (padrão **768**, em px —
    configurável, por isso a troca é por `useMediaQuery` e não por `@media`; o `useBreakpoint`
    continua em 1024). Raiz `<main>` por padrão, `as="div"` dentro de layout que já tem uma.
  - `AuthForm` — gerado de `schema` + `fields: AuthField[]`; cada `type` (`text`, `email`,
    `password`, `phone`, `cpf`, `cnpj`, `checkbox`, `pin`) vira o controle do SDK pela camada de
    forms (`useZodForm` + `FormProvider` + `FormField`), `render` cobre o resto, e `name` é tipado
    contra as chaves do schema. Erro do `onSubmit`: `TempestApiError` com `fields` marca só os campos
    declarados (o primeiro recebe foco); o resto vira `Alert` com `describeApiError` (`errorOptions`
    repassado). Botão em `loading` durante o envio; `social` ganha um `Divider` "ou".
  - Presets com textos PT-BR substituíveis por `labels` e links do router por `links`; schemas
    (`loginSchema`, `signUpSchema`, `forgotPasswordSchema`, `resetPasswordSchema`, `authEmail()`,
    `authPassword()`) e listas (`LOGIN_FIELDS`, `SIGN_UP_FIELDS`, …) exportados para estender.
    Nova página [Telas de autenticação](docs/components/auth-screens.md) (PT + EN) e seção
    `auth-screens` na gallery. Budgets (medido com `npx size-limit` sobre o build deste branch): fatia
    nova `{ AuthPage, LoginForm }` **8,75 kB** brotli (teto 9,2 kB — inclui `Input`, `PasswordInput`,
    `PinInput`, `Checkbox`, máscaras BR, `Alert`, `Button`, `Divider`, `Form` e `describeApiError`);
    barrel ESM 147 227 → 149 789 B e CJS 175 353 → 178 824 B, medidos sobre a `main` já com #523–#526 (tetos 147,3 → 149,9 / 175,4 → 178,9 kB); `styles.css`
    30,56 → 31,22 kB e `styles/forms.css` 5,65 → 6,35 kB (tetos 31,3 / 6,4 kB), pelas duas folhas novas
    no grupo `forms`. O teto da fatia "typical app" sobe 12,1 → 12,2 kB sem comprar comportamento: o
    bundle esbuild dela tem **os mesmos 34 844 B** antes e depois (nenhum módulo novo entra), mas a
    renomeação de identificadores do Rolldown muda o brotli de 12 084 para 12 158 B (sobre a mesma `main`).

### Corrigido

- **Linha digitável de 47 dígitos começando com `8` era lida como arrecadação (#529).** O
  `parseLinhaDigitavel` reconstruía o código de barras, que também começa com `8`, e o
  `parseCodigoBarras` escolhia o layout só por esse dígito. Reproduzido na `main` com
  `81600000090000000000000000000190900000000000000` (três DVs de campo válidos): `boletoKind` →
  `"banco"`, `validateBoleto` → `true`, parse → `kind: "arrecadacao"`, `valor` 900000000 e linha de
  48 dígitos — a leitura de cobrança dos mesmos dígitos é banco 816, `valor` 0. Medido com um teste
  Vitest chamando as quatro funções sobre essa linha. Agora a linha lança `BoletoError` ("cannot
  start with 8"), `validateBoleto` devolve `false` e `boletoKind` devolve `null`; pela mesma regra,
  `boletoKind` também devolve `null` para 48 dígitos que não começam com `8`, que o parser já
  recusava. Ler como cobrança não era opção: o código de barras dessa linha, em qualquer leitor de 44
  posições (o próprio `parseCodigoBarras` incluído), é arrecadação, e o round trip quebraria.
  **Migração:** quem usava `boletoKind(x) !== null` como "é boleto" deixa de ver essas duas formas
  como boleto — o que já era o veredito do parser. Nenhuma linha que o SDK aceitava como cobrança
  muda de leitura.

- **O `logger` do `createApiClient` gravava a query escrita no path (#526).** A promessa era nunca
  logar query string, mas só `params` ficava de fora: `api.get("/files?access_token=…")` e uma URL
  pré-assinada absoluta (`https://user:senha@cdn…/a.png?X-Amz-Signature=…#…`) iam inteiras para o
  sink, em `debug` e em `warn` (o nível que fica em produção). Reproduzido antes da correção em
  `src/http/api-client.logger.test.ts`: a linha saía `GET /files?access_token=leaky-path#frag-secret → 200`
  e `PUT https://uploader:pa55word@cdn.example.com/bucket/a.png?X-Amz-Signature=sig-secret#frag-secret → 403`.
  Agora o caminho do log é cortado no primeiro `?`/`#` e perde o userinfo da URL absoluta:
  `PUT https://cdn.example.com/bucket/a.png → 403`. A requisição continua indo com a URL completa.
  O `error` da linha `→ no response` segue sendo o objeto que o `fetch` lançou, sem edição.
  **Migração:** nenhuma; quem filtrava o log pela query do path passa a ver só o caminho.
  Tamanho, medido com `npm run build && npx size-limit --json` sobre a `main` já com o #523 e sobre
  este branch atualizado (brotli): `slice: http client` 4733 → 4781 B (+48 B, teto 4,74 → 4,79 kB); barrel ESM 146 956 → 146 974 B (+18 B) e CJS
  175 266 → 175 235 B, dentro dos tetos atuais — os do barrel não sobem. Uma medição anterior contra a
  `dcf99b1` deu +354 B no ESM; refeita sobre a soma, não se sustentou.

- **Logout no `createOfflineSync` não parava o flush em andamento (#525).** `clearOutbox()` e
  `resetWatermark()` — o passo de logout documentado — só apagavam a fila e o watermark; o run que
  já tinha começado seguia com a lista de entradas lida antes. Reproduzido antes da correção, com
  três entradas `a1..a3`, `deliver` de `a1` travado, logout no meio e o `deliver` liberado:
  `delivered: ["a1","a2","a3"]`, `applied: ["a-remote"]`, watermark de volta em `"wm-of-a"` e
  — além do que a issue descrevia — o `flush()` chamado depois do logout **devolvia a promise do run
  abandonado**, então as entradas do próximo usuário esperavam o run do anterior terminar. Agora as
  duas chamadas encerram a sessão: o run confere a sessão (e, no push, que a entrada ainda está na
  outbox) antes de cada `deliver`, `pullPage`, `applyRemote` e da escrita do watermark, resolve com
  o novo campo opcional `summary.interrupted: true` e deixa de bloquear o próximo `flush()`. Depois
  da correção: `delivered: ["a1"]`, nada aplicado, watermark `null`. O `deliver` que já estava no
  ar no logout não tem como ser desfeito: a linha dele sai da fila (ou ganha `attempts`), mas os
  callbacks `onEntryDelivered`/`onEntryFailed` não disparam. A cerca é por aba. Testes em
  `src/offline/create-offline-sync.logout.test.ts` (8, todos vermelhos na `main`;
  `npx vitest run src/offline/create-offline-sync.logout.test.ts`).
  **Migração:** nenhuma para quem já chama `resetWatermark()`/`clearOutbox()` no logout. Quem
  aguarda o `flush()` disparado antes do logout passa a receber um summary com
  `interrupted: true` e contagens parciais; quem implementa `SyncRunSummary` à mão não muda nada
  (o campo é opcional). Custo, medido com `npm run build && npx size-limit --json` na `main` (`dcf99b1`) e na branch: fatia
  offline + PWA 4643 → 4749 B (limite 6000, inalterado). No barrel, remedido sobre a `main` já com
  #523 e #526: ESM 146 974 → 146 936 B e CJS 175 235 → 175 203 B, dentro do ruído do brotli e dos
  tetos atuais — nenhum teto sobe.

- **Aba deixada aberta depois do logout resgatava o refresh token da conta seguinte (#524).** Com
  `storage: "local"`, cada aba de `createTempestAuth` guardava `{ user, token }` só em memória e relia
  o refresh token compartilhado a cada refresh, sem nunca reagir ao que outra aba gravava. Medido
  antes da correção (em `dcf99b1`, duas instâncias sobre o mesmo `localStorage` do jsdom, backend
  que rotaciona e revoga o par anterior — `src/auth/create-tempest-auth.cross-tab.test.ts`):

  | Cenário                                                           | Antes                                                                                                                                                         | Depois                                                                                  |
  | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
  | aba 1: `logout()` + `login(B)`; aba 2 (ainda A) faz request → 401 | aba 2 manda `B-ref-1`, fica com `{ user: A, token: "B-tok-2" }` e grava isso no storage                                                                       | aba 2 não manda refresh nenhum, adota B, a request rejeita com `SessionSupersededError` |
  | o mesmo em modo cookie (`withCredentials`)                        | refresh com o cookie de B, `{ user: A, token: "B-tok-2" }` persistido                                                                                         | nenhum refresh, B adotado                                                               |
  | aba 1 renova A; aba 2 faz request → 401                           | aba 2 renova de novo com `A-ref-2` e derruba o token da aba 1 (um refresh extra por aba por rotação) — **não** deslogava, ao contrário do que a issue supunha | aba 2 adota `A-tok-2` e repete a request; um refresh só                                 |
  | aba 1 faz `logout()`                                              | aba 2 seguia logada como A                                                                                                                                    | aba 2 limpa o store no evento `storage`; `onSessionEnd` com `elsewhere: true`           |

  Agora cada aba segue a sessão guardada: no evento `storage` das chaves dela e antes de todo refresh,
  `logout()` ou encerramento automático, compara o `{ user, token }` e o refresh token guardados com
  os que tem. Mesma conta renovada em outra aba → adota o token novo; logout ou outra conta → avança
  a época, adota o estado guardado e roda `onSessionEnd` com `reason: "logout"`/`"switch"` e
  `elsewhere: true`. Nunca chama o encerramento normal nesse caminho — ele limparia as chaves e
  apagaria a sessão nova da outra aba. Um refresh que já estava em voo quando a outra aba trocou de
  conta é descartado ao voltar, e um `logout()` numa aba atrasada não revoga nem limpa a sessão de
  quem entrou depois. Leitura direta do storage em vez de `persist.rehydrate()`: conferido no código do zustand
  5.0.15, um rehydrate sem entrada (`localStorage.clear()` em outra aba) mantém o estado em memória.
  `storage: "session"` continua igual. 16 testes novos, 13 deles reprovando em `dcf99b1` (os de
  `sessionStorage`, de chave alheia e de `dispose()` passam nos dois). **Migração:** no `onSessionEnd`, pule o teardown do que é
  compartilhado pela origem (IndexedDB, Cache Storage, push, chamada ao servidor) quando
  `session.elsewhere` for `true` — a outra aba já fez, e no `"switch"` refazer apagaria os dados da
  conta nova. Estado em memória da aba continua sendo limpo em toda aba.

### Budgets

- Teto do barrel ESM 147 → 147,3 kB e CJS 175,3 → 175,4 kB, pelo seguimento da sessão entre abas
  (#524). Medido com `npm run build && npx size-limit --json` na `main` em `3d06b42` (já com #523,
  #525 e #526) e na mesma árvore com o #524: barrel ESM 146 936 → 147 227 B (+291) e CJS
  175 203 → 175 353 B (+150). Nenhuma fatia mudou (`slice: http client` 4781 B, `slice: typical
app` 12 084 B).

## [0.80.0] — 2026-10-26

### Breaking

- **`ApiClient` ganha o método obrigatório `url(path, params?)`** (ver Adicionado). Só quebra tipo, e
  só para quem implementa a interface à mão — tipicamente um mock de teste.
  **Migração:** acrescente `` url: (path) => `https://api.exemplo.com${path}` `` (ou `vi.fn()`) ao
  objeto que finge ser o cliente. Quem usa `createApiClient` não muda nada.

### Corrigido

- **SSE autenticado por ticket morria na primeira reconexão depois do vencimento (#516).**
  `createEventStream`/`useEventStream` reabriam toda reconexão com a URL capturada na criação, então
  com o ticket de 60 s do `tempest-fastapi-sdk` 0.331.0 a reconexão depois de um minuto apresentava
  o ticket vencido, levava `401` e gastava as `maxRetries` nisso até `status: "error"`, com o usuário
  logado. Reproduzido antes da correção: erro no stream com `initialBackoff: 10` → as duas instâncias
  de `EventSource` abrem `"/sse/stream?ticket=t1"`. Agora `url` aceita
  `() => string | Promise<string>`, chamada antes de cada conexão; falha da função vai para
  `onUrlError` e só é re-tentada se `shouldRetryUrl` deixar (default: sempre). Resolução que termina
  depois de `close()`/`reconnect()` é descartada. No hook, uma função inline não reconecta a cada
  render; URL `string` continua igual. Não medido em browser: o `EventSource` nativo diante de um
  `401` — o SDK fecha e reconecta por conta própria em todo `error`, então o resultado não muda.

- **`tempest gen api` lê parâmetros do path item, de header e por `$ref` (#509).** Medido com specs
  mínimas no `generate` da 0.79.0: um `{id}` declarado só em `paths["/items/{id}"].parameters`
  saía **literal** na URL (`getItem()` chamando `"/items/{id}"`); path item com `{x}` e operação
  com `{y}` recusava gerar (`placeholder "x" is not a declared path parameter`); header
  obrigatório não virava argumento nem era enviado; e parâmetro `$ref` para
  `components/parameters` caía do mesmo jeito que o do path item — esse último a issue não citava.
  Agora os dois níveis se juntam com a operação vencendo no mesmo (`name`, `in`), o `$ref` é
  resolvido, path param do path item passa pelo `encodeIdSegment`, e header vira o argumento
  `headers` (tipado como os de query, default `{}` quando nenhum é obrigatório) enviado pelo
  `headers` da requisição por um `headerRecord` local, que descarta o omitido — o `fetch`
  mandaria `undefined` como texto. `Accept`, `Content-Type` e `Authorization` são ignorados, como
  manda a spec, e `in: "cookie"` continua fora: o browser não deixa o `fetch` definir `Cookie`.
  Saída checada com o `tsc` e o ESLint do template (`npx vitest run bin/lib/openapi`).
  **Migração:** rode `tempest gen api` de novo; método com header obrigatório ganha o argumento.
- **Enum órfão no OpenAPI não derruba mais o `tempest gen api` (#516, item 4).** A issue dizia que
  o gerador emitia tipo para todo `components.schemas`; medido na 0.79.0, não emitia — cada grupo
  só gera os schemas que as rotas alcançam, e o `ImageMediaType` órfão do FastAPI já ficava de
  fora. O que o órfão ainda fazia era passar pela checagem de nome, que rodava sobre todo
  `components.schemas`: um órfão cujo nome colide com outro schema (`ImageMediaType` e
  `Image-Media-Type`) ou que não tem letra nem dígito abortava a geração inteira. A checagem agora
  roda por grupo, sobre os schemas emitidos.

- **`buildApiUrl` devolve URL absoluta sem `params` exatamente como recebeu** (#516). Um link
  assinado cobre a query, e o round trip por `URL` re-codificava caractere fora da forma canônica
  (`'` → `%27`, medido). As URLs no formato S3/MinIO (`%2F`, `%3B`, `%22`, parâmetro repetido, valor
  vazio) já passavam intactas e agora estão fixadas em teste. Afeta `createApiClient` com caminho
  absoluto, que passa por `buildApiUrl`.

### Adicionado

- **`useTicketEventStream` / `createTicketEventStream`** para o router SSE do
  `tempest-fastapi-sdk` >= 0.331.0: `POST {prefix}/ticket` pelo `ApiClient` autenticado (header ou
  cookie, CSRF e refresh inclusos) e `GET {prefix}/stream?ticket=…`, com ticket novo a cada
  reconexão — sem cache pelo `expires_in`, porque toda conexão depois da primeira segue uma falha que
  pode ter sido o próprio ticket. `401` e `403 ACCOUNT_INACTIVE` no ticket não são re-tentados
  (`isRetriableTicketError`: só status `0`, `408`, `425`, `429` e `5xx`). Tipos `SseTicketResponse`,
  `TicketEventStreamSource`, `EventStreamUrl`. Docs SSE PT/EN com nota de migração do
  `?access_token=`.
- **`ApiClient.url(path, params?)`**: a URL absoluta que uma requisição atingiria (mesmo `baseURL` e
  `prefix`), sem enviar nada e sem credencial — para `EventSource`, `<img src>` e links.

- **`uploadPresignedPost(post, file, { onProgress, signal, fileName })` e o tipo `PresignedPost`**
  (#516) para o `POST` pré-assinado com teto do `tempest-fastapi-sdk` >= 0.331.0. Monta o
  `FormData` com os `fields` na ordem e o arquivo por último no campo `file`; não manda
  `Authorization`, `X-CSRF-Token`, `X-Request-ID` nem cookie (a `url` é o host do storage, e sem
  header customizado a requisição não depende de preflight CORS); recusa arquivo acima de
  `max_bytes` antes de enviar com `413 FILE_TOO_LARGE`; normaliza o XML do S3 e o envelope JSON do
  storage local num `TempestApiError` só. Medido contra MinIO `RELEASE.2025-04-22T22-12-26Z` do
  Chrome em outra origem: dentro do teto `204`; 1 byte acima `400 EntityTooLarge`; abaixo do mínimo
  `400 EntityTooSmall`; outro `Content-Type` `403 AccessDenied` ("Policy Condition failed"); política
  vencida `403 AccessDenied` ("Policy expired") — corpo XML legível via CORS. A última linha não
  estava na issue e vira `SIGNED_URL_EXPIRED`. Com `X-Request-ID` o MinIO default também aceitou o
  preflight; S3 da AWS depende do CORS do bucket (não medido), por isso o helper não manda header.

### Budgets

- `slice: http client` 4.7 → 4.74 KB, teto do barrel ESM 146.2 → 146.6 KB e CJS 174.5 → 175.1 KB.
  Medido com `npm run build && npx size-limit --json` na v0.79.0 (`c5ea347`) e na árvore com #517,
  #518 e #519 juntos: fatia http 4690 → 4733 B (+43: o `ApiClient.url`, +11, e a guarda de URL
  absoluta no `buildApiUrl`), barrel ESM 145879 → 146539 B (+660) e CJS 174135 → 175014 B (+879),
  o `url`, os helpers de ticket do SSE e o `uploadPresignedPost` com o mapa de erros do S3.

## [0.79.0] — 2026-10-25

### Breaking

- **`zod` passa a exigir `^4.6.6`** (antes `^3.23.0 || ^4.0.0`). Todo zod até a 4.6.5 tem o
  GHSA-mrhx-c7xc-m3w5 (high): um array sem limite de tamanho que falha a validação acumula um issue
  por elemento, sem teto, até estourar a memória. O zod 3 não tem correção, então o range antigo
  deixava o SDK resolver versão vulnerável em qualquer app. No SDK o zod valida resposta do próprio
  backend (`parseResponse`) e formulários (`zodResolver`, `useZodForm`, `validateForm`), então o
  risco prático era baixo, mas a dependência é direta e o range é nosso.
  **Migração:** app em zod 4 só precisa de `npm install zod@^4.6.6` se o lock estiver abaixo disso.
  App em zod 3 passa a ter duas cópias (a sua e a 4.6.6 do SDK): os schemas que você passa ao
  `zodResolver`, ao `useZodForm` e ao `parseResponse` deixam de bater com os tipos do SDK. Migre
  para zod 4 (`npm install zod@^4.6.6`). As opções que aceitam `SchemaLike` (`schema` de SSE e
  WebSocket) continuam aceitando schema de zod 3.23+ pelo `.safeParse` ou pelo `~standard`.

### Segurança

- **`parsePixPayload` recusa payload cuja leitura depende da unidade de tamanho do TLV (#497).**
  O builder já recusava texto fora do conjunto comum do EMV (ASCII imprimível); o leitor contava
  o tamanho em code points em toda tag da raiz, então um copia-e-cola forjado com a tag `59` =
  10 × `é` + `5406999.00` saía como `merchantName` `"éééééééééé5406999.00"`, sem `amount` e com
  `crcValid: true`, enquanto um leitor que conta bytes UTF-8 lê `59` = `"éééééééééé"` e `54` =
  `999.00` com o mesmo CRC. A medição achou o mesmo buraco onde a issue não olhava: o texto na
  tag `80` (formato `String`) escondia o valor igual, e 10 × `😀` + `5406999.00` o escondia de um
  leitor que conta unidades UTF-16. Agora texto não ASCII numa tag `ans` (toda tag da raiz menos
  a `64` e as `80`–`99`, logo todo subcampo da `26` e da `62`) lança `PixError`, e a `64`/`80`–`99`
  mantêm o texto não ASCII só enquanto nenhuma outra unidade enquadrar a raiz numa leitura
  diferente. Medido com `npx vitest run src/br/pix.test.ts -t "#497"`: na 0.78.0, 5 dos 6 casos
  falham (os três payloads acima parseiam sem valor, mais a `26`/`62` com acento e a `64` com o
  valor escondido); depois, 6/6. Impacto em carteira real não medido — depende de como cada app
  conta o tamanho. **Migração:** payload de PSP com acento em nome, cidade, descrição ou `txid`
  passa a lançar; o `pixPayload` nunca emitiu um assim.

- **Teto do `size-limit`** para a correção acima, medido com `npx size-limit` (`e3cb51c` × esta
  mudança): fatia do Pix 6,44 → 6,76 kB (teto 6,5 → 6,8 kB); barrel ESM, CJS e a fatia dos trilhos de
  pagamento BR seguem dentro dos tetos atuais.

### Adicionado

- **Superfície client-side inteira do React Router re-exportada pela raiz** (#508). O módulo
  `router` re-exportava 16 nomes escolhidos à mão, então `import { matchPath } from
"tempest-react-sdk"` falhava com `TS2305` e o app voltava a misturar dois import paths. Agora sai
  tudo o que o `react-router` exporta no lado do cliente e é idêntico no v7 e no v8 (medido em
  25/10/2026: 129 exports de runtime em 7.18.4 e em 8.3.1, 128 em comum): `matchPath`,
  `generatePath`, `matchRoutes`, `createBrowserRouter`/`RouterProvider`, `useOutletContext`,
  `useLoaderData`, `useFetcher`, `useBlocker` e o resto, mais os tipos mais usados (`Location`,
  `NavigateFunction`, `RouteObject`, `PathMatch`, …). O `Form` do React Router sai como
  **`RouterForm`** (tipo `RouterFormProps`), porque a raiz já exporta o `Form` do SDK; o tipo `Path`
  fica de fora pelo mesmo motivo. Framework mode, servidor, middleware de rota, `createRoutesStub` e
  nomes `UNSAFE_`/`unstable_` ficam de fora de propósito. `test/router-reexports.test.ts` reprova o
  export novo do `react-router` que não for nem re-exportado nem excluído com motivo
  (`npx vitest run test/router-reexports.test.ts`: 4 de 6 falham na 0.78.0, 6/6 depois).
  O teto do barrel CJS sobe de 173,75 kB para 174,5 kB: os getters de re-export custam 515 B
  brotli no `require()` do barrel inteiro (`npx size-limit`: 174,26 kB), com o `react-router` já
  fora da medição; o ESM tree-shaken não muda.

### Corrigido

- **Release: só publica commit que já está na `main`; a tag nasce depois do merge** (#472). O
  `scripts/check-release-ref.sh` exigia tag igual ao `package.json` e apontando para o
  `GITHUB_SHA`, mas não que o commit estivesse na `main`, e o próprio `scripts/release.sh`
  empurrava a tag da branch de release antes do merge do PR — publicar código não revisado era o
  fluxo normal. Medido numa fixture git offline (`main` em `0.78.0`, tag `v0.79.0` num commit da
  branch `release/v0.79.0` que `git merge-base --is-ancestor` diz não estar na `main`,
  `CURRENT_LATEST=0.78.0`): na 0.78.0 o guard sai com código 0 e `dist_tag=latest`; depois, código 1
  ("not on main"), e a mesma tag no merge commit sai 0. O guard agora reprova commit que não é
  ancestral de `origin/main` (o checkout com `fetch-depth: 0` traz a ref; sem ela, falha fechado).
  Única exceção: backport abaixo do `latest` do registry, de `origin/release-<maj>.<min>` e só para
  o dist-tag `release-<maj>.<min>` — branch de manutenção nunca publica em `latest` nem em `next`.
  **Migração do fluxo de release:** `make release TAG=X` agora só abre o PR (branch, bump,
  CHANGELOG, `RELEASES.md`, validação) e **não cria nem empurra tag**. Depois do merge,
  `make release-tag TAG=X` (`scripts/release-tag.sh`, novo) busca `origin/main`, taggeia o
  primeiro commit first-parent com a versão (o merge do PR), confere a linha no `RELEASES.md` e
  empurra a tag; `DRY_RUN=1` só mostra o commit, `REF=<sha>` cobre a `main` que já andou de versão.
  Testes de regressão em `test/release-workflow.test.ts` (fixtures git sem rede, `origin` num repo
  bare local): 7 casos do guard falham contra o guard da 0.78.0 e passam agora
  (`npx vitest run test/release-workflow.test.ts -t "#472"`). Continuam a cargo do dono do
  repositório: revisor obrigatório e regra de tag `v*` no environment `npm-release`, ruleset de tag
  `v*`, proteção de `main` e `release-*`, e o campo Environment do Trusted Publisher no npmjs.com.

- **`tempest gen api`: parâmetro tipado por `$ref` importa o tipo que cita** (#504). Um parâmetro
  de path com `$ref` para um enum de `components/schemas` gerava `kind: Kind` no `service.ts` sem
  importar `Kind` — e sem declará-lo no `types.ts`, porque só body e resposta alimentavam a lista de
  schemas do grupo. O `tsc` do app acusava `TS2304 Cannot find name 'Kind'`. Agora o tipo de cada
  assinatura registra os schemas que cita, e eles entram no `types.ts` e no `import type` do
  `service.ts`. Na query, o mesmo `$ref` era estreitado para `string`; parâmetro de query escalar
  (inclusive via `$ref`) mantém o tipo, e só objeto/array continua virando `string`. Header e
  `parameters` no nível do path não são lidos pelo gerador e ficam fora.

- **`tempest gen api`: o código gerado passa no ESLint e no `tsc` do template** (#505). Medido com uma
  spec que põe `$ref` em toda posição lida (path, query, body em array, resposta, envelope de página
  offset e cursor, schema aninhado) mais um grupo sem schema, rodando o `tsconfig.json` e o
  `eslint.config.js` do `template/` sobre a saída
  (`npx vitest run bin/lib/openapi/generate.test.mjs`): antes, 9 diagnósticos de `tsc` e 19 de
  ESLint; depois, 0 e 0. A spec FastAPI dos testes, sem nenhum caso exótico, já dava 2 erros de lint.
  As causas eram mais do que a issue listava: `z`/`S` sem uso em grupo sem schema e linha em branco
  dupla (as duas relatadas), mas também `S` importado em todo grupo sem body validado, envelope de
  página e schema aninhado importados sem uso no `service.ts`, `OffsetPage`/`CursorPage` fora de
  ordem, `import * as S` usado só em `typeof` no `types.ts` (`consistent-type-imports`) e os
  re-exports dos `index.ts` fora da ordem do `simple-import-sort`. Grupo sem schema agora gera
  `schemas.ts`/`types.ts` com `export {};`. Regenere o client para receber a correção.

### Interno

- **Dependências de desenvolvimento sem advisory aberto** (`npm audit`: 7 → 0 na raiz, 3 → 0 na
  gallery). `vite` ^8.3.3 (launch-editor e `server.fs`, GHSA-587h-7wmj-h5pm e mais 5), `vitest` e
  `@vitest/coverage-v8` ^4.1.12 (GHSA-qxg6-89mg-rqv8, GHSA-xp26-3454-mjgp), `zod` de dev ^4.6.6
  (GHSA-mrhx-c7xc-m3w5), e pelo lock `undici` 8.12.3 (via `jsdom`), `fast-uri` 3.1.9 e
  `source-map-js` 1.2.2. Tudo é ferramenta de build/teste: nada disso entra no pacote publicado. O
  `template/` passa a pedir `vite` ^8.3.3. O range de runtime do `zod` (`^3.23.0 || ^4.0.0`) não
  muda nesta entrada.

- **`overrides.rolldown` fixado em 1.2.14.** O `rolldown` 1.2.15 (21/10/2026), que o `vite` 8.3
  resolve, faz o `scripts/split-css.mjs` jogar o CSS de todo componente na fundação:
  `dist/styles/core.css` vai de 17 864 B para 255 474 B e o `npx size-limit` reprova
  `styles/core.css` (30,56 kB contra 4 kB). Bisseção com `overrides` + `npm run build` +
  `stat -c %s dist/styles/core.css`: 1.2.7, 1.2.11, 1.2.13 e 1.2.14 dão 17 864 B; 1.2.15 dá
  255 474 B. O override vale só para o build deste repo (npm ignora `overrides` de dependência).

## [0.78.0] — 2026-10-12

### Breaking

- **`installBackgroundSync`: entrada de dono desconhecido falha fechado mesmo sem header de
  credencial** (#480). O `beforeReplay` padrão reenviava sem perguntar a nenhuma página toda entrada
  sem credencial removida e sem dono `bound` — inclusive a de dono `unknown` (aba que disparou já
  fechada, `clientId` vazio, carimbo perdido depois dos 6 s, entrada anterior à 0.77). Numa API com
  sessão por cookie (`credentials: "include"`) o navegador anexa no replay o cookie de quem estiver
  logado naquela hora, então a mutação de A saía com a sessão de B, contrariando a tabela da doc e o
  próprio tipo. Agora, no padrão **`ownerPolicy: "strict"`**, só a entrada `unbound` sem credencial
  sai como estava; a `unknown` pergunta às páginas: reenvia só quando **toda** resposta vem sem
  principal, descarta assim que uma resposta tem principal (uma aba de bundle anterior ao deploy,
  sem `getPrincipal`, não autoriza mais o replay ao lado da aba de B — nem para entrada com credencial
  removida, nos dois modos) e fica pendente quando nenhuma página responde. A opção nova **`ownerPolicy: "lenient"`** (tipo `BackgroundSyncOwnerPolicy`) restaura o
  reenvio sem consulta da entrada `unknown` sem credencial; a entrada com credencial removida passa
  pelas páginas nos dois modos. Medido com o harness Node + `fake-indexeddb` da auditoria
  (`npx vitest run src/sw/background-sync.session.test.ts -t "an unknown owner fails closed"`):
  na 0.77.0, 12 de 17 casos falham (aba sumida, `clientId` vazio, `pending` depois do prazo e linha
  v1, cada um descartando com B aberta, descartando com B ao lado de uma aba antiga sem `getPrincipal`
  e esperando sem página); depois, 17/17. Não medido em browser real.
  **Migração:** sem provedor, toda entrada fica `unknown` e, no `"strict"`, nenhuma é mais reenviada —
  some depois de `maxRetentionMinutes` (em build de desenvolvimento o worker avisa no console).
  - **App sem login:** passe `installBackgroundSync({ ownerPolicy: "lenient" })`.
  - **App com sessão por cookie:** fique no `"strict"` e instale o provedor com `getPrincipal`, mesmo
    sem token — `provideBackgroundSyncCredentials(() => null, { getPrincipal: () => user?.id })` — e
    chame também `clearSessionData()` no logout, porque a checagem confia que o `getPrincipal` de cada
    aba reflete o cookie que vai no replay.

### Adicionado

- **`createTempestAuth({ logoutPath })` — o `logout()` explícito revoga a sessão no servidor** (#474).
  Faz `POST` na rota com o cliente da sessão que terminou (o access token dela) e o corpo do
  `refreshBody` montado com o refresh token guardado antes da limpeza — `{ refresh_token }` no modo
  corpo, sem corpo no modo cookie —, que é o contrato do `POST /auth/logout` do tempest-fastapi-sdk
  (montado com `refresh_token_model`; `/auth/cookie/logout` com `AUTH_TOKEN_DELIVERY=both`). O store
  continua limpo de forma síncrona; a promise do `logout()` espera a revogação, que é best-effort
  (falha de rede ou `4xx`/`5xx` é engolida), e um `login()` iniciado no meio espera por ela para a
  resposta do logout não apagar os cookies da conta nova. Off por default.
- **`createResumableUpload({ getPrincipal })` e `createLocalUploadStorage().clear()`** (#479). O registro
  de retomada era chaveado só por endpoint + arquivo e sobrevivia ao logout: medido com o registro de
  A no `localStorage`, o upload de B com um arquivo de mesma impressão digital fazia `HEAD` e `PATCH`
  na URL de A com `Bearer tok-B`, e, com o servidor recusando, o `POST` de criação de B reaproveitava
  a `Idempotency-Key` de A. Com `getPrincipal` (o mesmo getter do reporter de erros e do
  `provideBackgroundSyncCredentials`), o registro guarda uma impressão digital de mão única do dono
  (`owner`), e um registro de outro dono — outro usuário, ninguém, ou sem dono — é apagado em vez de
  retomado, com `Idempotency-Key` nova. `clear()` apaga todo registro sob `tempest-upload:`; a doc de
  auth passa a listá-lo no `onSessionEnd`. Sem `getPrincipal`, o comportamento é o de antes
  (`src/http/resumable-upload.test.ts`). O `createLocalUploadStorage` passa a devolver
  `LocalUploadStorage` (`ResumableUploadStorage` + `clear()`), compatível com quem o tipava como
  `ResumableUploadStorage`. Custo, medido com `npx size-limit` (commit do #474 × esta mudança): fatia
  do upload resumível 3,94 → 4,21 kB (teto 4 → 4,25 kB), barrel ESM 145,09 → 145,28 kB (teto 145,3) e
  CJS 172,58 → 172,81 kB (teto 172,85).

- **`createTempestAuth({ onLogoutError })`** — recebe o erro de uma revogação do `logoutPath` que
  falhou (rede, `4xx`, `5xx`); em build de dev também sai um `console.warn`. Antes a falha sumia sem
  sinal.
- **`ResumableUploadSupersededError`** — o `start()`/`resume()` rejeita com ele (`reason: "principal"`
  ou `"cleared"`) quando o `getPrincipal` muda ou o `clear()` roda durante o upload.

### Alterado

- **`toCsv` / `downloadCsv` põem entre aspas o texto com o separador do outro locale (#481).** A
  citação só olhava o delimitador configurado, então com o `,` padrão o valor
  `x;=HYPERLINK(CHAR(104)&A1)` saía sem aspas — e um Excel pt-BR, que separa em `;`, partiria o
  campo e veria uma célula começando com `=`. O espelho valia para `a,=1+2` num arquivo com `;`.
  Agora, com `neutralizeFormulas` ligado (o padrão), texto que tem `,`, `;` ou TAB sai sempre entre
  aspas, seja qual for o delimitador: `"x;=HYPERLINK(CHAR(104)&A1)"`. Campo entre aspas não é
  dividido pela planilha, então as aspas fecham o caminho sem tocar o texto; o `'` continua só no
  início do campo, como na 0.77. Número puro (`-1.234,56`) não ganha aspas pelo outro separador.
  Saída medida com `toCsv` na `main` e nesta mudança; não havia planilha no ambiente
  (`which soffice libreoffice localc` vazio), então a leitura pelo Excel/LibreOffice não foi
  medida. **Migração:** a saída padrão muda só na citação — campo de texto com `,`, `;` ou TAB passa
  a vir entre aspas, o que é transparente para leitor RFC 4180, e um campo que começa com TAB sai
  `"'` + TAB + `…"`. Quem importa o arquivo noutro sistema e precisa dos bytes como vieram passa
  `{ neutralizeFormulas: false }`, que mantém a saída da 0.77 sem mudança.

- **`createTempestAuth` em modo cookie: a sessão não volta mais sozinha por uma request anônima**
  (#474). Com `withCredentials: true` e o store vazio (`storage: "session"` numa aba nova, storage
  limpo, primeiro carregamento depois de um logout), a primeira request que voltava 401 renovava pelo
  cookie e restaurava a sessão; agora ela só rejeita. **Migração:** chame `auth.refresh()` no boot.
  Uma request sem token que volta 401 enquanto esse refresh está em voo entra nele e é repetida, e um
  401 sem sessão não roda `onSessionEnd`, não navega e não supera o refresh do boot — antes, o
  `finish("expired")` sem sessão avançava a época e jogava fora o refresh do boot.
- **`logoutPath`: revogações sobrepostas e o login em voo.** O `login()` espera **todas** as
  revogações pendentes, não só a última, e no máximo 10 s (`LOGOUT_REVOCATION_WAIT_MS`, interno): uma
  revogação que nunca volta atrasa o login em vez de travá-lo. No modo cookie, a revogação espera
  (no mesmo limite) as respostas de login/refresh em voo quando o `logout()` rodou, porque é a
  resposta que grava o cookie da sessão encerrada; no modo corpo, o refresh token de uma resposta
  superada é revogado à parte.
- **`createResumableUpload` relê o `getPrincipal` antes de cada chunk e de cada gravação do registro**
  (#479): com a conta trocada no meio do run, o run para com `ResumableUploadSupersededError` antes de
  o token novo ir para a URL de upload da conta anterior (medido antes: os `PATCH` seguintes saíam
  com `Bearer tok-B`). Um `clear()` no meio do run também o para, em vez de o registro ser regravado.
- **`createLocalUploadStorage().clear()` só apaga valor com formato de registro**: com um prefixo sem
  delimitador (`"app"`), ele apagava também as chaves do app (`"appSettings"`).
- **Tetos do `size-limit`** para as correções acima, medidos com `npx size-limit` (commit `e5657a6` ×
  esta mudança): fatia do upload resumível 4,20 → 4,44 kB (teto 4,25 → 4,45 kB), barrel ESM 145,28 →
  145,85 kB (teto 145,3 → 145,9) e CJS 172,76 → 173,17 kB (teto 172,85 → 173,2).

### Corrigido

- **O job de publish da release lia os dist-tags do npm 12 como "sem `latest`" e parava antes de
  publicar.** O `npm@12.2.0` fixado no job embrulha `npm view <pacote> dist-tags --json` num array de
  um elemento (`[{"latest":"0.77.0"}]`), e o `scripts/release-dist-tag.sh` (#472) só tinha rodado com
  o npm 10 do job de build, que imprime o objeto puro. A primeira run da tag `v0.78.0` falhou no
  `current-latest` sem publicar nada. O extrator agora aceita as duas formas e recusa array de outro
  tamanho. Reproduzido com `npx -y -p npm@12.2.0 bash scripts/release-dist-tag.sh current-latest
tempest-react-sdk` (antes: `::error::… has no latest dist-tag`; depois: `0.77.0`), com teste em
  `test/release-workflow.test.ts`.
- **Os serviços do `tempest gen api` interpolavam o parâmetro de path cru, e `../` no id levava a
  requisição — com o Bearer — para outro endpoint** (#499). `deleteComment("../../account")` saía
  como `DELETE /account`; com `baseURL` `https://api/v1`, `"../../../account"` escapava do `/v1`; e
  `"7?role=admin"` injetava query string. Agora todo parâmetro de path entra na URL como
  `${encodeIdSegment(id)}` — o mesmo helper que fechou a #438 no `createDataProvider` —, e o
  `service.ts` que o usa ganha `import { encodeIdSegment } from "tempest-react-sdk"`. `/`, `?`, `#` e
  `%` ficam no segmento; `""`, `"."`, `".."`, `null` e `undefined` lançam `TypeError` antes do
  `fetch`. Parâmetro `boolean`, array ou objeto passa com `as never` (o helper converte com `String()`
  e mantém a rejeição de `null`). Nenhuma assinatura de método gerado muda; parâmetro de path chamado
  `encodeIdSegment` vira `encodeIdSegmentParam` e schema com esse nome ganha prefixo `_`. **Regenere**
  os serviços (`tempest gen api`) para receber a proteção.

- **`release-npm.yml` — o `release-dist-tag.sh` que roda nos jobs privilegiados sai do commit, não do
  workspace do build** (#495). O digest do script era tirado no passo Pack, depois de `npm ci`, testes e
  build, e o script viajava no artifact; o `publish` (`id-token: write`) e o `release`
  (`contents: write`) conferiam a cópia contra esse digest e a executavam. Um `postinstall` de
  dependência que reescrevesse o script passava na conferência: reproduzido em sandbox da auditoria
  (`evidence-hashchain-npmci.txt`), a conferência no estilo do workflow deu `OK` com o script trocado e
  ele rodou; contra o digest do commit, `FAILED`. Agora o artifact leva só o tarball, o output
  `release_script_sha256` e as conferências dele saem, e os dois jobs rodam o script de um
  `actions/checkout` próprio de `github.sha` (`persist-credentials: false`; no `publish`, esparso, só do
  arquivo, sem instalação depois), baixando o artifact em `$RUNNER_TEMP/npm-tarball`, fora do checkout.
  Guard novo em `test/release-workflow.test.ts` (`npx vitest run test/release-workflow.test.ts`): no
  workflow anterior, 8 de 55 testes falham; depois, 55/55. A execução no runner hospedado não foi
  observada — a medição é do workflow lido como texto.

- **`createTempestAuth`: um 401 sem token durante o `login()` não dispara mais refresh** (#496). A
  #474 fechou o caso todo deslogado, mas com um `login()` em voo o 401 ainda renovava — e no modo
  cookie esse refresh ia com o cookie que o navegador tivesse: depois do `logout()` sem `logoutPath`
  (o default), com a revogação falhando ou passando de 10 s, o da conta que tinha saído. Login de B
  que falhava deixava o cliente logado como A, com o token de A persistido; login de B que dava certo
  podia ter o cookie sobrescrito pelo `Set-Cookie` tardio desse refresh, e o refresh seguinte
  instalava o token de A com o store mostrando B. Agora esse 401 espera os logins em voo assentarem e
  repete a request com o token instalado, ou rejeita com o 401 se nenhum instalou; o `refresh()` do
  boot continua podendo juntar-se a um refresh em andamento, e o modo corpo (refresh token guardado)
  não muda. Dentro de um `onSessionEnd` que chama `auth.api` durante a troca de conta, o 401 sai sem
  esperar — o login espera o hook, e esperar o login travaria. Reproduzido com o harness de cookie
  jar da auditoria e fixado em `src/auth/create-tempest-auth.cookie.test.ts`
  (`npx vitest run src/auth/create-tempest-auth.cookie.test.ts`): na `b0dc694` os quatro testes novos
  ou reescritos falham (1 refresh enviado; request anônima resolvendo como A; `SessionSupersededError`
  em vez do replay como B; o hook recebendo o usuário B), depois passam. A doc de auth passa a dizer
  que, sem revogação no servidor funcionando, a conta que saiu continua restaurável pelo `refresh()`
  do boot. Custo, medido com `npx size-limit` (`b0dc694` × esta mudança): barrel CJS 173,51 →
  173,73 kB (teto 173,6 → 173,75 kB); barrel ESM 145,92 → 145,94 kB, dentro do teto.

- **`CodeBlock`/`Markdown`: identificador JavaScript com `$` no meio era relido a cada `$`,
  quadrático** (#498). Na família JS (`ts`/`js`/`tsx`/`jsx` e apelidos), palavra-chave, literal e
  número terminavam em `\b`, que casa antes de `$`; o scanner parava no `$` do meio de `$1$1…` ou
  `if$if$…` e a regra de função lia o resto da sequência atrás de um `(` que não vinha, uma vez por
  `$`. Agora as três terminam em `(?![\w$])` e a de função só começa onde não há caractere de
  identificador antes (`(?<![\w$])`), então cada sequência é lida um número constante de vezes. A
  varredura com 84 unidades repetidas em todas as gramáticas (10 k contra 40 k caracteres) só achou
  crescimento quadrático na família JS; depois da correção a maior entrada leva 9 ms. Medido com
  `node --input-type=module -e 'import { tokenize } from "./src/components/CodeBlock/tokenize.ts"; for (const [u, l] of [["$1", "ts"], ["if$", "tsx"]]) { const s = performance.now(); tokenize(u.repeat(40000), l); console.log(l, u, (performance.now() - s).toFixed(1), "ms"); }'`
  (Node 24): `"$1"` × 40 000 em `ts` de 3125 ms para 14 ms; `"if$"` × 40 000 em `tsx` de 4474 ms para
  0,4 ms. A pintura muda só onde uma regra cortava o identificador: `if$foo(`, `this$x(` e `true$y(`
  pintam o identificador inteiro como função (antes, palavra-chave + `$foo` função); `1$foo(` e
  `0x1$a(`, inválidos, ficam `plain` (antes, número + `$foo` função); `$1$1` vira `$1$` `plain` + `1`
  número (antes, `$`/`1` alternados). `$type`, `foo$this` e o resto dos casos fixados em teste
  seguem iguais.

- **`retry(factory, { retries: 0 })` nunca chamava a `factory` e rejeitava com `undefined`** (#486). O
  laço era `while (attempt < retries)`, então `0`, qualquer negativo e `NaN` pulavam a tentativa: a
  request não saía e o erro não dizia nada. Agora a primeira tentativa sempre roda — `0`/negativo fazem
  uma e repassam o erro dela, `NaN` vale o default, fração arredonda pra baixo. Vale também para
  `createApiClient({ retry: { retries: 0 } })` e o `retry` do `createResumableUpload`. A semântica
  **não muda**: `retries` continua sendo o total de tentativas (default 3 = a primeira + 2
  repetições), que é o que o JSDoc, o `createApiClient`, o upload resumível e o `lazyWithRetry` já
  contavam; o número de requests com o default e com qualquer `retries >= 1` é o mesmo de antes. O
  JSDoc e a doc (`http` → "O que `retries` conta") agora dizem isso explicitamente.

- **`tempest gen icons` volta a funcionar no pacote instalado** (#485). O bin importava o barril
  `dist/icons.js` para ler as tabelas de slug, e o barril alcança o `.css` do `<IconPicker>` desde o
  CSS por componente (0.63.0): em Node puro, que é como `npx tempest` roda, o import morria com
  `ERR_UNKNOWN_FILE_EXTENSION ".css"` e o comando saía com "Could not read the icon tables" em todo
  app (reproduzido com `npm pack` + install num app limpo). Agora o CLI importa só os dois módulos
  de dados (`dist/icons/generated/icon-names.js` e `aliases.js`), que não importam nada — em vez de
  registrar o `/node-css-loader` no processo inteiro e ainda carregar React e o grafo de componentes
  para ler duas listas. Três guardas novos: um teste que chama `loadIconTables` num `node` filho sem
  loader, o `check-dist-guards` (roda em Node puro após todo build) chamando o mesmo
  `loadIconTables` contra o `dist` real, e `scripts/smoke-cli.sh`, que roda `tempest gen icons`
  contra o tarball no CI e no job de smoke do release. `doctor`, `lint`, `gen api` e
  `gen component` não importam `dist/` e rodaram limpos em Node puro contra o tarball.

- **`release-npm.yml` — o `latest` do npm não anda mais para trás** (#472). O
  `scripts/check-release-ref.sh` mandava toda versão estável para `latest`; medido num repo git de
  fixture, uma tag `v0.75.1` com o registry em `0.77.0` saía com `dist_tag=latest`, e um backport viraria
  o default de todo `npm install`. A regra agora mora em `scripts/release-dist-tag.sh`: versão maior ou
  igual ao `latest` do registry (igual só no re-run) vai para `latest`, prerelease continua em `next`, e
  versão menor vai para `release-<major>.<minor>` (`v0.75.1` → `release-0.75`). O nome não é `v0.75`
  porque o npm 12.2.0 recusa dist-tag que seja range semver (`Tag name must not be a valid SemVer
range: v0.75`, medido). O `latest` é lido de `npm view <pkg> dist-tags --json` (o caminho
  `dist-tags.release-0.75` volta sempre vazio no `npm view`); só `E404` conta como pacote novo, e resposta
  vazia, pacote sem `latest` ou `CURRENT_LATEST` ausente reprovam a run. O job `publish` relê o
  `latest` e escolhe o dist-tag de novo imediatamente antes do upload, e o workflow passa a rodar um
  release por vez (`concurrency` de grupo único `release-npm`). O read-back espera o dist-tag escolhido,
  só quando a run fez o upload. O GitHub Release é criado com `--latest` só quando o `latest` do
  registry é a versão (`--latest=false` no resto); Release existente não tem o flag alterado. Backport
  precisa ter este workflow na branch: o tag push roda o `release-npm.yml` do commit da tag. Publicar
  de commit fora da `main` segue dependendo do revisor obrigatório no environment `npm-release` e do
  vínculo do Trusted Publisher — configuração externa, documentada em `docs/release.md`.

- **`tempestCsp` não abre mais um `connect-src` que o app bloqueou com `'NONE'` ou lista vazia
  (#482).** A checagem de bloqueio comparava com o literal `'none'` em minúsculas e exigia
  exatamente um item, mas palavra-chave de CSP não diferencia maiúsculas e lista vazia também não
  casa nada (CSP3 §6.7.2.5). Medido antes, com `connect: ["https://api.example.com"]`:
  `connect-src 'NONE'` virava `connect-src 'NONE' https://api.example.com wss://api.example.com`,
  `connect-src` vazio virava `connect-src https://api.example.com wss://api.example.com`, e
  `default-src 'NONE'` ganhava um `connect-src` com as origens — nenhum com aviso. Agora os três
  ficam como escritos e o build avisa cada origem deixada de fora. As outras comparações de
  palavra-chave do plugin também passaram a ignorar a caixa: `'UNSAFE-INLINE'` e `'SHA256-…'`
  declarados não geram mais aviso falso de `<script>` inline bloqueado, e um
  `directives: { "style-src": ["'UNSAFE-INLINE'"] }` não recebe mais hashes de `<style>` (com
  hash presente, o browser ignora o `'unsafe-inline'`). Teste:
  `npx vitest run src/vite/tempest-csp.test.ts -t "482"`.
- **`parsePixPayload` recusa tag 63 que não é a última e tag 00 que não é a primeira (#475).** O
  parser só conferia os 8 caracteres finais como `6304` + CRC e tratava uma tag 63 anterior como
  campo comum. Medido antes: `pixPayload(...)` + `540599.99` + `6304` + CRC era aceito com
  `amount: 99.99` e `crcValid: true`, o mesmo texto cortado no primeiro CRC também era válido e
  sem valor, e uma tag 63 interna com CRC `0000` também passava — duas leituras do mesmo payload,
  justamente o que o leitor promete recusar. Agora qualquer campo raiz com id `63` lança
  `PixError`, assim como uma raiz que não começa pela tag `00`: o EMV® QRCPS-MPM, que o manual do
  BR Code do Bacen segue, fixa a `00` como primeiro objeto e a `63` como último. Payload emitido
  por PSP conforme não muda. Teste: `npx vitest run src/br/pix.test.ts -t "475"`.

- **`tempest fix` não reescreve mais arquivo fora do projeto através de symlink.** Achado na
  varredura das escritas da CLI ao fechar #483/#484: com `src` plantado como symlink para outra
  pasta, a passada de alias seguia o link (o `readdirSync` da base segue) e convertia os imports
  `../` dos arquivos de lá para `@/` (reproduzido em dir temporário: `import { b } from "../b"`
  virou `"@/b"` no arquivo de fora). A passada de CSS fazia o mesmo com um alvo explícito que é
  link (`tempest fix src`). As duas agora deixam de fora todo arquivo cujo `realpath` cai fora do
  projeto, e cada passada imprime quantos pulou, numa linha
  `! N arquivo(s) fora do projeto (symlink) — pulados`. A checagem `landsInside` sai do `tempest.mjs` para `bin/lib/fs/contain.mjs`, onde os
  geradores e as passadas do `fix` a compartilham.

- **`tempest fix --extract-css` não acrescenta mais através de uma folha global que é symlink**
  (#483). A folha alvo era escolhida com `existsSync` e escrita com `writeFileSync`, ambos seguindo
  link: com `src/index.css` apontando para um rc de shell fora do projeto (e importado pelo
  `main.tsx`), a regra extraída ia para o rc, e um valor de custom property com quebra de linha
  virava uma linha que o shell executava (reproduzido em dir temporário). Agora a folha só é aceita
  se o `lstat` disser arquivo comum (symlink no próprio arquivo, pendente inclusive, é recusado) e
  o `realpath` dela cair dentro do `realpath` da raiz — ancestral symlink para fora é recusado, e
  pasta symlink que fica no projeto (monorepo com `src -> app/src`) é aceita, a mesma regra dos
  geradores. Os importadores são comparados pelo `realpath`. Declaração com terminador de linha
  (`\n`, `\r`, `\f`, U+2028, U+2029) no nome ou no valor é recusada com o motivo, como as outras
  recusas da passada.

- **`tempest gen api` e `tempest gen icons` não escrevem mais através de symlink nem fora do projeto**
  (#484). Com `src/api` ou `src/icons.generated.ts` plantados como symlink num repo clonado, o
  `gen api` criava os 5 arquivos gerados na pasta apontada e o `gen icons` sobrescrevia o arquivo
  apontado, ambos com exit 0 (reproduzido em dir temporário com `src/api -> <fora>`). Os dois agora
  usam a mesma checagem do `gen component`, extraída para um helper único: antes da primeira
  escrita, o `--out`, cada pasta de grupo e cada arquivo são recusados se forem symlink (inclusive
  pendente), se existirem com o tipo errado ou se caírem fora do projeto depois de resolver
  symlinks. Ancestral que é symlink pendente agora conta como fora do projeto.

- **`createTempestAuth` — em modo refresh por cookie, um 401 anônimo depois do `logout()` não loga A de
  novo** (#474). Um 401 de request que saiu sem token chegava ao refresh com token nulo, e o refresh ia com o cookie HttpOnly que o `logout()` não alcança: medido com um backend cujo cookie
  continua válido, `logout()` → `auth.api.get("/api/me")` → 401 → refresh → `isAuthenticated: true`
  com o token de A, e a repetição devolvia o `/me` de A. Agora, sem sessão instalada (sem access
  token, sem refresh token guardado e sem `login()` em curso), esse 401 só rejeita. Restaurar a sessão
  pelo cookie no boot continua funcionando por `auth.refresh()` explícito — quem dependia de uma
  request anônima para restaurar passa a chamar `refresh()` (`src/auth/create-tempest-auth.cookie.test.ts`).
  Custo, medido com `npx size-limit` (`main` d39027c × esta mudança): barrel ESM 144,97 → 145,09 kB e
  CJS 172,46 → 172,58 kB; os tetos sobem para 145,1 / 172,6 kB.

- **`createTempestAuth` — o `/me` que resolve depois do `logout()` não grava mais o perfil no store**
  (#473). O `login()` instalava o token e esperava o `GET mePath` sem conferir a época da sessão:
  medido com o `/me` de A segurado, `logout()` deixava `{ token: null, user: A }` persistido, e
  `logout()` + `login(B)` deixava `{ token: "tok-B", user: A }` — a UI mostrava A enquanto as
  requests saíam como B, e o `login(A)` superado resolvia com A. Agora o `/me` fica preso à época em
  que saiu, no sucesso e na falha: se ela mudou, o perfil é descartado e o `login()` rejeita com
  `SessionSupersededError` (`src/auth/create-tempest-auth.races.test.ts`, três testes que falhavam
  na `main`).

- **`CodeBlock` apara o espaço final em tempo linear (#476).** O
  `code.replace(/\s+$/, "")` era quadrático: num código com uma corrida longa de espaços
  seguida de um caractere não-espaço ele tentava casar em cada posição da corrida e falhava
  no `$`. Como o `Markdown` manda todo bloco cercado ao `CodeBlock` por padrão, um bloco de
  outro usuário travava a thread a cada render. Medido com `performance.now()` em Node 24
  (12/10/2026): `" ".repeat(80_000) + "x"` levava **1378 ms** na regex e **0,06 ms** em
  `trimEnd()`, que remove o mesmo conjunto de caracteres. Reproduzido em
  `npx vitest run src/components/CodeBlock/CodeBlock.test.tsx` (o teste de teto de tempo
  falhava com 1650 ms e agora passa com folga).
- **O `tokenize` do `CodeBlock` consome cada token numa passada, então a tokenização é linear
  no tamanho da entrada (#477).** Com o `at++` como único fallback, uma string ou comentário
  sem fechamento era reescaneada a partir de cada abertura seguinte. Agora todo padrão de
  string e comentário tem o **fecho opcional** (`"..."?`, `/*...*?`, `<!--...--?`): a aspa vai até o fecho ou o fim
  da entrada, e o template literal, a tripla do Python e o comentário de bloco vão até o
  fecho ou o fim da entrada. Onde a linguagem deixa a string atravessar a linha — bash, SQL,
  HTML, o template literal do JS — o fecho só corta quando não há fecho nenhum; uma string
  que fecha numa linha seguinte continua um token só, e o escape (`\\[\s\S]`) atravessa o
  LF. O corte no fim da linha vale só para a aspa sem fecho de JS, JSON, CSS e Python.
  Aplicado em JSON, família JS, CSS, HTML, bash,
  python e SQL. Medido com `performance.now()` em Node 24 (12/10/2026), JSON de 80 KB com uma
  aspa seguida de `\"` repetido: **1998 ms** antes, **< 1 ms** depois. Reproduzido em
  `npx vitest run src/components/CodeBlock/tokenize.test.ts` (9 testes de teto de tempo
  falhavam, de 606 a 1998 ms, e agora passam com folga).

  A varredura que o #477 pediu achou o mesmo defeito em outra forma: as regras com lookahead
  (`function` do JS e do python, `attribute` do HTML, `property`/`function` do CSS) casavam a
  corrida de identificador inteira e falhavam no lookahead, e o `at++` re-tentava a corrida a
  partir de cada caractere. Uma cerca com 80 KB de caracteres de palavra sem pontuação (blob
  base64, token minificado) levava **6,2 s** e 160 KB levavam **24,7 s**. Cada gramática ganhou
  uma regra `plain` final que consome a corrida numa passada: os mesmos casos caíram para
  **0,4 ms** (160 KB). No JS a regra `plain` não começa em `$`: um `$` e a corrida de
  identificador seguinte são tokens separados, então `$type`, `$default` e `$this` seguem
  pintados como em `origin/main` (o `$` plain e o nome como keyword).

- **O realce do `CodeBlock` volta a dar o mesmo array de tokens do `origin/main` no código bem
  formado, e acerta o CSS que ele errava (#477).** A regra `plain` que o #477 introduziu partia
  uma corrida de texto em um token por identificador, onde antes era um só, e a gramática de CSS
  pintava a cauda da palavra fora do lugar. Quatro correções, todas com teste próprio em
  `npx vitest run src/components/CodeBlock/tokenize.test.ts`:

  - **Runs de `plain` adjacentes são fundidos** num token só, de volta à forma do `origin/main`:
    `alpha beta gamma` é um `plain` e um `<span data-token="plain">` no DOM, não um por
    identificador.
  - **O CSS casa a palavra inteira onde ela está, sem pintar o que não é propriedade.**
    `property` só casa antes de um `:` que abre valor (espaço, `;`, `}`) e `function` antes de
    `(` — `font-size`, `max-width`, `display`, `min-width` e `translate3d` pintam inteiros, onde
    antes só a cauda depois do hífen (`-size`, `-width`) ou um dígito solto (`translate` + número
    `3` + `d`) saía pintado, e um seletor como `h1` ou `.mt-2` quebrava em `h`+`1` e `.mt`+`-2`.
    Um `#rgb`/`#rrggbb` pinta como número, inteiro. Depois de `.`/`#`/`(`/`,`/`>`/`+`/`~`/`:` o
    `prop:` é seletor, não declaração; e um `:` colado em letra (`li:hover`, `color:red`) é
    pseudo-classe ou declaração compacta — a mesma forma, que só um parser separa — então os dois
    ficam `plain`, como o `origin/main` pintava. Aqui a saída é **melhor** que a do `origin/main`
    (que errava `-size`, `h1`, `.mt-2` e `#fff`): é a exceção assumida ao “igual ao `origin/main`”,
    por isso com teste próprio e esta nota.
  - **Um valor de atributo JSX pode conter um LF cru.** `<input placeholder="Digite seu` + LF +
    `  nome">` volta a ser uma string só: a regra do atributo roda antes das strings JS e casa no
    `=` sem consumi-lo, então o `=` mantém a pontuação. Pelo mesmo limite, um apóstrofo em texto
    JSX (`<p>Don't</p>`) deixou de abrir uma string que ia até o fim da entrada.
  - **`$` dentro de um identificador segue no `plain`.** `foo$this`, `a$true` e `x$1` saem como um
    `plain` inteiro; o `origin/main` pintava `this`, `true` e `1`. Um `$` **inicial** (`$type`,
    `$this`) continua separado — `$` plain + o nome como keyword.

- **A regex de item de lista do `Markdown` é linear numa linha com U+2028/U+2029 (#478).** As
  regex `BULLET`/`ORDERED` deixavam o `\s+` e o `(.*)` disputarem os mesmos espaços; como o
  separador de linha e o de parágrafo não são `\n`, o `.` parava neles e o `$` nunca era
  alcançado, então o motor tentava toda divisão da corrida. Agora só a abertura é casada — o
  separador é `[^\S\n\r]`, todo espaço menos CR/LF — e o conteúdo é fatiado com `slice`, sem
  `.*` para disputar com o separador. O separador largo mantém NBSP, `\f` e um BOM
  inicial contando como lista, igual ao `\s+` antigo. Medido com `performance.now()` em Node
  24 (12/10/2026), em `parseMarkdown`: **57 / 227 / 913 / 3650 ms** a 10 / 20 / 40 / 80 mil
  espaços, cerca de 4× por duplicação; depois, no teto do teste de tempo. A linha cujo
  conteúdo traz U+2028/U+2029 não é item de lista: o `(.*)` antigo parava no separador, nunca
  alcançava o `$`, e a linha ficava parágrafo — e continua parágrafo. U+2028/U+2029 **não**
  são tratados como quebra de linha; `parseMarkdown` quebra só em `\n`/`\r`. Reproduzido em
  `npx vitest run src/components/Markdown/markdown-parse.test.ts` (2 testes de teto de tempo
  falhavam com 1583/1577 ms e agora passam com folga).

### Interno

- **Os tetos dos barrels sobem: CJS de 172,5 para 172,7 kB e ESM de 145,0 para 145,2 kB.**
  As mudanças do `CodeBlock` (#476, #477) e do `Markdown` (#478) mexem pouco na fatia
  pior-caso. Medido com `npx size-limit --json` no build do `main` (CJS **172,46 kB**, ESM
  **144,97 kB**) e no build desta branch (CJS **172,62 kB**, ESM **145,13 kB**) em 12/10/2026, o
  CJS sobe ~0,16 kB e o ESM ~0,16 kB — as regras de CSS do #477 (propriedade inteira + guard de
  seletor) respondem pela maior parte. Os tetos sobem para manter folga sobre o valor medido.
- **Os tetos dos barrels sobem de novo: ESM de 146,0 para 146,2 kB e CJS de 173,6 para 173,8 kB**
  (#498). Medido com `npx size-limit --json` em 12/10/2026, com a `tokenize.ts` do `main` e a desta
  branch na mesma árvore: ESM **145 920 → 146 119 B**, CJS **173 506 → 173 706 B**, fatia do
  `CodeBlock` 2837 → 2859 B. O `main` ficava a 80 B do teto do ESM; os tetos sobem o mínimo para
  caber o valor medido.

## [0.77.0] — 2026-10-12

### Breaking

- **`installRuntimeCache` deixa requisição com `Authorization` fora do cache** (#443). Antes, toda
  resposta `ok` era gravada chaveada só pela URL; medido no Chromium 153 (11/10/2026, harness com SW,
  Cache Storage e IndexedDB reais contra API de fixture em loopback), a conta B offline — ou com a
  rede acima de `networkTimeoutSeconds` — recebia o `GET /api/me` da conta A. Agora a rota deixa a
  requisição autenticada ir à rede sem tocar o cache. Quem dependia do `/api` autenticado offline liga
  **`cacheAuthenticated: true`** na rota: a entrada é gravada com `Vary: Authorization` e só casa com o
  mesmo bearer (medido: B erra, A acerta).
- **`Cache-Control: no-store` nunca é gravado, e `private` só com `cacheAuthenticated`.**
- **`maxAgeSeconds` vale no fallback.** `network-first` e `stale-while-revalidate` devolviam a entrada
  vencida quando a rede falhava; agora ela é miss e a requisição falha.
- **`installBackgroundSync` não grava header de credencial** (#444). `Authorization`, `x-api-key`,
  `x-auth-token`, `x-csrf-token`, `x-xsrf-token` (`DEFAULT_CREDENTIAL_HEADERS`) saem antes do
  IndexedDB; medido antes, o bearer de A ficava em `tempest-bg-sync` depois do logout e o replay o
  enviava ao servidor. No replay o worker pede a credencial atual à página por `postMessage`: sem
  página que responda, a entrada fica pendente (até `maxRetentionMinutes`) em vez de sair sem
  credencial; resposta `null` descarta. `credentialHeaders: []` restaura o comportamento antigo.

### Segurança

- **`release-npm.yml` — o job que pode publicar não roda mais código resolvido do registry
  na hora do release (#451).** Era um job só, com `id-token: write` (Trusted Publishing) e
  `contents: write`, e o checkout deixava o `GITHUB_TOKEN` no `.git/config`. Dentro dele
  rodavam `npm install -g npm@latest`, o `npm install` flutuante do smoke
  (`react@^19 react-dom@^19 react-router@^8 esbuild`) e o `scripts/smoke-vitest.sh`
  (`npx --yes npm@11`, `vite@^8 vitest@^4 happy-dom`) — script de instalação de qualquer um
  desses tinha acesso ao endpoint OIDC. E o `npm publish` de diretório re-rodava o
  `prepublishOnly` inteiro (typecheck + lint + suíte + build) dentro do job, então o tarball
  publicado era um pack **novo**, não o que o smoke testou: no log da v0.76.0 o publish leva
  ~5 min porque roda a suíte de novo. Medido nos logs das runs (`gh api …/actions/jobs/<id>/logs`):
  `npm@latest` já resolvia para o npm **12** nas releases v0.74.0–v0.76.0 (`npm notice run`,
  `allowScripts`), e hoje `npm view npm dist-tags.latest` devolve `12.2.0` — o major mudou
  10 → 11 → 12 debaixo do job sem ninguém escolher. Agora o workflow parte de
  `permissions: {}` e são quatro jobs: `build` (`contents: read`: `npm ci`, gates, build,
  `npm pack` + SHA-256 como output), `smoke` (`contents: read`: as instalações flutuantes),
  `publish` (só `id-token: write`: `npm install -g npm@12.2.0`, a versão exata que publicou as
  três últimas releases, e `npm publish "./<tarball>"`, que não roda script de ciclo de vida —
  conferido com `npm publish <tgz> --dry-run` num pacote-fixture cujos `prepublishOnly`,
  `prepack`, `prepare` e `publish` só imprimem: no diretório os quatro rodam, no tarball
  nenhum) e `release` (só `contents: write`, sem instalar nada). Todo checkout tem
  `persist-credentials: false`, toda action é fixada por SHA (`checkout` v5.1.0,
  `setup-node` v5.0.0, `upload-artifact` v4.6.2, `download-artifact` v4.3.0) e todo job que
  baixa o tarball confere o digest antes de usá-lo. `test/release-workflow.test.ts` fixa
  essas regras: contra o workflow da `main`, 9 dos 10 casos falham. `actionlint` 1.7.12
  (`uvx --from actionlint-py actionlint`) limpo. Docs: `docs/release.md` + `.en.md`.
- **`release-npm.yml` — só uma tag `vX.Y.Z` publica, e tag, npm e GitHub Release apontam
  para o mesmo commit (#452).** O `workflow_dispatch` não tinha restrição: disparado de uma
  branch, o guard de versão era pulado (`GITHUB_REF_TYPE` ≠ `tag`) e a tag saía do
  `package.json` daquela árvore, que ia para o npm com provenance. Reproduzido rodando o passo
  antigo com `GITHUB_REF_TYPE=branch` sobre um `package.json` `9.9.9`: exit 0 e
  `tag=v9.9.9`. Depois, o `gh release create "$TAG"` rodava sem `--target` nem
  `--verify-tag`, e o `gh release create --help` documenta o default: tag inexistente é
  criada "from the latest state of the default branch" — outro commit. Agora o
  `scripts/check-release-ref.sh` reprova, antes de qualquer instalação, o ref que não é tag
  `vX.Y.Z`/`vX.Y.Z-pre`, a tag que não descreve o `package.json` e a tag que não aponta para o
  `GITHUB_SHA` (tag anotada é resolvida para o commit); o re-run manual passa a ser
  `gh workflow run release-npm.yml --ref vX.Y.Z`. O job `release` confere de novo a tag contra o
  SHA via API, cria com `--verify-tag` e só anexa o tarball cujo sha512 é o `dist.integrity`
  que o npm serve, então o `upload --clobber` não troca mais o asset por um build de outra ref.
  O job `publish` roda no environment `npm-release` — sem configuração não barra nada; com
  revisores obrigatórios e o Trusted Publisher do npm amarrado a ele vira o gate humano
  (`docs/release.md` diz como ligar). `test/release-workflow.test.ts` ganhou 10 casos, que
  falham no workflow anterior: 6 executam o guard num repo git descartável (branch, versão
  divergente, tag fora do formato, tag em outro commit, caminho feliz, prerelease anotada).
- **`release-npm.yml` — prerelease vai para o dist-tag `next`, e a recuperação de uma run
  falhada funciona pelos dois caminhos de re-run.** Achados da revisão das duas entradas acima:
  uma tag `v0.77.0-rc.1` era publicada em `latest` (já era assim antes), e virava o default de
  todo `npm install`; agora o `scripts/check-release-ref.sh` emite `dist_tag` (`next` para
  versão com `-`, `latest` no resto), o publish passa `--tag "$DIST_TAG"` e o read-back espera
  esse dist-tag — o GitHub Release continua marcado como prerelease. O read-back do dist-tag
  tinha 12 tentativas (3 min) contra 120 (30 min) da versão; agora as duas esperas, e a leitura
  do `dist.integrity` no job `release` (que era uma chamada única, sem retry, e no `bash -e`
  morria sem `::error::`), usam a mesma janela de 120 × 15 s e erro anotado. O artifact passa a
  se chamar `npm-tarball-<run_attempt>`: com nome fixo, um "Re-run all jobs" colidiria com o
  da primeira tentativa; "Re-run failed jobs" herda os outputs do `build` e baixa o artifact da
  tentativa que publicou. A mensagem de pack divergente deixa de mandar para um caminho que não
  existe e aponta `make releases-sync`. `concurrency` por ref, sem `cancel-in-progress`, enfileira
  um tag push e um dispatch da mesma tag. `test/release-workflow.test.ts` ganhou 8 casos (7
  falham no commit anterior; o oitavo só fixa o formato `@<sha> # vX.Y.Z` das actions).

### Adicionado

- **`persistence.clear({ resetClient: true })` — logout em uma chamada.** Opção nova (tipo
  `OfflineQueryClearOptions`), default `false`: depois de parar a persistência e apagar o
  snapshot, também faz `queryClient.clear()`. O default não toca o `QueryClient` em memória porque
  ele é do app, que pode manter queries públicas e tirar só as do usuário com `removeQueries`.
  `clear()` sem argumento continua funcionando igual. Docs PT-BR/EN em
  `docs/query.md` + `docs/query.en.md`.

- **`createTempestAuth({ onSessionEnd })` — teardown por usuário no logout, na expiração
  automática e na troca de conta (#445).** Roda nos três caminhos, uma vez por sessão, com
  `{ reason: "logout" | "expired" | "switch", user, token, api }` — `api` ainda manda o token da sessão que
  acabou, porque o store já foi limpo. Ordem: supera o refresh em voo → limpa o store (síncrono) →
  roda o hook → navega para `redirectTo` (só no automático, depois do hook). Substitui a receita
  manual de logout de `docs/push.md`, que não cobria a expiração automática. Tipos novos:
  `TempestSessionEnd<TUser>` e `RequestAuthContext`.
- **`login()` por cima de uma sessão viva encerra a anterior com `reason: "switch"`.** Antes, a
  conta nova substituía a anterior sem teardown nenhum, e a inscrição de push e o estado por
  usuário da conta anterior passavam para a nova. Ordem: credenciais novas aceitas → época avança e
  store limpo → `onSessionEnd({ reason: "switch", user/token/api da conta anterior })` → tokens da
  conta nova instalados. Login que falha não toca a sessão anterior nem o refresh em voo dela (antes
  desta versão, a época avançava no começo do `login()`). O hook roda **antes** de instalar a conta
  nova para o teardown terminar antes de as requests dela preencherem cache e filas; o custo é
  `isAuthenticated` em `false` enquanto ele roda. Erro do hook nesse caminho é engolido, e um
  `logout()` sem `await` cujo teardown ainda corre é esperado antes de instalar a conta nova.
- **`SessionSupersededError`** (refresh ou `login()` cuja sessão foi superada antes de terminar) e
  **`WebPushUnsubscribeError`**, exportados da raiz.

- **`clearSessionData()`** (`/sw`) — no logout, apaga todo bucket do Cache Storage menos o precache
  (`tempest-precache-*`) e a fila de background sync. A doc mandava `clearCaches("tempest-")`, que
  não casava com o cache `api` da receita (medido: `deleted []`) e, se casasse, derrubaria o precache.
- **`clearBackgroundSyncQueue(queueName?)`** — apaga a fila de mutações pendentes.
- **`provideBackgroundSyncCredentials(getHeaders, { getPrincipal })`** — lado página do pedido de
  credencial no replay. O worker só aplica os nomes de header que a requisição original carregava.
- **Entrada da fila de background sync com dono.** Com `getPrincipal`, o worker pergunta à aba que
  disparou a requisição quem está logado logo depois de enfileirar (sem atrasar a rejeição do
  `fetch`) e grava uma impressão SHA-256 desse id — nunca o id nem o token — em `owner`. No replay,
  dono diferente do atual descarta a entrada sem enviar: a mutação de A não sai com a credencial de B
  mesmo quando o app esquece `clearSessionData()` no logout (medido no Chromium 153: A enfileira, B
  entra sem limpar, o sync dispara e o servidor não recebe POST). Vale também para sessão por cookie.
  Entrada sem dono (provedor sem `getPrincipal`, ou aba que não respondeu) segue só as regras de
  credencial. `beforeReplay` recebe `owner` no contexto; tipo `ProvideBackgroundSyncCredentialsOptions`.
- **`installBackgroundSync({ credentialHeaders, beforeReplay })`**, `DEFAULT_CREDENTIAL_HEADERS`,
  `BACKGROUND_SYNC_CREDENTIALS_MESSAGE` e os tipos `BackgroundSyncReplayContext`,
  `BackgroundSyncCredentialsRequest`, `BackgroundSyncCredentialsProvider`,
  `ClearSessionDataOptions`, `ClearSessionDataResult`.
- **`RuntimeRoute.cacheAuthenticated`** e **`RuntimeRoute.credentialHeaders`**; tipo `BackgroundSyncOwnerState`.

- **`tempest gen component <Nome>` — pasta de componente modular (#454).** Cria
  `src/components/<Nome>/` com `index.tsx`, `styles.module.css`, `constants.ts`, `utils.ts` e
  `hooks.ts`, todos ligados ao `index.tsx`. O nome é normalizado para PascalCase (`"user card"` →
  `UserCard`) e recusado com o motivo quando não começa com letra, tem caractere fora de letra
  ASCII/dígito/espaço/`-`/`_` ou é nome de dispositivo reservado do Windows (`Con`, `Nul`,
  `Com1`…). O hook é `use<Nome>`, ou `use<Nome>Component` quando colidiria com um hook do React
  (`Memo`). `--out` troca a pasta (padrão `src/components`, onde o alias `@/` do template já
  resolve) e precisa ficar dentro do projeto depois de resolver symlinks; `--out` sem valor é
  erro. Pasta existente é recusada, e `--force` reescreve só os cinco arquivos. Symlink na pasta,
  ou pasta/symlink no lugar de um dos arquivos, é recusado mesmo com `--force`, e tudo é conferido
  antes da primeira escrita. Fora de `src/` a CLI mostra o caminho com aviso em vez do `import`. `tempest new component` é
  alias, com a grafia da issue. A saída passa no `tsc`, no ESLint e no Prettier do template como
  sai — conferido num app de `create-tempest-app` com `tsc -b`, `eslint src`, `prettier --check`
  e `vite build`, e fixado em `bin/lib/component/generate.test.mjs`. Docs em `docs/cli.md`.

- **`safeLinkUrl`, `safeImageUrl` e `safeAttachmentUrl` na raiz (#447).** A allowlist de esquema
  que o `Markdown` já aplicava saiu de `components/Markdown/markdown-url.ts` para
  `utils/safe-url.ts` e virou export público, mais um terceiro helper para arquivo:
  `safeAttachmentUrl` aceita `http`, `https`, `blob`, relativa e `data:image/` raster, e devolve a
  URL como veio (normalizar apaga espaço de nome de arquivo). Doc em `docs/utilities.md`.

- **`exchangeOAuthCallback`, `readOAuthCallbackParams` e `OAuthCallbackError` — o `state` do
  OAuth não fica mais para trás no callback (#449).** `readOAuthCallbackParams()` devolve `code`
  **e** `state` do redirect ou lança `OAuthCallbackError` (`reason`: `"provider_error"`,
  `"missing_state"`, `"missing_code"`) antes de qualquer requisição.
  `exchangeOAuthCallback(api, provider, options?)` (opções `prefix`, `search`, `signal`) repassa os dois para
  `GET {prefix}/oauth/{provider}/callback` do `tempest-fastapi-sdk` com `credentials: "include"`
  (o cookie `HttpOnly` do `state` é a outra metade da comparação), `skipAuth` e `retry: false`.
  A comparação — `hmac.compare_digest`, uso único, TTL `AUTH_OAUTH_STATE_TTL_SECONDS`, amarrada
  ao provider — já existe no `make_auth_router` do backend, que é quem sorteia o `state`; o
  navegador não lê o cookie, então gerar ou conferir `state` no cliente não acrescentaria nada
  nesse fluxo, e o backend não aceita `code_verifier` (sem PKCE a encaminhar).
  Medido com a receita antiga de `docs/oauth.md` sob `useOAuthCallback` + `fetch` stub:
  `/callback?code=ATTACKER_CODE` (sem `state`) e `/callback?code=ATTACKER_CODE&state=forged`
  terminavam em `status=success` com `POST … body={"code":"ATTACKER_CODE"}` — o `state` nunca
  saía do navegador. Com o helper, o primeiro é recusado sem requisição e o segundo chega ao
  backend como `…/auth/oauth/google/callback?code=ATTACKER_CODE&state=forged`, onde o `401` do
  state forjado aparece uma vez, sem refresh nem `onUnauthorized`
  (`src/oauth/callback.test.tsx`). Receita e JSDoc do `useOAuthCallback` reescritos; docs em
  `docs/oauth.md` + `.en.md`. Custo, com `npx size-limit` (main `a188917` × esta branch): barrel ESM
  140 075 → 140 258 B (teto 140,2 → 140,3 kB), barrel CJS 167 085 → 167 358 B (teto 167,2 →
  167,4 kB); os dois tetos contam também o `encodeIdSegment` do #438 (ESM 139 861 → 140 075 B,
  CJS 167 019 → 167 085 B, ainda dentro dos tetos antigos).
  Lendo `window.location`, o leitor também tira `code` e `state` da barra de endereço com
  `history.replaceState` (mantém os outros params, o hash e o `history.state`; limpa mesmo quando
  recusa o callback), para o código não ficar no histórico nem no `Referer`; `scrubUrl: false`
  desliga (`src/oauth/callback.scrub.test.ts`). Trade-off documentado em `docs/oauth.md` +
  `.en.md`: o contrato do `make_auth_router` é `GET` com `code`/`state` na query, então a URL
  entra no access log do backend — o método não muda, e a doc orienta mascarar os dois na rota. A limpeza da URL e o
  ref de opções do hook custam +146 B no barrel ESM (140 258 → 140 404 B, teto 140,3 → 140,5 kB)
  e +185 B no CJS (167 358 → 167 543 B, teto 167,4 → 167,6 kB), medido com `npx size-limit`.

- **`Toast` ganha slot de ícone (`icon`, `iconLabel`) e alinhamento de texto (`align`)** (#453).
  `ToastOptions.icon?: ReactNode` renderiza o asset do app numa coluna `leading` à esquerda do
  texto, com `<img>`/`<svg>` em qualquer nível limitados a 32px sem distorcer, e ícone e texto centrados na
  vertical entre si. O slot é decorativo (`aria-hidden`) por padrão — quase sempre repete o
  título, e uma imagem sem rótulo na região `aria-live` seria lida como "imagem" ou pelo nome do
  arquivo; `iconLabel` o expõe como `role="img"` com aquele nome. O wrapper é `inert` (por
  callback ref: o React 18 descarta `inert={true}` e o 19 descarta `inert=""`), então o slot é
  para ícone, não para controle — nada nele entra na ordem de `Tab`. Nó que não renderiza nada
  (`null`, booleano, `""`, `[]`, fragment vazio) conta como sem ícone. `align: "start" | "center"`
  (novo tipo `ToastAlign`) fica em `"start"` por padrão: o texto centralizado pedido pela issue
  virou opção, porque num toast empilhado e com descrição de duas linhas a borda comum à
  esquerda é o que mantém a leitura. Toast sem ícone mantém o layout e o tamanho para texto
  curto (com texto longo, ver o botão de fechar em Corrigido); `variant`, `duration` e a fila
  não mudam.
- Custo, medido com `npx size-limit --json` em `origin/main` × branch: fatia "typical app"
  11 727 → 11 866 B (teto 11,8 → 11,9 kB), barrel ESM 139 861 → 139 962 B (teto 140,2 KB
  mantido), barrel CJS 167 019 → 167 232 B (teto 167,2 → 167,3 KB) e `styles.css` 30 474 →
  30 567 B (teto 30,5 → 30,6 kB).

### Alterado

- **`persistQueryClientOffline`: o handle fica encerrado depois de `clear()` (#440).** Antes, o
  mesmo handle continuava gravando depois do `clear()`; agora `restore()`/`flush()` viram no-op e
  mudanças no cache não são mais persistidas. **Migração:** app que guarda a `persistence` no
  nível do módulo e a reaproveita depois do login para de persistir — crie um handle novo a cada
  sessão (exemplo `startSession`/`endSession` em `docs/query.md`). Em build de dev, o primeiro
  `restore()`, `flush()` ou query adicionada/atualizada num handle encerrado gera um único
  `console.warn` (gated por `isDevBuild()`).
- **`clear()` é ordenado entre handles da mesma `databaseName` + `key`.** Enquanto um `clear()`
  roda, o `restore()` e as gravações de um handle novo esperam ele terminar — um logout não
  aguardado seguido de login não hidrata mais o snapshot anterior nem tem a primeira gravação do
  novo usuário apagada. Se o delete do IndexedDB rejeitar, `resetClient: true` limpa o
  `QueryClient` mesmo assim e a rejeição chega a quem chamou.

- **`TempestAuth.logout` agora devolve `Promise<void>`** (era `() => void`). O store continua limpo
  de forma síncrona, antes do primeiro `await`; a promise resolve quando o `onSessionEnd` terminou e
  rejeita com o erro dele. Chamar sem `await` segue funcionando.

  **Migração:** nada é obrigatório — quem chama `auth.logout()` sem usar o retorno compila e se
  comporta igual (o store é limpo na hora). Ajuste só se:

  - o lint do app tem `@typescript-eslint/no-floating-promises`: troque `auth.logout()` por
    `await auth.logout()` ou `void auth.logout()`;
  - o app tipou um campo como `logout: () => void` e atribui um tipo que espera **exatamente**
    `void` de volta (ex.: implementa a interface `TempestAuth` à mão) — passe a devolver
    `Promise<void>`;
  - o app espera o teardown antes de navegar ou recarregar: use `await auth.logout()`, que agora
    só resolve depois do `onSessionEnd`.

- **`ApiClientConfig.refresh` recebe `(context: RequestAuthContext)`** e
  **`onUnauthorized` recebe `(response, context)`**, com o `token` e a `epoch` com que a tentativa
  rejeitada saiu; **`ApiClientConfig.getSessionEpoch`** é a opção nova que fornece a época.
  `onUnauthorized` que lança `SessionSupersededError` faz a request rejeitar com ele. Funções sem
  esses parâmetros continuam atribuíveis — nenhum chamador quebra.
- **Budgets do `size-limit` sobem pelo que os bytes compram** (medido com `npx size-limit`, `main`
  × branch): `slice: http client` 4,57 → 4,69 kB (teto 4,6 → 4,8 kB) — `SessionSupersededError`, o
  contexto da tentativa (`token` + `epoch`) em `refresh`/`onUnauthorized`; `slice: typical app`
  11,73 → 11,79 kB (teto 11,8 → 11,9 kB); barrel ESM 139,86 → 140,52 kB (teto 140,2 → 140,8 kB);
  barrel CJS 167,02 → 167,82 kB (teto 167,2 → 168 kB).

- **Tetos dos barris no `size-limit`: ESM 140,2 → 140,7 kB, CJS 167,2 → 167,7 kB.** Medido com
  `npx size-limit` depois de `npm run build`, brotli: `main` 139,86 / 167,02 kB → #437 (parser
  linear + teto de aninhamento) 140,29 / 167,38 → #446 (neutralização de fórmula no CSV) 140,37 /
  167,30 → #447 (`safe-url` público + linha de anexo) 140,62 / 167,63. E a fatia `{ Chat }` (com
  mídia e menu inline): 11,2 → 11,4 kB, `main` 11,12 → 11,38 kB — o `safe-url` entra inteiro no
  caminho da linha de anexo (#447). Os bytes compram os três guards.

- **`toCsv`/`downloadCsv` neutralizam fórmula por padrão — CSV injection (#446). Muda a saída
  padrão.** Campo de texto (e cabeçalho) que começa com `=`, `+`, `-`, `@`, TAB ou CR sai com `'` na
  frente, a lista da OWASP. Ficam de fora a célula `number`, o texto que é só número (`"-5"`,
  `"-1.234,56"`, `"+42"`) e o `"-"` sozinho, placeholder comum de "sem valor" que não tem operando
  para ser fórmula. Medido convertendo cada CSV com o LibreOffice 26.2 headless
  (`soffice --headless --infilter="CSV:59,34,76,1" --convert-to fods`) e lendo o `table:formula`
  de cada célula:

  | Entrada                             | Sem prefixo        | Com prefixo                  |
  | ----------------------------------- | ------------------ | ---------------------------- |
  | `=1+2`                              | fórmula, valor `3` | texto `'=1+2`                |
  | `=HYPERLINK("http://…/?d="&A1,"x")` | fórmula            | texto                        |
  | `+55 (11) 99999-9999`               | texto              | texto `'+55 (11) 99999-9999` |
  | `@maria`                            | texto              | texto `'@maria`              |
  | `-`                                 | texto              | texto `-` (isento)           |
  | TAB + `=1+1`                        | texto              | texto `'` + TAB + `=1+1`     |
  | espaço + `=1+1`                     | texto              | texto (não é gatilho)        |
  | `\n=1+1` (campo entre aspas)        | texto              | texto (não é gatilho)        |

  O LibreOffice só avaliou o `=`; `+`, `@` e TAB continuam no gatilho porque Excel e Google Sheets
  os leem como início de fórmula (não medido aqui, sem Excel no ambiente). Espaço e quebra de linha
  antes do `=` leram como texto e não entraram.

  **Migração:** quem exporta CSV para o importador de outro sistema, e não para a planilha de uma
  pessoa, passa `{ neutralizeFormulas: false }` (novo em `CsvOptions`) e recebe os bytes de antes.

- **`buildPath` customizado do data provider recebe o `id` já codificado (#438).** Desde o
  `encodeIdSegment`, todo `id` chega ao `buildPath` como um segmento pronto
  (`encodeURIComponent`, sem `""`/`"."`/`".."`). **Migração: remova o encode do seu `buildPath`;
  o id já chega codificado.** Quem mantiver `encodeURIComponent(id)` codifica duas vezes —
  `"a/b"` vira `a%252Fb` e o backend recebe outro id. Antes:

  ```ts
  buildPath: (resource, id) =>
    id == null ? `/api/${resource}` : `/api/${resource}/${encodeURIComponent(String(id))}`,
  ```

  Depois:

  ```ts
  buildPath: (resource, id) => (id == null ? `/api/${resource}` : `/api/${resource}/${id}`),
  ```

### Corrigido

- **`persistQueryClientOffline`: `clear()` no logout não é mais desfeito, e o cache do usuário
  anterior não volta no próximo boot (#440).** Antes, `clear()` só apagava a linha do IndexedDB; o
  timer de escrita e o subscribe no cache continuavam, e `save()` serializa o `QueryClient` inteiro.
  Uma escrita pendente na última janela de throttle, ou qualquer evento de cache depois do logout
  (a primeira query do próximo usuário), regravava as respostas de quem saiu, e o `restore()` do
  boot seguinte as hidratava. Reproduzido em `src/query/offline-persistence.test.ts` antes da
  correção (`npx vitest run src/query/offline-persistence.test.ts`: 4 de 8 testes novos falhando,
  com `expected { owner: 'user-a', secret: 'A' } to be undefined`). Agora `clear()` é terminal
  para o handle: cancela o timer, para o subscribe, espera a escrita em voo e só então apaga a
  linha; `restore()`/`flush()` viram no-op depois dele; é idempotente e seguro em paralelo. Para
  persistir a próxima sessão, crie um handle novo depois do login.

- **Refresh em voo não reinstala mais a sessão depois do logout nem troca a conta logada (#435).**
  Cada refresh do `createTempestAuth` fica amarrado a uma época de sessão, incrementada pelo
  `logout()` e por um `login()` com credenciais aceitas; cada época tem sua própria fila. Refresh que resolve (ou
  falha) depois que a época acabou descarta os tokens e rejeita com `SessionSupersededError`, que o
  `createApiClient` repassa **sem** chamar `onUnauthorized` — a correção ingênua com `throw`
  derrubaria a conta recém-logada. Request que saiu com o token de uma sessão encerrada e volta 401
  é recusada do mesmo jeito, em vez de ser repetida como a conta atual. Medido com
  `npx vitest run src/auth/create-tempest-auth.epoch.test.ts` (backend de duas contas com o refresh
  preso num gate): antes, `logout()` durante o refresh terminava com `token: "A-tok-2"`,
  `isAuthenticated: true` e a request pendente respondida como A; `logout()` + `login(B)` terminava
  com `user: B` e `token: "A-tok-2"`, e a request seguinte saía como A; uma request de A atrasada
  depois do login de B era repetida como B. Depois, os três rejeitam com `SessionSupersededError` e B
  mantém `B-tok-1`/`B-ref-1`.
- **Três 401 da mesma expiração gastam um refresh, cheguem juntos ou escalonados.** O
  `createTempestAuth` não passava `getToken` à fila, então só colapsava 401 sobrepostos no tempo:
  três requests expiradas com respostas a 0/20/40 ms gastavam **3** refreshes (mesmo teste acima);
  agora gastam 1. O 401 cujo token já foi trocado pela mesma sessão só repete.
- **`createRefreshQueue({ getToken })` deixava de renovar quando o token que ele emitiu expirava.** A
  fila pulava o refresh enquanto o token do último refresh continuasse no store — e um token expirado
  continua no store com a mesma string. Plugada no `createApiClient`, todo token emitido por refresh
  virava irrenovável: o 401 pulava o refresh, a repetição falhava e `onUnauthorized` encerrava uma
  sessão saudável. Medido com `npx vitest run src/auth/refresh-queue.test.ts`: 1 refresh para 2
  expirações antes, 2 depois. A fila agora recebe do cliente o token com que a request falhou e
  compara com ele; chamada à mão, sem contexto, mantém o comportamento anterior.
- **`WebPushClient.unsubscribe()` libera a inscrição do navegador mesmo quando o `DELETE` no
  backend falha (#445).** Antes, um `onUnsubscribe` rejeitado abortava antes de
  `PushSubscription.unsubscribe()` — e ele rejeita justamente no fim da sessão, quando o token já
  sumiu (reproduzido: DELETE → 401, `subscription.unsubscribe` nunca chamado). Agora o backend é
  chamado primeiro, o navegador é liberado **sempre**, e a falha do backend sobe como
  `WebPushUnsubscribeError` (com `subscription`, `browserUnsubscribed` e `cause`) depois da
  liberação. `usePushSubscription` passa `subscribed` a `false` nesse caso. A doc de push, que
  chamava a ordem antiga de "lado seguro do erro", agora compara os dois custos: linha órfã some no
  próximo envio com `404`/`410`; inscrição viva entrega as notificações da conta para o próximo
  usuário do navegador.

- **Corridas de sessão achadas em review do próprio ciclo** (todas medidas com um teste que falhava
  antes, em `src/auth/create-tempest-auth.races.test.ts` e
  `src/push/web-push-client.unsubscribe.test.ts`):
  - `login()` cujo POST estava em voo durante um `logout()` instalava a conta mesmo assim — agora
    rejeita com `SessionSupersededError` e não instala nada;
  - a repetição de A depois do refresh que voltava 401 após `logout()` + `login(B)` encerrava a
    sessão de B — o cliente agora lê a época de cada tentativa (`getSessionEpoch`) e o
    `onUnauthorized` recusa a tentativa de uma sessão encerrada com `SessionSupersededError`;
  - `onSessionEnd` que aguardava `auth.api` travava o `logout()` para sempre (o 401 sem token
    encerrava a sessão de novo e esperava o próprio hook) — enquanto um hook roda, o encerramento
    automático e um `logout()` sem sessão não esperam o teardown, e só a chamada que encerrou a
    sessão navega para o `redirectTo`. O `login()` continua esperando o teardown em andamento (um
    hook que chama `auth.login()` trava: dentro do hook, use só `session.api`);
  - `logout()` sem `await` cujo hook lançava engolia o erro em silêncio — agora vira
    `unhandledrejection`;
  - request sem token que voltava 401 depois do login de B renovava e, na falha, encerrava B — agora
    só rejeita com o 401;
  - `WebPushUnsubscribeError` com o navegador falhando junto do backend saía como `DOMException` cru
    e perdia o `endpoint` — agora é sempre `WebPushUnsubscribeError`, com `cause` sendo um
    `AggregateError` dos dois erros.
    Os conjuntos de tokens emitidos/aposentados, que cresciam a cada refresh numa sessão longa, foram
    removidos: a época lida na saída de cada tentativa cobre o que eles cobriam.

- **`createAppErrorReporter` — relato enfileirado nunca sai com o token de quem logou depois (#441).**
  O token era resolvido no flush para a fila inteira, e a fila sobrevive ao logout: um erro de A
  enfileirado offline saía com `Authorization: Bearer <B>` depois que B logava no mesmo navegador,
  e o backend atribuía a B a mensagem, o contexto e a stack de A. Cada entrada agora carrega
  `session`, uma impressão digital de mão única (FNV-1a, 64 bits) do token em vigor no `report()` —
  nunca o token —, e só sai com Bearer quando o token do envio é esse mesmo; caso contrário sai
  anônima. Um refresh entre erro e envio também manda o relato anônimo: a atribuição se perde,
  nunca vai para a pessoa errada. Nova opção **`getPrincipal`** (id estável e não secreto, gravado
  como `owner`), que **não** libera o Bearer — um store de usuário atrasado em relação ao login
  mandaria o relato de A com o token de B — e só alimenta **`foreignReports: "anonymous" | "drop"`**
  (padrão `"anonymous"`). `"drop"` descarta todo relato que não se prova do principal atual (de
  outro, de ninguém ou desconhecido) e só vale com `getPrincipal`: sem ele, divergência de token
  não prova dono alheio e o relato sai anônimo (um `console.warn` único em dev avisa). `clear()` interrompe um flush em andamento e
  descarta relatos esperando um `getToken` assíncrono; esse `getToken` tem prazo de 5 s, então
  nem o relato nem o flush travam. Um `getPrincipal` que devolve algo que não é string/número vale
  "ninguém". Entradas persistidas antes desta versão saem anônimas (ou descartadas com `"drop"`).
  Relatos idênticos com carimbos diferentes não se fundem no contador. Regressões em
  `src/telemetry/app-error-reporter.test.ts`. Docs PT-BR/EN em `docs/telemetry.md` +
  `docs/telemetry.en.md`.
  Custo medido com `npx size-limit` sobre `npm run build` (main → este commit): fatia
  `createAppErrorReporter` 1,60 → 2,31 kB brotli (com o aviso de dev), por isso o teto da fatia
  sobe de 2 KB para 2,4 KB; barril ESM 139,86 → 140,42 kB e CJS 167,02 → 167,71 kB, com os tetos dos barris em
  140,6 KB e 167,9 KB.

- **Revisão da fila de background sync** (#444), cada item com teste que falhava antes:
  - **Entrada gravada antes do fix** (bearer em texto puro) não é mais reenviada como estava: o banco
    sobe para a versão 2 e a migração apaga os headers de credencial do disco na primeira abertura; o
    replay aplica a lista de novo. Medido no Chromium 153: antes saía `Bearer OLD-0.76`, agora nada.
  - **Dono que não pôde ser registrado falha fechado.** Sem resposta, erro, aba sumida ou entrada
    legada viram `ownerState: "unknown"`, que só sai com resposta de aba sem principal. Antes a entrada
    ficava sem dono e saía com o token de quem logasse depois (medido: `Bearer B`; agora nada).
    `getPrincipal`/`getHeaders` que lançam respondem `{ error: true }` em vez de fechar a porta.
  - **Várias abas:** o worker pergunta a todas em paralelo, com um prazo único, e usa a resposta cujo
    dono bate — antes a primeira aba (de outra conta) descartava a mutação.
  - **Resposta sem um header removido mantém a entrada pendente**, em vez de sair anônima e sumir no 401.
  - **Replay single-flight** por fila: `sync`, `periodicsync` e o fallback do Safari juntos não enviam
    a mesma mutação duas vezes (bug anterior a esta versão).
  - **`clearBackgroundSyncQueue()` alcança o que está em voo**: o replay confere cada entrada no banco
    antes de enviar, e uma requisição que falha depois da limpeza não é gravada (época no store `meta`).
    Passa a esvaziar a fila em vez de apagar o banco.
  - Em build de desenvolvimento, aviso no console quando nenhuma página responde por uma credencial.
- **Runtime cache:** o gate de requisição autenticada usa a lista de headers de credencial
  (`RuntimeRoute.credentialHeaders`, default `DEFAULT_CREDENTIAL_HEADERS`), não só `Authorization`, e o
  opt-in faz `Vary` em cada um. A revalidação do `stale-while-revalidate` e a rede que perdeu para o
  `networkTimeoutSeconds` vão para `event.waitUntil`.
- **Template PWA:** `src/pwa.tsx` instala `provideBackgroundSyncCredentials` a partir de `@/stores/auth`
  (com `getPrincipal`); o comentário do `sw.ts` explica que GET com bearer não entra no cache sem
  `cacheAuthenticated`.
- **Doc:** limites explícitos — sessão por cookie depende de `Cache-Control` do servidor e de
  `clearSessionData()`; credencial na URL ou no corpo é gravada como foi enviada.

- **`maxAgeSeconds` não vencia nada numa API de outra origem.** A idade vinha do header `Date`, que
  resposta CORS não expõe (medido: `headers.get("date")` → `null` cross-origin). A entrada agora
  carrega a hora da gravação em `x-tempest-cached-at`; entrada antiga sem o carimbo cai no `Date`.
- **A fila de background sync preserva o modo `credentials`** da requisição original, para API com
  sessão por cookie reenviar com cookie.
- **Template PWA e doc nomeiam os caches `tempest-api`/`tempest-media`**, e a doc troca a limpeza de
  logout por `clearSessionData()`.

- **`tempest gen api` não copia mais texto do spec OpenAPI cru para o TypeScript gerado (#434).**
  Uma tag ou `summary` com `*/` fechava o comentário e rodava código no import do `service.ts`
  (reproduzido: `globalThis.PWNED_TAG`/`PWNED_SUMMARY` = 1); um path ou `$ref` hostil fazia o
  mesmo pelo template literal da URL e pelo nome do schema. O escape agora é centralizado em
  `bin/lib/openapi/escape.mjs` e escolhido pela posição: comentário perde quebra de linha e `*/`,
  segmento de path é texto escapado do template literal, `pattern` vira
  `new RegExp(JSON.stringify(p))`. Nome de schema/`$ref` ou parâmetro de path que não é identificador
  (`{user-id}`, `user.Response`, `User-Out`) **vira identificador** — camelCase para parâmetro,
  PascalCase para tipo, `_` para palavra reservada ou dígito inicial — e o nome original continua
  valendo onde importa em runtime (placeholder da URL, chave de objeto). Dois nomes que viram o
  mesmo identificador lançam erro citando os dois; `{placeholder}` não declarado também. Spec
  legítimo gera o mesmo código, exceto `pattern`, que sai como `new RegExp("...")` no lugar do
  literal `/.../` (mesma regex). Tag que vira slug com dígito inicial (`2fa`) e
  `operationId` só com símbolos/dígitos agora geram classe e método válidos. Testes em
  `bin/lib/openapi/generate.hostile.test.mjs` executam a saída numa VM. Nomes que o gerador
  já usa também são tratados: parâmetro de path `body`/`params`/`S` vira `<nome>Param`,
  `operationId` `constructor`/`api` vira `constructor2`/`api2`, schema chamado `ApiClient`,
  `OffsetPage`, `CursorPage`, `Promise`, `Record`, `z` ou `S` ganha `_`, `eval` e `arguments`
  contam como reservados, e duas tags com o mesmo nome no barrel (`user 1`/`user1`) são
  recusadas. `pattern` que não compila como regex falha a geração citando schema e propriedade, em
  vez de quebrar o app no import. U+2028/U+2029 em enum, chave, `default` e `pattern` foram
  conferidos com `tsc` e passam sem escape extra.
- **`create-tempest-app .` não escreve mais através de symlink do destino (#436).** Em modo merge,
  um `src -> ../fora` fazia `mkdir`/`cp` seguirem o link e sobrescreverem `fora/main.tsx` (e
  criarem mais nove arquivos lá) sem reportar nada; um `package.json` que fosse link também era
  mesclado no alvo. Agora todo caminho do destino passa por `lstat` antes da escrita: symlink é
  pulado e listado como existente, e a escrita confere que o diretório pai real fica dentro do
  `realpath` da raiz. O passe `fixDotfiles` saiu: a cópia já grava `_gitignore` como `.gitignore`,
  então ele só renomeava o `_gitignore` do próprio usuário por cima de um `.gitignore` dele. Testes
  em `bin/create-tempest-app.e2e.test.mjs`. A janela entre a checagem e a escrita (TOCTOU) fica
  como risco aceito, registrada na docstring.

- **Anexo de arquivo do `Chat` não vira mais `href` `javascript:` (#447).** A linha de download
  renderizava `<a href={attachment.url} download>` sem allowlist. Medido: com `react-dom` 18.3.1
  (`renderToStaticMarkup` num fixture com `react@18.3.1`), o `href="javascript:..."` saía literal; com
  `@playwright/test`, clicar um `<a href="javascript:void(document.title='x')" download>` mudou o
  título no Chromium 153 e no Firefox 155 — o `download` não impede. A suíte roda React 19.2.8, que
  troca o `href` por um stub que lança erro, e é por isso que o teste afirma que a linha **não é
  link**, não que o React a neutralizou. Agora a URL passa por `safeAttachmentUrl` e a recusada
  vira a mesma linha sem link. O `src` de imagem, vídeo e áudio fica como está: medido nos mesmos
  dois navegadores, `<img>`, `<video>` e `<audio>` com `src="javascript:..."` não executam.
- **`Markdown` (e o corpo do `AIChat`) não trava mais a aba com texto hostil (#437).** A regex de
  heading `/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/` tinha backtracking cúbico: `"# a" + " ".repeat(n) +
"b"` custava 82 ms com n = 1000, 2,0 s com 3000 e 4,8 s com 4000, a cada render, também dentro de
  citação e lista. Agora só o marcador de abertura é regex e o fechamento sai por `trimEnd` — a
  mesma linha com 50 000 espaços parseia em 0,3 ms. A varredura do mesmo módulo achou o padrão em
  mais cinco lugares, todos corrigidos e fixados em teste com teto de 250 ms (o caso mais lento leva
  ~35 ms sob instrumentação de cobertura): abertura de fence (` ``` ` + 20 000 espaços + `!`: 362 ms
  → 0,3 ms), linha delimitadora de tabela (`- |` + 50 000 espaços: 1,2 s → 0,1 ms), quebra forçada
  `/ {2,}$/` e a regra inline `^ {2,}\n` (parágrafo com 50 000 espaços internos: 1,1 s → 0,3 ms), e
  link/imagem/autolink sem fechamento, que reescaneavam até o fim a partir de cada abertura
  (`"[".repeat(50000)`: 605 ms → 8 ms; cada regra inline agora só roda no próprio primeiro
  caractere). E um defeito que não é regex: citação e lista aninhadas recursavam sem limite, e `"-
".repeat(20000)` lançava `RangeError: Maximum call stack size exceeded` de dentro do componente —
  o aninhamento agora para em 32 níveis e o resto vira parágrafo, sem perder texto. Medido em Node
  24 com `performance.now()` em volta de `parseMarkdown` (script bundlado com `esbuild`). Os casos
  de heading com fechamento `#`, níveis 1–6, `#` sozinho e `#título` (não são heading) seguem iguais
  e estão fixados em teste.

- **`useOAuthCallback` entrega o resultado em StrictMode e com re-render durante a troca.** O
  cleanup do efeito marcava a execução como cancelada e o `ref` de "já rodou" impedia a segunda:
  no remount simulado do StrictMode (dev) e em todo re-render do pai com `exchange`/`onSuccess`/
  `onError` inline, a única troca era descartada, `onSuccess` nunca rodava e o hook ficava em
  `"pending"` para sempre — com o `code`, que é de uso único, já gasto. Agora as opções ficam
  num ref com o valor mais recente, o efeito não tem dependências, a troca roda uma vez por
  montagem lógica e o resultado só é descartado se o componente estiver desmontado quando ele
  chega; o `onSuccess`/`onError` chamado é o mais recente. Antes: 3 de 4 testes de
  `src/oauth/use-oauth-callback.lifecycle.test.tsx` falhavam (StrictMode sucesso, StrictMode
  erro, re-render); depois, 4 de 4. A doc afirmava "roda uma vez, mesmo em StrictMode" —
  reescrita em `docs/oauth.md` + `.en.md`.
- **Data provider — o `id` não sai mais do próprio segmento do path (#438).** `getOne`,
  `getMany`, `update` e `deleteOne` interpolavam o `id` cru em `/{resource}/{id}`, e o
  `buildApiUrl` resolvia `..` e cortava a query no primeiro `?`: com `baseURL`
  `https://app.example.test/api`, `getOne("posts", "../../admin/users")` enviava
  `GET https://app.example.test/admin/users` com o Bearer, `deleteOne("posts", "../users/7")`
  virava `DELETE …/api/users/7` e `update("posts", "7?role=admin")` virava
  `PATCH …/api/posts/7?role=admin`. Agora todo `id` passa pelo novo `encodeIdSegment`
  (`encodeURIComponent` + rejeição de `null`, `undefined`, `""`, `"."` e `".."` com `TypeError`,
  antes de qualquer requisição — `null`/`undefined` viravam `/posts/null` e `/posts/undefined`): os mesmos ids vão para `…/api/posts/..%2F..%2Fadmin%2Fusers`,
  `…/api/posts/..%2Fusers%2F7` e `…/api/posts/7%3Frole%3Dadmin`; id comum (`42`, UUID) segue
  idêntico. Medido com `createApiClient` + `fetcher` stub, antes × depois, em
  `src/data/create-data-provider.path.test.ts`. **Efeito em `buildPath` customizado:** o
  override passa a receber o `id` já codificado — quem já fazia `encodeURIComponent(id)` nele
  deve remover, ou `%2F` vira `%252F`. `encodeIdSegment` é exportado para quem monta path com id
  de fora chamando o `createApiClient` direto. Docs em `docs/data-provider.md` + `.en.md`.

- **`createPeerMesh`: `stop()` é terminal — oferta que chega depois do hang-up não reabre o microfone
  e a câmera (#442).** Antes, `accept()`/`addPeer()` ignoravam a flag `stopped` e `stop()` não
  esquecia as tracks locais: uma oferta atrasada (de um ex-participante, ou de qualquer um que a
  sinalização repassasse) criava um `RTCPeerConnection` novo, anexava mic e câmera ainda vivos e
  respondia, enquanto a mesh seguia reportando `closed`. Medido em Chromium real com dois peers
  (`--use-fake-device-for-media-stream`, sinalização local): depois do `stop()`, o peer atrasado via
  o link `connected` com `mic` e `cam` e recebia ~65 kB/s; com a correção, nenhuma conexão é aberta
  e o delta é 0. Agora `accept`, `addPeer`, `setLocalTrack` e `applyQuality` viram no-op depois do
  `stop()`, `stop()` limpa as tracks e é idempotente, e toda continuação de negociação (`offer`,
  `answer`, criação do link) re-confere que o link ainda é o vivo antes de seguir — sem `answer` nem
  `onNotice("offer_failed")` espúrios para um link que o `stop()`/`removePeer()` fechou no meio de um
  `await`. As tracks em si não são paradas: pertencem ao chamador. O duplo de teste
  `FakePeerConnection` agora rejeita negociação depois de `close()` com `InvalidStateError`, como o
  browser. Docs PT-BR/EN em `docs/webrtc.md` ("Encerrar é definitivo").
- **`createPeerMesh`: negociação interrompida por `stop()`/`removePeer()` não rejeita mais o
  `accept()`.** Um `setRemoteDescription`/`createAnswer`/`setLocalDescription` em voo quando o link
  fecha é rejeitado pelo browser com `InvalidStateError` (ou nunca resolve, como o Chromium foi
  medido fazendo); no primeiro caso o `accept()` rejeitava e, ligado como `void mesh.accept(m)`,
  virava unhandled rejection. Agora a rejeição de um link que já não está vivo é engolida, e a de um
  link vivo continua sendo relançada. O `FakePeerConnection` ganhou `hold`/`release()` e
  `closeMode: "reject" | "hang"` para os testes cobrirem os dois comportamentos em cada passo.
- **`createPeerMesh`: nada chega ao app depois do `stop()`.** `removePeer` e o
  `onconnectionstatechange` de uma conexão fechada disparavam `onPeers([])` depois do stop; e o
  evento atrasado de uma conexão já removida podia derrubar o link novo re-adicionado com o mesmo id.
- **`createPeerMesh({ stats })`: amostra de uma conexão substituída não cai no peer novo, e um
  `getStats()` rejeitado não derruba o tick.** A conferência depois do `await` agora é por
  identidade do link, não por id; e cada link é amostrado no seu próprio `try`, então uma conexão
  fechando no meio não gera unhandled rejection nem deixa as outras sem medição.
- **`createPeerMesh`: `addPeer` com `addTransceiver` lançando não deixa link pendurado.** Antes o
  link entrava no mapa antes dos transceivers, e todo `addPeer` seguinte com o mesmo id virava
  no-op; agora a conexão é fechada, o erro é relançado e o id fica livre.
- **`createPeerMesh`: `setLocalTrack` sobreposto no mesmo slot termina na última chamada.** Um
  desmute com `replaceTrack` ainda em voo podia terminar depois do mute seguinte, deixando o
  microfone enviando enquanto a mesh achava o slot vazio. As escritas agora são enfileiradas por
  slot, e cada uma publica o que o slot contém quando roda. A escrita inicial das tracks num link
  novo (offerer no `addPeer`, answerer ao aplicar a oferta) entra na mesma fila, então um mute
  disparado enquanto o link anexava o microfone também tem a última palavra.
- Custo, medido com `npx size-limit --json` em `origin/main` × esta branch (min + brotli): fatia
  `createPeerMesh` 3164 B → 3392 B (+228 B, teto 3,3 kB → 3,4 kB); barrel ESM 139 861 B → 140 195 B
  (+334 B, dentro do teto); barrel CJS 167 019 B → 167 169 B (+150 B, dentro do teto).

- **Revisão do #439 e do #448, cada item com teste que falhava antes da correção.**
  `tempestCsp`: um `connect-src 'none'` declarado (ou herdado de `default-src 'none'`) não é mais
  substituído pelas origens resolvidas; elas ficam de fora e o build lista cada uma num aviso (o teste
  que fixava a substituição foi invertido, com o porquê no nome). Fontes em `directives` para uma
  diretiva declarada não entram e geram aviso, em vez de sumir em silêncio; `false` em `directives`
  agora remove a diretiva declarada. Script inline passa a ser julgado pelo `script-src-elem`
  declarado, que é quem governa `<script>`: o hash não vai mais para um `script-src` que não decide
  nada, e o aviso dispara. `prefetch-src` entrou na tabela de fallback, que agora cita a lista do CSP3
  §6.8.3 e o motivo de cada entrada além dela; medido antes, a falta dele não afrouxava política
  nenhuma — só mudava a base de `directives: { "prefetch-src": [...] }` de vazia para a herdada.
  `pixPayload`: o valor é conferido depois do `toFixed(2)`, então `amount: 0.004` lança em vez de
  emitir `54="0.00"`; texto fora do conjunto de caracteres comum do EMV (ASCII imprimível) lança em
  qualquer TLV, como a chave `joão@exemplo.com` que antes entrava. `parsePixPayload` conta o tamanho
  de cada TLV em caracteres, como o EMV define, e lê um template com texto não ASCII sem desalinhar.

- **`tempestCsp` não afrouxa mais uma CSP declarada ao preencher diretivas que caíam no
  `default-src` (#439).** Com `<meta http-equiv="Content-Security-Policy" content="default-src 'none';
style-src 'self'">` e um `<script>` inline, o build emitia `script-src 'self' 'wasm-unsafe-eval'
'sha256-…'`, `img-src 'self' data: blob:`, `connect-src 'self' blob: data:`, `worker-src 'self'
blob:` e o resto dos defaults — cada um mais permissivo que o `'none'` herdado; com
  `default-src 'self'`, o mesmo, mais `style-src 'self' 'unsafe-inline'`. Agora a diretiva que o app
  não declarou, mas já governa pela cadeia de fallback do CSP3 §6.8.3 (`img-src` → `default-src`,
  `worker-src` → `child-src` → `script-src` → `default-src`), fica de fora e continua herdando: sem
  hash inline, sem `'wasm-unsafe-eval'`, sem `data:`/`blob:`. O `connect-src` parte do valor herdado
  e ganha só as origens resolvidas (se o herdado é `'none'`, nada entra e o build avisa); fontes passadas em `directives` também somam ao herdado, não aos
  defaults. Default que só restringe (`object-src 'none'`, `base-uri`, `form-action`) continua
  entrando. Script inline que a política declarada bloqueia vira aviso no build, com o hash para
  colar — antes ficava liberado em silêncio. Semântica completa numa tabela em `docs/csp.md`
  (`.en.md`). Reproduzido com 5 testes em `src/vite/tempest-csp.test.ts` que falhavam na `main`.
- **`parsePixPayload` recusa payload com duas leituras (#448).** Com CRC válido (quem monta o
  payload recalcula), a `main` devolvia `amount: 1` para a tag `54` repetida (`1.00` e `1000.00`),
  a primeira chave para duas subtags `01` na `26`, `kind: "static"` para uma `26` com chave e URL, e
  lia a tag `54` com `Number()`: `1e3` → `1000`, `-1` → `-1`, `0x10` → `16`, `,5` → `NaN`. Agora
  lança `PixError` em ID repetido na raiz (regra que o manual do BR Code do Bacen v2 cita do EMV®
  QRCPS-MPM) e dentro das tags `26` e `62`, em `26` com `01` e `25` juntos, e em `54` fora do formato
  EMV — só dígitos e um `.` decimal (`"98."` vale), até duas casas (unidade menor do BRL na ISO
  4217), até 13 caracteres (Tabela 1 do manual). Zero (`"0"`, `"0.00"`) é lido como `amount: 0`, porque o
  manual do Bacen traz `"0"` como exemplo da tag `54`; o `pixPayload` continua recusando valor não
  positivo. O CRC continua obrigatório, e a
  doc deixa de apresentá-lo como prova de autoria: ele detecta corrupção. Tabela das recusas em
  `docs/br-pagamentos.md` (`.en.md`); 24 casos novos em `src/br/pix.test.ts`, 15 falhavam na `main`.

- **Botão de fechar do `Toast` encolhia com texto longo.** O bloco de texto e o botão dividiam o
  encolhimento do flex, e uma descrição de duas linhas espremia o botão de 22px para 16–17px
  (medido em Chromium headless, 390px e 1280px, galeria `#modal`, com o CSS da 0.76.0 reaplicado
  por override). O botão agora é `flex: 0 0 auto`, e o texto quebra palavra longa
  (`overflow-wrap: anywhere`) em vez de empurrá-lo para fora.
- **Doc do `Toast` afirmava `aria-atomic="true"`** no container; o código usa `"false"` desde que
  a pilha deixou de ser relida inteira a cada toast novo. A frase agora diz o que o componente
  faz, nas duas línguas.

### Interno

- **Lockfile: `brace-expansion` 5.0.9 → 5.0.12, `fast-uri` 3.1.7 → 3.1.8 e `source-map-js`
  1.2.1 → 1.2.2, só dependência de desenvolvimento (#450).** Bump mínimo, dentro dos ranges
  que já estavam declarados (`npm update brace-expansion fast-uri source-map-js`): o
  `package.json` não muda, e o lockfile muda só essas três entradas. O `npm audit fix`
  sugerido na issue foi descartado porque arrastava junto o `@microsoft/api-extractor`
  7.59.0 → 7.59.4 e a árvore `@microsoft/*`/`@rushstack/*` dele. O `source-map-js` (via
  `vite` → `postcss`, `jsdom` → `css-tree` e `@vitest/coverage-v8`) não estava na issue: o
  advisory GHSA-68fv-2mgg-jv7q saiu depois dela. Medido com `npm audit` e
  `npm audit --omit=dev`:

  | Lockfile | `npm audit`                             | `npm audit --omit=dev` |
  | -------- | --------------------------------------- | ---------------------- |
  | antes    | 7 (2 high, 5 moderate)                  | 0                      |
  | depois   | 4 moderate, todos a mesma cadeia abaixo | 0                      |

  O que sobra é o `sprintf-js` (GHSA-hp3w-g68c-fv3c, faixa afetada `*`: **nenhuma** versão
  corrigida existe), puxado por `@microsoft/api-extractor` → `@rushstack/ts-command-line` →
  `argparse@~1.0.9`. A única saída que o `npm audit fix --force` oferece é rebaixar o
  api-extractor para 7.7.8, o que quebraria o rollup de tipos — fica registrado, sem ação, até
  o upstream publicar correção. Nada disso chega ao consumidor.

## [0.76.0] — 2026-10-10

### Adicionado

- **Subpath `tempest-react-sdk/neural` — RNNoise (supressão neural de ruído) como peer opcional.**
  `isNeuralSuppressionSupported`, `prepareNeuralSuppressor` e `createNeuralSuppressor` rodam o
  modelo numa `AudioWorklet` em contexto de 48 kHz e devolvem um `MediaStreamTrack` denoised para
  publicar no lugar da captura — separa a voz de teclado, ventoinha e trânsito com o modelo em vez
  do gate de ruído estacionário do `noiseSuppression` nativo. O consumidor serve os três assets
  (módulo do worklet + dois `.wasm`, via `?url`), o load-once e o registro por contexto ficam na
  lib; `createNeuralSuppressor` devolve `null` (não lança) quando o contexto não roda a 48 kHz ou o
  grafo não pôde ser construído. `@sapphi-red/web-noise-suppressor@^0.4.1` é dependência opcional —
  só entra no bundle de quem importa o subpath. Segue o precedente do `vision`/`onnxruntime-web`:
  runtime pesado nunca bundlado. Docs PT-BR/EN em `docs/neural.md` + `docs/neural.en.md`.

## [0.75.0] — 2026-10-04

### Adicionado

- **Tom `default` — um trecho de uma superfície invertida volta aos tokens da página (#420).**
  `data-tempest-tone="default"` (ou `<Section tone="default">`) dentro de uma seção
  `tone="inverse"` devolve os tokens da página ao trecho — um `Card` branco num hero navy. Volta
  ao tema **atual**, não ao claro fixo: claro, escuro, um subtree escuro, a marca de um
  `createTheme` e os overrides do `:root` do app. Medido em Chromium headless (`@playwright/test`,
  28 valores computados de um `Card`, um `Input` e um `Button`, dentro do trecho × fora da
  seção): antes, 25 de 28 diferiam no claro e 18 de 28 no escuro; agora 0 nos dois, e
  `e2e/inverse-default-tone.spec.ts` afere isso na gallery. Custom property herda do pai, então
  escopar o bloco invertido para longe do trecho (`@scope … to …`) não muda nada (os mesmos
  25 de 28); a solução guarda o valor da página em gêmeos `--tempest-default-*` onde cada tema é
  declarado e o trecho os lê de volta. Rejeitadas por medição: um bloco por tema com os valores
  do SDK (+1257 B brotli, e 3 de 28 errados com override de marca) e o trecho nos seletores do
  `colors.css` (+15 B para **todo** app, mesmos 3 de 28). Custo, com `npx size-limit`:
  `styles/inverse.css` 834 → 1655 B (teto 1 → 1,7 kB); `tokens.css` e `styles.css` com os mesmos
  bytes; `{ createTheme }` 3346 → 3386 B (o repasse dos seletores — o código das regras mora no
  gerador, `src/theme/inverse-restore.ts`); barrel CJS 166 248 → 166 758 B (teto 166,4 → 166,8 KB).
  `createInverseSurface` aceita `selector` e `page` e devolve `rules`, que o `createTheme`
  preenche com o seu `inverseSelector`, `selector` e `darkSelector`.
- **`Navbar` e `AppBar` ganham `tone="inverse"` — barra na cor da marca com os componentes de
  dentro invertidos (#419).** O tom escreve `data-tempest-tone="inverse"` na barra e a pinta com o
  `--tempest-bg` da superfície invertida, então `Button` primário, link, `ghost`, ícone, texto
  `muted` e anel de foco passam a ser medidos contra o fundo. Medido no Chromium (harness Vite com
  `src/`, porta 5419, 390 e 1280 px, página clara e escura, `transition` desligada): azul do SDK —
  fundo `#042e75`, texto/link/rótulo 12,71, `muted` 9,60, anel 6,95; `#facc15` gerado com
  `createInverseSurface` — fundo `#facc15`, 11,59 / 8,82 / 6,40. Antes, com `tone="primary"` no
  azul do SDK (claro): link 1:1, `Button` primário da cor da barra (1:1), `muted` 1,59, anel 1,41;
  no escuro, 1 / 1 / 1,72 / 1,45.
- Decisão medida, contra a proposta da issue: `tone="primary"` **não** passou a inverter. O fundo
  da superfície invertida não é sempre o `500` — no `#0066ff` é o `800` (`#042e75`) —, então
  inverter o `primary` repintaria toda barra existente. E só acrescentar o atributo quebra: dentro
  da superfície `--tempest-primary` é a cor de ação, e a barra medida saiu `#ffffff` no azul do SDK
  (`#101828` no `#facc15`). `tone="primary"` fica igual à 0.74.0: 16 capturas (390 e 1280 px,
  claro e escuro, com e sem a folha, SDK e `#facc15`) idênticas byte a byte antes e depois.
- Sem a folha `styles/inverse.css` nem `createTheme({ inverse: createInverseSurface })`,
  `tone="inverse"` cai nos tokens da página (`--tempest-bg`/`--tempest-text`): texto 17,75:1 no
  claro e 17,51:1 no escuro — legível, só não na marca.
- Custo, medido com `npx size-limit`: +0,10 kB br no barrel ESM e +0,21 kB no CJS — a classe e o
  atributo em dois componentes. Com o ciclo inteiro na `main`, o barrel mede 139,86 kB (ESM) e
  167,02 kB (CJS, teto 167 → 167,2 KB); `styles.css` 30,47 kB (teto 30,5).
- Gallery: exemplo `Navbar na cor da marca` na seção `nav-extra` e um `AppBar tone="inverse"` na
  seção `navigation`.

### Corrigido

- **`Button` em `loading` mantém o nome acessível (#416).** O rótulo era escondido com
  `visibility: hidden`, que tira o texto da árvore de acessibilidade: o controle era anunciado
  como "botão" ou "link" sem nome. Medido em Chromium headless (`@playwright/test`,
  `getByRole` + `ariaSnapshot`): antes, `getByRole("button", { name: "Salvar" })` achava **0**
  nos modos `<button>`, `href` e `ButtonSlot`; agora acha 1 em cada, e o snapshot lê
  `button "Salvar" [disabled]`. O rótulo passa a sumir só da pintura (`opacity: 0` +
  `pointer-events: none`): a largura não muda ao entrar e sair do loading (`offsetWidth`
  76/116/105/40/147 px nos cinco casos medidos, antes, durante e depois), o texto continua fora
  da seleção (`user-select: none` do botão) e fora do hit-test, e em `forced-colors: active` o
  `opacity` é preservado — o rótulo não reaparece sob o spinner. O spinner segue `aria-hidden`:
  o nome é só o rótulo, e o estado vem de `aria-busy` + `disabled`. Alcança quem usa `Button`
  por dentro (`InstallButton`, `ConfirmDialog`, `Wizard`, `ModalsManager`).
  `Button.loading-name.test.tsx` aplica a folha real no jsdom e reprova 5 de 5 contra o CSS
  anterior.
- **Anel de foco — 22 folhas desenhavam o foco na cor da marca em vez de
  `--tempest-focus-ring-color` (#418).** A issue contou 24 anéis em 13 arquivos
  (`grep -rc "outline: 2px solid var(--tempest-primary)" src`); a varredura por seletor de
  `:focus` achou 35 pontos em 22 arquivos, em quatro formas: os 24 `outline` (`AIChat`,
  `Carousel`, `Chat`, `FilterBar`, `ImageCropper`, `Markdown`, `Menubar`, `NavigationMenu`,
  `NotificationCenter`, `Tour`, `Transfer`, `VirtualTable`, `IconPicker`); o `stroke` de foco do
  `BrazilMap` (estado e marcador) e do `TrajectoryMap`; o fallback
  `var(--tempest-focus-ring-color, var(--tempest-primary))` de `FloatingActionButton`,
  `ListTile`, `NavigationRail`, `PasswordInput` e `PinInput`, morto porque os dois tokens vêm da
  mesma folha (agora `currentColor`, como o reset); e três regras que tiravam o `outline` e
  marcavam o foco só com borda ou tinta da marca — `Dropzone`, a caixa do compositor do `AIChat`
  e o resultado do `MunicipalitySearch`, que ganham o anel. Os anéis seguem o padrão dos
  demais componentes: largura, cor e offset por token; os que eram internos (offset negativo,
  dentro de área com rolagem) ficam internos com `calc(var(--tempest-focus-ring-width) * -1)`.
  A largura passa de 2px fixos para o token (3px). Medido no Chromium, gatilho do `Menubar`, de
  `main` para cá: claro 4,83 → 6,82:1, escuro 5,28 → 7,64:1, superfície invertida 12,71 →
  6,95:1 (o `--tempest-primary` lá é branco, então o anel antigo não reprovava — a divergência da
  issue não aparece no tema do SDK) e `createTheme({ primary: "#facc15" })` **1,53 → 5,39:1**, que
  é onde o defeito estava. Ficam na marca, por não serem foco: a barra de não lida do
  `NotificationCenter`, a linha marcada do `CodeBlock`, o alvo de soltura do `Kanban` e o
  destaque do `Tour`. Guard em `src/styles/focus-ring.usage.test.ts`, que reprova 40 + 38
  seletores contra a `main`.
- **`<Section>` renderizado no servidor sai com `aria-labelledby` (#425).** O `SectionHeader`
  registrava o `id` do título no `Section` por efeito, e no servidor não roda efeito:
  `renderToString(<Section><SectionHeader title="T" /></Section>)` saía com
  `<section>` sem atributo nenhum e `<h2 id="_R_0_">` (medido na 0.74.0, React 19), uma
  `<section>` sem nome até a hidratação. Agora o `Section` é dono do `id` (`useId`, igual no
  servidor e no cliente) e o escreve no primeiro render; o primeiro `SectionHeader` com `title`
  **na ordem de render** o põe no próprio título, e o registro por efeito continua sendo a
  fonte depois de montar (desmontar passa a vez ao próximo, `aria-label`/`aria-labelledby` do
  consumidor vencem, `Section` aninhado é nomeado pelo próprio cabeçalho). Com dois
  `SectionHeader` na mesma `Section`, o primeiro em ordem de render leva o `id`, o segundo
  fica com o próprio — no HTML do servidor e depois da hidratação, sem warning
  (`hydrateRoot` + espião de `console.error` em `SectionHeader.test.tsx`). Dois casos o
  servidor não tem como saber, porque o `<section>` é escrito antes dos filhos, e ambos se
  resolvem na hidratação sem mismatch: sem título nenhum, o atributo do HTML aponta para um
  `id` inexistente até sair (Chromium 153, árvore de acessibilidade via CDP: o mesmo `generic`
  sem nome de uma `<section>` sem atributo, axe sem violação); com `id` explícito no primeiro
  `SectionHeader`, o atributo passa para esse `id`.
- **`MunicipalitySearch` utilizável só por teclado (#426).** Medido em Chromium headless
  (gallery buildada, `#brazil-map`, busca `sa`): `Tab` a partir do campo levava o foco ao
  primeiro resultado, o timer de 120 ms do `onBlur` desmontava a lista e o foco caía no
  `<body>` — escolher só dava com `Enter` mais rápido que o timer; `↓`/`↑`, `Enter` e `Esc`
  não faziam nada (lista continuava aberta, `aria-activedescendant` ausente). A suspeita da
  issue estava certa e o defeito era maior: não havia modelo de teclado nenhum, e cada resultado
  era um `<button>` na ordem de `Tab` dentro de um `<li>` (filho inválido de `listbox`). Agora o
  teclado é o do `Combobox`: o foco fica no campo, `↓`/`↑` movem o resultado ativo via
  `aria-activedescendant`, `Enter` escolhe, `Esc` fecha (com `preventDefault` só com a lista
  aberta, para não fechar o `Modal` em volta) e `Tab` vai ao próximo controle fechando a lista.
  O timer saiu: um `mousedown` na lista mantém o foco no campo, então o clique não corre contra
  o blur. Depois, no mesmo browser: `Tab` → próximo controle da página, lista fechada;
  `↓ ↓ ↑ Enter` → escolhe o 2º resultado; `Esc` → lista fechada, foco no campo; clique → escolhe.
- **`Combobox` e `MultiSelect` fecham a lista quando o foco sai do campo (#430).** Medido em
  Chromium headless (`@playwright/test`, Vite dev servindo `src/`, `portal` ligado e desligado):
  `Tab` e `Shift+Tab` levavam o foco ao controle vizinho e deixavam a lista aberta por cima dele,
  com `aria-expanded="true"` num campo sem foco, até um clique fora — e o `Escape` não fechava
  mais, porque quem ouve a tecla é o campo. No `MultiSelect`, `Shift+Tab` parava no `×` do último
  chip com a lista aberta. Um clique na mensagem de lista vazia jogava o foco no `<body>` com a
  lista ainda aberta. E o `aria-activedescendant` que o cabeçalho dos dois arquivos citava não
  existia: as setas moviam o destaque sem nada anunciado ao leitor de tela. Agora a lista fecha
  quando o foco vai do campo para qualquer elemento fora dela, um `mousedown` em qualquer ponto da
  lista mantém o foco no campo, e cada opção tem `id` apontado por `aria-activedescendant`
  enquanto a lista está aberta. Depois, no mesmo browser: `Tab` → próximo controle, lista fechada;
  `Shift+Tab` → controle anterior (ou o `×` do chip), lista fechada; clique numa opção → escolhe,
  foco no campo; clique fora e `Escape` inalterados. `Command` não tem o defeito (medido: é diálogo
  com foco preso, `Tab` não sai), nem `TimePicker` (colunas inline, sem lista que abre e fecha).
  Guards em `Combobox.focus-exit.test.tsx` e `MultiSelect.focus-exit.test.tsx`, que reprovam 16
  de 24 casos contra a `main`.

## [0.74.0] — 2026-10-04

### Adicionado

- **Superfície invertida, opt-in — seção na cor da marca com todo token de cor redefinido e
  medido (#409).** `<Section tone="inverse">` ou `data-tempest-tone="inverse"` em qualquer
  elemento pinta o fundo na marca e redefine os 96 tokens de cor que os componentes leem
  (superfícies, bordas, três níveis de texto, ação e estados, `soft`, foco, seleção, rampa
  `primary-*`, status, gráfico, sintaxe, sombras). Só existe para quem pede: a folha
  `tempest-react-sdk/styles/inverse.css` traz o bloco do azul do SDK, e
  `createTheme({ primary, inverse: createInverseSurface })` gera o da marca (`inverseSelector`
  escopa) e devolve os valores em `theme.inverse`. Sem nenhum dos dois, o atributo não casa com
  nada e a seção fica com os tokens da página — medido no browser, título 17,75:1 e descrição
  7,69:1 no claro (17,51 e 9,11 no escuro). Reprodução do override manual da issue sobre navy
  `#1e2a5a` (`createInverseSurface` + `contrastRatio`): os tokens herdados davam `text-subtle`
  2,75:1, `danger` 2,12:1, `selected-indicator` 2,01:1 e texto branco num `Card` 1,05:1. Agora,
  em 14 marcas (`src/theme/inverse-surface.test.ts`): texto ≥ 7:1, `muted` ≥ 4,5:1 nas quatro
  superfícies **e** num brilho 0,1 OKLCH mais claro que o fundo (o gradiente da landing de
  origem derrubava `subtle` a 3,64:1), `subtle` ≥ 4,5:1, anel ≥ 3:1, rótulo do botão ≥ 4,5:1
  nos três estados. No browser (Chromium, gallery buildada, 390 e 1280 px, claro e escuro,
  idênticos): azul do SDK — fundo `#042e75`, título 12,71, muted 9,60, subtle 7,28, anel 6,95;
  navy da landing `#03184b` — 16,99 / 10,62 / 6,63 / 6,31, e sobre o brilho `#122d70` 8,03 /
  5,01 / 4,77.
- Decisões medidas, contra a proposta da issue: o fundo **não** é sempre o `500` — é o `500`
  quando ele carrega os três níveis de texto, senão o degrau mais próximo que carrega (6 de 14
  marcas ficam no `500`; o `#0066ff` vai ao `800`, porque branco sobre ele mede 4,83:1). As
  superfícies elevadas ficam **mais fundas** que o fundo, não mais claras (mesmas 6 de 14, e os
  roxos param no `700` em vez do `800`). Os valores são literais, então a seção é **igual no
  tema claro e no escuro**. Tokens sólidos, não alfa sobre branco.
- Por que opt-in, medido com `npx size-limit`: dentro do `colors.css`, o bloco levava a base
  `tokens.css` + `scoped.css` de 3,05 para 3,44 kB br em todo app; como flag do `createTheme`, o
  gerador levava `{ createTheme }` de 3,18 para 4,86 kB. Agora a base volta a 3,05 kB,
  `styles.css` a 30,43 kB, `{ createTheme }` fica em 3,35 kB (+0,17: o renderizador e os tipos;
  novo check com teto de 3,5 kB) e a folha opt-in mede 0,83 kB (teto 1 kB). A folha fica fora do
  `styles.css` também, para haver uma regra só em toda forma de importar o SDK. O barrel inclui o
  gerador por exportá-lo: ESM 137,63 → 139,27 kB (teto 139,4) e CJS 164,48 → 166,25 kB (teto
  166,4).
- `createTheme` sem `inverse` emite o mesmo de antes: dois blocos, sem campo `inverse` no
  resultado.
- **`SectionHeader` e `Section` — o cabeçalho do `Page` como componente público (#410).**
  Uma página com várias seções precisa de um `<h1>` e vários `<h2>` com o mesmo visual, e o
  cabeçalho só existia preso ao `Page` (sempre `<h1>`). O `SectionHeader` recebe `eyebrow`,
  `title`, `description`, `actions`, `level` (1–6, default `2`; só semântica, o visual não
  muda), `align` (`"start"` | `"center"`) e `id` (gerado com `useId` quando ausente, posto no
  título). O `Section` renderiza `<section>` e liga o `aria-labelledby` ao título do
  `SectionHeader` de dentro por contexto, então a seção vira `region` com nome sem passo
  manual — medido em Chromium headless na gallery: as duas seções do exemplo saem como
  `region "O que podemos desenvolver"` e `region "Como trabalhamos"`.
- O `Page` passa a renderizar o cabeçalho com `SectionHeader level={1}`, sem mudança de API
  nem de visual: as 12 capturas dos `<main>` da seção Layout (390 e 1280 px, claro e
  escuro) saem byte a byte idênticas antes e depois, e as métricas computadas de cada nó do
  cabeçalho (posição, tamanho, fonte, margens, cor) também. A única diferença no DOM é o
  `id` gerado no `<h1>`.
- O `.sectionHeader` interno do `FormSection` **não** foi unificado: o título de um grupo de
  campos é `text-lg`/semibold com `space-3` abaixo, contra `text-2xl`/bold com `space-5` do
  `SectionHeader`. Unificar mudaria todo formulário existente ou pediria uma variante de
  tamanho usada só por ele.
- **`Reveal` — conteúdo que entra ao chegar na viewport (#408).** Fade/deslize ao rolar sobre o
  `useIntersectionObserver`, com `variant` (`fade`, `up`, `down`, `left`, `right`, `scale`),
  `delay` e `duration` em ms (custom properties `--tempest-reveal-delay`/`-duration`, default
  nos tokens `--tempest-duration-slower` + `--tempest-ease-*`), `as` polimórfico (`"li"` dentro
  de lista), `once` (default `true`), `threshold` e `rootMargin`. As três armadilhas da issue
  são código, não aviso: `prefers-reduced-motion: reduce` fixa o conteúdo visível e parado em
  CSS; sem `IntersectionObserver` o elemento fica em `data-state="static"` (visível); e um
  elemento mais alto que a viewport tem o threshold reescalado pela fração máxima alcançável.
  Medido em Chromium headless (Playwright, viewport 1280×900, 04/10/2026) contra a gallery
  buildada, pelo mesmo método do `e2e/reveal.spec.ts` (que fixa os quatro critérios da issue):
  um bloco de 1980 px tem razão máxima 0,454, então um `IntersectionObserver` cru com
  `threshold: 0.5` só entrega a observação inicial e nunca revela; o `Reveal` com
  `threshold={0.5}` fica escondido com 440 px visíveis e revela com 460 px (metade da viewport =
  450). Escalonamento com `delay={index * 90}`: as quatro entradas começam a 83/83/100 ms uma da
  outra (quantização de frame). Sem `RevealGroup` — o índice do `map` já dá o escalonamento.
- **Gallery: seção `reveal`** (67 seções), com lista escalonada, as seis variantes e o bloco
  mais alto que a tela.

- **`Button` com `href` e `ButtonSlot` para o botão que navega (#407).** O `Button`
  renderizava sempre `<button>`, e um CTA que leva a algum lugar ("Fale conosco" no
  WhatsApp, `mailto:`, "Ver planos") saía como `<a><Button /></a>` (HTML inválido, dois tab
  stops) ou como `onClick={() => location.assign(url)}` (sem clique do meio, Ctrl+clique,
  "abrir em nova aba" nem prévia da URL). Agora:
  - **`href`** no `Button` renderiza `<a>` com as mesmas classes de todas as variants e
    sizes; `target` e `rel` são repassados, e `target="_blank"` ganha `noopener noreferrer`
    sozinho, somado aos tokens do consumidor sem duplicar.
  - **`ButtonSlot`** (novo) aplica classes, props e `ref` do botão ao único filho, no padrão
    `asChild`/Slot: `<ButtonSlot><Link to="/x" /></ButtonSlot>` troca a rota do react-router
    sem reload, e o SDK não importa o router. O Slot é local
    (`src/components/Button/slot.ts`), sem dependência nova: é um merge de props e uma
    composição de refs, e o `@radix-ui/react-slot` poria os bounds dele em todo consumidor.
    Um `className` em função (o do `NavLink`) continua função.
  - **Por que componente e não prop `asChild`:** uma prop é desvio em tempo de execução que o
    bundler não remove. Com `asChild` dentro do `Button`, a fatia `{ Button }` media 1,71 kB
    brotli; com o Slot num export separado, mede **1,21 kB** (`npx size-limit`), e o
    `ButtonSlot` sozinho mede 1,54 kB. Os ~360 B restantes sobre os 853 B da `0.73.0` são o
    `href` (~220 B, medido removendo o ramo), o `forwardRef` e o `aria-busy`.
  - **Link desabilitado ou em loading** recebe `aria-disabled="true"`, `role="link"` e
    `tabIndex={-1}`, perde o `href` e tem clique e clique do meio cancelados. No
    `ButtonSlot` em volta de um `Link`, o `href` é do `Link` e fica; o clique segue
    bloqueado, porque o `Link` pula a navegação de um evento já prevenido.
  - **Tipos por modo**: `ButtonProps` vira a união de `ButtonAsButtonProps` e
    `ButtonAsLinkProps` (exportadas, com `ButtonBaseProps` e `ButtonSlotProps`); `type` só
    existe no modo `<button>`, e o `ref` é `HTMLButtonElement` ou `HTMLAnchorElement`
    conforme o modo. O `Button` passa a encaminhar `ref` (`forwardRef`) — no React 18 ele
    não chegava ao `<button>`.
  - `InstallButton` herda só o modo `<button>` (`Omit<ButtonAsButtonProps, …>`): o clique
    dele é ação, não navegação. `CopyButton` e `FloatingActionButton` não estendem
    `Button`.
  - **Tetos do `size-limit`** (`npx size-limit`, `main` com `SectionHeader` e `Reveal` + esta
    mudança): `{ Button }` 853 B → 1,21 kB (teto 1,5 → 1,3 kB); typical app 11,73 kB (11,5 →
    11,8 kB); barril ESM 137,05 → 137,63 kB (137,2 → 137,8 kB); barril CJS 163,46 → 164,48 kB
    (163,5 → 164,7 kB).
    Check novo para `{ ButtonSlot }`: 1,54 kB, teto 1,65 kB.

### Alterado

- **Tetos do barrel no `size-limit`: ESM 136,5 → 137,2 kB, CJS 163 → 163,5 kB.** Com
  `SectionHeader` e `Reveal` juntos, o barrel mede 137,05 kB (ESM) e 163,46 kB (CJS); a fatia
  `{ Reveal }` sozinha mede 839 B brotli (`npx size-limit`, `main` + esta mudança).

### Corrigido

- **`styles` — o `Navbar` sticky não some mais depois de uma tela de rolagem (#406).** O reset
  fixava `height: 100%` no `#root`, o que fazia do `#root` o containing block de um `Navbar`
  colocado direto nele: a barra grudava só até o fim dos primeiros 900px e saía da tela
  (`top: -417px` com `scrollY` 1261, Chromium e Firefox a 1440×900). A proposta da issue —
  só `min-height: 100%` — consertava a barra e colapsava todo shell de altura percentual
  (`Page` 900px → 271px, `Resizable` → 24px, um `<div style="height: 100%">` → 120px). O
  reset agora dá `min-height: 100%` ao `#root` e a altura fixa só quando ele tem um único
  filho (`:where(#root:has(> :only-child))`), que é o caso do shell de tela cheia; uma barra
  sticky sempre tem irmão. Trocar o `display` do `#root` para grid/flex foi medido e
  descartado: encolhe o filho com `margin: 0 auto` (600px → 32px). Efeito colateral medido:
  um shell curto com um overlay `position: fixed` de terceiro como irmão no `#root` deixa de
  preencher a viewport (900px → 212px); os overlays do SDK vão por portal e não contam.
  Fixado em `e2e/reset.spec.ts`, que reprova 3 de 5 casos contra o CSS anterior.
- **`AppShell` — o `Navbar` sticky dentro do shell nunca grudava (#406).** O wrapper da
  `navbar` era um bloco da altura da barra, então o containing block do `Navbar` sticky
  tinha 56px e a barra rolava com a página (`top: -1261px` com `scrollY` 1261), com ou sem
  a cadeia de altura. O wrapper agora é `display: contents`: a barra se prende ao shell, e
  `sticky={false}` no `Navbar` continua valendo.
- **`vite` — os helpers de `tempest-react-sdk/vite` não exigem mais o `@vitejs/plugin-react`
  (#401).** O `create-vite-config` importava o plugin React no topo do módulo, e como todo
  helper do subpath sai pelo mesmo barril, um projeto sem esse peer opcional não carregava
  nem uma config que só usava `tempestVitest()` ou `tempestCsp()`:
  `ERR_MODULE_NOT_FOUND: Cannot find package '@vitejs/plugin-react'`. O `createViteConfig`
  agora carrega o plugin com `import()` dinâmico, como uma promise em `plugins`, que o Vite
  resolve antes de usar — a função continua síncrona e é a única que precisa do peer.
- **O smoke de release cobre um consumidor sem `@vitejs/plugin-react`.** O
  `scripts/smoke-vitest.sh` instalava o plugin e usava o `createViteConfig`, por isso não via
  o caso. O segundo cenário usa só o `tempestVitest()` e falha contra o `0.73.0` publicado
  com o mesmo `ERR_MODULE_NOT_FOUND`; contra o tarball com a correção, os dois cenários passam.
- **`Timeline` — o marcador volta a ter cor, e `Modal size="2xl"`/`"3xl"` volta a ter teto de
  largura (#405).** O build publica as chaves de CSS module só em camelCase
  (`localsConvention: "camelCaseOnly"`), e o código lia a grafia crua:
  ``styles[`marker-${marker}`]`` e `styles.size2xl` eram `undefined` no `dist/`, então
  todo marcador saía transparente (`background-color: rgba(0, 0, 0, 0)`, medido no Chrome
  sobre a 0.73.0) e os dois tamanhos maiores do `Modal` ficavam sem teto de largura
  (`max-width: none`, contra `1280px`/`1440px`). As chaves
  publicadas eram `markerPrimary`… e `size2Xl`/`size3Xl`; o `Timeline` agora resolve a cor
  por um `Record<TimelineMarker, string>` e as regras usam a mesma grafia da chave.
  Quatro referências a regras que nunca existiram saíram sem efeito visual:
  `Timeline` `connector`, `Collapsible` `open`, `AIChat` `streamingTurn` e `MapMarkers`
  `markers`.
- **Guard de chave de CSS module no `dist/`.** O `scripts/check-dist-guards.mjs`
  (`postbuild`) confere, para cada `import styles from "./X.module.css"` de `src/`, que
  todo `styles.nome` e `styles["literal"]` existe no objeto exportado por
  `dist/…/X.module.js`, e reprova template com `-` ou `_` no texto fixo. Os testes
  unitários não viam o defeito porque o Vitest não processa CSS por padrão e devolve a
  própria chave para **qualquer** chave de CSS module — `styles.connector` virava a classe
  `"connector"` no teste. Medido: 1121 leituras em 139 imports resolvem; sobre o código da
  0.73.0, o guard reprova os sete casos acima.
- **`Button` em `<a>` resiste à regra de link do app.** `.button` é uma classe (0,1,0) e
  `a:hover { color }` é (0,1,1): o template React do Vite traz exatamente essa regra, e o
  rótulo de um link-botão `primary` ficava `#535bf2` sobre o fundo primário no hover. As
  variants passam a declarar a cor como `--_tempest-button-fg`, reafirmada em
  `a.button:is(:link, :visited, :hover, :active, :focus, :not([href]))` (0,2,1). O `<button>`
  computa a mesma cor de antes.
- **`Button` com `loading` seta `aria-busy="true"`,** como a doc de `actions` sempre afirmou —
  o atributo nunca era renderizado.

## [0.73.0] — 2026-10-03

### Alterado

- **`vision` — vendor atualizado de `ort-vision-sdk-web@0.11.0` para `0.12.0`.** Abaixo do
  `onnxruntime-web` 1.22, o runtime não informa os shapes de entrada e saída da sessão
  (`inputMetadata` / `outputMetadata` vêm `undefined`; medido upstream em 1.17.3, 1.18.0,
  1.19.2, 1.20.1 e 1.21.0). As tarefas caíam em silêncio no tamanho de entrada padrão (640 /
  224): um modelo exportado em outro tamanho quebrava no `predict()` com
  `Got invalid dimensions for input`, e um modelo sem `names` saía com as 80 classes COCO.
  A vision agora lê esses shapes do próprio `.onnx` quando o runtime não informa.
- **Peer `onnxruntime-web`: `>=1.17.0` → `>=1.22.0`**, o mesmo piso do `ort-vision-sdk-web`
  0.12.0, que é a primeira versão que a suíte upstream testa contra o runtime real. Vale
  para `/vision` e `/tabular`: abaixo de 1.22 o `/tabular` também não lê quantas features o
  modelo declara (`declaredFeatures` devolve `null`). Para atualizar:
  `npm i onnxruntime-web@latest`, servindo os `.wasm` da mesma versão.

## [0.72.0] — 2026-10-03

### Corrigido

- **`vite` — `tempestVitest()`: a suíte Vitest do consumidor volta a importar o SDK (#397).**
  Desde a 0.63.0 cada componente importa a própria folha, e o Vitest entrega ao Node todo
  pacote ESM de `node_modules` — que não carrega `.css`. Qualquer teste que importasse o
  barril caía com `TypeError: Unknown file extension ".css"` (19 de 37 arquivos de teste no
  upgrade do FAMACHApp), enquanto a doc dizia "no Vitest nada muda". O plugin acrescenta
  `"tempest-react-sdk"` a `test.server.deps.inline` e o `createViteConfig` já o inclui, então
  quem usa o config do scaffold não muda nada; com `vitest.config.ts` próprio, basta
  `plugins: [tempestVitest()]`. Medido com o repro da issue: Vitest 2.1.9, 3.2.7 e 4.1.11
  falham no config default e passam com o plugin. Uma config com `inline: true` fica
  intocada — o merge do Vite viraria `[true, "tempest-react-sdk"]` e o Vitest 4 cai com
  `ex.test is not a function`. Guard novo `scripts/smoke-vitest.sh`, no CI e no release: monta
  um consumidor Vitest sobre o tarball empacotado, importa o barril e renderiza um `Button`
  (falha contra a 0.70.0, passa com a correção). Doc PT/EN corrigida em `styles.md` e seção
  "Testes com Vitest" em `vite-config.md`.

## [0.71.0] — 2026-10-03

### Adicionado

- **`telemetry` — `createAppErrorReporter`, o cliente do `/api/app-errors` do `tempest-fastapi-sdk`.**
  O backend já tinha onde guardar o erro que acontece no celular do usuário (módulo
  `app_errors`); faltava o lado do app, e cada app ia escrever o seu. O reporter descreve o
  erro (`describeAppError`: `name` vira `code`; `message` leva a cadeia de `cause`, o contexto
  e a stack, nessa ordem, para o corte de 4000 caracteres do backend perder a stack primeiro),
  carimba os dados do aparelho **na hora do erro** e enfileira em `localStorage` antes de
  qualquer rede — relato feito sem sinal sai quando o navegador volta `online`. Relato idêntico
  vira contador (`[repeated N×]`), a fila tem teto de 50, 429 pausa pelo `Retry-After` e retoma
  sozinho, 5xx/408/rede mantêm na fila e outro 4xx descarta (travaria os de trás). Token é
  opcional: a rota é pública e o backend tira o usuário do token, nunca do body.
  `createAppErrorTelemetryAdapter` liga o reporter ao `TelemetryProvider`. Os limites de
  coluna (`120`/`4000`/`200`) e o sufixo `…[truncado]` são portados do backend e fixados em
  teste. Uma `DOMException` (o `NotReadableError` do seletor de arquivos) é lida pelo
  formato, não por `instanceof Error`, que ela nem sempre passa — sem isso a causa virava `{}`.
  Custo, medido com `npx size-limit` contra a `main` limpa: a fatia
  `{ createAppErrorReporter, createAppErrorTelemetryAdapter }` pesa 1,60 kB brotli (budget
  novo de 2 kB); os tetos explícitos do barrel inteiro sobem de 135,5 → 136,5 kB (ESM,
  135 161 → 136 325 B) e de 161,5 → 163 kB (CJS, 161 129 → 162 635 B).

## [0.70.0] — 2026-10-03

### Adicionado

- **`vision` — vendor atualizado de `ort-vision-sdk-web@0.8.1` para `0.11.0`.** Traz, sem
  mudança de API nas tarefas:
  - **Modelos FP16** (`half=True`) rodam: o tipo de cada entrada é lido do próprio `.onnx` e o
    `run()` converte o feed. Antes, o modelo carregava e quebrava no primeiro `predict()` com
    `Unexpected input data type`. Navegador sem `Float16Array` é recusado no `create()`. Novos
    exports: `readModelInputTypes`, `tensorTypeFor`, `asFloat32Array`, `hasFloat16Array`,
    `DEFAULT_TENSOR_TYPE`.
  - **Pipeline de três estágios** (`detect_segment_classify`, fundido no Python): o mesmo
    `DetectClassify` o roda, e cada detecção ganha `d.mask`. Novos exports:
    `FUSION_KIND_DETECT_SEGMENT_CLASSIFY`, `OUTPUT_MASKS`.
  - **Criação de sessão mais rápida:** opção `cache` (Cache Storage, `DEFAULT_MODEL_CACHE`),
    `providers` aceitando o objeto de config do ORT, runtime do ORT baixado em paralelo ao modelo
    (primeira criação a 5 MB/s: 5,1 → 2,65 s) e modelos marcados por `optimize_model` /
    `quantize_model` do Python (`GRAPH_OPTIMIZATION_KEY`, `QUANTIZATION_KEY`).
  - **Entradas `HTMLVideoElement` e `VideoFrame`**, com o frame de câmera pulando a leitura de
    volta da GPU (`load` 1080p 8,5–10,7 → 2,0–2,5 ms).
  - Números medidos no repositório upstream; o método de cada um está no `CHANGELOG.md` do
    `ort-vision-sdk-web`.

### Corrigido

- **`vision` — `Segmenter.create` rejeitava todo YOLO-seg real com metadata.** Com
  `onnxruntime-web` ≥ 1.21 os coeficientes de máscara eram contados como classes (1 classe lida
  como 33, COCO como 112), e os `names` do próprio modelo caíam em `LabelMapError`.
- **`vision` — dois `predict()` concorrentes na mesma tarefa quebravam** com
  `Session already started`. Cada sessão agora enfileira as execuções.
- **`vision` — `readModelInputTypes` desistia de todo modelo acima de 1 MB** (upstream #54),
  o que desfazia o suporte a FP16 justamente nos modelos reais.

### Interno

- **Budget do `vision entry` no `size-limit`: 15 → 17 KB.** O vendor novo mede 16,19 kB
  (brotli, `onnxruntime-web` externo) com `npm run build && npx size-limit`; o crescimento é o
  código upstream (leitura de dtype, cache, fila de execuções, modelo-sonda embutido).
- **`src/vision/session.test.ts` separa a sessão-sonda da sessão real.** O `OrtSession.create`
  agora cria uma sessão num modelo de 84 bytes para subir o runtime em paralelo ao download; o
  teste de ordem (metadata antes do `create`) passa a aferir a sessão real, o teste de "bytes,
  não URL" deixa de passar por vacuidade olhando a sonda, e um teste novo fixa uma sonda por
  página.

## [0.69.0] — 2026-09-25

### Corrigido

- **`sw` — botão de ação da notificação agora aparece e abre a própria URL (#390).**
  O `installPushHandler` montava as opções do `showNotification` com seis campos fixos, então
  `actions`, `requireInteraction`, `vibrate`, `silent`, `renotify`, `timestamp`, `dir` e `lang`
  do payload nunca chegavam ao navegador — o botão nem era desenhado. Agora todo campo presente
  é repassado, e o ausente continua ausente. Cada ação pode trazer `url`
  (`PushNotificationAction`, exportado de `tempest-react-sdk/sw`): o handler a guarda em
  `data.actionUrls`, porque o `NotificationAction` do navegador a descartaria.
  O `installNotificationClickHandler` passa `event.action` ao `resolveUrl` como segundo
  argumento — mudança compatível — e o default abre a URL da ação clicada, caindo no `url` de
  topo no clique do corpo ou em ação sem `url`.
- **`sw` — o clique na notificação focava a aba errada.** A aba existente era escolhida por
  `client.url.includes(target)`: `/events/1` focava uma aba em `/events/10`, e o `url` default
  `/` casava com qualquer aba aberta, que era focada sem navegar. A comparação agora é pela URL
  inteira, com o destino resolvido contra a origem da aba. Uma aba na mesma rota com query ou
  hash diferente deixa de casar e o clique abre janela nova.

### Interno

- **O `vite build` cabe em 4 GB de heap de novo, e o pico não cresce mais com o número
  de núcleos (#387).** O `vite-plugin-dts` faz o rollup de tipos de cada uma das 12
  entradas com um `Extractor.invoke` próprio, e cada um monta um programa TypeScript
  sobre todo `.d.ts` do repo. O `unplugin-dts` agenda os 12 com
  `os.availableParallelism()` vagas: numa máquina de 12 núcleos todos estacionavam no
  mesmo `await import(...)` e os 12 programas ficavam vivos ao mesmo tempo. O
  `vite.config.ts` agora passa ao API Extractor um `CompilerState` único, criado com
  `additionalEntryPoints`, e todas as entradas reusam o mesmo programa. O `dist/` sai
  byte a byte idêntico (3116 arquivos, `diff -rq` vazio); o teto caiu de 8192 para
  4096 MB. Medido com
  `/usr/bin/time -v node --max-old-space-size=<N> ./node_modules/vite/bin/vite.js build`
  numa máquina de 12 núcleos:

  | Build                | Pico de RSS  | Tempo | Menor heap que passa  |
  | -------------------- | ------------ | ----- | --------------------- |
  | antes (12 programas) | 7 819 764 kB | 56 s  | > 6144 MB (aborta)    |
  | depois (1 programa)  | 3 480 676 kB | 16 s  | 2048 MB (1536 aborta) |

  Custo só de build: não afeta consumidor nem runtime.

## [0.68.0] — 2026-09-23

### Segurança

- **`csrf` — o modo cookie que a doc recomenda ganhou a defesa que ele exige.** A página
  de integração com FastAPI mandava guardar o refresh token num cookie `httpOnly`
  (`withCredentials: true`), e é exatamente o modo em que o navegador anexa a credencial
  a uma requisição que **outro** site disparou. O SDK não tinha peça nenhuma de CSRF:
  `grep -rni csrf src docs` devolvia zero linha de código, doc ou teste.

  ```ts
  const api = createApiClient({ baseURL, withCredentials: true, csrf: true });
  await api.post("/pedidos", { body }); // → X-CSRF-Token: <cookie csrf_token>
  ```

  É o double-submit cookie, com os defaults **medidos** no `CSRFMiddleware` do
  `tempest-fastapi-sdk` 0.297.0 (`tempest_fastapi_sdk/api/middlewares/csrf.py`): cookie
  `csrf_token`, header `X-CSRF-Token`, escritas `POST`/`PUT`/`PATCH`/`DELETE`. Exportados
  como `DEFAULT_CSRF_COOKIE_NAME` / `DEFAULT_CSRF_HEADER_NAME`, com teste fixando o valor.
  Regras, uma classe de teste cada: sem `csrf` nada muda; vai em todo método não-seguro
  (lista de negação `GET`/`HEAD`/`OPTIONS`/`TRACE`) e nunca num seguro; **nunca atravessa
  origem** — reusa o `isTrustedCredentialTarget` da 0.66.0, então `baseURL` +
  `trustedOrigins`; vai em requisição `skipAuth` (login e refresh são as escritas
  forjáveis); header CSRF escrito à mão, em qualquer caixa, nunca é trocado; o cookie é
  relido a cada requisição, então a repetição depois de um `refresh()` já sai com o valor
  rotacionado. Em build de desenvolvimento, `csrf` ligado sem cookie legível escreve uma
  linha no console em vez de virar `403` mudo.

  Cobre todo caminho de requisição do SDK: `createApiClient`, `createTempestAuth({ csrf })`,
  `uploadWithProgress({ csrf })` (escopo na origem da página quando `credentialOrigin`
  falta — opção nova nasce fechada) e `createResumableUpload({ csrf })` (`POST`, `PATCH`,
  `DELETE`; nunca o `HEAD` de offset; nunca um `Location` de outra origem). `csrfHeaders()`
  está exportado para a requisição montada à mão. `CsrfOptions.getToken` cobre a API em
  outro site, cujo cookie o `document.cookie` não vê.

  A issue estava errada em três pontos, medidos:
  - **Rotação por header de resposta não entrou.** O backend não emite o token em header
    nenhum — o double-submit dele é cookie × header —, e captura por header dependeria de
    `Access-Control-Expose-Headers`, que falha em silêncio. Relendo o cookie por
    requisição, a rotação sai de graça e o critério "ausência do header de exposição"
    deixa de existir.
  - **Default `csrftoken` → `csrf_token`**, o nome que o `tempest-fastapi-sdk` usa.
  - **"Um path absoluto de terceiro vazaria o cookie" não procede**: `credentials:
"include"` manda os cookies **do destino**, não os da sua API. O que vazaria é o header
    CSRF, e esse é o que o escopo de origem segura.

  Sem aviso de `withCredentials` sem `csrf`: o backend documenta `exclude_paths=("/api/",)`
  e `SameSite=lax` por default, então o aviso dispararia em quase todo app correto.

  Custo medido com `npx size-limit` (brotli): fatia do http client 4118 → 4570 B (teto
  4,25 → 4,6 kB), app típico 10 298 → 10 740 B (10,3 → 10,8 kB), upload resumível 3512 →
  3938 B (3,65 → 4 kB), barril ESM 132 981 → 133 621 B (133,5 → 134 kB), barril CJS
  158 326 → 159 042 B (159 → 159,5 kB). O `createApiClient` importa o `csrf.ts`
  estaticamente, então quem não liga a opção também paga os ~450 B.

  Closes #363.

### Adicionado

- **`<Sidebar match="route">` e `activeNavKey(pathname, keys)` — o item ativo sai da
  rota, com o prefixo mais longo vencendo.** Quem usava URL como `key` (o caminho
  natural desde o `SidebarItem.href`) resolvia o casamento sozinho, e o `pathname`
  quase nunca é igual à key: `/dashboard/tips/42` tem que destacar `/dashboard/tips`.
  Com `match="route"`, `value` passa a ser o pathname e o `Sidebar` resolve contra o
  `href` de cada item (ou a `key`, sem `href`); seções e separadores ficam de fora. A
  função pura serve os outros menus que recebem `value` como key (`BottomNavigation`,
  `NavigationRail`, `Drawer`).

  ```tsx
  const { pathname } = useLocation();
  <Sidebar match="route" value={pathname} items={items} />;
  ```

  Regras: casamento em **fronteira de segmento** (`/users` não cobre `/users-admin`),
  o caminho **mais longo** vence independente da ordem do array, barra final, query e
  hash são ignorados dos dois lados, `/` só acende em `/` (a regra do `NavLink`),
  comparação case-sensitive, e nada casando devolve `""` sem lançar. O componente não
  lê router — `value` chega como string —, então continua funcionando sem `<Router>`.

  Medido antes de implementar, numa tabela de 11 casos (rota × keys × esperado),
  fixada em `src/components/Sidebar/active-nav-key.test.ts` (`npx vitest run src/components/Sidebar/active-nav-key.test.ts`): o
  `keys.find((k) => pathname.startsWith(k))` ingênuo acerta **3/11**; o
  `activeNavKey` do `relove_dashboard` citado na issue acerta **8/11** — erra key
  com barra final (`/dashboard/tips/` perde para `/dashboard` em `/dashboard/tips`),
  query e hash (`/users?tab=2` não acende nada); a implementação daqui acerta
  **11/11**. O `NavLink` do react-router 8.3.1 também não resolve: cada link decide
  sozinho, então em `/dashboard/tips/42` **dois** itens ficam com
  `aria-current="page"`. `Sidebar` sem `match` compara `value` com a `key` como
  sempre — nenhum call site muda.

  **Teto do `size-limit` da fatia "typical app" sobe de 10,3 para 10,4 kB, sem
  byte novo dentro dela.** A fatia não importa `Sidebar` e o código novo não entra no
  bundle dela (`grep` por `activeNav` e pelo regex `[?#]` no bundle: zero). Ela já
  estava encostada no teto (10,30 kB na 0.67.0) e passou a 10,36 kB porque o módulo a
  mais no grafo muda os nomes que o minificador escolhe (`var B=` virou `var M=` em
  todo o arquivo), e o brotli comprime nomes diferentes de forma diferente. Mesmo
  bundle refeito com `esbuild --bundle --minify` sobre a mesma fatia: 29.730 bytes
  minificados **antes e depois**, brotli 10.550 → 10.533 B. Medido com `npx size-limit`
  na 0.67.0 (base) e neste branch.

  Closes #357

- **`tempestCsp()` em `tempest-react-sdk/vite` — a Content-Security-Policy cujo
  `connect-src` sai das origens que o app chama em runtime.** Até aqui o `/vite` não
  tinha nada de CSP, e cada app escrevia o próprio plugin com uma lista de origens à
  mão, montada à parte do código que as usa. Reproduzido num app Vite 8 real
  (`vite build` + `vite preview`, Chromium via Playwright, 23/09/2026) com o plugin
  do relato — `apply: "build"`, `connect-src` montado de `VITE_API_URL` e esquecendo
  `VITE_OIDC_ISSUER`:

  |                | `vite dev`                                                                  | `vite preview` (build)                                                       |
  | -------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
  | plugin à mão   | as duas chamadas passam                                                     | `TypeError: Failed to fetch` na do IdP, violação `connect-src` só no console |
  | `tempestCsp()` | as duas passam; uma origem literal fora do `.env` já é bloqueada **no dev** | as duas passam, zero erro no console                                         |

  O plugin lê toda variável `VITE_*` (o `envPrefix`) cujo valor é URL absoluta — a
  mesma fonte do `import.meta.env` —, reduz à origem (`https://idp/realms/x` →
  `https://idp`), pula valor vazio com aviso, derruba o build em valor que não é URL,
  aplica a política **também no `vite dev`** e imprime cada origem com a variável que
  a trouxe. `connect` recebe URLs extras; `onPolicy` expõe `meta` e `header` (este com
  `frame-ancestors`, que `<meta>` ignora). CSP que o `index.html` já declara é
  mesclada: diretiva declarada fica intacta, só o `connect-src` ganha as origens.
  Script inline entra por SHA-256, nunca por `'unsafe-inline'`.

  Três pontos da issue contrariados pela medição (Chromium, página com `<meta>` CSP
  escutando `securitypolicyviolation`):

  - **a prop `style` do React não exige `style-src 'unsafe-inline'`** — CSSOM não é
    governado por CSP; o bloqueado é `<style>` e `style=""`. O default mantém
    `'unsafe-inline'` por causa do `applyTheme` (que injeta `<style>`), com
    `inlineStyles: false` para quem não o usa.
  - **`connect-src https://api` bloqueia `new WebSocket("wss://api")`**; `'self'` cobre
    o `ws:` da mesma origem (o HMR). Por isso cada origem `http(s)` ganha o gêmeo
    `ws(s)` (`sockets: false` desliga).
  - **não há Workbox no stack do SDK**; `worker-src 'self' blob:` cobre o service
    worker próprio e worker por `blob:` (bloqueado sem `blob:`, medido).

  `'wasm-unsafe-eval'` entra por padrão: sem ele `WebAssembly.compile` lança
  `CompileError` (medido), o que derruba `/vision` e `/tabular`. O `useViaCEP` declara
  a própria origem: `https://viacep.com.br` entra no build só quando o hook está no
  bundle.

  `template/` e `template-pwa/` passam a ligar `tempestCsp()`; o template PWA buildado
  (`npm run build` + `vite preview`) registra o service worker, carrega manifest e
  ícones e fala com a API sem nenhuma mensagem no console. Nova página
  [Content-Security-Policy](docs/csp.md) (PT/EN). Nenhuma dependência nova: o hash
  usa `node:crypto`.

  Closes #370

- **`toOptions`, `withAllOption`, `withEmptyOption` e `ALL_OPTION_VALUE` — o que produz a
  lista que `Select`, `MultiSelect` e `Combobox` pedem.** Todo painel escrevia a mesma
  conversão `valor → rótulo` e as mesmas duas sentinelas (48 linhas em dois arquivos no
  `relove_dashboard`, ~10 telas). As duas sentinelas não são detalhe do app, e a medição
  confirma: no jsdom, um `<select>` controlado com `value=""` e sem opção vazia devolve
  a **primeira opção** (`select.value === "a"`), então salvar um formulário de edição
  intocado grava um valor que ninguém escolheu — e o `placeholder` do `Select` não cobre
  o caso, porque a entrada dele é `disabled hidden` e o campo nunca volta a vazio.

  A issue pedia "preservar a ordem de inserção"; **um objeto não consegue** para chave
  inteira. Medido no Node 24: `Object.keys({ 5: "Ótimo", 3: "Ok", 1: "Ruim" })` é
  `["1", "3", "5"]` (`OrdinaryOwnPropertyKeys`). `toOptions` aceita por isso também um
  `Map`, que preserva a ordem escrita, e a doc manda escala numérica por ele. Todo
  `value` sai `string` — é o que `event.target.value` devolve —, então a mesma lista
  serve em `SelectOption[]`, `MultiSelectOption[]` e `ComboboxOption[]`.

  Closes #354.

- **`Select variant="bare"` — o mecanismo sem a vestimenta.** Entrega `appearance: none`,
  o caret posicionado e o anel de foco, sem borda, fundo, raio, sombra nem altura. Uma
  casca só (`wrapper > select + caret`) recebe o `wrapperClassName` e é o item flex; o
  `<select>` herda `background-color` e `color` dela, porque o popup nativo pinta o
  `<option>` a partir do fundo do `<select>`. O nome acessível é obrigatório no tipo
  (`aria-label` ou `aria-labelledby`), como no `chip`. `alofans-frontend` tinha escrito o
  próprio componente (~45 linhas de TSX + 30 de CSS) por falta disto.

  O caret deixa de ser capturável pelo CSS do app: medido no Chrome, uma regra
  `.appfield svg { width: 18.4px; height: 100% }` (0-1-1) esticava o caret do SDK de 14
  para 18,39 px. O slot agora fixa o `svg` com seletor 0-2-1 e `margin: 0`. (O
  deslocamento de 10 px que a issue mediu era do componente do app; no do SDK o caret é
  absoluto e o afastamento não mudou — 12 → 12 px.)

  Closes #369.

- **`caretIcon` e os tokens `--tempest-control-caret-offset` /
  `--tempest-control-caret-size`.** Medido no Chrome, na gallery: o caret ficava a 12 px
  da borda em toda densidade enquanto o controle ia de 34 a 44 px e o raio de 4 a 12 px,
  e `Select` e `Combobox` repetiam o número em duas folhas. Agora os dois leem os tokens
  (`compact` 10/12 px, `comfortable` 12/14, `touch` 12/16, `spacious` 14/16), e a faixa
  do `padding` reservada ao caret sai dos mesmos tokens — afastar o caret afasta o fim do
  texto junto. No `comfortable` os pixels são os de antes (12 px e faixa de 36 px no
  `field`, 10 e 30 no `chip`, 12 e 32 no `Combobox`), medidos antes e depois. O
  `Combobox` troca o glifo `▾` pelo mesmo chevron SVG do `Select`, para o token de
  tamanho valer nele. `caretIcon?: ReactNode` segue a convenção `icon` do resto do SDK.

  Custo medido com `npx size-limit`: `styles.css` 29,87 → 30,08 kB (teto 30 → 30,5 kB),
  pelos tokens e pela variante. A fatia "typical app" foi de 10 298 → 10 330 B brotli
  (teto 10,3 → 10,4 kB) **sem nenhum byte de código novo**: o bundle minificado tem o
  mesmo tamanho (29 606 B) e os mesmos módulos com os mesmos `bytesInOutput`, e difere
  só em 161 identificadores renomeados pelo minificador (medido com `esbuild --bundle
--minify --metafile` sobre esta branch e sobre uma `dist` da base). `br entry` +2,4 kB
  porque o `BrazilStateCitySelect` usa o `Select`.

  Closes #368.

- **`FilterPanel` — o invólucro do conjunto fixo de filtros.** O `FilterBar` é um
  construtor (campo + operador + valor); faltava o caso mais comum de painel
  administrativo, em que a tela já conhece os filtros e só precisa do cartão, da grade,
  do título e do "Limpar filtros". Sem estado e sem opinião sobre os campos: os filhos
  são os `Input`/`Select` da tela, uma célula cada. `onClear` mostra **Limpar filtros**
  só quando presente; `onApply` põe os campos num `<form>`, e o **Filtrar** do cabeçalho
  e o Enter em qualquer campo aplicam; `actions` guarda o que não é campo.

  A issue pedia `columns={{ base, md, lg }}` e atribuía a grade que estica a campos em
  `flex`. Medido no Chromium (script Playwright sobre a gallery, 390 e 1280 px) contra a
  composição que já existia, `Card` + `Grid`:

  | O que                                             | `Card` + `Grid`                                              | `FilterPanel`                                                        |
  | ------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
  | 4 campos num contêiner de 360 px, tela de 1280 px | 4 colunas de **57,5 px** (o `Grid` segue o viewport)         | 1 coluna de 318 px (`auto-fill` com piso de `12rem`, segue o painel) |
  | Cabeçalho com 3 ações a 390 px                    | 527 px num cabeçalho de 308 px; página com `scrollWidth` 568 | quebra linha; `scrollWidth` 390                                      |
  | Célula ao lado de um campo com erro               | caixa cresce 62 → 82 px (o `input` fica em 40)               | 62 px (`align-items: start`)                                         |

  O campo que estica **não reproduz** com `Grid` — era defeito do `flex` do componente
  local do app. `columns` existe mesmo assim, repassado ao `Grid`, para quem quer colunas
  fixas por viewport.

  Closes #355.

- **`useDraftFilters(initial, { onApply?, isEqual? })` — rascunho × aplicado de filtro
  server-side.** `{ draft, applied, isDirty, set, apply, clear }`. `apply(parcial)` grava
  o rascunho **e** publica no mesmo gesto, lendo de uma ref que toda chamada mantém em
  dia, então "filtrar por este código" numa linha da tabela não lê o rascunho velho.
  `clear()` move as duas metades juntas. `applied` mantém a referência enquanto nada
  diferente é aplicado (igualdade estrutural), então serve de `queryKey` sem refetch
  fantasma. Nenhum `useEffect`: um clique, uma requisição — medido na gallery, digitar
  "AUTH" manteve o contador em 2 requisições, e o Enter levou a 3.

  Closes #356.

- **`DataTable` ganha o seletor de itens por página (`pageSize` + `onPageSizeChange` +
  `pageSizeOptions`).** O rodapé do `DataTable` é o próprio `Pagination`, que já tinha o
  seletor, mas recebia só quatro props (`page`, `totalPages`, `onPageChange`,
  `totalItems`): uma listagem de admin com "itens por página" não podia usar a tabela, e
  manter um `Pagination` externo deixava **duas** paginações na tela. Medido com um
  teste descartável em vitest (`DataTable totalItems={95}` + `Pagination` externo): 2
  botões "Página anterior", 0 `<select>` dentro da tabela.

  ```tsx
  <DataTable
    data={items}
    columns={columns}
    totalItems={total}
    page={pageNumber}
    onPageChange={setPage}
    pageSize={size}
    pageSizeOptions={[10, 25, 50, 100]}
    onPageSizeChange={setSize}
  />
  ```

  - **Sem `onPageSizeChange`, nada muda** — o seletor não aparece e o rodapé continua
    sumindo quando tudo cabe numa página.
  - **O tipo recusa o seletor que mente** (`DataTablePageSizeProps`, exportado):
    `pageSizeOptions` sem `onPageSizeChange` e `onPageSizeChange` sem `pageSize` são erro
    de build — o segundo deixaria a tabela contando páginas de 10 enquanto o seletor diz 50. Para JavaScript puro, o segundo também avisa em dev.
  - **A tabela volta para a página 1 sozinha**, chamando `onPageChange(1)` depois de
    `onPageSizeChange` (e só se não estiver já na 1). Página 7 com 10 por página não
    existe com 100 por página.
  - **O defeito que o encaminhamento "conforme pedido" teria entregado:** o rodapé era
    condicionado a `totalPages > 1`, então escolher 100 para 40 linhas removia o rodapé
    e, com ele, o único controle capaz de voltar para 10. Com o seletor ligado o rodapé
    fica. O teste `keeps the selector on screen when everything fits on one page` falha
    com o gate antigo (`Unable to find a label with the text of: Itens por página`).
  - **`Pagination` sempre oferece o `pageSize` atual**, mesclado em ordem nas opções.
    Medido em jsdom antes da mudança: `pageSize={20}` com a lista padrão deixava o
    `<select>` em `"10"` — "10 / página" sobre uma tabela de 20 linhas.
  - Abaixo de 640px o seletor continua escondido (default `compactOnMobile` do
    `Pagination`), agora documentado na receita.

  Custo medido com `npx size-limit` contra a base `release/v0.67.0`: fatia
  `{ DataTable }` 5841 → 6004 B (+163 B), barril ESM 132981 → 133029 B (+48 B), barril
  CJS 158326 → 158814 B (+488 B). O teto da fatia `DataTable with inline editing +
server mode` sobe de 5.9 KB para 6.1 KB: os bytes compram o seletor, o reset de página
  e o aviso de dev.

  Closes #359

### Corrigido

- **`Modal`, `Drawer` e `BottomSheet` prendem o foco de verdade.** A doc (`overlay.md`,
  "A11y geral") e a docstring do `Modal` prometiam focus trap, e nenhum dos três chamava
  `useFocusTrap`: declaravam `aria-modal="true"` — o leitor de tela ouvia que a página
  estava bloqueada — enquanto o teclado continuava andando por ela. Medido no Chrome
  (Playwright, tecla real) na seção `modal` da gallery:

  | Momento              | Antes                                                                                          | Agora                                                    |
  | -------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
  | Logo depois de abrir | foco no botão que abriu, fora do diálogo                                                       | `Fechar`, primeiro focável do diálogo                    |
  | `Tab` ×5             | `Excluir item` → `<pre>` → `Copiar` → `Toast success` → `Toast error`, todos atrás do backdrop | `Cancelar` → `Salvar` → `Fechar` → `Cancelar` → `Salvar` |
  | `Escape`             | foco onde o `Tab` tinha deixado                                                                | volta ao botão que abriu                                 |

  Igual no `Drawer` e no `BottomSheet`. Os três ganham `tabIndex={-1}` no nó do diálogo,
  que recebe o foco quando não há nada focável dentro.

- **`useFocusTrap` convive com painéis em portal, empilha e devolve o foco certo.** Ligar
  o hook no `Modal` não bastava; medido o comportamento dele, havia mais três defeitos:
  - `Shift+Tab` no **meio** de um painel em portal aberto de dentro (`Popover`,
    `HoverCard`…) puxava o foco para o último botão do modal, porque o painel mora fora do
    container. Os painéis que usam `usePortalTabOrder` agora se registram como camada do
    gatilho, e o trap os trata como parte do container, emendados logo depois dele.
    Medido na gallery, `Popover` aberto dentro do modal: `Período → De → Até → Ordenar`, e
    de volta `Até → De → Período`. Quando o gatilho é a última parada do modal, o `Tab`
    que a ponte do portal mandaria para fora volta para a primeira.
  - **Modal sobre modal**: os dois traps reagiam ao mesmo `Tab`. Agora só o mais recente
    age, e ao fechar devolve o foco ao botão que o abriu, dentro do de baixo.
  - O elemento a restaurar era lido num efeito, depois de um filho com `autoFocus` ter
    tomado o foco: o `Command` devolvia o foco ao `body` ao fechar. Agora é lido no render
    que arma o trap; o `Command` devolve ao botão que o abriu. E conteúdo que já pôs o foco
    dentro (um `autoFocus`) não é mais arrancado para o primeiro focável.

  Novo `e2e/modal-focus-trap.spec.ts` fixa as sequências acima em Chromium, e a gallery
  ganha o exemplo "Foco preso, com camadas dentro" (`Popover`, `DropdownMenu` e um modal
  aninhado dentro de um `Modal`).

  Custo medido com `npx size-limit`: o `Modal` passa a carregar o trap — fatia "typical
  app" 10,30 → 11,04 kB brotli (+746 B; teto 10,3 → 11,1 kB) e fatia `Chat` 10,77 →
  11,15 kB (+384 B, via `Lightbox`; teto 11 → 11,2 kB). Barril ESM +310 B (133,29 kB,
  teto 133,5 mantido) e CJS +671 B (159,00 kB, teto 159 mantido, no limite). Somado ao #380 no merge,
  medido com `npx size-limit`: "typical app" 11,42 kB (teto 11,5 kB) e CJS 159,77 kB
  (teto 160 kB).

  Closes #375.

- **`usePaginatedQuery` volta para a página 1 quando a `queryKey` muda.** O detalhe 1 da
  #356 ("filtrar na página 7 pede a página 7") não era do padrão de rascunho: era do
  hook, com qualquer mudança de filtro. Medido com um teste no hook, estando na página 7
  e trocando `{ code: "" }` por `{ code: "AUTH" }` na `queryKey`: as requisições eram
  `[":page=1", ":page=7", "AUTH:page=7"]`, de um resultado de 2 páginas, com a tabela
  vazia e `pageNumber` 7 > `pageCount` 2. Agora são
  `[":page=1", ":page=7", "AUTH:page=1"]`. A comparação é por `hashKey` (estrutural), e o reset acontece **no
  mesmo render** em que a chave muda — um efeito deixaria um render sair com a chave nova
  e a página velha, e esse render é uma requisição. Mudança de comportamento: quem
  dependia de a página sobreviver a uma troca de chave passa a começar da 1.

- **O cabeçalho do `Card` quebra linha.** Com `actions` que não cabem ao lado do título,
  o cabeçalho empurrava o cartão, e a página, para além da tela (medida acima). Vale
  para todo `Card` com `actions`; quem cabia numa linha não muda.

### Tamanho

Medido com `npx size-limit` (antes: `release/v0.67.0` num worktree limpo):

- teto do barril ESM 132,98 → 133,79 kB (+806 B) — teto de 133,5 → **134 kB**;
- teto do barril CJS 158,33 → 159,49 kB (+1159 B) — teto de 159 → **160 kB**;
- fatia "typical app" 10.298 → 10.301 B (+3 B), teto de 10,3 → **10,35 kB**. Nenhum
  código novo entra nela: o esbuild emite o mesmo bundle com identificadores renomeados
  (`var B=` → `var M=`), porque o grafo do barril cresceu. A fatia estava a 2 B do teto.
- Custo real da superfície nova (esbuild + brotli, importando de `dist/`): `FilterPanel`
  2.589 B com `Card`/`Grid`/`Button` (esses três sozinhos: 2.124 B); `useDraftFilters`
  496 B; `usePaginatedQuery` 440 → 504 B.

## [0.67.0] — 2026-09-23

### Adicionado

- **`describeApiError(..., { statuses })` — a frase para a falha que chega sem corpo
  útil.** `codes` traduz o que o backend nomeou; faltava o outro eixo. O caso concreto é
  o `403` de rota restrita a admin: o corpo traz `detail` genérico (ou vazio), então o
  funil caía no fallback e o administrador lia "Não foi possível carregar" — quando a
  informação que responde a dúvida dele é que a listagem é restrita. A saída que os apps
  tomavam era `isApiError(error) && error.status === 403` na frente da chamada, que é
  exatamente o `switch` que a opção `codes` existe para apagar.

  ```ts
  describeApiError(error, "Não foi possível carregar os relatos.", {
    codes: { PLAN_REQUIRED: "Esta tela exige plano PRO ativo." },
    statuses: { 403: "Listagem restrita a administradores." },
  });
  ```

  Precedência: `codes` → `statuses` → offline / validação / `detail` / `fallback`.
  `statuses` **vence o `detail`** de propósito — um `detail` genérico emitido pelo
  framework é pior que a frase que o app escreveu para aquele status —, e um `0` mapeado
  explicitamente vence a frase de offline, porque a opção `offline` já existe para
  reescrever aquela. Sem `statuses`, nenhuma saída muda.

  `useDescribeApiError` encaminha a opção sem mudança: o hook só resolve as frases fixas
  e chama a função pura.

  Custo medido com `npx size-limit`: +55 B no teto do barril ESM (130,98 → 131,03 kB
  brotlied), que passa de 131 para 132 kB. É o teto que ninguém importa inteiro; nenhuma
  fatia real mudou.

  Closes #358.

### Corrigido

- **`DropdownMenu`, `Popover` e `Tooltip` eram cortados por qualquer ancestral com
  `overflow`, e o caso que isso pegava é o mais comum de painel: o menu de ações de
  uma linha de `DataTable`.** O wrapper da tabela rola na horizontal
  (`overflow-x: auto`), e pela regra do CSS isso força `overflow-y` a `auto` também.
  Medido no Chrome a 1440 px, última linha de uma tabela de quatro:

  | camada         | antes                   | depois  |
  | -------------- | ----------------------- | ------- |
  | `DropdownMenu` | 1 de 3 entradas visível | 3 de 3  |
  | `Popover`      | 3% do painel visível    | inteiro |
  | `Tooltip`      | 23 px além do contêiner | inteiro |

  As três camadas agora renderizam **em portal**, ancoradas no gatilho: viram para o
  lado oposto quando o pedido não cabe na viewport, ficam dentro dela com 8 px de
  margem e acompanham o gatilho em scroll (inclusive de contêiner) e resize. A prop
  nova `portal` (default `true`) devolve o comportamento em fluxo.

  A issue estava errada em dois pontos, e ambos mudaram o escopo: o `Tooltip`, que
  ela citava como já resolvido, **não** tinha portal (a doc dizia "portalado"); e o
  `ContextMenu`, que ela pedia, já tinha. Quatro defeitos só apareceram ao medir a
  implementação pedida:

  - **Portal com `--tempest-z-dropdown` (1000) põe o menu atrás de um `Modal`
    (1100).** Em fluxo, o menu herdava o empilhamento do modal; em `body`, não. O
    menu em portal usa `--tempest-z-popover` (1150), o mesmo do `ContextMenu`.
  - **`Tab` no menu levava o foco para fora do `Modal`.** Fechar e deixar o browser
    seguir movia o foco a partir do menu — o último nó do `body`, fora do diálogo.
    Agora o foco volta ao gatilho antes do movimento, e o `Tab` segue dali.
  - **O conteúdo do `Popover` saía da ordem de `Tab`.** Em portal, o painel vai
    para o fim do `body`: com dois campos dentro, `Tab` a partir do gatilho aberto
    pulava o painel e ia para o próximo botão da página (em fluxo, caía no primeiro
    campo). Uma ponte interna devolve a ordem: `Tab` do gatilho entra no painel,
    `Tab` no último item sai para o que vem depois do gatilho, e `Shift+Tab` faz o
    caminho inverso. Validado em browser, na página e dentro de um `Modal`.
  - **Clique numa entrada contava como clique fora.** O teste de outside-click
    olhava só o wrapper do gatilho, que não contém mais o menu.

  Custo medido com `npx size-limit`, `main` (0.66.0) contra esta branch:

  | fatia             | antes     | depois    | delta    | teto novo |
  | ----------------- | --------- | --------- | -------- | --------- |
  | barrel ESM (teto) | 131,14 kB | 132,50 kB | +1,36 kB | 133,5 kB  |
  | barrel CJS (teto) | 156,43 kB | 157,29 kB | +0,86 kB | 159 kB    |

  Os tetos cobrem os três PRs de overlay que tocam a mesma linha do
  `.size-limit.checks.json` (#371, #374, #373), com o mesmo valor nos três, para o
  merge não conflitar e a `main` não reprovar depois do segundo merge: sozinhos,
  cada um cabia no teto anterior, e #371 + #374 juntos já davam 157,85 kB no CJS.
  A soma dos três medida é 132,89 / 158,53 kB.

  Por componente isolado (esbuild + brotli, deps externas), o `Tooltip` vai de 679 B
  para 1694 B, o `Popover` de 799 B para 1788 B e o `DropdownMenu` de 1467 B para
  2500 B — o `Portal`, o host de tela cheia e a ancoragem, compartilhados pelos três.
  Closes #360.

- **Um `Escape` fechava todos os overlays abertos de uma vez.** Cada overlay
  escutava `keydown` no `window` e fechava em qualquer `Escape`, sem olhar se outra
  camada já tinha tratado a tecla. Medido no Chrome, com tecla real:

  | dentro de | camada interna                                                                                      | antes           | depois             |
  | --------- | --------------------------------------------------------------------------------------------------- | --------------- | ------------------ |
  | `Modal`   | `DropdownMenu`, `Combobox`, `MultiSelect`, `Popover`, `ContextMenu`, célula editável do `DataTable` | fechava as duas | fecha só a interna |
  | `Modal`   | outro `Modal`                                                                                       | fechava os dois | fecha só o de cima |
  | `Drawer`  | `Popover`                                                                                           | fechava os dois | fecha só o interno |

  A issue relatava um caso (menu dentro de modal) e propunha checar
  `defaultPrevented` no `Modal`. Isso resolve só metade: modal sobre modal,
  `Popover` e `ContextMenu` são **dois listeners no `window`** para o mesmo
  evento, e nenhum vê o outro. Agora existe uma pilha interna de camadas com um
  único listener: só a camada aberta mais recentemente reage, e a tecla já
  consumida por um handler de elemento (`preventDefault()`) é ignorada. Entram na
  pilha `Modal`, `Drawer`, `BottomSheet`, `Lightbox`, `Popover`, `ContextMenu`,
  `NavigationMenu`, `Menubar` e `Tooltip`.

  - A ordem da pilha vem da **renderização**, não do efeito. Efeitos rodam
    filho-primeiro, então um modal que monta já com outro aberto dentro dele
    punha o de fora no topo.
  - `closeOnEsc={false}` (e `dismissOnEsc={false}` no `BottomSheet`) **bloqueia**
    a tecla em vez de deixá-la passar para o modal de baixo.
  - `Combobox` e `MultiSelect` passam a consumir o `Escape` que fecha a lista. Com
    a lista fechada, a tecla segue para o overlay de fora.
  - O `Escape` que cancela um arrasto do `useSortable` é tratado em captura e
    consumido, para não fechar o modal no meio do arrasto.
  - `Tooltip` passa a fechar no `Escape`, como pede o WCAG 2.2 SC 1.4.13.
  - `Escape` durante composição de IME é ignorado.

  A doc do `Modal` listava `dismissOnBackdrop`/`dismissOnEsc`, que são props do
  `BottomSheet`. As do `Modal` são `closeOnBackdrop`/`closeOnEsc`. Corrigido nas
  duas línguas.

  Custo medido com `npx size-limit`, `main` (0.66.0) contra esta branch: barrel ESM
  131,14 → 131,54 kB (+0,40 kB), CJS 156,43 → 156,61 kB (+0,18 kB). Os tetos vão
  para 133,5 / 159 kB, o mesmo valor do #371 e do #373: os três tocam a mesma
  linha, e #371 + #374 juntos já passavam do teto anterior no CJS (157,85 kB).
  Closes #372.

- **`Combobox`, `MultiSelect`, `HoverCard`, `NavigationMenu` e `Menubar` eram
  cortados por ancestral com `overflow`, dois deles dentro de composições do
  próprio SDK.** Mesma causa do #360: painel `position: absolute` dentro da árvore.
  Medido no Chrome a 1440 px (grade de 36 pontos com `elementFromPoint`):

  | componente       | onde                           | antes       | depois |
  | ---------------- | ------------------------------ | ----------- | ------ |
  | `Combobox`       | última linha de um `DataTable` | 0% visível  | 100%   |
  | `MultiSelect`    | última linha de um `DataTable` | 0% visível  | 100%   |
  | `HoverCard`      | última linha de um `DataTable` | 17% visível | 100%   |
  | `NavigationMenu` | slot `nav` do `Navbar`         | 0% visível  | 100%   |
  | `Menubar`        | slot `nav` do `Navbar`         | 0% visível  | 100%   |

  O `nav` do `Navbar` e o `main` do `AppShell` têm `overflow-x: auto`, e pela regra
  do CSS isso força `overflow-y` a `auto`: `<Navbar nav={<NavigationMenu …/>}>`, a
  composição óbvia, cortava o submenu inteiro. Os cinco ganham `portal` (default
  `true`) sobre a mesma ancoragem do #360, e dois defeitos só apareceram ao medir:

  - **A lista do `Combobox` perdia a fonte.** Em `body`, o painel herda do documento
    e não do root do componente: as opções saíam em `"Times New Roman"`. O que o
    root declara (`font-family`, e `font-size` nos menus) agora vai também no painel
    em portal. Um guard novo, `test/portal-inheritance.test.ts`, lê o CSS e reprova
    propriedade herdada que não chega ao painel — o jsdom não calcula estilo, então
    nenhum teste de componente veria isso. Comparados em browser, fluxo × portal, 8
    painéis × claro/escuro: 16/16 idênticos.
  - **Largura e altura mudam depois de abrir.** A lista toma a largura do campo
    (`matchWidth`) e a altura é medida já nessa largura; um `ResizeObserver` no
    painel e na âncora reposiciona quando a lista encolhe ao digitar ou quando o
    campo do `MultiSelect` ganha uma linha de chips.

  `HoverCard`, `NavigationMenu` e `Menubar` usam a ponte de `Tab` do #371: o
  conteúdo focável do painel continua sendo o próximo `Tab` depois do gatilho.
  `MultiSelect` teve o comentário inline do handler de `mousedown` migrado para a
  docstring do handler.

  Custo medido com `npx size-limit`, base empilhada (#371 + #374) contra esta branch:
  barrel ESM 132,45 → 132,89 kB (+0,44 kB), CJS 157,85 → 158,53 kB (+0,68 kB),
  dentro dos tetos compartilhados de 133,5 / 159 kB.
  Closes #373.

## [0.66.0] — 2026-09-19

### Segurança

- **O bearer token não era vinculado a nenhuma origem, e num upload resumível quem
  escolhia o destino era o servidor.** O SDK escrevia `Authorization: Bearer` em três
  lugares — `api-client.ts`, `upload-with-progress.ts` e `resumable-upload.ts` — e
  nenhum olhava para onde a requisição ia.

  O caminho que fecha a fronteira é o do tus: a criação responde `201` + `Location`,
  o spec permite que seja uma URL absoluta em outro host, e `resolveUploadUrl` a
  aceitava literal. Todo `HEAD`/`PATCH` seguinte levava o token — e os bytes do
  arquivo — para a origem que o servidor nomeou. Não é cenário exótico: **entregar o
  upload a um storage em outro host é a topologia normal do tus** (S3, MinIO). Os
  outros dois caminhos dependiam de a aplicação passar uma URL absoluta, que a doc do
  `buildApiUrl` incentiva como forma de alcançar um segundo host.

  CORS não barrava: requisição cross-origin com `Authorization` dispara preflight, e
  quem responde o preflight liberando o header é o destino.

  Agora a credencial é presa a uma origem de referência — a da `baseURL` no client, a
  do `endpoint` no upload resumível. **A requisição continua saindo**; ela só sai sem
  o header, e um build de desenvolvimento escreve uma linha por origem dizendo qual
  ficou de fora. `Authorization` escrito à mão em `headers` nunca é tocado.

  Achado por um passe da skill `security-audit` sobre `src/auth/` + `src/http/`.
  Closes #365.

  Custo medido com `npx size-limit`, `main` (0.65.0) contra esta branch:

  | fatia                           | antes     | depois    | delta  | teto novo |
  | ------------------------------- | --------- | --------- | ------ | --------- |
  | `http client`                   | 3,84 kB   | 4,12 kB   | +280 B | 4,25 kB   |
  | `resumable upload (tus client)` | 3,29 kB   | 3,51 kB   | +220 B | 3,65 kB   |
  | `typical app`                   | 9,94 kB   | 10,12 kB  | +180 B | 10,3 kB   |
  | `ceiling: full barrel ESM`      | 130,85 kB | 131,14 kB | +290 B | 131,5 kB  |

  Os bytes são a resolução de origem (`new URL`), o conjunto de origens já avisadas e
  a string do aviso de desenvolvimento. O teto do barril CJS não mudou.

### Adicionado

- **`trustedOrigins`** em `ApiClientConfig` e `ResumableUploadOptions`, e o par
  `credentialOrigin` + `trustedOrigins` em `uploadWithProgress` — a declaração
  explícita do segundo host que legitimamente recebe o token. Compara por **origem**,
  então caminho e barra final são ignorados; porta e esquema contam.

- **`isTrustedCredentialTarget(target, reference, trustedOrigins?)`** exportado, para
  quem monta a requisição por fora do client.

- **Política por requisição em `RequestOptions`: `skipAuth`, `skipAuthRetry` e
  `retry`.** `skipAuth` vai sem `Authorization` e não entra no ciclo de refresh — é o
  que login e refresh precisam, e a razão de `createTempestAuth` construir **três**
  clients para um backend só. Agora constrói **um**: `login` e `refresh` usam
  `skipAuth`, `fetchUser` usa `skipAuthRetry`, e o client instanciado a cada
  `fetchUser()` deixou de existir. `options.retry` substitui `config.retry` por
  inteiro, em vez de mesclar. Closes #364.

### Corrigido

- **Valor ausente virava número plausível na tela.** Medido na 0.65.0, com o que chegava
  numa coluna que o backend deixou nula:

  | entrada     | `formatCurrency` | `formatBytes`     | `formatCompactNumber` | `formatDate`      |
  | ----------- | ---------------- | ----------------- | --------------------- | ----------------- |
  | `null`      | `"R$ 0,00"`      | `"NaN undefined"` | `"0"`                 | lança `TypeError` |
  | `undefined` | `"R$ NaN"`       | `"NaN undefined"` | `"NaN"`               | lança `TypeError` |

  Os dois zeros são o que torna isto correção de **dado**, e não de aparência: `NaN`
  pelo menos parece quebrado, enquanto `R$ 0,00` e `0` são números que o leitor não tem
  como questionar — `Intl` converte `null` em zero e ninguém a jusante distingue isso de
  um zero real. O `formatBytes` ia além e imprimia uma unidade inexistente
  (`"NaN undefined"`), porque o expoente saía da tabela de unidades.

  E os formatadores de data **derrubavam a tela**: `null.getTime` é `TypeError`, então
  uma coluna anulável — que é todo `deleted_at`, `expires_at` e metade dos `updated_at`
  de um backend FastAPI — rendia erro, não espaço em branco.

  Os seis formatadores de leitura (`formatCurrency`, `formatBytes`,
  `formatCompactNumber`, `formatPercent`, `formatDate`, `formatDateTime`) agora aceitam
  `null`/`undefined` e respondem `"—"`. Closes #349, closes #353.

  Custo medido com `npx size-limit`: o teto do barril CJS (`require()` sem
  tree-shaking, que ninguém importa inteiro) vai de 155,86 kB para 156,28 kB brotlied —
  **+417 B** —, e o budget sobe para 157 kB. Nenhuma fatia real mudou de faixa.

### Adicionado

- **`ABSENT_TEXT` e a opção `fallback`.** O travessão é o default, e o texto é
  configurável por chamada — `formatDate(value, { fallback: "pendente" })`.
  `formatBytes` e `formatCompactNumber` recebem a opção como **terceiro** parâmetro,
  depois do `decimals`/`locale` que já tinham.

  `formatDateForInput` e `formatDateTimeForInput` respondem `""` por default, e não o
  travessão: é o que um `<input>` lê como "sem valor", e um travessão chegaria como
  conteúdo que o usuário precisa apagar antes de digitar.

### Alterado

- **Ausente e inválido passam a ser distinguíveis.** Valor presente que não dá para
  interpretar continua respondendo `""`; ausente responde `"—"`. Lendo um log, "ninguém
  preencheu" e "o que preencheram está quebrado" são achados diferentes, e antes os dois
  saíam iguais no wrapper que cada app escrevia.

## [0.65.0] — 2026-09-18

### Corrigido

- **Estado selecionado a 1,05:1 — `SegmentedControl`, `Command`, `DropdownMenu` e
  `ContextMenu`.** Os quatro diziam "este está selecionado" trocando uma superfície
  neutra pela vizinha, e o degrau da rampa é curto de propósito: `--tempest-bg` contra
  `--tempest-surface` mede **1,053:1** no claro e **1,085:1** no escuro, onde a WCAG 2.2
  SC 1.4.11 pede 3:1 de indicador não-textual. No `SegmentedControl`, que é seleção
  persistente, esse era o único sinal — o relato que abriu a issue foi "ao clicar nada
  acontece, também não há nenhum indicador visual".

  **A correção sugerida na issue não resolvia, e a medição é o motivo.** Usar
  `--tempest-surface-2` para haver dois degraus dá **1,112:1** no claro e 1,225:1 no
  escuro; os extremos da rampa (`bg` contra `surface-3`) param em 1,240:1 e 1,416:1.
  Nenhum par de superfícies neutras alcança o piso.

  **O tint da marca também não** — e esse é o achado que a issue não tinha.
  `--tempest-primary-soft`, que `ToggleGroup`, `ListTile`, `TreeView` e `NavigationRail`
  usam e que a issue apontou como o padrão certo, mede entre **1,03:1 e 1,61:1** contra
  `--tempest-bg` nas doze marcas do guard de tema, nos dois esquemas: ele muda de matiz,
  e contraste WCAG não conta matiz.

  Os quatro passam a desenhar o estado com uma tinta saturada **sobre** o tint — contorno
  de 2px no `SegmentedControl`, barra de 3px à esquerda nos três menus. Medido no browser
  com a gallery: o indicador fica a **6,14:1** do trilho no claro e a **6,24:1** no
  escuro, contra os 1,007:1 que o tint sozinho entrega.

- **`ApiClient` corrompia todo corpo binário.** `request()` decidia o parse por
  `Content-Type` e caía em `response.text()` para tudo que não fosse JSON — então uma
  resposta `image/jpeg` era lida como UTF-8. Medido no cabeçalho de um JPEG
  (`ff d8 ff e0 00 10 4a 46 49 46`): os 10 bytes que chegam voltam como 18 depois do
  round-trip, 4 deles substituídos por `U+FFFD`, e nenhum `TextEncoder` no caller
  reconstrói o original.

  Agora um `Content-Type` que não é JSON nem textual (`text/*`, XML, CSV,
  form-urlencoded) devolve `Blob`, e um build de desenvolvimento avisa uma vez apontando
  para os métodos novos. Resposta JSON, texto e `204` decodificam exatamente como antes.

- **`<DataTable>` avisava sobre `onSortChange` numa tela sem coluna ordenável.**
  `totalItems` implica `manualSort`, e o guard checava só isso — então toda tabela em
  modo servidor imprimia, em dev:

  ```text
  [tempest] <DataTable> is sorting manually but `onSortChange` is missing: clicking a sortable header changes the arrow and nothing else.
  ```

  inclusive quando nenhuma coluna é `sortable`, isto é, quando não há cabeçalho clicável
  e o estado que a frase descreve não pode ser alcançado. O custo não é o ruído em si: é
  que os avisos legítimos ao lado (`totalItems` sem `page`, `searchable` sem
  `onSearchChange`) passam a ser lidos como ruído, e a saída que o aviso sugere é
  `onSortChange={() => {}}` — callback vazio que o type-checker aceita e que esconderia o
  aviso no dia em que uma coluna `sortable` aparecesse.

  O aviso agora exige pelo menos uma coluna `sortable`, do mesmo jeito que o aviso de
  busca já exigia `searchable`. Closes #341.

- **`formatPercent` devolvia `"NaN%"` para entrada não-finita.** Medido:
  `Intl.NumberFormat` renderiza `NaN` como `NaN%` e `Infinity` como `∞%`, então uma
  divisão por zero lá em cima virava uma tela que parece bug em vez de dado ausente.
  Agora devolve `"—"`, que é a convenção que o `formatDurationMs` de `/perf` já seguia.

  Closes #336.

- **`InstallBanner` e `InstallButton` sumiam no iOS e nos forks sem
  `beforeinstallprompt`.** Os dois eram construídos sobre `useBeforeInstallPrompt`, então
  renderizavam `null` em todo navegador que nunca dispara o evento — iOS Safari e os forks
  Chromium de Android (Mi Browser, UC, Opera Mini, Huawei). É exatamente onde o caminho de
  instalação está escondido (no iOS, atrás do menu **Compartilhar**) e o usuário mais
  precisa de ajuda. Cada app acabava mantendo uma cópia local dos dois só para acrescentar
  as trilhas `ios` e `manual`.

  Agora ambos usam `useInstallPrompt` — que já resolvia `method: "native" | "ios" |
"manual" | "none"` e que os componentes ignoravam. Onde não há prompt, o botão vira
  **"Como instalar"** e revela a instrução daquela plataforma; no Android o texto ainda
  oferece o link `intent://` que reabre a página no Chrome. `null` só sai quando não há o
  que oferecer: já instalado, standalone, ou dentro do período de dispensa.

- **`useInstallPrompt` derrubava o render quando o `localStorage` recusava a leitura.**
  `readDecline` chamava `getItem` sem guarda, e ele **lança** em modo privativo do Safari
  e em iframe cross-origin com storage bloqueado — a exceção subia durante o render. O
  achado apareceu ao portar os componentes, num teste que já existia
  (`shows the banner when storage cannot be read at all`). Leitura e escrita agora são
  best-effort, como toda persistência de conveniência do SDK.

### Adicionado

- **`--tempest-selected-indicator` — o token de estado selecionado.** `#0052cc` no claro,
  `#60a5fa` no escuro; um tema gerado por `createTheme` deriva o seu pelo mesmo método do
  anel de foco (sobe a rampa da marca até alcançar 3:1 contra as quatro superfícies, nos
  dois esquemas). Diferente do anel, **nunca** aceita alfa: `focusRingAlpha` não chega
  até ele, porque indicador translúcido tem o contraste do que estiver embaixo.

  Três guards novos: `src/styles/selected-indicator.contrast.test.ts` (o token alcança
  3:1, e as asserções que fixam por que superfície e tint não alcançam),
  `src/styles/selected-indicator.usage.test.ts` (os quatro componentes desenham o estado
  com o token; nenhum outro o usa) e
  `src/theme/create-theme.selected-indicator.test.ts` (12 marcas × 2 esquemas × 4
  superfícies, mais a garantia de que o alfa do anel não vaza para o indicador).

  Closes #335.

- **`storage.getRaw()` / `storage.setRaw()` — ler e escrever string crua.** `get`/`set`
  passam pelo codec nas duas pontas, então não havia como tocar numa chave que não é do
  wrapper. Isso fazia da adoção uma **migração silenciosa**: a chave que hoje guarda
  `dark` é lida com `JSON.parse("dark")`, que lança, cai no `catch` e devolve o fallback;
  a primeira escrita a substitui por `"dark"` com aspas, que o leitor antigo do app não
  reconhece mais. Nada falha visivelmente — em PWA instalada é preferência resetada, e
  quando a chave guarda refresh token é logout.

  ```ts
  storage.getRaw("tempest-theme"); // "dark" — o que o JSON.parse não lê
  storage.setRaw("tempest-theme", "dark"); // grava sem aspas
  ```

  Mesma política best-effort do par JSON (SSR-safe, nunca lança, silencia quota e modo
  privativo), e disponível em todo store que `createJsonStorage` constrói — num
  `compressedStorage`, cru quer dizer _sem codec_, então `getRaw` devolve a string com o
  marcador `~tgz1:`.

  Closes #340.

- **`client.blob()` e `client.arrayBuffer()` — download binário sem sair do cliente.**
  Mesmo caminho de `request()`: base URL, `getToken`, refresh na 401, `onUnauthorized`,
  log, timeout e retentativa. Sem eles, todo download virava um `fetch` cru ao lado de um
  cliente configurado — refazendo o header `Authorization`, refazendo o tratamento de
  erro, e **sem** o refresh, que é a razão de o cliente existir; cada app versava
  diferente sobre a 401 do binário.

  ```ts
  const imagem = await api.blob(`/analyses/${id}/image`);
  const pesos = await api.arrayBuffer("/models/classifier.onnx");
  ```

  Os dois entram na interface `ApiClient`, então um objeto que a implementa à mão — um
  mock de teste tipado como `ApiClient` — passa a precisar dos dois campos. Cliente criado
  por `createApiClient` não muda em nada.

  Custo medido com `npx size-limit` contra a `main` deste ciclo: a fatia `http client` vai
  de 3,63 kB para 3,84 kB brotlied (+210 B) e a do app típico de 9,67 kB para 9,94 kB
  (+270 B). Os dois budgets subiram junto — 3,9 kB e 10 kB.

  Closes #338.

- **`formatPercent(value, { decimals })`.** A função fixava uma casa decimal e não aceitava
  parâmetro, então quem precisava de outra precisão copiava a implementação inteira. O
  default continua `1`, e `decimals` é **fixo** — preenche além de truncar
  (`formatPercent(0.5, { decimals: 3 })` é `"50,000%"`), que é o que mantém uma coluna de
  números alinhada. `FormatPercentOptions` é exportado.

- **`renderHint`, `hintLabel` e `manualFallbackDelayMs`** em `InstallBanner` e
  `InstallButton`, mais `defaultInstallHint` exportado — a cópia default é PT-BR e nomeia
  as entradas reais de menu, e `InstallHintInput` traz `method` e `openInChromeIntent` para
  quem quiser compor em cima dela.
- **`InstallBannerProps.declineCooldownMs`.** Sem ele a dispensa gravada em `storageKey`
  continua permanente (`"1"`, o que o componente sempre escreveu); com ele a dispensa vira
  timestamp e o banner volta depois da janela. Uma chave que já contém `"1"` segue valendo
  como permanente — foi escrita sob o contrato antigo, e ressuscitar um banner que o
  usuário desligou é pior do que mantê-lo desligado.

  Closes #337.

- **`Select` ganhou `variant="chip"` — o controle sozinho, para linha de configurações.**
  O componente só existia como campo de formulário completo (rótulo, wrapper, slot de
  erro), e numa linha de configurações — ícone e rótulo à esquerda, controle compacto à
  direita — isso empilha dois campos rotulados dentro do mesmo item de lista. A saída que
  todo app tomava era um `<select>` nativo com `appearance: none`, o que duplica o markup
  deste componente e perde junto o anel de foco por token, o estado desabilitado e o
  caret.

  ```tsx
  <ListTile
    title="Idioma"
    trailing={<Select variant="chip" aria-label="Idioma" options={langs} />}
  />
  ```

  **`aria-label` é obrigatório no `chip`**, cobrado pelo tipo (`SelectChipProps`): a
  variante remove o único rótulo visível, e o texto da linha nomeia a linha, não o
  `<select>` — sem ele o leitor de tela anuncia uma combobox sem nome. `SelectProps` passa
  a ser a união `SelectFieldProps | SelectChipProps`; a variante `field` é o default e não
  mudou em nada.

  Closes #339.

### Alterado

- **`ThemeProvider` e `getInitialTheme` passam a usar `storage.getRaw`/`setRaw`** em vez
  de falar com `window.localStorage` direto. A chave `tempest-theme` guarda `dark` puro
  porque o script inline de `themeInitScript()` a lê antes de qualquer JavaScript do app
  — era exatamente a chave do SDK que o `storage` do SDK não conseguia ler. Mesmo
  comportamento observável, um caminho só de acesso ao `localStorage`, três `try/catch`
  a menos.
- **O JSDoc de `get`/`set` agora diz que o valor é JSON-encodado.** Quem lia
  `set<T>(key: string, value: T)` supunha passthrough para o `localStorage`, que é a
  suposição que causava o item acima.

## [0.64.0] — 2026-09-12

### Adicionado

- **`tempest-react-sdk/node-css-loader` — importar o pacote em Node puro.** Desde a
  0.63.0 cada módulo de componente importa sua folha, e Node não tem loader para `.css`:
  `import { Button } from "tempest-react-sdk"` **fora** de um bundler morre antes de ler
  um export.

  ```text
  TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".css"
  ```

  A 0.63.0 respondeu a isso no gate de release — que passou a empacotar o tarball com
  esbuild antes de rodá-lo, que é o caminho de todo consumidor — e **na doc**, dizendo que
  o pacote exige um bundler. A doc era metade da resposta: quem não tem bundler (script
  Node, suíte Jest sem transform de folha, leitura da superfície por introspecção — o
  método de contagem de exports do `CLAUDE.md` incluído) continuava tendo que escrever o
  loader à mão, cada um o seu. Aviso na doc é falta de superfície, então o pacote ships um:

  ```bash
  node --import tempest-react-sdk/node-css-loader seu-script.mjs
  ```

  ```js
  import "tempest-react-sdk/node-css-loader";
  const sdk = await import("tempest-react-sdk");
  ```

  Resolve toda folha para módulo vazio, em `import` **e** `require` — `register()` cobre
  só o grafo ESM, e em CommonJS a folha cai na tabela de extensões, que tenta parseá-la
  como JavaScript (`SyntaxError: Unexpected token '.'`), então as duas metades são
  tratadas juntas. Nada de estilo é emulado: torna o import um no-op, que é a resposta
  certa num contexto que não pinta nada. Bundler não precisa — é a ferramenta que tem o
  loader — e o Vitest também não, porque o Vite processa o CSS.

  O gate de release continua sendo o caminho do consumidor (esbuild) e ganhou um segundo
  passo que roda as **mesmas** asserções em Node cru com o loader publicado; é o que
  mantém o subpath honesto. A suíte fixa as duas metades: que Node de fato falha sem o
  loader, e que para de falhar com ele.

- **`<Chat>` virou mensageiro: anexo, citação, reação, recibo por destinatário, menu de
  ações e tombstone.** Ele renderizava uma thread de texto — agrupada por autor e por dia,
  com "digitando" e composer — e parava no primeiro balão que não é texto puro. Foi
  construindo o `tempest-zap` que isso ficou concreto: o app **não usou** o `<Chat>`,
  escreveu `MessageBubble`, `MessageThread`, `ConversationList` e `MessageComposer`
  próprios, porque nenhum dos itens abaixo tinha onde encaixar no contrato.

  | Campo novo em `ChatMessage` | O que passa a existir                                                                                                   |
  | --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
  | `attachments`               | Imagem (abre no `Lightbox`), vídeo e áudio (players do SDK), nota de voz com waveform, documento como linha de download |
  | `quote`                     | O stub da mensagem respondida, com `revoked`                                                                            |
  | `reactions`                 | Emoji com contagem, marcando a sua                                                                                      |
  | `receipt`                   | `deliveredTo` / `readBy` / `totalRecipients`                                                                            |
  | `deleted` / `edited`        | Tombstone e marca de edição, como estado                                                                                |

  E três props: `onReact`, `messageActions` e `onQuoteClick`.

  Nenhuma dessas peças é UI nova — a imagem abre no `Lightbox` que o SDK já tinha, o vídeo
  e o áudio usam os players que ele já tinha, e as ações abrem o `<ContextMenu>`. O que
  faltava era a composição, e era exatamente ela que cada app refazia igual.

  **Três decisões que a implementação fixou em teste:**

  - **`ChatQuote.revoked` não é enfeite.** Apagar uma mensagem tem de apagar o texto dela
    dentro da resposta de quem citou — senão o conteúdo sobrevive no lugar mais fácil de
    não olhar.
  - **Recibo de grupo precisa de três estados.** `status: "read"` é booleano do remetente e
    não separa "entregue a todos" de "lida por todos". `resolveReceiptState` devolve
    `"sent" | "delivered" | "read"`, com limiar **todos** — reportar "lida" porque uma
    pessoa de nove abriu é o que faz o indicador perder credibilidade. Sem
    `totalRecipients`, o `status` continua mandando.
  - **Ações vão para um menu.** Botão em cada bolha transforma conversa em barra de
    ferramentas; o `<ContextMenu>` dá clique direito, toque longo e o botão `⋮`, que é
    também o caminho do teclado. Mensagem apagada não recebe ações.

  **A thread de texto não paga pelo que não usa.** Medido no `dist` com code splitting: a
  thread sai em **3,67 kB brotli**, o caminho de mídia (`Lightbox` + `VideoPlayer` +
  `AudioPlayer`) em **4,91 kB** num chunk pedido só quando aparece um anexo, e o menu de
  ações em **1,42 kB**, pedido só quando você passa `messageActions`. Sem os dois `lazy()`,
  os mesmos bytes entravam no caminho síncrono de todo chat de suporte.

  Os tetos de `size-limit` subiram junto, com os números medidos — e os dois tetos de
  barrel subiram **de novo** depois do rebase, porque quem estoura é a **soma** do ciclo:
  com o anel de foco medido (#319) já na `main`, o ESM mediu 130,22 kB contra um teto de
  130 e o CJS 155,07 contra 155. Ficaram em 131 kB e 156 kB. Os demais: `typical app` 9,5 → 9,75 kB
  (a fatia não importa `Chat`; o crescimento entra pela contabilização por caminho local,
  que não lê `sideEffects` — a mesma armadilha já registrada). A fatia `Chat` ganhou teto próprio, **11 kB**, que é o teto com mídia
  e menu embutidos (o `size-limit` não faz splitting; o consumidor faz).

  O sweep `axe` da gallery subiu **5 nós de `color-contrast` em `incomplete`** por
  célula (92/92/102/102, medido no CI) e **nenhuma violação nova**: um stub de
  citação sobre `surface-2`, um chip de reação sobre `primary-soft` e os ticks
  dentro de uma bolha tinta são exatamente o caso em que o axe não resolve o fundo.
  Contagem não é piso, então os oito pares da bolha passaram a ser **medidos
  diretamente** num teste novo do e2e, em claro e escuro — e o baseline foi
  atualizado com os números do CI.

  Duas correções vieram junto, achadas pelos guards do próprio repo: `ChatMessage.body`
  passou a ser **opcional** — o guard de exemplos de doc reprovou um exemplo com
  `deleted: true`, e exigir corpo numa mensagem apagada obrigava todo app a inventar um
  placeholder — e o autor da citação deixou de usar `--tempest-primary` como cor de texto,
  que mediu **4,35:1** sobre `--tempest-surface-2` em browser real (abaixo dos 4,5:1 de um
  rótulo de 12 px). A marca continua marcando a citação pela barra lateral, que é indicador
  não-textual e deve 3:1.

### Corrigido

- **O anel de foco de um tema gerado deixou de reprovar contraste.** A 0.61.0 tornou
  `--tempest-focus-ring-color` opaco nos arquivos de estilo, com o racional certo: um anel
  tinto não tem contraste próprio, tem o contraste do que estiver embaixo. O `createTheme`
  continuou derivando o token com `focusRingAlpha`, default `0.35` — e como `applyTheme`
  injeta um `<style>` no head, o tema gerado **vence a cascata** sobre o `colors.css`. Todo
  app que tematizava pelo caminho documentado reintroduzia exatamente o anel que a release
  tinha removido, sem poder corrigir por CSS próprio.

  Medindo, o defeito é maior que "o default do alfa está errado". Doze marcas contra as
  quatro superfícies (`--tempest-bg`, `--tempest-surface`, `-2`, `-3`) nos dois esquemas —
  96 pares:

  | anel                                     | pares acima de 3:1 (WCAG 2.2 SC 1.4.11) |
  | ---------------------------------------- | --------------------------------------- |
  | `500` com alfa 0.35 (o default anterior) | 3 de 96                                 |
  | `500` opaco                              | 58 de 96                                |
  | degrau escolhido por medição             | **96 de 96**                            |

  Opaco sozinho deixaria o roxo `#8100D7` do relato a **1,91:1 no tema escuro** — o mesmo
  roxo que passa a 7,20:1 no claro — e um amarelo a 1,43:1 no claro. Então o degrau passou
  a ser escolhido como o `--tempest-primary-on-soft` já era: o gerador começa no `500` e
  sobe a rampa até o anel alcançar 3:1 contra **todas** as superfícies que aquele tema vai
  pintar (as do SDK, ou as geradas quando o tema também nomeia `gray`). Marca que já
  alcança o piso no `500` mantém a cor exata.

  Uma armadilha do caminho ficou fixada em teste: a rampa **escura** é invertida
  (`createColorScale` faz do `50` o degrau mais escuro, que é do que `--tempest-bg` é
  feito), então descer a rampa no escuro — que parece a inversão certa — é a direção
  errada; medido, deixava uma marca quase preta com anel a 1,04:1 sobre o próprio fundo.

  `focusRingAlpha` continua na API, agora sem default: passar valor abaixo de `1` emite o
  anel translúcido pedido **e** um aviso em build de desenvolvimento. O guard novo
  (`src/theme/create-theme.focus-ring.test.ts`) mede a saída do `createTheme`, que é o que
  `styles/focus-ring.contrast.test.ts` não alcança — ele afere os arquivos, e o valor que
  vence a cascata é produzido em runtime.

- **`ContextMenu` passou a abrir no toque, e a caber na tela.** Ele escutava só
  `onContextMenu`, e toque não tem clique direito: **medido** no Chrome com emulação
  de toque (perfis Pixel 7 e iPhone 13), um toque segurado por 900 ms produz
  `pointerdown`, `touchstart`, `pointerup`, `touchend` e `click` — e **nenhum**
  `contextmenu`. Toda ação atrás de um `ContextMenu` era inalcançável no celular, sem
  erro nenhum a que se agarrar: o menu simplesmente nunca abria.

  Três mudanças, por ordem de valor:

  - **Toque longo**, ligado por default e independente do `trigger`, com `pointerdown`
    filtrado por `pointerType !== "mouse"` (o mouse já tem o gesto dele, e segurar o
    botão esquerdo é como começa um arrasto). O timer é cancelado quando o dedo anda
    mais de 10 px — senão toda rolagem que começa sobre o gatilho abre um menu — e o
    `click` que o dedo deixa para trás é engolido, para abrir o menu sobre um balão de
    conversa não abrir também o balão. `longPressDelay={0}` desliga.
  - **Clamp na viewport.** O menu é medido depois de montar e puxado para dentro da
    tela, com `viewportMargin` (default `8`) de folga. Medido antes: em 320 px de
    largura, um menu de 180 px aberto em `x=235` ia até 415 — **95 px fora da tela**,
    cortando a borda direita de todo rótulo.
  - **`trigger="contextmenu" | "click" | "both"`**, default `"contextmenu"`. `"click"`
    é o caso do `⋮`, onde clique direito é o gesto errado no desktop e impossível no
    toque.

  Junto, a a11y de teclado que faltava: o menu **recebe o foco ao abrir** (antes o foco
  ficava no gatilho e o leitor de tela não anunciava nada), `Home`/`End` foram
  adicionados às setas que já existiam, e o menu fecha em `scroll` e `resize` — ele é
  posicionado em coordenadas de viewport, então uma página que rola por baixo o deixava
  apontando para nada.

  Uma armadilha do caminho ficou fixada em teste: o `Portal` renderiza `null` no
  primeiro passe e monta num efeito, então um `useLayoutEffect` disparado pela abertura
  lê um ref ainda vazio — não mede nada e não foca nada. O nó entra por **callback ref
  em estado**, que é o que faz o efeito rodar no render que tem o elemento.

## [0.63.0] — 2026-09-09

### Adicionado

- **Cada componente carrega o próprio CSS.** `import { Button }` passou a trazer a folha
  do botão junto do markup, em qualquer bundler e sem plugin — o app importa a fundação e
  nada mais. Antes, o CSS por componente existia (`styles/<X>.css` desde a 0.60.0) mas
  nada ligava o JavaScript a ele: o consumidor mantinha a lista à mão, ou rodava
  `tempestStyles()`, que só existe para Vite.

  Vite não faz essa ligação em library mode. Medido com `cssCodeSplit: true`: emite uma
  folha por módulo CSS e injeta o import em **nenhuma** delas, porque num build de app
  aquele elo vira uma tag `<link>` no HTML. Então ele é escrito depois do build
  (`scripts/link-component-css.mjs`), sobre o mesmo mapeamento exato que o
  `split-css.mjs` já calcula — ESM e CommonJS.

  Medido num app Vite montando `Button`, `Card` e `Badge`:

  | O que o app importa                             | raw       | brotli      |
  | ----------------------------------------------- | --------- | ----------- |
  | `styles.css`                                    | 241,73 kB | 29,15 kB    |
  | fundação + os componentes montados              | 27,40 kB  | **4,49 kB** |
  | idem, com `tempestStyles()` enxugando os tokens | 21,86 kB  | **3,37 kB** |

  O mesmo app em webpack, sem plugin: 28,53 kB / 4,88 kB — o corte não depende de bundler,
  e `sideEffects: ["**/*.css"]` é o que deixa a folha de um componente não alcançado cair.
  Validado em browser real: 37 seletores comparados com `transition` desligada, claro e
  escuro, computed styles **idênticos** ao `styles.css` inteiro. `styles.css` continua
  publicado, e importá-lo junto não duplica — o bundler deduplica contra a folha que o
  componente importou (medido: a regra base do `Button` aparece uma vez).

- **`tokens: "used" | "all"` no `tempestStyles()`, default `"used"`.** Com as folhas de
  componente chegando sozinhas, `tokens.css` virou o maior item único do CSS servido:
  2516 B brotli contra 1689 B de todas as folhas do app de três componentes juntas. O
  plugin agora fecha o transitivo dos tokens que as folhas — e o CSS do próprio app —
  consultam, e emite só esses: 105 dos 220 naquele app, 4,49 → 3,37 kB brotli.

  O fechamento é de alcançabilidade, não um filtro: um token cujo valor nomeia outro
  (`--tempest-primary: var(--tempest-primary-500)`) traz o alvo junto, senão o `var()`
  resolveria para nada. Nome de token montado em runtime
  (`` `var(--tempest-${tone})` ``) desliga o corte e emite a folha inteira — mesmo
  desenho do fallback de namespace import.

  **Embutir os tokens dentro de cada folha de componente foi medido e rejeitado**: custa
  +14 kB raw para devolver 351 B brotli, e põe N blocos `:root` de mesma especificidade
  competindo com o `:root` do app, o que quebraria `createTheme` e qualquer override.

- **`styles/component/<Componente>.css` — o caminho canônico da folha de um componente.**
  Duas folhas de componente colidiam com nome de grupo num sistema de arquivos que ignora
  caixa (`Chat.css`/`chat.css`, `Layout.css`/`layout.css`), e no macOS e no Windows o
  grupo — escrito depois — ganhava. Enquanto o consumidor escolhia o import à mão isso
  custava bytes (o grupo é superset do componente); com o componente importando a própria
  folha passaria a ser o arquivo errado. `styles/<Componente>.css` continua funcionando,
  como um `@import` de uma linha, e a doc marca a preferência. O build agora **falha** se
  dois componentes colidirem entre si.

### Corrigido

- **O gate de release reprovava o pacote: importar o SDK deixou de funcionar fora de um
  bundler.** Com cada `*.module.js` importando `styles/component/<X>.css`, o passo de smoke
  do `release-npm.yml` — que instalava o tarball e fazia `import()` em Node cru — morria com
  `ERR_UNKNOWN_FILE_EXTENSION: Unknown file extension ".css"` **antes** de qualquer asserção,
  e o publish nunca acontecia. Alcance medido: **126 módulos ESM e 126 CJS**, e o caminho CJS
  quebra igual (`require("../styles/component/BrazilMap.css")`).

  O smoke passou a exercitar o tarball como todo consumidor o exercita — **por um bundler**:
  `esbuild --bundle --loader:.css=empty` e depois `node` no resultado. Os dois guards do
  smoke anterior sobrevivem, medidos: peer faltando derruba o bundle (esbuild sai 1 em
  `Could not resolve "react-router"`) e export faltando derruba a execução (sai 1 em
  `missing exports:`). A asserção saiu do YAML para `scripts/smoke-imports.mjs`, que o
  Prettier formata e que reproduz o gate localmente; a contagem que ele imprime — **564
  exports** — bate com a do barrel, porque `Object.keys` sobre um namespace usado
  dinamicamente não é tree-shakeado.

  **Servir um segundo build por condição `"node"` do `exports` foi considerado e rejeitado**:
  duplicaria os 126 módulos e mais um caminho no `link-component-css.mjs` para atender um
  consumidor que a decisão de escopo do SDK (client-side only, SPA Vite) já não tem. O
  requisito ficou escrito onde o leitor o encontra — README, `docs/styles.md` e
  `docs/styles.en.md` —, junto do `moduleNameMapper` que uma suíte **Jest** precisa. No
  Vitest nada muda: o Vite processa o CSS.

- **Os budgets de `size-limit` mediam o CSS de todo o pacote em cada fatia de JavaScript.**
  Sintoma: `{ cn }` — que não toca componente nenhum — passou a medir 25,19 kB. Causa: os
  checks importam `./dist/...` por caminho, então nada resolve por `node_modules` e o
  esbuild nunca lê o `sideEffects` do `package.json`, mantendo todo import de CSS. Num app
  real com o SDK instalado a mesma fatia dá **436 B, sem folha nenhuma emitida**. Os limites
  saíram para `.size-limit.checks.json` e `.size-limit.js` carrega um plugin que resolve
  folha para módulo vazio nas fatias de JavaScript; o CSS continua orçado pelos checks
  `styles*`, que apontam para as folhas direto.

## [0.62.0] — 2026-09-07

### Adicionado

- **`schema` em `createEventStream`, `useEventStream`, `createWebSocket` e `useWebSocket`
  ([#316](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/316)).** O tipo
  genérico (`useEventStream<Notificacao>`) é uma promessa sobre o servidor que o TypeScript
  não tem como cumprir — ele apaga em runtime. Medido no `alofans-frontend`: o backend
  entregou um frame de heartbeat **vazio**, `JSON.parse("")` lançou, e sem `onParseError` o
  `decodeFrame` entregou a string crua anunciada como o tipo do app — que gravou
  `message: undefined` no IndexedDB e renderizou notificação vazia, sem um erro no caminho.
  Havia um schema zod escrito para aquele frame, usado **só** para derivar o tipo. O mesmo
  padrão na `servus-frontend`: sete handlers com `data as SSENewCandidate`, nenhuma
  validação em runtime.

  Agora validar é o caminho pronto, no lugar onde o `JSON.parse` já mora:

  ```tsx
  useEventStream<Notificacao>(url, {
    schema: notificacaoSchema,
    onValidationError: (issues, raw) => logger.warn("drift", { issues }),
    onMessage: ({ data }) => salvar(data),
  });
  ```

  - **Sem `schema`, nada muda** — fallback histórico e aviso único inclusive.
  - Frame que não casa **não é entregue**, a mesma regra que `onParseError` já segue, e
    `onValidationError` recebe `issues` (`path` pontilhado + `message`) e o texto cru. Sem
    `onValidationError`, um build de desenvolvimento avisa **uma vez** por transporte — um
    frame descartado em silêncio é a forma mais difícil de falha de notar.
  - O valor entregue é a **saída** do schema, então `z.coerce`, `.default()` e
    `.transform()` valem. `parser` decodifica primeiro e o `schema` valida o que ele
    devolveu.
  - Aceita [Standard Schema](https://standardschema.dev) (`~standard`: zod >= 3.24,
    valibot, arktype) **ou** `.safeParse`, que cobre o zod 3.23 do piso do range. Nenhuma
    dessas libs entra como dependência — a validação é chamada pela interface. Novos tipos
    exportados: `SchemaLike`, `SchemaIssue`, `StandardSchemaLike`, `SafeParseSchemaLike`.
  - Schema assíncrono é **reportado**, não aguardado: o frame é decodificado dentro do
    handler de `message` e entregue de lá, então `await` entregaria os frames na ordem em
    que as validações resolvessem.

### Alterado

- **Tetos do `size-limit` do barrel inteiro: ESM 127 → 127,5 KB, CJS 151,5 → 152,5 KB.**
  Medido antes e depois da validação de frame: ESM **126,29 → 126,82 KB** (+530 B), CJS
  **151,2 → 151,6 KB** (+400 B) brotli. São os dois tetos de "ninguém importa isto" — a
  fatia que o consumidor paga de verdade não mudou, porque o gate de `schema` só entra no
  grafo de quem passa a opção. Os bytes compram a validação e o `pong` que sobrevive a ela.

### Corrigido

- **O `pong` do heartbeat não podia depender do schema do app, e dependia.** Ao ligar
  `schema` no `createWebSocket`, o ping do servidor (`{"type":"ping"}`) não casa com o
  schema de payload de app nenhum — então ele seria descartado antes do `respondToPing`, e
  o `tempest-fastapi-sdk` fecha o socket com `4408` uma vez por `WS_HEARTBEAT_TIMEOUT`.
  O defeito não estava na issue: apareceu ao ligar as duas opções juntas. A resposta agora
  é decidida do **texto** do frame quando ele não foi entregue (com um teste de substring
  na frente, para o frame comum seguir com um scan só), porque o heartbeat é contrato do
  transporte com o servidor, não do app com o payload dele.

## [0.61.0] — 2026-09-07

### Corrigido

- **O anel de foco reprovava 3:1 nos dois temas, e nenhum guard media isso.**
  `--tempest-focus-ring-color` era semitransparente desde a 0.1.0, e é essa a causa
  única: **um anel tinto não tem contraste próprio — ele tem o contraste do que
  estiver embaixo**, então o número muda com a superfície e não é propriedade do
  token. Medido, o pior caso nas quatro superfícies dava **1,60:1** no tema claro e
  **2,24:1** no dark, contra os 3:1 que a WCAG 2.2 (SC 1.4.11) exige de indicador
  não-textual. Alcançava 64 usos.

  | tema  | antes                      | pior caso | agora     | pior caso     |
  | ----- | -------------------------- | --------- | --------- | ------------- |
  | claro | `rgba(0, 102, 255, 0.35)`  | 1,60:1 ❌ | `#0066ff` | **3,90:1** ✅ |
  | dark  | `rgba(96, 165, 250, 0.45)` | 2,24:1 ❌ | `#60a5fa` | **5,40:1** ✅ |

  Nenhum dos dois é o `--tempest-primary` do seu tema, e não por acaso. No claro
  eles seriam a **mesma cor** (`#0066ff`), então o anel de um Button primary era a
  tinta do preenchimento separada por 2px de superfície — halo, não anel; medido em
  browser antes da troca. No dark, `#3b82f6` dá 3,73:1 contra `--tempest-surface-3`
  e a margem some assim que o anel encosta numa superfície de app que o SDK nunca
  aferiu.

  **O fallback do `var()` carregava o valor antigo**, em `reset.css` e no
  `scoped.css` gerado dele: `var(--tempest-focus-ring-color, rgba(0, 102, 255, 0.35))`,
  medido em **1,678:1** num escopo onde `colors.css` não cascateia. Trocar por um
  literal não resolve — para passar 3:1 nos **dois** temas a cor precisa ficar entre
  0,112 e 0,300 de luminância relativa, e nenhum azul da rampa fica (`#0052cc` dá
  5,50:1 no claro e 2,01:1 no dark). O fallback passou a ser `currentColor`: a cor do
  texto, já aferida contra a superfície em que o texto está, acompanhando o tema de
  graça. Medido em Chromium, o pior caso não é o texto comum (17,75:1) e sim um link,
  onde `currentColor` é a cor que o **user agent** já pôs: **9,40:1** no claro,
  **8,13:1** no dark. Bem acima do piso, mas número diferente do que supor o token
  daria — o guard afere os dois. E dois componentes caíam para
  `--tempest-primary-100` como fallback, que mede **1,01:1** nos dois temas.

  O que esse fallback **não** cobre foi medido junto, e vale mais que ele: os
  componentes do SDK declaram o anel com `var(--tempest-focus-ring-color)` sem
  fallback — 59 usos — então com o token indefinido a declaração é inválida em
  computed-value time e cai para `outline: none`. Tendo vencido a cascata, ela não é
  socorrida pela regra do reset. `Button` e `Input` perdem o anel inteiro enquanto o
  markup nu do app o mantém. `tokens.css` é pré-requisito de `scoped.css` e de
  `base.css`, e a doc passa a dizer isso.

  **A lacuna não era um valor que escapou — era uma categoria que nenhum teste
  media.** `contrast.test.ts` cobre par (texto, fundo) a 4,5:1; indicador
  não-textual tem outro piso e não entrava em lugar nenhum. `src/styles/focus-ring.contrast.test.ts`
  passa a aferir cada token usado como indicador contra **as quatro** superfícies nos
  dois temas, mais uma asserção de que a cor é opaca — sem ela o token voltaria a
  ter alfa e as razões seguiriam sendo calculadas dos canais opacos, passando
  enquanto o anel pintado falha. Uma varredura fecha o conjunto: cor usada como
  indicador que o arquivo não mede derruba o build.

  A doc ensinava o defeito. O exemplo de customização do anel em `docs/styles.md`
  era `rgba(124, 58, 237, 0.4)` — semitransparente, a mesma armadilha — e agora traz
  cor opaca, o piso, e contra o que medir.

### Corrigido

- **`ImageCropper`: o slider de zoom deixa de colapsar para `width: 0`.** `.zoom`
  trazia `flex: 1; min-width: 0`, e `min-width: 0` existe justamente para deixar um
  item flex encolher além do min-content — que para um `<input type="range">` é o
  controle inteiro. Numa linha de controles apertada sobrava só o thumb: medido a
  390px, `getBoundingClientRect().width` **0**. O botão ao lado, que não encolhe,
  seguia com anel de foco — então a mesma barra tinha um controle acessível por
  teclado e outro aparentemente não, que foi como o defeito chegou reportado.

  A correção é piso (`flex: 1 1 6rem`) mais `flex-wrap: wrap` no `.controls`, para a
  largura que o slider recusa a ceder virar quebra de linha em vez de colapso.
  Medido depois: 390px → **196,91px** com o anel inteiro nos quatro lados; 1280px →
  858,56px, idêntico ao anterior. Com os dois itens reais a linha cabe até **290px**
  de viewport e abaixo disso o slider vai para linha própria com ~200px, sem
  overflow.

- **`ImageCropper`: a prévia deixa de ser esmagada por um reset de app.** `.image`
  neutralizava `max-width` e não `max-height`, e a imagem é dimensionada por style
  inline a partir do zoom — então qualquer `img { max-height: 100% }` do app capa a
  altura, porque uma regra de elemento (0-0-1) não encontra concorrência naquele nó.
  Reportado num frame 336×336 com `aspect={1}` e zoom 3: `img.style` 1008×1008,
  renderizado **1008×336**.

  O que torna isso pior do que parece é como se esconde. O `crop()` monta o retângulo
  com `computeCropRect({ image: natural, frame, zoom, offset })` e **não lê o elemento
  renderizado**, então o recorte exportado sai correto enquanto a prévia mente. O
  usuário arrasta contra uma imagem deformada, confirma, e recebe um enquadramento que
  não viu. Não há sintoma que aponte para o CSS.

  Guardado duas vezes: a declaração, e uma varredura afirmando que **nenhum** CSS
  module do SDK neutraliza um `max-*` sem o outro — a assimetria é a forma do bug onde
  quer que apareça. `.image` era a única ocorrência no `src/`.

- **`gen-scoped-reset.mjs` falha o build quando um seletor do reset não sobrevive à
  geração.** `scopeSelector` devolvia `null` tanto para regra dropada de propósito
  quanto para regra que ele não sabia reescrever, e o `main` tratava as duas igual:
  pular. Uma forma de seletor não suportada sumia do `scoped.css` levando as
  declarações junto, sem deixar rastro na saída, no log nem nos testes.

  Reportado como o `:focus-visible` pelado tendo sumido — o que deixaria todo controle
  que conta com o reset sem anel de foco sob `reset: "scoped"`, que é o **default** do
  plugin. Medido contra a 0.60.0 publicada, aquele sobrevive: a regra está no
  `dist/styles/scoped.css`, duas vezes, nas duas metades. Mas o relato está certo sobre
  o mecanismo, e é o mecanismo que muda aqui — gerador cujo modo de falha é o silêncio
  não pode ser confiado com o box model do SDK.

  São dois guards, porque o silêncio tem duas formas. O resultado de `scopeSelector`
  virou discriminado, e seletor `unreachable` derruba o build se nomeando; simulando o
  rewriter que a issue supõe, ele acusa exatamente `:focus-visible`,
  `:where(ul, ol)[class]` e `:where(button, a, label, summary) > svg:only-child`. E
  `assertNoPropertyLost` pega a metade sutil — regra que produz saída **e** perde uma
  declaração no caminho, que ler o arquivo gerado não revela: toda propriedade do
  `reset.css` precisa aparecer no gerado, com as de documento (`tab-size`,
  `background-color`, `height` e o par prefixado) escritas em `DOCUMENT_PROPERTIES`.

  `scoped.css` é regerado byte a byte idêntico — os guards não mudam a saída.

## [0.60.0] — 2026-09-07

### Adicionado

- **`tempestStyles()` — o CSS do SDK deixa de ser lista mantida à mão.** Plugin
  Vite novo em `tempest-react-sdk/vite`: ele lê os imports que o app já escreve,
  fecha o transitivo pelo grafo de módulos publicado e resolve
  `tempest-react-sdk/styles/auto.css` para exatamente as folhas que aquele app
  alcança.

  O fecho transitivo é a metade que uma lista à mão erra. Um componente paga o CSS
  de todo componente do SDK que renderiza por dentro: medido no `dist/`,
  `<DataTable>` sozinho precisa de **6** folhas e `<AIChat>` de **7**. Uma lista de
  uma folha por componente que o app nomeia está errada, e o sintoma é um filho sem
  estilo lá no fundo — nada que apareça em review.

  `auto.css` é arquivo **real** que sem o plugin resolve para a folha completa,
  então tirar o plugin custa bytes, nunca correção. Mesmo desenho do
  `tempest-react-sdk/icons/virtual` (#170).

- **`styles/tokens.css` e `styles/scoped.css` — a fundação sem o sequestro do
  documento.** `core.css` era fundação **e** reset global no mesmo arquivo, e o
  reset reivindica `html`, `body`, `#root`, `button`, `input`, `table`,
  `:where(ul, ol)[class]` e `:focus-visible`: medido, **44 dos 46** seletores dele
  tocam markup que o app é dono. Num app que o SDK monta inteiro é o desejado; num
  app com layout próprio é o SDK tomando a página.

  A saída óbvia — remover o import — é pior, e o motivo não é visível: **os
  componentes são escritos contra o reset.** `.tempest_button` conta com
  `button { background: none; border: 0; padding: 0 }`, toda conta de largura conta
  com `box-sizing: border-box`, os campos contam com `font-family: inherit`. Sem o
  reset o que se perde não é acabamento, é o box model — que é exatamente o
  "removemos o import e alguns componentes ficaram sem estilo nenhum" relatado.

  A fundação passa a vir em peças, e a divisão é mecânica, não curada: bloco cujas
  declarações são **todas** custom property é token; o resto é reset.

  | Entrada             | Traz                                         | Toca markup do app? | brotli  |
  | ------------------- | -------------------------------------------- | ------------------- | ------- |
  | `styles/tokens.css` | os 373 tokens `--tempest-*` + `color-scheme` | não                 | 2,46 kB |
  | `styles/scoped.css` | o reset sob `:where([class*="tempest_"])`    | não                 | 0,84 kB |
  | `styles/base.css`   | o reset global                               | sim                 | 0,82 kB |
  | `styles/core.css`   | `tokens` + `base`, inalterado                | sim                 | 3,23 kB |

  `color-scheme` viaja com os tokens e não com o reset, por mais que não seja
  custom property: é ela que manda o browser pintar scrollbar, popup de `<select>`,
  autofill e date picker no tema ativo — superfícies que nenhuma regra `.tempest_*`
  alcança (é a #295). Deixá-la para trás dava as cores do SDK com o chrome do
  browser ainda em claro.

  `scoped.css` é gerado de `reset.css` por `scripts/gen-scoped-reset.mjs`, não
  escrito à mão — as duas cópias driftariam, e a que drifta é a que ninguém lê.
  `:where()` é o que mantém isso um **republish**: contribui zero de
  especificidade, então cada seletor pesa o que pesava global e override do app que
  ganhava antes continua ganhando.

### Alterado

- **`npm run build` ganha três passos** (`gen-scoped-reset` antes do `tsc`,
  `gen-style-manifest` e a reordenação de `copy-css-assets` para depois do
  `split-css`, que limpa `dist/styles/`). `split-css.mjs` passa a emitir
  `tokens.css`, `base.css` e `auto.css` junto do que já emitia; `core.css` sai
  **byte a byte igual**.

- **`docs/styles.md` deixa de avisar e passa a oferecer.** A admonition
  `!!! danger "core.css não é opcional"` descrevia um beco sem saída — o leitor com
  layout próprio não tinha terceira opção para escolher. Agora tem, e o aviso virou
  o link para ela.

## [0.59.0] — 2026-09-05

### Corrigido

- **`describeApiError` volta a mostrar a sentença que o servidor escreveu para um
  campo.** Desde a 0.54.0 (`namedField`) o `ApiError.fields` passou a vir
  preenchido a partir do envelope achatado que um backend `tempest-fastapi-sdk`
  manda. O efeito colateral estava no `describeApiError`, que devolve a frase fixa
  sempre que `fields` tem algo: como `fields` passou de **nunca** para **sempre**
  contra esse backend, a mensagem na tela regrediu de "CPF ou CNPJ inválido" para
  "Confira os campos destacados e tente de novo.".

  A frase genérica pressupõe uma tela **destacando** os campos, e nenhum app lia
  `error.fields` no dia do bump: o recurso novo melhorou algo que ninguém usava
  ainda e piorou o único que todo mundo usava. Não apareceu como quebra no
  CHANGELOG porque nada quebrou por dentro — o que mudou foi a frequência.

  A regra nova é **identidade, não heurística**: o `detail` é devolvido quando
  `fields` tem exatamente uma entrada e ela é o próprio `error.detail`. O
  `collectFields` só monta isso a partir do envelope achatado, onde o servidor
  escreveu uma frase pronta sobre um campo. A linha que o FastAPI monta
  (`"items.0.price: Input should be greater than 0"`) vem da **lista** `detail`, e
  ali as entradas de `fields` são as mensagens por issue, não o `detail` — então
  ela nunca alcança o ramo novo, e o racional de dez linhas que já estava
  documentado segue valendo.

  `useDetail: false` força a frase fixa. Passar `validation` **não** desliga a
  exceção, de propósito: o `useDescribeApiError` sempre passa `validation`
  (traduzida ou no default), então tratá-la como override faria o ramo nunca rodar
  em componente nenhum — que é onde estão os chamadores que importam.

  Closes #302.

- **A cauda `for field '<campo>' in '<local>'` sai do `detail` e do `fields`.** O
  backend achata o erro em `"CPF ou CNPJ inválido for field 'cpf_cnpj' in 'body'"`
  — frase pronta na língua do app com uma oração em inglês colada no fim. Os dois
  valores dela já chegam como `field` e `location`, que é de onde o `fields` os lê,
  então a cauda não traz nada e ia para a tela. Cada app consumidor criou o próprio
  regex para apará-la.

  O aparo só dispara quando a cauda nomeia **o campo que o envelope resolveu**, e
  nunca esvazia a mensagem. Cauda que nomeia outro campo é outro formato de
  envelope, ou uma frase que genuinamente se lê assim — nos dois casos, texto que o
  SDK não tem como atribuir e por isso não apaga.

- **Os oito nomes que o fallback escondia.** Cada um exigia decisão sobre o
  substituto certo, não busca-e-troca:

  | Usado                       | Virou                     | Onde                                | Consequência que sumiu                                                      |
  | --------------------------- | ------------------------- | ----------------------------------- | --------------------------------------------------------------------------- |
  | `--tempest-surface-hover`   | `--tempest-surface-2`     | `Toggle`, `ToggleGroup`             | **passar o mouse num toggle não-pressionado o fazia parecer pressionado**   |
  | `--tempest-primary-subtle`  | `--tempest-primary-soft`  | `Dropzone`                          | estado de arraste não tingia                                                |
  | `--tempest-font-size-sm`    | `--tempest-text-sm`       | `BarList`, `ErrorText`, `DataTable` | tamanho fixo fora da escala                                                 |
  | `--tempest-font-size-xs`    | `--tempest-text-xs`       | `BarList`                           | idem                                                                        |
  | `--tempest-duration-normal` | `--tempest-duration-base` | `BarList`                           | 200ms fora da escala, e imune ao `prefers-reduced-motion`                   |
  | `--tempest-primary-solid`   | `--tempest-primary`       | `Timeline`                          | fallback já era o valor certo                                               |
  | `--tempest-color-danger`    | `--tempest-danger`        | `ErrorText`                         | fallback aninhado morto                                                     |
  | `--tempest-code-text`       | `--tempest-text`          | `Markdown`                          | a família `--tempest-code-*` é de **sintaxe**; código inline não é realçado |

  O do `Toggle` é o que valeu a regra: `.pressed` pinta `--tempest-primary-soft`,
  e o `:hover` do não-pressionado caía no **mesmo** valor pelo fallback. Medido em
  Chromium depois da correção, hover `#f1f3f6` contra pressed `#eef4ff` no claro e
  `#1d2230` contra `#0f2245` no escuro — distintos nos dois temas.

  O `Dropzone` passou a tingir de fato o estado de arraste: `--tempest-text` sobre
  `--tempest-primary-soft` mede **16,07:1** no claro e **14,17:1** no escuro, e a
  varredura da página no escuro segue com **0 pares abaixo do piso**.

  Closes #294.

- **O tema escuro passa a alcançar o que o browser pinta, e os componentes param
  de pintar superfície com token de escala.** Duas causas distintas produziam o
  mesmo sintoma — fundo claro embaixo de texto claro — e a segunda tinha uma
  terceira escondida atrás dela.

  **`color-scheme` nunca foi declarado.** O SDK sempre _leu_ `prefers-color-scheme`
  (é como o `ThemeProvider` resolve o modo `"system"`) e nunca declarou a
  propriedade CSS de nome parecido. Token não alcança o popup do `<select>`, a
  barra de rolagem, o autofill, o date picker nem o canvas default: quem pinta é
  o user-agent, a partir dessa propriedade. Medido em Chromium com
  `data-tempest-theme="dark"` ligado, `getComputedStyle(html).colorScheme`
  devolvia `"normal"`, um `<select>` sem classe pintava `#efefef` e um `<input>`
  sem classe pintava `#ffffff`, ambos sob o texto `#f1f3f8` do tema — **1,03:1** e
  **1,11:1**. Agora `:root { color-scheme: light }` e
  `[data-tempest-theme="dark"] { color-scheme: dark }`; como vai no seletor de
  atributo e não numa media query, subárvore escura em página clara ganha controle
  nativo escuro junto. Medido depois: **4,80:1** e **10,09:1**.

  **`--tempest-gray-*` é um ramp fixo.** O bloco escuro sobrescreve 2 dos 22
  membros, os dois de chart. Componente que pintava fundo a partir dele mantinha
  fundo claro no escuro enquanto o texto seguia o tema. Trocados por token de
  propósito, todos com **valor idêntico no tema claro**:

  | Componente                       | Era        | Virou                     |
  | -------------------------------- | ---------- | ------------------------- |
  | `SegmentedControl` (trilho)      | `gray-100` | `--tempest-surface-2`     |
  | `Tag` (neutro)                   | `gray-100` | `--tempest-surface-2`     |
  | `StepperInput` (botão hover)     | `gray-100` | `--tempest-surface-2`     |
  | `Sidebar` (item hover)           | `gray-100` | `--tempest-surface-2`     |
  | `Sidebar` (badge)                | `gray-200` | `--tempest-surface-3`     |
  | `PasswordInput` (barra de força) | `gray-200` | `--tempest-border`        |
  | `BottomSheet` (alça)             | `gray-300` | `--tempest-border-strong` |

  Quatro usos do ramp **ficaram**, e um teste guarda a lista com o motivo de cada
  um: o thumb do `Switch` é claro nos dois temas de propósito (token de superfície
  o apagaria contra o próprio trilho), o `Tooltip` é invertido de propósito, o
  marcador neutro do `Timeline` é um ponto sem texto, e `Badge`/`Alert`
  `.neutral.solid` são _preenchimento_ — `gray-700` é escuro nos dois temas. O
  branco do `QRCode` também não é defeito: quiet zone clara é requisito de leitura.

  **A família `-on-solid` não tinha membro neutro, e o `createTheme` não emitia
  nenhum.** `Badge` e `Alert` fixavam `color: #ffffff` no `.neutral.solid` porque
  não havia token para apontar. Adicionado `--tempest-neutral-on-solid` nos dois
  blocos. E o `createTheme` emitia `-solid` sem `-on-solid` para as **cinco**
  famílias, então todo tema gerado ficava com a tinta do SDK — medida contra os
  preenchimentos do SDK — sobre o preenchimento da marca, dois valores nunca
  medidos juntos. Medido na gallery, o `#theme-factory` gerava `gray-700` em
  `#a8b2c6` e recebia o branco por cima: **2,13:1**. Agora as cinco são derivadas
  com o `readableForeground` que o módulo já usava para
  `--tempest-primary-foreground`.

  Medido na gallery reconstruída, tema escuro, `transition` desligada e piso WCAG
  por tamanho de fonte: **0 pares abaixo do piso**, de 16 violações de
  `color-contrast` no baseline. Links de prosa da gallery, que caíam no `#0000ee`
  do user-agent (1,90:1 sobre `--tempest-surface`), ganharam cor de tema.

  Closes #295.

- **O reset passa a reivindicar o `body`, que ele anunciava e nunca tocava.**
  `styles.css` se descreve como shipping "a minimal CSS reset", e em 58 releases
  a **única** regra `body` do bundle esteve dentro do `@media print`. Os 8px de
  `margin` do user-agent sobreviviam em toda app consumidora.

  Isso não é cosmético ao lado do `AppShell`, que é `min-height: 100dvh`: o
  documento media `100dvh + 16px`, então **toda app com AppShell nascia com
  barra de rolagem vertical numa página que cabe na viewport**. Medido em
  Chromium a 1440×900 com a folha de estilo sozinha, sem React:
  `bodyMargin: "8px"`, `overflowPx: 16`. Depois da correção, `"0px"` e `0`.

  Junto vieram a pintura e a cadeia de altura, porque o defeito tem três metades
  e corrigir uma deixava as outras como passo manual:

  ```css
  :where(html, body, #root) {
    height: 100%;
  }

  body {
    margin: 0;
    background-color: var(--tempest-bg);
    color: var(--tempest-text);
  }
  ```

  O `ThemeProvider` escreve `data-tempest-theme` no `<html>` e os tokens moram
  no `:root`, mas isso **declara**, não pinta — nada cobria a área atrás do
  shell, então uma app em tema escuro ficava branca sob e ao redor do próprio
  conteúdo. E `height: 100%` é porcentagem: sem os três elos, um shell de altura
  percentual colapsa no conteúdo. A cadeia vai dentro de `:where()` porque
  `#root` é markup que a folha não desenha — especificidade zero, então qualquer
  regra do app ganha sem `!important`. O `body` fica em 0-0-1, igualmente
  sobrescrevível.

  O reset continua **não** aplicando `font-family` no `body`: o SDK declara
  `--tempest-font-sans` e deixa a escolha para o app.

  `template/` e `template-pwa/` já importam `styles.css`, então o scaffold herda
  a correção sem mudança. A `examples/gallery` **carregava a própria cópia** das
  quatro declarações — que é exatamente o sintoma que a issue descreve, dentro
  da demo do próprio SDK — e foi removida, deixando o reset sustentá-la.

  Closes #299.

### Adicionado

- **`setDevBuild(value)` — o sinal de dev-build que o SDK não tem como ler
  sozinho num app Vite.** A detecção automática lê `process.env.NODE_ENV`, que
  webpack, Rspack e Parcel substituem por um literal enquanto compilam o **seu**
  app. O Vite não substitui nenhuma das duas metades, e num bundle de browser o
  identificador `process` nem existe: a leitura lança, o `catch` devolve `false`,
  e todo diagnóstico de desenvolvimento do SDK ficava mudo — **inclusive sob
  `vite dev`**.

  O mais visível é o relatório de drift do `parseResponse`, que aponta o campo
  divergente e o payload cru: ele foi escrito para o build de desenvolvimento e
  nunca rodou nele num app Vite. Uma linha no bootstrap liga:

  ```ts
  import { setDevBuild } from "tempest-react-sdk";

  setDevBuild(import.meta.env.DEV);
  ```

  A mesma linha alcança os outros quatro usos internos — aviso de `<Icon>` com
  `name` e `slug` juntos, falha de shard de ícone, `QueryClient` estrangeiro e o
  frame JSON.

  O SDK **não** pode ler `import.meta.env.DEV` no lugar do app: o Vite
  substituiria a expressão ao compilar **este pacote**, e o artefato publicado
  carregaria a constante. Só o app é compilado no instante em que a resposta é
  conhecível.

  A leitura automática continua escrita exatamente como estava — member
  expression crua, dentro do `try` —, e o valor configurado entra **na frente**
  dela, não no lugar. Trocar por `globalThis.process?.env?.NODE_ENV` mataria a
  substituição do webpack, que é o único ambiente que acerta hoje.

  Default segue `false`: o relatório embute `JSON.stringify(raw)`, então chutar
  para o outro lado vazaria payload numa string de erro de produção.
  `setDevBuild(undefined)` volta à detecção automática.

  Closes #301.

- **A análise de CSS passa a reportar `var()` com fallback quando a família do
  token existe.** A regra documentada era "`var()` com fallback nunca é
  reportado", e a razão dela é boa — foi ela que derrubou 43 falsos positivos
  quando a análise rodou no CSS do próprio SDK, porque
  `var(--tempest-card-padding, 1rem)` é o **idioma de knob**, não um token. O
  preço era um ponto cego exato: **erro de digitação em nome de token é
  indistinguível de knob**, já que os dois são
  `var(nome-que-não-existe, fallback)`.

  Custou um defeito real: o `Scheduler` pintava evento com
  `color: var(--tempest-primary-contrast, #fff)` — token que nunca existiu —, o
  `var()` caía no `#fff`, e no escuro isso é **3,67:1**.

  O sinal que separa os dois é **a família já existir**.
  `--tempest-primary-contrast` não é declarado, mas `--tempest-primary-*` tem
  doze irmãos que são; `--tempest-card-padding` não tem irmão nenhum. A família
  precisa de pelo menos um segmento depois do prefixo, senão `--tempest-tx` teria
  família `--tempest`, que casa com todo token que existe.

  Medido no `src/` do SDK antes de embarcar, que é a regra do repositório para
  checagem nova de CSS: **5 achados, 5 defeitos reais, nenhum falso positivo**,
  com 36 knobs legítimos calados. Dois sinais mais frouxos foram medidos e
  descartados — casar pelo **último** segmento (`--tempest-font-size-sm` parece
  `--tempest-text-sm`) dá 16 achados e 3 reais, **19% de precisão**, porque todo
  knob de layout do `utilities.css` termina em `-gap` ou `-width`.

- **`UPDATE_AXE_BASELINE=1` reescreve `e2e/axe-baseline.json` com o que a rodada
  mediu.** O ratchet só falha com _mais_ que o baseline permite, então correção
  que remove achado deixa o número velho de pé — e a próxima regressão até aquele
  número passa calada. Baixar à mão significa transcrever quatro tabelas de regra,
  que é por que não acontece.

### Alterado

- **Três tetos do `size-limit` subiram, com o número medido.** O `errors.js`
  cresceu com o aparo da cauda, e ele entra em toda fatia que constrói `ApiError`:
  `slice: http client` 3,6 → **3,7 kB** (medido 3,63), `slice: resumable upload`
  3,2 → **3,35 kB** (medido 3,29), `ceiling: full barrel CJS` 151 → **151,5 kB**
  (medido 151,2). Os bytes compram comportamento — o teto anterior media código
  que deixava a cauda em inglês na tela do usuário.

- **O parser do `contrast.test.ts` passa a tirar comentário antes de partir o
  arquivo.** Ele achava o bloco escuro por `indexOf('data-tempest-theme="dark"')`,
  então um comentário que _menciona_ o seletor colocava o corte no comentário,
  esvaziava o mapa claro e derrubava 24 asserções com
  `token --tempest-success-solid is not defined` — mensagem que não aponta para
  lugar nenhum perto da prosa que a causou. Prosa pode nomear o seletor que
  documenta; quem tem de ser exato é o parser.

## [0.58.0] — 2026-09-05

### Alterado

- **`/vision` passa a vir do `ort-vision-sdk-web@0.8.1`, e o `Classifier` para
  de degradar modelo Ultralytics em silêncio.** Duas suposições decidiam o que o
  modelo recebia e o que você lia de volta, e as duas estavam erradas para uma
  família inteira de arquivos — sem exceção, sem aviso, com resultado da forma
  exata que você esperava.

  `applySoftmax` era `true` por default, e todo export de classificação do
  Ultralytics termina num nó `Softmax`: a tarefa normalizava um vetor já
  normalizado. A operação é monotônica, que é por que isso sobreviveu — o top-1
  continua certo e toda confiança presa a ele está errada. Medido no SDK Python
  contra o pipeline do próprio Ultralytics sobre o mesmo arquivo, o erro
  absoluto máximo de probabilidade foi de `7,6e-07` para `0,82`. E a
  normalização era ImageNet para todo mundo, enquanto a cabeça de classificação
  do Ultralytics consome `[0, 1]` cru.

  Agora as duas leem a metadata do export (`author: Ultralytics`,
  `task: classify` — o mesmo bloco de onde os nomes de classe já vinham). A
  opção nova `normalization` aceita `"auto"` (default), `"imagenet"`,
  `"ultralytics"` e `"none"`; `mean`/`std` continuam sobrescrevendo, e passar
  preset **e** `mean`/`std` juntos lança `RangeError` em vez de preferir um
  calado. `classifier.normalization` e `classifier.appliesSoftmax` reportam o
  que ficou valendo. **Isto muda o que um classificador Ultralytics recebe nos
  defaults** — eles estavam rodando degradados, então a mudança os corrige em
  vez de quebrá-los.

  Junto vieram os providers: `OrtSession.providers` guardava a lista _pedida_, e
  o ORT-Web cai para WASM em silêncio, então uma página pedindo `webgpu` num
  aparelho sem adapter rodava várias vezes mais devagar sem nada no console. O
  novo `detectProviders` estreita a lista pelo que o navegador admite
  (`navigator.gpu` com adapter de verdade, `navigator.ml` existindo), `providers`
  reporta essa lista — best-effort: entrada significa "não descartado" —, e a
  pedida fica em `requestedProviders`. Pedir um provider explicitamente e não
  recebê-lo emite `console.warn`; o default caindo continua quieto. A lista
  efetiva também nunca fica vazia: pedir só `webgpu` sem adapter fazia o
  `InferenceSession.create` rejeitar com `no available backend found`, ou seja,
  **nenhuma inferência** em vez do fallback lento.

  Exports novos no subpath: `detectProviders`, `resolveNormalization`,
  `isUltralyticsClassifier`, `IMAGENET_MEAN`/`IMAGENET_STD`,
  `IDENTITY_MEAN`/`IDENTITY_STD`, `CUSTOM_NORMALIZATION`.

- **`lucide-react` 1.31 → 1.41, e o registro de ícones foi regerado.** São 2065
  slugs (1807 canônicos + 258 aliases) em 46 shards, contra 2024 slugs em 45. O
  bump renomeia ícone: `trash-2` deixou de ser canônico e virou alias de
  `trash`, então `materialToLucide` passou a apontar `delete`,
  `delete_forever` e `delete_outline` para o slug canônico — o guard de
  "nenhum par mira alias depreciado" pegou os três. Slug antigo continua
  resolvendo, porque `<Icon>` resolve alias.

  O teto de `size-limit` da superfície inteira de `/icons` subiu de 145 KB para
  148 KB: os 40 ícones novos mediram **145,62 KB**, 618 B acima do teto
  anterior. Os custos medidos na doc foram refeitos na mesma rodada — maior
  shard 4,78 → **4,92 KB**, mediana 4,19 → **4,31 KB**, menor 1,52 →
  **1,57 KB**, `{ iconNames }` 6,1 → **7,29 KB**, teto absoluto 130,0 →
  **137,3 KB**. A entrada "maior shard" do budget passou a apontar o shard que
  hoje é o maior (`shard-43`).

- **Dependências de desenvolvimento atualizadas dentro do range declarado** —
  eslint 10.8 → 10.10, typescript-eslint 8.66 → 8.69, vite 8.2.1 → 8.2.2,
  vitest 4.1.10 → 4.1.11, playwright 1.62 → 1.63, tiptap 3.29 → 3.31,
  onnxruntime-web 1.27 → 1.29, `@tanstack/react-query` 5.101 → 5.102, entre
  outras. Nenhum range publicado mudou, então o consumidor não vê diferença.
  Ficaram de fora, por serem major: `vitest`/`@vitest/coverage-v8` 5.0.0 e
  `typescript` 7.0.2.

## [0.57.0] — 2026-09-04

### Adicionado

- **A mesh mede a si mesma, e entrega a conexão para o resto**
  ([#275](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/275)). Duas coisas, porque o issue pediu as duas e uma delas
  desbloqueia hoje enquanto a outra é a ergonômica.

  `PeerMesh.getConnection(peerId)` devolve a `RTCPeerConnection` do link, ou
  `null`. É a escotilha para tudo que a mesh não modela — `getStats()`,
  `getSenders()`, um `RTCDataChannel`, um ajuste de encoding sem campo no shape
  de `quality`. Enquanto ela ficava privada, **adotar a mesh custava uma
  feature**: o consumidor que abriu o issue tinha o badge de `1,2 Mbps · 42 ms`
  e ficou na mesh própria para não perdê-lo. `MeshPeer.connection` continua
  sendo o _estado_, que é o que uma view quer; isto é o _objeto_, que é o que
  uma medição quer.

  E a opção `stats: { intervalMs, kind, onStats }` faz a mesh amostrar
  sozinha, com `MeshPeer.stats` caindo de graça. A razão de pertencer aqui é
  que a regra difícil é de propriedade, não de cálculo: **um sampler por
  conexão**, porque a taxa é um delta e um sampler compartilhado subtrai o
  contador de uma conexão do de outra. A mesh é o único lugar que sabe quantos
  links existem e quando um vai embora — e é a segunda metade que um laço
  escrito à mão esquece. Um timer para a sala inteira, nenhum timer em sala
  vazia, e só links `connected` são amostrados: link juntando candidatos não
  tem tráfego para medir, e perguntar gasta um `getStats()` para descobrir
  isso, por link, a cada tick.

  **Custo medido, e o que eu não fiz.** A fatia `{ createPeerMesh }` vai de
  1,98 para **3,12 KB** brotli — o teto sobe de 2,3 para 3,3 KB —, porque a mesh
  passa a referenciar o `createLinkStatsSampler` estaticamente. Ou seja: quem
  não passa `stats` paga ~1 KB por uma feature que não usa. Considerei
  `await import()` dentro do tick para tirar o sampler do grafo estático, e
  rejeitei: introduz um modo de falha em que a importação rejeita e a
  amostragem para em silêncio, dentro de um callback de timer, para economizar
  1 KB de quem importa uma mesh WebRTC e quase certamente vai querer o badge.
  Se algum consumidor real medir esse KB como problema, o caminho é o inverso —
  receber o sampler por parâmetro.

- **`LinkStats` deixa de ser badge e passa a ser sinal de controle**
  ([#280](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/280)). Três campos novos, os três do mesmo relatório que o
  sampler já tinha na mão: `availableKbps` (banda de subida estimada, em kbps),
  `limitedBy` (o veredito do encoder) e `relayed` (se o link passa por TURN).
  Mais os leitores avulsos `readAvailableOutgoingKbps`, `readQualityLimitation`
  e `readRelayed`, no mesmo formato do `readRoundTripMs`.

  O gatilho foi um bug de produção do consumidor: chamada de duas pessoas com
  upload doméstico de ~1 Mb/s recebendo o teto cheio de 2500 kbps de tela,
  mandando e congelando. **`kbps` reporta 2500 nos dois casos** — o cap sendo
  honrado e o cap se afogando com a fila crescendo atrás dele são
  indistinguíveis por tudo que o `LinkStats` tinha. `availableKbps` é o campo
  que os separa, e é a única classe de informação que responde _antes_ de a
  imagem quebrar.

  `null` e não `0`, e a distinção é o ponto: sem estimativa é o estado normal
  dos primeiros segundos de **toda** chamada, e permanente em engine que não
  publica uma, enquanto `0` é indistinguível de caminho morto. Consumidor que
  leia ausência como zero baixa a qualidade no começo de cada chamada.

  `"bandwidth"` ganha de `"cpu"` quando senders discordam, porque é o único
  motivo que um teto menor responde — reagir a banda numa máquina limitada por
  CPU compra imagem pior e nenhum alívio. O `"none"` da spec volta como `null`:
  ninguém deveria precisar saber que uma das strings verdadeiras significa
  "nada".

- **`MeshQuality.degradationAnchor` — o slot sobre o qual a escolha era**
  ([#276](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/276)). Sem ele decide o **maior** cap entre os slots de vídeo,
  o que está certo quando os slots são intercambiáveis e errado quando não são.
  Quem escolheu fluidez estava pensando na tela — código, planilha, vídeo a
  60 fps — e numa chamada com só a câmera ligada essa escolha passava a ser
  decidida por um stream sobre o qual ela nunca foi.

  ```ts
  await mesh.applyQuality({
    video: { cam: 1200, screen: 3000 },
    degradationPreference: "maintain-framerate",
    degradationAnchor: "screen",
    fluidFloorKbps: 900,
  });
  ```

  Ficou no `MeshQuality` e não como terceiro argumento do `resolveDegradation`
  de propósito: assim atravessa o `createPeerMesh({ quality })` e o
  `applyQuality` sem plumbing novo, e a assinatura da função pura não muda.

  Slot que os caps não mencionam mantém a preferência — nada foi dito sobre a
  coisa em questão, e uma câmera modesta ao lado não é uma resposta.

### Alterado

- **Uma caminhada no relatório, não quatro** ([#280](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/280)). O
  `sampler.read()` percorria o report três vezes (duas dentro do
  `readRoundTripMs`, uma nos senders) e cada consumidor que quisesse relay ou
  banda percorria de novo, resolvendo o mesmo par selecionado de novo. Numa
  mesh de oito a 2 s, era o trabalho recorrente mais caro da chamada, no
  aparelho menos capaz de pagá-lo. Agora um coletor único reduz o report numa
  passada e os quatro leitores públicos são projeções dela.

- **A cadeia do par selecionado ganhou o degrau do meio**
  ([#280](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/280)): `transport.selectedCandidatePairId` → `candidate-pair`
  marcado com `selected: true` → primeiro par `succeeded`. O degrau 2 está fora
  da spec e existe porque engine que não preenche nenhum dos dois não parece
  existir, enquanto engine que preenche só a flag existe — e um leitor que
  pulasse direto para `succeeded` responderia sobre o caminho errado ali, em
  silêncio.

  **Não medimos em Firefox.** A atribuição desse comportamento a ele vem de
  leitura de código de terceiros; a cadeia está certa por spec de qualquer
  forma, e está escrito assim na doc em vez de afirmado como fato.

  `relayed` **não** aceita o degrau 3, de propósito: rota relayed é a conta de
  hospedagem de alguém, e reportá-la a partir de um par que não carrega nada
  cobra um custo que ninguém está pagando.

- **A guarda de "não é objeto" saiu dos três leitores de campo e foi para a
  porta do laço** que percorre o report. Três cópias do mesmo teste eram três
  ramos que nenhum teste alcança depois do primeiro, e um leitor que devolve
  `null` para um primitivo esconde o caso em vez de pular.

- **O sweep de acessibilidade passou a ver o que não via, e o que ele achou é
  uma issue** ([#281](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/281)). Quatro coisas estavam erradas em ler um
  `axe.run` em `/` no tema default, e cada uma escondia uma classe de defeito:

  1. **`incomplete` era descartado.** O `color-contrast` cai lá — não em
     `violations` — sempre que o axe não consegue resolver o que está atrás do
     texto: superfície tingida, overlay, imagem. É exatamente a classe que este
     repo entregou **duas** vezes. O sweep lia a gaveta onde o achado não está.
  2. **Um tema.** Medido: o escuro reporta **73 violações** de `color-contrast`
     a 1280px e **71** a 390px; o claro reporta **zero**. O sweep só rodava no
     claro.
  3. **Um viewport.** `scrollable-region-focusable` vai de 146 nós a 1280px para
     **295** a 390px — metade daquele achado só existe no telefone.
  4. **Só cinco rule ids eram enforçados**, e `aria-required-parent` (200 nós),
     `scrollable-region-focusable` e `aria-prohibited-attr` não estão entre
     eles. Verde significava "nenhuma de cinco regras disparou num tema", não
     "a página está limpa".

  Agora são quatro células — claro e escuro, a 1280px e a 390px —, as duas
  listas do axe são lidas, e os números medidos vivem em
  `e2e/axe-baseline.json`. O teste falha quando um **cresce**.

  **Ratchet, não allowlist.** A gallery renderiza 64 seções de demo e carrega
  dívida real (492 a 712 violações por célula): uma lista por nó não seria
  revisável, e reprovar tudo deixaria o build vermelho para sempre — que é como
  um gate é deletado. Cair não falha; os números estão lá para serem baixados,
  e a mensagem de falha pede correção ou justificativa escrita no PR.

  Junto vai uma asserção que o axe **não consegue** dar: o par que escapou duas
  vezes — foreground de superfície tingida sobre ela — é medido direto, nos dois
  temas, com `transition` desligada. Desligar não é frescura: trocar
  `data-tempest-theme` inicia a transição de `color`, então ler
  `getComputedStyle` um ou dois frames depois amostra a **animação** — o
  foreground do tema que sai contra o fundo do que entra. Isso deu 7,32 e depois
  2,33 entre execuções, e 2,33 parece exatamente um defeito real.

  As 73 violações do escuro **não** foram corrigidas aqui, e a razão está na
  [#292](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/292): ~58 delas são dois tokens do bloco escuro, e mudar valor
  de token muda o dark de todo consumidor — escopo que ninguém pediu dentro de
  uma PR de e2e. A issue traz os pares medidos, o valor candidato calculado, e o
  diagnóstico completo: `src/styles/contrast.test.ts` já tinha a régua certa e
  **não** media `--tempest-text-subtle`, então o defeito não escapou de um gate,
  escapou do vão entre dois.

### Corrigido

- **O tema escuro entregava 73 violações de contraste, e eram três formas do
  mesmo defeito** ([#292](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/292)): um token de texto que ninguém validou
  contra a superfície onde ele cai. Medido em Chromium, `73 → 16` a 1280px e
  `71 → 16` a 390px.

  | Causa                                       | Medido                                                                      | Correção                                   |
  | ------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------ |
  | `--tempest-text-subtle` no escuro           | 4,04:1 sobre `surface`, 4,37 sobre `bg`                                     | `#6f7889` → `#7b849a` (4,79 / 5,19)        |
  | `--tempest-primary-contrast` no `Scheduler` | token **inexistente**: o `var()` caía sempre no `#fff` do fallback → 3,67:1 | aponta para `--tempest-primary-foreground` |
  | `--tempest-text-on-primary`                 | branco no `:root`, **nunca** sobrescrito no bloco escuro → 3,67:1           | segue `var(--tempest-primary-foreground)`  |

  O valor novo do `text-subtle` foi escolhido com margem, não no primeiro que
  passa: `#767f95` dá 4,47 sobre `surface` e reprovaria por 0,03. Os 4,79 do
  `#7b849a` deixam a margem do escuro parecida com a que o claro já tem (4,76),
  então a próxima mexida na paleta aparece como teste vermelho e não como
  regressão muda.

  **`--tempest-primary` como texto foi acusado e é inocente**: passa nos dois
  temas (4,83 / 4,59 no claro, 5,28 / 4,87 no escuro). As falhas de `#0066ff`
  sobre fundo escuro vinham da section `ThemeFactorySection` da gallery, que
  chamava `applyTheme(createTheme(...))` **sem `selector`** — e o default é
  `:root`, então montar aquela demo repintava a gallery inteira com a paleta
  dela. Toda cor medida no browser virava afirmação sobre a demo. Corrigido com
  `selector: "#theme-factory"`.

### Testes

- **Os pares que faltavam entraram no `contrast.test.ts`** ([#292](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/292)).
  O arquivo já tinha a régua certa — cada par (texto, fundo) lido do
  `colors.css`, nos dois temas, piso 4,5:1 — e não media
  `--tempest-text-subtle`, `--tempest-primary` como texto, nem o gêmeo
  `--tempest-text-on-primary`. **O defeito não escapou de um gate; escapou do
  vão entre dois.** Com os pares novos e o valor antigo, exatamente os dois do
  escuro falham; com o valor novo, os 52 passam.

- **`e2e/axe-baseline.json` baixou**, que é o ratchet fazendo o trabalho dele:
  contraste `73 → 16` e `71 → 16` nas duas células escuras, e o total de
  violações de 565 → 508 e 712 → 657.

- **O ratchet ganhou folga, porque contagem exata numa página com relógio é
  instável.** Ele reprovou logo na primeira execução contra o baseline novo com
  `light-1280 incomplete · color-contrast: 88, baseline 87` — no tema que a
  correção não tocou, entre duas execuções do **mesmo build**. A gallery
  renderiza demos que dependem do relógio (calendário mostrando hoje, timestamps
  relativos, gráficos que animam), então a contagem oscila. A folga é de dois
  nós, ou 2% nas regras grandes: mesmo desenho dos pisos de cobertura do
  `vitest.config.ts`, e mesma razão — gate encostado no número corrente reprova
  a próxima mudança honesta pelo motivo errado, e gate que grita à toa é
  apagado.

### Interno

- **O teto do barrel inteiro subiu de 126 para 127 KB**, porque a soma da rodada
  mede **126,14 KB** brotli. Não é um teto que alguém pague — o próprio nome diz
  que ninguém importa o barrel e que o custo real é por fatia —, mas ele existe
  para a soma não crescer sem que alguém olhe. Os bytes desta vez compraram os
  três campos de controle do `LinkStats` com seus leitores, a amostragem própria
  da mesh e o `degradationAnchor`. As fatias importadas de fato continuam nos
  tetos que já tinham.

- **`usePushToTalk` deixava o microfone aberto quando o `keyup` caía num campo**
  ([#283](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/283)). O guard de campo rodava nos dois handlers, e na subida
  ele fazia o oposto do seu trabalho: `keyup` é entregue ao que está focado
  **quando a tecla sobe**, não ao que estava focado quando ela desceu. Segurar
  Espaço sobre a página, clicar num `<input>` ainda segurando e soltar entregava
  a liberação dentro do guard — `held` seguia `true`, `onUp` nunca disparava, e
  o microfone só fechava no `blur` da janela. Que é justamente o intervalo em
  que a pessoa acha que está com ele fechado.

  Na subida o guard certo é `held`: se não abrimos o microfone não há o que
  fechar, e o `release()` já sai sozinho nesse caso. O `preventDefault` passou a
  valer só para tecla em que de fato agimos — antes ele engolia um `keyup` que
  era do campo.

  Achado ao cobrir o ramo para o [#282](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/282), e é a segunda vez nesta
  leva que ramo descoberto não era código morto: era caminho que ninguém tinha
  percorrido, e estava errado.

- **`resolveDegradation` lia "sem teto" como "não informado", e a resposta saía
  ao contrário** ([#276](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/276)). O filtro tirava os `null` **antes** do
  `Math.max`, então um slot sem cap — que é o caso mais generoso que existe, e
  exatamente onde a fluidez deve valer — desaparecia da conta e a decisão caía
  para o cap ao lado. Tela sem teto ao lado de uma câmera modesta virava
  `maintain-resolution` por causa da câmera.

  Agora `null` num slot de vídeo significa ilimitado: a preferência é mantida.
  **É mudança de comportamento numa API que já existe** — quem dependia da
  leitura anterior dependia do defeito.

## [0.56.0] — 2026-09-04

### Adicionado

- **`captureFrame` — um frame de um `<video>`, no instante que você pediu**
  ([#278](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/278)), no subpath `/imaging`. O frame **corrente** nunca
  precisou de API nova: `createImageBitmap` aceita o elemento, e a união
  `ImageSource` agora aceita `HTMLVideoElement` ([#277](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/277)), então
  `resizeImage(video, ...)`, `compressToTarget`, `createThumbnails` e
  `decodeImage` recebem um `<video>` direto. A mudança é **só de tipo** — o
  `toBitmap` já delegava, e o cast `as ImageBitmapSource` existia justamente
  porque a união era mais estreita que a do browser.

  O instante **escolhido** é o que ninguém acerta na mão:

  ```ts
  video.currentTime = 12.5;
  await new Promise((r) => video.addEventListener("seeked", r, { once: true }));
  context.drawImage(video, 0, 0); // pode desenhar o frame ANTERIOR
  ```

  `seeked` diz que a busca terminou, não que o frame da nova posição está
  composto e legível. Funciona na máquina de quem escreveu e devolve o vizinho
  em outro browser, sem erro e sem log. `captureFrame` espera `seeked` **e**
  um frame apresentado (`requestVideoFrameCallback`), captura, e devolve o
  player onde estava:

  ```ts
  const poster = await captureFrame(video, { atMs: 10_000, width: 640 });
  console.log(poster.atMs, poster.confirmed);
  ```

  Três armadilhas ficam dentro em vez de na doc do chamador:

  - **Gravação pode chegar sem duração.** `MediaRecorder` não garante duração
    no header do WebM, então o blob que o `useVideoRecorder` acabou de entregar
    pode reportar `Infinity` — e é desse vídeo que um app quer frame. Buscar
    além do fim força o demux e revela o tamanho; a sondagem roda aqui, não em
    cada chamada. Mesma técnica que o `AudioPlayer` já usava. O e2e **corrigiu
    a premissa**: medido em Chromium, uma gravação finalizada num único
    `stop()` **traz** a duração (3.000197 s para 3 s de canvas), então lá a
    sondagem não roda — ela existe para os caminhos que omitem, como gravação
    em chunks por `timeslice`.
  - **Vídeo de outra origem** contamina o canvas e o `SecurityError` chega no
    encode, longe da causa. Reembalado dizendo que falta
    `crossOrigin="anonymous"` e o header do servidor.
  - **Restaurar toca só no que moveu.** Escrever `currentTime` **é** um seek,
    mesmo com o valor igual, então uma captura recusada antes de mover nada
    (stream ao vivo, abort) não perturba o player que nunca tocou — e uma que
    pausou sem precisar mover ainda solta a pausa.

  **O e2e corrigiu o desenho da confirmação.** Medido em Chromium:
  `requestVideoFrameCallback` dispara enquanto o vídeo **reproduz** e **não**
  dispara em seek de elemento pausado (`pausedSeek=false`,
  `whilePlaying=true`). Bloquear o seek nele custaria o `timeoutMs` inteiro em
  toda captura — 3 s por print — para seguir igual no fim. Então a espera é por
  estado: vídeo tocando espera o próximo frame apresentado (`confirmed: true`),
  seek espera `seeked` + dois animation frames (`confirmed: false`, sempre), e
  frame corrente de vídeo pausado não espera nada. `confirmed` fica no retorno
  para o chamador distinguir pixel comprovadamente fresco de melhor esforço —
  `false` num seek é o normal, não aviso.

  Stream ao vivo (`srcObject`) com `atMs` levanta `FrameSeekError`, que é
  classe própria porque a alternativa é devolver o instante errado — e um frame
  errado é indistinguível de um correto para tudo o que vem depois.

  Sai também `DEFAULT_FRAME_TIMEOUT_MS` (3000 ms). Custo medido: a entrada
  `/imaging` fica em **3,47 KB** brotli, dentro do teto de 5 KB que já existia,
  e a fatia `{ captureFrame }` sozinha mede **2,23 KB** — teto novo de 2,5 KB,
  porque é por fatia importada que o custo do consumidor se mede.

  25 testes em jsdom cobrem a orquestração — o que é esperado, em que ordem, o
  que é limpo, o que é reportado — e dizem no arquivo o que **não** podem
  cobrir: jsdom não tem algoritmo de seek, então todo `seeked` ali é disparado
  pelo teste. A afirmação que a função existe para garantir é verificada em
  Chromium (`e2e/imaging.spec.ts`), num vídeo gravado na própria página que
  troca de cor a cada segundo — e que, sendo `MediaRecorder`, chega com
  `duration: Infinity` e exercita a sondagem de verdade.

- **`<VideoPlayer>` — o par do `AudioPlayer` para vídeo** ([#279](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/279)).
  O SDK gravava vídeo (`useVideoRecorder`, `useScreenCapture`) e não sabia
  tocar: `playbackRate` não aparecia **uma vez** no `src/` inteiro, então
  acelerar uma gravação de 20 minutos de tela não tinha superfície nenhuma.

  ```tsx
  const rec = useVideoRecorder(screen.stream);

  {
    rec.recording && <VideoPlayer src={rec.recording.blob} durationMs={rec.recording.durationMs} />;
  }
  ```

  Transporte completo — play/pause, posição, tempos, mudo + volume, velocidade
  e tela cheia (sobre o `useFullscreen`) —, `playsInline` ligado, `poster`,
  legendas em `tracks`, `aspectRatio`, slot `actions`, e o `Blob` aceito direto
  com o object URL revogado na troca e no unmount. Presets exportados em
  `DEFAULT_PLAYBACK_RATES`.

  **A armadilha que ele existe para absorver:** o algoritmo de load do elemento
  copia `defaultPlaybackRate` **em cima** de `playbackRate`. Um player que
  guarda "2×" em estado e escreve só o segundo perde a escolha do usuário em
  todo clipe novo, sem erro e sem log. O componente escreve os dois — e o teste
  disso é **estrutural** de propósito: jsdom mantém os dois valores
  independentes e não implementa algoritmo de load nenhum (medido em
  `node_modules/jsdom/lib/jsdom/living/nodes/HTMLMediaElement-impl.js`), então
  nenhuma asserção de comportamento em jsdom pode ver a regressão.

  **`onRateChange` colide com o DOM**, e a colisão é real: o React tipa esse
  nome em todo elemento como handler do evento `ratechange`, e um
  `(rate: number) => void` não é atribuível a um handler que recebe evento —
  mesma classe do `Input.size` contra `HTMLInputElement.size`. Fica `Omit`ido
  do `HTMLAttributes`, com a razão escrita no tipo.

  **Os controles ficam embaixo do quadro, não sobre ele.** Controle sobre vídeo
  tem de garantir contraste contra pixel arbitrário, e nenhum token
  `--tempest-*` promete isso: todo token de texto daqui é resolvido contra uma
  superfície conhecida, e os **dois** defeitos de contraste que este SDK
  entregou foram token de texto usado sobre superfície onde nunca foi checado.
  Barra com superfície própria herda o tema e é legível por construção. Quem
  quer o look de cinema posiciona a própria chrome sobre o quadro.

  No mobile (≤480px) a barra de posição ganha linha própria e o resto embrulha
  embaixo, em vez de encolher sete controles abaixo do mínimo de toque. E o
  **slider de volume desaparece** no telefone: medido em Chromium a 390px, a
  segunda linha dava exatamente a largura do container e empurrava o botão de
  tela cheia para uma terceira — gasto num slider que ninguém arrasta no
  celular, onde a tecla física faz o trabalho. O botão de mudo fica, porque
  silenciar rápido é o que se quer de um vídeo num feed.

  Contraste medido no browser real (o `axe` em jsdom desliga `color-contrast`
  por não haver paint), claro e escuro: tempo 7,32 / 8,42, select de velocidade
  16,85 / 16,15, ícones 7,32 / 8,42, play branco sobre `--tempest-primary`
  4,83 nos dois. Todos acima de 4,5:1.

  31 testes, section nova na gallery (`video-player`), entrada no sweep de
  `axe`, e teto de 6 KB para a fatia `{ VideoPlayer }` no `size-limit`. O que
  fica descoberto no arquivo são as guardas `if (!node) return` do ref — React
  anexa o ref antes dos efeitos e antes de qualquer handler poder disparar, e
  são a classe que o `CLAUDE.md` já descreve como inalcançável por construção.

### Testes

- **Os quatro arquivos que a leva 0.54.0/0.55.0 deixou descobertos foram a 100%
  nos quatro eixos** ([#282](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/282)), com 39 testes novos e nenhum arquivo
  novo:

  | Arquivo                     | Antes (stmts/branch/funcs/lines) | Depois                |
  | --------------------------- | -------------------------------- | --------------------- |
  | `webrtc/mesh-quality.ts`    | 77,35 / 78,26 / 83,33 / 77,50    | 100 / 100 / 100 / 100 |
  | `webrtc/peer-mesh.ts`       | 89,63 / 75,64 / 96,55 / 93,52    | 100 / 100 / 100 / 100 |
  | `audio/voice-chain.ts`      | 94,73 / 90,90 / 91,66 / 95,08    | 100 / 100 / 100 / 100 |
  | `hooks/use-push-to-talk.ts` | 93,61 / 82,75 / 100 / 100        | 100 / 100 / 100 / 100 |

  No repo: branch 95,61% → **96,02%** (9243/9626), statements 98,72% → **98,98%**,
  funções 99,85% → **99,94%** (5 descobertas → 2), linhas 99,70% → **99,88%**
  (35 → 14). A folga sobre o piso mais apertado do CI (branch, 95) volta de 0,61
  para 1,02 ponto.

  Os pisos do `vitest.config.ts` **não** subiram, pela mesma razão do
  [#209](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/209): piso encostado no número corrente deixa a próxima PR
  honesta vermelha por cobertura em vez de pelo próprio defeito. O que a folga de
  ~1 ponto mede é justamente estar no lugar certo.

- **`applyQualityToLink` não tinha teste nenhum** — o que existia vinha de
  atravessar o `peer-mesh`, então o retry sem `degradationPreference`, que existe
  porque o Firefox rejeita o membro inteiro, nunca havia rodado. Agora rodam os
  dois desfechos (o retry mantém o `maxFramerate`; a recusa dupla preserva o cap
  de bitrate já aplicado), mais o `null` que levanta o cap, o sender sem
  transceiver e o sender que não reporta encoding.

- **No `peer-mesh`, os caminhos que só um browser real produz**: descrição criada
  sem `sdp` (oferta e resposta), `createOffer` rejeitando e liberando o
  `makingOffer` no `finally`, renegociação que chega com uma oferta em voo,
  `localDescription` que ainda não pegou o valor, glare (oferta chegando no lado
  que ofereceu, que **não** deve adotar transceiver), `onended` de track remoto
  antes e depois do peer sair, mudança de estado após a entrada desaparecer do
  mapa, `refreshState` depois do `stop()` e candidato com `sdpMid: null`.

- **No `voice-chain`, o ramo que jsdom nunca toma**: `new MediaStream([source])`
  só executa onde a plataforma tem `MediaStream`, então o caminho real do browser
  estava descoberto nos dois lugares em que aparece. Junto com ele, o `release()`
  do pass-through (que respeita `ownsSource`) e o destino que não reporta track,
  onde a chain desmonta o grafo e devolve a fonte.

- **Achado real, virou issue** ([#283](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/283)): o guard de campo do
  `usePushToTalk` roda no `keyup` também, então um hold cujo `keyup` cai num campo
  — soltar a tecla depois de clicar num `<input>` — **não é liberado**, e o
  microfone fica aberto até o `blur` da janela. O teste que cobre o ramo está
  escrito como caracterização e é substituído quando o #283 sair.

- **Os mocks de WebRTC ganharam o que faltava** (`test/webrtc-mocks.ts`):
  `offerSdp`/`answerSdp` anuláveis, `offerRejects`, `tracksLocalDescription` e
  `emitTrack` aceitando os streams que o lado remetente agrupou. Todos com o
  default anterior, então nenhum teste existente mudou de comportamento.

## [0.55.0] — 2026-08-30

### Adicionado

- **`createPeerMesh` — a sala inteira, N↔N**
  ([#231](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/231)).
  O SDK tinha as **peças** de uma chamada WebRTC (`tuneOpus`,
  `setTunedLocalDescription`, `setSenderBitrate`, `createAudioBus`,
  `createLinkStatsSampler`, socket resiliente) e nenhuma **junta** — o consumidor
  real ainda escrevia 892 linhas de `RTCPeerConnection` na mão.

  ```ts
  const mesh = createPeerMesh({
    slots: [
      { name: "mic", kind: "audio" },
      { name: "cam", kind: "video" },
      { name: "screen", kind: "video" },
    ],
    send: (message) => socket.send(message),
    onPeers: setPeers,
    onState: setState,
  });

  socket.onMessage = (message) => void mesh.accept(message);
  await mesh.addPeer("peer-2", { offerer: true });
  await mesh.setLocalTrack("mic", micTrack);
  ```

  **O protocolo de sinalização continua do app.** O SDK produz e aceita três
  formatos (`offer`, `answer`, `ice`); sala, identidade e entrega são de quem
  implementa o servidor. O que entra é a parte que é igual em toda mesh e está
  errada na maioria — **seis armadilhas, cada uma com teste nomeado**, todas de
  sintoma mudo:

  | Armadilha                               | Sintoma                                              |
  | --------------------------------------- | ---------------------------------------------------- |
  | Answerer pré-alocando transceiver       | Câmera do outro no tile de tela, ou track sumido     |
  | Rotear por posição em vez de `mid`      | O mesmo, de forma intermitente                       |
  | Candidato ICE antes da descrição remota | Conexão presa em `checking` até estourar             |
  | Renegociar a cada toggle                | Com N peers, N−1 rodadas de offer/answer por desmute |
  | Glare                                   | Os dois lados oferecem e a negociação se anula       |
  | Dividir uplink sem piso                 | Todo mundo recebe borrão que atualiza 1×/s           |

  As duas que mais custam: **o lado que responde não pode pré-alocar** (aplicar
  uma oferta cria um transceiver por m-line, em ordem, e o browser **não reusa**
  os que o answerer criou antes), e **`mid` é a única identidade de slot válida
  nos dois lados** — posição em `getTransceivers()` discorda, porque quem
  responde acrescenta os negociados depois dos que já tinha.

  Glare é resolvido **por ordem**, não por rollback: quem chega depois oferece
  (`addPeer(id, { offerer: true })`), quem já estava responde. Toggle de mídia é
  `replaceTrack` num transceiver já negociado — nenhuma m-line entra, nada
  renegocia.

- **`applyQuality` divide o uplink pela sala, com piso e com o
  `degradationPreference` resolvido.** Cada peer envia uma cópia de tudo por
  participante, então cap confortável em 1↔1 satura uplink doméstico com quatro
  pessoas. Áudio fica **fora** da divisão (é ordem de grandeza mais barato e é a
  parte que precisa sobreviver); `minVideoKbps` é o piso, porque dividir sem ele
  aloca dezenas de kbps por stream; e `maintain-framerate` é **sobreposto** abaixo
  de `fluidFloorKbps`, porque quem pediu fluidez pediu imagem boa em movimento,
  não o número 60. `removePeer` reaplica, então sala que esvazia volta sozinha à
  qualidade pedida.

  `scaleForRoom` e `resolveDegradation` saem exportadas: o app precisa da mesma
  divisão **antes** de capturar, já que capturar 4K para uma sala de quatro é
  capturar quatro vezes mais pixels do que há bits para enviar.

  **O perfil Opus continua do app.** A mesh cria toda oferta e toda resposta, e
  sem ponto de entrada não sobraria lugar para o `setTunedLocalDescription` do
  #222 — uma chamada que adotasse a mesh perderia em silêncio o bitrate e o
  layout de canais que já tinha. `setLocalDescription` é opcional e recebe
  `(connection, description)`; omitida, usa
  `connection.setLocalDescription(description)`. O que vai para o peer é lido de
  volta de `connection.localDescription`, então quando o tuning cai no fallback o
  outro lado recebe a descrição que de fato vale.

### Interno

- **Orçamento por fatia para a mesh: `slice: createPeerMesh` com teto de 2,3 kB**,
  medido em **1980 B** brotli para `{ createPeerMesh, scaleForRoom, resolveDegradation }`.
  O teto do barrel sozinho é a métrica errada — ele cresce com toda feature e não
  diz nada do custo para quem importa uma coisa só.

- **Tetos do barrel: ESM 123 → 126 kB, CJS 148 → 151 kB**, medidos em **124,3** e
  **148,7 kB** brotli com a mesh dentro. Continuam sendo teto de entrada inteira,
  não orçamento de consumidor: quem importa `{ createPeerMesh }` paga os 1980 B da
  fatia, e o `preserveModules` mantém o resto fora.

## [0.54.0] — 2026-08-30

### Adicionado

- **Guard de rota ganhou o terceiro estado `"pending"`, e com ele o RBAC
  assíncrono passou a caber no `AppRouter`**
  ([#267](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/267)).

  ```tsx
  {
      path: "financeiro",
      lazy: () => import("@/pages/Financeiro"),
      redirectTo: "/",
      guardFallback: <Spinner size="lg" />,
      guard: function useFinanceGuard() {
          const { allowed, isLoading } = useCan({ action: "read", resource: "finance" });
          return isLoading ? "pending" : allowed;
      },
  }
  ```

  `guard` era `boolean | (() => boolean)`, e duas respostas não descrevem uma
  permissão que **ainda não resolveu** — que é exatamente o que o `useCan` do
  próprio SDK devolve. Com o tipo antigo, as duas respostas possíveis durante a
  checagem estão erradas: `false` **redireciona quem tem** a permissão num flash
  toda vez que a rota abre a frio (F5 na URL, link externo), e `true` **renderiza
  a tela para quem não tem** até a resposta chegar. O app pagava desistindo do
  `defineRoutes` e montando `<Routes>` na mão — perdendo junto o `lazy` com retry
  e o boundary de `<Suspense>` que o `AppRouter` já entrega.

  Agora `guard` é `boolean | (() => RouteGuardResult)`, com
  `RouteGuardResult = boolean | "pending"`. `"pending"` segura a decisão e
  renderiza `guardFallback`, que **cai no `fallback` do `<AppRouter>`** quando a
  rota não define o seu: um spinner cobre "chunk carregando" e "permissão
  resolvendo", que são a mesma frase para o usuário. `<RouteGuard>` acompanha,
  com `when: RouteGuardResult` e a prop `fallback`.

  **Nomeie a função do guard `use…`.** O guard sempre rodou dentro da
  renderização, então pode chamar hooks — mas `react-hooks/rules-of-hooks` só
  aceita hook em função com nome `use*` ou componente `PascalCase`. Escrito como
  arrow anônima, `guard: () => useCan(…)` reprova no lint de todo app consumidor;
  `guard: function useFinanceGuard() { … }` passa. Guard sem hook
  (`() => useAuth.getState().isAuthenticated`) segue igual.

- **`<Can>` ganhou a prop `pending`.** Uma checagem que resolve pela rede tem
  três estados, e o `<Can>` só sabia dois: durante a checagem ele renderiza o
  `fallback`, então "Sem permissão" pisca na tela de quem **tem** a permissão.
  `pending={<Spinner />}` explica a espera, `pending={null}` não mostra nada até
  a resposta chegar. **Omitir a prop mantém o comportamento anterior** (cai no
  `fallback`), então nenhum app muda ao atualizar. A docstring do componente, que
  afirmava renderizar nada durante a checagem, foi corrigida para descrever o que
  o código faz.

- **`formatDateTimeForInput` — o irmão que faltava do `formatDateForInput`**
  ([#266](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/266)).

  ```ts
  formatDateTimeForInput(appointment.startsAt); // "2026-05-16T22:30"
  ```

  `formatDateForInput` já existia com a armadilha do `toISOString` escrita na
  docstring; o campo de data **e hora** não tinha equivalente, e lá o mesmo
  reflexo (`toISOString().slice(0, 16)`) erra a hora junto com a data — 22h em
  UTC-3 abre o formulário no dia seguinte, à 1h.

  Duas regras que o recorte ingênuo não tem. **String com fuso não volta
  intacta**: `"2026-05-16T14:30"` (ingênua) passa direto, mas `"...Z"` e
  `"...-03:00"` são instantes diferentes do que parecem e são convertidos para o
  calendário local que o campo mostra — só o formato exato `yyyy-MM-ddTHH:mm`
  pega o atalho. E **os segundos caem**, porque um `datetime-local` anda de
  minuto em minuto a menos que o app defina `step`: um `:ss` que o campo não
  representa seria descartado na primeira edição, e truncar aqui faz o valor
  exibido e o submetido serem o mesmo.

- **Deep link de WhatsApp em `tempest-react-sdk/br`**
  ([#265](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/265)).

  ```ts
  import { openWhatsApp, whatsAppUrl } from "tempest-react-sdk/br";

  whatsAppUrl("(11) 99999-8888", "Seu horário é amanhã às 14h.");
  // "https://wa.me/5511999998888?text=Seu%20hor%C3%A1rio…"
  ```

  O módulo `br` já cobria Pix, boleto, chave NF-e, CEP, feriado e município —
  faltava o canal por onde tudo isso chega ao cliente. `toWhatsAppNumber`,
  `whatsAppUrl` e `openWhatsApp` medem **223 B brotli** somados, sem dependência
  nova.

  **É deep link, nunca envio**: a conversa abre com o texto pronto e quem aperta
  enviar é a pessoa. Não exige API oficial, template aprovado nem verificação de
  negócio, e não deixa a UI afirmar entrega que não houve.

  A regra BR de verdade está na normalização. Telefone brasileiro é guardado sem
  código de país (10 dígitos no fixo, 11 no celular) e o `wa.me` recusa número
  não qualificado, então essas duas formas ganham o `55`; 12 a 15 dígitos — faixa
  E.164 que nenhum número nacional alcança — passam intactos, e o celular de um
  cliente estrangeiro funciona. **O que não normaliza devolve `""`**, em vez dos
  dígitos como vieram: assim um typo vira botão desabilitado, não uma conversa
  aberta num número que ninguém tem. Prefixo de operadora não é removido, e o
  zero da frente é o que descarta `011999998888` mesmo com 12 dígitos — nenhum
  código de país E.164 começa com `0`.

  `openWhatsApp` devolve `true` para "número usável, abertura pedida", não para
  "aba aberta": abrir com `noopener` faz o `window.open` devolver `null` mesmo
  quando abre. Fora do browser devolve `false` em vez de estourar.

- **`monitorVoiceActivity` e `usePushToTalk` — as duas peças que todo app de voz
  reescreve**
  ([#234](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/234)).

  ```ts
  const vad = monitorVoiceActivity(remoteStream, (speaking) => setSpeaking(speaking));

  usePushToTalk({ code: "Space", onDown: abrirMic, onUp: fecharMic });
  ```

  **Indicador de fala é derivado no cliente, não sinalizado.** O estado muda
  várias vezes por segundo; mandar pelo servidor inunda a sala com informação que
  todo cliente já tem no track que recebe. O que falta num `if (nivel > x)` são
  duas coisas: o **release de 350 ms**, porque o RMS cai a nada nas gaps entre
  palavras e uma comparação pura pisca em toda sílaba, e o `onChange` disparar na
  **virada** e não na amostra — um callback por leitura re-renderiza a lista de
  participantes dez vezes por segundo para dizer o mesmo. O medidor por baixo roda
  com suavização desligada: o decaimento dele somado a este release seguraria o
  indicador aberto muito depois da fala.

  **Push-to-talk parece `keydown`/`keyup` e não é.** `blur` **solta** — alt-tab
  com a tecla segurada significa que o browser nunca vê o `keyup`, e o microfone
  fica aberto enquanto a pessoa olha outra janela, que é exatamente o que
  push-to-talk existe para evitar. Auto-repeat é ignorado, senão a tecla segurada
  dispara `onDown` na taxa de repetição do teclado. E **campo de texto ganha**:
  com o foco num `<input>`, `<textarea>`, `<select>` ou `contenteditable` a tecla
  passa direto, senão espaço como PTT impede escrever espaço no chat. Desmontar
  solta pelo mesmo motivo do `blur`, e `enabled: false` solta antes de desligar.

  Junto: `PUSH_TO_TALK_KEYS`, `DEFAULT_PUSH_TO_TALK_KEY` e `pushToTalkKeyLabel` —
  a ligação é por `KeyboardEvent.code` (tecla **física**, sobrevive a troca de
  layout) e `code` cru não se mostra a usuário.

- **`createLevelMeter` passou a aceitar `context`.** Um medidor por participante
  remoto estoura o limite de `AudioContext` vivos do browser (~6 no Chrome) numa
  chamada de cinco pessoas. `stop()` fecha só o contexto que ele mesmo criou; um
  injetado é do caller. `decay: 0` desliga a suavização e devolve o RMS da janela
  como medido, que é o que um detector quer.

- **`createVoiceChain` — a cadeia de entrada que faltava**
  ([#233](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/233)).
  O SDK tinha a cadeia de **saída** (`createAudioBus`) e nada na **entrada**. O
  que o browser entrega, mesmo com `echoCancellation` e `noiseSuppression`
  ligados, ainda é ronco de ventilador abaixo da fala, 20 dB entre um sussurro e
  um grito, e consoante que não lê.

  ```ts
  const floor = await measureNoiseFloor(stream, { onProgress: setProgress });
  const chain = createVoiceChain(
    micTrack,
    { ...DEFAULT_VOICE_CHAIN, gate: true, gateThreshold: suggestGateThreshold(floor) },
    { gain: 1.4 },
  );
  ```

  Sete estágios, cada um por um sintoma: high-pass 85 Hz (ventilador, plosiva),
  gate com **hold de 220 ms**, compressor 3:1, presença +3 dB @ 3 kHz, corte de
  hiss 9 kHz, de-esser @ 7 kHz e limiter em −1 dBFS. High-pass, compressor e
  limiter vêm ligados; os outros quatro têm custo audível quando não são
  precisos.

  **O hold é o que faz o gate ser usável.** O RMS cai a zero entre sílabas, então
  um gate por limiar puro fecha dentro da palavra e reabre na seguinte — pica a
  fala e o usuário desliga. **E o de-esser precisa de side-chain, que o Web Audio
  não tem:** um band-pass alimenta um analyser olhando só 6–8 kHz, e a energia
  dele dirige o ganho de um peaking filter no caminho principal. Corte estático
  ali abafaria toda consoante em vez das sílabas que sibilam.

  A ordem dos estágios **não é cosmética** e está fixada por teste: gate antes do
  high-pass deixa um ronco segurar o gate aberto, compressor antes do gate
  levanta o piso até encostar no limiar, e limiter antes do ganho de saída é um
  teto por onde o ganho passa direto.

- **`measureNoiseFloor` e `suggestGateThreshold` — o limiar que ninguém acerta no
  olho.** Regular gate de ouvido só funciona se você já sabe o que deveria sumir.
  A medição ouve a sala em repouso por 3 s e devolve o **pico** de RMS; a
  sugestão põe o limiar acima dele por uma margem (em cima do piso o gate fica
  batendo na variação da própria sala) e clampa nas duas pontas — sala silenciosa
  demais daria limiar zero, que nunca fecha; medida com alguém falando daria um
  que nada abre.

- **`monitorVoiceChain` e `isVoiceChainIdle`.** O monitor devolve a própria voz
  processada pelo alto-falante — a única forma de ouvir o que os filtros fazem
  sem uma segunda pessoa na chamada — e vem documentado com o aviso de
  realimentação, porque sem fone a caixa alimenta o mic que alimenta a caixa.
  `isVoiceChainIdle` responde se algo mudaria o sinal; com tudo desligado e ganho
  `1`, `createVoiceChain` devolve o track de origem e **nem abre um
  `AudioContext`** — browsers limitam quantos vivem ao mesmo tempo, e um aberto
  para uma cadeia passa-tudo conta igual.

- **`compactOnMobile` no `Pagination`**
  ([#254](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/254)).
  Abaixo de 640px o componente escondia os números por CSS, sem opt-out. Isso
  troca navegação **aleatória** por **sequencial**: chegar na página 7 vira seis
  toques em "próxima" em vez de um toque no `7` — e é justamente no celular que a
  capacidade importa mais num app mobile-first.

  ```tsx
  <Pagination page={page} totalPages={23} onPageChange={setPage} compactOnMobile={false} />
  ```

  Com `false`, os números ficam em qualquer largura. **O opt-out traz o próprio
  layout junto**: a faixa de controles rola sozinha na horizontal
  (`overflow-x: auto`) e a página atual é trazida para a área visível a cada
  mudança. Só desligar o `display: none` empurraria nove botões para além de um
  viewport de 360px e daria barra horizontal ao documento inteiro — medido em
  browser real: com o container forçado a 200px a faixa rola 114px por dentro e o
  documento continua sem overflow.

  Default inalterado (`true`), e acima de 640px nada muda nos dois modos.

- **Entradas de CSS por componente e por grupo**
  ([#239](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/239)).
  O JavaScript que o consumidor importa é tree-shaken; **o CSS não**. Quem
  importava `tempest-react-sdk/styles.css` baixava os ~150 componentes, usando
  treze ou usando todos.

  ```ts
  import "tempest-react-sdk/styles/core.css"; // reset + tokens — sempre necessário
  import "tempest-react-sdk/styles/Button.css";
  import "tempest-react-sdk/styles/forms.css"; // ou uma família inteira
  ```

  Medido num app Vite real montando os mesmos doze componentes:

  | Import                      | raw          | gzip        |
  | --------------------------- | ------------ | ----------- |
  | `styles.css`                | 236,71 kB    | 35,38 kB    |
  | `core.css` + 7 grupos       | 155,43 kB    | 23,38 kB    |
  | `core.css` + 12 componentes | **38,94 kB** | **7,70 kB** |

  **−78%**, ou −27,7 kB gzip em todo primeiro carregamento — o número que o
  relator mediu no PWA dele. A granularidade por grupo, medida no mesmo app,
  recupera só 34%: o app usa 3 dos 25 inputs e pagaria os 25. As duas formas
  ficam disponíveis; a fina é a que entrega.

  Publicado como **um** padrão de subpath (`"./styles/*.css"`), não como 125
  entradas — granularidade fina sem 125 caminhos presos por semver.
  `styles.css` continua existindo, inalterado, para quem prefere uma linha só.

  **A divisão é exata, não uma poda.** Cada classe é hasheada por módulo CSS
  (`tempest_[local]_[hash]`) e cada `dist/**/*.module.js` carrega o caminho de
  origem junto dos nomes que aquele módulo declara, então atribuir uma regra a um
  componente é consulta, não palpite. Das 1632 regras da folha, **zero** nomeia
  classes de dois módulos — e o build falha se alguma passar a nomear, ou se um
  componente novo não cair em grupo nenhum.

  `core.css` (3,1 kB brotli) traz reset, tokens, tipografia, motion, densidade,
  responsividade e impressão. Nenhuma folha de componente repete isso, então ele
  é obrigatório junto de qualquer outra.

- **`onParseError` em `createWebSocket`, `useWebSocket` e `createEventStream`.**
  Quando o frame não é JSON e nenhum `parser` foi passado, o callback recebe o
  erro e o frame cru, e a mensagem **não** é entregue. Sem o callback, o
  comportamento anterior continua — a string crua entregue como se fosse o seu
  tipo — mas um build de desenvolvimento agora avisa uma vez por transporte que
  isso aconteceu.

- **`createLinkStatsSampler`, `useLinkStats` e `readRoundTripMs` — a redução de
  `getStats()` que toda chamada reescreve**
  ([#232](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/232)).

  `RTCPeerConnection.getStats()` devolve dezenas de entradas com contadores
  **cumulativos**, e o badge que a chamada mostra — `1,2 Mbps · 42 ms · 1080p60` —
  é uma redução em cima disso. Cada cópia dessa redução erra os mesmos dois
  pontos.

  **RTT do par errado.** Uma conexão mantém vários pares de candidatos vivos ao
  mesmo tempo — host, server-reflexive, relayed — e só um carrega tráfego. Ler o
  primeiro `candidate-pair` com `state: "succeeded"` faz o número saltar entre
  caminhos que não estão sendo percorridos: 8 ms do par host ocioso alternando
  com 180 ms do TURN que está trabalhando. `readRoundTripMs` lê o par que o
  `transport` nomeia em `selectedCandidatePairId`, com o par `succeeded` só como
  fallback — porque nem todo browser preenche o campo, e perder a leitura é pior
  que uma leitura às vezes otimista.

  **Vazão sem delta.** `bytesSent` é cumulativo desde que a conexão abriu.
  Dividir pelo tempo de sessão dá a média histórica, um número que só desce e
  nunca mostra o agora. O sampler guarda a leitura anterior e deriva a taxa do
  delta — é por isso que é um objeto e não uma função, e por isso vale **um por
  conexão**: compartilhar entre peers subtrai o contador de uma conexão do de
  outra.

  Bytes somam entre todos os senders, porque um peer publicando câmera e tela
  ocupa **um** uplink com as duas, e o uplink é o que acaba. Resolução e fps vêm
  do stream de **maior área**, que é o que domina essa banda.

  `useLinkStats(pc)` amostra a cada 2 s, só enquanto `connectionState` é
  `"connected"`, e para quando a aba vai para segundo plano. Voltar do segundo
  plano refaz o baseline antes da próxima amostra: sem isso o primeiro sample
  divide cinco minutos de bytes por cinco minutos e reporta a média de um período
  que ninguém perguntou. A última leitura sobrevive à pausa em vez de voltar a
  `null`, porque um badge que apaga a cada troca de aba é lido como conexão
  caída.

  O que varia entre engines está coberto e documentado: `mediaType` em vez de
  `kind` no Chrome antigo, `framesPerSecond` ausente, contador que reinicia num
  ICE restart (delta negativo vira `0` e o baseline se refaz), simulcast somando
  camadas. E `docs/webrtc.md` ganhou a seção **"O que isto não mede"** — inbound,
  `qualityLimitationReason`, perda/jitter e o afogamento de timer em aba de
  fundo — para quem precisa desses números saber onde procurar em vez de
  descobrir que o valor estava mentindo.

- **Entrada `checkbox` no `DropdownMenu`**
  ([#244](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/244)).
  `type: "checkbox"` renderiza `role="menuitemcheckbox"` com `aria-checked`, que é
  como um leitor de tela anuncia "marcado" em vez de deixar o estado invisível.
  Antes não havia onde declarar estado: um item que liga/desliga algo virava
  `"item"` comum, e o `aria-pressed` que o botão solto tinha se perdia na
  migração para o menu.

  Alternar **não fecha** o menu — ajustar duas preferências seguidas é o caso
  comum, e fechar após a primeira transformaria a segunda numa segunda viagem.
  `"item"` continua fechando, como sempre.

  A união já era discriminada por `type`, então a variante é aditiva: nenhum
  consumidor quebra.

- **`municipalitiesByUf`, `administrativeRegionsByUf`, `resolveMunicipality`,
  `datasetVintage` e `pendingGeometryIds` em `/br`.** O código IBGE é o que se
  guarda; o nome é o que se exibe.

  ```ts
  resolveMunicipality("RN", "Serra Caiada")?.id; // "2410306" — nome atual
  resolveMunicipality("RN", "Presidente Juscelino")?.id; // "2410306" — nome antigo
  resolveMunicipality("SP", "sao paulo")?.id; // "3550308" — sem acento
  resolveMunicipality("DF", "Ceilândia")?.id; // "5300108" — região administrativa
  ```

  As 53 formas antigas não foram escritas à mão: o gerador as extrai comparando a
  safra anterior com a nova pelo código que as duas compartilham, e acumula a
  tabela a cada regeneração. É o que faz um endereço salvo há cinco anos continuar
  apontando para o mesmo lugar.

- **`municipalityId` na seleção do `BrazilStateCitySelect`.** Aditivo:
  `onChange` passa a emitir `{ uf, city, municipalityId }`. Uma região
  administrativa do DF emite o código de Brasília, então **toda** seleção
  geocodifica.

- **`datasetVintage()` e `pendingGeometryIds()` expõem a lacuna em vez de
  escondê-la.** O IBGE publica município novo antes da malha dele: hoje Boa
  Esperança do Norte (MT), instalado em 2023, é listado e selecionável e é o único
  que `geocodeMunicipality` não posiciona. O teste fixa essa lista — quando ela
  crescer sem alguém decidir, a build falha.

- **`ApiError.fields` passou a ler o campo culpado dos envelopes que um backend
  Tempest manda**
  ([#252](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/252)).
  O índice só se preenchia da lista `detail: [{ loc, msg }]` do FastAPI cru —
  exatamente a forma que um backend sobre `tempest-fastapi-sdk` deixa de mandar
  assim que assume os próprios handlers: ele nomeia o campo numa chave ao lado da
  mensagem. Então os dois envelopes que este SDK existe para consumir acertavam a
  mensagem e derrubavam o campo no chão, e todo formulário voltava a fazer cast
  de `error.body` e a parsear prosa — que é exatamente o que `fields` foi criado
  para acabar.

  ```json
  { "detail": "Value error, … for field 'phone' in 'body'", "field": "phone" }
  { "detail": { "detail": "Cidade não encontrada…", "field": "city" },
    "code": "VALIDATION_ERROR", "details": { "field": "city" } }
  ```

  As duas agora chegam em `fields`, com a mesma frase que vira `detail`.
  Precedência: a lista primeiro e autoritativa (um app sem handler de
  `RequestValidationError` ainda responde um 422 de schema com ela), depois
  `detail.field`, `field` e `details.field` — `details` por último porque é saco
  de contexto livre, cujo `field` pode não ser input nenhum na tela. Campo nomeado
  sem mensagem legível não produz nada: o único texto restante ali seria o
  sintético, e `{ phone: "Erro 422" }` num input é ruído, não mensagem de erro.

  **Muda comportamento:** `describeApiError` suprime `detail` sempre que `fields`
  está setado, então erro de negócio que nomeia campo passa a exibir a frase de
  validação no toast em vez da própria frase pt-BR. Ela não se perde — vai para o
  input de que fala, que é onde serve mais. Três saídas, em ordem de preferência:
  `codes: { VALIDATION_ERROR: "…" }`, `validation: error.detail` no call site, ou
  ler `error.detail`, que segue intocado.

- **`useFullscreen` — estado dirigido pelo evento, não pela sua chamada**
  ([#235](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/235)).
  Flag de modo imersivo guardada em estado e virada dentro de `enter()`/`exit()`
  erra na primeira vez que alguém aperta `Esc`. O browser também sai do fullscreen
  pelo próprio botão e pelo F11 apertado no meio de uma sessão de API, e nenhum
  desses caminhos passa pelo seu código — então o botão segue oferecendo "sair"
  sobre uma página que já está em janela. O hook lê `fullscreenchange` (mais
  `webkitfullscreenchange`, ainda o único par a que o Safari responde) e nunca
  deixa os callbacks de ação tocarem o estado.

  ```tsx
  const { isFullscreen, supported, enter, exit, toggle } = useFullscreen(videoRef);
  ```

  `enter()` propaga a recusa do browser em vez de engoli-la: pedido fora de gesto
  do usuário é rejeitado com `TypeError`, e um botão que não fez nada precisa
  poder dizer por quê. `exit()` resolve quieto quando nada está apresentado,
  porque o Chrome rejeita ali e um toggle correndo com um `Esc` não é erro sobre o
  qual o caller possa agir. `supported` é checagem real de capacidade: documento
  dentro de `<iframe>` sem `allowfullscreen` ships os métodos e recusa toda
  chamada, o que só `fullscreenEnabled` reporta de antemão.

  A assinatura do evento não é nova — `usePortalHost` já a abria para decidir onde
  montar um overlay com fullscreen ligado. Ela mudou de casa para
  `use-fullscreen-element.ts` e responde "qual elemento está apresentado" uma vez
  só, em vez de manter duas cópias da dança de prefixo e dois lugares para
  corrigir a próxima esquisitice. É módulo próprio, e não vizinho do hook, para o
  grafo de `Modal`/`Drawer`/`Toast` não alcançar `useFullscreen` estaticamente —
  nada que um bundler precise provar morto.

### Corrigido

- **Estado de hook vazava de uma rota guardada para a seguinte.** O React Router
  renderiza o elemento da rota casada **na mesma posição** da árvore, e o
  `AppRouter` embrulhava todas com o mesmo componente de guard sem chave
  distinta — então o React reconciliava duas rotas diferentes sobre a mesma
  instância e o estado da anterior sobrevivia na seguinte. Um guard que lê
  `useState("de-a")` continuava lendo `"de-a"` depois de navegar para a rota cujo
  guard inicializa `"de-b"`. Cada objeto de rota passa a ter chave própria, com
  teste nomeado que falha se ela sair. Latente até agora, porque guard sem hook
  não tem estado para vazar; virou defeito de verdade no instante em que
  `"pending"` tornou hook no guard o caminho recomendado.

- **`registerServiceWorker` não avisava quando o worker novo já estava em
  `waiting`**
  ([#253](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/253)).
  A detecção de update era só o evento `updatefound`, que cobre o worker que
  instala **com a aba aberta**. O caso comum não gera evento nenhum: o usuário
  abriu o app depois do deploy (o worker instalou e foi para `waiting`), fechou a
  aba, e voltou depois. Nessa segunda visita o `install` já aconteceu, então
  `onUpdate` nunca disparava e a atualização ficava parada com o worker velho no
  controle — indefinidamente, porque toda visita seguinte é igual.

  `registration.waiting` passa a ser lido assim que o registro resolve, pelo mesmo
  caminho do evento. Os dois deduplicam por **identidade do worker**, então a
  sessão em que o deploy cai com a aba aberta anuncia uma vez só, e um segundo
  deploy na mesma sessão — que é outro `ServiceWorker` — ainda anuncia. Sem
  `controller` nada dispara: isso é primeira instalação, terreno do `onReady`.

  `useServiceWorkerUpdate` herda a correção sem mudar nada, e o flag `asked` que o
  consumidor mantinha à mão deixa de ser necessário.

- **14 links da sidebar da gallery não iam a lugar nenhum.** As seções `chat`,
  `aichat`, `markdown`, `masonry`, `tour`, `transfer`, `filterbar`, `codeblock`,
  `qrcode`, `sparkline`, `bar-list`, `audio-capture`, `device-capture` e
  `br-payments` renderizavam um fragmento React em vez do
  `<section className="gallery-section" id="…">` que as outras 48 usam, então o
  `#id` que o registry anuncia não existia no DOM e clicar no item não movia a
  página. Cada uma passou a ter o elemento âncora e um `<h3>` com o rótulo do
  registry — o que também torna a seção identificável numa captura. O mesmo vale
  para `dashboard-layout`, cujo id vivia no `<Example>` interno.

- **Paleta vazia em `quantizeScale` e `thresholdScale` devolvia `undefined`
  anunciado como `string`.** As duas indexavam em `-1` quando a paleta não tinha
  cor alguma, e o resultado chegava ao DOM como `fill="undefined"`: mapa em
  branco, nada reportado. Agora lançam na **construção** da escala, que é onde o
  engano está — normalmente uma paleta saída de um `.filter()` ou de um `.slice()`
  com o índice errado. `interpolatePalette` já tinha essa guarda; as outras duas
  não.

- **`string` deixou de ser tipada como `T` no caminho de mensagem.** Os três
  transportes tinham cópias idênticas de um parser que, no `catch`, fazia
  `return raw as unknown as T`. A falha nunca aparecia no parse — aparecia no
  primeiro acesso a propriedade, longe dali. Uma cópia só agora, em
  `utils/json-frame.ts`, com o aviso e o `onParseError` acima.

- **Quatro `as unknown as BufferSource` no cliente WebAuthn** que o compilador não
  pedia: `base64UrlToBytes` devolve `Uint8Array<ArrayBuffer>`, que já **é** um
  `BufferSource`. Asserção dupla desnecessária desliga a checagem exatamente ali.

- **Overlay portado para `document.body` era invisível e inalcançável com a
  página em tela cheia**
  ([#243](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/243)).
  Em tela cheia o browser pinta **apenas a subárvore do elemento em tela cheia**,
  e `body` está fora dela. O diálogo existia no DOM, com caixa medida, e não era
  visto nem clicado — `elementFromPoint` no centro dele devolvia o que estava
  atrás. Nada lançava, nada aparecia no console: a aplicação ficava com um
  diálogo aberto que o usuário não via, e `Escape` também não chegava, porque o
  foco estava fora do elemento em tela cheia.

  O alvo do portal passou a seguir `document.fullscreenElement`
  (mais `webkitFullscreenElement`), com `document.body` como padrão. Corrigido de
  uma vez nos seis pontos que portam: `Modal`, `Drawer`, `BottomSheet`,
  `ToastProvider`, `Command` e o `<Portal>` público — o defeito era do formato do
  portal, não de um componente.

  O host é **estado** e escuta `fullscreenchange`, então entrar ou sair de tela
  cheia com um diálogo já aberto **move** o diálogo em vez de deixá-lo para trás.
  `<Portal container={…}>` continua fixando o alvo e ignorando a tela cheia.

  O primeiro valor é resolvido durante o render, não no efeito, para o overlay
  montar no mesmo commit em que montava antes.

  Fixado nas duas camadas: `portal-host.test.tsx` cobre qual host é escolhido, e
  `e2e/fullscreen.spec.ts` cobre a parte que só um browser real responde — que o
  overlay é de fato pintado e clicável. Revertido contra a implementação
  anterior, o teste de browser falha com `Expected: true / Received: false`.

- **`role="menu"` sem o teclado que o papel promete**
  ([#244](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/244)).
  O menu abria e o foco ficava no gatilho; `ArrowDown` não movia nada. Quem usava
  teclado descobria por tentativa que ali `Tab` fazia o papel da seta, porque as
  entradas saíam com `tabIndex: 0`. Não era inacessível — era **fora do padrão**,
  que é pior: o widget parece funcionar e contradiz o que anunciou.

  O modelo agora é o
  [APG Menu Button](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/):
  `Enter`/`Space`/`↓` abrem focando a primeira entrada e `↑` a última; `↑`/`↓`
  percorrem com wrap; `Home`/`End` vão às pontas; `Esc` fecha e **devolve o foco
  ao gatilho**; `Tab` fecha e deixa a ordem da página seguir. Foco gerenciado —
  `tabIndex: -1` nas entradas, `0` na ativa.

  **Por que as setas sumiam num app real:** o handler vivia num listener de
  `keydown` no `window`, e qualquer `stopPropagation` no caminho o engolia. Agora
  o teclado é tratado na própria lista, para onde o foco entrou — as teclas
  chegam por bubbling e não há listener global a ser pré-empteado.

  Os testes de seta que existiam **passavam com o componente quebrado**: eles
  disparavam em `window`, o que pula a pergunta de se o foco chegou ao menu. Foram
  reescritos para `userEvent.keyboard`, que envia a tecla a quem tem o foco. Nove
  dos doze casos novos falham contra a implementação anterior.

  O foco do gatilho é recuperado pelo `aria-haspopup` que o componente coloca
  nele, não por `ref`: `ref` mora em lugares diferentes no React 18 e 19, e um
  trigger custom não é obrigado a encaminhar um.

- **O reset descentralizava ícone em botão do consumidor**
  ([#241](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/241)).
  `styles.css` torna todo `svg` uma caixa de bloco — regra padrão de reset
  moderno, e ela está certa. O efeito colateral não é nos componentes do SDK, que
  centralizam por conta própria: é no `<button>` que **você** escreve. O
  user-agent centraliza conteúdo de botão com `text-align: center`, que só
  alcança caixa inline, então um ícone sozinho encostava na borda esquerda —
  medido em **12 px** num botão de 44 px com ícone de 20 px, exatamente
  `(44 − 20) / 2`.

  O sintoma não apontava para a causa: o botão irmão com uma letra continuava
  centralizado, o que faz parecer defeito do ícone e não do reset.

  O contrapeso vai junto do reset, com **especificidade zero**:

  ```css
  :where(button, a, label, summary) > svg:only-child {
    margin-inline: auto;
  }
  ```

  `:where()` para qualquer regra sua ganhar dela sem `!important`;
  `margin-inline` em vez de trocar o `display`, que relayoutaria todo botão com
  ícone de toda aplicação que já compensou; `:only-child` para não empurrar o
  rótulo de um botão com ícone **e** texto.

  `e2e/reset.spec.ts` fixa isso num browser real — jsdom não calcula layout e
  nunca veria. Revertido contra o CSS anterior, falha com `Received: 12`.

- **Os quatro datasets de `br/` discordavam entre si — 79 municípios do seletor
  não geocodificavam**
  ([#249](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/249)).
  O arquivo de nomes que alimenta `BrazilStateCitySelect` e o índice de
  centroides que o geocoder lê vinham de safras diferentes do IBGE e eram unidos
  por **nome**. Bastava uma renomeação para o par se perder: `Presidente
Juscelino` (RN) virou `Serra Caiada` em 2013, `Embu` virou `Embu das Artes`,
  `Campo de Santana` (PB) virou `Tacima`. O seletor oferecia o nome novo, o
  centroide guardava o velho, e `geocodeMunicipality` respondia vazio sem que
  componente nenhum tivesse como avisar.

  Agora **tudo sai do IBGE numa geração só**, unido pelo código de 7 dígitos, que
  sobrevive a renomeação:

  | Arquivo                     | Antes                                              | Agora                                 |
  | --------------------------- | -------------------------------------------------- | ------------------------------------- |
  | `br-locations.json` (nomes) | 5.606, sem id                                      | **5.571**, com id                     |
  | `br-centroids.json`         | 5.562                                              | **5.570** + 1 declarado sem geometria |
  | `mun/<UF>.json`             | 5.562                                              | **5.570**                             |
  | fonte                       | duas safras, `tbrugz/geodata-br` + arquivo à parte | `/localidades` + `/malhas` do IBGE    |

  A divergência que sobrava — 79 nomes sem centroide, 30 centroides sem nome — é
  **zero**, e um teste novo (`src/br/datasets.guard.test.ts`) compara os quatro
  arquivos id a id, mais a safra declarada em cada um. Regeneração parcial passa
  a falhar no teste em vez de embarcar.

- **O Distrito Federal listava 35 regiões administrativas como se fossem
  municípios.** O DF tem **um** município, Brasília; Ceilândia, Taguatinga e as
  outras 33 são regiões administrativas dentro dele, sem código de município —
  então nenhuma geocodificava. Elas continuam listadas e selecionáveis, agora num
  campo próprio, e resolvem para Brasília:

  ```ts
  municipalitiesByUf("DF"); // [{ id: "5300108", name: "Brasília" }]
  administrativeRegionsByUf("DF").length; // 35
  resolveMunicipality("DF", "Ceilândia")?.id; // "5300108"
  ```

  Ignorá-las não era opção: ninguém no DF escreve "Brasília" num campo de
  endereço. **`citiesByUf("DF")` passa a devolver só `["Brasília"]`** (eram 36) e
  `isValidCity("DF", "Ceilândia")` passa a ser `false` — quem precisa aceitar RA
  usa `resolveMunicipality`, que aceita, ou `administrativeRegionsByUf`. O
  `BrazilStateCitySelect` já lista as duas coisas, então nenhum formulário perde
  opção.

- **Quatro municípios pequenos demais tinham sumido da malha.** Santa Cruz de
  Minas (o menor do Brasil, 3,5 km²), Águas de São Pedro, Rio Grande da Serra e
  Taboão da Serra desapareciam na simplificação: a tolerância fixa de ~2 km
  engolia todos os vértices, o anel caía abaixo dos quatro pontos que um polígono
  precisa e o município simplesmente não era escrito. A tolerância agora é
  limitada a um vinte avos da diagonal do próprio anel.

- **`reverseGeocode` respondia "Niterói" para o centro do Rio.** A malha `minima`
  do IBGE desenha o Rio de Janeiro inteiro com 35 pontos, e o Centro fica **fora**
  desse contorno. A camada municipal passou a vir de `intermediaria`, que mantém a
  linha de costa que decide esse ponto; a simplificação continua trazendo o
  tamanho de volta (`mun/` foi de 2,26 MB para 2,37 MB).

- **O relatório de drift do `parseResponse` estava morto no browser**
  ([#250](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/250)).
  A decisão de "estou em desenvolvimento" era
  `typeof process !== "undefined" && process.env?.NODE_ENV === …`, e bundle de
  browser não tem o identificador `process`: a conjunção curto-circuitava em
  `false` e a mensagem detalhada — caminhos de campo mais o payload cru — ficava
  inalcançável justamente no build para o qual foi escrita. Todo app recebia a
  frase genérica, que é a que deliberadamente não diz nada. A pergunta agora vai
  por `isDevBuild()`.

  Não é `import.meta.env.DEV`, como a issue propunha: o Vite substitui isso ao
  buildar **este pacote**, então o artefato publicado carregaria a constante
  `false` e reproduziria a #164 exatamente.

  **Amplia comportamento, não é refactor puro:** a regra antiga era
  `NODE_ENV === "development" || "test"`; `isDevBuild()` é
  `NODE_ENV !== "production"`. Build de staging que nunca seta
  `NODE_ENV=production` passa a receber um `Error` carregando
  `JSON.stringify(raw)` — dos sete call sites de `isDevBuild()` esse é o único que
  imprime payload de servidor em vez de avisar no console, e as duas páginas de
  doc dizem isso.

  Os testes eram a razão de isso ter passado: o vitest seta `NODE_ENV=test` e o
  jsdom fornece `process`, então o ramo de dev era tomado por um motivo que
  browser nenhum reproduz, e nenhum dos dois casos distinguia o código corrigido
  do quebrado. Agora dirigem o ramo por um `isDevBuild` mockado e nunca leem
  `process`.

- **`lazyWithRetry` recusava componente com props**
  ([#251](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/251)).
  Props ficam em posição de parâmetro, então limite sobre elas é contravariante:
  `ComponentType<unknown>` lê como "aceita todo objeto de props possível", o que
  nada que declare props próprias satisfaz. Só página genuinamente sem prop
  compilava pelo helper, enquanto `React.lazy` puro aceitava a mesma página de bom
  grado — é por isso que o React declara `lazy` e `LazyExoticComponent` como
  `ComponentType<any>`, e por isso que um app migrando árvore de rotas mista tinha
  que reverter e ficar sem retry de chunk depois de deploy.

  `ComponentType<never>` não é a fuga sem `any`: este módulo precisa chamar
  `React.lazy`, e `ComponentClass<never, any>` falha o próprio limite do React em
  `getDerivedStateFromProps`, onde as props voltam para posição covariante. O
  limite virou um alias `ComponentType<any>` privado do módulo com disable
  pontual de eslint — a forma que `KeyBuilder` em `src/query/create-query-keys.ts`
  já sanciona.

  **Só o limite se moveu.** `T` continua inferido como o componente concreto:
  prop errada, obrigatória faltando e desconhecida seguem falhando na compilação,
  e `preload()` ainda resolve para o módulo concreto — fixado por três
  `@ts-expect-error` que ficam vermelhos como TS2578 se alguém um dia alargar
  demais o tipo de retorno.

  `src/router/types.ts` carregava o defeito idêntico e independente: `route.lazy`
  era `() => Promise<{ default: ComponentType<unknown> }>`, então todo usuário de
  `defineRoutes` estava igualmente preso mesmo com o módulo de auth corrigido, e
  as duas páginas de routing já documentavam o tipo mais frouxo que o código
  recusava. `AppRouter.tsx` não muda: `ComponentType<any>` é atribuível a
  `ComponentType<unknown>`, então nenhum `any` entra na implementação do router.

### Performance

- **Formatador do `Intl` deixou de ser construído a cada chamada** em 11 sítios,
  `formatCurrency` e `formatDate` inclusive — que é o que uma célula de tabela
  chama por linha, por render. Medido em 20.000 chamadas: **15,56 µs → 0,29 µs**.
  Uma grade de 500 linhas × 3 colunas formatadas cai de **23,1 ms para 0,4 ms**,
  a diferença entre estourar o frame de 16,7 ms só formatando e não notar. Cache
  em `utils/intl-cache.ts`, chaveado por locale + opções, limitado a 64 formas.

- **`Probs._topK` parou de ordenar as mil classes para devolver cinco.** Seleção
  parcial O(n·k), sem alocar array de índices: **123,7 µs → 1,9 µs** para saída
  idêntica (65×). `top5` e `top5conf` passam a partilhar um cálculo memoizado em
  vez de pagar dois. Empate mantém o índice menor primeiro, igual ao sort estável
  que substituiu — fixado em teste contra a implementação antiga como oráculo.

- **Linha de `VirtualList` e `VirtualTable` ganhou fronteira de `memo`.** Rolar
  mudava estado interno do componente e re-renderizava a janela visível inteira em
  vez da linha que entrou. Medido em 20 passos de uma linha:
  `renderItem` **126 → 17** e `column.render` **168 → 16**. `renderItem`,
  `columns` e `onRowClick` participam da comparação de propósito — lê-los de uma
  ref congelaria a linha mostrando estado velho.

### Documentação

- **Todo componente passou a aparecer num exemplo que o compilador lê.** Metade
  dos exemplos de `docs/components/` era fragmento — sem `import`, com variável
  indefinida e `...` dentro do JSX — e por isso ficava fora de
  `test/docs-guard.test.ts`, que só compila bloco que importa alguma coisa. Dos
  79 fragmentos restaram 5, todos deliberados (um tipo mostrado para leitura e
  trechos de três linhas dentro de admonition). Blocos compilados nas docs: 517
  → 594.

  `ChatComposer`, `AIChatComposer`, `AIChatTurn` e `AudioPlayer` ganharam o
  primeiro exemplo — antes só apareciam em prosa.

  Escrever código que compila expôs **oito APIs documentadas que não existem**:
  `ResponsiveValue<T>` (documentado como `{ base, sm, md, lg, xl, 2xl }`, real
  `{ mobile, tablet, desktop }`), `Divider` com children em vez de `label`,
  `Pagination` com `total`/`siblings` em vez de `totalPages`/`totalItems`/
  `siblingCount`, `Tabs` com `value` e itens por `key` em vez de `activeId` e
  `id`, `Stepper` com `key` em `StepItem`, `Alert` com
  `action`/`dismissible`/`onDismiss` em vez de `description`/`onClose`/
  `closeLabel`, `createApiClient` com `baseUrl` em vez de `baseURL`, e o tipo
  `FilterValue`, que se chama `Filter`. Tabela de props, prosa e as dicas que
  ensinavam a chave errada foram corrigidas nas duas línguas.

- **`layout` e `feedback` ganharam as advertências que não tinham** (3 → 7 e
  6 → 10), cada uma lida do comportamento do componente: `AppShell` não renderiza
  `sidebar` abaixo do breakpoint; `Show`/`Hide` desmontam em vez de esconder, e
  a largura inicial `0` fora do browser faz a primeira passada render nada;
  `Center` centraliza dentro da altura que tem; `AspectRatio` só evita o salto
  enquanto a criança preenche a caixa; `Spinner overlay` escapa para o ancestral
  posicionado mais acima; `useToast` lança fora do `<ToastProvider>`;
  `EmptyState` não é `ErrorState`; e `RadioGroup` não tem `label`.

### Interno

- **Teto do barrel CJS no `size-limit` foi de 146 kB para 148 kB**, medido em
  146,47 kB brotli com a cadeia de voz dentro. O ESM ficou em 122,27 kB, abaixo
  dos 123 kB que a rodada passada deixou. Nenhum consumidor paga esses números —
  são o teto explícito da entrada inteira, e a fatia por importação é o que diz o
  custo real.

- **Teto do barrel ESM inteiro no `size-limit` foi de 121 kB para 123 kB.**
  Medido em 121,08 kB brotli com `useFullscreen` dentro. Esse teto não é orçamento
  de consumidor — ninguém importa o barrel inteiro, e a tabela de fatias por
  importação é que diz o custo real; ele existe para o crescimento aparecer, e
  aparecer é o que ele fez.

- **Teto da fatia `http client` no `size-limit` foi de 3,4 kB para 3,6 kB.** A
  medida ficou em 3,49 kB brotli somando duas correções desta rodada: o índice de
  `fields` que passou a ler os envelopes singulares e o `isDevBuild()` que tornou
  o relatório de drift alcançável. Os 93 B a mais compram um caminho que **antes
  não executava** no browser — o teto anterior media código morto.

- **O gerador de geodados passou a ser a fonte única de `src/br/data/`.**
  `scripts/gen-br-geodata.mjs` buscava malha do `tbrugz/geodata-br` e o arquivo de
  nomes vinha por fora, sem ninguém comparar os dois. Agora ele lê `/localidades`
  e `/malhas` do IBGE e escreve os quatro arquivos numa passada, com as duas
  safras (`roster` e `mesh`) gravadas dentro de cada um. `npm run gen:geodata`
  continua sendo o comando.

- **Teto do `/br` no `size-limit` foi de 500 kB para 515 kB.** A superfície
  completa com **todos** os chunks lazy mede 501,66 kB brotli: a malha
  `intermediaria` custa isso, e é ela que faz `reverseGeocode` acertar o centro
  do Rio. Nenhum app paga esse número — o teto existe como limite explícito da
  entrada inteira, e as fatias medidas por importação não mudaram.

- **Captura de tela por seção da gallery, versionada e regenerável**
  (`npm run docs:shots`). A documentação de um SDK de UI não mostrava nada: as
  únicas 8 imagens do repositório eram de junho, feitas à mão, cobriam 22 das 63
  seções e nenhuma página de componente tinha imagem alguma.

  `scripts/docs-shots.mjs` sobe o build de produção da gallery, percorre cada
  `section.gallery-section[id]` e escreve `docs/assets/gallery/<id>.webp` — 63
  capturas claras e 10 pares claro/escuro nas seções em que o tema é o assunto.
  A imagem entra no repositório em vez de ser artefato de build porque o
  requisito é que ela apareça **no site MkDocs e no `.md` que o GitHub
  renderiza**; um caminho relativo resolve nos dois.

  WebP sem dependência nova: o Chromium do Playwright encoda por
  `canvas.toDataURL("image/webp")`, o que corta ~50% dos bytes contra PNG
  (as 73 imagens somam 3,9 MB; as 8 PNG antigas sozinhas somavam 1,3 MB).
  Arquivo só é escrito quando o byte muda, então rodar de novo numa gallery
  intocada deixa o `git status` limpo e não cria blob no histórico.

- **As capturas entram nas páginas por geração, não à mão**
  (`npm run docs:gallery`). `scripts/docs-gallery.mjs` insere um bloco marcado
  sob o primeiro componente de cada seção em `docs/components/*.md` e no topo
  das páginas de hook/receita, nas duas línguas. Os 140 componentes exportados
  são resolvidos por `keywords` do registry, com 13 desempates explícitos e 8
  isenções nomeadas — `Kanban` entre elas, que shippou na P1 e nunca ganhou
  seção de gallery.

  A tabela de seções e o bloco de screenshots de `docs/gallery.md` passaram a
  sair do registry também: a versão mantida à mão dizia "22 seções" enquanto o
  app tinha 63.

- **Guard de captura em `test/docs-guard.test.ts`.** Três checagens que impedem
  a rotina de apodrecer: imagem referenciada que não existe em disco, imagem em
  disco que ninguém referencia, e seção da gallery sem captura.

- `noImplicitReturns` ligado. Custou um ajuste, no `handleHotUpdate` do plugin de
  ícones.
- Decisão registrada no `CLAUDE.md`: `noUncheckedIndexedAccess` fica **desligado**
  (221 erros, quase todos laço limitado pelo próprio `length`), mas a varredura
  com a flag vale como auditoria — foi ela que achou a paleta vazia.

## [0.53.0] — 2026-08-28

### Adicionado

- **`Slider` e `RangeSlider` aceitam `aria-label`.** Sem ele, o nome acessível
  saía de `label` — e `label` renderiza um bloco acima da track, que não cabe num
  rodapé de uma linha, numa célula de tabela ou numa toolbar
  ([#221](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/221)).

  O sintoma é caro e silencioso: sem `label`, **todo** slider da página se
  anuncia como `"Slider"`. Numa chamada de voz com volume por participante, o
  leitor de tela lê `"Slider"` para cada tile e não há como saber de quem é o
  volume sendo ajustado — o caso que levou um app a descartar o componente e
  ficar com `<input type="range">` cru. Envolver o campo num `<label>` externo
  não resolve, porque um `aria-label` explícito no input vence na ordem de
  precedência do nome acessível.

  A precedência agora é `aria-label` → `label` → `"Slider"`: quem passava só
  `label` não muda em nada. No `RangeSlider` o nome vale para os dois thumbs,
  cada um mantendo o próprio sufixo (`(mínimo)` / `(máximo)`), porque quem
  navega de uma ponta à outra precisa saber onde está.

- **`createWebSocket` sobrevive às três falhas que não disparam evento nenhum.**
  Reconexão montada só sobre `open`/`close`/`error` não cobre nenhuma delas, e
  cada serviço da casa vinha reimplementando um subconjunto diferente
  ([#220](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/220)).

  **Handshake pendurado.** Um `WebSocket` que não alcança o servidor não falha:
  fica em `CONNECTING` calado — medido no Chrome com o backend fora, 12 s depois
  o `readyState` ainda era `0` e a lista de eventos, vazia. A cadeia de retry
  parava na primeira tentativa pendurada e nunca mais andava, justamente no
  cenário para o qual a reconexão existe (link móvel ruim pendura, não recusa).
  `handshakeTimeout` (default 8000 ms) abandona a tentativa e agenda a próxima.

  **Link morto em voo.** O socket só reporta conexão que fecha limpo; um link que
  morre no meio deixa `readyState` em `OPEN` com nada chegando nunca mais, então
  silêncio é o único sintoma disponível. `silenceTimeout` (default `0`, desligado)
  é rearmado por qualquer frame recebido, não só por pong, e
  `controller.setSilenceTimeout(ms)` aceita o valor que o servidor anuncia no
  handshake, para não ficar fixo nos dois lados.

  **Rádio desligado.** Com `waitForOnline` (default `true`), enquanto
  `navigator.onLine` for `false` o cronograma fica suspenso e o evento `online`
  dispara a próxima tentativa — em vez de o celular esgotar o orçamento dentro do
  túnel e desistir na saída dele.

  Junto: `jitter` (default `0.3`) para a volta do servidor não virar estampida
  sincronizada; `onReconnecting(attempt, total)` / `onReconnected()` /
  `onLost(reason)`, separando o estado discreto do erro que merece UI; e
  `controller.opened`, que resolve na primeira abertura e rejeita se o socket
  morrer sem nunca abrir — falhar ao entrar é evento diferente de cair no meio.

- **`createAudioBus` / `useAudioBus`: ganho acima de 100%, limiter pós-soma e
  `setSinkId`.** `element.volume` é clampado em `1`, então um participante que
  fala baixo só podia ser **abaixado** — a única correção que ninguém precisa
  ([#223](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/223)).

  Subir acima de 100% exige grafo WebAudio, e montá-lo esbarra em três coisas
  não-óbvias, todas embaladas aqui:

  - **A âncora do crbug.687574.** Um `MediaStreamAudioSourceNode` sobre stream
    **remoto** de WebRTC não produz amostras no Chrome a menos que o mesmo stream
    esteja preso a um elemento de mídia. O grafo fica visivelmente correto e
    completamente silencioso — sem conhecer o bug, é um dia de depuração.
    `attach()` cria o `<audio muted autoplay>` de âncora, com o motivo escrito no
    código para não ser removido como código morto no primeiro refactor.
  - **Limiter depois da soma.** Clipping é propriedade da mistura: três fontes a
    200% cada ficam limpas sozinhas e distorcem no instante em que tocam juntas.
    Um limiter por fonte não enxerga isso; o do master enxerga.
  - **`setSinkId` mora no elemento.** A mistura sai por
    `MediaStreamAudioDestinationNode` → `<audio>`, que é o único caminho para
    mandar o áudio ao fone enquanto o resto do sistema fica no alto-falante.
    `canSelectOutput` diz se o motor permite — no Safari e em todo browser iOS o
    picker deve ser escondido, não oferecido e ignorado.

  Ganho é clampado em `0..maxGain` (default `3`) e `NaN` vira `1`, porque `NaN`
  chega de campo numérico vazio e atribuí-lo a um `AudioParam` **lança**. Sem Web
  Audio o barramento é inerte e `supported` é `false`, em vez de quebrar a página.

- **Módulo `webrtc`: `tuneOpus`, `setTunedLocalDescription` e `setSenderBitrate`.**
  Áudio sobre WebRTC sai mono e estreito por padrão, e o único lugar onde isso se
  corrige é o SDP
  ([#222](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/222)).

  O sintoma mais comum é áudio de tela compartilhada soando como telefone: música
  e vídeo herdam o perfil de fala — mono, ~32 kbps, FEC ligado, DTX gateando as
  passagens quietas — e nenhuma API de alto nível deixa mudar isso.

  `tuneOpus(sdp, profiles)` aceita um perfil por m-line de áudio (por índice ou
  por `mid`) ou um perfil só para todas, e cuida das armadilhas que degradam **em
  silêncio**, sem exceção nenhuma: `stereo` e `sprop-stereo` apontam para lados
  opostos e são escritos juntos; o `fmtp` que o browser já emitiu é mesclado por
  chave, para o `minptime` não ser descartado junto; o payload type sai do
  `rtpmap` em vez de um `111` fixo, e todos os payloads Opus do bloco são
  ajustados; um bloco sem `fmtp` ganha a linha inserida depois do `rtpmap`; e
  m-line de vídeo nunca é tocada, com a contagem de índice ignorando-a.

  **Deliberadamente sem tabela de presets embutida**: quais valores usar é decisão
  do consumidor — voz numa mesh não quer o mesmo que áudio de sistema — e preset é
  o tipo de coisa que não deve morar dentro de dependência. O que entra é o
  parsing, o merge e o fallback.

  `setTunedLocalDescription(pc, description, profiles)` tenta o SDP editado e cai
  para o original quando o browser recusa — o Chrome vem apertando o que
  `setLocalDescription` aceita, e sem fallback a chamada **morre** em vez de só
  perder o perfil. O retorno diz qual dos dois entrou, porque `"original"`
  significa perfil silenciosamente não aplicado.

  `setSenderBitrate(sender, bps)` é a outra metade do par que confunde: o `fmtp`
  descreve o que queremos **receber**, e este limita o que **enviamos** — numa
  mesh é ele que importa, porque o uplink carrega uma cópia por participante. Faz
  o read-modify-write que o browser exige (`setParameters` só aceita o objeto que
  `getParameters` devolveu) e cria o encoding que um sender ainda não negociado
  não reporta.

### Corrigido

- **Um `4408` do `tempest-fastapi-sdk` reconecta em vez de encerrar a sessão.** O
  servidor fecha com esse código quando o `pong` não chega dentro de
  `WS_HEARTBEAT_TIMEOUT_SECONDS` — é o **link** falhando, não o servidor
  recusando o cliente. Como o fechamento vem limpo (`wasClean: true`), a regra
  antiga ("só reabre em fechamento não-limpo") tratava um pong perdido como fim
  de sessão e o socket nunca voltava.

  A decisão agora sai do código de fechamento: `4400`–`4499` é recusa e para de
  vez com `onLost("rejected")` — **menos o `4408`**, que reabre; `1001`, `1011`,
  `1012` e `1013` reabrem mesmo vindo limpos, porque descrevem servidor
  temporariamente fora (deploy, restart, sobrecarga); um `1000` limpo continua
  sendo despedida de propósito e não reabre. A leitura óbvia da faixa —
  "4400–4499 é fatal" — é exatamente o que tornaria permanente um pong perdido.

- **Duas cópias de `react-query` ou de `react-hook-form` param de falhar em
  silêncio.** As duas quebram do mesmo jeito e pelo mesmo motivo — contexto React
  não atravessa cópias — e as duas mentiam sobre a causa
  ([#210](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/210)).

  No `<QueryProvider client={...} />`, o `client` é o **único** ponto onde a cópia
  do app e a do SDK se encostam. Com uma segunda cópia aninhada, o
  `QueryClientProvider` publica o seu client no contexto daquela cópia e todo
  `useQuery` do app lê o da outra, não acha nada e lança
  `No QueryClient set, use QueryClientProvider to set one` — com o provider
  visivelmente montado três linhas acima. Agora o SDK detecta e avisa em
  desenvolvimento, nomeando o erro que a pessoa vai ver a seguir. A discriminação é
  `instanceof`: duas cópias definem duas classes `QueryClient` distintas, então um
  client da outra cópia faz duck-type perfeito e falha a identidade. Um guard de
  duck-type roda antes, para um objeto que não é client nenhum não ser acusado de
  duplicata.

  No `<FormField>`, o erro lançado dizia só `requires either a control prop or a
<FormProvider> in the tree` — e o caso de duas cópias produz **exatamente esse
  throw** com um `<FormProvider>` montado logo acima. A mensagem diagnosticava
  errado justamente no caso caro: ninguém vai olhar `node_modules` enquanto olha
  pro provider na tela. Agora ela nomeia as duas causas.

  As duas mensagens terminam no mesmo remédio, que vive num lugar só para não
  driftarem: `npm dedupe`, ou `npx tempest doctor` para listar as duplicadas.

  `zustand` ficou de fora **de propósito**, e o motivo importa: o módulo `store/`
  usa `create`, que devolve um hook sobre `useSyncExternalStore` — não há contexto
  React próprio para atravessar, então duas cópias custam bytes e não correção. Os
  três pacotes continuam em `dependencies`; promovê-los a peer é breaking e a
  troca só se paga quando um app real colidir.

## [0.52.0] — 2026-08-23

### Adicionado

- **`formatPhone(value, { mobile: true })` — máscara pra campo que só aceita
  celular.** O padrão decide o agrupamento pelo **tamanho**, que é o certo pra um
  campo que aceita fixo e celular. Num campo só de celular ele erra enquanto o
  usuário digita: qualquer valor até dez dígitos é lido como fixo e o hífen cai
  depois do quarto dígito do assinante, então um celular meio digitado sai
  `(11) 9123-4` e só vira `(11) 91234-5` quando o décimo primeiro dígito entra —
  o separador salta pra trás na frente do usuário. Com `mobile`, a mesma entrada
  lê `(11) 91234` e o hífen não se move. Também insere o `9` obrigatório, então
  um número de dez dígitos é corrigido em vez de mascarado como fixo.

  Veio de um app que precisou manter a própria máscara justamente por isso; o
  padrão continua intacto.

- **`createOfflineDatabase({ databaseName, version, tables })` — várias tabelas
  numa base só.** `createOfflineStore` dá a cada store uma base própria, o que é
  certo pra um cache isolado e errado assim que as tabelas pertencem uma à
  outra: chats e suas mensagens, uma entidade e seus rascunhos. Separadas em
  bases diferentes elas perdem a transação de verdade — o Dexie só roda uma
  atomicamente **dentro** de uma mesma base — e o bump de versão de uma mudança
  relacionada se espalha por dois lugares.

  Cada store tem a mesma superfície de `createOfflineStore`, e o `ownerField` é
  configurado por tabela. Os stores são acessados por `store<TItem>("nome")`, com
  o tipo na chamada: derivá-lo do schema faz o `Table<T>` do Dexie expandir
  `UpdateSpec<T>` sobre um indexed access genérico, e o TypeScript responde
  `TS2589`. O nome continua checado contra o schema.

### Alterado

- **`describeApiError` aceita `codes` e `useDetail`.** O cliente já entregava o
  `code` do backend no `ApiError`, mas não havia onde pendurá-lo: cada app
  reescrevia o mesmo `switch` de `code` para frase no idioma dele. Agora
  `describeApiError(error, fallback, { codes })` resolve isso dentro do funil que
  já existe, e um `code` que o catálogo não conhece simplesmente segue para os
  passos seguintes.

  O catálogo é consultado **primeiro**: nada que o funil deduz bate uma frase
  escrita por quem conhecia o contrato e a tela, e uma requisição que não chegou
  ao servidor não traz `code` para ofuscar. `useDetail: false` pula o `detail` do
  backend, para o caso em que ele é escrito para log ou ecoa interno — offline e
  validação continuam valendo, porque são frases do SDK e não do backend.

  `useDescribeApiError()` passa a devolver `(error, fallback, options?)`, com as
  mesmas opções; as frases fixas continuam vindo do `I18nProvider`. Nada quebra:
  sem `codes` e sem `useDetail` o comportamento é o de antes.

- **`createRefreshQueue` aceita `{ getToken }` e passa a colapsar rajadas de
  verdade.** Compartilhar a promise em voo só junta o que se sobrepõe **no
  tempo**, e uma rajada de 401 não chega numa janela só: os retardatários
  resolvem depois do primeiro refresh ter terminado, não acham promise pra
  entrar, e cada um começa outro — rotacionando um token que já está novo.
  Medido contra um backend de mentira, cinco requests expiradas concorrentes
  gastaram **dois** refreshes.

  Com `getToken`, a fila lembra o token que o último refresh instalou e uma
  chamada que encontra esse mesmo token retorna na hora. Fica em um refresh para
  5, 10 e 20 requests concorrentes. Sem a opção o comportamento é o de antes,
  então nada quebra — mas a documentação que prometia "5 requests → 1 refresh"
  estava errada e foi corrigida.

### Corrigido

- **Evento do `Scheduler` não atravessa mais a semana inteira.** Na visão de sete
  dias **todo** evento era desenhado da sua coluna até a borda direita do grid: um
  agendamento de domingo às 14:00 ocupava a largura da semana, o que deixava a
  visão de semana inutilizável com mais de zero eventos
  ([#216](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/216)).

  A causa não é bug de browser, é a spec. `.event` é `position: absolute` dentro
  do grid, e para um filho absolutamente posicionado de um grid container um lado
  `auto` **não** resolve em "span 1" — o CSS Grid §9.2 resolve na borda de padding
  do container. O componente emitia `grid-column: 3`, que significa "da linha 3
  até o fim do grid". Agora emite `3 / span 1`.

  O defeito passou porque a visão de **um** dia parece correta por coincidência:
  com uma coluna só, "coluna 1 até a borda" _é_ uma coluna. E o teste que existia
  fixava exatamente o valor com defeito (`gridColumn` igual a `"3"`), então a
  suíte estava verde sobre o bug. O teste foi corrigido e ganhou dois guards que
  falham sem a linha final — um na visão de semana, um na de dia.

## [0.51.0] — 2026-08-23

### Breaking

- **`buildBarListRows` recebe um objeto.** Era
  `buildBarListRows(items, sort, max, otherLabel)` — quatro posicionais, os dois
  últimos opcionais, e a chamada real saía como
  `buildBarListRows(items, "desc", 5, "Outros")`: sem abrir o arquivo ninguém sabe
  o que é `5` nem o que é `"Outros"`. Agora é
  `buildBarListRows({ items, sort, max, otherLabel })`, com `items` como único
  campo obrigatório e `sort` default `"desc"`.

  **Migração:** envolva os argumentos em um objeto —
  `buildBarListRows(vendas, "desc", 5, "Outros")` vira
  `buildBarListRows({ items: vendas, sort: "desc", max: 5, otherLabel: "Outros" })`.
  O tipo `BuildBarListRowsOptions` é exportado. `<BarList>` não muda: os props
  continuam os mesmos.

### Adicionado

- **`createApiClient` ganhou timeout.** Antes não havia nenhum, e a falha que isso
  deixava aberta não é um erro: conexão TCP que morre sem FIN **não responde**, e
  o browser segura a requisição por minutos ou para sempre. Num SDK offline-first
  esse é o pior lugar para não ter piso — o spinner eterno cai exatamente na rede
  ruim que o pacote existe para sobreviver.

  `timeout` default `15_000`, e **`uploadTimeout` default `300_000` para body
  `FormData`**. Upload binário não é requisição lenta, é outro tipo de
  requisição: um timeout único obriga a escolher entre curto o bastante para
  proteger uma chamada normal e longo o bastante para terminar um arquivo, e 15 s
  corta o upload no meio do body. `options.timeout` sobrepõe por chamada, e `null`
  desliga (stream, long poll).

  Timeout chega como `ApiError` com `status: 0` — a mesma forma que o cliente já
  usava para "não chegou ao servidor". Isso é o que faz a política de retry
  existente replicar um timeout **sem caso especial**, já que
  `isRetriableStatus(0)` é `true`. Abort que o caller pediu continua propagando
  como `DOMException`, e portanto nunca é retentado.

- **`client.upload()` aceita `options`**, então o caminho de `FormData` passa a
  poder ser cancelado e a ter timeout próprio por chamada. Era o único caminho do
  módulo sem isso, e é o mais longo — justamente o que alguém quer poder cancelar.

### Alterado

- **`RequestOptions` declara `signal` explicitamente.** Ele já funcionava, por
  herança de `Omit<RequestInit, "body">`, e já era repassado ao `fetch`. Mas não
  aparecia na interface nem em doc nenhuma — capacidade indescobrível vale quase o
  mesmo que capacidade ausente. Agora está declarado, com o caso que ela resolve
  documentado: passar o `signal` que a `queryFn` do react-query recebe cancela a
  requisição em unmount e em refetch.

### Corrigido

- **A quebra forçada de dois espaços no `Markdown` finalmente funciona.** O
  parser sempre teve a regra inline `/^ {2,}\n/`, e a doc sempre prometeu
  "quebra forçada" — mas o montador do parágrafo fazia `line.trim()` antes de
  entregar o texto ao parser inline, então os dois espaços que marcam a quebra
  eram apagados justamente pela linha que precisava deles. A regra era código
  morto e a sintaxe mais comum de hard break do CommonMark caía em silêncio (só
  a barra invertida no fim da linha funcionava).

  A flag agora é lida **antes** do trim e o marcador é recolocado ao rejuntar o
  parágrafo, em toda linha menos a última — quebrar depois da última linha
  quebraria para o nada. Descoberto ao cobrir o ramo, que é o valor de perseguir
  ramo descoberto: o que não é executado por teste nenhum às vezes não é
  executado por ninguém.

### Testes

- **Cobertura de branch subiu de 94,71% para 95,51%** (8458/8855), com 53 testes
  novos em 20 arquivos — a folga sobre o piso de 94 do CI vai de 0,71 para 1,51
  ponto ([#209](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/209)).
  Statements 97,48 → 97,83; funções 97,18 → 97,28; linhas 98,76 → 98,96. Os pisos
  do `vitest.config.ts` **não** subiram: subi-los agora recriaria na hora o
  problema que a issue descreve, que é margem fina, não número baixo.

  O que a varredura ensinou sobre a cauda que sobra: boa parte dela é
  **inalcançável por construção**, não esquecida. Guarda de SSR
  (`typeof window === "undefined"`) dentro de hook renderizado por React não tem
  como ser exercitada — `vi.stubGlobal("window", undefined)` derruba o próprio
  `react-dom` (`resolveUpdatePriority` lê `window.event`) antes de a asserção
  rodar. Default defensivo atrás de validação (`values[0] ?? ""` em
  `filter-apply`, que só é chamado depois de `isComplete`) e `default:` de switch
  sobre união fechada são as outras duas famílias.

- **Função e linha foram a 99,93% e 99,87%**, numa segunda passada com 116 testes
  a mais (5287 → 5403). Statements 97,83 → 98,97; branch 95,51 → 96,01. Os pisos
  do CI **subiram** com o ganho — 99 linhas / 98 statements / 99 funções / 95
  branch — porque agora há folga real para segurá-los: ~1 ponto em cada eixo, que
  é o desenho do gate.

  O caminho foi ranquear por **descoberta em valor absoluto**, não por
  percentual: `br/state-geo` sozinho tinha 23 funções descobertas (um loader
  dinâmico por UF), e o teste que as cobre também é o único que garante que os 27
  arquivos existem e que cada um pertence à UF que o pediu — erro que hoje só
  apareceria como 404 em produção. Depois vieram os hooks sem cobertura de ciclo
  de vida (`useWebSocket`, `useEventStream`, `useGeolocation`,
  `usePositionTracker`, `useOnline`) e uma cauda de caminhos de erro reais:
  `IndexedDB` recusando a escrita da fila de background sync, o peer
  `onnxruntime-web` ausente, `AudioContext` que não fecha, `fetch` cujo corpo não
  pode ser lido.

  **O que sobra são 2 funções e 13 linhas, e todas são inalcançáveis por
  construção**: guarda de SSR dentro de componente React, default defensivo atrás
  de validação, `default:` de união fechada, e um ramo de `MultiPolygon` que o
  dataset simplificado de municípios não contém. Chegar a 100% exigiria pragma
  (`/* v8 ignore */`) ou apagar guarda que existe para contexto fora do browser —
  as duas coisas pioram o código para melhorar o número.

- **`tempest doctor` volta a passar limpo no próprio SDK** — 9 warnings → zero.
  Um era defeito de verdade: `.item` declarado em dois blocos no
  `Sidebar.module.css`, que é como uma regra some sem ninguém notar. Os outros
  eram limite de design, resolvidos onde o corte melhora a leitura —
  `SidebarEntry` virou componente próprio, o plumbing de timeout do
  `createApiClient` saiu para `http/timeout.ts`, o middleware do plugin de dev SW
  virou função nomeada, e `sfx-pool` teve os três helpers puros içados para o
  escopo do módulo — e waived, com razão escrita, onde não melhora: a tabela de
  ícones do Material Symbols (o comprimento é do vocabulário, não do código) e
  `downloadCsv`, cuja chamada de três argumentos já lê como frase.

## [0.50.0] — 2026-08-22

### Breaking

- **`manualSearch` sem `onSearchChange` virou erro de build.** Era a quarta
  implicação da mesma família das três que o release anterior tipou, e nem o tipo
  nem o aviso cobriam: a caixa de busca renderiza, o usuário digita, nada filtra
  (correto — a busca é delegada) e ninguém é avisado. `DataTableSearchProps` entra
  como quarto eixo, e `manualSearch`/`onSearchChange` saem do
  `DataTableBaseProps`.

  **Migração:** igual à dos outros três — se o build quebrar, ele já renderizava um
  input inerte; adicione o callback.

  **Um caso ficou de fora, de propósito.** `totalItems` já _implica_
  `manualSearch`, então `searchable` sem `onSearchChange` no modo servidor é a mesma
  caixa inerte sem ninguém escrever `manualSearch`. Fechar isso exigiria o eixo de
  busca ler o eixo de paginação, cruzando duas uniões de três membros em nove e
  transformando qualquer erro num paredão de formas candidatas. Esse caso ganhou o
  **quarto aviso de runtime** — e é o único dos quatro que sobrevive a um caller
  tipado, o que é a resposta para "por que o hook de avisos ainda existe".

### Corrigido

- **O loop de chunk do `createResumableUpload` retentava tudo, cinco vezes.** Era
  a última cópia do default permissivo (`?? true`) depois da unificação da política
  de retry, e custava cinco round trips para mostrar uma resposta que a primeira
  tentativa já tinha dado.

  Duas decisões aqui são **específicas do protocolo de retomada** e nenhuma delas
  sai da política geral:

  - **`409`/`412` continuam retentando**, mesmo sendo 4xx que `isRetriableStatus`
    recusa. Eles significam "seu offset está errado", e o `resync` existe
    justamente para o `HEAD` da próxima tentativa corrigir isso.
  - **`404`/`410` param de retentar**, mesmo parecendo transitórios. O `probe()`
    os traduz para "O upload expirou no servidor" e recriar o upload só acontece no
    `ensureUpload`, no attach — nunca dentro do loop. Retentar era sondar um
    recurso morto cinco vezes, com o backoff somado, para chegar na mesma resposta.

  Erro sem forma de erro de API continua retentando: falha de transporte não tem
  status para julgar, e perder um upload grande por uma conexão caída é o desfecho
  que este módulo existe para evitar.

  O `resync` passa a ser armado **só** quando a tentativa vai acontecer de fato — a
  flag descreve o que a _próxima_ tentativa deve fazer, então armá-la para uma
  tentativa que não vem descreve nada. Um `shouldRetry` do caller continua
  decidindo, e continua armando o resync quando diz sim.

## [0.49.0] — 2026-08-22

### Breaking

- **As props do `DataTable` viraram união discriminada.** Três combinações que
  compilavam passaram a ser erro de build: `totalItems` sem `page`/`onPageChange`,
  `page` sem `onPageChange`, e `manualSort` sem `onSortChange`. O hook de aviso
  admitia na docstring que _"the only place to catch them is at runtime"_ — mas
  podiam ser tipo, e o consumidor só descobria rodando em dev, no browser, com o
  componente montado.

  `DataTableProps<T>` agora é
  `DataTableBaseProps<T> & DataTablePagingProps & DataTableSortProps<T>`, os três
  exportados. **Migração:** se o build quebrar, ele já estava quebrado — a tabela
  mentia em runtime; adicione a prop que falta. O caso não-óbvio é
  `Partial<DataTableProps<T>>`, que não funciona mais (`Partial` de união achata
  para algo que membro nenhum aceita) — use `Partial<DataTableBaseProps<T>>`.

  Os avisos de runtime **ficam**, para os callers que o tipo não alcança
  (JavaScript puro, props por spread `any`).

### Corrigido

- **O outbox entregava fora de ordem quando uma entrada falhava, e isso perdia
  dado.** O motor gasta código para garantir FIFO — `nextEnqueuedAt` avança 1ms no
  empate — e a docstring dele diz exatamente por quê: _"a `create` could be
  delivered after the `update` that depends on it"_. O `push` furava isso no
  instante em que qualquer coisa falhava: seguia para a próxima entrada sem olhar
  de que registro ela era.

  O caminho ruim é o que a doc do motor chama de usual, `deliver` como `PUT`
  upsert: `create x` falha com 500 → `update x` é entregue → o servidor **cria** o
  registro pelo payload do update → o flush seguinte reenvia o `create x` e
  sobrescreve com o snapshot **mais antigo**. A edição do usuário desaparece, o
  `summary.failed` volta a 0 e o `phase` volta a `idle`: o app reporta sucesso.

  Agora, quando uma entrada falha, as demais **daquele registro** ficam sem ser
  tentadas nesta passada e voltam na próxima na ordem original. O bloqueio é por
  registro, não por passada — um registro que o servidor recusa não segura mais
  ninguém.

- **A política de retry tinha três donos e já havia divergido.**
  `createApiClient({ retry: true })` retentava `{0, 408, 425, 429}` + `5xx`, o
  default de query retentava `{408, 429}` — **sem o `425`** — e `retry()` tinha
  `shouldRetry = () => true`, replicando `403` e `404`. O contrato em
  `http/types.ts` sempre disse `{0, 408, 425, 429}` + `5xx`. Nenhum teste pegava,
  porque cada arquivo conferia contra a própria cópia.

  `isRetriableStatus(status)` é exportado e é a única dona da classificação; o
  teste novo afirma o **acordo** entre as três superfícies. Duas mudanças de
  comportamento, ambas na direção do contrato: `useQuery` passa a retentar `425`,
  e `retry()` sem `shouldRetry` para de replicar recusa deliberada (quem dependia
  do default permissivo passa `shouldRetry: () => true`).

- **`BarList` ignorava `--tempest-chart-count`.** Um tema de marca com 6 cores
  recebia o azul e o teal default do SDK nas linhas 7 e 8 — a regressão que o token
  existe para evitar. O `8` fixo não dava para consertar em CSS (`var()` não usa o
  token como módulo), então a cor passa a vir de `useChartColors`. Confirmado em
  browser real: com `--tempest-chart-count: 3`, as linhas 4 e 5 voltam para a 1ª e
  a 2ª cor da marca.

- **`compressedStorage` prometia ser intercambiável com `storage` e não tinha
  `remove()`.** Os dois passam a ser `createJsonStorage(codec)` — superfície
  idêntica por construção.

- **A heurística de miss no i18n errava em catálogo que mapeia chave→chave.**
  `resolve()` no `useDescribeApiError` comparava o retorno de `t` com a chave para
  decidir "o catálogo não definiu isso", o que trata
  `{ "tempest.error.offline": "tempest.error.offline" }` como miss e faz o default
  pt-BR vencer uma tradução que existia. Agora quem responde é a camada de i18n,
  via o `default` do `t`.

### Adicionado

- **`SyncRunSummary.deferred`** — quantas entradas ficaram sem ser tentadas porque
  uma anterior do mesmo registro falhou. Contada à parte de `failed` porque nunca
  foram enviadas: reportá-las como falha culparia o servidor por uma decisão do
  motor, e somá-las junto faria `succeeded + failed` parar de fechar com a fila.
  Campo novo em objeto de retorno — aditivo para quem lê, breaking só para quem
  constrói um `SyncRunSummary` à mão (mock de teste é o caso realista).

- **`isRetriableStatus`** — a política de retry, reutilizável num `shouldRetry`
  próprio.
- **`t(key, params, { default })` e `plural(..., { default })`** — texto default por
  chave, interpolado como qualquer outra mensagem. `TranslateOptions` exportado.
- **`createJsonStorage(codec)`** + `StorageCodec` / `JsonStorage`.
- **`filtersToQueryParams(filters, options)`** — `substringColumns` e
  `operatorSuffix` deixam de ser constante fechada. O `SUBSTRING_COLUMN = "name"`
  era um encoder genérico tratando literalmente a coluna chamada `name` de forma
  especial, para qualquer app. Aditivo: os defaults preservam o comportamento.

### Alterado

- **`materialToLucide` foi de 130 para 261 pares**, unindo o lote de ofícios com a
  cabeça do ranking de popularidade publicado pelo Google
  (`fonts.google.com/metadata/icons`) — uso medido, não chute. Seis chaves
  apareciam nos dois lotes com destinos diferentes; o desempate foi preferir o
  mapeamento que mantém dois nomes distintos do Material Symbols distintos no
  lucide (`error` → `circle-alert` porque `cancel` já é `circle-x`, e assim por
  diante). Custo medido e com fatia própria no `size-limit`; nada em `/icons`
  importa o módulo, então quem não guarda Material Symbols não paga.

- **Comparação de texto deixa de construir um `Intl.Collator` por chamada.**
  Medido em 200k comparações: 453 ms contra 25 ms com o collator hasteado.
  Caía uma vez por linha por filtro em `applyFilters` (~23 ms de main thread por
  tecla numa lista de 10k) e O(n log n) por sort em `compareValues`.

- **`applyFilters` normaliza cada filtro uma vez**, antes da varredura, em vez de
  por linha.

- **`preload()` do `createSfxPool` não reinicia mais o download do que já está no
  pool.** O `load()` abortava a requisição em voo e descartava o buffer, e a doc do
  `useSfxPool` põe `preload` num effect de mount — acontecia a cada tela montada.

- **Menos trabalho por render em `DataTable` e `BarList`** — o memo de
  `effectiveSearchKeys` varria o dataset com a busca desligada ou delegada;
  `buildBarListRows` rodava a cada render.

- **`useCountdown` e `useTypewriter` compõem `useInterval`.** O typewriter chamava
  `clearInterval` de dentro do updater do `setCount` — efeito colateral numa função
  de redução, que o StrictMode pode invocar duas vezes.

- **`useLatestRef` deixou de ser API publicada sem consumidor** — 19 instâncias em
  18 arquivos migradas. `usePrevious` fica de fora de propósito: ele quer o valor do
  commit **anterior**, então depende da escrita em effect.

- **Um codec bytes↔base64 em vez de três.** A versão compartilhada é a **chunked**;
  a "correção mínima" óbvia (adotar o loop byte-a-byte) seria downgrade de
  performance no payload de centenas de KB. O teste usa o loop como oráculo e
  afirma que os dois concordam byte a byte, inclusive na fronteira de janela.

- **O plugin de SW em dev deixa de bundlear a frio a cada requisição** — um
  `esbuild.context()` incremental, com `dispose()` nos dois caminhos de shutdown
  (sem ele, cada restart do dev server deixaria um processo do esbuild pendurado).

- **Duplicação removida sem mudança de comportamento**: `dayKey` delegando a
  `formatDateForInput`, `syntheticDetail` exportado de `http/errors.ts` em vez de
  ter o literal `Erro ${status}` copiado, e a regra de prefixo do `base` dos plugins
  Vite com três cópias virando `basePrefix`.

## [0.48.0] — 2026-08-21

### Adicionado

- **`Sidebar` agora descreve seções.** `items` passou a aceitar
  `SidebarEntry[]` — item, `{ type: "section", key, label }` e
  `{ type: "separator", key }` no mesmo array, seguindo o formato que o
  `DropdownMenu` já usa, para o SDK ter **um** jeito de descrever lista com
  seções. `type` é opcional no ramo do item, então `SidebarItem[]` continua
  válido e nenhum call site muda. Uma seção abre um `role="group"` nomeado por
  `aria-labelledby` — o leitor de tela anuncia "Monitoramento, grupo, 3 itens" em
  vez do "botão indisponível" que um `disabled: true` estilizado de rótulo
  anuncia. No modo `collapsed` o rótulo sai de vista (`clip-path: inset(50%)`) e o
  grupo ganha linha divisória, mas o `aria-labelledby` continua apontando pra ele.
  Medido no Chromium: rótulo em 7,32:1 no tema claro e 8,42:1 no escuro.

- **`SidebarItem.href` finalmente renderiza.** O campo era declarado e ignorado; o
  item com `href` sai como `<a>`, então middle-click, ctrl-click e "copiar
  endereço do link" funcionam e o leitor de tela anuncia link. `onChange`
  continua disparando. Item `disabled` ignora o `href` e segue `<button
disabled>` — âncora não tem estado desabilitado, e tirar o `href` pra simular um
  deixaria um link que se anuncia acionável e não é.

- **`materialToLucide` cresceu de 22 para 130 pares.** A semente cobria só ofícios
  (`plumbing`, `handyman`, `electrical_services`); entrou o vocabulário que um
  painel administrativo realmente usa — navegação, dinheiro, datas, mídia,
  comunicação — e mais categorias de serviço (`carpenter`, `construction`,
  `cleaning_services`, `local_laundry_service`, `content_cut`, `pest_control`,
  `medical_services`, `dentistry`, `car_repair`, `local_shipping`,
  `fitness_center`, `spa`, `child_care`, `school`). Todo par escrito à mão, e o
  lado lucide conferido pelos testes de guarda existentes contra a lista real de
  slugs — que é o que pegou dois pares apontando para **alias depreciado**
  (`smile` → hoje `face-slightly-smiling`, `history` → `rotate-ccw-clock`). Cada
  aproximação está na tabela da doc, nas duas línguas. `window` ficou de fora de
  propósito: o `app-window` do lucide é janela de interface, não de parede, e par
  errado é pior que fallback.

- **`<IconPicker>`** — campo de ícone com autocomplete nativo sobre os 2024 slugs,
  preview do escolhido, e validação ligada ao form nativo via `setCustomValidity`.
  Todo painel reescrevia essa tela (no `servus-frontend` foram ~87 linhas no form de
  categoria), e o passo que mais falta é o último: sem barrar o submit, o slug
  inválido chega no banco e só aparece como ícone faltando em toda tela que rende
  aquele registro. Sugestões cortadas em 40 por default, porque montar 2024
  `<option>` a cada tecla trava o datalist. Entrada legada é aceita e o `onChange`
  emite sempre o slug canônico. `validateIconName` sai como export para
  react-hook-form/zod não duplicarem a regra — vazio **passa**, porque "não escolheu"
  é pergunta do `required`, não erro de grafia. Construído sobre `<datalist>` de
  propósito: teclado, leitor de tela e comportamento mobile vêm da plataforma.

- **`<Icon>` normaliza `icon_code` por default, e `normalizeIconName` saiu como
  export.** Backend que grava ícone grava sujo — `snake_case` de formulário antigo,
  espaço e maiúscula de valor digitado à mão, slug que o lucide depreciou desde
  então — e cada app reescrevia a mesma cola de três passos em volta de
  `resolveIconAlias` e `isIconName`, que já eram do SDK. Agora o componente faz
  `trim` → minúsculas → `_`→`-` → alias antes do lookup; `normalize={false}` pede
  lookup estrito. A função sozinha existe porque o formulário precisa dela **antes
  de submeter**, para gravar o slug canônico em vez de limpar em toda leitura. O
  aviso de dev passou a citar o nome **como foi escrito**, não o normalizado — quem
  lê o console é quem digitou.

- **`registerIcons(record)`** — registro estático de ícone sem provider e sem
  plugin. Uma chamada no entrypoint e todo `<Icon name>` da árvore resolve no
  primeiro frame, com import estático que o bundler poda. O caminho anterior para
  catálogo fechado (painel com vinte ícones, caso comum) exigia o plugin do Vite
  **e** o `IconProvider` no topo, e um teste unitário de componente com `<Icon>`
  precisava montar o provider para não cair no caminho assíncrono. A chave não
  precisa ser slug do lucide, então arte própria entra no mesmo call site; slug
  depreciado é gravado sob o nome canônico. Chamada tardia avisa os `<Icon>` já
  montados, que re-renderizam.

- **`<Icon icon={Wrench} />`** — aceita o componente direto, para a tela que
  mistura ícone literal com ícone vindo de dados usar **um** componente nos dois
  casos e os defaults de `size`/`strokeWidth` do provider valerem para os dois.
  `name` e `icon` são mutuamente exclusivos no tipo.

- **`tempest-react-sdk/icons/virtual`** — o registro estático virou subpath com
  módulo **de verdade** (`staticIcons = {}`), que o `tempestIcons()` sobrescreve
  quando está instalado. Antes o subpath exportava só tipos, então
  `import { staticIcons } from "virtual:tempest-icons"` só resolvia dentro de um
  build Vite com o plugin: vitest sem o plugin no config de teste, `tsx`, Storybook
  com builder próprio ou script Node que importasse a árvore da app falhavam na
  **resolução** — e a falha não era um ícone faltando, era o módulo inteiro não
  carregando. `dist/icons.d.ts` e `dist/icons-virtual.d.ts` referenciam a
  declaração do id legado, então o `/// <reference types=…>` no `vite-env.d.ts`
  deixou de ser necessário (continua válido).

- **`error.fields` no envelope de erro** — as entradas de um `422` indexadas pelo
  caminho do campo (`{ email: "Field required", "items.0.price": "Input should be
greater than 0" }`), que é a forma que um formulário consome. Antes o caminho
  era varrer `error.body` atrás de um cast, ou seja, parsear de volta a linha que
  o próprio SDK acabou de montar. Campo repetido mantém a primeira mensagem —
  input mostra um erro por vez. `TempestApiError` carrega o campo também.

- **`describeApiError` deixou de mostrar o `detail` de um 422.** Com `fields`
  preenchido ele devolve a frase de validação (default
  "Confira os campos destacados e tente de novo.", chave i18n
  `tempest.error.validation`, override por `strings.validation`). O `detail`
  achatado carrega caminho de campo e a redação do validador —
  `"items.0.price: Input should be greater than 0"` numa tela em pt-BR é meia
  frase em inglês nomeando estrutura interna. Ele continua ali para log; o que
  chega ao usuário agora é frase, e as mensagens por campo vão para os inputs.
  Novo export `API_ERROR_VALIDATION_KEY`.

- **`scripts/check-dist-guards.mjs`, rodando como `postbuild`** — o guard que
  faltava na correção da #164. Duas invariantes verificadas **no artefato**,
  onde essa classe de bug é a única visível (no fonte a forma errada é idêntica
  à certa; na suíte de testes o bundler ainda não dobrou nada):
  `dist/utils/dev-mode.js` continua lendo `process.env.NODE_ENV`, e todo arquivo
  que chama `console.*` ou passa por `isDevBuild()` ou está numa allowlist com o
  motivo escrito (`consoleSink`, adapter de telemetria, os dois avisos
  vendorizados do ort-vision-sdk). Ambos os ramos foram testados falhando contra
  a forma exata do defeito antes de entrar.

### Alterado

- **`TEMPEST_ICONS_ID` mudou de valor** — de `"virtual:tempest-icons"` para
  `"tempest-react-sdk/icons/virtual"`, junto com o subpath que virou módulo real.
  A grafia antiga continua como `TEMPEST_ICONS_VIRTUAL_ID`, e o plugin reivindica
  as duas no `resolveId`, então nenhum import quebra. Quebra só quem **comparava
  a constante** com um id de módulo — caso raro, mas é mudança de valor de export
  público.

- **`resolveIconAlias` saiu do `shard-cache` para o módulo próprio
  `src/icons/alias.ts`.** Tudo que só **nomeia** um ícone — `normalizeIconName`,
  `validateIconName`, um formulário conferindo valor antes de submeter — passava
  pelo `shard-cache`, e com isso dependia estaticamente do índice dos 45 shards que
  existem para _renderizar_. O `dist` confirma a limpeza:
  `normalize-icon-name.js` alcança 3 módulos e nenhum é o `loaders.js` (antes ia
  até ele). **Não economizou byte** — o esbuild já podava — mas a aresta falsa
  deixou de existir, e o `postbuild` agora falha se ela voltar. `resolveIconAlias`
  continua exportado do mesmo lugar (`tempest-react-sdk/icons`).

- **O `postbuild` passou a garantir que o `<Icon>` não alcance a lista de 2024
  slugs.** `scripts/check-dist-guards.mjs` percorre o grafo de imports estáticos do
  `dist` a partir do `Icon.js` e falha o build se `generated/icon-names.js`
  aparecer — com `preserveModules`, os imports estáticos de um módulo **são** as
  dependências reais dele, então a resposta é exata. A separação entre runtime e
  catálogo já acontecia por tree-shaking (medido: `{ Icon }` ~2,5 KB brotli sem a
  lista; `{ isIconName }` 7,20 KB com ela), mas era propriedade acidental: um
  `import { iconNames }` de conveniência dentro do `use-icon` custaria ~6 KB a todo
  app que renderiza um ícone, e nada no source pareceria errado. O guard checa
  também que o `is-icon-name.js` **continua** alcançando a lista, para a primeira
  checagem não passar a provar nada se o arquivo mudar de lugar.

- **Shard de ícone deixou de ser particionado por letra inicial.** Os nomes do
  lucide são fortemente enviesados — `c` tem 284 slugs, `q` tem 4 — então a
  inicial era a pior chave possível: desenhar **um** ícone de categoria começando
  com `c` baixava 284 ícones, **19,10 KB brotli** para um glifo de meio KB, fator
  de desperdício de ~130x. Medido em app de produção (`servus-frontend`, SDK
  0.45.0): `shard-s` 71,19 kB / gzip 19,00 kB, `shard-c` 66,40 kB / gzip 17,58 kB.
  Agora são **45 faixas alfabéticas contíguas de até 40 ícones**, e o pior caso de
  uma requisição caiu para **4,78 KB brotli** (mediana 4,19 KB, menor 1,52 KB). A
  faixa dona de um slug sai de uma **busca binária** sobre 45 limites, não de um
  mapa de 2024 entradas — que é o custo que torna o `dynamicIconImports` do próprio
  lucide inviável (120 KB no chunk principal). O gerador aceita `--shard-size=N` e
  se recusa a emitir faixas que a busca binária não navegaria; o comparador do
  gerador passou a ser o **de code unit**, o mesmo que o `<` do runtime usa —
  `localeCompare` pesa hífen por outra regra, e uma divergência mandaria o slug pro
  shard errado, sumindo com o ícone sem erro nenhum. Nenhuma mudança de API
  pública: `<Icon name>` é idêntico.

- **Três budgets do `size-limit` subiram**, porque o custo é o `fields` + a frase
  de validação: `http client` 3 → 3,1 KB (medido 3,01), `resumable upload`
  2,9 → 3 KB (2,92) e `DataTable` 5,6 → 5,7 KB (5,62). O terceiro não vem do
  `fields`: sair do barrel para o import por caminho do `dev-mode` (abaixo)
  custou 24 B naquela fatia, porque pelo barrel o Rollup dobrava a referência.

### Corrigido

- **Falha de carga de shard de ícone virava fallback permanente, sem retry e sem
  sinal.** Chunk de shard tem hash no nome, e o hash muda a cada deploy: em aba
  longa o `import()` volta 404, o cache marcava o estado como falho e o ícone ficava
  no fallback para sempre naquela aba — sem nada para o usuário nem para o
  observability. Agora há (1) **2 retries** curtos (100 ms, 400 ms), que cobrem a
  falha transitória; (2) separação entre "chunk não chegou" e "slug não existe" —
  `iconStatus` ganhou o estado `"error"`, e com isso o `<Icon>` parou de avisar "no
  such lucide icon" sobre nome válido; o estado não é permanente, um render
  posterior tenta de novo atrás de um cooldown de 10 s para chunk morto não virar
  laço de requisição; e (3) **`subscribeToIconErrors`**, para o app mandar pro
  Sentry e disparar o reload de chunk stale. Sem ninguém assinando, build de dev
  avisa no console uma vez por shard — falha silenciosa era o problema.

- **`buildApiError` estourava a pilha num `detail` profundamente aninhado.** A
  leitura recursiva de `detail` não tinha teto: um corpo com
  `{"detail":{"detail":…}}` 20 mil níveis fundo (220 KB) lançava
  `RangeError: Maximum call stack size exceeded` — e lançava **construindo o
  erro**, o que é pior que o erro: o `catch` do chamador deixa de receber um
  `TempestApiError`, então `isApiError` dá false, `describeApiError` não tem o
  que ler e o tratamento de 401 não roda. Corpo de resposta é entrada não
  confiável, inclusive no caminho de falha. Teto de 4 níveis — envelope real usa
  dois ou três — e o que passa disso cai no `Erro <status>`.

- **Erro lançado dentro do `onUnauthorized` não toma mais o lugar do erro da
  requisição.** O cliente aguarda o hook, e um `throw` lá dentro subia no lugar
  do `ApiError` original: o caso real é `onUnauthorized` chamando um `logout()`
  que faz `POST /auth/logout` com o token que o backend acabou de recusar, o
  logout volta 422, e o console mostra dois erros onde havia um — o segundo sem
  relação com a requisição que falhou. Agora o hook é chamado dentro de
  `try/catch` e quem chamou recebe sempre o erro da resposta. Com `logger`
  configurado, a falha do hook sai como `warn`
  (`onUnauthorized threw — keeping the original response error`) em vez de
  desaparecer.

- **A duração no log do cliente vem de `performance.now()`**, não de
  `Date.now()`. Medir intervalo com relógio de parede dá número negativo quando
  o relógio anda de lado no meio da requisição (correção de NTP, VM retomando,
  usuário mexendo na hora).

### Removido

- **`isDevBuild` saiu da API pública** (entrou na v0.47.0, sai na próxima —
  janela de um release). Continua funcionando: virou módulo interno, importado
  por caminho (`../utils/dev-mode`) pelos três call sites que precisam dele
  (`<Icon>`, `useStickyBodyWarning`, avisos de dev do `DataTable`). Re-exportar
  uma leitura de env var de uma linha punha peso de semver numa conveniência que
  nenhum consumidor pediu. Quem precisa do mesmo comportamento no app escreve
  `process.env.NODE_ENV !== "production"` direto — no build do app essa
  expressão é substituída, que é justamente o que a lib não conseguia fazer.

### Interno

- `endSession` virou `notifyUnauthorized` no cliente HTTP — o nome antigo
  prometia encerrar sessão e só logava antes de delegar.

## [0.47.0] — 2026-08-20

### Corrigido

- **Aviso de dev do `<Icon>` e do `<AppBar sticky>` era código morto no
  artefato publicado** (issue #164). Os dois guardavam o `console.warn` com
  `Boolean(import.meta.env?.DEV)`, e o Vite resolve essa expressão **no build do
  SDK** — o `dist` saía com `function a() { return !1 }`, então o aviso não
  disparava nem no `npm run dev` do app consumidor.

  Custava caro no `<Icon>`, que por desenho não lança em slug desconhecido: o
  aviso era o único canal informando o erro, e sem ele um `icon_code` inválido
  vindo de API/CMS falha 100% silencioso — renderiza o `fallback` (nada, por
  default) e ninguém nota até alguém olhar a tela.

  Os dois passaram a usar `isDevBuild()`, e o `DataTable` (que já usava a forma
  certa à mão) foi junto para haver um só lugar com essa decisão.

- **A declaração `ImportMeta` de `src/types.d.ts` saiu**, o que transforma a
  regressão em erro de compilação: sem ela, `import.meta.env` em código do
  `src/` falha o `tsc` com `Property 'env' does not exist on type 'ImportMeta'`.
  O guard vale mais que o conserto — o bug não é ninguém ter errado, é a forma
  errada parecer idêntica à certa.

### Adicionado

- **`isDevBuild()`** exportado da raiz — `true` quando o **app** foi buildado
  para desenvolvimento. Lê `process.env.NODE_ENV`, que é o que os bundlers
  substituem no build do app, escrito por extenso e com o erro capturado em vez
  de evitado por um `typeof process`: esse guard pareceria mais cuidadoso e
  reintroduziria o bug, porque o bundler troca a expressão
  `process.env.NODE_ENV` e mais nada — no browser, onde o identificador
  `process` não existe, o `typeof` retornaria cedo com o literal logo abaixo já
  substituído. Ambiente que não define nenhum dos dois devolve `false`: aviso de
  dev que não consegue provar que está em dev fica calado em vez de gritar no
  console de produção de alguém.

## [0.46.0] — 2026-08-20

### Adicionado

- **`logger` em `createApiClient` — observabilidade do client sem `console` na
  biblioteca.** Não havia como ver o que o cliente fez: a única saída era
  envolver o `fetcher` à mão em cada app. Com `logger`, cada tentativa que
  termina vira uma linha — `debug` abaixo de 400, `warn` de 400 pra cima, mais
  um `warn` quando `onUnauthorized` dispara — carregando `requestId`, `status` e
  o `ms` decorrido. É **uma linha por tentativa**, então a repetição depois do
  `refresh` e cada retry aparecem: "401, renovou, 200" fica legível no log.

  Fica **desligado por default** e o client continua sem escrever em console
  nenhum por conta própria. O tipo exportado é `ApiClientLogger`
  (`Pick<Logger, "debug" | "warn">`), estrutural — o logger do SDK serve sem
  adaptador, e qualquer objeto com esses dois métodos também.

  **É `logger`, não `debug: true`.** Uma flag booleana daria um botão só para o
  SDK inteiro (ou tudo ou nada), fixaria o destino no `console` e deixaria as
  strings no bundle mesmo desligada. Aqui o nível mora no logger
  (`createLogger({ level })`), o destino mora no sink (console em dev, Sentry em
  produção, array no teste) e o escopo mora no namespace — `log.child("http")`
  separa dois clients no mesmo app.

  **Nunca loga body, header nem query string**, de propósito: `Authorization` é
  bearer token, body de login é senha, e um `access_token` em query param
  acabaria escrito no sink junto. Sai o método, o caminho como o call site
  escreveu, e os números.

## [0.45.1] — 2026-08-20

### Corrigido

- **`ApiError.detail` de um 422 do FastAPI parava em `[object Object]`.** O
  backend responde erro de validação com `detail` como **lista** de
  `{ loc, msg, type }`, e `buildApiError` fazia `String(detail)` — o que
  transforma a lista em `[object Object]`. Era o texto que chegava ao `toast`,
  ao `console.error` e ao `describeApiError`: um erro que não dizia nem qual
  campo falhou nem por quê. Agora a lista é achatada em
  `"email: Field required; items.0.price: Input should be greater than 0"`, com
  o prefixo de `loc` que só nomeia a parte da requisição (`body`, `query`,
  `path`, `header`, `cookie`) descartado, e a lista crua continua em
  `error.body` para mapear erro por campo de formulário. `detail` como objeto
  aninhado é lido por `msg`/`message`/`detail`; corpo sem nada legível cai no
  `Erro <status>` de sempre.

### Documentação

- **`onUnauthorized` não faz requisição** (`docs/http.md`). O cliente
  **aguarda** o hook antes de lançar, então um `throw` lá dentro toma o lugar
  do 401 original — o caso real é `onUnauthorized` chamando um `logout()` que
  faz `POST /auth/logout` com o token que o backend já recusou, o logout volta
  422 e esse erro sobe no lugar do 401. O hook é local (limpar store, storage,
  cache); a chamada de rede pertence ao logout explícito do usuário.

## [0.45.0] — 2026-08-17

### Corrigido

- **`createApiClient` descartava o caminho do `baseURL`, e todo request virava 404.** A URL era montada com `new URL(path, baseURL)`. Pela spec de URL, um
  caminho iniciado por `/` é absoluto **contra a origem**, então o caminho que o
  `baseURL` carregava sumia: um cliente em `https://api.exemplo.com/api` pedindo
  `"/auth/login"` batia em `https://api.exemplo.com/auth/login`. Como serviço
  Tempest FastAPI é montado sob `root_path="/api"`, isso atinge todo app que
  aponta a env var para o prefixo — e o sintoma é o pior possível: 404 em toda
  chamada, com a config e os call sites parecendo corretos, e o único conserto
  sendo reescrever todo caminho sem a barra inicial.

  O caminho agora resolve contra o **caminho** do base, não contra a origem.
  `"/auth/login"` e `"auth/login"` chegam no mesmo lugar. Quem escrevia caminho
  relativo por causa do bug não quebra: continua resolvendo igual.

- **`baseURL` relativo (`"/api"`) lançava `Invalid base URL`.** É a forma certa
  atrás do proxy do dev server ou de um reverse proxy servindo app e API do mesmo
  host — e era o que a própria doc de auth mostrava no exemplo completo, que
  portanto não rodava. Agora resolve contra a origem atual; fora do browser
  (sem `location`) lança um `TypeError` nomeando a config a corrigir.

### Adicionado

- **`prefix` em `createApiClient` e `createTempestAuth`** — o segmento sob o qual
  o serviço está montado (`"/api"`), declarado uma vez no cliente em vez de
  repetido em todo call site. É a opção a preferir quando a env var é usada por
  mais coisa que o cliente HTTP (endpoint SSE, host de mídia): `VITE_API_URL`
  segue sendo a origem pura e só o cliente sabe do prefixo.

  Aplicado **no máximo uma vez** — um caminho que já abre com ele passa direto,
  então dá para migrar os call sites aos poucos, e os defaults
  `loginPath`/`refreshPath` do `createTempestAuth` (que já trazem `/api` escrito)
  continuam corretos sob um `prefix: "/api"`. A comparação é por segmento, então
  `/api-keys` não é confundido com caminho já prefixado.

- **`buildApiUrl(baseURL, path, { prefix, params })`** exportado — o mesmo join
  que o cliente usa, para montar URL fora dele: um `EventSource` de SSE, um
  `<img>`, um link. Sem isso, todo app que usa SSE reimplementa a concatenação e
  erra o prefixo de novo.

## [0.44.0] — 2026-08-16

### Adicionado

- **`BarList` — a distribuição ranqueada que o SDK mandava escrever à mão.**
  Rótulo, barra proporcional, valor e (opcional) a fatia do total. Existiam
  `Progress` (uma barra isolada) e `Sparkline` (série temporal) e nada para o
  gráfico mais comum de painel — no dashboard que motivou a issue o mesmo bloco
  aparecia quatro vezes, cada uma com seu CSS e seu `.sort()`. Sem recharts: é
  `div` com largura percentual, 762 B brotli na fatia importada.

  Largura e percentual são números **diferentes**, de propósito: a largura é
  relativa à **maior** linha (a maior barra preenche a trilha) e o percentual é a
  fatia do **total**. Escalar a largura pelo total deixa toda barra curta numa
  lista de muitos valores pequenos, ou seja, o gráfico para de ser legível
  exatamente quando tem mais linhas.

  É **lista, não figura**: `<ul>`/`<li>` com o valor escrito como texto e a barra
  `aria-hidden` atrás. E o rótulo nunca fica em cima da barra — texto sobre
  preenchimento tingido precisa ser reverificado contra aquele preenchimento, a
  rampa `--tempest-chart-*` é de marca (3:1) e reprova como texto, e o `axe` em
  jsdom não pega isso porque desliga `color-contrast` sem paint. O layout evita a
  classe inteira do problema.

  Cantos resolvidos: soma zero mostra `0%` (via `percentOf`) em vez de `NaN%`;
  valor negativo não desenha barra mas continua na lista com seu número, e fica
  fora do total para as fatias fecharem; `otherLabel` só agrega quando `max` cortou
  mais de uma linha. A aritmética sai exportada como `buildBarListRows`, para quem
  quer o mesmo cálculo com outro desenho.

- **`DataTable` ganhou modo servidor** — `totalItems`, `page`, `onPageChange`,
  `manualSort`, `onSortChange`, `manualSearch`, `onSearchChange` e `loading`. O
  componente era documentado como "Full, unfiltered dataset. Sorting/filtering/
  pagination happen client-side" e paginava sobre `sorted.length`, então na
  listagem paginada no servidor — o caso normal de admin — ele ficava inutilizável
  e o app montava `Table` + `Pagination` na mão, reimplementando cabeçalho
  ordenável, estado de página e empty state. As duas pontas já existiam
  (`usePaginatedQuery` e `Pagination`); faltava o meio.

  Passar `totalItems` troca o modo: `data` vira a página atual, a contagem de
  páginas vem desse número, e ordenação e busca passam a ser delegadas — as duas
  **implicitamente**, e isso não é conveniência. `searchable` filtra `data` em
  memória, e no modo servidor `data` é só a página atual: o usuário digita, some
  tudo que não está na página 3, e a tabela parece dizer "não existe". Ordenar
  cinco linhas alegando ter ordenado 23 é a mesma mentira. `manualSort` e
  `manualSearch` continuam disponíveis sozinhos, para quem tem a lista inteira mas
  ordena/filtra no backend.

  `loading` separa duas telas que costumam ser tratadas como uma: com linhas
  visíveis, esmaece e marca `aria-busy` mantendo as linhas antigas, então a
  paginação não salta sob o cursor; sem linhas ainda, desenha placeholders na
  altura real em vez do `emptyMessage`, porque "estou buscando" e "não há nada"
  são frases diferentes.

  Combinação incompleta (`totalItems` sem `page`, `page` sem `onPageChange`,
  ordenação delegada sem `onSortChange`) avisa no `console` em desenvolvimento:
  nenhuma delas é erro de tipo, e todas renderizam uma tela que parece funcionar.

  **Modo cliente intocado** — sem as props novas, markup e comportamento são
  exatamente os de antes, inclusive o clamp de página quando o dataset encolhe,
  que no modo servidor é desligado de propósito (a página pertence ao chamador, e
  um clamp contra um `totalItems` defasado o mandaria para uma página que ele não
  pediu, no meio do fetch).

- **`describeApiError` e `useDescribeApiError` — do erro tipado para a frase da
  tela.** O SDK dava `TempestApiError` e `isApiError` e nada que virasse a frase
  exibível, então todo app escrevia o mesmo funil e errava no mesmo ponto: a
  requisição que **não chegou** ao servidor tem `status === 0`, e sem tratamento
  ela vira "erro 0" na tela.

  A ordem é: requisição que não chegou (`status === 0`, ou erro qualquer com o
  browser se declarando offline) → `detail` do backend → `fallback` do chamador
  com `(HTTP <status>)` anexado. O `detail` sintético que `buildApiError` produz
  quando a resposta não tem corpo (`Erro <status>`) é reconhecido e perde para o
  `fallback`, porque "Erro 500" diz estritamente menos que "Não foi possível
  carregar os pedidos".

  As duas superfícies saíram porque resolvem **onde** o código roda, não gosto:
  `describeApiError` é pura e funciona em interceptor, logger e fora da árvore
  React; `useDescribeApiError` é o mesmo funil com a frase fixa resolvida pelo
  `I18nProvider` ativo — e chama a função pura, sem duplicar a lógica. Sem
  provider, ou com catálogo que não define `tempest.error.offline`, cai no default
  pt-BR em vez de estourar ou imprimir a chave crua (que é o que `t` devolve num
  miss). Para isso o i18n ganhou `useOptionalI18n`, que devolve `null` fora do
  provider em vez de lançar como `useI18n`.

- **`shouldRetryQuery`**, a política de retentativa que o `QueryProvider` agora
  usa por padrão, exportada para quem monta o próprio `QueryClient`.

- **`formatDateForInput` e `percentOf` — os dois utilitários que todo painel
  reescreve.** `formatDate` produz `dd/MM/yyyy`, que um `<input type="date">`
  rejeita: ele exige `yyyy-MM-dd`. O recorte que cada formulário reescreve é
  `toISOString().slice(0, 10)`, e ele **erra o dia** — `toISOString` converte pra
  UTC antes, então em UTC-3 qualquer horário depois das 21h reporta o dia
  seguinte, e o formulário abre na data errada só pra quem mexe à noite.
  `formatDateForInput` monta a data pelas partes locais, devolve `""` (que o
  input lê como "sem valor") para entrada inválida, e deixa passar intacta uma
  string que já é `yyyy-MM-dd` — desvio necessário, porque
  `new Date("2026-05-16")` é meia-noite **UTC** e devolver ao input o valor exato
  que o backend mandou o moveria um dia pra trás.

  `percentOf(part, total)` devolve `0` quando a base é zero, em vez do `NaN` que
  `(part / total) * 100` produz — `NaN%` num painel vazio é a forma mais comum de
  um dashboard anunciar que ainda não tem dado. Entrada não-finita também vira
  `0`. Não limita em 100, porque 150% de uma meta é dado real. Devolve **0–100**;
  `formatPercent` recebe fração, então o par é
  `formatPercent(percentOf(a, b) / 100)`.

- **`toCsv` e `downloadCsv` — exportação em CSV que sobrevive a dado real.** O
  SDK tinha `writeXlsx` e nada de CSV, então cada painel escrevia o arquivo por
  concatenação e errava sempre nos mesmos dois pontos: valor com o delimitador
  parte a linha, e valor com aspas quebra justamente a citação que deveria
  protegê-lo. Junto vinham a repetição do BOM (o Excel em pt-BR lê UTF-8 sem BOM
  como Latin-1 e transforma todo acento em mojibake) e mais um `<a download>` na
  mão, sendo que `shareOrDownloadBlob` já existe — e é por ele que `downloadCsv`
  entrega o arquivo, abrindo a folha nativa no celular.

  Escaping RFC 4180 completo: campo com delimitador, aspas ou quebra de linha é
  citado, aspas internas são duplicadas, e as linhas terminam em `\r\n`.
  `CsvOptions` cobre os dois desvios que o Excel pt-BR exige — `delimiter: ";"`
  (num locale de vírgula decimal, o CSV separado por vírgula abre em uma coluna
  só) e `bom` ligado por padrão.

  `CsvColumn<T>` ganhou acessor próprio (`csv?`) em vez de reaproveitar
  `DataTableColumn` inteira: `render` devolve `ReactNode`, que serializado vira
  `[object Object]` justamente na coluna com badge, link ou data formatada. Uma
  coluna sem `render` continua estruturalmente compatível. `0` e `false` são
  exportados (vazio é ausência, não falsidade), `Date` sai em ISO, e lista vazia
  gera o cabeçalho em vez de um arquivo de zero byte que parece erro.

- **`applyFilters` e `filtersToQueryParams` — a metade que faltava do modelo de
  filtro** (`tempest-react-sdk`, exportados junto do `FilterBar`). O modelo era
  completo em tudo menos **aplicar**: `operatorsFor`, `describeFilter`,
  `isComplete`, `filtersToSearchParams` e `filtersFromSearchParams` já existiam, e
  o docstring deste último até admitia o buraco ao falar em "rendering a filter
  the app cannot evaluate". Resultado prático: o `FilterBar` produzia `Filter[]` e
  cada app reescrevia o match dos onze operadores.

  `applyFilters(items, filters)` roda o conjunto em memória, combinando com **E**
  e ignorando filtro incompleto (formulário meio preenchido não esvazia a tabela
  embaixo dele). A comparação segue o tipo da **linha**, não o do filtro — que
  sempre chega como texto, vindo de input e de URL: número compara
  numericamente, data compara **por dia** (linha carimbada
  `2026-03-05T13:00:00Z` casa `eq 2026-03-05`), e o resto compara como texto com
  `numeric: true`. `between` é inclusivo nas duas pontas e **normaliza** o par
  invertido, porque quem escolheu a data final primeiro quis o intervalo, não uma
  lista vazia.

  `filtersToQueryParams(filters)` é a mesma coisa do lado servidor, encodada no
  dialeto que o `tempest-fastapi-sdk` já lê — o sufixo `<coluna>__<op>` de
  `build_filter_condition` (`tempest_fastapi_sdk/db/expressions.py`): `ne` →
  `__ne`, `contains` → `__icontains`, `between` → `__between` repetido, `in` →
  `__in` por valor, `empty`/`notEmpty` → `__isnull=true`/`=false`. Devolve
  `URLSearchParams` e **não** `Record<string, string>`, porque `between` carrega
  um par e `in` carrega uma lista: um objeto guardaria só o último valor e
  estreitaria o filtro em silêncio.

  Duas divergências entre os dois modos são deliberadas e estão documentadas:
  `ne` casa linha sem valor no cliente (no SQL, `coluna <> 'x'` com `NULL` derruba
  a linha) e `empty` casa texto em branco no cliente (o `__isnull` do servidor só
  casa `NULL`). `eq` ficou **sensível a maiúscula** justamente para não discordar
  do `WHERE coluna = valor` — o operador insensível é o `contains`, que já é o
  default de campo de texto. Também há um caso especial: a coluna `name`, que o
  backend trata como `ILIKE %valor%` quando vem sem sufixo, recebe `name__iexact`
  no `eq`, senão o chip diria "é" e a query perguntaria "contém".

- **`createSfxPool` e `useSfxPool`** no módulo `audio` — pool de elementos
  `<audio>` preallocados para efeitos sonoros curtos. `new Audio(src)` a cada
  disparo aloca um elemento e re-entra na pilha de rede por um arquivo que o
  navegador já tem, o que é a forma errada para um som que toca dezenas de
  vezes por minuto. O módulo tinha `createAudioPlayer` (um clipe atual, com
  loop e roteamento de saída — o caso de música de fundo) e nada para o caso
  oposto: muitas fontes, todas curtas, dispara-e-esquece.

  `voices` decide entre reiniciar o clipe (default `1`, o que um blip de menu
  quer) e deixá-lo se sobrepor. `setVolume` reescala o que já está soando
  **pelo ganho de cada clipe**, então um som iniciado a meio volume não é
  puxado para o master. `useSfxPool` troca o volume no pool existente em vez de
  recriá-lo — recriar jogaria fora todo elemento já baixado, exatamente o custo
  que o pool evita.

- **`lazyWithRetry` ganhou `.preload()`** (e o tipo `PreloadableLazy`). Chamar
  no momento em que a rota fica provável — hover do link, abertura do menu,
  fim do passo anterior — aquece o chunk antes do usuário decidir, e o
  `Suspense` fallback não aparece. O trabalho é compartilhado com o caminho de
  render: quem disparar primeiro faz o único fetch e o outro espera a mesma
  promise, então chamar repetido é seguro.

  A promise devolvida rejeita quando todos os retries falharam, mas a rejeição
  já é tratada internamente — um preload especulativo que ninguém aguarda não
  vira `unhandledrejection`. O mesmo `catch` limpa o memo, então um componente
  que falhou não fica envenenado: uma tentativa posterior, depois que o error
  boundary resetar, busca de novo. Mudança aditiva, sem quebra.

- **`useLatestRef(value)`** — ref estável cujo `current` é sempre o último valor
  recebido. É a saída para ler state fresco dentro de algo que não pode ser
  recriado quando esse state muda: um interval, uma subscription, um listener
  registrado uma vez no mount. Listar o valor nas dependências desmonta e
  remonta o effect; omitir congela o valor do render que criou o closure. A
  escrita acontece **durante o render**, pelo mesmo motivo já documentado no
  `useStableCallback` — um effect abriria uma janela de obsolescência de um
  commit.

- **`useCountdown(durationMs, startedAt, { tickMs })`** — tempo restante de uma
  janela, em ms, travado em `0`. Escrito em cima de um **timestamp** em vez de
  um contador que decrementa: o restante é recalculado de `Date.now()` a cada
  tick, então aba throttlada, frame lento ou `setInterval` que derrapa não fazem
  a contagem discordar do relógio, e remontar retoma no valor correto. O
  interval para ao chegar em zero, em vez de continuar rodando atrás do clamp.

- **`useTypewriter(text, speedMs)`** — revela uma string letra a letra,
  devolvendo `{ displayedText, isComplete, skip }`. Trocar `text` reinicia a
  revelação, e o reset acontece durante o render, então a string nova não pisca
  inteira por um frame antes da animação assumir. `speedMs <= 0` renderiza tudo
  de uma vez, que é a forma sem ramo condicional de honrar
  `prefers-reduced-motion`.

- **`compressedStorage`, `compressedStorageCodec`, `compressToString` e
  `decompressFromString`** — `localStorage` gzipado, sobre o `fflate` que o SDK
  já traz. `localStorage` dá ~5 MB por origem e cobra dois bytes por caractere;
  um app offline-first que guarda estado de verdade bate nesse teto e descobre
  pelo `QuotaExceededError` no meio de uma escrita.

  O formato é **autodescritivo**: todo valor gravado leva o prefixo `~tgz1:`, e
  uma leitura sem o marcador cai no `JSON.parse` normal. Ligar compressão numa
  chave que já existe portanto não exige migração nem órfã os dados já
  gravados. O mesmo caminho cobre a escrita degradada — se a compressão falhar,
  o valor vai como JSON puro em vez de ser descartado.

  Mora em `src/utils/compressed-storage.ts`, não dentro de `storage.ts`, para
  que importar o wrapper tipado simples continue sem arrastar `fflate`.

  Não há um `useCompressedStorage`: `useLocalStorage` já aceita
  `serialize`/`deserialize`, então `compressedStorageCodec` entra direto e um
  hook novo seria só um wrapper repassando argumentos.

### Alterado

- **Budget de `size-limit` do `DataTable` subiu de 5,2 KB para 5,6 KB** — o modo
  servidor custou 192 B brotli na fatia importada. Fatias novas entraram no
  arquivo: `BarList` (1,2 KB) e "admin plumbing" (`applyFilters`,
  `filtersToQueryParams`, `toCsv`, `downloadCsv`, `describeApiError`, 3 KB).

- **`QueryProvider` parou de retentar 4xx.** O default era `retry: 1` chapado, e
  ele replicava um 403 numa listagem admin-only e um 404 de registro apagado — o
  servidor recusou de propósito nos dois casos, então a segunda tentativa devolve
  a mesma resposta, dobra o log de rede e segura o spinner por mais um round
  trip.

  O novo default retenta uma vez só o que pode mudar sozinho: falha de rede
  (`status === 0`), `5xx`, `408`, `429` — que é uma recusa cujo significado
  literal é "mais tarde" — e erro de formato desconhecido, que pode ser falha de
  transporte. Todo o resto do 4xx falha de primeira.

  **Migração:** quem dependia de retry em 4xx (fluxo de refresh de token feito na
  mão, por exemplo) restaura o comportamento antigo com
  `<QueryProvider defaultOptions={{ queries: { retry: 1 } }}>`. Um `client`
  próprio nunca foi afetado — ele já ignora os defaults do SDK.

### Corrigido

- **`tempestPwaManifest()` ignorava o `base` do Vite em `appShell` e
  `additionalUrls`.** Só os arquivos emitidos pelo bundle passavam por
  `joinBase`; o app shell (default `/index.html`) e as URLs extras entravam
  literais. Em qualquer app com `base` diferente de `/` — todo deploy em
  GitHub Pages, para começar — o `precache-manifest.json` saía com o shell
  apontando para fora da base. O worker instala, tenta cachear `/index.html`
  onde só existe `/meu-app/index.html`, e o `navigateFallback` nunca resolve:
  o app não abre offline, sem erro visível no build.

  Agora as duas opções recebem o mesmo prefixo dos assets. A aplicação é
  **idempotente**: uma URL que já começa com o `base` é devolvida intacta, para
  que configs escritas contornando o bug — soletrando o prefixo à mão — sigam
  produzindo exatamente o mesmo manifest em vez de ganharem `/app/app/…`.

- **`tempestPwaDevSw()` só casava o caminho sem `base`.** O middleware comparava
  `req.url` com `swUrl`/`manifestUrl` por igualdade exata, então um projeto
  servido de um subpath pedia `/meu-app/sw.js` e caía no passthrough — sem
  service worker em dev, que é justamente o buraco que o plugin existe para
  tapar. O match agora aceita tanto o caminho puro quanto o prefixado com o
  `base` resolvido.

- **Documentado o `installPrecache` sob subpath.** O plugin de build enxerga o
  `base`, mas o worker não: `manifestUrl` e `navigateFallback` continuam sendo
  responsabilidade de quem escreve o `sw.ts`. As páginas de PWA (PT + EN) agora
  trazem o aviso e o exemplo.

## [0.43.0] — 2026-08-16

### Alterado

- **`react-router` virou peer dependency (`^7 || ^8`), em vez de dependência
  direta fixada em `^8.3.0`.** É a única exceção à regra "só `react` e
  `react-dom` são peers", e a razão é a mesma que vale para o próprio React:
  `react-router` guarda contexto. Como dependência direta, um app que já tivesse
  `react-router` numa versão fora do range do SDK ganhava uma **cópia aninhada**
  em `tempest-react-sdk/node_modules` — um `<Router>` diferente do que o app
  renderiza. Aí todo hook do SDK que alcança esse contexto estoura com

  ```text
  useNavigate() may be used only in the context of a <Router> component.
  ```

  Isso não é regressão de bundle size, é crash de runtime — e o próprio
  `tempest doctor` já listava `react-router` entre as libs cujas cópias
  duplicadas ele acusa (`STATEFUL_DEPS`), enquanto o `package.json` continuava
  criando exatamente essa duplicação. Os outros direct deps (`zod`, `dexie`,
  `lucide-react`, …) não têm o problema: duas cópias custam bytes, não correção.

  O range abriu para `^7 || ^8` porque a superfície que o SDK usa e re-exporta é
  idêntica nos dois majors — `BrowserRouter`/`HashRouter`/`MemoryRouter`,
  `Routes`/`Route`, `Navigate`, os hooks, `redirect`, `useRouteError` — e nenhum
  dos dois usa `react-router-dom` (os bindings de DOM vêm no próprio
  `react-router` desde a v7). Validado rodando `npm run typecheck` e a suíte de
  `src/router` contra `react-router@7.18.2` e `@8.3.0`: 12 testes verdes e
  typecheck limpo nas duas.

  **Migração:** apps que instalam via `npm` (v7+) não precisam fazer nada — o npm
  instala peers automaticamente. Em `pnpm` com `strict-peer-dependencies`, ou em
  qualquer setup que não auto-instale peers, adicione ao seu `package.json`:

  ```bash
  npm install react-router
  ```

  Apps que já dependiam de `react-router` diretamente passam a ter **uma** cópia
  em vez de duas, sem mudar nenhum import.

### Corrigido

- **Doc drift no `react-router` e no `lucide-react`.** O README anunciava
  `react-router` (`^7`) e `lucide-react` (`>=0.400`) enquanto o `package.json`
  fixava `^8.3.0` e `^1.31.0`. As tabelas de dependência do README e de
  `docs/architecture` foram reconciliadas com o manifesto.
- **Docstrings do módulo `router` divergentes entre si.** `src/router/index.ts`
  dizia "v8, declarative mode" e `AppRouter` dizia "v7, declarative mode", na
  mesma release. Ambas agora declaram `^7 || ^8` e registram por que o pacote é
  peer.
- **Duas âncoras mortas em `docs/http.md` / `docs/http.en.md`.** Os links para o
  helper `retry` usavam `#retry--backoff-exponencial` (hífen duplo) enquanto o
  slug real é `#retry-backoff-exponencial`. O `mkdocs build --strict` **não**
  pega isso: âncora inexistente sai como `INFO`, e `--strict` só promove
  `WARNING` a erro. Corrigidos, e agora cobertos por
  `test/docs-anchors.test.ts` — que valida as 163 âncoras internas das duas
  línguas, portando o `slugify` do `toc` do Python-Markdown e espelhando a
  reescrita de link do `mkdocs-static-i18n` (uma página `.en.md` que linka
  `theme.md` cai no mirror EN, não na página PT).
- **`template/package.json` fixava `tempest-react-sdk: ^0.27.0`**, 15 minors
  atrás. O valor nunca chegava ao app gerado — `create-tempest-app` carimba a
  versão viva por cima em todos os caminhos de escrita — então era só um número
  morto que envelhecia e enganava quem lia o arquivo. A chave saiu, o porquê
  ficou registrado no docstring de `readSdkVersion`, e
  `test/scaffold-template.test.ts` agora trava o contrato dos dois consumidores
  internos: `template/` e `examples/gallery/` precisam declarar **todo** peer
  obrigatório do SDK, e o template não pode voltar a fixar o SDK. É o guard que
  teria apontado os três lugares que a mudança de peer do `react-router` exigiu.

## [0.42.1] — 2026-08-14

### Corrigido

- **`vision`: um buffer de pré-processamento que o consumidor transferiu agora é
  substituído, em vez de reescrito.** `LetterboxPipeline` e `ResizePipeline`
  guardam um `Float32Array` e reentregam o mesmo a cada `run()` — é isso que as
  torna livres de alocação por frame. Mas com `ort.env.wasm.proxy = true` (ONNX
  Runtime num Web Worker, a única forma de tirar a inferência da main thread) o
  ORT posta os tensores de entrada com os `ArrayBuffer`s na _transfer list_, o que
  **destaca** o buffer deste lado.

  Um `Float32Array` destacado tem `length === 0` em silêncio: as escritas não vão
  a lugar nenhum e o `InferenceSession.run` seguinte rejeita com

  ```text
  Tensor's size(1228800) does not match data length(0).
  ```

  a cada **duas** chamadas — o buffer destacado lança, o lançamento deixa o claim
  pendente, e a chamada seguinte aloca um array novo e passa. Medido no Chromium
  contra um detector YOLO 640×640: run 1 ok (195 ms), run 2 rejeitada, run 3 ok
  (206 ms). O classificador quebrava igual, com `Tensor's size(150528)`.

  Na prática isso deixava `env.wasm.proxy` inutilizável com `Detector`,
  `Classifier`, `Segmenter` e `DetectClassify` — e é a flag que decide se a
  inferência trava a interface ou não: medido num desktop de 32 núcleos, um
  `warmup()` de detector + classificador congelou a página por **805 ms** na main
  thread, contra **18 ms** de pior frame pelo worker.

  As duas pipelines passam a compartilhar um detentor de buffer que trata um
  `length` que não bate mais com o alvo como gasto e aloca um substituto. Custo de
  um transfer: **uma** alocação, em vez de uma falha a cada duas inferências. Para
  quem copia o tensor em vez de transferir, o reuso continua idêntico, e a forma
  pública não muda — `run()` segue reportando `reused: true` quando os dados são o
  buffer da própria pipeline. Vision re-vendorada do
  `@mauriciobenjamin700/ort-vision-sdk-web@0.7.1`.

  Ver `docs/vision.md` → "Saindo da main thread (`env.wasm.proxy`)" para como
  ligar (a flag tem que ser setada **antes** da primeira sessão; depois disso o
  ORT ignora em silêncio).

- **Uma sessão morta deixava de ser encerrada quando o `refresh()` dava certo mas
  a requisição repetida voltava 401.** O `createApiClient` só chamava
  `onUnauthorized` quando o próprio `refresh()` rejeitava; se ele resolvia e o
  backend recusava o token novo assim mesmo, o cliente lançava o erro e ia
  embora — sem limpar a sessão.

  O resultado é o pior tipo de estado inconsistente: o store continua dizendo
  `isAuthenticated: true` enquanto **toda** requisição dá 401, nenhum
  `<AuthGuard>` ou `<RouteGuard>` reage, e o usuário fica num erro genérico sem
  caminho de volta pro login. Acontece sempre que o refresh token é revogado do
  lado do servidor, uma permissão é retirada, ou duas abas correm pelo refresh.

  A documentação **já descrevia o comportamento correto** desde sempre
  (`docs/http.md`: "se o `refresh()` rodar mas o retry ainda devolver 401, o
  cliente desiste, chama `onUnauthorized` e lança") — era o código que não
  cumpria. Dos três caminhos de 401, dois tinham teste e justamente esse não.

### Adicionado

- **`retry` no `createApiClient`** — retentativa com backoff exponencial dentro
  do próprio cliente, em vez de só no helper `retry()` avulso.

  **Vem desligada**, então nada muda para quem não pedir. Ligada com `true`, a
  política embutida é conservadora de propósito: só `GET`/`HEAD`/`OPTIONS`, e só
  falha de rede, `408`, `425`, `429` ou `5xx`. **Escrita nunca repete sozinha** —
  um `POST` repetido cobra duas vezes, e `PUT`/`DELETE` ficam de fora também
  porque um backend que registra ou fatura por chamada continua vendo duas.
  Repetir `400` ou `403` não conserta payload nem permissão: só gasta o tempo do
  usuário pra mostrar o mesmo erro.

  Um `shouldRetry` próprio substitui a política inteira, checagem de método
  incluída — é o escape para repetir uma escrita que você tornou idempotente com
  `generateIdempotencyKey`. A retentativa envolve a requisição inteira, refresh
  incluído, e cada tentativa carrega o seu próprio `X-Request-ID`.

- **`redirectTo` e `retry` no `createTempestAuth`.** O `retry` é repassado ao
  cliente; o `redirectTo` navega via `window.location.assign` depois de limpar a
  sessão.

  A documentação recomenda **não** usar o `redirectTo`: limpar o store já basta
  para um `<RouteGuard>` navegar, mantendo a SPA viva e o histórico do router
  intacto. Ele existe para o caso em que a expiração acontece fora de qualquer
  subárvore guardada. Não dispara num `logout()` explícito, porque ali quem
  chamou normalmente já navega e duas navegações competindo é pior que nenhuma.

- **Ponte de Material Symbols → lucide, para backend que grava `icon_code`**
  (`fromMaterialSymbol`, `materialToLucide`, `MATERIAL_SYMBOL_FALLBACK` em
  `tempest-react-sdk/icons`). Todo backend Python nosso guarda ícone de categoria
  como Material Symbol (`build`, `format_paint`, `electrical_services`) — o
  vocabulário que o Flutter/Android e os seeds administrativos já falam. O SDK
  fala lucide em kebab-case, e as duas listas não se encontram.

  O pior caso não é a tela vazia: treze códigos colidem por acidente
  (`settings`, `code`, `key`, `lock`, `shield`, `tv`, entre outros) e desenham o
  ícone certo em ~10% das linhas, o que faz o bug parecer "só alguns ícones
  sumiram". É por isso que as colisões **estão** na tabela, mapeadas para si
  mesmas — deixá-las de fora mandaria justamente os códigos que funcionavam para
  o fallback, e a ponte seria uma regressão.

  `fromMaterialSymbol` nunca devolve `undefined`: código desconhecido cai em
  `circle-question-mark`, ou no que o segundo argumento disser. **A tabela é uma
  semente de 22 pares, não o vocabulário inteiro** — Material Symbols tem ~3600
  nomes, e ela cresce sob demanda com cada par escrito à mão. Mapa gerado por
  heurística de nome erra feio, a começar por `build`, que em Material Symbols é
  uma chave inglesa e não tem nada a ver com construção.

  As aproximações estão documentadas porque não são 1:1: `plumbing` →
  `shower-head` (lucide não tem cano), `build`/`handyman`/`hardware` → `wrench`,
  `pedal_bike`/`two_wheeler`/`delivery_dining` → `bike`.

  Módulo próprio dentro de `/icons`, importado só por quem chama — nada no
  `Icon.tsx` o toca, então quem não grava Material Symbols não paga os bytes. Um
  teste trava a **imagem inteira** da tabela contra `iconNames`: toda entrada
  precisa apontar para slug existente **e canônico**, então um bump de lucide que
  renomeie um alvo reprova a suíte em vez de chegar no grid de alguém.

  O fallback é `circle-question-mark`, e não o `circle-help` que a issue propôs —
  no lucide 1.31 `circle-help` é alias depreciado, e a ponte não deve emitir um
  nome que o lucide já renomeou.

  **A saída mais limpa continua sendo o backend gravar slug lucide direto**; isto
  atende quem não pode mexer no seed, tem app Flutter no mesmo banco, ou herdou
  os dados.

## [0.42.0] — 2026-08-09

- **Guard de CI: as tabelas de ícone precisam bater com o `lucide-react`
  instalado.** O passo roda `npm run gen:icons` e reprova se `git diff` sair
  não-vazio. Era o defeito que a #135 documentou: o `package.json` declarava
  `^1.26.0`, o instalado já era 1.30, e as tabelas geradas na 1.26 nunca tinham
  sido regeneradas — um clone limpo saía com 29 arquivos modificados só de rodar
  o script. O skew não aparece no repositório; aparece no build de **quem
  consome**, como `X is not exported by lucide-react` apontando pra dentro do
  SDK.

  O guard só é possível porque o `scripts/gen-icons.mjs` passou a formatar cada
  módulo com o prettier do repositório antes de escrever. Antes, a saída crua
  deixava `git diff` sujo em toda execução — o guard seria ruído, não sinal, e a
  primeira regeneração desta release gastou 2396 linhas de diff falso para
  provar isso.

- **Guard de paridade entre classes irmãs** (`test/sibling-parity.test.ts`): um
  membro público presente em todos os irmãos **menos um** reprova a suíte. É a
  falha que a #125 documentou — o `warmup()` entrou em três das quatro tarefas
  de visão e levou duas releases e um app real batendo no teto de memória para
  alguém notar, enquanto a documentação afirmava o tempo todo que as quatro
  tinham. Rodado contra a árvore da v0.40.0, o guard acusa exatamente
  `warmup — missing from Classifier`.

  Cobre **apenas as tarefas de visão**, e a medição é o motivo: os adapters de
  telemetria e de feature flags são factories tipadas por uma interface comum
  (`TelemetryAdapter`, `FeatureFlagsAdapter`), então um membro faltando ali já é
  erro de compilação — um segundo guard seria redundante. As tarefas de visão
  são o caso sem contrato: estendem `VisionTask`, que só carrega a sessão, e
  nada força a simetria.

  Assimetria deliberada é declarada com o motivo escrito — hoje uma só, o
  `numClasses` que o `DetectClassify` não tem porque carrega dois espaços de
  rótulo sem relação. Uma declaração que deixa de ser necessária **também**
  reprova, para a lista não virar ficção.

- **Guard de superfície pública** (`test/public-surface.test.ts`): todo export de
  runtime, em cada um dos 11 entrypoints, precisa aparecer na documentação. A
  regra que ele fixa é a que motivou a limpeza — **se é exportado, é
  documentado** — e a correção para uma falha é uma decisão, não um remendo:
  documentar, se for API; ou tirar do barrel, se for internal.

  Hoje o número de exports não documentados é **zero**, nos 11 entrypoints.

### Alterado

- **`lucide-react` `^1.26.0` → `^1.31.0`, e o registro de ícones regenerado: 1997
  → 2024 slugs endereçáveis** (1767 canônicos + 257 aliases depreciados). Vinte e
  sete ícones novos entram — `broom`, `mosque`, `shield-lock`, `user-shield`, a
  família `face-*`, a família `layer(s)-arrow-*`, entre outros.

  **Nenhum slug parou de resolver.** Nove nomes que eram canônicos viraram alias
  no lucide (`angry` → `face-angry`, `smile` → `face-slightly-smiling`, `history`
  → `rotate-ccw-clock`, `podcast` → `mic-signal`, e mais cinco), e o SDK carrega
  exatamente esse mapa: `<Icon name="history" />` continua renderizando, agora
  pelo canônico novo. É por isso que a mudança não é breaking — a promessa do
  módulo sempre foi "slug gravado no banco anos atrás continua desenhando".

- **O suporte a Node 20 acabou; o mínimo agora é 22.12.** O Node 20 chegou ao
  fim da vida em **30/04/2026** e o SDK continuava testando nele e prometendo
  suporte a ele no `engines`. A matriz do CI passa a ser `["22", "24"]` — o LTS
  ativo e o próximo, em vez do morto e do atual — e o `tempest doctor` cobra
  `>= 22.12`, citando a data do EOL quando reprova.

  **Quem ainda roda Node 20 precisa subir de runtime para instalar esta
  versão.** Os quatro outros workflows do repositório já fixavam Node 22, então
  isso não muda como o pacote é publicado.

- **`jsdom` 29 → 30**, que era o que o Node 20 bloqueava: ele exige
  `^22.22.2 || ^24.15.0 || >=26`. Ambiente de teste apenas — nada do que é
  publicado muda.

  Uma asserção precisou mudar junto, e a diferença é uma **melhoria** do jsdom:
  ele passou a resolver unidades de viewport, então `getComputedStyle` devolve
  `384px` para um `max-height: 50vh` no viewport padrão de 768px, em vez de
  repetir a string. O teste do `ScrollArea` agora afere o estilo **inline**, que
  é o que o componente de fato promete — resolver a unidade é trabalho do motor.

- **O guard de documentação passou a compilar todo exemplo com `import`, não só
  os que importam do SDK** — de 442 para 480 blocos. Os 38 novos são programas
  completos que só não citavam `tempest-react-sdk`: um `vite.config.ts` de
  exemplo, um setup de teste, um componente que usa apenas React. Ninguém
  verificava se ainda compilavam, e é justamente o tipo de página que envelhece
  calada quando a assinatura de um plugin muda.

  Nenhum defeito novo apareceu — os 38 já estavam corretos. O valor é a
  regressão que deixa de passar: um símbolo inexistente num `import { … } from
"vite"` agora reprova a suíte (verificado por mutação).

  Fragmento puro (169 blocos) e declaração solta (74) seguem de fora, de
  propósito: compilar um trecho de três linhas no meio da prosa só reportaria os
  nomes que a página estabeleceu ao redor — ruído vestido de achado. O critério
  agora é o `import`, que é o que separa um programa de um excerto.

### Removido

- **32 internals deixaram de ser exportados.** Os barrels usam `export *`, então
  tudo que um módulo expõe ao vizinho virava API pública do pacote — e metade
  disso ninguém escolheu publicar. Renomear `groupMessages` (um helper do
  `Chat`) ou `tokenize` (do `CodeBlock`) era, tecnicamente, uma quebra de
  contrato.

  Saíram do barrel, continuando importáveis **dentro** do `src/` pelo caminho
  relativo:

  - **Componentes**: `groupMessages`, `chatStrings`, `dayLabel`, `timeLabel`,
    `typingLabel`, `tokenize`, `tokenizeLines`, `safeLinkUrl`, `parseMarkdown`,
    `applyTransferMove`, `splitTransferSides`, `selectMode`
  - **Captura/áudio**: `classifyMediaError`, `missingCaptureApiError`,
    `pickRecordingMimeType`, `VIDEO_MIME_CANDIDATES`
  - **Geo**: `durationFactor`, `MERCATOR_MAX_LATITUDE`
  - **HTTP/auth/tema/i18n**: `buildApiError`, `TUS_VERSION`, `THEME_STYLE_ID`,
    `resolveLanguage`
  - **Subpaths**: `MapMarkers`, `interpolatePalette` (`/br`),
    `CHART_COLOR_TOKEN_COUNT` (`/charts`), `resetImageTypeSupportCache`
    (`/imaging`), `MANIFEST_FILENAME`, `SUPPORTED_COMPACT_SCHEMA`,
    `SUPPORTED_MANIFEST_SCHEMA` (`/tabular`), `TEMPEST_ICONS_ID`,
    `buildIconsModule`, `scanIconSlugs` (`/vite`)

  **Os `DEFAULT_*` de opções públicas ficaram**, ao contrário do que a primeira
  versão desta mudança fez. O `examples/gallery` quebrou no CI ao perder
  `DEFAULT_CHUNK_SIZE`, que ele usa para **exibir** o padrão de `chunkSize` na
  tabela de props — evidência de que o default de uma opção documentada é
  informação que o app consome, não detalhe de implementação. Voltaram por esse
  critério, agora documentados: `DEFAULT_CHUNK_SIZE`, os seis do `/imaging`, os
  três do geo, `DEFAULT_PUB_KEY_CRED_PARAMS`, `ALL_BARCODE_FORMATS`,
  `DEFAULT_BARCODE_FORMATS` e `DEFAULT_MODEL_CACHE`.

  **Não há substituto público para os que saíram** — é o ponto. Se você importava
  algum, abra uma issue dizendo para quê: ou vira API de verdade, com
  documentação, ou o seu caso tem uma resposta melhor.

### Documentação

- **A mediana de shard de ícone em `docs/icons.md` estava errada por um fator de
  dois.** A página afirmava `~2,4 KB brotli`; medindo os 25 shards com o mesmo
  método que produziu o número vizinho do maior shard (`size-limit`, com as
  dependências dentro), a mediana é **~5,1 KB**. O número grande estava certo —
  só a mediana vinha de outra medição. Corrigido nas duas línguas, junto com o
  custo da lista completa de slugs (`~6` → `~7 KB`), que cresceu com o bump.

- **Lista de slugs de ícone publicada com a doc** — `docs/assets/icon-slugs.txt`
  (os 1749 canônicos) e `docs/assets/icon-slugs.csv` (os 1997, com `status` e o
  canônico correspondente), emitidos pelo `scripts/gen-icons.mjs` no mesmo passo
  que gera as tabelas. Serve quem grava o slug fora do app — seed de categoria,
  admin, validação de backend — e que não tem como importar `iconNames`. Um
  teste lê os dois de volta contra as tabelas, então um bump de lucide que
  regenere uma coisa e não a outra falha em vez de publicar uma referência que
  rejeita ícone válido.

- **Onze exports que sobreviveram ao corte agora estão documentados**, porque
  formam par ou família com API que já era pública: `boundsCenter`,
  `expandBounds`, `unprojectMercator`, `EARTH_RADIUS_KM` e `toRadians` (geo),
  `relativeLuminance`, `readableForeground` e `rgbToHex` (tema),
  `isMediaCaptureSupported` (captura), `CompactFormatError` e
  `configuredOrtAssetPath` (tabular). Com os catorze `DEFAULT_*` que voltaram
  ao barrel (ver **Removido**), são vinte e cinco no total.

## [0.41.0] — 2026-08-08

### Adicionado

- **`Classifier.warmup(runs = 1)`** — a quarta tarefa de visão finalmente tem o
  aquecimento que as outras três ganharam na 0.39.0. O custo que ele desloca é o
  mesmo (WebGPU compilando shaders, o backend WASM materializando arenas), e ele
  pesa mais aqui: num app que detecta e depois classifica com **dois modelos
  separados**, dava pra aquecer o detector e não o classificador — deixando a
  primeira inferência inevitável exatamente no instante antes de a resposta
  aparecer na tela.

  ```tsx
  await Promise.all([detector.warmup(), classifier.warmup()]);
  ```

- **`ResizePipeline` e `resizeToTensorData`, exportados do `/vision`** (mais
  `writePlanarFloat32`, o laço planar que as duas pipelines compartilham). É a
  contraparte do `LetterboxPipeline` para classificação: estica direto até a
  entrada do modelo, sem padding e sem escala pra inverter depois, já
  normalizando com `mean`/`std` na mesma passada.

### Alterado

- **O pré-processamento do `Classifier` não aloca mais por frame.** Era a única
  tarefa ainda na rota composta (`resize` → `normalize` → `toCHW`), que aloca um
  `RGBImage` e dois `Float32Array` e varre cada um de ponta a ponta: ~1,4 MB de
  lixo novo por `predict()` a 224×224, gerado justamente quando um celular perto
  do teto de memória do ORT menos aguenta. Agora passa pela `ResizePipeline` —
  um `drawImage` e um laço escrevendo float32 planar num buffer reusado entre
  chamadas.

  **A saída é bit-idêntica** à do caminho anterior, verificada valor a valor
  contra `normalize` → `toCHW` (incluindo a configuração `mean=[0,0,0]`,
  `std=[1,1,1]` de um export `-cls` do Ultralytics, em que a rota antiga varria
  o buffer inteiro e alocava outro para não mudar nenhum valor).

- **`src/vision/` re-vendorizado de `ort-vision-sdk-web@0.7.0`** (era `0.6.1`),
  que é onde as duas mudanças acima foram implementadas — o subpath aqui é uma
  cópia gerada, não um fork editável.

## [0.40.0] — 2026-08-08

### Adicionado

- **Guard de documentação: todo exemplo das docs é compilado contra o SDK de
  verdade** (`test/docs-guard.test.ts`, na suíte que gateia o CI). Os 432 blocos
  ` ```tsx `/` ```ts ` que importam de `tempest-react-sdk` são entregues ao
  compilador com os subpaths apontando para `src/`, e o teste falha em import de
  símbolo inexistente, prop que o componente não aceita e chave de options que
  não existe — a classe de defeito que o `mkdocs build` não enxerga. Junto vão
  as checagens estruturais: toda página existe nos dois idiomas e é alcançável
  pelo `nav`.

  Fragmento deliberado continua passando: um bloco que importa de `@/lib/api` ou
  usa uma variável do app do leitor levanta "cannot find module"/"cannot find
  name", e esses códigos são ignorados com o motivo escrito no arquivo.

### Corrigido

- **Quinze exemplos da documentação estavam quebrados** — todos encontrados pelo
  guard acima na primeira execução, e todos do tipo que só falha na mão de quem
  copia:

  - `docs/hooks.md` importava `UserCard` de `tempest-react-sdk`, que o SDK nunca
    exportou, e usava `useClientFilter` sobre `string[]` quando o hook exige
    objetos.
  - `docs/integration-fastapi.md` passava `<AuthGuard store={…}>` (a prop é
    `isAuthenticated`) e `createLogger({ name })` (é `namespace`).
  - `docs/cookbook.md` chamava `api.post("/auth/login", { email, password })`,
    onde o segundo argumento é `RequestOptions` — o request sairia **sem corpo**.
    O correto é `{ body: { email, password } }`.
  - `docs/testing.md` usava `createApiClient({ baseUrl })` em vez de `baseURL`.
  - `docs/tabular.md` chamava `installPrecache([...urls])`, que recebe
    `InstallPrecacheOptions` e lê o manifest — a receita virou
    `tempestPwaManifest({ additionalUrls })` no `vite.config.ts`.
  - Mais oito ajustes menores de tipo em `auth`, `push`, `resumable-upload`,
    `share`, `utilities`, `passkeys` e `forms-br`.

- **`CPFInput`/`CNPJInput`/`CEPInput`/`PhoneInput` agora type-checkam dentro de
  `<FormField>`.** `value` e `onChange` eram obrigatórios, mas o uso primário —
  e documentado — é dentro do `FormField`, que injeta os dois via
  `cloneElement`: `<FormField name="cpf"><CPFInput /></FormField>` funcionava em
  runtime e falhava no compilador. Passaram a ser opcionais; quem já passava os
  dois não muda nada.

- **`zodResolver` encaixa em `useForm` sem cast.** O retorno era um tipo
  `Resolver` local, estruturalmente parecido com o do `react-hook-form` e
  rejeitado exatamente onde um resolver é usado — tanto que o próprio
  `useZodForm` precisava de um `as unknown as` para passar. Agora o retorno é o
  `Resolver` do react-hook-form.

- **`writeXlsx` e `base64UrlToBytes` devolvem `Uint8Array<ArrayBuffer>`.** Com o
  `Uint8Array` genérico default, `new Blob([writeXlsx(...)])` não compila:
  `BlobPart` recusa `ArrayBufferLike` porque ele também admite
  `SharedArrayBuffer`. `urlBase64ToUint8Array` já fazia certo; as duas ficaram
  iguais a ela.

### Alterado

- **Documentação: 59 exports públicos que nenhuma página citava agora estão
  documentados.** Entre eles os primitivos de gravação sem React
  (`createAudioRecorder`, `isAudioRecordingSupported`, `pickAudioMimeType`,
  `AUDIO_MIME_CANDIDATES`, `encodeWav`), as chaves de cache do data provider
  (`listQueryKey`/`oneQueryKey`), os type guards de paginação
  (`isOffsetPage`/`isCursorPage`/`emptyOffsetPage`), as conversões de cor
  (`hexToOklch`/`oklchToHex`/`hexToRgb`/`hexToRgbaString`), `BREAKPOINTS`,
  `useAccessControl`, os re-exports do react-hook-form (`useFieldArray`,
  `useFormContext`, `useWatch`, `useFormState`), o grupo fiscal BR
  (`chaveNFeCheckDigit`, `ChaveNFeError`, `boletoKind`, `boletoDueDate`) e uma
  tabela de referência completa do subpath `/vision` (35 símbolos).

## [0.39.1] — 2026-08-08

### Alterado

- **Vistoria de dependências: 0 vulnerabilidades em todo o repositório.** Três
  avisos `high` viviam em dependências transitivas de ferramenta — `brace-expansion`
  (DoS) sob o `minimatch` do `api-extractor` e do `eslint`, `fast-uri` (host
  confusion) sob o `ajv` do `api-extractor`, e `nanoid` (loop infinito com
  `size` zero) sob o `postcss` do Vite. Nenhuma delas alcançava quem instala o
  SDK, porque a árvore de produção não passa por nenhum desses pacotes — o
  `npm audit --omit=dev` já dava zero antes. Ainda assim foram corrigidas, junto
  com a mesma `nanoid` no lockfile do `examples/gallery`.

- **20 dependências de desenvolvimento atualizadas dentro dos ranges** — entre
  elas Vite 8.2.1, ESLint 10.8.1, typescript-eslint 8.66, `@tiptap/*` 3.29.2,
  axe-core 4.13 e lucide-react 1.30. Nenhum range de `dependencies` ou
  `peerDependencies` mudou: o `latest` de cada dep de runtime e de cada peer já
  cai dentro do range publicado, então nenhum consumidor fica preso a um major
  antigo.

- **`eslint-plugin-simple-import-sort` 12 → 14**, no SDK e no `template/` do
  scaffold, para os dois lint-arem sob a mesma regra de ordenação. A subida não
  reordenou nenhum import do repositório.

  Dois majors ficaram de fora com motivo: **TypeScript 7** porque o
  `typescript-eslint` ainda declara `typescript: ">=4.8.4 <6.1.0"` e subir
  quebraria o lint; **jsdom 30** porque exige Node `^22.22.2 || ^24.15.0 || >=26`
  e o CI roda a matriz 20/22 com `engines.node >=20.19`.

## [0.39.0] — 2026-08-08

### Adicionado

- **`DetectClassify` — detectar e classificar num `.onnx` só.** O caso de duas
  etapas (achar o objeto, depois dizer qual sub-categoria ele é) custava, no
  navegador, dois downloads, duas inicializações de sessão WASM/WebGPU e uma
  ida-e-volta pelo JavaScript por recorte — cortar, redimensionar e reempilhar
  as regiões antes do segundo modelo ver qualquer coisa. Um pipeline fundido
  pelo `ort_vision_sdk.compose` do SDK Python traz os dois modelos mais a ponte
  de crop-and-resize no mesmo grafo: um download, uma sessão, nenhuma
  ida-e-volta.

  ```tsx
  import { DetectClassify } from "tempest-react-sdk/vision";

  const pipeline = await DetectClassify.create("/models/pipeline.onnx");
  for (const d of (await pipeline.predict("/images/flock.jpg"))[0]) {
    console.log(d.name, d.conf, d.classification?.name);
  }
  ```

  Nada é reconfigurado do lado do JavaScript — resolução do letterbox, tamanho
  do crop, se a saída ainda precisa de softmax e os nomes de classe das duas
  etapas saem do metadata `ovs.*` que a fusão gravou. Um `.onnx` comum lança
  `FusionError`. Junto vieram `DetectClassifyResults` (com `names` e
  `classifierNames` separados, porque as duas etapas têm espaços de rótulo sem
  relação), `DetectionResult.classification`, `readFusionSpec` e o contrato de
  fusão (`FusionSpec`, `CropSource`, `INPUT_*`/`OUTPUT_*`, `METADATA_PREFIX`,
  `FUSION_KIND_DETECT_CLASSIFY`), `FusionError` e `parseNames`.

- **`warmup()` em `Detector`, `Segmenter` e `DetectClassify`.** A primeira
  inferência de uma sessão não é representativa: o WebGPU compila os shaders
  nela e o backend WASM materializa suas arenas, então num celular o primeiro
  frame leva segundos enquanto os seguintes levam dezenas de milissegundos.
  `await det.warmup()` roda o modelo uma vez num tensor de zeros, movendo esse
  custo pra onde o usuário já está olhando um spinner.

- **`raiseOnEmpty` — tratar resultado vazio como erro.** Espelha o SDK Python:
  por padrão os três continuam resolvendo com envelope vazio (olhar e não achar
  é inferência bem-sucedida), e com a flag ligada lançam `NoDetectionsError`.
  Disponível na construção e como override por chamada, com a mensagem nomeando
  o threshold aplicado — formatado igual nos dois runtimes — mais a imagem e o
  filtro de classes quando algum estreitou a busca.

- **`LetterboxPipeline` e `letterboxToTensorData`, exportados** (mais
  `zeroTensorData` e o tipo `FusedLetterboxResult`), pra quem quiser o mesmo
  caminho de pré-processamento em código próprio. Também `defaultLabels` e
  `requireDetections`.

### Alterado

- **`src/vision/` re-vendorizado de `ort-vision-sdk-web@0.6.1`** (era `0.5.1`).

- **Pré-processamento ~2x mais rápido, sem alocar por frame.** As tarefas agora
  passam pela `LetterboxPipeline`: um único `drawImage` redimensiona **e**
  posiciona o conteúdo dentro do alvo com padding, e um laço só lê o RGBA
  resultante escrevendo float32 planar num buffer reusado entre frames — no
  lugar de onze passadas de buffer inteiro e seis alocações grandes. Medido no
  Chromium, letterbox pra 640×640: 19,8 → 10,7 ms (1920×1080), 13,8 → 7,8 ms
  (1280×720), 6,8 → 3,1 ms (640×480), com saída **bit-idêntica** à do caminho
  antigo.

### Removido

- **Os aliases `decodeYoloV8`, `decodeYoloV8Anchors` e `decodeYoloV8Seg` saíram
  do subpath `/vision`** (mais os tipos `DecodeYoloV8Options`,
  `DecodeYoloV8AnchorsOptions` e `DecodeYoloV8SegOptions`). Eram apelidos
  depreciados upstream desde a 0.2.0 — o nome carregava uma versão de modelo que
  nunca descreveu o que a função faz: o mesmo decoder cobre a cabeça anchor-free
  de v8 a v12. Troque por `decodeYolo`, `decodeYoloAnchors` e `decodeYoloSeg`,
  com `DecodeYoloOptions`, `DecodeYoloAnchorsOptions` e `DecodeYoloSegOptions` —
  mesmo código, mesma assinatura.

## [0.38.3] — 2026-08-05

### Corrigido

- **`cachedResponseBytes` conta o corpo quando não há `Content-Length`.** O
  leitor só olhava o header, e um `null` no relatório é indistinguível de "esse
  modelo ninguém mediu". Não é caso raro: transferência chunked derruba o header,
  proxy que re-codifica derruba, e resposta cross-origin só o expõe sob regras de
  CORS. O FAMACHApp acumulou 12 execuções de campo com as duas colunas de tamanho
  de modelo vazias por isso (IAgro-Solutions/famachapp-pwa#23).

  A contagem lê o stream por chunks e descarta cada um — nunca materializa o
  arquivo, que é o motivo de o header ser preferido quando existe.

- **`tempest doctor` parou de reportar coisa que não existe.** Quatro falsos
  positivos, todos vazando para o app consumidor e não só para o dogfood:

  - Peer marcada como `optional` em `peerDependenciesMeta` era reportada como
    não satisfeita — ou seja, todo pacote publicado ganhava um aviso permanente
    sobre peers que seus consumidores nunca deveriam instalar.
  - As checagens de uso liam **comentário** como código: um `@example` com
    `import "tempest-react-sdk/styles.css"` virava "styles.css importado 2×", e
    um docstring com `<TrajectoryMap tileUrl=…>` passava a exigir `leaflet`.
    Agora os comentários são removidos antes da busca, e arquivos de teste saem
    do corpus — um teste que renderiza um componente para provar como ele
    degrada **sem** o peer opcional não é o projeto pedindo aquele peer.
  - `type OverriddenDomProps = "children" | "onSubmit"` (união de duas strings)
    era contada como interface de props e herdava a contagem da interface
    seguinte: o `AIChat` reportava "OverriddenDomProps has 25 props".
  - O mesmo excesso de props saía duas vezes quando o componente
    desestruturava exatamente o que o `<Nome>Props` declara. Agora sai uma, no
    tipo; a desestruturação só vira achado próprio quando passa do tipo.

- **O resumo do `doctor` contava as linhas exibidas, não os achados.** A seção
  Design imprime no máximo 6 por severidade, então um projeto com 245 avisos de
  design fechava com `! 6 warning(s)` — e 6 é um número que ninguém trata. O
  rodapé passa a somar o que a lista teve de cortar.

- **Erro engolido em 4 pontos de teste.** `use-push-subscription.error.test.tsx`
  e `lazy-with-retry.fail.test.tsx` embrulhavam a chamada em `try/catch` vazio e
  depois asseriam o efeito colateral; se a promise parasse de rejeitar, o teste
  continuava passando. Viraram `await expect(...).rejects.toThrow()`.

- **`.cellButton` do `DataTable` era declarado duas vezes** no mesmo arquivo, com
  a segunda regra só acrescentando `border-bottom-color`. Fundido num bloco.

### Mudado

- **A análise de design não julga mais três classes de arquivo**: código gerado
  ou vendorado (cabeçalho com `@generated` ou `Do not hand-edit`), barrel (arquivo
  que só re-exporta) e teste (para as regras de tamanho). O `src/vision/` deste
  SDK é vendorado do `ort-vision-sdk-web` e agora sai carimbado do
  `npm run vendor:vision` arquivo a arquivo — uma edição ali morre na próxima
  regeneração, então reportá-la ensina o leitor a ignorar o relatório.

- **Os 245 avisos de design do próprio SDK foram triados**: 17 `empty-catch` e 12
  `param-count` viraram correção ou marcador escrito, 12 saíram com o vendorado,
  65 eram os falsos positivos acima, e os 181 restantes ganharam um
  `@tempest-limits <regra> — <motivo>` que diz, arquivo por arquivo, por que o
  limite não cabe ali. `npx tempest doctor` no repo fecha em zero.

- **`buildRamp(hue, mode, { steps, peakChroma })`** — os dois últimos parâmetros
  posicionais viraram um objeto nomeado. Função interna do `theme`, não exportada
  no barrel: nenhum consumidor é afetado.

## [0.38.2] — 2026-08-05

### Adicionado

- **`computeImageLuminance` aceita `ImageBitmap` e `OffscreenCanvas`**
  (`LuminanceSource`). A lista passa a seguir o que o `drawImage` realmente
  aceita e de onde se lê um tamanho — que é tudo que a função precisa. Em runtime
  já funcionava; o tipo era o que barrava.

  Isso destrava o caminho de decodificação reduzida, que é como um app evita
  materializar uma foto de celular inteira: uma de 12 MP vira ~48 MB de RGBA, mais
  que dois modelos ONNX somados, e é o pico onde o ORT começa a recusar sessão.

  ```tsx
  const frame = await createImageBitmap(photoBlob, {
    resizeWidth: 1280,
    resizeQuality: "high",
  });
  const luminance = computeImageLuminance(frame); // sem um segundo decode
  const result = (await det.predict(frame))[0]; // o mesmo frame
  frame.close();
  ```

  O frame medido é o frame inferido — as tasks já aceitavam `ImageBitmap` em
  `predict()`, só a luminância ficava de fora e forçava um `<img>` full-res só
  para a checagem de brilho. `sourceSize` agora ramifica por
  `HTMLImageElement` explicitamente em vez de tratar todo não-vídeo como imagem
  via `naturalWidth || width`.

## [0.38.1] — 2026-08-05

### Corrigido

- **Um modelo não custa mais o dobro do seu tamanho no pico da criação da
  sessão** (vendorado de `ort-vision-sdk-web@0.5.1`). Ler o mapa de metadados
  (0.38.0) baixa um modelo informado por URL para um `Uint8Array`, e essa leitura
  ficava **depois** do `InferenceSession.create` — então o buffer do lado
  JavaScript continuava alcançável enquanto o ORT copiava o modelo para o heap
  WASM e alocava grafo e pesos em cima da cópia. Um `.onnx` de 5 MB segurava 5 MB
  de heap JS + 5 MB de heap WASM + os pesos no mesmo instante. Num celular
  carregando dois modelos isso bastava para o alocador do ORT desistir com
  `Can't create a session. failed to allocate a buffer of size 5355557`.

  Os metadados passam a ser lidos **antes** de a sessão ser construída, então o
  buffer é coletável assim que o ORT termina de copiá-lo. `src/vision/session.test.ts`
  fixa a ordem (falha com a sequência antiga).

  `readMetadata: false` continua sendo a saída para um aparelho que não pode
  pagar os bytes de jeito nenhum: o ORT carrega direto da URL e nada no SDK
  segura o modelo. Só os nomes das classes se perdem — o tamanho de entrada
  continua vindo do grafo — então essa rota precisa passar `labels`.

### Documentação

- **`docs/vision.md` ganhou a seção "Rótulos vêm do modelo"**, que o 0.38.0
  deveria ter trazido: as duas línguas ainda ensinavam `labels` **obrigatório** no
  `Classifier` e o preset COCO como único default. Agora documentam a precedência
  real (o que você passa → `names` do modelo → preset), `det.labels`/
  `det.numClasses`, `session.metadata`/`outputShape`, os helpers puros, o download
  do modelo feito pelo SDK e o orçamento de memória num celular apertado.

## [0.38.0] — 2026-08-04

### Adicionado

- **`tempest-react-sdk/vision` lê os nomes das classes e a contagem de classes
  do próprio modelo** (vendorado de `ort-vision-sdk-web@0.5.0`). `labels` passa a
  ser opcional: sem ele valem os `names` que o export gravou no `.onnx` — o
  Ultralytics escreve `{0: 'deworm', 1: 'not_deworm'}` nos metadados — e só um
  modelo sem `names` cai no preset COCO (detecção/segmentação) ou em
  `class_<id>` (classificação). Passar `labels` continua ganhando.

  ```tsx
  const det = await Detector.create("/models/detect.onnx");
  console.log(det.labels); // ["ocular-mucosa"] — do modelo, não de um preset
  console.log(det.numClasses); // 1 — deduzido do shape de saída
  ```

  Uma lista de rótulos mantida à mão do lado do modelo é o pior tipo de
  configuração para errar: nada falha, as predições só trocam de classe.

  Isso também conserta um tropeço: um detector de **uma** classe **falhava** sem
  `labels` explícito, porque o default COCO de 80 nomes discordava da contagem
  de classes do modelo.

- **`numClasses` é deduzido do shape de saída declarado** — `(B, 4 + nc, N)`
  numa cabeça YOLO, `(B, nc)` num classificador. Passar o valor continua
  validando os rótulos contra o modelo.

- **`OrtSession.metadata`** expõe o mapa de metadados do modelo (`names`,
  `task`, `imgsz`, …), e **`OrtSession.outputShapes` / `.outputShape`** os shapes
  declarados para as saídas, com eixos dinâmicos como `null`.

- **`readModelMetadata`, `modelNames`, `detectionNumClasses`,
  `classificationNumClasses`** — os helpers puros por trás do acima.

### Mudado

- **Um modelo informado por URL passa a ser baixado pelo SDK**, não pelo ORT: o
  `onnxruntime-web` não expõe o mapa de metadados do modelo (diferente do
  `custom_metadata_map` do Python), então os `metadata_props` são lidos dos
  próprios bytes do `.onnx`. É o mesmo download único, e
  `readMetadata: false` nas opções da sessão restaura o caminho anterior. Um
  fetch que falha ainda entrega a URL ao ORT, para não transformar perda de
  metadados em falha de carregamento.

## [0.37.0] — 2026-08-03

### Adicionado

- **`tempest-react-sdk/vision` agora pré-processa na resolução que o grafo
  `.onnx` declara, em vez de acreditar na configuração** (vendorado de
  `ort-vision-sdk-web@0.4.0`). A resolução que uma sessão aceita é propriedade
  do export: um `-cls` do Ultralytics sai em 224×224 e um detector em 640×640,
  então alimentar o tamanho errado fazia o ORT abortar a run com

  ```text
  Inference failed: failed to call OrtRun(). ERROR_CODE: 2, ERROR_MESSAGE: Got
  invalid dimensions for input: images ... Got: 640 Expected: 224
  ```

  que chegava ao usuário final como uma falha genérica de análise. O número só
  existe dentro do arquivo, então nenhuma constante ou manifest ao lado dele
  podia acertar sozinho — agora é lido de lá.

  ```tsx
  const clf = await Classifier.create("/models/classify.onnx", { labels: LABELS });
  console.log(clf.inputSize); // [224, 224] — do grafo, não configurado
  ```

  `inputSize` passa a ser fallback, usado só quando o grafo deixa os eixos
  espaciais dinâmicos. Um valor que contradiz um grafo estático emite aviso no
  console e é ignorado (o ORT rejeitaria de qualquer forma).

- **`inputSize` em `Classifier`/`Detector`/`Segmenter`**, para ler de volta a
  resolução em que a inferência realmente rodou — não a que foi pedida.

- **`OrtSession.inputShape` / `.inputShapes`** expõem os shapes declarados pelo
  grafo (eixos dinâmicos como `null`), e **`OrtSession.release()`** libera a
  sessão nativa. Antes, ambos exigiam alcançar `session.raw` e importar tipos do
  `onnxruntime-web` no código da aplicação.

- **`declaredShapesFrom`, `spatialInputSize`, `resolveInputSize`** (+ tipos
  `DeclaredShape` / `DeclaredDim`): os helpers puros da precedência
  grafo → chamador → default, exportados para quem monta o próprio pipeline.

## [0.36.0] — 2026-08-02

### Corrigido

- **O hover do `Button variant="outline"` deixava o rótulo mais difícil de ler
  no momento exato em que o ponteiro estava nele.** A regra tingia o fundo com
  `--tempest-primary-soft` sem repetir a cor, então o `--tempest-primary` que o
  `.outline` define sobre fundo transparente ficava sobre o tingido: **4,38:1 no
  tema claro e 4,28:1 no escuro**, ambos abaixo do piso de 4,5:1 para texto.
  Passou a usar `--tempest-primary-on-soft` (6,18:1 / 8,72:1) — a regra que o
  `docs/styles.md` já documentava.

  **Varri as outras oito regras do SDK que tingem fundo sem declarar cor** —
  `FileUpload`, `Kanban`, `ListTile`, `Toggle`, `ToggleGroup` e
  `MunicipalitySearch`. Todas herdam `--tempest-text` (16,07:1 / 14,17:1),
  `--tempest-text-muted` (6,96:1 / 7,37:1) ou `--tempest-primary-on-soft`, e
  passam. Esta era a única.

  O guard de token do `src/styles/contrast.test.ts` **não pega essa classe** e
  não pegaria: ele valida os pares que o SDK usa, e aqui o defeito era um
  componente usando o token errado. Ficou escrito no arquivo, junto de um
  tripwire novo que afirma que os pares proibidos continuam reprovando — se
  `--tempest-primary` algum dia passar sobre `primary-soft`, o
  `--tempest-primary-on-soft` virou peso morto e a remoção passa a ser
  deliberada em vez de acidental.

### Documentação

- **`styles` corrigiu um número que carregava desde antes**: o par
  `primary`/`primary-soft` é 4,38:1 no claro e 4,28:1 no escuro, não 4,37:1
  sem tema.

### Adicionado

- **Trilhos de pagamento e fiscal BR no subpath `/br`: Pix, boleto, chave de acesso
  da NFe e feriados/dias úteis — zero dependência nova.** Fatia inteira em
  **9,22 KB brotli**; só Pix (payload + CRC + `PixQRCode`) em **6,10 KB**.
  Nenhuma das quatro é difícil de escrever — são todas difíceis de escrever
  **certo**, e cada uma tem um detalhe que só aparece em produção:
  - **Pix (`pixPayload`, `parsePixPayload`, `pixCrc16`, `pixKeyType`,
    `normalizePixKey`, `PixQRCode`).** O CRC-16/CCITT-FALSE da tag 63 cobre os
    literais **`6304`** — o cabeçalho da própria tag. Errar isso produz um QR que
    abre no app e falha na leitura, e é o erro mais repetido em implementação de
    Pix. O checksum está fixado contra o check value publicado do CRC
    (`"123456789"` → `29B1`) e contra uma segunda implementação, table-driven,
    escrita no teste. `parsePixPayload` é **tolerante com tag desconhecida** (PSP
    adiciona template próprio; leitor que rejeita não serve em produção) e
    **intolerante com CRC divergente** — payload corrompido não aponta mais pra
    conta que o recebedor publicou, então lança em vez de devolver dado. E
    `PixQRCode` renderiza o símbolo **junto** com a copia-e-cola: num checkout
    mobile o QR aparece no mesmo aparelho que iria escaneá-lo, e sem a string
    copiável o usuário fica travado.
  - **Boleto (`parseLinhaDigitavel`, `parseCodigoBarras`, `validateBoleto`,
    `formatLinhaDigitavel`, `boletoKind`, `boletoDueDate`, `fatorVencimento`,
    `mod10Dac`, `mod11DacCobranca`, `mod11DacArrecadacao`).** Cobrança e
    arrecadação têm **44 dígitos os dois** e nada em comum além disso: todo campo
    muda de posição e de significado. O SDK devolve união discriminada e nunca lê
    um com o layout do outro — posição 3 fora de `6-9` num `8…` é **rejeitada**,
    não interpretada. Os dois módulos 11 também divergem: cobrança resolve resto
    `0`/`1`/`10` pra **1**, arrecadação resolve `0`/`1` pra **0**; trocar um pelo
    outro dá dígito errado 3 vezes em 11, o que passa em teste de amostra pequena.
    E o **fator de vencimento tem duas bases** desde 22/02/2025 (o campo saturou
    em 9999 em 21/02/2025 e reiniciou em 1000 sobre 29/05/2022, comunicado
    FEBRABAN FB-009/2023): as duas leituras são genuinamente ambíguas, então
    `"auto"` escolhe a mais próxima de `reference` e expõe em
    `vencimentoEpoch` **qual** usou, em vez de fingir certeza.
  - **Chave NFe (`parseChaveNFe`, `validateChaveNFe`, `chaveNFeCheckDigit`,
    `formatChaveNFe`).** O `cUF` resolve no **tipo `UF` do próprio módulo** — a
    tabela de siglas não é duplicada, só os códigos IBGE. Modelo ou `tpEmis` fora
    da tabela vem `null` em vez de chute; `cUF` inexistente é erro.
  - **Feriados (`holidaysFor`, `isHoliday`, `isBusinessDay`, `nextBusinessDay`,
    `addBusinessDays`, `easterSunday`).** Carnaval, Sexta-feira da Paixão e Corpus
    Christi **não são feriados nacionais por lei**, mas a Resolução CMN 4.880/2020
    fecha os bancos nos quatro dias — então eles vêm marcados `kind: "banking"`,
    contam no default (é o calendário que quebra dinheiro) e saem com
    `kinds: ["national"]`. Feriado estadual e municipal ficam **de fora com motivo
    escrito**: são 5 570 municípios livres pra declarar os seus, nenhuma tabela
    fica completa — entram por `extra`. Os quatro dias móveis derivam do _computus_
    gregoriano (Meeus/Jones/Butcher), aritmética inteira, sem tabela e sem
    dependência.

- **Passkeys (WebAuthn) em `auth`.** `createPasskeyClient` (sem framework) +
  `usePasskeyRegistration` / `usePasskeySignIn` / `usePasskeyCapabilities`, mais
  `isPasskeySupported`, `isPlatformAuthenticatorAvailable`,
  `isConditionalMediationAvailable`, `base64UrlToBytes` / `bytesToBase64Url` e
  `classifyPasskeyError` / `PasskeyError`. **2,20 KB brotli, zero dependência** — o
  encanamento base64url ↔ `ArrayBuffer` é o que todo integrador reimplementa errado
  (base64 puro no `atob` come o último byte), e uma dependência pra dez linhas seria
  absurda. Três decisões que valem por si:
  - **`isPlatformAuthenticatorAvailable()` é obrigatória, não enfeite.** Oferecer
    "entrar com passkey" num aparelho sem autenticador manda a pessoa pra uma folha
    que só dá cancelar. `platformAvailable === null` significa "o sondador ainda não
    respondeu" — não renderize nada de passkey nesse estado.
  - **Mediação condicional (autofill) é suportada** e documentada com o que ela
    exige do seu HTML: sem `autocomplete="username webauthn"` no campo a lista
    **nunca** aparece e nenhum erro é emitido, então é o tipo de falha que ninguém
    debuga sozinho.
  - **O erro é classificado como em `classifyMediaError`.** `cancelled` cobre
    `NotAllowedError`, que é "cancelou **ou** expirou" — indistinguíveis **por
    design**, porque dizer qual vazaria a existência da conta. `already-registered`
    (`InvalidStateError`) é _sucesso disfarçado_: o aparelho já tem passkey dessa
    conta. `rp-mismatch` (`SecurityError`) é o erro de integração nº 1 e a mensagem
    diz exatamente isso: `rp.id` tem que ser o domínio da página ou um pai
    registrável dele.
- **`createResumableUpload` em `http`, falando tus 1.0.0.** 2,58 KB brotli.
  `uploadWithProgress` faz **uma** request, o que quebra nas gravações longas que o
  `useAudioRecorder` agora produz: chunks de 5 MiB, `onProgress`, `pause()`,
  `resume()`, `abort({ discard })`, retomada depois de queda de rede **e** depois de
  reload.
  - **Protocolo publicado, não inventado.** tus (core + creation + termination) tem
    servidor de estante (`tusd`, `tus-node-server`, `py-tus`), então o backend não é
    obrigatoriamente nosso. A tabela do que o servidor precisa implementar está em
    `docs/resumable-upload.md`.
  - **A falha que importa é o chunk que o servidor gravou e cuja resposta se
    perdeu.** Resolvida em duas frentes: escrita **endereçada** (todo `PATCH` declara
    seu offset, então repetir leva `409`) e um `HEAD` de ressincronização antes de
    **qualquer** retentativa. A criação — a única request que o tus não torna
    idempotente — leva `Idempotency-Key` (de `generateIdempotencyKey`), gravado
    **antes** da primeira tentativa, senão um `201` perdido deixa upload órfão.
  - **Backoff é o `retry` do SDK**, não um segundo. Estado de retomada em
    `localStorage` por padrão (`createLocalUploadStorage`) — quatro campos e uma URL
    não justificam arrastar IndexedDB pro bundle de quem só envia arquivo; quem já
    tem Dexie aberto passa o próprio `storage`.
- **`useAnnounce` em `hooks`** — 382 B. Região viva compartilhada, com `announce`
  puro pra fora do React e `clearAnnouncer` pra teardown.
  - **Duas regiões, uma polida e uma assertiva.** Politeness é propriedade **da
    região**, lida quando a tecnologia assistiva a registra; trocar `aria-live`
    depois é honrado por alguns leitores, ignorado por outros e às vezes perde o
    anúncio.
  - **A mesma string duas vezes anuncia duas vezes.** O leitor reage a _mudança de
    conteúdo_, então reescrever o mesmo texto não anuncia — a falha silenciosa
    clássica desse tipo de utilitário. Cada chamada troca o **elemento filho** da
    região: a mutação é real mesmo com string idêntica, e o leitor ouve a mensagem
    exata, sem caractere de padding pendurado.
  - As regiões nascem no mount, antes da primeira mensagem: região inserida no mesmo
    frame do primeiro conteúdo costuma perder aquele anúncio.
- **Edição inline no `DataTable`** — opt-in por `editable` na coluna +
  `onCellChange` na tabela. `Enter` confirma, `Escape` descarta, `Tab`/`Shift+Tab`
  andam célula a célula (row-major), blur confirma. `validate` por coluna bloqueia o
  commit e mantém o editor aberto com `aria-invalid` + mensagem ligada por
  `aria-describedby`. `editorType`, `parse` e `formatEdit` cobrem coluna numérica,
  data e valor formatado.
  - **Otimista com rollback _visível_.** A célula mostra o valor novo na hora
    (`aria-busy` enquanto salva) e, se a promessa rejeitar, volta ao antigo **e**
    mostra o motivo num `role="alert"`. Reverter em silêncio é pior do que não ser
    otimista: a pessoa viu a edição aparecer e não tem motivo pra desconfiar.
  - **Sem coluna `editable` (ou sem `onCellChange`) o markup é o de antes** — a API
    publicada não muda, e há teste afirmando que a tabela read-only não ganha nem um
    `<button>`.

- **Captura de áudio: gravação, permissão, dispositivos e saída de som.**
  Fatia inteira em **5,50 KB brotli**, sem uma dependência nova.
  | Export                                                                      | O que resolve                                                                                 |
  | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
  | `AudioRecorder`                                                             | nota de voz completa: permissão, medidor de nível, relógio, pausar/continuar, revisão, retake |
  | `AudioPlayer`                                                               | transporte pra um clipe; aceita `Blob`, com `sinkId` e revoke automático do object URL        |
  | `useMediaPermission`                                                        | estado da permissão **sem** disparar o prompt                                                 |
  | `useMediaDevices`                                                           | mics e saídas, reage a `devicechange`, expõe `labelsAvailable`                                |
  | `useMicrophone`                                                             | stream + erro classificado + release correto das tracks                                       |
  | `useAudioRecorder`                                                          | status, relógio que desconta pausa, nível, `maxDurationMs`, chunks                            |
  | `createAudioRecorder` · `createLevelMeter`                                  | as duas peças imperativas, sem React                                                          |
  | `blobToWav` · `encodeWav`                                                   | WAV 16-bit sem dependência, com `mono`/`sampleRate`                                           |
  | `setAudioOutput` · `isAudioOutputSelectionSupported`                        | roteamento de saída (`setSinkId`)                                                             |
  | `classifyMediaError` · `missingCaptureApiError` · `isMediaCaptureSupported` | a taxonomia de erro, reusável                                                                 |
  | `formatDuration`                                                            | `mm:ss`, e `--:--` pra duração desconhecida                                                   |
  | `AUDIO_MIME_CANDIDATES` · `pickAudioMimeType` · `isAudioRecordingSupported` | negociação de container                                                                       |
  | **O prompt de permissão não dispara no mount.** Um prompt que o usuário     |
  | não provocou é a forma mais confiável de ganhar um Block permanente, e      |
  | depois disso o `getUserMedia` rejeita sem nunca mais perguntar. O           |
  | microfone abre no primeiro toque em Gravar, e o toque sobrevive ao          |
  | round-trip — o componente arma a gravação e começa quando o stream          |
  | chega, porque esperar um segundo clique faria o primeiro parecer            |
  | quebrado. Quando a permissão já está `denied`, o componente diz isso e      |
  | como resolver, em vez de oferecer um botão que não pode funcionar.          |
  | **O relógio é nosso, não do `MediaRecorder`.** Ele não reporta duração,     |
  | e o WebM que ele escreve não traz duração no header — daí `<audio>`         |
  | mostrar `Infinity` numa gravação fresca. O relógio também **desconta        |
  | pausa**: um que contasse wall-clock reportaria uma nota de 30 s como        |
  | dois minutos. O `AudioPlayer` aceita `durationMs` por isso, e sem ele       |
  | aplica o único contorno que existe (buscar além do fim pra forçar o         |
  | demux até o último frame).                                                  |
  | **Codec:** default negocia `webm;codecs=opus` → `webm` → `ogg;opus` →       |
  | `mp4;mp4a.40.2` → `mp4`, e `AudioRecording.mimeType` é o que o browser      |
  | reportou, não o que foi pedido. `MediaRecorder` **não** produz MP3 nem      |
  | WAV em navegador nenhum: WAV virou `blobToWav` no cliente (decodifica       |
  | com o decoder do próprio browser, reencoda RIFF/PCM 16-bit — zero           |
  | dependência; `{ mono: true, sampleRate: 16000 }` leva 500 KB pra            |
  | ~80 KB), e MP3 ficou de fora com motivo escrito na doc: um encoder WASM     |
  | de ~150 KB no bundle de **todo** consumidor pra servir um formato é a       |
  | troca que este SDK não faz. Transcodifique no servidor.                     |
  | **`useMicrophone().stop()` não é opcional.** Soltar a referência de um      |
  | `MediaStream` não desliga o microfone: cada track tem que ser parada à      |
  | mão, senão o indicador de gravação do browser fica aceso, o SO mantém o     |
  | dispositivo ocupado, e o próximo `getUserMedia` falha com                   |
  | `NotReadableError`. O hook para as tracks no `stop()`, no unmount e         |
  | antes de reabrir. O gravador **não** é dono do stream: `stop()` deixa o     |
  | microfone aberto de propósito, pra um retake não precisar de outro          |
  | round-trip de permissão.                                                    |
- **`src/styles/contrast.test.ts` — guard de contraste que calcula a razão de
  cada par (texto, fundo) direto do `colors.css`, nos dois temas.** É a peça que
  impede a classe inteira de voltar: o `axe` do jsdom desliga `color-contrast`
  porque não há paint, então isso passava por todo o CI verde e só aparecia no
  browser de alguém. Verifiquei que o guard **reprova** quando o bug antigo é
  reintroduzido, nos dois temas — guard que não exercita o caso é decorativo.
- **Captura de dispositivo: código de barras, vídeo, tela e fala.** Novo módulo
  `capture` + componente `BarcodeScanner`, em **5,40 KB brotli** e sem uma
  dependência nova — as quatro são APIs que o navegador já tem.
  | Export                                                                                 | O que resolve                                                                     |
  | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
  | `BarcodeScanner`                                                                       | leitor completo: visor, mira, lanterna, supressão de repetição, erro classificado |
  | `useBarcodeScanner`                                                                    | a metade de decodificação sobre o `useCameraStream`, com loop que não se sobrepõe |
  | `useTorch`                                                                             | a lanterna da câmera, que é constraint de track viva e não dispositivo            |
  | `isBarcodeDetectionSupported` · `getSupportedBarcodeFormats` · `createBarcodeDetector` | detecção de suporte honesta e a lista de formatos **da plataforma**               |
  | `useVideoRecorder` · `createVideoRecorder`                                             | gravar câmera, tela ou canvas, com `videoBitsPerSecond` e `timesliceMs`           |
  | `useScreenCapture`                                                                     | `getDisplayMedia` com os três estados que importam                                |
  | `useSpeechRecognition`                                                                 | ditado com interim/final e erros classificados                                    |
  | `createMediaRecorder` · `pickRecordingMimeType`                                        | o motor de gravação, agora compartilhado entre áudio e vídeo                      |
  | **Por que não existe fallback de decodificação embutido.** `BarcodeDetector` é         |
  | Chromium-only: não existe no Firefox, em nenhum navegador do iOS (todos são            |
  | WebKit) nem no Chromium de Windows/Linux — confirmado no Chrome headless deste         |
  | CI, onde `"BarcodeDetector" in window` é `false`. Embutir um decodificador             |
  | significaria um build WASM (Reed–Solomon + correção de perspectiva + busca de          |
  | padrão) no bundle de **todo** consumidor do SDK pra servir uma feature — a             |
  | mesma troca que já foi recusada pro encoder de MP3. Então a saída é a costura:         |
  | `supported` é público, `unsupported` é um slot do componente, e `detector`             |
  | aceita qualquer `BarcodeDetectorLike` (o polyfill `barcode-detector`, um               |
  | wrapper de `zxing-wasm`). Um teste passa um decodificador **de verdade** por           |
  | essa costura e fecha o ciclo com o `QRCode` do próprio SDK — a limitação está          |
  | documentada, e a alternativa está provada, não prometida.                              |
  | **Um motor de gravação, dois dispositivos.** `createAudioRecorder` virou uma           |
  | fachada sobre `createMediaRecorder`, que é o mesmo relógio que desconta pausa,         |
  | o mesmo `stop()` que resolve no `onstop` com todos os chunks na mão e a mesma          |
  | negociação de container — o que difere de verdade entre áudio e vídeo é a lista        |
  | de candidatos, e só ela ficou nos dois lados. Duplicar as ~80 linhas deixaria a        |
  | parte sutil (o relógio) em dois lugares pra corrigir. **Nada quebrou:**                |
  | `AudioRecorderHandle`, `AudioRecording`, `AudioRecorderOptions`,                       |
  | `createAudioRecorder`, `pickAudioMimeType` e `useAudioRecorder` mantêm nome,           |
  | forma e mensagens de erro — os 277 testes de áudio passam sem uma linha                |
  | alterada, que é a prova. Custo medido: a fatia de áudio vai de **5,65 KB para          |
  | 5,72 KB brotli** (+70 B, o módulo extra no grafo preservado).                          |
  | **`ended` é o único sinal de que o compartilhamento de tela acabou.** Quando o         |
  | usuário aperta "Parar compartilhamento" na barra do próprio navegador, nenhuma         |
  | promise rejeita e nada na sua UI foi clicado — sem esse listener o app fica            |
  | exibindo "gravando" sobre um stream morto. E fechar o seletor **não é erro**:          |
  | produz o mesmo `NotAllowedError` que um bloqueio por política, mas um prompt de        |
  | captura de tela é sempre iniciado pelo usuário, então a causa provável é "mudei        |
  | de ideia" e um toast vermelho pune quem usou o seletor. Vai para `onCancelled`         |
  | com a rejeição crua, não para `error`.                                                 |
  | **O reconhecimento de fala manda o áudio para um servidor do Google.** No              |
  | Chromium, a cada `start()`, sem configuração que mude e sem nada na API dizendo        |
  | isso. Está na doc como `!!! danger`, não como nota de pé, porque é um fato de          |
  | privacidade que o consumidor precisa saber **antes** de embarcar. Também não há        |
  | auto-restart quando o motor encerra a sessão no silêncio: um loop de reinício é        |
  | como um app acaba segurando o microfone — e transmitindo áudio para terceiros —        |
  | indefinidamente.                                                                       |
  | **O `AIChat` continua sem saber o que é fala.** O ditado entra pelo                    |
  | `composerRef` (novo) mais o `getValue()` (novo, no `AIChatComposerHandle`): o          |
  | botão que você põe em `composerActions` lê o rascunho e escreve nele. Acoplar o        |
  | reconhecimento ao componente faria todo consumidor do `AIChat` pagar por uma           |
  | API que manda áudio pra terceiros.                                                     |

### Mudado

- **`useCameraStream` expõe `stream` e aceita `enabled`.** Adições, não
  quebras. O `stream` é pra quem precisa da **track** e não da imagem (lanterna,
  tamanho real do frame, gravar o que a câmera vê). O `enabled` existe porque
  abrir a câmera pra depois dizer "este navegador não decodifica códigos" gasta
  um prompt em nada — e uma recusa é permanente, então gasta também a próxima
  feature que precisar da câmera. O `useBarcodeScanner` passa
  `enabled: supported`.
- **A classificação de erro de câmera deixou de ser uma segunda cópia.** O
  `useCameraStream` agora delega pro `classifyMediaError` do módulo de áudio e só
  renomeia um `kind` (`not-found` → `no-camera`, que é o nome já publicado nessa
  superfície). As mensagens e os `kind` continuam idênticos; `MediaDeviceKindLabel`
  ganhou `"screen"` pro `getDisplayMedia` usar a mesma tabela em vez de uma
  terceira cópia.

### Corrigido

- **`AudioRecorder`: o botão Parar não usa vermelho sólido com texto
  branco.** Medido no browser real: branco sobre `--tempest-danger-solid`
  dá **3,76:1** no tema dark, abaixo do piso de 4,5:1 para texto — e todas
  as variantes sólidas reprovam lá (`--tempest-danger` dá 2,77:1 contra
  branco em dark, `-hover` 3,76:1). Só `--tempest-danger-fg` sobre
  `--tempest-danger-bg` passa nos dois temas (8,2:1 light, 6,57:1 dark),
  e é o par usado, com borda em `--tempest-danger` pra o controle
  continuar inconfundível.
  O `Button variant="danger"` do SDK usa o par sólido e mede o mesmo
  3,76:1 em dark — **defeito pré-existente**, fora do escopo deste PR,
  registrado aqui porque a medição saiu daqui.
- **`useMicrophone` reportava `unknown` quando o `navigator.mediaDevices`
  não existe em contexto seguro.** Deveria ser `unsupported`: um
  `mediaDevices` ausente é quase nunca "este navegador não faz áudio" — é
  uma página em HTTP, e a distinção importa porque as correções são
  opostas (uma URL vs. outro navegador). Virou
  `missingCaptureApiError()`, que checa contexto seguro primeiro. Pego por
  teste.
- **`#ffffff` sobre preenchimento de status reprovava o contraste de texto —
  inclusive no tema claro, que é o default.** Medido a partir do próprio
  `colors.css`:
  | Par                                                                             | Light    | Dark     |
  | ------------------------------------------------------------------------------- | -------- | -------- |
  | branco / `--tempest-primary`                                                    | 4,83     | **3,68** |
  | branco / `--tempest-danger-solid`                                               | 4,83     | **3,76** |
  | branco / `--tempest-info-solid`                                                 | 5,17     | **3,68** |
  | branco / `--tempest-success-solid`                                              | **3,30** | **2,28** |
  | branco / `--tempest-warning-solid`                                              | **3,19** | **2,15** |
  | Verde médio e âmbar não carregam texto branco em tema nenhum — é por isso que   |
  | todo design system que os embarca põe texto escuro em cima. Entram              |
  | `--tempest-danger-on-solid`, `--tempest-success-on-solid`,                      |
  | `--tempest-warning-on-solid` e `--tempest-info-on-solid`, e o                   |
  | `--tempest-primary-foreground` (que já era o "on primary": **todos** os 16 usos |
  | dele no SDK ficam sobre `--tempest-primary`) ganhou valor próprio no dark. A    |
  | tinta escura é um quase-preto puxado pro matiz (`#1f0606`), não preto puro.     |
  | Atinge `Button` (`primary`, `danger`, `success`), `Alert` e `Badge` nas         |
  | variantes `solid`, e os badges de `NavigationRail` e `BottomNavigation` — que   |
  | pediam `var(--tempest-danger-on, #fff)`, um token que **nunca existiu** e caía  |
  | no fallback branco.                                                             |
- **No tema escuro, `--tempest-primary-hover` e `-active` escureciam em vez de
  clarear.** A escala é invertida no dark (300 é o passo mais escuro), então
  pegar 400/300 aplicava o gesto do tema claro numa superfície escura — e fazia o
  preenchimento fugir do próprio texto: nenhum foreground único passava 4,5:1
  contra `#3b82f6`, `#2563eb` e `#1a4399` ao mesmo tempo. Agora sobem a rampa
  (600/700). `--tempest-danger-hover` no dark, que era igual ao próprio
  `danger-solid`, também clareia.
- **Texto sobre `--tempest-primary-soft` usava `--tempest-primary-active`, um
  token de preenchimento.** No dark isso era azul escuro sobre azul escuro:
  **1,65:1**. Corrigido para `--tempest-primary-on-soft` em `Badge`, `Button`,
  `Combobox`, `DateRangePicker` e `MultiSelect` — a regra que o `docs/styles.md`
  já documentava e o código não seguia.

### Alterado

- **O tipo `AudioPlayer` virou `AudioPlayerHandle`** (breaking, só de
  tipo). O nome `AudioPlayer` passou a ser o componente, e o tipo
  devolvido por `createAudioPlayer()` sempre foi um handle — alinha com
  `ChatComposerHandle` e `SignaturePadHandle`, que o SDK já usa.
  Migração: `import type { AudioPlayerHandle } from "tempest-react-sdk"`.
- **`playAudio` e `createAudioPlayer` aceitam `sinkId`**, aplicado antes
  do `play()` — aplicar num elemento já tocando reinicia o pipeline de
  áudio e corta os primeiros milissegundos.
- **Budgets do `size-limit`**: nova fatia `slice: audio capture` com teto
  de 7 KB (mede 5,50 KB). Tetos do barrel subiram: ESM 98 → 103 kB, CJS
  118 → 124 kB.
- **`SyncStatusBadge` com `iconOnly` agora mantém o rótulo no acessível.** O badge é
  uma região `role="status"`; deixar de renderizar o texto deixava uma região viva
  cujo conteúdo nunca mudava, então virar `offline` ou `error` era anunciado como
  nada. O rótulo passou a ser sempre renderizado, invisível quando `iconOnly` —
  `title` não é conteúdo e não é anunciado numa mudança. Fica **fora** do
  `useAnnounce` de propósito: é estado persistente na tela, que é exatamente o que
  `role="status"` descreve, e anunciar de novo leria cada mudança duas vezes.
- **A pilha do `Toast` deixou de ser `aria-atomic="true"`** e os itens deixaram de
  ter `role="status"` próprio. Com atomic o leitor relia a **pilha inteira** a cada
  toast (o terceiro de uma rajada era anunciado como os três) e uma região viva
  dentro de outra é anunciada duas vezes em parte dos leitores. Continua sendo a
  própria pilha a região viva, e não o `useAnnounce`: rotear por lá colocaria o mesmo
  texto duas vezes no documento e todo `getByText("Salvo")` de app consumidor passaria
  a casar dois nós.
- **Budgets do `size-limit`**: quatro fatias novas — passkeys (2,20 KB, teto 2,5),
  upload resumível (2,58 KB, teto 2,9), `useAnnounce` (382 B, teto 600 B) e
  `DataTable` com edição (4,80 KB, teto 5,2). Tetos do barrel subiram de novo: ESM
  103 → 108 kB, CJS 124 → 130 kB.

### Documentação

- **`audio` deixou de ser só reprodução.** A página ganhou a metade de
  captura em PT-BR e EN-US, no padrão tutorial: componente primeiro,
  depois os hooks, com tabela de estados de permissão, taxonomia de erro
  classificado, o que dá e o que não dá em formato, e por que medidor de
  nível não é enfeite — entrada mutada no SO grava silêncio **com
  sucesso**, e sem nível visível o usuário só descobre depois de terminar
  de falar.
- **`AudioRecorder` e `AudioPlayer` no gallery** numa seção que grava de
  verdade — nada mockado, porque um gravador falso esconde exatamente os
  estados que valem olhar.
- **`styles` ganhou a seção `*-on-solid`** (PT-BR + EN-US) com os números
  medidos, a explicação da rampa invertida do dark e o ponteiro pro guard.
- **Gallery: o rótulo da amostra de paleta saiu de dentro da cor.** Escolher a
  cor do rótulo por número de passo (`step >= 500 ? "#fff"`) não pode funcionar
  com a escala invertida do dark, onde ≥500 é a metade **clara** — media 3,14:1.
  O rótulo agora fica embaixo da amostra, o que remove a questão em vez de
  ajustá-la.
- **Duas páginas novas, PT-BR + EN-US:** `passkeys` (as duas cerimônias, os
  sondadores, a tabela `kind` → o que a UI faz, e as **quatro rotas que o backend
  precisa implementar** — um cliente WebAuthn que documenta só a própria metade é
  inútil) e `resumable-upload` (a tabela do protocolo tus, a falha da resposta
  perdida, onde mora o estado de retomada).
- **`hooks` ganhou `useAnnounce`** e **`components/data` ganhou a seção de edição
  inline do `DataTable`** (teclado, rollback visível, acessibilidade, props), nos dois
  idiomas.
- **Gallery: duas seções novas** (`Passkeys (WebAuthn)` e `Upload resumível (tus)`) e
  um exemplo de `DataTable` editável cujo backend de mentira **recusa** um valor que
  você pode digitar — é o único jeito de ver rollback e estado de erro de verdade no
  browser. Na seção de passkey as cerimônias são reais: o &ldquo;servidor&rdquo; mora
  na página, mas o `navigator.credentials` é o do navegador, então o erro que aparece
  é o classificado de verdade.

### Acessibilidade

- **O nome acessível da célula editável sai do conteúdo dela, não do valor cru.**
  Achado no browser real: com `aria-label` montado a partir do valor, uma coluna
  `<Money cents={850000} />` era anunciada como "Editar Salário: 850000" sobre uma
  célula que **mostra** `R$ 8.500,00` — reprova o WCAG 2.5.3 (Label in Name) e deixa
  controle por voz sem como chamar a célula pelo que ela diz. Agora um
  `Editar {coluna}:` invisível precede o que a coluna renderizou, e o nome passa a ser
  "Editar Salário: R$ 8.500,00". O `axe` do jsdom não pega isso (a regra de
  label-in-name é experimental e desligada).
- **Célula editável tem afordância em repouso**, não só no hover: um sublinhado
  tracejado fraco. Em tela de toque não existe hover, então célula editável idêntica à
  read-only é indescobrível. Hover e foco promovem pra caixa inteira.
- **Alvo de toque da célula cresce até o `<td>` inteiro** sob `pointer: coarse`
  (`::after` com o inset exatamente igual ao padding da célula). Passa dos 44px sem
  invadir a linha vizinha, que é o que um hit-slop simétrico faria numa tabela densa.

## [0.35.0] — 2026-08-02

### Adicionado

- **Módulo `perf` — quanto custou rodar inferência no dispositivo do
  usuário.** Quando o modelo roda no navegador, não existe gráfico de
  servidor: o que chega é "o app está lento no celular do fulano", e sem
  número isso pode ser três coisas que pedem correções opostas — download de
  modelo, forward pass pesado, ou NMS com threshold baixo demais.

  ```typescript
  import { createInferenceProfiler } from "tempest-react-sdk";
  import { Detector } from "tempest-react-sdk/vision";

  const profiler = createInferenceProfiler();
  const detector = await profiler.stage("load-model", () => Detector.create("/models/detect.onnx"));
  const results = await profiler.stage("detect", () => detector.predict(blob));
  profiler.mark("forward-pass", results[0].speed.inference);

  const report = await profiler.report({
    models: [{ name: "detector", cacheName: "app-models", url: "/models/detect.onnx" }],
  });
  // { timings, totalMs, device, models, measuredAt }
  ```

  `stage` / `stageSync` / `mark` alimentam o relatório; nomes repetidos
  acumulam, e uma etapa que lança ainda é medida (registro no `finally`) antes
  de repropagar. As etapas são medidas de forma **independente**, não como um
  ladrilhamento da execução: duas iniciadas juntas recebem cada uma o seu span
  inteiro, então a soma pode passar do `totalMs` — a leitura honesta para um
  pipeline que decodifica a imagem enquanto as sessões carregam.

  Junto vêm `readDeviceProfile()` (`hardwareConcurrency`, `deviceMemory`,
  `performance.memory` — os dois últimos só no Chromium, `null` no resto e em
  SSR), `cachedResponseBytes()` (tamanho de um asset no Cache Storage lido do
  `Content-Length`, porque materializar o blob traria dezenas de MB de pesos
  para a memória a cada medição) e `formatDurationMs()` (`"<1 ms"` em vez de
  `"0 ms"`, que se leria como "não medido").

  O navegador não expõe joules nem FLOPs. Tudo que a plataforma não reporta
  vem `null`, para a UI mostrar "—" em vez de um número inventado.

- **`tempest-react-sdk/vision`: `predict()` agora reporta o tempo de cada
  etapa.** Re-vendorizado do `@mauriciobenjamin700/ort-vision-sdk-web@0.3.0`.
  Os envelopes de resultado sempre tiveram um campo `speed` — e ele sempre
  esteve vazio, porque nenhuma tarefa o preenchia. Agora `results[0].speed`
  traz `{ load, preprocess, inference, postprocess }` em milissegundos, e
  `Speed`/`SpeedTimer` estão exportados do subpath.

### Alterado

- `Results.speed` (subpath `/vision`) passou de `Readonly<Record<string,
number>>` para `Readonly<Speed>`, então `speed.inference` é `number` e não
  `number | undefined`.
- O aviso de depreciação de `decodeYoloV8` / `decodeYoloV8Anchors` /
  `decodeYoloV8Seg` agora aponta para a `0.4.0` do pacote vendorizado. Os
  aliases seguem exportados aqui.

## [0.34.0] — 2026-08-02

### Corrigido

- **O cliente WebSocket não respondia ao `ping` do servidor Tempest — os
  dois SDKs não se falavam.** O `tempest-fastapi-sdk` emite
  `{"type":"ping"}` e espera `{"type":"pong"}`; o `createWebSocket` não
  tratava ping recebido, e o que existia era o oposto — um `pingInterval`
  que **envia** `{"type":"ping"}` ao servidor, frame que o servidor
  Tempest não conhece. Heartbeats incompatíveis nas duas direções, e a
  partir da v0.197.0 do SDK Python isso vira desconexão com código `4408`
  a cada timeout.

  Novo `respondToPing` (default `true`) responde `pongPayload` a todo
  ping recebido, antes do `onMessage`. `pingInterval` segue `0` por
  default — contra um servidor Tempest ele deve ficar desligado.

- **`onOpen` / `onClose` / `onError` ficavam presos no primeiro render.**
  Só `onMessage` era guardado em ref; os demais entravam no
  `createWebSocket` dentro de um `useEffect` com deps `[url, enabled]`,
  capturavam a closure inicial e liam estado velho para sempre. Agora
  todos passam por ref. Pelo mesmo motivo, `protocols`, `maxRetries`,
  `initialBackoff`, `maxBackoff`, `pingInterval` e `queueWhileClosed`
  entraram no dep array: mudar uma reabre a conexão com o valor novo em
  vez de ser ignorada.

- **`close()` durante `CONNECTING` poluía o console de todo app em dev.**
  O `ws.close()` era chamado sem olhar o `readyState`, e com o StrictMode
  do React (monta → desmonta → monta) o primeiro socket sempre morre no
  meio do handshake — `WebSocket is closed before the connection is
established` em **toda** sessão de desenvolvimento. O fechamento agora
  é adiado para o `onopen` quando o socket ainda está conectando.

### Adicionado

- **`queueWhileClosed` + `maxQueuedMessages` em `createWebSocket` /
  `useWebSocket`.** Sem fila, uma ação enviada durante o backoff de
  reconexão sumia em silêncio e a UI não distinguia "não enviou" de
  "enviou e o servidor ignorou". Com a opção ligada o `send()` bufferiza
  (teto de 100 por default, descartando o mais antigo) e drena no `open`
  seguinte, mais antigo primeiro. Um `close()` explícito limpa a fila.

- **`configureApiAuth` no template do `create-tempest-app`.** O
  `src/lib/api.ts` nascia importando `@/stores/auth`, então um projeto
  sem contas precisava editar os dois arquivos ou carregar um store
  morto. A dependência agora aponta ao contrário: o cliente não sabe nada
  de auth e o store é que se registra nele — apagar `@/stores/auth` deixa
  o cliente funcionando sem autenticação.

- **`lastMessage` documentado como foto, não fila.** Cada frame é um
  `setState`, então dois no mesmo tick colapsam num render e só o último
  fica visível — e uma ação no servidor costuma emitir vários frames em
  sequência. Quem precisa de todos os eventos usa `onMessage`; o JSDoc e
  a receita agora dizem isso onde a API é lida.

- **`AIChat` — conversa com um modelo, no formato que ChatGPT, Claude e
  DeepSeek convergiram.** Turnos por papel (`user` / `assistant` /
  `system`), resposta em Markdown (reusa `Markdown` + `CodeBlock`),
  raciocínio em bloco colapsável, cursor de streaming, ações por turno
  (copiar, gerar de novo, editar-e-reenviar, 👍/👎) e um composer que
  troca **Enviar** por **Parar** enquanto a resposta chega. 9,41 KB
  brotli na fatia importada.

  É um componente **novo**, não um `variant` do `Chat`. Uma thread humana
  é endereçada por autor e se preocupa com estado de entrega; um
  transcript de modelo é endereçado por papel, não tem estado de entrega
  nenhum, e precisa de três coisas que uma thread humana nunca precisa:
  saída parcial, raciocínio separado da resposta e re-perguntar. Um
  `variant` misturaria dois modelos de dados no mesmo `props` e deixaria
  `authorId`/ticks mortos no caminho LLM.

  O transporte fica com o app — "como eu faço streaming do meu backend"
  tem resposta diferente por provider. O contrato é reescrever o
  `content` do último turno e manter `streaming: true` nele; o
  `AbortController` que o app passa pro `onStop` é dele.

  Exporta também `AIChatComposer` e `AIChatTurn` (pra layout próprio) e
  os helpers `visibleTurns`, `isGenerating`, `lastAssistantId`,
  `tailSignature`, `aiChatStrings`, `roleLabel`, `turnTime`.

- **`onEditError` no `AIChatTurn`, ligado ao `onSendError` do painel.**
  Uma edição de prompt que rejeita preserva o rascunho no editor e
  reporta o erro, em vez de virar unhandled rejection — a mesma regra
  que o composer já seguia.

### Acessibilidade

- **O transcript é `role="log"` _sem_ `aria-live`.** Região viva sobre
  texto em streaming faz o leitor de tela reler a resposta a cada token.
  Os dois momentos que importam ("Gerando resposta", "Resposta
  concluída") são anunciados por um `role="status"` separado; o turno em
  andamento leva `aria-busy` e a resposta pronta é lida do log no ritmo
  de quem lê. O `axe` do jsdom não pega essa classe de erro — foi
  decisão de projeto, verificada no browser.

- **A linha de ações do turno fica sempre visível onde não existe
  hover** (`@media (hover: none)`). Ação escondida atrás de `:hover` num
  celular é ação inexistente: o primeiro toque cairia no que estiver
  embaixo.

### Responsivo

- **Medido no browser em 360×640, 390×844, 740×360 (celular em
  paisagem), 768×1024, 1440×900, 1920×1080 e 3840×2160.** Em toda
  largura: zero overflow horizontal na página e no transcript, composer
  sempre visível, tabela e bloco de código rolando na própria caixa.

- **A largura da coluna de leitura virou knob:
  `--tempest-ai-chat-width`** (default `48rem`), no lugar de `48rem`
  fixo em cinco regras. Coluna limitada é a resposta certa do celular
  até um desktop 1920, mas de 2560 pra cima a troca se inverte — 768px
  no meio de uma tela de sala é quase só espaço vazio, e só o app sabe a
  que distância a pessoa está sentada. Um valor move os turnos, o
  indicador de "pensando", as sugestões e o composer juntos.

  Tamanho de tipo **não** é resolvido no componente: escalar fonte pra
  TV é decisão de `typography.css`/`density.css`, e uma rampa local
  brigaria com os tokens que todo app tematiza.

- **Alvo de toque das ações do turno vai a 44×44 em `pointer: coarse`**,
  via hit-slop de `::after` que não move um pixel do que se vê — o mesmo
  truque que o `Button` usa nos tamanhos icon-only. 28×28 passa o piso
  de 24×24 da WCAG 2.5.8 mas fica abaixo dos 44×44 da 2.5.5, e são
  quatro botões lado a lado. Mesmo tratamento no botão de voltar ao fim
  do transcript.

  Confirmado com device de toque emulado (`pointer: coarse` e
  `hover: none` verdadeiros): a linha de ações fica com `opacity: 1` e o
  alvo efetivo mede 44×44.

### Performance

- **Só o turno que cresce re-parseia Markdown.** O elemento
  `<Markdown>` de cada turno é memoizado por `content`, e o React
  descarta o re-render de um filho referencialmente idêntico. Sem isso,
  um transcript de cinquenta turnos re-parsearia toda resposta já pronta
  a cada token da mais nova.

- **A dependência do efeito de rolagem não é a lista, é
  `tailSignature()`.** Streaming acrescenta ao _último_ turno; um app
  que mutasse esse objeto no lugar manteria a mesma dependência
  enquanto o texto cresce, e a visão pararia de seguir a resposta.
  Tamanho da lista + identidade do último turno + tamanho do texto dele
  cobrem as duas formas.

### Alterado

- **Budgets do `size-limit` acompanharam a nova superfície**:
  `styles.css` 26 → 28 kB, teto do barrel ESM 94 → 98 kB, CJS 113 →
  118 kB. Nova fatia medida: `{ AIChat }` com teto de 11 KB.

### Documentação

- **`AIChat` documentado em `components/advanced`** (PT-BR + EN-US), no
  padrão tutorial: mínimo funcional primeiro, streaming do zero com o
  laço de `fetch` + `ReadableStream` completo, tabela "você fez / o
  componente faz", raciocínio, ações por turno, sugestões, props e as
  decisões de projeto (resposta é Markdown / prompt é texto puro,
  resposta é documento e não bolha, por que o log não é `aria-live`).

- **Números medidos do README atualizados** — 3969 testes / 451
  arquivos, fatias e tetos remedidos com `npm run size`, incluindo a
  fatia do `AIChat`.

## [0.33.2] - 2026-08-02

### Corrigido

- **O leitor compacto roteava diferente do scikit-learn quando um valor caía
  exatamente no limiar de um corte.** O `sklearn.tree` converte a entrada
  para float32 antes de percorrer a árvore, então um limiar guardado como
  `5.099999904632568` — um valor float32 alargado — e uma entrada `5.1`
  comparam **iguais** lá e vão para a esquerda. Comparando em float64, a
  linha vai para a direita.

  Numa floresta de 20 árvores sobre o iris isso trocava o voto de uma árvore
  em 2 de 105 linhas: probabilidade errada por exatamente 0,05. A comparação
  agora usa `Math.fround`, igual ao Python.

  A fixture `iris_forest` foi escolhida deliberadamente entre as linhas que
  caem no limiar — verifiquei que ela **de fato** separa as duas regras
  (0,05 de diferença), porque fixture que não exercita o caso é guard
  decorativo.

### Documentação

- **"Antes de tudo: de onde vem o modelo"** abre a página `tabular`, com
  diagrama do fluxo e as duas metades — o Python que escreve a pasta e o
  React que a lê — ambas rodando como estão. Antes o primeiro exemplo já
  usava `/models/classifier.onnx` sem dizer de onde o arquivo saía, e o
  passo em Python só aparecia na terceira seção.
- Duplicação removida: o passo de export era ensinado duas vezes, com
  exemplos diferentes.
- `imaging`: o primeiro exemplo agora diz de onde vem o `file`.

## [0.33.1] - 2026-08-02

### Corrigido

- **A rota compacta exigia `onnxruntime-web` instalado — o oposto do que ela
  promete.** `src/tabular/assets.ts` importava o runtime no topo do módulo,
  então importar `tempest-react-sdk/tabular` num projeto sem o peer lançava
  `ERR_MODULE_NOT_FOUND`, mesmo para quem só ia usar o `CompactPredictor`.

  O runtime passou a entrar por `import()` **dinâmico**, dentro do
  `TabularPredictor.create` — o primeiro momento em que ele realmente
  existe para ser usado. `configureOrtAssets` guarda o caminho e o predictor
  o aplica na criação da sessão, então a API pública não mudou.

  Sem o peer, a rota ONNX agora falha com `ModelLoadError` dizendo
  `npm install onnxruntime-web` e apontando a alternativa compacta — em vez
  de um erro de resolução de módulo.

  **Achado instalando o pacote publicado num projeto vazio.** Nenhum teste
  pegou: todos importavam módulos folha diretamente, e a árvore de
  desenvolvimento sempre tem o peer instalado. Agora há guard
  (`peer-independence.test.ts`) travando import estático nos módulos que o
  barril alcança.

## [0.33.0] — 2026-08-02

## [0.32.1] — 2026-08-01

## [0.32.0] — 2026-08-01

### Adicionado

- **Três rotas para rodar sklearn no navegador, à escolha do app.** O custo
  não é o modelo: `onnxruntime-web` são **25,6 MB de WebAssembly** (6,0 MB
  gzipped) antes da primeira predição, contra 20 KB de uma floresta em ONNX.

  - **A — `CompactPredictor`, sem runtime nenhum.** Lê o formato `.tmc` que o
    `export_sklearn_to_compact` do `tempest-fastapi-sdk` escreve. Modelo
    linear é produto escalar, árvore é comparação encadeada: ~2 KB de leitor
    no lugar de 6 MB gzipped. Cobre linear, árvore, floresta, extra-trees,
    seus regressores e `StandardScaler`/`MinMaxScaler` em Pipeline; o que não
    cobre, **recusa exportar** em vez de aproximar.
  - **B — `.ort` com build mínimo do ORT.** Testado: o bundle padrão carrega
    `.ort` normalmente, então dá para preparar a rota antes de compilar o
    runtime sob medida. Documentado com a medição que evita a ilusão — o
    `.ort` **aumenta** o arquivo (526 B → 2.360 B); quem encolhe é o binário
    do runtime.
  - **C — ONNX padrão.** Continua igual, e é a escolha certa quando o app já
    carrega `onnxruntime-web` para outra coisa: custo marginal zero,
    cobertura total.

  `loadEdgePackage(url, { runtime: "auto" | "compact" | "onnx" })` escolhe.
  `"auto"` prefere a compacta quando o pacote a carrega. Pedir `"compact"`
  num pacote sem ela **dá erro dizendo isso**, em vez de baixar 25 MB de
  WebAssembly em silêncio.

  **As duas rotas devolvem o mesmo objeto, inclusive o tipo do rótulo.** O
  teste que fechou isso pegou uma divergência real: a rota compacta devolvia
  `"0"` onde o ONNX devolve `0`. O formato passou a gravar o dtype das
  classes do scikit-learn, e trocar de rota deixou de mexer no código do app.

  Testes cross-language: as fixtures são geradas pelo Python junto das saídas
  do scikit-learn, e o leitor JS reproduz rótulos idênticos e probabilidades
  em 5 casas nas 7 famílias.

  **Validado em Chromium real** (`e2e/tabular.spec.ts`, 5 casos contra o
  `dist`): a rota compacta **não busca nenhum `.wasm`** — provado pela
  timeline de recursos da página —, responde igual ao scikit-learn nas 7
  famílias e segue respondendo com o `fetch` derrubado. Medido lá: carga de
  **6,0 ms contra 579,6 ms** do ONNX e predição de **0,0035 ms contra
  0,0575 ms**, com o wasm servido localmente (sem rede, o piso).

- **Manifesto lê a procedência (`source`).** Pacote gerado pelo
  `edge_pipeline_from_pickle` do `tempest-fastapi-sdk` (v0.193.0) carrega o
  nome, o SHA-256 e a versão do scikit-learn que converteu o `.pkl`. Campo
  **opcional**, `schema_version` continua `1`: pacote sem ele carrega igual.
  O `.pkl` não viaja para o navegador — pickle é programa Python, não dado —
  mas o carimbo de origem viaja, e é o que rastreia um modelo numa aba de
  volta até a esteira de treino. A fixture dos testes passou a ser gerada
  por esse caminho.

- **`tempest-react-sdk/imaging` — processamento de imagem no navegador, para
  PWA em borda.** Sem dependência: é `createImageBitmap` mais canvas, com as
  armadilhas resolvidas. `resizeImage` (fit `contain`/`cover`/`fill`/`pad`,
  sem ampliar por padrão), `cropImage` (retângulo limitado à imagem),
  `rotateImage` (múltiplos de 90), `flipImage`, `compressToTarget` (busca
  binária de qualidade até caber num orçamento de bytes, e **reporta** quando
  não cabe em vez de lançar), `createThumbnails` (vários tamanhos numa
  decodificação só — decodificar é o custo, não escalar), `decodeImage`/
  `readImageInfo`, `encodeImage`, `supportsImageType`/`bestSupportedType`, e
  os hooks `useImagePreview` (revoga o object URL) / `useImageProcessing`
  (não escreve estado depois do unmount). Novo subpath `./imaging`, budget de
  5 KB.

  **Três achados medidos em Chromium e Firefox:**

  1. Foto de celular vem deitada — retrato gravado como paisagem mais etiqueta
     de rotação. O módulo decodifica com `imageOrientation: "from-image"`;
     medido: JPEG 120x60 com `Orientation=6` sai 60x120.
  2. Pedir AVIF onde não há encoder **devolve `image/png` sem erro**, nos dois
     motores. Por isso todo retorno traz o formato produzido, não o pedido.
  3. **A redução em passos foi implementada e depois apagada.** Xadrez de
     512 px reduzido para 32 px deu resultado idêntico ao `drawImage` único
     com `imageSmoothingQuality = "high"` (desvio padrão 0,0 nos dois),
     enquanto o caminho em passos custou 39,19 ms contra 0,13 ms numa foto
     4000x3000 — 300x mais, com três canvas intermediários. Benefício não
     mensurável a 300x o custo não é garantia, é peso morto.

  Os testes de pixel rodam em Chromium de verdade (`e2e/imaging.spec.ts`,
  10 casos contra o `dist` construído), incluindo um JPEG com segmento EXIF
  montado à mão para provar a orientação e a remoção do metadado no
  reencode. Os unitários em jsdom cobrem a geometria e os erros.

- **`tempest-react-sdk/tabular` — modelos de scikit-learn rodando no navegador,
  offline.** Contraparte da camada de borda do `tempest-fastapi-sdk`: o mesmo
  `.onnx` que `export_sklearn_to_onnx` produz, servido como asset estático e
  executado no cliente. `TabularPredictor` (resolve nome de entrada e qual
  saída é rótulo/score, valida largura da linha antes do runtime, `dispose()`),
  `useTabularPredictor` (carga assíncrona, cancelamento no unmount, liberação da
  sessão, `isReady`/`reload`), cache de modelo em Cache Storage
  (`fetchModelBytes` cache-first, `isModelCached`, `cacheModelBytes`,
  `clearModelCache`) e assets do runtime (`configureOrtAssets`, `ortAssetUrls`,
  `ORT_WASM_ASSETS`). `onnxruntime-web` continua peer opcional; novo subpath
  `./tabular` com budget de 6 KB.

  **Quatro achados medidos em browser real, não deduzidos** — cada um vira erro
  com instrução em vez de mensagem crua do runtime:

  - Importar `onnxruntime-web/webgpu` carrega um WebAssembly **sem o domínio
    `ai.onnx.ml`**, e a sessão nem abre (`No Op registered for
TreeEnsembleClassifier`). Modelos sklearn são feitos desses operadores, então
    o default é `["wasm"]` e o caso vira `UnsupportedGraphError`.
  - O ONNX Runtime Web **não embute o `.wasm`**, nem nos builds `.bundle`: sem os
    binários ao lado, falha com `Aborted(both async and sync fetching of the wasm
failed)`. Daí `ortAssetUrls` existir para o precache.
  - Rótulo int64 chega como `bigint` — `label === 1` dá `false` em silêncio e
    `JSON.stringify` lança. Convertido para `number`.
  - Export do `skl2onnx` com ZipMap (o default dele) devolve sequência de mapas,
    que o runtime web recusa ler; o erro aponta `export_sklearn_to_onnx`.

  **Pacote de borda (contrato entre os dois SDKs):** `loadEdgePackage` e
  `fetchEdgeManifest` leem o diretório que o `edge_pipeline` do
  `tempest-fastapi-sdk` publica (grafo + gzip + baseline + `manifest.json`).
  Trazem a **ordem das colunas do treino** — o campo que evita o erro que
  nenhuma checagem de runtime pega, features certas na ordem errada
  respondendo com confiança e errado — mais as classes por coluna de score e
  uma `version` derivada do conteúdo, para checar novidade sem baixar o
  modelo. `schema_version` mais novo que o leitor é recusado com instrução;
  campo desconhecido é ignorado. A fixture dos testes foi **gerada pelo
  próprio `edge_pipeline`**, não escrita à mão.

  Os testes do predictor rodam contra **modelos reais** exportados pelo
  `tempest-fastapi-sdk` (fixtures de ~1,5 KB) e conferem rótulo e probabilidade
  contra o que o scikit-learn prevê — mock testaria o contrato que eu escrevi, não
  o que o ONNX Runtime tem. O `dist` construído foi verificado num Chromium real,
  incluindo o caminho offline com `fetch` derrubado.

  `error.name` é string literal em toda a hierarquia: com `new.target.name` o
  build minificado reportava `error.name === "t"`.

- **Aba "Design de Software" na documentação** — 11 páginas bilíngues ensinando o
  desenho do app que consome o SDK: camadas de um app frontend e a regra da seta
  única, estrutura de pastas por feature, fluxo de dados (`apiClient` → serviço →
  Query → página → UI), onde mora cada estado, pensando em componentes, limites
  objetivos, tipagem forte, estratégia de testes, 15 anti-padrões com refactor e
  um checklist de revisão. Estilo tiangolo: motiva → código completo → explica →
  Recap.
- **Nav em 7 abas de topo** (`navigation.tabs` + `tabs.sticky`) com paridade de
  tema com o `tempest-fastapi-sdk`: paleta indigo de 3 estados, botões de
  editar/ver a página, `content.tabs.link`, `navigation.path`, diagramas mermaid
  nativos. As 12 entradas raiz antigas viravam 12 abas e lotavam o header.
- **Seção `Design` no `tempest doctor`** — a doc deixou de ser só doutrina. O CLI
  mede o projeto e reporta com arquivo e linha: arquivo acima de 150 (`.tsx`) /
  200 (`.ts`) linhas de código, corpo de função acima de 80, hook acima de 100,
  `<X>Props` com mais de 7 membros, função **exportada** com mais de 3
  parâmetros, `any` em posição de tipo, `@ts-ignore`, `fetch`/`axios` dentro de um
  `.tsx`, `catch` de corpo vazio e cor literal em `style={{ … }}`. Escaneia sem
  parser de TypeScript (o `doctor` roda em projeto que ainda não instalou nada):
  um mask que apaga comentário, string e regex mantendo offset e linha, e brace
  matching por cima dele.
- **Marcador `@tempest-limits <regra> — <motivo>`** como saída de emergência
  escrita. Estourar um limite é permitido; estourar em silêncio não. O `doctor`
  suprime a regra citada, conta os waivers, e **reporta o marcador sem motivo** —
  waiver sem explicação é exatamente o que ele existe pra evitar. Um
  `eslint-disable` de `no-explicit-any` já vale como waiver daquela linha: o
  mecanismo padrão ganha.
- **`tempest doctor --no-design` e `--no-css`** pra pular uma passada.

### Notas

- A seção `Design` **nunca** derruba o exit code do `doctor`: todo achado é
  `warn` ou nota. Limite é heurística, e reprovar CI por heurística é o caminho
  mais curto pra alguém silenciar a ferramenta — os gates duros continuam sendo
  `no-explicit-any` como `error` no ESLint e `tsc --noEmit`.
- Aninhamento de JSX e complexidade ciclomática **ficaram de fora** de propósito:
  as duas precisam de parser de verdade pra não acusar quebra de linha do
  Prettier. Continuam com o ESLint (`max-depth`, `complexity`).
- Calibrado no dogfood, e as duas primeiras versões das regras erravam: contar
  `className`/`children`/`...rest` como prop fazia todo primitivo do SDK parecer
  dois componentes, e `param-count` em helper privado pedia objeto nomeado pra
  função de loop apertado. Depois do ajuste, o app que o
  `create-tempest-app` gera sai com **zero achados**.
- O link morto `#codeblock` em `docs/components/advanced.md` foi corrigido —
  MkDocs só reporta anchor inexistente como `INFO`, então `--strict` passava.

## [0.31.1] — 2026-07-27

### Adicionado

- **Fatia de dashboard no `utilities.css`** (opt-in): `.tempest-dashboard`,
  `.tempest-widget` com spans `-half`/`-third`/`-quarter`/`-two-thirds`,
  `.tempest-widget-tall`, `.tempest-stat-row` e a moldura
  `.tempest-widget-frame`/`-header`/`-title`/`-body`. Fecha o item de "receita de página
  inteira" do backlog de CSS — e é **só CSS**, nenhum componente novo: layout de página
  não precisa de componente pra ser dono dele.
- **As colunas reagem ao contêiner, não ao viewport** — primeira vez que o SDK usa
  `@container`. Medido no browser com viewport de 1360px: o mesmo dashboard dentro de um
  painel de 440px vira **coluna única**; com 660px o `-third` e o `-half` dividem a linha;
  com 1060px o `-two-thirds` fica em `span 8` ao lado do `-third` em `span 4`. Media query
  daria o span de desktop pro painel de 440px, e cada widget viraria uma coluna de texto
  amassado — mesmo motivo pelo qual o `Masonry` observa o contêiner.
- **Widget começa em largura total** (`grid-column: 1 / -1`), porque é o estado em que ele
  passa a maior parte da vida; os spans abrem conforme o contêiner ganha espaço.
- `min-height: 0` no `-body`: filho de grid tem `min-height: auto`, então um canvas que
  reporta altura intrínseca grande empurraria a linha em vez de caber nela, e o dashboard
  ganharia barra de rolagem que ninguém pediu.

### Corrigido

- **`.tempest-page` colapsava pra largura do conteúdo dentro de um flex row** (painel de
  preview, split view): sendo flex item, dimensionava pelo conteúdo — o dashboard ficou em
  ~200px com o pai em 500. Ganhou `width: 100%`, igual `.tempest-container` já tinha; em
  fluxo normal a declaração não muda nada. Achado montando a receita na gallery, no
  browser — jsdom não calcula layout, então nenhum teste pegaria.

## [0.31.0] — 2026-07-27

### Adicionado

- **`FilterBar` — filtros de lista com chips e editor**, e o **último item da lista P2**:
  a fila de componentes zerou. Combinados com **E**, achatados.
- **É E achatado, não árvore com OU, e a doc diz o teto**: grupos aninhados
  (`(a OU b) E c`) exigem UI de árvore com operador por nó e outra serialização —
  tentar ser os dois produz um builder desengonçado justamente no caso de 95%.
- **O conjunto cabe na URL e volta dela**: `filtersToSearchParams` /
  `filtersFromSearchParams`, com teste de round-trip. Filtro que não sobrevive a reload
  é filtro que a pessoa redigita toda vez que abre um link que alguém mandou.
- **O que não parseia é descartado, não adivinhado** — operador que o campo não oferece,
  campo desconhecido, `between` com uma ponta só. URL editada à mão é a forma normal
  desse dado chegar, e renderizar chip que o backend não avalia mostraria uma lista que
  não corresponde ao que o chip afirma.
- **O chip lê em palavras com o label da opção** ("Status é Pago", não `paid`), e o botão
  de remover usa a mesma frase no `aria-label`: chip que diz uma coisa pra quem vê e
  outra pra quem ouve são duas verdades diferentes.
- Input segue o **campo**, não o operador (data ganha date picker mesmo no `between`);
  filtro incompleto só desabilita o Aplicar; trocar operador limpa o valor.
- **`Tour` — coachmarks guiados**: escurece a página, destaca um elemento por vez e
  explica. Penúltimo item da lista P2.
- **O elemento destacado continua clicável**, e é isso que faz um coachmark servir. O
  escuro são **quatro retângulos** em volta do alvo, não um overlay com buraco de
  `box-shadow`: sombra **não é hit-testável**, então o buraco feito assim não bloquearia
  clique nenhum — o resto da página continuaria clicável e o alvo, não.
- **O alvo é um seletor CSS, não um ref**: o tour pode ser declarado como dado (config,
  backend, ao lado da cópia) sem cada tela passar refs pra quem renderiza.
- **Passo com alvo ausente aparece centralizado**, não desaparece — recurso escondido por
  permissão é caso real, e sumir com o passo esconderia a mensagem em silêncio.
- **O card vira pro lado oposto** quando o preferido não cabe (mantém a relação de leitura
  com o alvo), tenta os outros lados depois, e vai pro **centro** quando nada cabe — card
  metade fora da tela é pior que card no meio, e isso acontece quando o alvo é mais alto
  que o viewport. Sempre clampado dentro da viewport.
- Teclado: setas andam, `Esc` sai — tratado **no card**, não na `window`, pra que um tour
  aberto sobre um modal não feche os dois. Card é `role="dialog"` + `aria-modal`, nomeado
  pelo título e descrito pelo corpo, com armadilha de foco e "Passo 2 de 5" visível.
  Entrou no sweep do `axe`.
- Tetos do barrel subiram com os dois componentes novos: ESM 91 → 94 kB, CJS 110 → 113 kB,
  `styles.css` 25,5 → 26 kB. Tetos de "ninguém importa isso" — nenhuma fatia importada
  mudou.
- Persistir "já viu" fica com o app (`open` + `onClose`/`onFinish`): a chave tem versão,
  escopo por usuário, e às vezes mora no backend.

## [0.30.0] — 2026-07-27

### Adicionado

- **`Markdown` — renderizar texto que veio de gente**, com parser próprio e **zero
  dependência**. Headings, parágrafos, listas (aninhadas e numeradas), citação, código
  cercado (via `CodeBlock`), regra, tabela GFM com alinhamento, e o inline usual.
- **A segurança é estrutural, não promessa de escape**: `dangerouslySetInnerHTML` **não
  existe** no componente. O parser produz árvore de nós, o render vira elementos React, e
  filho de React só pode ser texto — então `<script>` num comentário renderiza como os
  caracteres que a pessoa digitou. Não é "HTML sanitizado", **é texto**; por isso não há
  sanitizador nem lista de tags permitidas.
- **URL passa por allowlist de esquema**, não blocklist: link aceita `http`/`https`/
  `mailto`/`tel`/`sms` e relativo; imagem aceita os mesmos mais `data:image/` **raster** —
  `svg+xml` fica fora porque um SVG é documento e carrega script. Blocklist teria que
  enumerar `javascript:`, `JaVaScRiPt:`, `java\tscript:`, e erraria a que ninguém pensou.
  URL recusada mantém o **rótulo como texto**: apagar as palavras seria pior que apagar o
  link.
- **`#` vira `h2` por default** (`headingOffset`): um comentário dentro de página cujo `h1`
  é o título não pode emitir um segundo `h1`, e o componente nunca passa de `h6`.
- Dois bugs de parser pegos por teste antes do merge: **tabela de uma coluna** (`| --- |`)
  não era reconhecida porque o regex exigia duas, e **URL com parêntese balanceado**
  (`javascript:alert(1)`) deixava o `)` sobrando como texto.
- É **subconjunto de propósito**, e a doc diz o teto: sem HTML embutido, nota de rodapé,
  referência de link ou lista de tarefa. Quem precisa de CommonMark completo usa
  `react-markdown` + `remark` direto — 40 KB e cadeia de plugins que o SDK não paga.
- **`Masonry` — cards de altura desigual empacotados em colunas** com a borda de baixo o
  mais reta que o conteúdo permite. Mede os cards e joga cada um na **coluna mais curta**;
  `index % colunas` produz colunas desiguais no primeiro momento em que as alturas
  divergem, que é o único motivo pra usar masonry.
- **Não é uma linha de CSS de propósito**: `columns` do CSS quebra o card na fronteira da
  coluna, e `grid-auto-flow: dense` mantém cada linha na altura da célula mais alta — a
  borda serrilhada que se usa masonry pra evitar.
- **Breakpoints são do contêiner, não do viewport** (`ResizeObserver`): um masonry dentro
  de drawer é mais estreito que a janela, e media query daria três colunas com 300px.
- Cada card é observado individualmente, então **imagem que carrega depois re-distribui** —
  altura medida na montagem erra exatamente nesse caso. O primeiro paint usa peso 1 pra
  todos, então nunca aparece vazio.
- A ordem de leitura desce a coluna, e a doc diz isso na cara: é layout pra item
  **independente**; se o item 2 precisa vir depois do 1, o que se quer é grid.
- **`Transfer` — dual list pra escolher um subconjunto** (permissões de um perfil, cidades de
  uma rota, colunas de um relatório). Dois painéis, quatro controles, busca em cada lado.
- **Estado é só os ids do lado direito; os painéis são derivados.** Guardar duas listas
  parece mais simples e deriva no primeiro momento em que o catálogo muda por baixo — uma
  permissão removida no servidor fica pendurada no painel que a tinha, e um id nos dois
  lados é um bug que ninguém vê.
- **"Mover todos" respeita o filtro ativo** — move o que você está vendo, não o painel
  inteiro. Era um bug real, pego por teste antes do merge: filtrar por `sao` e clicar
  movia as dez linhas.
- **Busca dobra acento nos dois sentidos** (`sao` acha "São Paulo" e vice-versa). Pra
  público PT-BR isso não é refinamento; um `includes` cru falharia na metade das buscas.
- Linha `disabled` não se move por **nenhum** caminho: a checagem vive no `applyMove`, não
  em cada um dos quatro botões. Marcações são limpas depois de mover, senão o próximo
  clique no botão oposto manda tudo de volta.
- A11y: controles ficam no meio pela grade mas **por último no DOM** (teclado vê o que
  move antes de poder mover), cada painel é uma `region` nomeada pelo título, e cada
  movimento é anunciado num `role="status"`. Entrou no sweep do `axe`.
- **`Chat` — thread de mensagens, e a mesma coisa serve de thread de comentários.** Primeiro
  item da lista P2. Agrupa por autor e por dia, marca o lado do usuário atual, mostra
  estado de entrega, quem está digitando, e traz o composer quando recebe `onSend`.
  Apresentacional e controlado como o resto do SDK: de onde vêm as mensagens (REST,
  `createWebSocket`, SSE) e como o insert otimista é feito ficam com o app.
- **A rolagem só pula pro fim quando o leitor já estava no fim.** Uma thread que sempre
  rola pra mensagem nova arranca quem está lendo o histórico, toda vez que qualquer
  pessoa digita. Verificado no browser real: lendo o topo, três mensagens chegaram e a
  posição não se moveu.
- **Bloco quebra por autor, por dia e por intervalo (`groupWindowMs`, 5 min).** Repetir
  avatar e nome em cada linha de uma rajada vira lista de recibos; juntar uma resposta de
  uma hora depois colocaria um timestamp só em mensagens separadas por uma hora.
- **Estado de falha com retry.** A bolha que falhou mantém o **texto legível** — borda e
  meta em vermelho, não o fundo inteiro — porque reler a mensagem é o que a pessoa faz
  antes de decidir reenviar. Sem isso, o usuário redigita o que já está na tela.
- **`ChatComposer` exportado à parte**, e **não controlado de propósito**: rascunho de
  chat muda a cada tecla, e subir isso pro estado do app re-renderiza a thread inteira
  por caractere. `Enter` envia, `Shift+Enter` quebra linha, e `Enter` **durante composição
  de IME não envia** — compondo japonês ou coreano essa tecla confirma a palavra
  candidata, e enviar ali publica meia palavra.
- **`onSend` que rejeita não vira unhandled rejection.** Re-lançar de dentro de um handler
  de evento DOM apareceria como rejeição não tratada — ruído no console e hit no crash
  reporter, sem nada que o usuário possa fazer. O rascunho fica no campo (o sinal visível)
  e o erro vai pro `onError`/`onSendError`.
- A11y: thread é `role="log"` + `aria-live="polite"`, com `tabIndex={0}` porque área que
  rola sem nada focável dentro é inalcançável por teclado; estado de entrega vai em texto
  via `VisuallyHidden`, não só no glifo ("✓✓" não é lido). Entrou no sweep do `axe`.
- **O timestamp na bolha própria reprovava contraste — pego pela CI, não em revisão.** A
  `--tempest-text-subtle` é resolvida contra o fundo da página e da superfície; sobre
  `--tempest-primary-soft` ela é outro composto, e o browser real mediu abaixo do piso de
  **texto** (4,5:1). A meta row passou pra `--tempest-text-muted`, e dentro da bolha
  tingida usa o foreground da própria bolha (`--tempest-primary-on-soft`). O que
  de-enfatiza ali é o **tamanho**; a cor ainda tem que passar. Mesma armadilha dos tokens
  de sintaxe do `CodeBlock`.
- Tetos do barrel no `size-limit` subiram com os quatro componentes novos: ESM 86 → 91 kB,
  CJS 104 → 110 kB, e o `styles.css` 24 → 25,5 kB. São **tetos explícitos** de "ninguém importa isso" — o que o app paga
  de verdade continua medido por fatia importada, e nenhuma fatia mudou.
- Gallery ganhou a section `Chat` com três exemplos: thread viva (insert otimista +
  digitando + resposta), mensagem que falhou, e thread de comentários.

## [0.29.1] — 2026-07-27

### Corrigido

- **`tempest doctor` quebrava com stack trace em qualquer projeto no TypeScript 7.** O 7 é
  o port nativo: instala com o mesmo nome de pacote, mas o export `.` é um stub de versão
  — a API JS foi pra `typescript/unstable/*`, com outra forma. A CLI resolvia o módulo,
  concluía "tenho TypeScript" e chamava `ts.readConfigFile`, que não existe:
  `TypeError: ts.readConfigFile is not a function` e exit por exceção, no comando que as
  pessoas rodam primeiro. O `tempest fix` morria igual, na passada de alias.
- A detecção agora é por **feature**, não por resolução: o módulo só conta como usável
  quando expõe `readConfigFile`, `createSourceFile` e `forEachChild`. Achado num smoke
  install do pacote publicado, não em revisão — o repo do SDK tem TypeScript 6 e nunca
  exercitava esse caminho.
- **O `doctor` não perde as checagens de tsconfig no TS 7**: o `readTsconfig` ganhou
  parser JSONC tolerante (comentário de linha, comentário de bloco, vírgula sobrando)
  pro caso em que a API do compilador não está disponível. Sem isso, um tsconfig gerado
  pelo Vite — que vem com comentário — derrubaria `strict`/`jsx`/`moduleResolution` pra
  fora do relatório em silêncio. Marcador de comentário **dentro de string** é
  preservado, porque `paths` e `extends` legitimamente têm `//`.
- **Mensagens que dizem a verdade**: "typescript não instalado" era mentira sobre um
  pacote que está ali. Agora as passadas distinguem ausente de API indisponível, citam a
  versão, e o `doctor` ganhou uma linha `[i]` explicando que só os codemods (alias e
  `--extract-css`) ficam de fora — todo o resto do comando roda normal.

## [0.29.0] — 2026-07-27

### Adicionado

- **`tempest fix --extract-css` — o bloco repetido vira classe global, e o TSX é
  reescrito junto** (fecha a [#73](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/73)).
  A análise da 0.28.0 já apontava o caso; agora existe quem execute. A regra sai dos N
  CSS Modules, entra na folha global do projeto, e **cada `styles.x` que apontava pras
  cópias locais passa a apontar pra classe nova** — `className={styles.row}` vira
  `className="u-row"`, e dentro de um `cn(...)` vira `cn("u-row", …)`.
- **Continua opt-in, e é isso que ele é.** As outras passadas do `fix` removem o que
  está comprovadamente morto; esta decide que N telas passam a compartilhar uma classe
  e portanto **mudam juntas**. Decisão de acoplamento entre telas não é limpeza, então
  só roda com a flag — e o `--dry-run` mostra o plano inteiro antes de escrever.
- **Recusa-primeiro, sempre com motivo impresso.** Uma ocorrência só é movida quando:
  o seletor é uma classe sozinha fora de `@media` (mover pra fora mudaria **quando** a
  regra vale); nenhuma outra regra da folha menciona a classe (um `.row:hover` ficaria
  sem sujeito); o módulo continua com outra regra (senão o import vira morto, o ESLint
  o remove e as regras restantes **param de carregar**); a classe é lida só como
  `styles.row`/`styles["row"]` (`styles[key]` ou `Object.keys(styles)` tornam o módulo
  **opaco** e nada nele é extraído); a folha global existe **e** alguém a importa
  (escrever numa folha que ninguém carrega é no-op silencioso); e o nome novo não colide.
- **As chamadas são achadas com o `typescript` do projeto**, não com regex — `styles.row`
  dentro de comentário, template literal ou string não é uso, e regex não sabe a
  diferença. O alias do `tsconfig` é respeitado, então `@/components/Card.module.css`
  resolve igual. Sem `typescript` instalado, a passada avisa e não escreve nada.
- Flags novas: `--extract-css`, `--css-target <arquivo>` (default: a primeira de
  `src/styles/globals.css`, `src/globals.css`, `src/index.css`, …) e `--css-prefix <p>`
  (default `u-`). O parser de argumentos do `fix` passou a entender flag com valor —
  antes o valor cairia na lista de caminhos posicionais e o comando rodaria contra um
  arquivo só.
- **A análise é refeita do disco antes de extrair**, depois da passada de dedupe: cada
  edição aqui é um splice em offset gravado, e reusar o parse velho faria splice em
  posição que já não existe.

## [0.28.1] — 2026-07-27

### Corrigido

- **`urlBase64ToUint8Array` estourava `ReferenceError` dentro do service worker.** Ela
  chamava `window.atob`, e não existe `window` em escopo de worker — então a única
  função que o SDK expõe justamente pra quem monta um fluxo de inscrição próprio
  quebrava no lugar onde esse fluxo mais precisa dela: o handler de
  `pushsubscriptionchange`, que re-inscreve o dispositivo quando o navegador rotaciona
  a inscrição por conta própria. Agora chama `atob` como global, que existe nos dois
  escopos. Achado escrevendo a documentação de adoção, não em revisão de código; tem
  teste que decodifica com `window` stubado como `undefined`.

### Documentação

- **`docs/push.md` (+ `.en.md`) reescrita pra quem já tem app rodando.** A página
  ensinava o caminho felizes de um projeto novo e deixava de fora tudo que o adotante
  encontra primeiro. Novo: seção **"Adotando num app que já existe"** com checklist de 6
  passos e **três cenários de service worker** em abas (nenhum SW — com o
  `vite.sw.config.ts` do build separado; `vite-plugin-pwa` — só `injectManifest` deixa
  escrever o SW; SW próprio — duas linhas, e o aviso de que dois handlers de `push`
  mostram duas notificações).
- **Escopo do SW ganhou aviso `danger`** — SW com hash em `/assets/` não controla a
  home, então `navigator.serviceWorker.ready` nunca resolve e o `subscribe()` fica
  pendurado **sem erro no console**. É o modo de falhar mais comum ao ligar push num app
  com bundler, e a doc não citava.
- **Contrato com o backend documentado**: o JSON exato que chega no `onSubscribe`, as
  duas rotas, e a regra que faltava — **a chave natural é o `endpoint`**, não o usuário.
  Um usuário tem uma inscrição por navegador; backend que guarda uma por usuário
  desliga o desktop quando o celular se inscreve, em silêncio.
- **Seção de desinscrição, que era uma linha.** Ordem das chamadas (`onUnsubscribe`
  antes do `unsubscribe()` do navegador, pra não perder o `endpoint` se o backend
  falhar), **apagar pelo `endpoint`** — os exemplos ensinavam `api.delete("/webpush/my")`
  ignorando o argumento, o que só funciona com um dispositivo —, e as duas coisas que
  ninguém espera: `unsubscribe()` **não** revoga a permissão (`granted` ≠ inscrito), e
  **logout sem desinscrever entrega as notificações da conta anterior pro próximo
  usuário do mesmo navegador**.
- **"Manter a inscrição viva"**: handler de `pushsubscriptionchange` (o SDK não tem
  helper — são 15 linhas no seu `sw.ts`), `404`/`410` do push service como "apague a
  linha", e a armadilha da rotação de chave VAPID — como `subscribe()` reusa a inscrição
  existente, chamar ele depois de trocar a chave reenvia a inscrição velha e os envios
  seguem falhando com `403`.
- **`subscribed` começa `false`** (a checagem é assíncrona, o primeiro render não pode
  saber) e **`refresh()`** serve pro estado que muda fora do app — dois comportamentos
  reais que a doc não explicava e que produzem "bug" de botão piscando.
- Tabela de **troubleshooting** por sintoma, requisito de **HTTPS/localhost**, e o
  detalhe do iOS: sem `manifest.json` instalável, `isPushSupported()` dá `false` mesmo
  no Safari atual.
- `README.md`: a receita de Web Push passou a apagar pelo `endpoint` também.

## [0.28.0] — 2026-07-27

### Adicionado

- **Análise de CSS no `tempest doctor` e no `tempest fix`.** O ESLint não lê `.css` e o
  Prettier só reformata: entre os dois, CSS quebrado passava batido. Agora as duas
  ferramentas leem cada folha do projeto (CSS Modules incluídos) com um **scanner
  próprio, sem dependência** — nem postcss, nem stylelint — e reportam três classes de
  problema.
- **Sintaxe que o browser derruba em silêncio** (`✗`, reprova o `doctor`): `;` faltando
  entre declarações — que é o pior deles, porque `padding: 8px⏎margin: 0;` é **uma**
  declaração válida com valor `8px margin: 0` e o browser mata as duas sem dizer nada —,
  declaração sem `:`, valor vazio, bloco nunca fechado, `}` sobrando, comentário/string/`(`
  sem fechar, declaração fora de regra, `{` sem seletor. Nada disso quebra o build do
  Vite, e é exatamente por isso que custa uma tarde.
- **Semântica: CSS válido que ainda está errado** (`!`): declaração duplicada com o mesmo
  valor (a primeira é morta), declaração sobrescrita com valor diferente na mesma regra,
  seletor declarado duas vezes no mesmo contexto de `@media`, propriedade inexistente com
  sugestão da mais próxima (`bacground-color` → `background-color`), `@at-rule`
  inexistente, token `--tempest-*` que não existe, `var()` que ninguém define e não tem
  fallback, e regra vazia.
- **Sugestão de global sobre local repetido** (`i`) — a checagem que o CSS Modules **não
  pode** fazer por você: o escopo garante que `.card` de um módulo nunca colide com o de
  outro, e o preço é que nada te conta que os dois são idênticos. Bloco de ≥ 3 declarações
  repetido em ≥ 3 regras e ≥ 2 arquivos vira `global-candidate`; quando o bloco é um
  idioma que o `utilities.css` já entrega (`.tempest-row`, `.tempest-stack`,
  `.tempest-center`, `.tempest-cluster`, `.tempest-spread`, `.tempest-truncate`,
  `.tempest-grid-auto`, `.tempest-card`) o achado nomeia a classe. Agrupa por declaração,
  não por nome de classe. Também aponta valor literal que é **exatamente** o de um token
  — e só quando **um único** token tem aquele valor, porque `4px` é o valor de vários.
- **O `fix` remove três coisas, todas comprovadamente mortas**: declaração repetida com
  valor idêntico, regra que repete uma anterior declaração por declaração, e regra vazia
  em folha comum. Sempre a cópia **anterior** — CSS é last-wins, então remover a de baixo
  mudaria o resultado quando algo no meio mexe na mesma propriedade; remover a de cima não
  muda nada do que o browser computa. Em `.module.css` regra vazia é reportada e **nunca**
  removida: pode ser a classe-marcador que o JS referencia via `styles.x`. Folha com erro
  de sintaxe não é escrita — offset tirado de um parse adivinhado não serve pra splice.
- Novas flags e superfície: `tempest fix --no-css` pula a passada; `--dry-run` lista
  **todos** os erros e avisos (a cauda de sugestão fica limitada a 10) e virou a
  superfície de revisão do CSS; o `doctor` ganhou a seção **Stylesheets** com no máximo 6
  achados por severidade e o número do que ficou de fora.
- **A tabela de tokens é lida, nunca chumbada** — do `styles.css`/`utilities.css`
  instalado (ou do `src/styles/` quando a CLI roda de dentro do repo do SDK). Uma cópia
  dentro da CLI derivaria no primeiro token novo e passaria a acusar o código correto do
  app, que é pior do que não checar.
- **`var()` com fallback nunca é reportado** — `var(--tempest-card-padding, …)` é o
  idioma de knob do próprio SDK, e o fallback garante que renderiza. Essa única regra
  derrubou 43 falsos positivos quando a análise rodou no CSS do SDK.

- **`CodeBlock` — amostra de código com realce, número de linha e botão de copiar.**
  Dez gramáticas (`ts`, `js`, `tsx`, `json`, `css`, `html`, `bash`, `python`, `sql` e
  apelidos). O realce é **scanner de padrões, não parser**: reconhece comentário,
  string, número, palavra-chave e pontuação, e não sabe nada de escopo ou tipo. É teto
  escolhido — parser de verdade por linguagem é dependência do tamanho do resto do SDK.
  Onde não tem certeza, emite texto normal em vez de emitir errado; linguagem
  desconhecida vira bloco sem cor, que é resultado normal e nunca erro.
- **Tokens de sintaxe próprios, `--tempest-code-*`** — e essa foi a correção que só
  apareceu medindo no browser. A primeira versão reaproveitava a rampa de chart com o
  argumento de que ela "já é validada nos dois modos". Ela é — pro piso de **marca**
  (3:1). Cor de sintaxe é **texto** e precisa de **4,5:1**: medida como texto, uma
  palavra-chave em `--tempest-chart-1` deu 3,47:1 no escuro e uma string em
  `--tempest-chart-3` deu 2,03:1 no claro. Os dez tokens novos foram resolvidos em
  OKLCH contra **os dois fundos** em que podem cair — a superfície do bloco e a linha
  marcada depois que o realce compõe sobre ela; resolver só contra a superfície deixava
  uma palavra-chave em 4,17:1 na linha marcada.
- `src/styles/colors.contrast.test.ts` lê o `colors.css` e reafere cada token nos dois
  modos contra os dois fundos, pra que uma edição futura de rampa não volte a baixar
  disso em silêncio.
- **O `<pre>` é sempre focável**, ao contrário dos outros contêineres de rolagem do SDK,
  onde a parada de tabulação é condicional. Um bloco de código não tem nada focável
  dentro e existe pra ser alcançado, lido e selecionado por conta própria.
- Número de linha é `aria-hidden` + `user-select: none`: selecionar o bloco no mouse e
  copiar devolve a fonte, sem os números. Verificado no browser lendo a seleção.
- O `\n` que separa as linhas é caractere de verdade e fica **fora** da caixa da linha.
  Dentro dela — a linha é `inline-block` — ele é consumido pelo próprio box e as dez
  linhas do exemplo foram parar lado a lado numa fileira só. Também só apareceu no
  browser.

- **`QRCode` — símbolo QR codificado no browser, sem dependência.** Um gerador
  remoto entregaria o conteúdo — link de pagamento, token de sessão, convite — a um
  terceiro; o encoder inteiro custa **3,2 KB brotli** importando `{ QRCode }`.
  Implementação completa da ISO/IEC 18004: seleção de modo, versões 1–40, os quatro
  níveis de correção, Reed-Solomon sobre GF(256), intercalação de blocos e os 8
  padrões de máscara com a função de penalidade da norma.
- **Validado contra um decoder independente, não contra si mesmo.** As tabelas da
  norma são transcritas à mão e uma entrada errada gera um símbolo perfeitamente
  plausível que escaneia como nada — comparar o encoder com ele mesmo confirmaria o
  erro de digitação. Os testes codificam e mandam o resultado pro `jsqr` (devDep):
  11 round-trips cobrindo URL, os quatro níveis, os três modos, UTF-8 com acento,
  emoji, payload com vários blocos de ECC e versão ≥ 7. No browser real, os 8
  símbolos da seção do gallery foram rasterizados em canvas e decodificados.
- **Preto no branco nos dois temas, de propósito** — a única parte do SDK que ignora
  os tokens. Leitor de QR espera escuro sobre claro; ligar os módulos em
  `--tempest-text` inverteria eles no dark mode e deixaria símbolo claro sobre fundo
  branco, que não lê como nada.
- Desenhado em **SVG num único path** com as corridas horizontais fundidas: um
  símbolo versão 10 tem 3 481 módulos, e um elemento por módulo custa tempo de pintura
  de verdade. Fica nítido em qualquer tamanho e imprime na resolução da impressora.
- `aria-label` default **nomeia o conteúdo** (`QR code: https://…`) — leitor de tela
  não escaneia, então o dado tem que chegar como texto.
- Conteúdo que não cabe nem na versão 40 lança `QRCapacityError` em vez de desenhar
  um símbolo truncado que escaneia errado.
- `encodeQR` e `matrixToPath` são exportados pra quem precisa desenhar por conta —
  canvas, PDF, etiqueta térmica.
- **`Sparkline` — mini-gráfico inline, na entrada raiz e sem recharts.** Uma coluna de
  tendência numa tabela não deveria obrigar o app a instalar uma biblioteca de gráfico
  inteira: são ~40 linhas de SVG. Três variantes (`line`, `area`, `bar`), tamanho e cor
  livres, ponto no último valor com anel na cor da superfície pra continuar legível em
  cima da linha.
- **`min`/`max` fixam o eixo, e é o que torna várias linhas comparáveis.** Sem eles cada
  sparkline se normaliza contra os próprios extremos — uma linha de 2 a 4 e outra de 200
  a 400 desenham exatamente a mesma forma. O erro não gera aviso nenhum: os gráficos
  ficam bonitos e mentem. A seção do gallery mostra as duas colunas lado a lado.
- **`role="img"` com a série descrita em palavras** (quantidade de pontos, direção,
  pontas, extremos). Um sparkline não tem eixo nem legenda pra servir de apoio: sem essa
  frase o leitor de tela chega nele e não lê nada. `valueFormatter` entra na descrição;
  `label` substitui quando o texto ao redor já diz o que está plotado.
- Valores não-finitos são filtrados antes de projetar — um `NaN` dentro de um atributo
  `d` anula o path inteiro **em silêncio**, e o gráfico some sem erro. Série achatada
  fica centrada em vez de colada numa borda, que é a leitura honesta de "não variou" e
  evita dividir por um domínio de altura zero.

- **Escalas contínuas de data viz — `sequentialScale` e `divergingScale`.** As 8 cores
  de série codificam **identidade**; heatmap e choropleth codificam **quanto**, e isso
  pede _um_ hue escalonado por claridade. Era a última lacuna da fatia de CSS no
  roadmap: escala contínua ainda era responsabilidade do app.
- Tokens novos: `--tempest-chart-sequential-1…7` e `--tempest-chart-diverging-1…9`
  (1–4 frio · 5 neutro · 6–9 quente), nos dois modos. **As rampas não foram escolhidas
  a olho**: os passos são calculados em OKLCH com claridade espaçada por igual — passo
  igual de dado parece passo igual de cor, o que não acontece espaçando em RGB — e
  validados por script em ambos os modos (claridade monótona, gap ≥ 0,06 entre passos
  adjacentes, hue único, ponta perto da superfície passando 2:1 no recorte ordinal).
- **Saem da raiz, não do `/charts`**: são matemática de token pura, sem recharts, e
  quem mais precisa delas — choropleth do `/br`, heatmap feito à mão — não tem motivo
  pra instalar recharts. Medido: **365 B brotli** importando da raiz, e o bundle não
  menciona recharts. O `/charts` re-exporta só por descoberta.
- Devolvem `var(--tempest-chart-…)` em vez de hex, então um heatmap pintado uma vez
  segue o tema. **Sequencial deixa o zero recuar** pra superfície de propósito (é o que
  "quase nada" deve parecer); `ordinal: true` começa no passo 3 pra quando cada passo é
  uma marca que alguém precisa ver.
- **Cada braço da divergente escala pelo próprio alcance**: num domínio assimétrico
  (−5 a +80) os negativos ainda usam o braço frio inteiro. Escalar os dois pelo mais
  largo colapsaria todo negativo no passo ao lado do meio e esconderia o sinal. O meio
  é cinza nos dois modos — meio colorido lê como terceira categoria em vez de "sem
  desvio".
- `createTheme` reescreve as duas escalas a partir do hue da marca, usando o `danger`
  do tema como polo quente pra "quente" e "ruim" não discordarem na tela. Sem cor pra
  derivar, não sobrescreve nada — os defaults validados sobrevivem em vez de virar
  chute.
- `scaleSteps` devolve a rampa inteira pra montar a legenda: sem faixa rotulada nas
  pontas ninguém converte cor de volta em número.

### Corrigido

- **Quatro tokens inexistentes no CSS do próprio SDK**, achados pela análise nova — todos
  `var()` **sem** fallback, ou seja, propriedade que resolvia pra nada em runtime:
  `--tempest-duration-normal` na transição do `Carousel` (não existe; virou
  `--tempest-duration-base`), `--tempest-primary-solid` e `--tempest-primary-on` no
  `.navbar.primary` (viraram `--tempest-primary` e `--tempest-primary-foreground`) e
  `--tempest-danger-on` no badge do `BottomNavigation` (ganhou o fallback `#fff` que o
  `NavigationRail` já usava, mantendo o knob).
- **`Table`, `VirtualList` e `ScrollArea` viraram alcançáveis por teclado enquanto rolam.**
  Um contêiner de rolagem cujo conteúdo não tem nada focável dentro é inacessível pelo
  teclado: o foco nunca pousa onde as setas rolariam, então quem navega assim **vê** a
  barra de rolagem e não tem como movê-la. Os três caíam nisso — tabela larga, lista
  virtual (linhas posicionadas em absoluto) e área de rolagem com texto puro.
- A parada de tabulação (`tabIndex={0}` + `role`/`aria-label`) aparece **só enquanto o
  transbordo é real** e some quando o conteúdo cabe. Colocá-la sempre poluiria a ordem
  de tabulação com um stop por contêiner na página, inclusive nos que não rolam.
  Verificado no browser: no `Table`, encolher pra 390 px cria a parada e as setas passam
  a rolar de fato (`scrollLeft` 0 → 80); voltar pra 1400 px remove.
- Novo hook público `useScrollOverflow(ref, axis?)` com a medição. Observa **a caixa e o
  conteúdo**: conteúdo cresce dentro de caixa parada e caixa encolhe em volta de conteúdo
  parado, e olhar só um perde metade das transições. Diferença de 1 px é arredondamento
  de layout, não transbordo.
- Nomes novos: `Table.scrollLabel`, `ScrollArea.scrollLabel` (default `"Área rolável"`) e
  `VirtualList.label`. Uma parada de foco que não anuncia nada é pior que parada nenhuma.

- **As duas fontes do mesmo token discordavam da direção no modo escuro.** O
  `colors.css` declara token 1 = passo mais escuro no dark (o que recua pra superfície
  escura), mas o `buildRamp` invertia e o `createTheme` escrevia token 1 = mais claro —
  então um tema **gerado** pintava todo heatmap invertido no escuro. Pego medindo os
  tokens no navegador, não em revisão: o `buildRamp` passou a devolver ordem de token
  (índice 0 = ponta "perto de zero", por modo), e tem teste amarrando o gerado ao que o
  `colors.css` declara.

## [0.27.0] — 2026-07-26

### Adicionado

- **`<ImageCropper>` — recorte com proporção fixa, par natural do `FileUpload`.** O
  frame fica parado e a imagem pana/zooma atrás dele: é o modelo que um fluxo de
  avatar ou de foto de documento quer, onde o app decide a proporção de saída e o
  usuário só escolhe o que cai dentro. Por construção não existe recorte fora da
  proporção — retângulo arrastável livre é outro componente.
- **Exporta os pixels naturais, não o preview.** O recorte é lido do tamanho original
  via canvas. Verificado no navegador com fonte de 480×320: o avatar 1:1 sai
  **320×320** e o 16:9 sai **480×269**, não os ~293 px que o preview media. É o erro
  mais comum em cropper caseiro. `maxSize` capa a maior aresta, porque uma foto de
  12 MP recortada pra um avatar de 96 px é megabyte de desperdício.
- **Borda vazia é impossível.** A imagem é sempre clampada pra cobrir o frame, em pan
  **e** em zoom — inclusive ao dar zoom-out, quando um offset que era legal deixa de
  ser. É o outro defeito clássico: arrastar até o frame mostrar fundo e assar a faixa
  transparente no arquivo exportado.
- Teclado de igual peso: setas movem (`Shift` move 4×), `+`/`-` dão zoom, `0`
  centraliza; roda do mouse também. A geometria mora em `crop-geometry.ts` como
  funções puras (`coverScale`, `clampOffset`, `computeCropRect`, `outputSize`), com
  teste próprio — `getContext` não existe no jsdom, então a matemática precisava ser
  testável fora do componente.
- `crop()` devolve `Promise<Blob | null>` e **nunca lança**: antes de carregar, sem
  contexto 2D ou com encoder recusando, o retorno é `null`. `File`/`Blob` viram object
  URL revogada na troca de fonte e no unmount.
- **Imagem sem tamanho intrínseco é rejeitada.** Um SVG sem `viewBox` decodifica bem e
  reporta `naturalWidth: 0` — aceitar isso habilitaria os controles sobre uma imagem
  com a qual a matemática de recorte não pode fazer nada. Pego na verificação no
  navegador, não em revisão de código.
- **`<Scheduler>` — agenda com grade de tempo.** O `Calendar` é seletor de data:
  responde "qual dia?". Este responde "o que tem nesses dias, e quando", o que exige
  estrutura diferente — eixo vertical de tempo, evento dimensionado pela duração e
  sobreposição resolvida em colunas. Visão de dia, de N dias ou de semana pelo mesmo
  prop (`days`).
- **Sobreposição é a parte que quase toda implementação erra.** Eventos sobrepostos
  são agrupados em **clusters de sobreposição mútua** e **todos no cluster
  compartilham a mesma contagem de colunas** — é isso que faz as larguras baterem.
  Coluna é reaproveitada assim que libera, e encostar não é sobrepor. Verificado no
  navegador: três eventos numa segunda usam **2** colunas (dois deles não se sobrepõem
  entre si), dois encostados na terça ficam com largura cheia, e na quarta a coluna
  liberada é reusada.
- **Horário local sem armadilha de DST**: o intervalo de dias é montado incrementando
  o **dia do calendário**, não somando 24 h em milissegundos — num limite de horário de
  verão o dia tem 23 ou 25 horas, e a aritmética de milissegundo duplicaria ou pularia
  data.
- **Evento cruzando meia-noite aparece nas duas colunas**, cada segmento clipado à
  janela visível do seu dia. Verificado: 23:00–01:00 rende um pedaço em 95,83% do
  primeiro dia e outro em 0% do seguinte.
- Faixa própria pra evento `allDay` (atravessando os dias que cobre, e não renderizada
  quando não há nenhum), linha de "agora" que só aparece se hoje está no intervalo e
  dentro da janela, `onSlotClick` com o instante já snapado e clampado — e que **não**
  dispara quando o clique caiu num evento. O layout é puro em `scheduler-layout.ts`,
  com 39 casos de teste próprios.
- **Dois defeitos de acessibilidade pegos no navegador, não em revisão.** O `axe` do
  jsdom não pinta, então não mede contraste: o horário do evento tinha `opacity: 0.85`
  sobre o fill e **reprovava AA** — o sweep do browser no `e2e.yml` acusou. A hierarquia
  agora vem de tamanho e peso, que não custam contraste. E a região que rola na
  vertical não era focável (`scrollable-region-focusable`), então quem usa teclado não
  conseguia rolá-la; virou focável com nome, como `group` e não `region` — um `region`
  nomeado é landmark, e duas agendas na mesma página seriam dois landmarks de nome
  idêntico.
- **Não é `role="grid"`**, e isso foi decisão forçada por evidência: grade ARIA exige
  filhos `row`, e os eventos são irmãos das colunas dentro de um único CSS grid — um
  wrapper `row` faria as colunas deixarem de ser itens do grid. O `axe` reprovou a
  primeira versão com `aria-required-children` + `aria-required-parent`. Cada dia é um
  `group` rotulado; o leitor de tela tabula os botões de evento e o nome do grupo dá o
  dia.

### Alterado

- **`tempest doctor` passa a servir projeto de terceiro que ainda não usa o SDK.** Era
  inútil exatamente onde deveria ajudar mais: num app React + Vite **saudável** que só
  não tinha adotado o SDK, ele dava **duas falhas e exit 1** por um único fato ("você
  não instalou isto ainda") e enterrava os achados acionáveis — sem lockfile, sem
  `@vitejs/plugin-react`, sem linter — no meio de avisos que eram só a opinião do SDK.
- Agora detecta o caso e roda em **modo genérico**. SDK ausente é `info`, não falha. As
  checagens que são convenção saem do relatório: alias `@/*`, `createViteConfig`, import
  do `styles.css`, o `src/main.tsx` esperado. O motivo do aviso de `moduleResolution`
  também deixa de citar subpath do SDK quando ele não está em jogo.
- Continua checando o que vale pra qualquer app: versão do Node, instância duplicada de
  React, dependência declarada e não instalada, peer não satisfeita, `@types/react`
  desalinhado, `strict`/`jsx`/`moduleResolution`, lockfile, ESLint/Prettier, `.env` no
  `.gitignore` e variável de cliente sem `VITE_`. E fecha com uma seção de **como
  adotar** — auditar o projeto de alguém e não dizer qual é o próximo passo lê como
  anúncio.
- SDK **instalado mas não declarado** no `package.json` passou de falha a aviso: é
  drift de declaração, não app quebrado.
- **O `doctor` ganhou testes** — não tinha nenhum. 15 casos rodam o CLI de verdade como
  subprocesso contra fixture em disco, porque o que mais importa nele é o **exit code**,
  e só executando como o usuário executa isso é testado.

## [0.26.1] — 2026-07-26

### Adicionado

- **`tempest doctor` detecta cópia dupla de `lucide-react`.** Checagem **separada** da
  de instâncias duplicadas de React e libs com estado, porque a falha é de outra
  natureza: duas cópias de lucide não quebram hooks nem contexto — elas duplicam bytes
  e, o que é grave, deixam as **tabelas de slug geradas** do `/icons` apontando pra
  exports que a cópia mais antiga não tem. Três sinais: avisa quando o `package.json`
  do app declara lucide numa faixa diferente da do SDK (a **causa**), avisa quando
  existe cópia aninhada sob `node_modules/tempest-react-sdk/` (a **prova**), e
  **reprova** (exit 1) quando a versão instalada é mais antiga do que as tabelas
  exigem — esse é o caso que quebra o build com `… is not exported by lucide-react`
  apontando pra dentro do SDK, onde a causa é difícil de achar.
- A mensagem cobre o único caso em que declarar lucide está certo: **pnpm** com
  isolamento estrito, e aí apontando a faixa do próprio SDK. Declaração com faixa
  idêntica sai como `info`, não aviso — é redundante, não quebrado.
- A lógica mora em `bin/lib/doctor/lucide.mjs` como função pura, então tem teste: o
  `doctor` não tinha nenhum até aqui, e um diagnóstico que erra o veredito é pior que
  não existir.

## [0.26.0] — 2026-07-26

### Adicionado

- **`tempest-react-sdk/icons` — os 1997 ícones do lucide endereçáveis por slug.**
  Os 23 slots de ícone dos componentes aceitam só `ReactNode`, então nome que chega
  pronto (menu servido pela API, campo de CMS, tabela de configuração) não tinha
  resposta dentro do SDK. A saída de fora era o `DynamicIcon` do `lucide-react`, e ela
  é destrutiva: o mapa `dynamicIconImports` é um módulo de 116 KB com **uma chamada
  `import()` por ícone**, então o bundler é obrigado a criar ~1997 fronteiras de chunk
  — enxurrada de requisições em dev, milhares de arquivos minúsculos no build. Ele
  ainda resolve o ícone num `useEffect` (primeiro paint sempre sem ícone, layout
  pulando) e **lança** em nome desconhecido, justamente no caso em que o nome vem de
  fora.
- **Dois caminhos, um componente.** Slug **literal** (`<Icon name="save" />`) é achado
  em tempo de build pelo plugin `tempestIcons()` e vira import estático comum — **zero
  requisição extra**. Slug de **runtime** carrega **um shard por letra inicial**: no
  máximo 25 requisições, nunca uma por ícone. Renderizar ~130 ícones diferentes na
  gallery pediu **9** chunks, verificado no navegador.
- Medido: `{ Icon }` custa **2,95 KB brotli** no bundle inicial; o maior shard (`s`,
  247 ícones) **19,2 KB** e o mediano ~2,4 KB, ambos sob demanda; os 25 shards somados
  dão ~124,5 KB (teto que nenhum app paga inteiro). A lista dos 1997 slugs
  (`iconNames`, ~5,7 KB) fica **fora** do custo do `<Icon>` — mora em módulo próprio,
  porque só um seletor de ícone precisa dela.
- **Slug inexistente nunca derruba a tela**: renderiza `fallback` (nada, por default) e
  emite `console.warn` uma vez por slug **só em dev** — e só quando o nome é realmente
  inexistente, nunca enquanto um ícone válido está carregando (`iconStatus` distingue
  `"loading"` de `"missing"` olhando se o shard da letra já chegou).
- Os **248 aliases depreciados** do lucide continuam resolvendo (`alert-circle` →
  `circle-alert`), então slug gravado no banco anos atrás segue renderizando. O alias
  resolve pro canônico **antes** de escolher o shard.
- Exports: `Icon`, `IconProvider`, `createIconRegistry`, `useIcon`, `preloadIcons`,
  `iconStatus`, `peekIcon`, `loadIcon`, `resolveIconAlias`, `isIconName`, `iconNames`,
  `iconAliases`, tipo `IconName` (união dos 1997 slugs — só tipo, custo zero, mas dá
  autocomplete e pega typo no `tsc`).
- **`tempestIcons()`** em `tempest-react-sdk/vite`, ligado por default no
  `createViteConfig` (`icons: false` desliga). Varre a árvore de source no
  `buildStart` em vez de colher módulos no `transform`: depender da ordem de transform
  deixaria o módulo virtual carregar antes de todo consumidor ser visto, e o registro
  sairia curto num start frio de dev — silenciosamente, porque os slugs faltando ainda
  renderizam pelo caminho lazy.
- **`tempest gen icons`** no CLI, pra projeto que não usa Vite ou que prefere um
  arquivo versionado: mesmo scan, escreve um `createIconRegistry({…})` de verdade.
- **`<VirtualTable>` — tabela que aguenta 40 000 linhas numa grade rolável.** O
  `Table` renderiza tudo o que recebe e o `DataTable` pagina pra manter esse número
  pequeno; nenhum dos dois respondia "me mostre as 40 000 linhas de uma vez". Agora
  só a janela visível está no DOM: verificado no navegador, **20 `<tr>`** para
  `aria-rowcount=40000`, com `scrollHeight` de 1,6 M px.
- **Continua uma `<table>` de verdade.** A janela é feita com **duas linhas
  espaçadoras** (uma acima da fatia, uma abaixo) em vez de posicionar linhas com
  `position: absolute`. Absoluto colapsaria o layout de tabela: cada largura de
  coluna teria que ser calculada à mão e o elemento deixaria de ser uma tabela pra
  tecnologia assistiva. Com espaçadoras o browser continua fazendo o layout das
  colunas (larguras declaradas respeitadas: 110/200/160/130/130/120 px no demo) e o
  leitor de tela continua anunciando uma grade.
- **`aria-rowcount` na tabela e `aria-rowindex` em cada linha carregam os números
  reais**, não os da janela — sem isso o leitor de tela anuncia "linha 3 de 20"
  enquanto o usuário está na linha 5003 de 40 000. É o detalhe que quase toda tabela
  virtualizada erra. Rolando até a linha 30 000 no navegador: `aria-rowindex` de
  29997 a 30016, ainda 20 linhas no DOM.
- Cabeçalho fixo (`position: sticky`) com ordenação por coluna (asc → desc → sem
  ordem) expondo `aria-sort`, `onRowClick` por clique **e** por `Enter`/`Espaço`,
  `scrollToIndex` (rolar até a linha 30 000 na mão não é opção), `caption` como nome
  acessível, e `emptyMessage`.
- `table-layout: fixed` + `border-collapse: separate` não são detalhe estético:
  layout `auto` dimensiona as colunas pelas linhas que estão no DOM **agora**, então
  elas pulavam no meio da rolagem; e um `<th>` sticky dentro de tabela colapsada
  perde a borda de baixo ao rolar, porque a borda compartilhada pertence à célula que
  saiu.
- **`<NotificationCenter>` + `useNotificationInbox` — a metade que faltava do web
  push.** Um push mostra a notificação do sistema e **desaparece**: no que depende da
  UI do app, ela nunca existiu, e quem fechou o toast não tem onde reencontrar
  aquilo. O módulo `push` cuidava de assinar e receber; não havia inbox.
- **A ponte é uma mensagem, e ela precisava existir.** O service worker roda fora da
  página e não pode tocar em estado React. O worker faz `postMessage` e
  `useNotificationInbox` escuta por default — mais nada. Filtra por `type` (default
  `"tempest:notification"`) porque o canal de mensagens do SW é **compartilhado**: sem
  isso, um ping de progresso de sync ou um aviso de cache atualizado apareceria no
  inbox do usuário.
- O hook mantém a lista mais-nova-primeiro, deduplicada por `id` (re-adicionar um id
  **atualiza** em vez de duplicar) e limitada a `limit` (default 100 — um inbox
  alimentado por push cresce sem fim e mora em memória). Expõe `unreadCount`, `add`,
  `markRead`, `markUnread`, `markAllRead`, `remove`, `clear`.
- **Persistência ficou de fora de propósito.** Onde um inbox mora (servidor, Dexie,
  `localStorage`) muda por app, e um default errado seria pior que nenhum: `onChange`
  reporta toda mudança e `initialItems` lê de volta.
- **O painel é controlado e é só o painel.** Recebe a lista e emite intenção; monta
  dentro do `Popover`/`Drawer`/rota do app. Um componente dono do inbox **e** de uma
  estratégia de posicionamento serviria pra menos casos, não mais.
- **Abrir é ler**: ativar uma notificação chama `onMarkRead` junto com `onSelect` —
  senão todo app teria que lembrar de chamar os dois e o contador continuaria contando
  algo que o usuário já viu. Sem handler nenhum, as linhas viram texto puro em vez de
  botões: nada de alvo clicável que não faz nada.
- **Não lida não é só cor**: barra à esquerda + fundo tingido + `aria-current="true"`,
  porque cor sozinha não sobrevive a monocromia nem a daltonismo. Timestamp relativo
  em `<time dateTime>` (com `now` injetável, pra o demo e os testes serem
  determinísticos) e o controle de descarte nomeia a notificação
  (`aria-label="Descartar: …"`).

- **`<Kanban>` + `applyKanbanMove`** — quadro de colunas com cards que trocam de
  estágio, reordenável dentro da coluna e móvel entre colunas, por ponteiro **ou**
  teclado. A máquina de arrasto é o `useSortable`: o quadro não reimplementa nada
  disso, que era exatamente o motivo de o enabler existir antes do componente.
  `onMove` dispara uma vez por movimento confirmado e `applyKanbanMove` é o reducer
  (exportado porque todo consumidor precisa do mesmo — e é onde vive o off-by-one).
  Coluna `locked` recusa entrada mas deixa card sair.
- **`useSortable` ganhou suporte a grupos** (aditivo): `getItemProps(index, group)`,
  `getEmptyGroupProps(group)` para coluna vazia poder receber drop, `activeGroup`/
  `overGroup` no retorno, e `fromGroup`/`toGroup` no `onReorder`. Movimento que troca
  de grupo conta como movimento mesmo no mesmo índice — o card muda de coluna.

### Alterado

- **`lucide-react` apertado de `>=0.400.0` para `^1.26.0`.** A faixa antiga era frouxa
  demais pra sustentar tabela nome→ícone: nomes de export foram renomeados dentro dela
  (`CircleAlert` era `AlertCircle`), então uma tabela gerada contra 1.x pode
  simplesmente não existir em 0.4.x e o app quebra no build. O `examples/gallery` foi
  alinhado junto (pinava `^0.575.0`).
- **`npm run build` roda o `vite build` com heap de 6 GB.** A entrada `icons` empurra o
  rollup de tipos do API-Extractor acima do heap default do Node (~4,2 GB) e o build
  morria com `Reached heap limit`. É custo só de build — não afeta consumidor nem
  runtime.
- **O comparador de ordenação saiu do `DataTable` para `compareValues` em
  `utils/`.** Estava privado num componente, e o `VirtualTable` precisava do mesmo —
  duplicar significaria que "ordenado" passaria a querer dizer coisas diferentes em
  duas tabelas do mesmo SDK. Comportamento idêntico ao anterior; agora exportado no
  barrel para quem ordena listas fora de uma tabela.

### Corrigido

- **`useSortable` expunha o grupo por ref lido no render.** Mesmo defeito que as
  regras do React Compiler acharam no `RefreshIndicator`: ref não é reativo, então
  `aria-selected` e a classe do card dependiam de um valor pelo qual o React não
  re-renderiza. Grupo virou **estado**, com o ref apenas como espelho para a leitura
  síncrona do listener de `pointerup`. Na mesma linha, `commit` passou a **receber**
  os grupos em vez de lê-los de ref: ele acaba dentro dos props que o render
  distribui, e leitura de ref em qualquer ponto dessa cadeia é acesso em tempo de
  render.
- **`ref` do `useSortable` virou `setContainer`.** O nome antigo prometia um objeto
  legível quando é um **callback**, e as regras do Compiler sinalizavam todo
  consumidor por causa disso.
- **Contador mutável durante o render no `Kanban`.** O índice flat vinha de
  `flatIndex++` dentro do `map` — mesma família do `let timer` do `Tooltip`. Agora os
  offsets por coluna são derivados com `useMemo`, sem mutação: render replayado não
  retoma de contador meio-avançado.
- **Três defeitos de ARIA no quadro, achados pelo sweep `axe`**: `role="option"` não
  é permitido em `<article>`; `<header>` fora de elemento de seccionamento vira
  landmark `banner` (três colunas = três banners duplicados); e um `listbox` único no
  quadro reprova `aria-required-children`, porque o cabeçalho da coluna quebra a
  posse dos `option`. A estrutura final é **um `listbox` por coluna com cards**,
  nomeado pelo título — coluna vazia não é listbox, já que zero `option` também
  reprova.

### Adicionado

- **`tempest fix` converte import relativo pra `@/`.** O `@/` era a convenção do
  scaffold e do `doctor`, mas nada no ferramental convertia pra ela: nem o ESLint
  nem o Prettier reescrevem caminho de módulo, então `../../services/api` sobrevivia
  a quantos `fix` você rodasse, e o projeto acumulava duas convenções (arquivo novo
  com `@/`, arquivo antigo com `../`). A regra é uma só — **nenhum import sobe de
  diretório**: todo specifier que começa com `../` **e** resolve dentro da base do
  alias vira `@/…`; irmão (`./x`) continua relativo, porque já diz "isso mora aqui
  do lado"; e caminho que resolve **fora** da base fica intacto (é isso que protege
  `../../../vite.config`).
- A conversão roda **antes** do `eslint --fix`, não depois: trocar o specifier muda
  o grupo de ordenação do `simple-import-sort`, então na ordem inversa o resultado
  sairia desordenado e só o `fix` seguinte arrumaria.
- Alcança `import`, `export … from`, `import type`, `import()` dinâmico,
  `vi.mock`/`vi.doMock`, e `@import`/`url()` em `.css` (o Vite resolve alias em
  stylesheet também). Usa a AST do **`typescript` do próprio projeto**, então string
  parecida com caminho em comentário, template literal, variável ou `import()`
  interpolado nunca é reescrita — e `require()` fica de fora por decisão.
- **O alias vem do `tsconfig.json`, não é chumbado**: prefixo e base saem de
  `compilerOptions.paths`, seguindo `extends` e aceitando JSONC, então `~/*`, `#/*`
  e base `app/` funcionam. **Sem `paths` declarado a conversão não roda** — adivinhar
  `@` → `src` só porque existe um `src/` geraria import que não resolve (o
  `examples/gallery` deste repositório é exatamente esse caso: tem `src/` e nenhum
  alias). O comando avisa apontando o conserto e segue pro ESLint sem tocar em nada.
- Flags novas do `fix`: `--dry-run` lista arquivo, linha e antes/depois sem escrever
  e sem rodar ESLint/Prettier; `--no-alias` reproduz o comportamento anterior.
- **`useSortable` + `moveItem` — a primitiva de drag & drop que faltava.** Não
  havia nada de DnD nos 45 hooks, e isso bloqueava três itens do roadmap de uma vez
  (Kanban, reordenar lista, ordenar fila de upload). O hook cuida **só** da
  interação: ponteiro unificado (mouse/toque/caneta) com pointer capture, e
  `onReorder` disparando **uma vez** por movimento confirmado — nunca durante o
  arrasto, porque aí uma lista controlada re-renderizaria a cada `pointermove` e os
  índices mudariam debaixo do próprio arrasto. Você desenha o preview com
  `overIndex` e aplica a mudança com `moveItem` (helper puro, não mutante).
- **Caminho de teclado de igual peso, não um extra**: `Espaço` pega, setas movem,
  `Espaço`/`Enter` soltam, `Escape` cancela — mesmo estado, mesma confirmação, mesmo
  `onReorder` do caminho de ponteiro. Reorder que só funciona arrastando exclui
  quem navega por teclado, e é onde a maioria das implementações falha. A semântica
  é `role="listbox"` + `role="option"` + `aria-roledescription` (localizável).
- O hit-test lê os **rects vivos** dos filhos `[data-sortable-index]` em vez de
  supor altura fixa, então linha de altura variável funciona. Mudança em
  `itemCount` no meio de um arrasto **cancela** o arrasto: a lista não tem mais os
  índices em que ele se baseava, e confirmar moveria a linha errada.

### Corrigido

- **`tempest lint`/`format` tratavam flag como caminho.** Os três comandos
  repassavam a cauda do argv inteira como lista de caminhos, então
  `tempest lint --max-warnings 0` contava a flag como caminho e o ESLint rodava com
  a flag e **sem padrão de arquivo**. Agora flag e caminho posicional são separados:
  o caminho continua default `.`, e as flags são repassadas pro binário.
- **O `doctor` sumia com a seção TypeScript em silêncio.** A leitura do
  `tsconfig.json` era `JSON.parse` puro dentro de um `try/catch` que devolvia `null`,
  então comentário no JSON (JSONC, que o `tsc` aceita) fazia o `doctor` pular a
  seção inteira sem dizer nada, e `paths` herdado via `extends` aparecia como "sem
  alias". Passa a ler pela API do compilador, com a cadeia de `extends` mesclada e
  os valores mantidos crus (`"bundler"`, `"react-jsx"`) em vez de normalizados pra
  enum numérico.

## [0.25.0] — 2026-07-25

### Corrigido

- **Tema gerado reprovava contraste AA.** O sweep `axe` no browser (que roda no
  `e2e.yml`, ao contrário do sweep em jsdom — jsdom não pinta, então não mede
  contraste) reprovou o chip `+N` do `AvatarGroup` e o label ativo do `Stepper`
  nos temas gerados. A causa não era o CSS dos componentes: os pares de token
  afinados à mão dão 6.2:1, mas o **ramp neutro gerado** dava 4.2:1 — e caía para
  3.5:1 quando eu tentei corrigir tirando a ancoragem. O erro de fundo era usar
  **uma única curva de lightness** para marca e para neutro: medindo as escalas do
  `colors.css` em OKLCH, a neutra é bem mais larga (`0.982 → 0.210`) que a de marca
  (`0.966 → 0.251`), porque neutro carrega superfície quase branca e texto quase
  preto. Agora existem duas curvas, ambas com os valores **medidos** das escalas
  embutidas, e a neutra não é ancorada (ancorar comprime exatamente a faixa que ela
  precisa ter larga). `createColorScale` ganhou as opções `neutral` e `anchor`.
- **O guard que faltava**: um teste percorre os 6 presets e assere
  `text-muted`/`surface-3` ≥ 4.5:1, `text`/`surface-3` ≥ 7:1 e `text`/`bg` ≥ 7:1.
  Sem ele, esse tipo de regressão só aparecia no CI — e o docstring da curva antiga
  ainda afirmava estar "afinada contra as escalas do colors.css", o que não era
  verdade.

- **`<Tooltip>` deixava de cancelar a abertura pendente.** O handle do timer vivia
  num `let` no corpo do componente, e esse binding é **recriado a cada render** —
  então qualquer re-render entre o `mouseenter` e o `mouseleave` (update do pai,
  mudança de estado em outro lugar) descartava o handle, o `clearTimeout` cancelava
  nada e o tooltip abria com o ponteiro já fora. Virou `useRef` + cleanup no
  unmount. Achado pela regra `react-hooks/immutability`, e coberto por um teste de
  regressão que **falha** na implementação antiga (verificado apontando o teste
  para a versão anterior do arquivo).
- **`<RefreshIndicator>`: `engaged` saía de um ref lido no render.** Ref não é
  reativo, então a classe renderizada dependia de um valor pelo qual o React nunca
  re-renderiza — só parecia certo porque os handlers de toque também chamavam
  `setPull`. Agora é estado de verdade.
- **`useAudio` criava o player durante o render.** `if (!ref.current) ref.current =
createAudioPlayer()` é efeito colateral em tempo de render; virou inicializador
  de `useState`, que roda exatamente uma vez. De brinde o valor deixou de ser
  nullable, e as duas `useCallback` que dependiam dele ganharam a dep que faltava.

### Alterado

- **Regras do React Compiler ligadas** (`eslint-plugin-react-hooks` v7 completo).
  17 sites que escreviam o "latest ref" no corpo do hook passaram a escrever em
  `useEffect` — legítimo aqui porque quem consome esses refs são subscriptions,
  timers e handlers, que só disparam depois do commit.
- **Regras escopadas a código de produto.** Teste e gallery ficam de fora das
  regras do Compiler: um teste escreve em ref e faz stub de global justamente pra
  simular ambiente que o componente não controla, e sinalizar isso é ruído, não
  segurança. O par clássico (`rules-of-hooks`, `exhaustive-deps`) continua valendo
  em todo lugar. Isso derrubou o volume de 91 para 53 diagnósticos antes de
  qualquer refatoração.
- **5 hooks ficam explicitamente exentos**, com o porquê no próprio arquivo:
  `useStableCallback` (mover pra effect abriria janela de staleness de um commit
  num primitivo que outros hooks usam — o caso de uso do futuro `useEffectEvent`),
  `useDeepMemo` (o cache é ref lido e escrito no render, e a escrita é idempotente,
  então replay de render não muda resultado), `usePrevious` e `useIsFirstRender`
  (o acesso ao ref no render **é** o contrato), e `usePushSubscription` +
  `Tooltip` (o ref é lido dentro de callback diferido, não no render).
- **`set-state-in-effect` fica desligada por ora**, com a justificativa no próprio
  `eslint.config.js`: são 19 sites em 18 arquivos que semeiam estado a partir de
  sistema externo (media query, storage estimate, geolocalização, install prompt,
  status de socket…). Cada um precisa de decisão própria — derivar, migrar pra
  `useSyncExternalStore`, ou manter com justificativa — e juntar esse julgamento na
  mesma mudança que ligou as regras deixaria os dois irrevisáveis. O follow-up
  religa como `error`.

### Corrigido

- **`createTheme` não entregava a sua cor de marca.** O degrau `500` era forçado na
  lightness alvo da curva, então `primary: "#7c3aed"` voltava como `#9161fe` —
  mesma matiz, mesma croma, **re-clareado**. A doc até afirmava
  `theme.light["--tempest-primary-500"] // "#7c3aed"`, o que simplesmente não era
  verdade. Agora a escala é **ancorada** no `500`: a lightness da marca é o ponto
  fixo e as duas metades do ramp são reescaladas em volta dela, preservando a forma
  da curva e a monotonicidade — inclusive para marca muito clara (amarelo) ou muito
  escura (navy), que ganham um trecho mais curto do lado apertado. **Quem já gerou
  tema na 0.25.0 verá as cores mudarem** (para a cor certa).
- **Paleta de 6 cores virava 8 no gráfico.** `createTheme({ chart: [6 cores] })`
  escrevia `--tempest-chart-1..6`, mas o `resolveChartColors` seguia lendo até o
  `-8` e pegava os dois defaults embutidos do SDK — um gráfico com 7 séries saía
  com paleta misturada, 6 da marca + 2 sobras. O factory agora escreve
  `--tempest-chart-count` e o leitor para ali (clampado ao total de tokens
  existentes; contagem malformada é ignorada). Descoberto **olhando** a section
  nova do gallery: com o preset violeta, `chart-7`/`-8` continuavam laranja e teal.
- **`<Wizard>` tinha string de UI cravada em inglês.** O sufixo `(optional)` do
  passo opcional era hardcoded num SDK que tem i18n — no gallery em PT-BR aparecia
  “Opcional (optional)”. Virou a prop `optionalLabel`.
- **Gallery cortava demo largo no celular.** `.example` tem `overflow: hidden`, e
  como item de grid não encolhe abaixo do conteúdo por default, uma tabela com
  `min-width` empurrava a coluna e o conteúdo ficava **inalcançável** em 390px em
  vez de rolar. `min-width: 0` nos filhos do `.example-body` devolve a rolagem pro
  container do próprio demo — a mesma armadilha de flex/grid que a classe
  `.tempest-fill` documenta.

### Adicionado

- **4 sections novas no gallery** (37 → 41) cobrindo tudo que a 0.25.0 publicou e
  que não tinha demo: `createTheme` com troca de preset ao vivo + escala gerada +
  contraste medido + tokens de série; vitrine do `utilities.css`; `TreeView` +
  `Wizard`; `SignaturePad` + `Lightbox` + `AvatarGroup`. Efeito prático: essas
  features passam a ser exercidas pelo smoke Playwright do gallery no CI, e dá pra
  verificar pixel — foi assim que os quatro bugs acima apareceram.
- **README ganhou a seção de rebranding** — o `createTheme` era a feature principal
  da 0.25.0 e não tinha uma linha na vitrine que o npm renderiza.

### Corrigido

- **Outbox podia entregar fora de ordem.** `enqueuedAt` era `Date.now()` puro e é
  a chave de ordenação **tanto** do `listPending()` **quanto** do laço de entrega
  do `flush()`. Dois enqueues dentro do mesmo milissegundo — o normal num burst —
  empatavam, e o empate deixava a ordem para o índice: um `create` podia ser
  entregue **depois** do `update` que depende dele, e o servidor recebe uma
  atualização de registro que ainda não existe. Agora o timestamp é estritamente
  crescente por instância do motor (empate avança 1ms), então a fila é FIFO de
  verdade. Custo: o `enqueuedAt` pode ficar alguns milissegundos à frente do
  relógio durante um burst. Achado porque o teste "lists pending entries in enqueue
  order" falhava **de forma intermitente** — passava quando os dois enqueues caíam
  em milissegundos diferentes. O teste de regressão agora **congela** `Date.now()`,
  então o empate é garantido em vez de sorteado.

### Adicionado

- **`createTheme` — a marca inteira a partir de uma cor.** Trocar a marca exigia
  escrever ~30 valores só de `primary` (dez degraus × claro/escuro + os aliases
  de hover/active/soft) e acertar na mão a **inversão do ramp** no tema escuro.
  Agora `createTheme({ primary: "#7c3aed" })` deriva tudo: escalas de `primary` e
  `gray`, os quatro status (`-fg`/`-bg`/`-border`/`-solid`), tokens de gráfico,
  escala de radius e o focus ring. Devolve `{ light, dark, css }` — só as
  famílias passadas são geradas, então um tema é **patch** e não fork do
  `colors.css`.
- **A escala é derivada em OKLCH**, não em HSL: lightness em HSL não é
  perceptual, e é isso que faz uma paleta gerada parecer quebrada em algumas
  matizes (um amarelo e um azul com o mesmo `L` têm brilho bem diferente). A
  matiz e a croma da cor de entrada são preservadas, então marca discreta gera
  escala discreta em vez de ser "corrigida". Conversões expostas (`hexToOklch`,
  `oklchToHex`, `createColorScale`, `contrastRatio`, `relativeLuminance`,
  `readableForeground`) — zero dependência nova.
- **Contraste é medido, não convencionado.** `--tempest-primary-foreground` é
  escolhido por contraste entre branco e o cinza escuro (hardcodar branco
  produziria botão ilegível em marca clara — amarelo, lima, ciano), e
  `--tempest-primary-on-soft` desce no ramp até passar de 4.5:1 sobre a tinta
  soft. Isso saiu de um teste que falhou: o passo fixo `600` do emerald gerado
  parava em 4.41:1, e o azul embutido só alcança 4.37:1 no `500` — os dois
  reprovavam AA por um fio. `themeContrast()` expõe a medição pra quem quer
  assertar a própria marca no teste.
- **`applyTheme(theme)`** instala o tema num `<style id="tempest-theme">` que ele
  mesmo gerencia — idempotente, então um seletor de marca pode ser acionado à
  vontade sem empilhar folhas mortas no `<head>`. Retorna o disposer, aceita
  `id`/`target` (subárvore ou shadow root) e é no-op fora do browser.
  `readThemeToken(name, element?)` lê um token computado pra JS que não aceita
  `var()` (canvas, `<meta name="theme-color">`, libs de gráfico).
- **6 presets de marca** (`themePresets`: `tempest`, `violet`, `emerald`, `rose`,
  `slate`, `amber`) como **objeto de opções**, não CSS — dá pra espalhar e
  sobrescrever um campo. `getThemePreset(name)` devolve `undefined` para nome
  inválido, então um valor vindo de `localStorage` não quebra o boot.
- **Tokens de data viz** — `--tempest-chart-1` … `--tempest-chart-8` (categóricas,
  espaçadas por matiz) + `--tempest-chart-grid` / `--tempest-chart-axis`, com
  versão clareada no bloco dark.
- **`tempest-react-sdk/utilities.css` — camada de layout opt-in.** Os CSS Modules
  resolvem o **dentro** de cada componente; o que sobrava pro app era o **em
  volta** — casca de página, form de duas colunas, linha de ações, card, região
  que rola na horizontal. Todo app reescrevia esse CSS. Agora são ~50 classes
  prefixadas `tempest-`, escritas **só com tokens** `--tempest-*` (nenhuma cor
  literal, nenhum número mágico), então a camada acompanha o tema e o modo escuro.
  Primitivas: `container`, `stack`, `cluster`, `row`, `center`, `spread`,
  `grid-auto` (responsivo **sem media query**), `sidebar-layout`, `form-grid` +
  `form-span`, `fill`/`fixed`, escala de `gap`/`pad`, `truncate`/`clamp-2..4`,
  `card`/`panel`/`inset`/`divider`, `scroll-x`/`scroll-y`, `page` +
  `page-header`/`page-title`/`toolbar`, `aspect-video`/`aspect-square`,
  `visually-hidden`, `numeric` (tabular-nums), `busy`.
- **Ajuste por instância via custom property**, não por variante de classe:
  `--tempest-grid-min`, `--tempest-stack-gap`, `--tempest-sidebar-width`,
  `--tempest-container-width`, `--tempest-form-columns` etc. — `style={{
"--tempest-grid-min": "220px" }}` resolve sem escrever CSS.
- **Novo subpath `./utilities.css`** e um passo de build (`scripts/copy-css-assets.mjs`)
  que copia o arquivo pra `dist/` **sem** passar pelo grafo de módulos: o
  `cssCodeSplit: false` do Vite juntaria a camada dentro do `styles.css`, e ela
  precisa continuar separada pra ser de fato opt-in. Budget próprio no
  `size-limit`: **1.13 KB brotli** (limite 3 KB).

Fica **opt-in de propósito**: são nomes de classe globais, e um app que já tem
sistema de layout próprio não deve pagar por eles. E não é um Tailwind — a decisão
"CSS Modules + tokens é a estratégia de estilo dos componentes" segue de pé; isto
é ferramenta pro código do app, não um segundo caminho de estilizar o SDK.

Um teste de contrato guarda essas promessas (prefixo em toda classe, zero cor
literal, zero `!important`, só tokens `--tempest-*` referenciados, fora do
`index.css` e presente no `exports`) — sem ele a camada apodrece em silêncio.

- **`<TreeView>`** — árvore acessível para dado hierárquico (categorias,
  permissões por módulo, pastas, organograma), que era a lacuna mais óbvia do
  catálogo: os 104 componentes cobriam lista e tabela, e nada cobria hierarquia.
  Implementa `role="tree"` com **roving tabindex** — uma única linha tabulável, e
  as setas movem o foco dentro do widget; sem isso uma árvore de 500 nós
  adicionaria 500 paradas na ordem de tabulação da página. Teclado completo
  (`↓`/`↑`, `→` expande ou desce, `←` colapsa ou sobe pro pai, `Home`/`End`,
  `Enter`/`Espaço`), `aria-level` por profundidade, nós desabilitados pulados na
  navegação, expansão e seleção controladas ou não. `children: []` é **galho
  vazio** (mostra chevron, anuncia `aria-expanded`); folha é `children` ausente.
  O chevron é decoração `aria-hidden`, não um segundo controle focável — a linha
  já carrega o estado, e o clique nele expande sem selecionar.
- **`<Wizard>`** — fluxo multi-passo com validação por passo. O `Stepper` era só
  o **indicador visual**: índice ativo, gate antes de avançar, botão pendente e
  chamada de conclusão ficavam por conta de cada app. `validate` por passo aceita
  função sync ou async (`() => form.trigger([...])` é o caso típico), e um gate
  que **lança** conta como "não permitido" — um `validate` ligado a checagem de
  rede não deve deixar o usuário num fluxo meio-avançado quando a requisição
  falha. Pulo pra trás é livre; pulo pra frente valida **cada passo atravessado**.
  `content` aceita nó ou função que recebe os controles (`next`/`back`/`goTo`/
  `validating`), e `renderActions` substitui a linha de botões.
- **`<Stepper>` ganhou `description` por passo e `onStepClick`** (aditivo). O
  indicador continua **read-only por default**: num fluxo com gates, deixar pular
  livremente contradiz o motivo do fluxo existir.
- Os dois entraram no sweep de acessibilidade em jsdom (`axe`), sem violações.
- **`<SignaturePad>`** — captura de assinatura em canvas, pra comprovante de
  entrega, ordem de serviço e termo de aceite. Eventos `pointer` (mouse, dedo e
  caneta pelo mesmo caminho), traços guardados como **listas de pontos** e canvas
  redesenhado a partir delas — é o que torna `undo` possível: canvas guarda pixel,
  não histórico. O buffer é escalado por `devicePixelRatio` (sem isso o traço sai
  borrado no celular, o defeito clássico de canvas 1x), e a cor default é a cor
  **computada** do canvas, que o CSS liga em `--tempest-text` — então a tinta
  segue o tema em vez de ser preto fixo. Handle imperativo com `clear`, `undo`,
  `isEmpty`, `toDataURL` e `toBlob` (a doc recomenda `toBlob` pro upload: data URL
  é base64, ~33% mais bytes).
- **`<Lightbox>`** — visualizador de imagem em tela cheia com navegação. Overlay
  `role="dialog" aria-modal` com foco preso e rolagem da página travada, teclado
  completo (`Esc`, `←`/`→`, `Home`/`End`), contador, faixa de miniaturas e
  **pré-carregamento das vizinhas** via `Image()`, pra que `→` não pisque um
  quadro vazio. `alt` é obrigatório no item: galeria sem rótulo é inutilizável em
  leitor de tela. `loop` default `true` — num visualizador de foto, fim morto na
  última imagem é lido como bug mais vezes do que como limite.
- **`<AvatarGroup>`** — fileira de avatares sobrepostos com chip `+N`. Um único
  `role="group"` com um nome acessível, e o chip carrega a contagem restante, pra
  que o total não fique escondido do leitor de tela. Sobreposição ajustável por
  `--tempest-avatar-overlap`, proporcional ao `size` por default. O chip só é
  focável quando existe `onOverflowClick` — botão sem ação é ruído de tabulação.
- Os três (com exceção do `Lightbox`, que monta em portal) entraram no sweep de
  acessibilidade `axe`, sem violações.

### Corrigido

- **Gráficos ignoravam o tema.** O módulo `/charts` usava `DEFAULT_CHART_COLORS`
  **hardcoded em JS**: rebrandar o app via tokens não mexia em nenhuma série, e
  virar o tema escuro deixava cores de tema claro num canvas escuro. Os cinco
  gráficos agora resolvem `--tempest-chart-*` em runtime (`useChartColors`, que
  re-resolve observando `data-tempest-theme`); `colors` explícito continua
  ganhando e curto-circuita o observer. `DEFAULT_CHART_COLORS` passou a ser o
  **fallback** (sem `styles.css`, fora do browser, página sem os tokens).
- **A doc de charts ensinava algo que não funciona.** Ela sugeria
  `colors={["var(--tempest-color-primary)"]}`; recharts aplica cor como
  **atributo de apresentação** do SVG e navegador nenhum resolve `var()` ali —
  custom property só resolve em declaração CSS, então a série renderizava
  inválida (invisível). A seção foi reescrita (PT + EN) com o porquê e com o
  caminho certo (`resolveChartColors` / `readThemeToken`), e a coluna "default"
  das tabelas de props deixou de mentir.

## [0.24.0] — 2026-07-25

### Adicionado

- **Release sincroniza as três superfícies: git tag, npm e GitHub Release.**
  Havia 30 tags e 30 versões no npm contra **zero** GitHub Releases — quem
  chegava pelo repositório não tinha changelog navegável nem tarball por versão.
  O `release-npm.yml` ganhou, depois do publish: **guard de versão** (aborta se a
  tag não descrever o `version` do `package.json`, antes de publicar qualquer
  coisa), **read-back do registry** (o npm precisa servir a versão _e_ apontar
  `dist-tags.latest` pra ela, com retry pela propagação) e **criação do GitHub
  Release** com as notas extraídas da seção do CHANGELOG + tarball anexado —
  idempotente, então re-rodar a mesma tag edita o Release em vez de falhar.
- **`scripts/changelog.mjs`** — `notes <versão>` extrai a seção do CHANGELOG (só
  cai no `[Unreleased]` com `--allow-unreleased`, pra um backfill nunca colar as
  notas do ciclo seguinte numa tag antiga) e `close <versão> [data]` fecha o
  `[Unreleased]` numa seção datada. O `release.sh` chama o `close` no bump, então
  a tag que sai já carrega notas datadas.
- **`make releases-check`** (relatório tag × npm × Release, só leitura),
  **`make releases-sync`** e **`make releases-sync-dry`** (backfill dos Releases
  faltantes via `scripts/sync-github-releases.sh`, idempotente).

### Alterado

- **`react-router-dom@7` → `react-router@8`.** O advisory
  [GHSA-qwww-vcr4-c8h2](https://github.com/advisories/GHSA-qwww-vcr4-c8h2) (CSRF
  em modo RSC) cobre **todo** o intervalo `7.12–8.2` e a linha `react-router-dom`
  **parou no 7.18.1** — não existe `react-router-dom@8`, as bindings de DOM
  passaram a morar no próprio `react-router`. Como o SDK já re-exportava a
  superfície inteira (`Link`, `Outlet`, `useNavigate`, …), a troca é interna:
  quem importa de `"tempest-react-sdk"` não muda uma linha. **Quem importava
  `react-router-dom` direto** no app precisa trocar o especificador para
  `react-router` (a API é a mesma). O advisory nunca alcançou o SDK — modo RSC
  não é alvo (client-only), mas poluía o `npm audit` de todo consumidor.
- **Tooling atualizado até o topo**: Vite 7 → **8**, `@vitejs/plugin-react` 5 →
  **6**, `vite-plugin-dts` 4 → **5** (a opção `rollupTypes` virou `bundleTypes` e
  o `@microsoft/api-extractor` agora é dependência explícita), ESLint 9 → **10**,
  `@eslint/js` 10, `globals` 17, `eslint-plugin-react-hooks` 5 → **7**,
  `eslint-plugin-react-refresh` 0.4 → **0.5**, TypeScript 5.9 → **6.0**,
  `lucide-react` 0.575 → **1.26**, `@testing-library/jest-dom` 6 → **7**,
  `size-limit` 12 → **13**, `@types/node` 24 → **26**, Playwright 1.62. O peer de
  `vite` aceita `^8` e o de `@vitejs/plugin-react` aceita `^6`.
- **`npm audit` do app gerado: 0 vulnerabilidades** (era 8 highs). Validado
  scaffoldando um app do zero contra o tarball local, nos dois templates (base e
  `--pwa`): `npm install` limpo, `typecheck`, `lint` e `build` passando.
- **TypeScript 7 ficou de fora, e não por preguiça**: `typescript-eslint@8.65`
  declara peer `typescript >=4.8.4 <6.1.0`, então o 7.x derrubaria o lint com
  tipos. O 6.0.3 é o teto suportado hoje.
- **Templates (`template/`, `template-pwa/`) na mesma stack** — ESLint 10,
  TypeScript 6, Vite 8, `plugin-react` 6, `sharp` 0.35, React 19.2.8. O preset
  `reactHooks.configs.recommended` do plugin v7 (que passou a incluir as regras
  do React Compiler) fica **fora** por default: um app novo reprovaria no dia um.
  As duas regras clássicas (`rules-of-hooks`, `exhaustive-deps`) continuam ligadas
  e o resto é opt-in, comentado no `eslint.config.js` gerado.
- **`WebSocket` — `payload` agora é `string | Blob | BufferSource`** em
  `createWebSocket`/`useWebSocket` (era `string | ArrayBufferLike | Blob |
ArrayBufferView`). O lib DOM do TS 6 tirou `SharedArrayBuffer` de
  `BufferSource`, e `WebSocket.send` nunca aceitou SAB de fato — o tipo antigo
  prometia mais do que a plataforma entrega.
- **`tsconfig.json` sem `baseUrl`** — deprecado no TS 6 (erro `TS5101`), com
  `paths` passando a usar `./src/*`. O `tempest doctor` também passou a checar
  instância duplicada de `react-router`, além de `react-router-dom`.

### Corrigido

- **App gerado reprovava `npm run lint` no dia um.** Os fontes do `template/`
  nunca passaram pela própria regra `simple-import-sort/imports` que o template
  liga, então `npm run lint` num projeto recém-criado saía com 6 erros. Imports
  ordenados na fonte; app novo agora linta limpo.
- **Pre-commit quebrava com ESLint 10.** O v10 resolve o config **por arquivo**,
  então o `lint-staged` passava a achar o `template/eslint.config.js` e o
  typescript-eslint abortava com `No tsconfigRootDir was set, and multiple
candidate TSConfigRootDirs are present`. Os dois configs agora fixam
  `parserOptions.tsconfigRootDir: import.meta.dirname`, e os plugins que só o
  template usava (`simple-import-sort`, `unused-imports`) entraram como devDep da
  raiz — de brinde, os fontes do template passaram a ser lintados de verdade.
- **CLI não mencionava o `.env`.** O `create-tempest-app` imprimia
  `npm install` + `npm run dev`, mas `src/lib/api.ts` lê
  `import.meta.env.VITE_API_URL` — sem `.env` a base do cliente HTTP fica
  `undefined`. Os next steps agora incluem `cp .env.example .env` (omitido quando
  o diretório já tem um `.env`).

### Documentação

- **Getting started reescrito em cima do modo `.`** (`docs/index`,
  `docs/tutorial/index`, `docs/scaffold`, `docs/cookbook`, README — PT + EN):
  `mkdir my-app && cd my-app && npx -p tempest-react-sdk create-tempest-app .` é
  o caminho recomendado, com tabela explicando **cada pedaço** do comando
  (`npx`, `-p`, nome do `bin`, destino), tabela comparando os dois modos
  (`.` / sem argumento / nome de pasta) e uma seção de troubleshooting com o erro
  real de cada sintoma.
- **Duas afirmações falsas removidas da doc**: (1) `npm create tempest-app`
  **não** funciona — não existe pacote `create-tempest-app` no npm (404), a CLI é
  o `bin` do SDK; (2) rodar sem argumento **não pergunta** um nome de projeto com
  default `my-tempest-app` — é idêntico a passar `.` (merge no diretório atual),
  conforme `bin/create-tempest-app.mjs`.
- Referências a `react-router-dom@7` viraram `react-router@8` na doc de
  roteamento, arquitetura, cookbook, auth, error-boundary e tutorial (PT + EN);
  o "Versão atual: 0.7.0" cravado no cookbook virou link pra página do npm, que
  não desatualiza.

### Testes

- **Cobertura de branches 80.8% → 90.1%** (linhas 90.2% → 97.4%, statements
  87.5% → 95.0%, funções 89.1% → 95.6%), com ~440 testes novos em 24 arquivos.
  Pisos do CI subiram pra 96/94/94/89 (linhas/statements/funções/branches).
  Alvos: `relative-time` (todas as unidades/plurais nos 2 locales), `sw/cache`
  (stale-while-revalidate, timeout de rede, `Range` malformado),
  `sw/background-sync` (4xx vs 5xx, expiração, replay sem Background Sync API),
  `geo/leaflet-map` (era 0% — leaflet mockado + o caminho real de peer ausente),
  `TrajectoryMap`, `BrazilMap`/`BrazilStateMap` (choropleth, pan/zoom, markers),
  `use-camera-stream` (todo o mapeamento de `DOMException`), `Layout`,
  `DataTable`, `MultiSelect`, `DropdownMenu`, `PinInput`, `Carousel`,
  `Resizable`, `Calendar`, `TimePicker`, `Combobox`, `FileUpload`, `Dropzone`,
  `DateRangePicker`, `RichTextEditor`, `useFocusTrap`, `useLocalStorage`,
  `useKeyboardShortcut`, `useInstallPrompt`, `useStorageEstimate`,
  `useServiceWorkerUpdate`, `ThemeProvider` (listener de `prefers-color-scheme`),
  `createWebSocket`, `createTempestAuth`, `createOfflineSync`, `cache-inspect`,
  `create-push-handler`, `geocode` e `tempestPwaIcons` (sharp mockado).
- **Cobertura de branches 90.1% → 95.0%** (linhas 97.4% → 98.5%, statements
  95.0% → 97.1%, funções 95.6% → 96.4%), +303 testes (1969 → 2272). Pisos do CI
  subiram pra 98/97/96/94. Alvos: `sw/cache` e `background-sync`, `sse/create-event-stream`,
  `ws/create-web-socket` (guards pós-`close`), `http/api-client` e
  `upload-with-progress`, `usePaginatedQuery`, `useOfflineMutation`,
  `persistQueryClientOffline`, `createOfflineSync`, `createOfflineStore`,
  `createTempestAuth`, `br/geocode`, `br/scales`, `br/svg-utils` (suíte nova),
  `br/BrazilMap`, `tempestPwaManifest`, `tempestPwaIcons`, `tempestPwaDevSw`,
  `initial-theme`, `ThemeProvider`, `posthog-adapter`, `sentry-adapter`,
  `useOAuthCallback`, `useIntersectionObserver`, `usePoll`, `useDeepMemo`,
  `useEventListener`, `useLocalStorage`, `usePushSubscription`, `storage`,
  `deepMerge`, `br-validators` e os componentes `Table`, `Input`, `Sidebar`,
  `RefreshIndicator`, `Drawer`, `ContextMenu`, `NavigationMenu`, `Menubar`,
  `Command`, `Divider`, `Checkbox`, `StepperInput`, `Carousel`, `AppShell`,
  `Layout`, `TimePicker`, `Combobox`, `Dropzone`, `FileUpload`, `Resizable`,
  `PinInput`, `DropdownMenu`, `MultiSelect`, `DataTable`, `Calendar`,
  `DateRangePicker` e os três charts.
- **Restam 237 branches** (5%), sendo **28 inalcançáveis** neste setup: são
  guards `typeof window === "undefined"` dentro de hooks/componentes, e o
  react-dom precisa de `window` pra renderizar — remover o global quebra o
  próprio `render()`. O resto é cauda de 1-2 branches defensivas espalhadas em
  ~120 arquivos (props opcionais com default, `?? fallback` inalcançável por
  causa do default, ramos de geometria com buracos).

### Corrigido

- **Toolbar do `<RichTextEditor>` ficava com estado velho.** O `useEditor` do
  tiptap v3 **não** re-renderiza a cada transação (default
  `shouldRerenderOnTransaction: false`), e o componente lia `isActive()` e
  `can()` direto no corpo do render — então clicar em Negrito com o cursor
  colapsado armava a marca sem mudar o documento, nenhum evento de update
  chegava, e o botão não acendia. Undo/Redo tinham o mesmo problema no
  `disabled`. Agora a toolbar assina exatamente esses valores via
  `useEditorState`, que re-renderiza só quando um deles muda (mais barato que
  re-render por tecla digitada). Encontrado ao cobrir os branches
  `isActive(...) && styles.active`, que nunca executavam.

### Qualidade

- **Lint 100% limpo** — os 13 warnings de
  `react-refresh/only-export-components` vinham de módulos de contexto que
  exportam o hook junto do provider (`ThemeProvider`+`useTheme`,
  `I18nProvider`+`useI18n`/`useTranslate`, etc.), que é a forma da API pública:
  um caminho de import por módulo. Em vez de silenciar a regra, um override
  lista **os nomes exatos** permitidos nesses arquivos — um export novo e não
  previsto continua avisando (verificado).

### Documentação

- **Escopo cravado: client-side only, PWA offline-first.** O SDK **não** vai pra
  SSR/RSC — nenhum módulo declara `"use client"`, os componentes assumem browser
  e o App Router do Next não é alvo. Registrado como decisão em `CLAUDE.md`, no
  README (seção de stack) e numa seção nova "Escopo: só client-side" na página de
  Arquitetura (PT + EN), com o porquê: cobrir os dois mundos custaria em cada API
  (dois caminhos de render, hidratação, `window` proibido no topo do módulo) e o
  offline-first sairia pior.
- **CSS Modules é a única estratégia de estilo, e isso é definitivo.** O item
  "CSS opcional / `data-tempest-classname` para Tailwind/Stitches/Linaria" saiu
  do backlog e virou decisão em `CLAUDE.md` + aviso em `docs/styles.md` (PT +
  EN): dois caminhos de estilo dobrariam a superfície de cada componente e
  diluiriam os tokens. Conviver lado a lado com um utilitário no resto do app
  continua suportado (prefixo `tempest_` + tokens legíveis via `var()`).
- **`SSR-safe` virou `safe sem window`** na doc de hooks (PT + EN). O termo
  antigo prometia render no servidor; o que os guards
  `typeof window === "undefined"` realmente entregam é não explodir fora do
  browser (testes em Node, contexto de service worker, plugin de build). Nota
  explícita no topo da página apontando pra decisão de escopo.

## [0.23.0] — 2026-07-24

### Adicionado — PWA & Offline-First

- **Camada observável no `createOfflineSync`** (`/offline`) — o motor agora
  expõe `getState()` + `subscribe(listener)` com um `SyncState`
  (`phase`/`pending`/`lastSummary`/`lastError`/`lastSyncedAt`). Aditivo e
  não-breaking. `SyncRunSummary` ganhou `lastError`. Novos tipos `SyncPhase`,
  `SyncState`.
- **`useOfflineSync(sync, opts)` + `useSyncStatus(sync)`** (`/offline`) — hooks
  React sobre o motor via `useSyncExternalStore`; flush opcional no mount, no
  evento `online` e por intervalo. `useSyncStatus` devolve um `tone` pronto pra
  badge.
- **`useServiceWorkerUpdate({ url })`** (entrada principal) — registra o SW e
  expõe `{ updateAvailable, applyUpdate, registration }` pro fluxo de update
  com consentimento.
- **`useStorageEstimate`** + **`estimateStorage`** + **`requestPersistentStorage`**
  (entrada principal) — quota do Storage API (`usage`/`quota`/`ratio`/`persisted`)
  e `navigator.storage.persist()` pra evitar despejo do IndexedDB.
- **`<OfflineIndicator>`**, **`<SyncStatusBadge>`**, **`<UpdatePrompt>`**
  (componentes) — UI de status offline / sincronização / atualização do SW.
- **`useOfflineMutation`** (`/query`) — mutation otimista que enfileira no
  outbox, atualiza o cache do TanStack Query, dá flush e faz rollback em falha.
- **`lastWriteWins` / `higherVersionWins`** (`/offline`) — resolvedores de
  conflito prontos pro `applyRemote`.
- **Coerência multi-tab** no `createOfflineSync` (`/offline`) — opção `crossTab`
  (+ `broadcastChannelName`) propaga `SyncState` entre abas via
  `BroadcastChannel`; novo método `dispose()` fecha o canal.
- **`upsertById` / `removeById`** (`/query`) — builders de `applyOptimistic` pra
  cache de lista no `useOfflineMutation`.
- **`useOnline(opts?)`** (entrada principal) — probe de reachability opt-in
  (`pingUrl`/`intervalMs`/`timeoutMs`) que capta captive portal / link morto
  além do `navigator.onLine`.
- **Flush cross-tab via Web Locks** no `createOfflineSync` — quando `crossTab`
  está ligado e a Web Locks API existe, o `flush` é serializado entre abas
  (uma roda, as outras pulam e pegam o resultado pelo broadcast).
- **`persistQueryClientOffline`** (`/query`) — persiste o cache do `QueryClient`
  no IndexedDB (`dehydrate`/`hydrate`) e restaura no boot; `restore`/`flush`/
  `clear`/`unsubscribe`. Sem depender de `@tanstack/react-query-persist-client`.
- **`<SyncStatusBadge sync={...}>`** — variante conectada que auto-fia
  `useSyncStatus` (além do modo apresentacional por `tone`).
- **Navigation Preload** no `installPrecache` (`/sw`) — habilita a API no
  `activate` e serve `event.preloadResponse` (opção `navigationPreload`,
  default `true`).
- **Periodic Background Sync** no `installBackgroundSync` (`/sw`) — listener
  `periodicsync` (opção `periodicSyncTag`) + helper de main-thread
  `registerPeriodicSync`.
- **`inspectCaches` / `clearCaches`** (`/sw`) — observabilidade e limpeza do
  Cache Storage (contagem + bytes, filtro por prefixo/regex/predicado).
- **Docs**: nova página bilíngue **PWA & Offline-First** (`docs/pwa.md`); seções
  novas em `offline-sync`, `query`, `hooks` e `components/feedback`.

### Mudado — empacotamento

- **`dist/` agora preserva o grafo de módulos** (`preserveModules` no Rollup):
  um arquivo por módulo de origem em vez de um bundle único por entrada. O
  bundle único fazia o bundler do app não conseguir provar que os statements
  eram livres de efeito colateral, então importar só `cn` arrastava ~8.5 KB
  gzip de componentes não usados. Medido com `npm run size` (brotli):

  | fatia importada                                                        | antes   | agora   |
  | ---------------------------------------------------------------------- | ------- | ------- |
  | `{ cn }`                                                               | 7.8 KB  | 118 B   |
  | `{ Button }`                                                           | 7.8 KB  | 820 B   |
  | app típico (5 componentes + router + providers + HTTP + auth + 1 hook) | 12.8 KB | 6.83 KB |

  Sem mudança de API: mesmas entradas (`tempest-react-sdk.js` / `.cjs`),
  mesmo `styles.css` único, mesmos subpaths. O tarball publicado continua em
  2.5 MB (212 → 1804 arquivos, +0.3 MB descompactado).

- **Budgets de `size-limit` reescritos por fatia** — as entradas agora medem o
  que um app realmente paga (`{ cn }`, um componente, app típico, HTTP, forms
  BR, offline/PWA, geo) em vez de só o barrel inteiro. O barrel virou um teto
  explícito ("ninguém importa isso") em 80 KB ESM / 95 KB CJS: medir o total
  fazia o gate crescer junto com cada feature e não dizia nada sobre custo pro
  consumidor — os budgets estavam a 3% de estourar.

### Corrigido — acessibilidade

- **`Modal` sem nome acessível** — o `role="dialog"` não era ligado ao `title`.
  Agora o título recebe um id e o diálogo aponta pra ele via `aria-labelledby`;
  diálogo sem título aceita `aria-label`. O `<h3>` do header só é renderizado
  quando existe `title` (antes sobrava um heading vazio quando só havia o botão
  de fechar).
- **`PasswordInput` e `ChipInput` com label solto** — o `<label>` não tinha
  `htmlFor` nem o input tinha `id`, então o campo ficava sem nome acessível
  (`getByLabelText` não achava). Ambos passaram a gerar id (respeitando um `id`
  vindo do caller), associar o label e apontar `aria-describedby` pro erro ou
  helper. `ChipInput` também aceita `aria-label` pra quando o label vive fora.
- **`Progress` sem nome acessível** — `role="progressbar"` exige nome; agora sai
  de `aria-labelledby`, `aria-label` ou do `label` visível, nessa ordem.
- **Contraste abaixo de AA em `Calendar` / `DateRangePicker`** — os dias fora do
  mês combinavam `--tempest-text-subtle` com `opacity: 0.55`, resultando em
  2.11:1 em botões clicáveis. A opacidade saiu.
- **Novo token `--tempest-primary-on-soft`** — texto sobre
  `--tempest-primary-soft` usava `--tempest-primary`, que dá 4.37:1 (AA pede
  4.5:1). O token novo aponta pro shade 600 no tema claro e 700 no escuro (~6:1)
  e passou a ser usado em `Toggle`, `ToggleGroup`, `ListTile`, `Stepper`,
  `NavigationRail` e `FileUpload`. Tokens são API pública: apps que
  sobrescreveram a paleta podem redefini-lo.
- **`ToggleGroupItem` só com ícone**: documentado que precisa de `aria-label`.

### Qualidade — cobertura e lint

- **Cobertura passou a gatear o CI** — `vitest.config.ts` não tinha
  `coverage.thresholds` e o `ci.yml` rodava `test:run`, então cobertura era só
  relatório. Agora o CI roda `test:coverage` com pisos em 89% linhas / 86%
  statements / 88% funções / 79% branches (medidos: 90.2 / 87.5 / 89.1 / 80.8).
- **`src/vision/` vendorizado saiu da conta** — os arquivos copiados do
  `ort-vision-sdk-web` (regerados por `npm run vendor:vision`, testados no
  upstream) puxavam 845 linhas descobertas e distorciam a métrica: 78% virou
  90% de linhas ao medir só o que é nosso. As adições próprias do SDK ali
  (`public.ts`, hooks de câmera e luminância) continuam medidas.
- **`pwa-env` ganhou testes** — 19 casos cobrindo iOS/iPadOS com UA de desktop,
  forks Chromium do Android sem prompt API, `intent://` e detecção de
  standalone, incluindo os caminhos sem `window`/`navigator`.
- **Warnings de lint reais resolvidos** — `useKeyboardShortcut`,
  `useGeolocation` e `DataTable` dependem de campos desestruturados de propósito
  (o objeto é literal inline e recriaria o listener/memo a cada render); a
  intenção foi pro docstring e o `exhaustive-deps` silenciado na linha. O
  `eslint.config.js` passou a ignorar saída gerada (`coverage`,
  `test-results`, `playwright-report`, `template-pwa`), que respondia por 3
  warnings de diretiva inútil.

### Testes & CI

- **Sweep de acessibilidade em jsdom** (`src/components/a11y.test.tsx`) — 27
  casos passando `axe-core` em componentes representativos, com helper em
  `test/a11y.ts`. `color-contrast` e `region` ficam desligados nesse nível (jsdom
  não pinta nem monta página) — quem cobre isso é o smoke em browser real.
- **Smoke E2E do gallery com Playwright** (`e2e/gallery.spec.ts` +
  `playwright.config.ts` + workflow `e2e.yml`) — Chromium sobre o build de
  produção do gallery: boot sem erro de console, filtro de busca, troca de
  tema/idioma, ausência de scroll horizontal em viewport de 390px e varredura
  axe com layout real. Novos scripts `npm run e2e` / `npm run e2e:build`.

### Documentação

- **Nova página bilíngue `oauth`** — o módulo `src/oauth/` (`<GoogleSignIn>`,
  `useOAuthCallback`) era o único módulo público sem nenhuma documentação: não
  aparecia no site, no nav nem na tabela de módulos do README. Página no padrão
  tutorial (motivação → exemplo completo → peça por peça → recap), cobrindo a
  injeção do `GoogleLogin` via prop `component`, o default de One Tap ligado, a
  regra de validar o `idToken` no backend e a guarda de StrictMode do
  `useOAuthCallback`. Entrada nova no nav do MkDocs (PT + EN) e no README.

## [0.22.0] — 2026-07-15

### Adicionado

- **`useInstallPrompt`** + helpers de ambiente PWA (entrada principal) —
  orquestra o prompt de instalação: cacheia `beforeinstallprompt`, detecta
  iOS/iPadOS, forks Chromium do Android sem prompt API e modo standalone,
  monta um `intent://` pra abrir no Chrome, aplica cooldown de recusa
  (`declineStorageKey`/`declineCooldownMs` plugáveis) e resolve um
  `InstallMethod` (`"native" | "ios" | "manual" | "none"`). Exporta também
  `isIOS`, `isAndroid`, `isAndroidWithoutPromptApi`, `isStandalone`,
  `buildOpenInChromeIntent` e o tipo `BeforeInstallPromptEvent`.
- **`useLongPressHandlers`** (entrada principal) — hook de long-press que
  devolve handlers espalháveis (mouse/touch/contextmenu) + um guard
  `wasLongPress()` pra suprimir o clique seguinte. Complementa o
  `useLongPress` existente (baseado em ref), com API de props.
- **`shareOrDownloadBlob(blob, fileName, options?)`** (entrada principal) —
  companheiro do `share`: tenta o Web Share API com arquivo e cai para um
  download-anchor quando compartilhar arquivo não é suportado.
- **`writeXlsx(headers, rows)`** (entrada principal) — writer OOXML `.xlsx`
  sem dependência de runtime além de `fflate` (escaping XML, aritmética de
  colunas, células inline-string/number, montagem de sheet/workbook). Só o
  core genérico — mapeamento de linhas fica no app.
- **`registerServiceWorker`** (`/sw`) ganhou opções de auto-update:
  `autoUpdate`, `updateIntervalMs`, `reloadOnActivate` — poll de
  `registration.update()` + reload no `controllerchange` (guarda de refresh),
  direto sobre `navigator.serviceWorker`, sem `vite-plugin-pwa`.

### Dependências

- `fflate` promovido a dependência direta (era peer implícito) — usado pelo
  `writeXlsx`; externalizado no bundle.

## [0.21.0] — 2026-07-15

### Adicionado

- **`createOfflineSync`** (entrada principal, peer `dexie`) — motor de
  sincronização offline-first sobre `createOfflineStore`: **outbox** durável
  (IndexedDB), **flush single-flight** (push → pull), **guarda de offline**,
  **loop de paginação** e **watermark**, tudo atrás de três callbacks de
  transporte (`deliver`, `pullPage`, `applyRemote`). Entregas que falham ficam
  na fila com `attempts`/`lastError` incrementados; `flush` colapsa gatilhos
  concorrentes e é pulado sozinho quando offline (`summary.skipped`). Expõe
  `enqueue`, `flush`, `pendingCount`, `listPending`, `clearOutbox`,
  `resetWatermark`. Formaliza o que a receita _Offline Sync_ montava à mão.
  Novos tipos: `OfflineSync`, `OfflineSyncConfig`, `OutboxEntry`, `OutboxOp`,
  `PullPage`, `SyncRunSummary`, `SyncTrigger`, `WatermarkStore`.

## [0.20.0] — 2026-07-15

### Adicionado

- **Hooks de câmera e luminância** (`tempest-react-sdk/vision`) — primitivas de
  browser para apps de visão pararem de reimplementar:
  - `useCameraStream(options?)` — adquire um `MediaStream` via `getUserMedia`
    (câmera traseira por padrão, `constraints` sobrescrevível), pluga num
    `<video ref={videoRef} />`, expõe `status`/`error` tipados (kinds
    `unsupported | permission-denied | no-camera | in-use | insecure | unknown`)
    e libera as tracks no unmount/`retry()`.
  - `computeImageLuminance(source, reusableCanvas?)` — luminância média BT.709
    (0..255) de `<img>`/`<video>`/`<canvas>`, com downsample para
    `LUMINANCE_SAMPLE_MAX_EDGE`; `isLuminanceAcceptable(luminance, threshold)`;
    `LowLuminanceError` (carrega `luminance` + `threshold`).
  - `useLiveLuminance(videoRef, options?)` — loop `requestAnimationFrame`
    (throttle `intervalMs`, pausável) que amostra a luminância de um `<video>`.
- **`useObjectUrl(blob)`** (entrada principal) — cria um object URL para um
  `Blob` e o revoga no unmount / quando o blob muda.

## [0.19.1] — 2026-07-14

### Corrigido

- **Input** — adornos interativos passados em `leftIcon`/`rightIcon` (um botão de salvar/limpar/revelar) não recebiam clique: o slot tinha `pointer-events: none` (pensado só para ícones decorativos), o que matava o clique no botão e ainda deixava o `<input>` por baixo capturá-lo. Agora os filhos dos slots têm `pointer-events: auto` — ícones decorativos seguem deixando o clique passar para o input, mas botões voltam a ser clicáveis.
- **Button** — o conteúdo (`leftIcon` + label + `rightIcon`) era renderizado em um `<span>` sem layout, ficando inline, sem `gap` e com o ícone desalinhado do texto (mais visível em botões `fullWidth`). O conteúdo agora vive em um `.content` `inline-flex` centralizado com `gap`.

## [0.19.0] — 2026-07-06

### `tempest doctor` — diagnósticos de problemas silenciosos

Relatório agrupado por seção (estilo `flutter doctor`) + checks novos pra problemas que **não geram erro de build** mas quebram em runtime ou custam horas:

- **Instância duplicada** de React / libs com contexto (`@tanstack/react-query`, `zustand`, `react-hook-form`, `react-router-dom`) — detecta cópia aninhada sob `tempest-react-sdk` (duas instâncias = hooks/context quebrados). Pulado quando o SDK é `file:`/`link:` local.
- **`@types/react` × `react`** com majors divergentes.
- **Peers opcionais de subpaths usados** — importa `/charts` sem `recharts`, `/editor` sem `@tiptap/react`, `/vision` sem `onnxruntime-web`, ou `TrajectoryMap tileUrl=` sem `leaflet`.
- **tsconfig**: `moduleResolution` fora de `bundler`/`node16`/`nodenext` (subpath exports não resolvem tipos), `jsx` ≠ `react-jsx`, `strict` off, `skipLibCheck` off.
- **SDK desatualizado** vs `latest` no npm (best-effort, timeout curto, pula offline).
- **Versões de toolchain**: TypeScript (≥5), Vite (≥5), `@vitejs/plugin-react` instalado, React major ≥18, `engines.node` satisfeito, aviso de Node **não-LTS** (major ímpar).
- **Deps declaradas mas não instaladas** (drift `package.json` × `node_modules`) + **`peerDependencies` do app** não satisfeitas.
- **Lockfile**: ausente, múltiplos (npm/yarn/pnpm misturados) ou **desatualizado** (`package.json` mais novo que o lock).
- **`styles.css` importado mais de uma vez**; com testes + `vitest`, aviso se `tsconfig.types` omite `vitest/globals`.
- **Env & secrets** (seção nova): `.env` no `.gitignore` (evita vazar segredo), variáveis `import.meta.env.*` sem prefixo `VITE_` (undefined no client).
- Seções (Environment/Project/Dependency health/TypeScript/Integration/Tooling/Env & secrets), linhas de versão e de info. Matchers de uso ancorados em imports/JSX reais (evita falso-positivo de strings em docs/exemplos).

Docs (CLI) bilíngues atualizadas.

### Pan/zoom, cor por região, busca de município e perf (`/br`)

- **Pan & zoom** (`zoomable`, opt-in) em `BrazilMap`/`BrazilStateMap`: roda-do-mouse (zoom no cursor) + arrastar (pan) + duplo-clique/botão **Reset**. Hook `useMapZoom`.
- **Cor por região** (`colorByRegion`) no `BrazilMap`: tinge cada UF pela macro-região (categórico). `REGION_COLORS` + `regionLegendItems()` (pra `<MapLegend items>`).
- **`MunicipalitySearch`**: autocomplete offline de município (debounced, `searchMunicipalities`), casável com o `selected` de um `BrazilStateMap`.
- **Perf**: listas de paths dos dois mapas agora são memoizadas — hover/tooltip não reconstrói mais todos os polígonos (relevante em estados com centenas de municípios).

Tests novos (zoom, região, busca). Docs bilíngues (Parte 7). Gallery: exemplo de região + busca+zoom no drill-down.

### Marcadores, escalas de cor e legenda nos mapas (`/br` + geo)

- **Marcadores (`markers`)** em `BrazilMap`, `BrazilStateMap` e `TrajectoryMap`: pontos `{ latitude, longitude, label?, color?, radius?, id? }` plotados sobre o mapa (incluídos no auto-fit), com `onMarkerClick(marker, index)`. Novo tipo `GeoMarker` (em `geo`) + componente `MapMarkers`.
- **Escalas de cor**: `sequentialScale`, `quantizeScale`, `thresholdScale` + `interpolatePalette` e paletas colorblind-safe (`SEQUENTIAL_BLUES/GREENS/VIRIDIS`, `DIVERGING_RDBU`). Nova prop `colorScale` em `BrazilMap`/`BrazilStateMap` (precede o ramp de 2 cores).
- **`MapLegend`**: legenda de gradiente contínuo (min/mid/max + `format`) ou faixas discretas (`items`).
- **Fix**: o choropleth não tingia de verdade — o `fill` via atributo era sobrescrito pela regra CSS `.state`. Passou a usar `style` inline (vence o CSS). Afetava `BrazilMap`/`BrazilStateMap` desde a introdução do choropleth.

Tests novos (escalas, legenda, marcadores). Docs bilíngues (Parte 6). Gallery: choropleth Viridis + legenda + marcadores de capitais.

### Geocoding offline + geodata reproduzível (subpath `/br`)

- **`scripts/gen-br-geodata.mjs`** — script reproduzível que baixa as fronteiras do IBGE (UF + municípios), simplifica (Douglas-Peucker ~2 km), divide por UF e **computa centroides**. Substitui o processo manual; roda via `npm run gen:geodata`. Cache em `scripts/.geodata-cache/` (git-ignored).
- **Centroides embutidos** em cada feature (UF e município) — `properties.centroid = [lon, lat]` (centroide ponderado por área).
- **Geocoding offline** (novo `geocode.ts`, índice de centroides ~97 KB gzip carregado lazy): `reverseGeocode(coord)` (point-in-polygon exato, carrega a geometria de um estado), `nearestMunicipality(coord)` (centroide mais próximo, rápido/aproximado), `geocodeMunicipality(name, uf?)`, `searchMunicipalities(query, {uf,limit})`, `municipalityCentroid(id)`, `stateCentroid(uf)`. Tipos `MunicipalityCentroid`, `NearestMunicipality`, `ReverseGeocodeResult`. Zero rede.
- Receita "onde estou?" (`usePositionTracker` + `reverseGeocode`) nas docs.

12 tests novos. Docs bilíngues (Parte 5). `size-limit` da entry `br` ajustado (inclui o índice de centroides lazy).

## [0.18.0] — 2026-07-06

### Tooltips de hover nos mapas do Brasil (`BrazilMap` + `BrazilStateMap`)

Passar o mouse sobre um estado ou município agora mostra uma **dica flutuante estilizada** com nome + metadados (antes só havia o `<title>` nativo com o nome cru).

- **`BrazilMap`** — tooltip com **nome, sigla, região e nº de cidades** (+ valor do choropleth quando `values` está setado). Ex.: `São Paulo (SP) · Sudeste · 645 cidades`.
- **`BrazilStateMap`** — tooltip com **nome do município + código IBGE** (+ valor do choropleth).
- Novas props em ambos: `showTooltip` (default `true`) liga/desliga; `renderTooltip((data) => ReactNode)` customiza o conteúdo. Tipos `BrazilMapTooltipData` (`{ uf, name, value? }`) e `BrazilStateMapTooltipData` (`{ id, name, value? }`).
- O `<title>` nativo foi removido (evita tooltip duplicado); a acessibilidade fica no `aria-label` de cada shape, e o tooltip visual é `aria-hidden` pra não duplicar no leitor de tela. Tooltip segue o cursor, não intercepta hover (`pointer-events: none`), e usa tokens `--tempest-*`.

6 tests novos (hover mostra/esconde, valor do choropleth, `showTooltip={false}`, tooltip municipal). Docs bilíngues atualizadas. Sem breaking changes.

## [0.17.0] — 2026-07-06

### Submapas de estado — `BrazilStateMap` (todos os municípios de uma UF)

Extende o subpath [`tempest-react-sdk/br`](#0160--2026-07-06) com o nível de **município**, ainda **sem API paga ou externa**.

- **`BrazilStateMap`** — submapa SVG de **um estado** com **todos os seus municípios** clicáveis. `uf` (obrigatório), `onSelect({ id, name })` (id = código IBGE de 7 dígitos), `selected` (casa por id ou nome, aceita lista), `values` (choropleth por município via id/nome), `showLabels` (off por padrão — denso). Reusa os helpers SVG/projeção compartilhados com o `BrazilMap`.
- **`loadStateMunicipalities(uf)`** — carrega lazy a geometria municipal de uma UF. O dataset municipal (GeoJSON IBGE simplificado, Douglas-Peucker ~2 km, ~2 MB no total) é **dividido por estado**: um chunk por UF (~40-70 KB gzip), com um import dinâmico explícito por UF — só o estado exibido é baixado, o país inteiro nunca cai num bundle só. Tipos `MunicipalityFeature`, `StateMunicipalities`, `Municipality`.
- **Receita drill-down**: `BrazilMap` (nacional) → clique num estado → `BrazilStateMap` (municípios). Demonstrada na galeria.
- Helpers SVG (`ringsOf`/`geometriesBounds`/`geometryPath`/`geometryCentroid`/`lerpColor`) extraídos pra `svg-utils`, compartilhados entre os dois mapas.

4 tests novos. Docs bilíngues atualizadas (`br.md`/`br.en.md`, Parte 4 + receita), seção da galeria com drill-down nacional→estado→município. Budget `size-limit` da entry `br` ajustado (mede a superfície opt-in completa, incluindo todos os chunks lazy). Sem breaking changes.

## [0.16.0] — 2026-07-06

### Mapa do Brasil + dados de localidade — novo subpath `tempest-react-sdk/br`

Mapa nacional clicável das 27 UFs + dataset de estados/cidades, **sem API paga ou externa**. Complementa o módulo [`geo`](#0150--2026-07-05). Espelha o `utils/locations` do `tempest-fastapi-sdk`.

- **`BrazilMap`** — mapa SVG das 27 unidades federativas a partir de um GeoJSON do IBGE **simplificado (Douglas-Peucker ~2 km) e empacotado** (~119 KB cru / ~36 KB gzip, chunk lazy — só carrega quando o mapa monta). Clicável (`onSelect(uf)`, estados focáveis por teclado), destacável (`selected` aceita UF ou lista), choropleth (`values` por UF → tinta linear `minColor`→`maxColor`), rótulos de sigla, `<title>`/`aria-label` acessíveis. Reusa a projeção Web Mercator do módulo `geo`.
- **`BrazilStateCitySelect`** — seletor encadeado Estado → Cidade (cidade reseta ao trocar o estado; habilita só após escolher UF).
- **Dados** (espelham `utils/locations`): `listStates`, `getState`, `citiesByUf`, `statesByRegion`, `ufChoices`, `cityChoices`, `isValidUf`, `normalizeUf`, `isValidCity` + `loadBrUfGeoJson` (acesso lazy à geometria). Tipos `UF`, `BrRegion`, `BrazilState`, `Choice`. Dataset de ~5600 cidades empacotado.
- **Subpath dedicado** `tempest-react-sdk/br` (padrão charts/vision/editor) — os dados/geometria **não** entram no bundle raiz; só quem importa `/br` paga.

19 tests novos. Docs bilíngues novas (`br.md` / `br.en.md`, padrão tutorial com receitas) em **Integrações**, seção nova na galeria (mapa clicável + choropleth + seletor). `leaflet` continua peer opcional (só pro `TrajectoryMap`). Budget `size-limit`: bundle raiz 54→58 KB (ESM) por conta do módulo `geo`; nova entry `br` (56 KB, empacota dados). Sem breaking changes.

## [0.15.0] — 2026-07-05

### Geolocalização — novo módulo `geo` (self-hosted, sem API paga/externa)

Coleta de latitude/longitude, cálculo de distância/trajetória e plot de mapa **100% no navegador**, sem nenhuma API paga ou externa. Espelha o módulo `geo` do [`tempest-fastapi-sdk`](https://pypi.org/project/tempest-fastapi-sdk/) — tipos e matemática batem entre cliente e servidor.

- **Tipos + validadores** — `Coordinate`, `TrackPoint`, `TravelEstimate` (snake_case preservado pra desserializar direto de uma resposta), `TravelMode`, `GeoBounds`; `isValidLatitude`/`isValidLongitude`/`isCoordinate`/`clampLatitude`/`normalizeLongitude`.
- **Matemática offline** — `haversineKm`, `pathLengthKm`, `bearingDeg` (mesma `EARTH_RADIUS_KM` do backend); `estimateTravel` (heurística: grande-círculo × circuity 1.3, velocidade média por modo `car 1.0 · motorcycle 0.95 · bus 1.6`); `boundingBox`/`boundsCenter`/`expandBounds`.
- **Projeção Web Mercator** — `projectMercator`/`unprojectMercator`/`fitProjection` — núcleo do plot tile-free (mesma projeção dos tile servers, então SVG e tiles alinham).
- **Rastreamento ao vivo** — `createPositionTracker` (controller sobre `watchPosition`, filtra jitter, acumula distância) + `usePositionTracker` (hook com ciclo de vida amarrado ao componente).
- **`TrajectoryMap`** — plot **SVG tile-free por padrão** (projeção + auto-fit + polyline + marcadores início/atual + grid + barra de escala em km), **zero request externa**. Prop `tileUrl` (opt-in) sobe uma camada Leaflet real a partir de um tile server **seu** — `leaflet` é peer **opcional, lazy-loaded** (nunca entra no bundle sem `tileUrl`).
- **Rota real opt-in** — `createOSRMBackend` + interface `RoutingBackend`: aponta pro **seu** OSRM (único ponto que toca a rede; caller injeta a URL). Para zero-rede, `estimateTravel`.

52 tests novos. Docs bilíngues novas (`geo.md` / `geo.en.md`) em **Integrações**, seção nova na galeria (com fallback "simular caminhada" sem GPS). Complementa o hook de baixo nível `useGeolocation` (fix único / watch). `leaflet` adicionado como peer opcional. Sem breaking changes.

## [0.14.0] — 2026-06-28

### Ergonomia PWA (remove boilerplate dos apps consumidores)

Lote motivado pela migração do `famachapp-pwa`: cada item abaixo elimina código genérico que o app reimplementava na mão.

- **`InstallButton`** — botão de instalação ligado ao prompt PWA (`useBeforeInstallPrompt`). Renderiza **nada** quando o app não é instalável (prompt ainda não capturado, já instalado, ou rodando standalone) — pode soltar em qualquer lugar sem guardar visibilidade. Herda todas as props do `Button` (`variant`/`size`/`leftIcon`/…); `onResult` recebe a escolha do usuário.
- **`InstallBanner`** — banner inferior dispensável que convida a instalar o PWA. Aparece só quando há prompt capturado e o app não está standalone; em plataformas que nunca disparam `beforeinstallprompt` (ex.: iOS Safari) fica oculto. `storageKey` persiste a dispensa em `localStorage`. Props: `title`/`description`/`installLabel`/`dismissLabel`/`icon`/`onResult`.
- **`useBeforeInstallPrompt` → novo campo `isStandalone`** — detecta se o app já roda como PWA instalado (`display-mode: standalone`/`fullscreen`/`minimal-ui` ou `navigator.standalone` no iOS). Reage a mudanças de display-mode e a `appinstalled`. Use pra esconder afordâncias de instalação de quem já instalou.
- **`ThemeProvider` → `attribute` aceita `string | string[]`** — espelha o tema resolvido em mais de um atributo. Resolve o caso comum "componentes do SDK leem `data-tempest-theme`, mas o CSS do app usa outro atributo" (ex.: `["data-tempest-theme", "data-theme"]`) sem um effect de sync no consumidor.
- **`ThemeProvider` → nova prop `themeColor={{ light, dark }}`** — sincroniza `<meta name="theme-color">` com o tema resolvido (chrome do navegador / status bar do PWA). Antes, cada app fazia isso num hook próprio.
- **`Spinner` → `caption` + `overlay`** — `caption` renderiza um texto visível abaixo do spinner; `overlay` centraliza num container de área cheia (fallback de Suspense/rota). O caminho "bare" (`<Spinner />` sem caption/overlay) permanece idêntico — back-compat total.

12 tests novos. Docs bilíngues atualizadas (Tema, Feedback, Ações, Hooks). Sem breaking changes.

## [0.13.0] — 2026-06-28

### Correções

- **`styles.css` agora inclui os design tokens.** Bug presente desde a v0.1.0: o `dist/styles.css` publicado continha só os CSS Modules dos componentes, **sem** os tokens `--tempest-*` (`colors/typography/motion/density/reset/responsive/print`) — porque nada no grafo JS importava `src/styles/index.css`, então o Vite o descartava do bundle. Consumidores que faziam `import "tempest-react-sdk/styles.css"` recebiam componentes referenciando variáveis indefinidas (sem cor/tema). Corrigido importando os tokens no barrel raiz; o `styles.css` agora sai temático de um único import, como a doc sempre prometeu. (`styles.css` ~13 → ~19 KB gzip — agora carrega os tokens.)

### Componente novo

- **`AppBar`** — app bar mobile-first de PWA: slot **leading** (botão voltar acessível + `brand`) · **título** (`<h1>`) · **actions** à direita. Sticky + `env(safe-area-inset-top)` por padrão. Sem `onBack`, cai em `window.history.back()`; com router, `onBack={() => navigate(-1)}`. Tons `surface`/`primary`/`transparent`, `centered` (título centralizado estilo iOS), `leading` substitui o lado esquerdo inteiro. Resolve o padrão "voltar + título + ação" que cada PWA reimplementava na mão (ex.: `famachapp-pwa`). Complementa o `Navbar` (3 slots, desktop). Tokens `--tempest-*` cobrem cor/altura/tipografia. 9 tests, docs bilíngues em **Navegação**, vitrine na galeria.

## [0.12.0] — 2026-06-28

### Vision — subpath `tempest-react-sdk/vision` (ONNX Runtime Web)

- Novo subpath **`tempest-react-sdk/vision`**: inferência de visão computacional on-device no navegador — **`Classifier`**, **`Detector`**, **`Segmenter`** (+ `results`, `labels`/`COCO_CLASSES`/`resolveLabels`, `preprocess`, `postprocess` YOLO/YOLOv8, `OrtSession`).
- **Vendorizado** de `@mauriciobenjamin700/ort-vision-sdk-web@0.2.1` (MIT, mesmo autor) — o conteúdo é copiado pra dentro do SDK, **sem depender do pacote npm**. `onnxruntime-web` é **peer opcional, externalizado** (instale + sirva os `.wasm` só se usar visão).
- Mesma API do `ort-vision-sdk` Python. Tests (funções puras: `softmax`/`topK`/`resolveLabels`). Docs bilíngues novas; entry de `size-limit` (~8 KB sem onnxruntime-web).

## [0.11.0] — 2026-06-28

### Componentes novos (fecham os últimos gaps vs shadcn/ui)

- **`Slider`** — slider de um polegar (valor único) sobre `<input type="range">` nativo (acessível, sem libs). Complementa o `RangeSlider` de dois polegares. Props: `value`/`onChange`, `min`/`max`/`step`, `label`, `helperText`, `disabled`, `formatValue`.
- **`MultiSelect`** — dropdown multi-seleção com chips removíveis + busca filtrável. Teclado: ↑/↓ navega, Enter alterna, Esc fecha, Backspace (query vazia) remove o último chip. Props: `options`, `value: string[]`/`onChange`, `maxItems`, `filter`, `error`, etc. Tipo `MultiSelectOption`.
- **`DateRangePicker`** — seleção de intervalo de datas (1+ meses lado a lado) com preview no hover e auto-ordenação. `Date` puro, sem dependências. Props: `value: DateRange`/`onChange`, `numberOfMonths`, `minDate`/`maxDate`, `weekStartsOn`, `defaultMonth`. Tipo `DateRange = { start: Date | null; end: Date | null }`.
- Galeria: nova vitrine dos três em **Inputs avançados**; docs bilíngues em **Entrada de dados**.

### Widgets Material (fecham os gaps vs Flutter Material)

A lib já cobria os conceitos Material via equivalentes web; estes 5 não tinham equivalente direto:

- **`ListTile`** — linha Material (o widget mais usado): `leading` / `title` / `subtitle` / `trailing`, clicável (vira `<button>` quando há `onClick`), com `selected`/`disabled`.
- **`FloatingActionButton`** — FAB redondo (icon-only) ou estendido (`label`); `position` (`bottom-right` padrão / `bottom-left` / `none` inline), `size`, `variant`; espalha props de `<button>`.
- **`NavigationRail`** — navegação vertical compacta (rail de ícones) pra desktop: `items`/`value`/`onChange`, `header`/`footer`, `labelVisibility` (`all`/`selected`/`none`). Tipo `NavigationRailItem`.
- **`TimePicker`** — seletor de hora inline (colunas hora/minuto, opção 12h com AM/PM); emite sempre 24h `"HH:MM"`; `minuteStep`. Sem dependências.
- **`RefreshIndicator`** — pull-to-refresh (toque): puxar no topo além de `threshold` chama `onRefresh` (await) mostrando o `Spinner`.

Cada um: componente + CSS module (tokens `--tempest-*`) + testes + export no barrel. Docs bilíngues + vitrine na galeria ("Material"). Caps do `size-limit` ajustados (CJS 52 KB, styles.css 17 KB).

### Data Provider + hooks de recurso (estilo Refine, fiado ao tempest-fastapi-sdk)

- **`createDataProvider(client, options?)`** (em `src/data/`) — camada CRUD por recurso sobre o `createApiClient`, mapeada às convenções do `tempest-fastapi-sdk`: `getList` → `GET /{resource}?page&size&order_by&ascending&…filtros` (devolve `OffsetPage<T>`), `getOne`/`getMany`, `create` (POST), `update` (PATCH por padrão / PUT), `deleteOne` (DELETE). Opções pra nomes de params (`pageParam`/`sizeParam`/`sortFieldParam`/`sortOrderParam`/`sortOrderAsBoolean`), `updateMethod` e `buildPath`.
- **`<TempestDataProvider provider={…}>`** + `useDataProvider()` — injeta o provider no contexto.
- **Hooks de recurso** (sobre TanStack Query, com invalidação automática): `useList` / `useOne` / `useCreate` / `useUpdate` / `useDelete`.

### Access Control (RBAC) — além do AuthGuard

- **`<AccessControlProvider control={…}>`** + **`useCan({ action, resource })`** → `{ allowed, isLoading, reason }` + **`<Can action resource fallback>`**. Sem provider = libera tudo (documentado).
- **`createRoleAccessControl({ permissions, roles, role })`** — RBAC simples: casa `"<resource>:<action>"`, `"*"` e `"<resource>:*"`; expande roles→permissões.
- **`permissionsFromToken(token, { claim })`** — extrai permissões do JWT (claim `permissions` por padrão; fallback `scope`/`scopes`).

Cada módulo: implementação + testes (data 19, access 24). Docs bilíngues novas (Data Provider, Access Control). Caps do `size-limit` ajustados (CJS 52 KB, styles.css 17 KB).

### Charts — subpath `tempest-react-sdk/charts` (recharts)

- Novo subpath **`tempest-react-sdk/charts`** com wrappers finos e tematizados sobre **recharts v3**: `AreaChart`, `BarChart`, `LineChart`, `PieChart`, `RadarChart` + `DEFAULT_CHART_COLORS`. API enxuta (`data`/`index`/`categories`/`colors`/`height`/`stack`/`valueFormatter`…); prop `width` pula o `ResponsiveContainer` (SSR/teste).
- **`recharts` é peer opcional, externalizado** — apps que não usam charts não pagam nada (padrão "caller injeta a dep pesada", igual telemetry/feature-flags). Instale `recharts` só se for usar.
- Fecha o gap de charts (antes deixado de fora de propósito). Tipos `ChartData`, `CartesianChartProps`, `PieChartProps`. Docs bilíngues novas; entry de `size-limit` pro bundle do subpath (~1 KB sem recharts). Caps alinhados (CJS 52 KB, css 17 KB).

### DX pack (inspirado em Mantine)

- **+10 hooks utilitários**: `useDisclosure`, `useListState`, `useCounter`, `useDocumentTitle`, `useFavicon`, `useMap`, `useSet`, `useQueue`, `useClickOutside`, `useIsFirstRender` (SSR-safe, totalmente tipados).
- **`NProgress`** — barra de loading fixa no topo: controlador `nprogress` (`start`/`done`/`set`/`inc`/`subscribe`, com trickle automático) + `<NProgressBar color? height?>`. Ótimo com navegação de rota.
- **`Dropzone`** — área de drag-and-drop de arquivos: `<Dropzone onDrop accept? multiple? maxSize? onReject? disabled>` (clicável/teclado, estado de arraste).
- **`ModalsManager`** — modais imperativos: `<ModalsProvider>` + `useModals()` → `{ open, confirm, close, closeAll }` sobre o `Modal`/`ConfirmDialog` existentes.

Cada item: implementação + testes (58 no total). Docs bilíngues (hooks + feedback/inputs/overlay). Caps do `size-limit` alinhados (CJS 52 KB, css 17 KB).

### Rich Text Editor — subpath `tempest-react-sdk/editor` (tiptap)

- Novo subpath **`tempest-react-sdk/editor`** com **`<RichTextEditor value onChange placeholder? editable? toolbar? />`** sobre **tiptap v3** (StarterKit): toolbar (negrito/itálico/strike/code/H1/H2/listas/citação/undo/redo), `value` HTML controlado, área editável tematizada por `--tempest-*`.
- **`@tiptap/react` + `@tiptap/starter-kit` são peers OPCIONAIS, externalizados** — apps que não usam o editor não pagam nada (padrão "caller injeta a dep pesada", igual charts). Instale só se for usar.
- Tests +5. Docs bilíngues novas; entry de `size-limit` (~1.3 KB sem tiptap). Caps alinhados (CJS 52 KB, css 17 KB).

## [0.10.0] — 2026-06-27

### Integração full-stack Tempest (React ⇄ FastAPI)

Conjunto de recursos que alinham o frontend aos contratos do `tempest-fastapi-sdk`, sem cola manual. Recipe bilíngue nova: **Integração FastAPI (full-stack)**.

- **Erro tipado (`TempestApiError`)**: toda resposta não-2xx de `createApiClient`/`uploadWithProgress` vira um `Error` real com `code`, `requestId` e `retryAfter`, espelhando o envelope `{ detail, code, details.request_id }` do backend. Novos exports `TempestApiError`, `isApiError`, `buildApiError`. `ApiError` ganhou os campos `code?`, `requestId?`, `retryAfter?`.
- **`X-Request-ID`**: `createApiClient` e `uploadWithProgress` enviam um id de correlação por request (config `requestId?: () => string`, default gerado), reusam o mesmo id no retry pós-refresh, e ecoam de volta em `ApiError.requestId` (body → header → enviado). Casa com o `RequestIDMiddleware` do backend.
- **`Retry-After`**: `buildApiError` parseia o header (segundos ou HTTP-date) em `ApiError.retryAfter`; `retry()` honra automaticamente em `429`/`503` (cap em `maxDelay`, flag `respectRetryAfter`).
- **Paginação**: novos `OffsetPage<T>` / `CursorPage<T>` + guards `isOffsetPage`/`isCursorPage` + `emptyOffsetPage`, e os hooks **`usePaginatedQuery`** (offset, `keepPreviousData`, `next`/`prev`/`setPage`, `hasNext`/`pageCount`; opção `sizeParam` para `size` — default, `fastapi-pagination` — ou `page_size`) e **`useCursorQuery`** (cursor → `useInfiniteQuery`, `next_cursor` → `getNextPageParam`).
- **Preset de auth (`createTempestAuth`)**: liga `createAuthStore` + `createRefreshQueue` + `createApiClient` ao contrato real — login `{ access_token, token_type }`, `Authorization: Bearer`, `401 → refresh → retry` deduplicado, refresh token em body ou cookie httpOnly (`withCredentials`), `mePath` opcional. Retorna `{ useAuthStore, api, login, logout, refresh, getToken }`.

### `tempest gen api` — ciente de paginação + hardening

- Detecta os envelopes de paginação offset (`items + total + pages + size|page_size`) e cursor, resolvendo `$ref`, e gera retornos `OffsetPage<T>` / `CursorPage<T>` importados do SDK.
- Validado contra uma API real (FastAPI, 20 grupos / 77 arquivos, compila limpo contra o SDK + zod v4). Correções vindas do teste real: `{type:"null"}` → `null` (era `Record<string, unknown>`, quebrava query params); query params narrowed a primitivos; dedup de nomes de método colididos; barrel raiz namespaced (`export * as <grupo>`); `z.record(z.string(), …)` (zod v4).

## [0.9.0] — 2026-06-27

### `create-tempest-app --pwa` — scaffold de PWA (paridade com `vite-plugin-pwa`, sem ele)

- Nova flag **`--pwa`** na CLI: gera o app já **instalável**, com **web push**, **offline-first** (precache + runtime cache), **ícones gerados** e **SW funcionando em dev**. Funciona em pasta nova e em modo merge (`.`).
- A flag sobrepõe um overlay `template-pwa/` por cima do template base: `public/manifest.webmanifest` (aponta pros PNGs gerados) + `public/icon.svg` (fonte), `index.html` com link do manifest + `theme-color` + metas apple, `src/sw.ts` (push + notificationclick + skip-waiting + cache), `vite.config.ts` (registra os plugins PWA), `vite.sw.config.ts` (build dedicado do SW → `dist/sw.js`), `main.tsx` registrando o SW em dev e produção, `Dashboard.tsx` com botão **Instalar** (`useBeforeInstallPrompt`) + toggle de notificações (`usePushSubscription`), `.env.example` com `VITE_VAPID_PUBLIC_KEY`, e `sharp` como `devDependency`. O `build` empacota o SW + gera os ícones.
- **Sem `vite-plugin-pwa` nem Workbox**: tudo montado com helpers do próprio SDK.
- Em modo merge, a CLI **nunca sobrescreve arquivos do usuário** — a cópia usa um snapshot dos arquivos pré-existentes como conjunto protegido, respeitado pelo template base e pelo overlay PWA.

### Offline, ícones e SW em dev (novos plugins/helpers)

- **`installPrecache`** + **`installRuntimeCache`** (em `tempest-react-sdk/sw`): precache do app shell com `navigateFallback` offline (SPA), versão de cache + limpeza no `activate`, e caching por rota (`cache-first` / `network-first` / `stale-while-revalidate`) com `maxEntries` / `maxAgeSeconds` / `networkTimeoutSeconds`.
- **`tempestPwaManifest()`** (em `tempest-react-sdk/vite`): plugin Vite que emite `precache-manifest.json` (todos os assets do build + `version` por conteúdo) — o equivalente sem-dependência ao `__WB_MANIFEST` do Workbox.
- **`tempestPwaIcons()`** (em `tempest-react-sdk/vite`): rasteriza um SVG-fonte no set completo de ícones (`icon-192/512.png`, `maskable-512.png`, `apple-touch-icon.png`) via **`sharp`** (import preguiçoso e opcional — sem ele, avisa e pula em vez de falhar). Equivalente sem-dep ao `@vite-pwa/assets-generator`.
- **`tempestPwaDevSw()`** (em `tempest-react-sdk/vite`): serve `/sw.js` em `npm run dev` compilando `src/sw.ts` na hora com esbuild + um `precache-manifest.json` vazio — fecha o gap "SW em dev".
- Resultado: o `--pwa` atinge **paridade com o `vite-plugin-pwa`** no caso comum (precache, runtime caching, navigateFallback, cleanup, geração de ícones, SW em dev) sem dependência de runtime nova.

### PWA avançado: Background Sync, range requests e splash screens

- **`installBackgroundSync()`** (em `tempest-react-sdk/sw`): enfileira mutações (POST/PUT/PATCH/DELETE) que falham offline numa fila IndexedDB e as **reenvia quando a conexão volta** — via Background Sync API ou, sem ela, oportunisticamente no próximo request. `match`, `queueName`, `maxRetentionMinutes`; respostas 4xx são descartadas. Contrapartida sem-dep ao `BackgroundSyncPlugin` do Workbox.
- **Range requests**: opção `rangeRequests` em `installRuntimeCache` serve `206 Partial Content` fatiando o recurso cacheado (seek de áudio/vídeo offline), e o helper **`createPartialResponse(request, response)`** fica exportado pra uso manual. Equivalente ao `RangeRequestsPlugin`.
- **Splash screens (Apple)**: opção `appleSplash` em `tempestPwaIcons` gera as launch images por device (iPhone/iPad portrait) e injeta os `<link rel="apple-touch-startup-image">` no `index.html`. Tipo `AppleSplashSpec` exportado pra customizar a lista. Equivalente ao gerador de splash do `@vite-pwa/assets-generator`.
- Com isso o `--pwa` cobre **também** os três itens que antes ficavam só no `vite-plugin-pwa` — paridade praticamente total no caso comum.

### Novo subpath `tempest-react-sdk/sw`

- Os helpers de service worker (`installPushHandler`, `installNotificationClickHandler`, `installSkipWaitingListener`, `installPrecache`, `installRuntimeCache`, `createPartialResponse`, `installBackgroundSync`, `registerServiceWorker`, `skipWaiting`, `unregisterAllServiceWorkers`) têm um **subpath dedicado e sem React**: `tempest-react-sdk/sw`. Ideal pra empacotar no seu `sw.ts` sem arrastar o grafo de componentes pro escopo do worker. O barrel raiz continua exportando tudo.

### CLI `tempest gen api` — OpenAPI → cliente tipado

- Novo subcomando **`tempest gen api`**: lê um schema OpenAPI (arquivo ou URL, ex. `/openapi.json`) e gera, por grupo de rotas (tag), schemas **Zod** + tipos TypeScript + classes de serviço tipadas. `--out <dir>` define o destino.
- Gerador em `bin/lib/openapi/` (ESM puro, com testes) — sem dependências novas.

## [0.8.0] — 2026-06-27

### CLI `tempest` — doctor + fix/lint/format

- Novo `bin` **`tempest`** no pacote (`npx tempest <comando>`), além do `create-tempest-app`:
  - **`tempest doctor`** — diagnóstico do projeto no estilo `flutter doctor` (Node, SDK instalado, `createViteConfig`, alias `@/*`, import do `styles.css`, ESLint/Prettier, `.env`). Sai com código 1 em problemas bloqueantes.
  - **`tempest fix`** — organiza imports, **remove imports não usados**, limpa linhas em branco extras/espaços no fim e roda Prettier (via `eslint --fix` + `prettier --write`).
  - **`tempest lint`** (report) e **`tempest format`** (só Prettier).
- Template do scaffold ganhou `eslint-plugin-simple-import-sort` + `eslint-plugin-unused-imports` + regras de whitespace, `prettier` + `.prettierrc.json`, e scripts `doctor`/`fix`/`format`.
- Dead-code profundo (funções/exports órfãos) fica fora — só imports/vars (seguro); report dedicado é trabalho futuro.

## [0.7.0] — 2026-06-27

> Inclui também tudo que foi preparado em `0.6.0` e `0.6.1` (nunca publicados no npm — ver entradas abaixo): **app foundation** (router/store/app/vite), **CLI `create-tempest-app`** embarcada como `bin`, migração do publish para **Trusted Publishing (OIDC)**.

### Utilitários genéricos novos (`src/utils/`)

- **Arrays**: `groupBy`, `uniqueBy`, `chunk`, `range`.
- **Objects**: `pick`, `omit`, `deepMerge`, `isEmpty`.
- **Type guards**: `isDefined`, `isString`, `isNumber`, `isPlainObject`, `assertNever`.
- **Funções**: `debounce`, `throttle`, `once`, `memoizeOne` (funções puras — distintas dos hooks `useDebounce`/`useThrottle`).
- **Promises**: `sleep`, `withTimeout`.
- **Ids**: `randomId`.
- **Strings** (extras): `capitalize`, `camelCase`, `kebabCase`, `pluralize`.
- **Numbers** (extras): `formatBytes`, `formatCompactNumber`.
- `src/utils/index.ts` agora exporta toda a superfície; o barrel raiz passou a `export * from "./utils"`.

### Componentes genéricos novos (`src/components/`)

- **Display**: `CopyButton`, `RelativeTime`, `Money`, `TruncateText`, `VisuallyHidden`.
- **Headless / lógicos**: `Portal`, `ClickOutside`, `ConditionalWrapper`, `For`, `ErrorText`.
- **Mídia / conteúdo**: `Image` (fallback + lazy), `DataList`, `DescriptionList`.

### Componentes shadcn-parity novos (`src/components/`)

Preenchem as lacunas vs shadcn/ui — sem dependências novas (construídos sobre Popover/DropdownMenu/Modal/Table/Portal + hooks existentes):

- **Essenciais**: `Toggle`, `ToggleGroup` (+ `ToggleGroupItem`), `Label`, `Collapsible`, `ContextMenu`, `HoverCard`, `Command` (palette ⌘K).
- **Layout/UX**: `ScrollArea`, `Resizable`, `Calendar` (grid de mês standalone).
- **Navegação/conteúdo**: `NavigationMenu`, `Menubar`, `Carousel`.
- **DataTable**: wrapper com sort/filtro/paginação client-side sobre o `Table` (sem dep tanstack).
- `Chart` ficou de fora de propósito — o app injeta recharts/visx direto (padrão "caller injeta").

### Docs

- Nova página **Utilitários** (`utilities.md`) e **Utilitários & headless** (`components/utility.md`) — bilíngues PT-BR + EN-US.
- Catálogo **Overlays & avançados** (`components/advanced.md`) — bilíngue — para os componentes shadcn-parity.

## [0.6.1] — 2026-06-21 · **nunca publicada**

> Esta seção documenta trabalho que **não** saiu sob este número: não existe tag
> `v0.6.1` nem versão `0.6.1` no npm — o npm vai de `0.5.1` direto para
> `0.7.0`. O conteúdo abaixo chegou ao público na **0.7.0**. Mantida porque é
> história do repo; anotada porque prometia uma versão instalável que nunca
> existiu.

### CLI `create-tempest-app` embarcada na lib

- A CLI de scaffolding agora **vem dentro do pacote `tempest-react-sdk`** como `bin` (`create-tempest-app`) — não é mais um pacote npm separado. Instala a lib e o comando fica disponível:
  - Projeto novo: `npx -p tempest-react-sdk create-tempest-app my-app`.
  - Projeto existente (já com a lib): `npx create-tempest-app .` escreve `src/` + configs no diretório atual, **pulando arquivos que já existem** e fazendo **merge** dos scripts/deps no `package.json` existente (preserva `name`/`version`/scripts próprios).
- O `bin` carimba no `package.json` gerado a **versão do SDK que o produziu** (`tempest-react-sdk: ^<versão>`), em vez de pin fixo.
- `template/` e `bin/` entram no tarball publicado (`files`).
- O app gerado já vem com **ESLint 9** (flat config react-hooks + react-refresh, scripts `lint`/`lint:fix`) e `tsconfig` estrito (`noImplicitOverride` + `forceConsistentCasingInFileNames`).

## [0.6.0] — 2026-06-21 · **nunca publicada**

> Esta seção documenta trabalho que **não** saiu sob este número: não existe tag
> `v0.6.0` nem versão `0.6.0` no npm — o npm vai de `0.5.1` direto para
> `0.7.0`. O conteúdo abaixo chegou ao público na **0.7.0**. Mantida porque é
> história do repo; anotada porque prometia uma versão instalável que nunca
> existiu.

Estrutura de aplicação: o SDK passa a oferecer uma fundação opinativa para projetos React — Vite com alias `@`, roteamento declarativo (React Router v7), estado com Zustand e cache com TanStack Query já fiados —, além de uma CLI de scaffolding.

### Módulos novos

- **`src/router/`** — roteamento React Router v7 (modo declarativo) embrulhado pelo SDK:
  - `defineRoutes(routes)` — helper tipado pra árvore de rotas declarativa (`TempestRouteObject`: `path`/`index`/`element`/`lazy`/`children`/`guard`/`redirectTo`/`caseSensitive`).
  - `<AppRouter routes router? basename? initialEntries? fallback? />` — monta o router (`browser`/`hash`/`memory`), o boundary `<Suspense>` pra rotas `lazy` e os redirects de `guard` por rota.
  - `<RouteGuard when redirectTo? replace? />` — guarda declarativa standalone (combina com `createAuthStore`).
  - Re-exporta os primitivos declarativos (`Link`, `NavLink`, `Outlet`, `Navigate`, `useNavigate`, `useParams`, `useSearchParams`, `useLocation`, `useMatch`, `useRouteError`, `redirect`, `BrowserRouter`/`HashRouter`/`MemoryRouter`/`Routes`/`Route`) — apps importam toda a superfície de rotas do próprio SDK.
- **`src/store/`** — fábricas Zustand genéricas:
  - `createStore<T>(initializer, { persist? })` — contraparte genérica do `createAuthStore`, com `persist` opcional (`name`/`storage`/`partialize`/`version`/`migrate`).
  - `createSelectors(store)` — gera `store.use.<campo>()` (assinatura por slice, menos re-renders).
- **`src/app/`** — `<AppProviders query? theme? i18n? errorBoundary? />` compõe ErrorBoundary → QueryProvider → ThemeProvider → I18nProvider num único bloco. Query e theme ligados por padrão; i18n e error boundary opt-in.
- **`src/vite/`** (subpath novo `tempest-react-sdk/vite`) — `createViteConfig(options?)`: liga `@vitejs/plugin-react`, alias `@` → `src` e defaults de dev server (porta, host, proxy com shorthand string, `overrides`). Entry Node-only, separada do barrel do browser.

### CLI nova: `create-tempest-app`

- Pacote separado (`npm create tempest-app my-app`) que gera um projeto Vite + React 19 + TypeScript já fiado com o SDK: `vite.config.ts` com `createViteConfig`, `App.tsx` com `AppProviders` + `AppRouter`, `routes.tsx` com `defineRoutes` (incluindo rota `lazy` + `guard`), `stores/auth.ts` com `createAuthStore` + `createSelectors`, `lib/api.ts` com `createApiClient` + `createQueryKeys`. Zero dependências de runtime.

### Dependências

- `react-router-dom@^7` agora é **dependency direta** (instalada junto com o SDK; externalizada no bundle).
- `vite` e `@vitejs/plugin-react` viram **peer dependencies opcionais** (só pro helper `tempest-react-sdk/vite`; já presentes em qualquer app Vite).

### Docs

- Nova seção **Estrutura de aplicação** no site (bilíngue PT-BR + EN-US): `scaffold`, `vite-config`, `routing`, `state`, `app-providers`.

## [0.5.1] — 2026-05-17

### Documentação

- **Catálogo de componentes reorganizado em `docs/components/`** (8 arquivos por categoria) com props detalhadas + exemplos + notas de a11y para cada componente:
  - [inputs.md](./docs/components/inputs.md) — 17 controles (Input, Select, Combobox, PinInput, PasswordInput, StepperInput, etc.).
  - [actions.md](./docs/components/actions.md) — Button, Tooltip, DropdownMenu, Popover, ConfirmDialog.
  - [navigation.md](./docs/components/navigation.md) — Navbar, Sidebar, BottomNavigation, Tabs, Stepper, Breadcrumbs, Pagination, SegmentedControl.
  - [overlay.md](./docs/components/overlay.md) — Modal, Drawer, BottomSheet.
  - [layout.md](./docs/components/layout.md) — AppShell, Page, Container, Stack, Grid, Divider, Spacer, Center, AspectRatio, SafeArea, Show/Hide + responsive value pattern.
  - [data.md](./docs/components/data.md) — Table, VirtualList, Accordion, Timeline.
  - [feedback.md](./docs/components/feedback.md) — Alert, Banner, Badge, Tag, Stat, Progress, Spinner, Skeleton, Toast, EmptyState, ErrorState.
  - [identity.md](./docs/components/identity.md) — Avatar, Card, Kbd.
- **`docs/testing.md`** — doc dedicada ao subpath `tempest-react-sdk/testing` com integração MSW + vitest fetch stub.
- `docs/components.md` virou stub apontando pra `docs/components/`.
- `docs/README.md` atualizado com índice por subpasta.

## [0.5.0] — 2026-05-17

### Hooks novos

- **`usePrevious<T>(value)`** — valor da renderização anterior.
- **`useInterval(fn, delay | null)`** — setInterval reativo, `null` pausa, callback em ref (sem reassinar).
- **`useTimeout(fn, delay | null)`** — equivalente pra timeout.
- **`useThrottle<T>(value, ms)`** — throttle leading + trailing.
- **`useWindowSize()`** — `{ width, height }` SSR-safe.
- **`useHover<T>(ref)`** — boolean reativo pra mouseenter/leave.
- **`useLongPress(ref, fn, { delay, moveThreshold })`** — long-press gesture com cancelamento por movimento ou pointerup precoce.

### Componentes novos

- **`PinInput`** — OTP/one-time-code style com N células, paste support, auto-advance, backspace/arrow nav, masked option, sizes `sm/md/lg`, `type: numeric|alphanumeric`.
- **`PasswordInput`** — toggle show/hide + strength meter opcional (5 níveis). Helper `estimatePasswordStrength(value)` exposto.
- **`SegmentedControl`** — iOS-style pill bar, 2-5 opções mutuamente exclusivas, sizes, fullWidth, ícones por opção.
- **`StepperInput`** — `+ / −` numeric com clamp em `min/max`, custom `format()`, sizes, disabled.
- **`Timeline`** — feed vertical com markers coloridos (primary/success/warning/danger/neutral), conector entre items, slots title/description/meta/icon.

### Utils

- **`slugify(str)`** — URL-safe slug, strip diacritics, collapse separators, lowercase.
- **`truncate(str, max, suffix?)`** — corta strings com ellipsis (`…` default) ou suffix custom.
- **`clamp(value, min, max)`** — bounded numeric, NaN-safe, swap-tolerant.
- **`relativeTime(date, { locale?, now? })`** — "agora há pouco" / "5 min atrás" / "em 3 dias". Locales `pt-BR` (default) + `en`. Aceita `Date | string | number`.

### Stats

- 758 testes em 225 arquivos (era 682 / 210).
- 7 hooks novos, 5 componentes novos, 4 utils novos.

## [0.4.0] — 2026-05-17

### Navegação mobile/desktop

- **`Navbar`** — app bar superior, slots `logo`/`nav`/`actions`, sticky default, tones `surface/primary/transparent`, safe-area top.
- **`Sidebar`** — desktop nav, `items: SidebarItem[]`, `collapsed`, slots `header`/`footer`, badge support, width controlável.
- **`BottomNavigation`** — tab bar mobile fixa no rodapé, 3-5 itens, badges, safe-area bottom.
- **`BottomSheet`** — slide-up modal mobile com drag handle, portal, scroll lock, dismissOnBackdrop/Esc.
- **`AppShell`** — composer responsivo: navbar + sidebar (desktop) / bottomNav (mobile) + main + footer. `sidebarBreakpoint` ajusta switch.
- **`Page`** — page wrapper com header (`title`/`eyebrow`/`description`/`actions`) + `toolbar` + content + `footer`.

### Conteúdo

- **`Banner`** — banner persistente top-of-page. `variant: info/success/warning/danger`, dismissible, action slot.
- **`Tag`** — chip removível pra filter tokens. `variant`, `size`, `onRemove`.
- **`Stat`** — KPI card. `label`, `value`, `delta` (trend up/down inferido por `+`/`-`), `hint`, `icon`.
- **`SafeArea`** — `env(safe-area-inset-*)` padding por edge — wrap content que esbarra em chrome iOS/Android.

### Forms

- **`FormField`** — wrapper RHF `Controller` + zod auto. Aceita qualquer control que receba `{ value, onChange, error, label }` via `cloneElement`. Funciona com `FormProvider` (preferido) ou `control` prop explícita.
- **`useFieldArray`** re-export tipado (já vinha do user, agora documentado).

### OAuth (novo módulo `src/oauth/`)

- **`GoogleSignIn`** — wrapper sobre `@react-oauth/google`'s `<GoogleLogin>`. Aceita o componente Google via prop `component` (não vira peer dep). Normaliza `onSuccess` → `OAuthCredential` (`idToken`, `provider`, `raw`), `onError` → `OAuthError` (`provider`, `code`, `message`, `raw`).
- **`useOAuthCallback<T>`** — hook pra `/callback` route. Exchange one-shot com `{ loading, data, error, status }`. StrictMode-safe (ref guard).
- Tipos: `OAuthCredential`, `OAuthError`, `GoogleSignInTheme/Text/Shape/Size`, `UseOAuthCallbackOptions`, `UseOAuthCallbackResult`.

### Testing (novo subpath `tempest-react-sdk/testing`)

- **`createMockHandlers`** — factory MSW-shaped (`method/path/status/body/headers/delayMs`). MSW não é peer dep; output é puro data-shape que o consumidor passa pra `http.<method>` ou similar.
- Bundle separado (~0.3KB ESM) — não polui o main bundle.

### Build / CI

- **Subpath entries**: vite multi-entry config. `tempest-react-sdk` (main) + `tempest-react-sdk/testing` (standalone).
- `package.json` `exports` mapeia `./testing` para `dist/testing.{js,cjs,d.ts}`.
- **`.size-limit.json`** + **`.github/workflows/size-limit.yml`** — bundle size budget enforcement. Main ESM ≤ 50KB, CJS ≤ 45KB, testing ≤ 2KB, styles.css ≤ 15KB.

### Documentação

- `docs/hooks.md` reescrito — todos 22 hooks (DOM/viewport + estado), exemplos pra `useBreakpoint`, `useLocalStorage`, `useAsync`, `useEventListener`, `useToggle`, `useStableCallback`.
- `docs/components.md` reescrito — catálogo completo reorganizado em 9 categorias (Entrada / Ação / Navegação / Overlay / Layout / Dados / Status / Texto / Identidade) + seções OAuth + Testing.

### Stats

- 682 testes em 210 arquivos (era 670 / 206).
- Main bundle: ESM ~149KB / CJS ~106KB (gzip 42/36KB).
- Testing bundle: 0.31KB ESM (0.23KB gzip).
- CSS bundle: 86KB / 13KB gzip.

## [0.3.0] — 2026-05-17

Trabalho de estilos + responsive + componentes novos.

### Tokens

- **Cor**: scale `--tempest-primary-50..900`, `--tempest-gray-50..900`, status triplets `*-fg/bg/border/solid` (`success`/`warning`/`danger`/`info`), focus ring tokens (`--tempest-focus-ring-color/width/offset`), shadow `xs`/`xl`/`inner`, radius `xs`/`2xl`. Dark theme atualizado.
- **Typography**: `typography.css` novo — `--tempest-text-2xs..6xl`, line-heights, weights, tracking, **fluid type** `--tempest-text-fluid-*` com `clamp()`.
- **Motion**: `motion.css` novo — durations `instant/fast/base/slow/slower`, easings (`out`/`in-out`/`emphasized`/`bounce`), composite transitions, `prefers-reduced-motion` global.
- **Density**: `density.css` novo — `data-tempest-density="compact|comfortable|spacious|touch"` ajusta heights/padding/font/radius dos controles. Auto-bump em `@media (pointer: coarse)`.
- **Breakpoints**: `--tempest-bp-xs/sm/md/lg/xl/2xl` (480/640/768/1024/1280/1536).
- **Safe-area**: `--tempest-safe-area-top/right/bottom/left` com fallback 0.

### Componentes novos

- `Alert` — variants `neutral/info/success/warning/danger` × `appearance="soft|solid|outline"` + icon/dismiss.
- `Kbd` — chave de teclado estilizada, sizes `sm/md/lg`.
- `Divider` — horizontal/vertical, solid/dashed, label com align.
- `Accordion` — single/multiple mode, controlled/uncontrolled.
- `Popover` — anchor + outside-click + Esc dismiss.
- `DropdownMenu` — entries `item`/`separator`/`label`, keyboard nav.
- `RatingStars` — radio group, sizes, readonly.
- `RangeSlider` — dual-thumb, clamp low ≤ high, format callback.
- `Combobox` — Select com search/filter, keyboard nav.
- `<Show>` / `<Hide>` — breakpoint-conditional render (SSR-safe).
- `Spacer` — flex push (`axis="both|x|y"`) — substitui `<div style={{ flex: 1 }}>`.
- `Center` — centraliza children (`axis="both|horizontal|vertical"` + `minHeight`).
- `AspectRatio` — preserva proporção pra media (`ratio={16/9}` default, aceita qualquer número).

### Componentes refatorados

- `Button` — variants novos `success`/`soft`/`outline`/`link`, sizes `xs`/`xl`, props `iconOnly`/`pill`, hover-only gated, touch hit-slop em pointer-coarse.
- `Badge` — `appearance="soft|solid|outline"`, `shape="pill|square"`, `dot`, prop `primary` variant, sizes `sm/md/lg`.
- `Card` — `elevation="flat|default|raised|elevated"`, prop `interactive`, slot `footer`.
- `Modal` — sizes `2xl`/`3xl`, props `fullscreen`/`fullscreenOnMobile`, padding interno reduzido < 640px, `dvh` fallback, safe-area.
- `Drawer` — props `mobilePlacement` (auto-switch para bottom-sheet) + `showHandle` (drag indicator), safe-area, motion tokens.
- `Table` — `priority="tablet|desktop"` por coluna + prop `stackOnMobile` (rows viram cards label/value).
- `Toast` — prop `position` (top/bottom × left/center/right), auto-stretch full-width < 480px, safe-area.
- `Input` — prop `size="sm|md|lg"`.
- `Spinner` — sizes `xs`/`xl` novos.
- `Tabs` — fade-edge mask em overflow horizontal.
- `Container` — padding responsivo (16/24/32px por bp).
- `Stack`/`Grid` — `direction`/`columns`/`gap` aceitam `{ mobile, tablet, desktop }`.
- Todos componentes restantes (ChipInput/ConfirmDialog/DatePicker/EmptyState/ErrorState/FileUpload/Form/Progress/SearchBar/Avatar/Stepper/Pagination/Breadcrumbs/Select/Textarea/Checkbox/Switch/Radio/Tooltip/Skeleton) refatorados para usar tokens novos (typography/motion/focus ring/density).

### Hooks novos

- `useBreakpoint()` — retorna `current/width/above/below/isMobile/isTablet/isDesktop`.
- `useEventListener(name, handler, target?, options?)` — wrap genérico SSR-safe.
- `useLocalStorage<T>(key, default)` — state sincronizado com cross-tab via `storage` event.
- `useToggle(initial?)` — açúcar pra boolean state.
- `useAsync(fn, deps?, { immediate? })` — track `idle/pending/success/error`.

### Estilos globais

- `styles/responsive.css` — utilities `tempest-hide-mobile/tablet/desktop`, `tempest-show-only-*`, `tempest-hide-touch`, `tempest-hide-print`.
- `styles/print.css` — esconde overlays/portais, grayscale, page-break, `(href)` em links.
- `reset.css` modernizado (`modern-normalize` style).
- Hover effects atrás de `@media (hover: hover) and (pointer: fine)`.

### Documentação

- `docs/styles.md` — guia completo: 14 seções cobrindo tokens, variants, responsive, touch, safe-area, fluid type, print, política de versionamento.

### Numbers

- 225 módulos transformados na build (era 191 em v0.2.0).
- **628 tests passando em 196 arquivos** (era 487 em v0.1.4, 510 em v0.2.0).
- CSS bundle: 74 KB → **10.6 KB gzip**.
- JS bundle: 133 KB → **37.5 KB gzip** (CJS 95 KB → 32.1 KB gzip).

## [0.2.0] — 2026-05-17

### Mudança arquitetural — child deps agora são `dependencies`

Decisão original do v0.1.x ("peer deps opcionais") **revertida**. A partir de v0.2.0, as dependências filhas são instaladas automaticamente junto com o SDK.

**Antes (v0.1.x):**

```bash
npm install tempest-react-sdk react react-dom \
  @tanstack/react-query zod zustand react-hook-form lucide-react
```

**Agora (v0.2.0+):**

```bash
npm install tempest-react-sdk react react-dom
```

`zod`, `zustand`, `dexie`, `react-hook-form`, `@tanstack/react-query`, `lucide-react` saíram de `peerDependencies` (+ `peerDependenciesMeta.optional`) e entraram em `dependencies`. Continuam externalizadas no `vite.config.ts` Rollup config — o bundle publicado do SDK **não cresce** (ESM ~114KB, CJS ~82KB).

`react` e `react-dom` continuam como peer dep (regra de uma única instância React).

### Por que

- Onboarding mais simples — `npm install tempest-react-sdk` traz tudo. Apps que usam alofans/transport patterns não precisam mais lembrar a lista de peers.
- Versões de child deps são gerenciadas pelo SDK — apps não precisam atualizar manualmente quando o SDK bumps `zod` ou `zustand`.
- Apps que querem versão diferente continuam pinando no próprio `package.json`; npm dedup resolve quando ranges são compatíveis.

### Conflitos de versão

Se o app já pina `zod@3.20` por exemplo, npm dedup quando range é compatível. Se ranges divergem (`^3.23` do SDK vs `^3.20` do app), npm pode instalar duas cópias — o app deve forçar uma versão única no seu `package.json` ou abrir issue se o range do SDK for muito apertado.

### Workflow CI ajustado

Smoke install simplificado em `.github/workflows/release-npm.yml` — instala apenas `react@^19 react-dom@^19`; as outras chegam via dependência transitiva do tarball.

### Outras mudanças desta release

- **Stack responsivo**: `Stack.direction` agora aceita `ResponsiveValue<StackDirection>` (`{ base, sm, md, lg, xl }`) — combina com `useMediaQuery` interno pra trocar de vertical/horizontal por breakpoint.
- **Table priority**: `TableColumn.priority: "always" | "tablet" | "desktop"` esconde colunas por viewport.
- Re-exports faltando: `ResponsiveValue` / `StackDirection` em `src/components/Layout/index.ts`, `TablePriority` em `src/components/Table/index.ts`.
- Novos style modules: `src/styles/print.css` (estilos para `@media print`), `src/styles/responsive.css` (breakpoint tokens). `index.css` importa ambos.
- Refresh visual contínuo em vários componentes (Button, Card, Drawer, ...).
- CSS bundle: 54 → 59 KB (gzip 8 → 9 KB).

## [0.1.6] — 2026-05-17

### Adicionado

- **`Alert`** — banner inline com `variant: info/success/warning/danger` e `appearance: filled/subtle`. Slot pra título, descrição e ação.
- **`Divider`** — separador horizontal/vertical com `variant: solid/dashed/dotted` e `align: start/center/end` para texto inline.
- **`Kbd`** — `<kbd>` styled pra atalhos. `size: sm/md/lg`. Compose: `<Kbd>Ctrl</Kbd>+<Kbd>K</Kbd>`.
- **`docs/styles.md`** — referência de tokens CSS + estratégia de customização.

### Atualizado

- Refresh visual em ~14 componentes (Breadcrumbs, Checkbox, Drawer, Pagination, Radio, Select, Skeleton, Spinner, Stepper, Switch, Table, Tabs, Textarea, Toast, Tooltip) usando density/motion/typography tokens.
- `docs/components.md` inclui Alert/Divider/Kbd.
- `CLAUDE.md` snapshot v0.1.6 (499 testes, 39+ componentes).

### Stats

- 499 testes (+12), 172 arquivos (+3).
- ESM ~104KB / CJS ~78KB / CSS 40 → 54KB (gzip 7 → 8KB).

## [0.1.5] — 2026-05-17

### Componentes

- **`Input.size`**: nova prop tipada `InputSize = "sm" | "md" | "lg"` (default `"md"`). Substitui o `size?: number` herdado do HTMLInputAttributes via `Omit<..., "size">`. Drive height/padding/font via tokens density-aware.
- **Button / Card / Badge / Modal**: refresh visual (CSS expandido — variantes / hover / focus states / size scale via tokens).
- **Estilos globais** (`src/styles/`):
  - Expansão de `colors.css` (paleta completa light/dark com semânticos).
  - Novos arquivos: `density.css` (tokens de spacing/sizing escalados), `motion.css` (tokens de transição/animation), `typography.css` (tokens font-family/size/weight/line-height).
  - `reset.css` ampliado e `index.css` importa os novos.
  - CSS bundle: 33KB → 40KB (gzip 6 → 7KB).

### Documentação

- `docs/telemetry.md`: reescrita completa com adapters concretos (Sentry, PostHog), interface formal, exemplo Datadog custom.
- `docs/feature-flags.md`: reescrita completa com adapters GrowthBook e LaunchDarkly, interface formal, exemplo Unleash custom.
- `docs/forms.md`: nova seção "Layout — `Form` + subcomponentes" cobrindo `Form` / `FormSection` / `FormRow` / `FormActions` (stack/inline/grid variants).
- `docs/components.md`: tabela completa reorganizada por categoria (Entrada, Ação, Overlay, Dados, Status, Identidade, Layout). Cobre todos os 36+ componentes.
- `docs/auth.md`: cobre todos os 5 exports (`createAuthStore`, `AuthGuard`, JWT helpers, `lazyWithRetry`, `createRefreshQueue`) com pattern de uso completo.
- `docs/release.md`: novo doc descrevendo pipeline tag-push + comandos make + workflow CI + provenance signing + segredos.
- `docs/README.md`: index inclui release.md.
- `CLAUDE.md`: snapshot atualizado para v0.1.4 (publicado), changeset refs removidos, comandos de release refletem `make release TAG=X`.

### Corrigido

- `DatePicker`: `Omit<InputHTMLAttributes<HTMLInputElement>, "size">` — necessário após `Input.size` mudar de `number` para `InputSize` union.

## [0.1.4] — 2026-05-17

### Adicionado

- **`createPostHogTelemetryAdapter`** — `TelemetryAdapter` wrapping `posthog-js`. `identify` → `posthog.identify(id, traits)` (ou `reset()` quando `null`), `track` → `posthog.capture(name, props)`, `captureException` → `posthog.captureException(err, ctx)` quando disponível com fallback para `capture("$exception", { ... })`, `init` opcional para chamar `posthog.init(apiKey, options)` no mount do provider. 8 testes novos.
- **`createGrowthBookFeatureFlagsAdapter`** — `FeatureFlagsAdapter` wrapping uma instância `GrowthBook`. `isEnabled` → `growthbook.isOn`, `get` → `growthbook.getFeatureValue`, `onChange` instala `setRenderer` lazy na primeira inscrição e multiplexa para todos os listeners. 5 testes novos.
- **`createLaunchDarklyFeatureFlagsAdapter`** — `FeatureFlagsAdapter` wrapping `launchdarkly-js-client-sdk`. `isEnabled` → `client.variation(key, default) === true`, `get` → `client.variation`, `onChange` → `client.on("change", listener)` + `client.off` no unsubscribe. 5 testes novos.
- Tipos exportados: `PostHogLike`, `CreatePostHogTelemetryAdapterOptions`, `GrowthBookLike`, `CreateGrowthBookFeatureFlagsAdapterOptions`, `LDClientLike`, `CreateLaunchDarklyFeatureFlagsAdapterOptions`.
- Nenhuma das três SDKs (`posthog-js`, `@growthbook/growthbook`, `launchdarkly-js-client-sdk`) é peer dep — apps instalam só o que usam, adapter só toca na instância fornecida.

## [0.1.3] — 2026-05-17

### Adicionado

- **`createSentryTelemetryAdapter`** — concrete `TelemetryAdapter` para `@sentry/browser`. Mapeia `identify` → `Sentry.setUser`, `track` → `Sentry.addBreadcrumb`, `captureException` → `Sentry.captureException`, `flush` → `Sentry.flush`. Aceita `initOptions` (chamado em `provider.init`), `flushTimeout` (default 2000ms), `breadcrumbCategory` (default `"app"`).
- `@sentry/browser` é injetado pelo caller (não vira peer dep) — apps que já inicializam Sentry no startup passam a instância existente; apps que não usam não pagam pelo bundle.
- Tipo `SentryLike` exporta a interface mínima da SDK Sentry usada — útil para mocks.
- 11 testes novos cobrindo init com/sem initOptions, identify mapping (incluindo traits), null user, breadcrumb props, custom category, captureException context, flush + flush no-op quando ausente.

### Corrigido

- README telemetry recipe: `consoleTelemetryAdapter` é **value** (não função) — uso correto `adapter={consoleTelemetryAdapter}`. `track` aceita `{ name, properties }`, não `(name, properties)`.
- README telemetry recipe: `useTelemetry()` retorna `null` quando provider ausente — call sites devem optional-chain.

## [0.1.2] — 2026-05-17

### Adicionado

- **`Form` component** com 3 variantes de layout: `stack` (default, fields verticais), `inline` (linha horizontal com wrap, alinhada ao fim), `grid` (N colunas via `columns` prop). Aceita `gap` (number → escala 4px ou CSS string).
- **`FormSection`** — subgrupo titulado com `title`/`description` e layout independente do pai (stack/inline/grid + columns/gap próprios).
- **`FormRow`** — força side-by-side row dentro de forms stacked (útil pra agrupar CEP+cidade, expiry+CVV). Children dividem largura igualmente.
- **`FormActions`** — footer row de botões com `align` (start/center/end/between).
- 13 testes novos cobrindo layouts, gap conversion, grid template columns, alignment, submit handler.

## [0.1.1] — 2026-05-17

### Documentado

- README: nova seção **Recommended stack** declarando Vite + React + TypeScript como stack suportada, com link para [vite.dev/guide](https://vite.dev/guide/) e comando bootstrap (`npm create vite@latest my-app -- --template react-ts`).
- README: expansão completa do README (TOC, peer-deps table, architecture diagram, quickstart com providers, 31 recipes cobrindo todos os módulos, theming reference, conventions, dev & release sections) modelada no padrão `tempest-fastapi-sdk`.

### Infra

- Pipeline de release reescrito: substituído fluxo changesets por tag-push workflow (`.github/workflows/release-npm.yml`) + `Makefile` + `scripts/release.sh` adaptados de `localm-web`. Push de tag `v*.*.*` → CI valida (lint + format + typecheck + test + build + smoke-install) → `npm publish --provenance` com `NPM_TOKEN`.
- `prepublishOnly` script garante typecheck + lint + test + build antes de `npm publish` manual.
- Workflow CI smoke step instala **todos** peer deps opcionais (`@tanstack/react-query`, `zod`, `zustand`, `dexie`, `react-hook-form`, `lucide-react`) — ESM eager-resolve quebrava o import sem isso.
- Repo-wide `prettier --write` aplicado em 126 arquivos (husky pre-commit só formatava staged via lint-staged).
- `RELEASES.md` gerado automaticamente a partir das git tags via `make releases-md`.

### Corrigido

- Typecheck: removidos `@ts-expect-error` órfãos em 11 arquivos de teste; `KeyBuilder` em `src/query/create-query-keys.ts` aceita assinaturas tipadas mais estreitas; `ErrorBoundary.reset.test.tsx` não declara mais `namespace JSX { interface Element {} }` (conflitava com jsx-runtime).
- `package.json`: `author`, `homepage`, `repository`, `bugs` apontam para `mauriciobenjamin700/tempest-react-sdk` (antes era placeholder `tempest/`).

## [0.1.0] — Inicial

### Adicionado

- **HTTP**: `createApiClient`, `parseResponse`, `uploadWithProgress`.
- **Auth**: `createAuthStore` (zustand), `AuthGuard` router-agnostic.
- **Query**: `QueryProvider`, `createQueryKeys`, `STALE_TIME` / `CACHE_TIME` / `REFETCH_TIME`.
- **SSE**: `createEventStream`, `useEventStream` (reconnect exponencial, heartbeat).
- **WebSocket**: `createWebSocket`, `useWebSocket`.
- **Web Push**: `WebPushClient`, `usePushSubscription`.
- **Service Worker**: `registerServiceWorker`, `installPushHandler`, `installNotificationClickHandler`, `installSkipWaitingListener`.
- **Audio**: `createAudioPlayer`, `playAudio`, `useAudio`.
- **Offline (Dexie)**: `createOfflineStore` (owner-scoped).
- **Forms**: `validateForm`, `zodResolver`, `useZodForm`.
- **Error Boundary**: `ErrorBoundary`, `useErrorHandler`.
- **Tema**: `ThemeProvider`, `useTheme`, `themeInitScript`.
- **i18n**: `I18nProvider`, `useI18n`, `useTranslate`, `createI18n`.
- **Componentes**: Button, Input, Select, Textarea, Modal, ConfirmDialog, Table, Pagination, Badge, Card, Spinner, Skeleton, EmptyState, ErrorState, SearchBar, Toast.
- **Hooks**: `useDebounce`, `usePagination`, `useClientFilter`, `useMediaQuery`.
- **Utils**: `cn`, formatadores BR, `storage`.
- **Styles**: tokens `--tempest-*`, dark via `data-tempest-theme="dark"`.
- **Docs**: 15 markdowns + 3 diagramas drawio.
- **Gallery**: app Vite em `examples/gallery`.
