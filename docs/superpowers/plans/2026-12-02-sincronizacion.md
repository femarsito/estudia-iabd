# Sincronización del progreso Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el progreso de Estudia IABD sea el mismo en todos los dispositivos donde se inicie sesión con Google, sin perder nada y sin dejar de funcionar sin conexión.

**Architecture:** `localStorage` sigue siendo la fuente con la que trabaja la app. Un `SyncService` une el progreso local con una copia en Firestore usando `mergeProgress`, que ya converge sin conflictos porque las respuestas solo se añaden. Firebase (Auth y Firestore) queda detrás de una interfaz `RemoteStore` y se carga solo cuando hay sesión, para no tocar el arranque de quien no la usa.

**Tech Stack:** Angular 21 (signals, standalone), Vitest (`ng test`), SDK modular `firebase` (Auth con Google, Firestore con caché persistente). Windows con PowerShell.

**Spec:** `docs/superpowers/specs/2026-12-01-sincronizacion-design.md`

## Global Constraints

- Sin iniciar sesión la app funciona exactamente como hoy; nunca se obliga a iniciar sesión.
- Nada de lo local se pierde: ni al entrar, ni al salir, ni sin conexión, ni con dos dispositivos a la vez.
- Solo se sube el progreso (`answers`, `lessonsDone`, `flags`, `settings`). De la cuenta solo se usa lo que da Google: identificador y correo.
- Rutas en Firestore: `users/{uid}/answers/{YYYY-MM-DD}` con un mapa `answers` cuya clave es `` `${q}|${at}` ``; `users/{uid}/meta/state`; el resto de datos futuros va en `users/{uid}/meta/<nombre>`.
- Los ajustes se resuelven por el último cambio, con marca de tiempo (`settingsAt`). Es lo único que se sobrescribe.
- No se añade ninguna dependencia salvo `firebase`. **Antes de instalarla, enseñar el comando a Fernando y esperar su confirmación; nunca usar `-y` ni flags que salten confirmaciones.**
- La configuración web de Firebase va en el repo (es pública por diseño); lo que protege los datos son las reglas de Firestore. Nada de claves privadas ni tokens en el repo.
- Se prueba con `npx ng test --watch=false` (hoy 70 pruebas en verde, no pueden romperse) y `npx ng build --base-href /estudia-iabd/`.
- Estilo de código: el del repo (signals, `inject()`, `OnPush`, comentarios cortos que explican el porqué). Texto de la interfaz en español de España, sin emojis.
- Commits al final de cada tarea, terminados con la línea `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Se sube sin conexión: lo pendiente queda anotado, no se pierde y se sube al recuperarla; no hay bucle de errores.
- Dos dispositivos escriben respuestas el mismo día: las dos listas acaban en el documento del día, sin pisarse.
- Cerrar sesión: el progreso local se queda intacto y se deja de sincronizar.
- Entrar con otra cuenta de Google en un dispositivo con progreso de la anterior: la app pregunta antes de unir.
- Progreso local vacío o dañado y remoto con datos (o al revés): gana la unión, nunca se sobrescribe con vacío.

---

## File Structure

- Modify `src/app/core/models.ts`: `Progress` gana `settingsAt?: number`.
- Modify `src/app/core/progress-codec.ts`: `parseProgress` acepta `settingsAt`; `mergeProgress` elige los ajustes más recientes.
- Modify `src/app/core/progress.service.ts`: `updateSettings` anota `settingsAt`; nuevo `mergeIn`.
- Create `src/app/core/sync/sync-codec.ts`: conversión `Progress` ↔ documentos remotos y cálculo de lo pendiente.
- Create `src/app/core/sync/remote-store.ts`: interfaz `RemoteStore` y el token que la carga.
- Create `src/app/core/sync/sync.service.ts`: la lógica de sincronización.
- Create `src/app/core/sync/firebase-remote.ts` y `firebase-config.ts`: la implementación con Firebase.
- Modify `src/app/features/settings/settings.ts` y `src/app/app.ts`: bloque en Ajustes y arranque.
- Create `firestore.rules` y `docs/sincronizacion-firebase.md`.

---

### Task 1: Ajustes con marca de tiempo y `mergeIn`

**Files:**
- Modify: `src/app/core/models.ts`, `src/app/core/progress-codec.ts`, `src/app/core/progress.service.ts`
- Test: `src/app/core/progress-codec.spec.ts`, `src/app/core/progress.service.spec.ts`

**Interfaces:**
- Produces: `Progress.settingsAt?: number`; `ProgressService.mergeIn(incoming: Progress): void` (une `incoming` con lo local y guarda, igual que hoy hace `importText`, que pasa a usarlo).

- [ ] **Step 1: Write the failing tests** en `progress-codec.spec.ts`: `mergeProgress` devuelve los ajustes del que tenga `settingsAt` mayor (con `a.settingsAt = 1`, `b.settingsAt = 2` y `b.settings.theme = 'dark'` → resultado `theme: 'dark'`, `settingsAt: 2`); con los dos sin `settingsAt` mantiene los de `a`; `parseProgress` acepta un `settingsAt` numérico y rechaza uno no numérico. En `progress.service.spec.ts`: `updateSettings({ theme: 'dark' })` deja `progress().settingsAt` con el instante actual (con `vi.useFakeTimers()`); `mergeIn` con respuestas de otro dispositivo las suma sin perder las locales.
- [ ] **Step 2: Run** `npx ng test --watch=false` → los nuevos fallan.
- [ ] **Step 3: Implement** `settingsAt` en `Progress`; en `mergeProgress` usar `(b.settingsAt ?? 0) > (a.settingsAt ?? 0) ? b.settings : a.settings` y `settingsAt` como el máximo; `parseProgress` valida `settingsAt` si existe; `updateSettings` lo fija a `Date.now()`; `mergeIn` y `importText` comparten la unión.
- [ ] **Step 4: Run** `npx ng test --watch=false` → todo en verde.
- [ ] **Step 5: Commit** `git add src/app/core; git commit -m "Ajustes con marca de tiempo y unión reutilizable"`.

### Task 2: Conversión a documentos remotos

**Files:**
- Create: `src/app/core/sync/sync-codec.ts`
- Test: `src/app/core/sync/sync-codec.spec.ts`

**Interfaces:**
- Produces:
  - `type RemoteState = { lessonsDone: Record<string, number>; flags: Progress['flags']; settings: Settings; settingsAt: number }`
  - `type RemoteSnapshot = { answersByDay: Record<string, Record<string, AnswerRecord>>; state: RemoteState | null }`
  - `type SyncMarks = { dayCounts: Record<string, number>; stateJson: string | null }`
  - `toRemote(p: Progress): RemoteSnapshot` (un día por `localDay(at)`, clave `` `${q}|${at}` ``)
  - `fromRemote(s: RemoteSnapshot): Progress` (con `state: null` devuelve un progreso vacío de `emptyProgress()`)
  - `marksOf(s: RemoteSnapshot): SyncMarks`
  - `pending(local: RemoteSnapshot, marks: SyncMarks): { days: string[]; state: boolean }`

- [ ] **Step 1: Write the failing tests**: `fromRemote(toRemote(p))` devuelve las mismas respuestas, lecciones, marcas y ajustes; una respuesta a las 23:59 y otra a las 00:01 caen en días distintos; `pending` con marcas iguales devuelve `{ days: [], state: false }`; con una respuesta nueva en un día devuelve solo ese día; con un ajuste cambiado devuelve `state: true`; `fromRemote({ answersByDay: {}, state: null })` es un progreso vacío válido.
- [ ] **Step 2: Run** `npx ng test --watch=false` → fallan.
- [ ] **Step 3: Implement** las cinco funciones; `pending` compara el número de respuestas de cada día con `dayCounts` y el JSON del estado con `stateJson`.
- [ ] **Step 4: Run** → en verde.
- [ ] **Step 5: Commit** `git add src/app/core/sync; git commit -m "Conversión del progreso a documentos remotos"`.

### Task 3: `SyncService` contra un remoto falso

**Files:**
- Create: `src/app/core/sync/remote-store.ts`, `src/app/core/sync/sync.service.ts`
- Test: `src/app/core/sync/sync.service.spec.ts` (con un `FakeRemote` en memoria dentro del propio spec)

**Interfaces:**
- Consumes: `toRemote`, `fromRemote`, `marksOf`, `pending` (Task 2); `ProgressService.mergeIn` (Task 1).
- Produces:
  - `interface RemoteStore { uid(): string | null; email(): string | null; signIn(): Promise<string>; signOut(): Promise<void>; readAll(): Promise<RemoteSnapshot>; writeDays(days: Record<string, Record<string, AnswerRecord>>): Promise<void>; writeState(state: RemoteState): Promise<void> }`
  - `REMOTE_STORE = new InjectionToken<() => Promise<RemoteStore>>('REMOTE_STORE')` (la fábrica; por defecto carga `firebase-remote.ts` con `import()` dinámico, definido en Task 4).
  - `SyncService` (`providedIn: 'root'`): `status: Signal<'off' | 'idle' | 'syncing' | 'offline' | 'error'>`, `lastSyncAt: Signal<number | null>`, `account: Signal<string | null>` (correo), `signIn(joinOtherAccount?: boolean): Promise<'ok' | 'other-account' | 'error'>`, `signOut(): Promise<void>`, `syncNow(): Promise<void>`, `start(): void`.
  - Estado local de la sincronización en `localStorage['estudia-iabd:sync']` con forma `{ uid: string; marks: SyncMarks; at: number }`.

- [ ] **Step 1: Write the failing tests** (con `FakeRemote` y `TestBed` que provee `REMOTE_STORE`):
  - Primer inicio con respuestas distintas en local y en remoto → tras `signIn()` las dos partes están en local y en remoto.
  - `syncNow()` con el remoto que lanza error de red → `status() === 'offline'`, el progreso local intacto, y al volver la red lo pendiente se sube.
  - Dos `FakeRemote` compartiendo almacén con respuestas del mismo día en cada uno → el documento del día acaba con las dos.
  - `signOut()` → `status() === 'off'`, el progreso local sigue igual y `syncNow()` ya no escribe nada.
  - Sesión anterior con `uid` `A` guardado y `signIn()` devuelve `B` con progreso local → resultado `'other-account'` y no se escribe nada en remoto; con `signIn(true)` se unen.
  - Local vacío y remoto con datos → el local queda con los datos del remoto; remoto vacío y local con datos → el remoto los recibe.
- [ ] **Step 2: Run** → fallan.
- [ ] **Step 3: Implement** `syncNow` en este orden: leer el remoto, unir con `mergeIn(fromRemote(snapshot))`, calcular `pending(toRemote(progress()), marksOf(snapshot))`, escribir solo lo pendiente y guardar las marcas. Un error de red deja `status = 'offline'` sin tocar lo local; otro error, `'error'`. `start()` lee el estado local; si hay `uid`, carga el remoto y llama a `syncNow`; además registra `visibilitychange` y un `effect` sobre `progress.progress()` que, tras 3 s sin cambios (`setTimeout` agrupado), sube lo pendiente calculado con las marcas guardadas, sin volver a descargar todo.
- [ ] **Step 4: Run** → en verde.
- [ ] **Step 5: Commit** `git add src/app/core/sync; git commit -m "Servicio de sincronización con remoto intercambiable"`.

### Task 4: Implementación con Firebase y reglas

**Files:**
- Create: `src/app/core/sync/firebase-remote.ts`, `src/app/core/sync/firebase-config.ts`, `firestore.rules`, `docs/sincronizacion-firebase.md`
- Modify: `package.json` (la dependencia), `src/app/core/sync/remote-store.ts` (la fábrica por defecto de `REMOTE_STORE`)

**Interfaces:**
- Consumes: `RemoteStore` (Task 3).
- Produces: `createFirebaseRemote(): Promise<RemoteStore>` en `firebase-remote.ts`; `firebaseConfig` (objeto con los campos del registro web) en `firebase-config.ts`.

- [ ] **Step 1: Pedir permiso a Fernando** para instalar la dependencia, enseñándole el comando `npm install firebase` (comprobando antes la última versión estable con `npm view firebase version`). No continuar sin su confirmación.
- [ ] **Step 2: Implement `createFirebaseRemote()`** con importaciones dinámicas de `firebase/app`, `firebase/auth` y `firebase/firestore`: `initializeFirestore(app, { localCache: persistentLocalCache() })`; `signIn` con `signInWithPopup` y `GoogleAuthProvider`; `writeDays` con `setDoc(..., { merge: true })` sobre `users/{uid}/answers/{día}` para que el mapa `answers` se fusione y no se pise; `writeState` sobre `users/{uid}/meta/state`; `readAll` lee la subcolección `answers` y el documento `meta/state`.
- [ ] **Step 3: `firestore.rules`**: cada usuario solo lee y escribe dentro de `users/{userId}` si `request.auth.uid == userId`; todo lo demás denegado.
- [ ] **Step 4: `docs/sincronizacion-firebase.md`**: guía paso a paso para Fernando: crear el proyecto de Firebase, activar el inicio de sesión con Google, crear Firestore en modo producción en una región de la UE, pegar `firestore.rules` en la consola, registrar la app web, añadir `femarsito.github.io` a los dominios autorizados y copiar la configuración a `firebase-config.ts`. Claude no crea cuentas ni proyectos por él.
- [ ] **Step 5: Verify** `npx ng build --base-href /estudia-iabd/` compila sin errores y las 70 pruebas anteriores más las nuevas siguen en verde. La carga real contra Firebase se prueba en la Task 6, porque necesita el proyecto de Fernando.
- [ ] **Step 6: Commit** `git add package.json package-lock.json src firestore.rules docs; git commit -m "Remoto con Firebase, reglas y guía de configuración"`.

### Task 5: Bloque en Ajustes y arranque

**Files:**
- Modify: `src/app/features/settings/settings.ts`, `src/app/app.ts`
- Test: `src/app/app.spec.ts` (el arranque no carga el remoto sin sesión)

**Interfaces:**
- Consumes: `SyncService` (Task 3).

- [ ] **Step 1: Write the failing test**: con el estado de sincronización vacío, arrancar la app no llama a la fábrica de `REMOTE_STORE`; con un `uid` guardado, sí.
- [ ] **Step 2: Run** → falla.
- [ ] **Step 3: Implement** en `app.ts` la llamada a `inject(SyncService).start()` tras el primer render. En `settings.ts` un apartado «Sincronizar entre dispositivos» siguiendo `DESIGN.md`: sin sesión, el botón «Sincronizar con Google» y una frase corta; con sesión, el correo, la hora de la última sincronización, «Sincronizar ahora» y «Cerrar sesión»; ante `'other-account'`, el aviso con «Unir el progreso de este dispositivo a esta cuenta» y «Cancelar»; el estado `offline` y `error` con un mensaje claro. Exportar e importar se quedan como copia de seguridad.
- [ ] **Step 4: Run** `npx ng test --watch=false` y `npx ng build --base-href /estudia-iabd/` → todo en verde.
- [ ] **Step 5: Commit** `git add src; git commit -m "Ajustes: sincronizar con Google"`.

### Task 6: Prueba con el proyecto real y en el móvil (manual)

**Files:** ninguno, salvo `docs/sincronizacion-firebase.md` si hay que corregir la guía.

- [ ] **Step 1:** Fernando completa la guía de Task 4 (Claude le acompaña) y se publica con un push a `main`.
- [ ] **Step 2:** En el ordenador: iniciar sesión, estudiar unas preguntas y comprobar en la consola de Firestore que aparecen bajo `users/{uid}/answers/{día}`.
- [ ] **Step 3:** En el Android con la app instalada: iniciar sesión con la ventana emergente. Si falla, plan B: iniciar sesión desde Chrome en `https://femarsito.github.io/estudia-iabd/` y comprobar si la app instalada lo comparte. Mover el alojamiento a Firebase Hosting solo si también falla, y consultándolo antes con Fernando porque cambia la dirección de la app instalada.
- [ ] **Step 4:** Modo avión en el móvil: estudiar, volver a conectar y comprobar que lo hecho aparece en el ordenador.
- [ ] **Step 5:** Actualizar la nota `proyectos/estudia-iabd.md` de la bóveda con el resultado.
