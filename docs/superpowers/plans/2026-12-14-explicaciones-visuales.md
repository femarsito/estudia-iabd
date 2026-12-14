# Explicaciones visuales — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** tocar un `código` o una **negrita** de una tarjeta o paso de PC abre una hoja con qué es, un ejemplo y un paso a paso visual.

**Architecture:** cada unidad lleva un campo opcional `explain` (glosario). `RichTextPipe` convierte en botón el código o negrita cuyo texto coincide con un `term`. La lección abre un `<dialog>` nativo con la entrada. El contenido lo escriben y revisan agentes por módulo.

**Tech Stack:** Angular 21 (signals, componentes standalone), Jasmine/Karma, validador en Node (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-14-explicaciones-visuales-design.md`

## Global Constraints

- Sin dependencias nuevas.
- El contenido se escapa antes de marcar nada: ningún HTML del JSON llega a la página.
- No se modifican tarjetas, pasos ni preguntas existentes; solo se añade `explain`.
- Funciona sin conexión (el contenido ya va en el JSON de la unidad, que se precachea).
- Estilo según `DESIGN.md`; sin emojis como iconos; áreas táctiles de 44 px como mínimo en el botón de cerrar.

## Review Focus

- Un `term` que aparece varias veces en la misma tarjeta: todas las apariciones se pueden tocar.
- Un `term` con caracteres especiales (`<`, `&`, comillas, `*`): coincide igual, porque se compara contra el texto ya escapado del término escapado.
- Con la hoja abierta, las flechas y el deslizamiento no cambian de tarjeta; Escape la cierra y el foco vuelve al botón tocado (lo hace `<dialog>`).
- Unidad sin `explain`: la lección se ve exactamente igual que antes.
- Un toque corto sobre el término no cuenta como deslizar (umbral de 70 px ya existente).

---

### Task 1: modelo y validador

**Files:**
- Modify: `src/app/core/models.ts` (añadir tipos y `explain?` en `Unit`)
- Modify: `scripts/validate-content.mjs` (`validateUnit`)
- Test: `scripts/validate-content.test.mjs`

**Interfaces:**
- Produces: `interface ExplainStep { say: string; boxes?: string[]; mark?: number[] }`, `interface Explain { term: string; what: string; example?: string; steps?: ExplainStep[] }`, `Unit.explain?: Explain[]`.

- [ ] Tests nuevos: `detecta un término de explicación que no sale en la unidad` (term que no está como `código` ni **negrita** en tarjetas o pasos → error que contiene el term), `detecta una explicación sin ejemplo ni pasos`, `detecta un mark fuera de las cajitas`, `detecta un término de explicación repetido`, y la unidad válida sigue sin errores.
- [ ] Ejecutar `npm run test:content` → fallan.
- [ ] Implementar `explainErrors(unit)` en el validador; los términos disponibles salen de ``/`([^`]+)`/`` y `/\*\*(.+?)\*\*/` sobre `cards[].body` y `steps[].text`. `what` no vacío.
- [ ] `npm run test:content` y `npm run validate` → en verde.
- [ ] Commit.

### Task 2: el pipe marca los términos

**Files:**
- Modify: `src/app/shared/rich-text.ts`
- Test: `src/app/shared/rich-text.spec.ts`

**Interfaces:**
- Produces: `RichTextPipe.transform(text: string | undefined, terms?: readonly string[]): SafeHtml`. Cada coincidencia exacta de `<code>` o `<strong>` con `terms[i]` se envuelve como `<button type="button" class="explain" data-term="i">…</button>` (el `<code>`/`<strong>` va dentro). Sin `terms`, la salida es la de antes.

- [ ] Tests: `marca el código que tiene explicación`, `marca la negrita que tiene explicación`, `no marca lo que no está en la lista`, `marca todas las apariciones`, `un término con < y & coincide y sigue escapado`. Los tests existentes comparan con el HTML: obtenerlo con un helper que lea el valor de `SafeHtml` (o comparar `pipe.html(...)` si se separa la función pura `richText(text, terms): string` y el pipe solo la envuelve con `DomSanitizer.bypassSecurityTrustHtml`). Elegido: separar `richText` y probar esa función.
- [ ] Ejecutar `npx ng test --watch=false --include src/app/shared/rich-text.spec.ts` → fallan.
- [ ] Implementar; motivo de `bypassSecurityTrustHtml`: el sanitizador de Angular quitaría `data-term` y el botón, y el texto ya va escapado.
- [ ] Tests en verde. Commit.

### Task 3: la hoja en la lección

**Files:**
- Create: `src/app/features/lesson/explain-sheet.ts` (componente que pinta un `Explain`: título = term en código, `what` con richText, `example` en `<pre>`, pasos como lista con cajitas)
- Modify: `src/app/features/lesson/lesson-page.ts`
- Test: `src/app/features/lesson/lesson-page.spec.ts`

**Interfaces:**
- Consumes: `Explain`, `richText`/`RichTextPipe` con `terms`, `StudyStore.unitOfLesson(id)`.
- Produces: `ExplainSheet` con `input.required<Explain>()` y `output<void>() close`.

- [ ] Tests: `al tocar un término se abre la hoja con su explicación`, `con la hoja abierta la flecha derecha no pasa de tarjeta`, `sin explain en la unidad no hay botones`.
- [ ] Ejecutar → fallan.
- [ ] Implementar: `terms = computed(() => unit.explain?.map(e => e.term) ?? [])`; `(click)` en `.card-body` y en los pasos busca `closest('button.explain')` y pone `open = signal<Explain | null>`; `<dialog>` con `showModal()` en un `effect`, cierre con botón, Escape y clic en el fondo; `onKey` y `swipeEnd` salen si `open()`. Cajitas: fila con índice debajo, las de `mark` resaltadas con el color del módulo. Hoja abajo en < 900 px, centrada a partir de ahí. Subrayado de puntos en `.explain`.
- [ ] Tests en verde; `npx ng test --watch=false` entero en verde.
- [ ] Commit.

### Task 4: contenido de las 15 unidades

**Files:**
- Modify: `docs/contenido/GUIA-CONTENIDO.md`, `docs/contenido/agente-escritor.md`, `docs/contenido/agente-revisor.md` (sección «Explicaciones visuales»)
- Modify: `public/content/*/udNN.json` (campo `explain`)

- [ ] Documentar qué merece explicación (lo que cuesta imaginar: estructuras que cambian, bucles, índices, algoritmos paso a paso, flujos de datos; no definiciones que la tarjeta ya da), el formato y el tono (frases normales, ejemplos pequeños, de 2 a 6 pasos).
- [ ] Un agente escritor por módulo (Sonnet) sobre sus unidades; después un revisor por módulo que lo compara con los apuntes y ejecuta con `py` el Python de los ejemplos para comprobar cada paso.
- [ ] `npm run validate` en verde. Commit por módulo.

### Task 5: comprobar y publicar

- [ ] `npx ng build` sin errores; servir y revisar con Playwright a 390 y 1180 px en PIA UD3 «Recorrer una lista» y una unidad de otro módulo, en claro y oscuro; pasar web-design-guidelines e impeccable.
- [ ] Push a `main` (publica en GitHub Pages) y comprobar la web publicada.
- [ ] Actualizar la nota del proyecto en la bóveda.
