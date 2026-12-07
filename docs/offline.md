# Offline (IndexedDB)

`createOfflineStore` empacota o Dexie com scoping opcional por owner. Use pra histórico de SSE/push, drafts e cache local que precisa sobreviver a reload.

!!! info "Por que IndexedDB e não `localStorage`?"
    `localStorage` é síncrono, limitado a ~5 MB e só guarda strings. IndexedDB é assíncrono, comporta MBs de dados estruturados e suporta índices/consultas. O `createOfflineStore` esconde a verbosidade do Dexie por trás de um CRUD tipado — e o `dexie` já vem como dependência direta do SDK (v0.2.0+), instalado junto com `npm install tempest-react-sdk`.

## Quando usar

- Mensagens recebidas via SSE/WebSocket que devem ficar visíveis offline.
- Drafts de formulários longos.
- Cache de dados raramente alterados (cidades, categorias) — combina com `initialData` do TanStack Query.

!!! warning "Não use pra estado de UI volátil"
    Toggle de menu, aba ativa, modal aberto — isso é estado de UI que morre no reload. Zustand (veja [State](./state.md)) é muito mais barato. Reserve o offline store pra dados que **precisam** persistir.

## Setup

```ts
import { createOfflineStore } from "tempest-react-sdk";

interface Notification {
  message_id: string;
  owner_id: string;
  type: "NOTIFY" | "PAYMENT-SUCCESS";
  message: string;
  created_at: string;
  read: boolean;
}

export const notificationsStore = createOfflineStore<Notification, string>({
  databaseName: "TempestNotifications",
  version: 1,
  tableName: "notifications",
  indexes: "&message_id, owner_id, read, created_at",
  keyPath: "message_id",
  ownerField: "owner_id",
});
```

Sintaxe do `indexes`: Dexie. `&` = primary key único, vírgulas separam indexes adicionais. `keyPath` aponta a propriedade usada como chave primária (default `"id"`). `ownerField` ativa o scoping multi-tenant — veja abaixo.

## Owner-scoping

Quando `ownerField` está configurado, todo método de leitura/escrita honra um argumento `owner` e persiste esse valor em cada registro. Isso isola os dados de cada usuário no mesmo banco — essencial quando duas contas usam o app no mesmo navegador:

```ts
const userId = "u-42";

// put carimba owner_id = "u-42" automaticamente
await notificationsStore.put(
  {
    message_id: "m-1",
    owner_id: "", // sobrescrito pelo owner
    type: "NOTIFY",
    message: "Bem-vindo",
    created_at: new Date().toISOString(),
    read: false,
  },
  userId,
);

// list só traz registros daquele owner
const mine = await notificationsStore.list(userId);

// count / clear / updateMany também ficam restritos ao owner
await notificationsStore.clear(userId); // não afeta outros usuários
```

!!! tip "Sem `ownerField`, o store vira global"
    Se você não configurar `ownerField`, os métodos ignoram o argumento `owner` e operam sobre a tabela inteira. Use o store global pra dados não associados a um usuário (catálogo de cidades, por exemplo).

### Owner ausente rejeita: `ALL_OWNERS`

Com `ownerField`, os métodos com escopo de dono — `list`, `listBy`, `count`, `countBy`, `clear`, `clearBy` e `updateMany` — **rejeitam com `TypeError`** quando o `owner` falta (`undefined`, `null` ou `""`). Até a 0.101.0, owner ausente significava "todos os donos": num tablet compartilhado, `list(session?.userId)` lido com ninguém logado devolvia os registros de todos os técnicos, e `clear(session?.userId)` no logout apagava o trabalho não sincronizado de todos (#780). Agir sobre todos os donos agora se escreve de propósito, com `ALL_OWNERS`:

```ts
import { ALL_OWNERS, createOfflineStore } from "tempest-react-sdk";

interface Draft {
  id: string;
  owner_id: string;
  text: string;
}

const drafts = createOfflineStore<Draft, string>({
  databaseName: "Rascunhos",
  version: 1,
  tableName: "drafts",
  indexes: "&id, owner_id",
  ownerField: "owner_id",
});

export async function rascunhosDe(userId: string | null): Promise<Draft[]> {
  if (!userId) return [];
  return drafts.list(userId);
}

export async function limparAparelho(): Promise<void> {
  await drafts.clear(ALL_OWNERS);
}
```

`update` e `delete` endereçam um registro pela chave primária e não têm escopo de dono. `put`/`bulkPut` sem `owner` gravam o registro com o dono que ele já traz. O `get` tem as duas formas — a seguir.

### `get` com dono

`get(key)` lê pela chave, seja quem for o dono do registro. Na tela que mostra um registro ao usuário logado, passe o dono: `get(key, userId)` devolve `undefined` para o registro de outro dono, como se ele não estivesse no aparelho.

```ts
import { createOfflineStore } from "tempest-react-sdk";

interface Visit {
  id: string;
  technician_id: string;
  farm_name: string;
}

const visits = createOfflineStore<Visit, string>({
  databaseName: "Visitas",
  version: 1,
  tableName: "visits",
  indexes: "&id, technician_id",
  ownerField: "technician_id",
});

export async function abrirVisita(id: string, technicianId: string | null): Promise<Visit | null> {
  return (await visits.get(id, technicianId)) ?? null;
}
```

Sem o dono, num tablet compartilhado, o técnico B que abria pelo histórico do navegador a rota de uma visita do técnico A via a visita de A (#896, reproduzido com a receita [App de campo offline](./recipes/field-app-offline.md)). Passar o segundo argumento liga a regra dos métodos com escopo: owner ausente (`undefined`, `null`, `""`) rejeita com `TypeError`, então `abrirVisita(id, null)` com ninguém logado não cai na leitura sem dono. `ALL_OWNERS` lê pela chave, e store sem `ownerField` ignora o dono.

`get(key)` sem dono continua sendo o certo onde quem chama já decidiu quem pode ver o registro: o motor de sync entregando uma entrada da outbox, ou a conferência de que um `id` já existe no aparelho antes de gravar.

## CRUD completo

```ts
const ownerId = "u-42";

// CREATE / UPDATE (upsert)
await notificationsStore.put(notification, ownerId);
await notificationsStore.bulkPut(notifications, ownerId); // uma transação

// READ
const one = await notificationsStore.get("m-1"); // por primary key
const recent = await notificationsStore.list(ownerId, {
  orderBy: "created_at",
  reverse: true,
  limit: 50,
  offset: 0,
  filter: (n) => !n.read, // predicate aplicado após o índice
});
const total = await notificationsStore.count(ownerId);

// UPDATE parcial
await notificationsStore.update("m-1", { read: true }); // por key
await notificationsStore.updateMany(ownerId, { read: true }); // todos do owner

// DELETE
await notificationsStore.delete("m-1"); // por key
await notificationsStore.clear(ownerId); // todos do owner
```

### Listar por outro índice: `listBy`

O `list` filtra pelo dono. Para listar por **outro** campo indexado — as fotos de uma visita, as mensagens de um chat — use `listBy(índice, valor, owner?, options?)`. Ele vai pelo índice do IndexedDB e continua respeitando o dono:

```ts
import { createOfflineStore } from "tempest-react-sdk";

interface VisitPhoto {
  id: string;
  technician_id: string;
  visit_id: string;
  taken_at: string;
}

const photos = createOfflineStore<VisitPhoto, string>({
  databaseName: "CampoFotos",
  version: 1,
  tableName: "photos",
  indexes: "&id, technician_id, visit_id, taken_at",
  ownerField: "technician_id",
});

const daVisita = await photos.listBy("visit_id", "visita-7", "tec-ana", {
  orderBy: "taken_at",
});
```

Os dois atalhos que ele substitui erram cada um de um jeito:

| Chamada | Usa o índice? | Respeita o dono? |
| --- | --- | --- |
| `list(owner, { filter: (p) => p.visit_id === id })` | não — lê **todo** registro do dono | sim |
| `raw.where("visit_id").equals(id)` | sim | **não** — devolve foto de outro técnico |
| `listBy("visit_id", id, owner)` | sim | sim |

Medido no teste `create-offline-store.list-by.test.ts` (`npx vitest run src/offline/create-offline-store.list-by.test.ts`): dois donos, 20 fotos cada, 4 por visita — o `filter` do `list` é chamado 20 vezes para achar 4; o do `listBy` só vê as 4 que o índice e o dono já separaram. O índice precisa estar declarado em `indexes`; um campo não indexado rejeita com o `SchemaError` do Dexie em vez de varrer a tabela. Como no `list`, owner ausente rejeita com `TypeError`; o resultado de todos os donos vem com `ALL_OWNERS` (ou num store sem `ownerField`).

### Contar e apagar por outro índice: `countBy` e `clearBy`

Mesma regra de dono do `listBy`, pelo mesmo índice. `countBy(índice, valor, owner)` devolve quantos registros casam; `clearBy(índice, valor, owner)` apaga os que casam e devolve quantos saíram — por exemplo, as fotos de uma visita que já subiram, sem tocar nas fotos de outro técnico na mesma visita:

```ts
import { createOfflineStore } from "tempest-react-sdk";

interface VisitPhoto {
  id: string;
  technician_id: string;
  visit_id: string;
}

const photos = createOfflineStore<VisitPhoto, string>({
  databaseName: "CampoFotos",
  version: 1,
  tableName: "photos",
  indexes: "&id, technician_id, visit_id",
  ownerField: "technician_id",
});

export async function aposSincronizar(visitId: string, technicianId: string): Promise<number> {
  const antes = await photos.countBy("visit_id", visitId, technicianId);
  const apagadas = await photos.clearBy("visit_id", visitId, technicianId);
  return antes - apagadas;
}
```

`raw.where("visit_id").equals(id).count()` e `.delete()` também usam o índice, mas **perdem o dono** — contam e apagam as fotos do outro técnico. `clearBy` rejeita com `StorageFullError` como as outras escritas.

`raw` (a `Table` do Dexie) e `db` (a instância Dexie) ficam expostos pra queries avançadas — transações multi-tabela, `where().and()` complexos:

```ts
import { notificationsStore } from "./stores";

await notificationsStore.db.transaction("rw", notificationsStore.raw, async () => {
  const unread = await notificationsStore.raw
    .where("owner_id")
    .equals("u-42")
    .and((n) => !n.read)
    .toArray();
  console.log(`${unread.length} não lidas`);
});
```

## Combinando com SSE + TanStack Query

Padrão comum: receber por SSE, persistir offline, e usar o cache local como `initialData` pra a UI aparecer instantânea no reload:

```ts
import { notificationsStore } from "./stores";

useEventStream<Notification>(`${API}/notifications/stream`, {
  enabled: !!userId,
  onMessage: ({ data }) => {
    void notificationsStore.put(data, userId);
  },
});

useQuery({
  queryKey: ["notifications", userId],
  queryFn: () => notificationsStore.list(userId, { orderBy: "created_at", reverse: true }),
});
```

## Armazenamento cheio: `StorageFullError`

Toda escrita do store — `put`, `bulkPut`, `update`, `updateMany`, `delete` e `clear` — rejeita com `StorageFullError` quando o navegador recusa por falta de espaço. É o sinal para o app dizer "memória cheia, sincronize antes de continuar", em vez de mostrar o erro do Dexie:

```ts
import { StorageFullError, createOfflineStore } from "tempest-react-sdk";

interface Visit {
  id: string;
  technician_id: string;
  notes: string;
}

const visits = createOfflineStore<Visit, string>({
  databaseName: "CampoVisitas",
  version: 1,
  tableName: "visits",
  indexes: "&id, technician_id",
  ownerField: "technician_id",
});

export async function saveVisit(visit: Visit, owner: string): Promise<"saved" | "full"> {
  try {
    await visits.put(visit, owner);
    return "saved";
  } catch (error) {
    if (error instanceof StorageFullError) return "full";
    throw error;
  }
}
```

Testar `error.name === "QuotaExceededError"` não basta, porque não é esse o erro que chega. Medido no Chromium 159, com a cota da origem em 1 MiB (`Storage.overrideQuotaForOrigin` do DevTools Protocol) e um registro de 4 MiB: as quatro escritas rejeitaram com o **`AbortError`** do Dexie. O pedido em si dá certo; a cota é cobrada quando a transação faz commit, e o `QuotaExceededError` só aparece no `inner` do abort. O store reconhece essa forma e as outras:

| O que o Dexie entrega | Quando |
| --- | --- |
| `AbortError` com `inner` `QuotaExceededError` | cota cobrada no commit — o caso medido no Chromium |
| `QuotaExceededError` do Dexie | o próprio pedido recusado |
| `BulkError` / `ModifyError` com a cota em `failures` | `bulkPut` / `updateMany` com registros recusados um a um |

O erro original fica em `cause`. Depois de um `bulkPut`, `cause` pode ser o `BulkError` do Dexie, cujo `failuresByPos` diz quais registros falharam — os outros podem ter sido gravados. Qualquer outro erro passa inalterado. O `enqueue` do [`createOfflineSync`](./offline-sync.md) herda o comportamento, porque a outbox é um `OfflineStore`.

A reprodução sem browser (`npx vitest run src/offline/create-offline-store.quota.test.ts`) aborta o commit com `QuotaExceededError` no fake-indexeddb, como o Chromium faz, e cobre cada escrita.

`raw` e `db` são o Dexie direto e **não** convertem. Numa transação sua, a cota é cobrada no commit **da transação**, então teste o erro dela com `isQuotaExceededError`, que reconhece as mesmas formas:

```ts
import { createOfflineStore, isQuotaExceededError } from "tempest-react-sdk";

interface Draft {
  id: string;
  body: string;
}

const drafts = createOfflineStore<Draft, string>({
  databaseName: "Rascunhos",
  version: 1,
  tableName: "drafts",
  indexes: "&id",
});

export async function saveAll(items: Draft[]): Promise<boolean> {
  try {
    await drafts.db.transaction("rw", drafts.raw, async () => {
      await drafts.raw.clear();
      await drafts.raw.bulkAdd(items);
    });
    return true;
  } catch (error) {
    if (isQuotaExceededError(error)) return false;
    throw error;
  }
}
```

O SDK **não** recusa gravação olhando o `navigator.storage.estimate()`: o número é aproximado, e a recusa do navegador é o sinal exato. Para avisar antes de encher, use o [`useStorageEstimate`](./pwa.md#4-durabilidade-peca-armazenamento-persistente).

## `createOfflineDatabase` — várias tabelas numa base

`createOfflineStore` dá a cada store uma base só dela, que é a forma certa pra um cache isolado. Deixa de ser assim no instante em que as tabelas pertencem uma à outra: chats e suas mensagens, uma entidade e seus rascunhos, qualquer coisa que você leria ou limparia como uma unidade. Separá-las em bases diferentes custa a transação de verdade — o Dexie só roda uma atomicamente **dentro** de uma mesma base — e ainda espalha o bump de versão de uma mudança relacionada por dois lugares.

```ts
import { createOfflineDatabase } from "tempest-react-sdk";

type Chat = { id: string; service_id: string; updated_at: string };
type Message = { id: string; service_chat_id: string; created_at: string };

const database = createOfflineDatabase<{ chats: Chat; messages: Message }>({
  databaseName: "ChatDatabase",
  version: 1,
  tables: {
    chats: { indexes: "&id, service_id, updated_at" },
    messages: { indexes: "&id, service_chat_id, created_at" },
  },
});

const chats = database.store<Chat>("chats");
const messages = database.store<Message>("messages");

// As duas tabelas numa transação só — impossível entre bases separadas.
await database.db.transaction("rw", chats.raw, messages.raw, async () => {
  await chats.put(chat);
  await messages.bulkPut(pending);
});
```

Cada store tem exatamente a mesma superfície de `createOfflineStore` (`put`, `list`, `update`, `clear`, `count`, `raw`, …); só muda quem é dono da base. O `ownerField` é configurado **por tabela**, porque é comum uma base misturar dado por usuário com dado compartilhado.

!!! note "Por que o tipo vai na chamada, e não no schema"
    `database.store<Chat>("chats")` repete o tipo que o schema já declara. Não é gosto: o `Table<T>` do Dexie expande `UpdateSpec<T>` sobre as chaves de `T`, e derivar isso de um `TSchema[K]` ainda genérico faz o TypeScript desistir com `TS2589` ("excessively deep"). O **nome** continua checado contra o schema — errar a tabela é erro de tipo, e em runtime a chamada lança listando as disponíveis.

!!! warning "Uma base, uma versão"
    Mudou o índice de qualquer tabela, sobe o `version` da base inteira. É o preço de tê-las juntas — e é justamente o que evita duas bases relacionadas saírem de sincronia.

## Migrations

Bump `version` quando mudar `indexes`. Dexie roda migrações in-place. Pra rename de campo ou data shift, registre um upgrader via a instância Dexie exposta:

```ts
notificationsStore.db.version(2).upgrade(async (tx) => {
  await tx
    .table("notifications")
    .toCollection()
    .modify((n) => {
      n.read = n.read ?? false;
    });
});
```

!!! warning "Esquecer de bumpar a `version` quebra silenciosamente"
    Mudar `indexes` sem subir `version` faz o Dexie lançar `VersionError` na abertura do banco. Sempre incremente `version` junto com qualquer mudança de schema.

## Recap

- `createOfflineStore({ databaseName, version, tableName, indexes, keyPath, ownerField })` devolve um CRUD tipado sobre IndexedDB via Dexie (dependência direta do SDK).
- `ownerField` ativa scoping multi-tenant: `put`/`list`/`count`/`clear`/`updateMany` respeitam o `owner` e isolam dados por usuário.
- Com `ownerField`, owner ausente (`undefined`/`null`/`""`) rejeita com `TypeError`; todos os donos é `ALL_OWNERS`, escrito de propósito.
- `get(key, owner)` devolve `undefined` para o registro de outro dono; `get(key)` lê pela chave, sem dono.
- CRUD: `put`/`bulkPut`, `get`/`list` (com `orderBy`/`reverse`/`limit`/`offset`/`filter`), `update`/`updateMany`, `delete`/`clear`, `count`.
- `listBy`, `countBy` e `clearBy(índice, valor, owner)` listam, contam e apagam por outro campo indexado pelo índice, sem perder o dono.
- Escrita recusada por falta de espaço rejeita com `StorageFullError` (original em `cause`); em `raw`/`db`, use `isQuotaExceededError`.
- `raw` e `db` abrem a porta pra queries Dexie avançadas.
- Bump `version` ao mudar `indexes`; use `db.version(N).upgrade(...)` pra migrações de dados.

## Veja também

- [SSE](./sse.md) — origem natural dos dados persistidos
- [Query](./query.md) — usar o store como `initialData`
- [Push](./push.md)
