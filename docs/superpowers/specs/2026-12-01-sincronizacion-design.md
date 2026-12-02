# Sincronización del progreso entre dispositivos

Fecha: 2026-12-01. Estado: aprobado por Fernando el 2026-12-02 («si tú lo ves oportuno, sí, hazlo»), incluidas las decisiones de Claude de la sección «Decisiones tras la revisión».

## Por qué

Fernando estudia en el móvil y en el ordenador. Hoy el progreso vive en el `localStorage` de cada dispositivo y solo se junta exportando e importando un archivo desde Ajustes, así que en la práctica cada sitio va por su lado. Quiere que todo esté en conjunto sin tener que ir de un lado a otro. Además, el siguiente proyecto, un planificador de estudio hasta los exámenes de febrero que recalcula cuando se atrasa algo, necesita que su estado también se comparta entre dispositivos. Esta sincronización es la base de ese planificador.

## Objetivos

1. Entrar con la cuenta de Google y que el progreso (respuestas, lecciones hechas, preguntas marcadas y ajustes) sea el mismo en todos los dispositivos donde se haya entrado.
2. Seguir funcionando igual sin conexión: se estudia sin internet y lo hecho se sube al recuperarla.
3. Que el primer inicio de sesión junte lo que ya hay en cada dispositivo sin perder nada.
4. Dejar preparado un sitio para guardar más datos del usuario (el plan del planificador) sin rehacer la sincronización.

## No objetivos

- El planificador en sí. Va en un proyecto aparte, después de este.
- Funciones para varios usuarios: compartir progreso, rankings, profesores.
- Lógica en servidor (Cloud Functions) o cualquier plan de pago.
- Quitar exportar e importar: se quedan como copia de seguridad.

## Lo que no puede pasar (antiobjetivos)

- Perder progreso, en ningún caso: ni al entrar, ni al salir, ni con dos dispositivos a la vez, ni sin conexión.
- Que la app deje de funcionar sin internet o que obligue a iniciar sesión para usarla.
- Que se suba algo más que el progreso: nada de datos personales aparte de lo que da Google al iniciar sesión (identificador y correo).
- Que arranque más lenta para quien no inicia sesión.

## Situación actual

- `ProgressService` (`src/app/core/progress.service.ts`) guarda todo el `Progress` en `localStorage` con la clave `estudia-iabd:progress`.
- `Progress` = `{ version: 1, answers: AnswerRecord[], lessonsDone: Record<id, timestamp>, flags: Record<id, {at, note?}>, settings }`.
- Las respuestas solo se añaden, nunca se borran ni se editan. `mergeProgress` (`progress-codec.ts`) ya une dos progresos sin perder nada: respuestas por la clave `q|at`, lecciones con el instante más antiguo, marcas con la más reciente y ajustes de uno de los dos.
- App Angular 21 sin servidor, publicada en GitHub Pages como PWA y con el repo público.

## Enfoques considerados

| Enfoque | Qué supone | Por qué sí o no |
|---|---|---|
| **Firebase (Auth con Google + Firestore)** | Inicio de sesión con Google y una base de datos de documentos con caché sin conexión | **Elegido por Fernando el 2026-12-01.** Gratis de sobra para un usuario, sin servidor propio, y Google ya es su cuenta. |
| Supabase (Auth + Postgres) | Lo mismo con SQL | Más cercano a su stack, pero en el plan gratis el proyecto se pausa tras unos días sin uso (sin confirmar) y lo de sin conexión habría que programarlo entero. |
| Archivo en Google Drive | La app lee y escribe un JSON en su Drive | Sin base de datos, pero frágil con dos dispositivos a la vez y con más permisos de los necesarios. |

## Diseño

### Principio

`localStorage` sigue siendo la fuente con la que trabaja la app. Firestore es una copia compartida que se une con la local mediante `mergeProgress`, que ya garantiza no perder nada. Como los datos solo crecen, unir en los dos sentidos siempre converge, sin conflictos que resolver a mano.

### Inicio de sesión

- Opcional, desde Ajustes: «Sincronizar con Google» y, una vez dentro, «Cerrar sesión» y la hora de la última sincronización.
- Al cerrar sesión, los datos locales se quedan en el dispositivo y se deja de sincronizar.
- Sin sesión iniciada, la app funciona exactamente como hoy.

### Qué se guarda en Firestore (decisión de Claude)

- `users/{uid}/answers/{YYYY-MM-DD}`: un documento por día local, con las respuestas de ese día en un mapa cuya clave es `q|at`. Así se suben pocos documentos, cada uno pequeño y lejos del límite de 1 MiB, y se pueden añadir respuestas con una escritura que fusiona sin leer antes.
- `users/{uid}/meta/state`: `lessonsDone`, `flags`, `settings` y la marca de tiempo de los ajustes.
- `users/{uid}/meta/<nombre>`: hueco para datos futuros, como el plan del planificador.
- Ajustes: gana el último cambio. Para eso se guarda cuándo se cambiaron. Es el único dato que se puede sobrescribir.

### Cuándo se sincroniza

- Al iniciar sesión: se baja todo, se une con lo local, se guarda en local y se sube lo que falte arriba.
- Al abrir la app y al volver a ella (`visibilitychange`) con sesión iniciada y conexión: se baja lo nuevo y se une.
- Tras cada cambio local: se sube en segundo plano, agrupando los cambios de unos segundos. Sin conexión, se queda pendiente y se sube al recuperarla. Lo pendiente se calcula comparando con lo último subido, para que un cierre de la app a medias no deje nada fuera.

### Seguridad

- Reglas de Firestore: cada usuario solo puede leer y escribir dentro de `users/{suUid}`. Cualquiera con cuenta de Google podría guardar su propio progreso, pero nunca ver el de otro (decisión de Claude: la app es pública y así sirve también a otros sin riesgo).
- La configuración web de Firebase va en el repo, porque es pública por diseño. Lo que protege los datos son las reglas.
- Dominios autorizados: `femarsito.github.io` y `localhost`.

### Rendimiento

- El SDK de Firebase se carga solo si el usuario ha iniciado sesión o pulsa «Sincronizar», para no tocar el arranque de quien no lo usa.
- Para un usuario, las lecturas y escrituras diarias quedan muy por debajo del plan gratuito (días de estudio como mucho unos cientos de documentos al bajar todo).

### Lo que tiene que hacer Fernando

Crear el proyecto de Firebase, activar el inicio de sesión con Google y Firestore, y registrar la app web para obtener la configuración. Lleva unos minutos y Claude le guía paso a paso. Claude no crea cuentas ni proyectos por él.

### Decisiones tras la revisión (de Claude, a confirmar por Fernando)

- **Datos futuros (`meta/<nombre>`)**: la capa de sincronización es genérica. Cada dato se guarda primero en `localStorage`, funciona sin conexión y lleva el momento de su último cambio. Por defecto gana el último cambio por documento, igual que los ajustes. Un dato puede traer su propia función de unión si la necesita. `Progress` usa la suya (`mergeProgress`).
- **Borrar**: en este proyecto no se borra nada, porque la app no lo permite hoy (no se pueden quitar marcas ni empezar de cero) ni hay botón de «borrar mis datos de la nube». Si algún día hace falta, las marcas ya se unen por la más reciente, así que un registro «quitada» con fecha se añade sin migrar lo subido. Los datos del planificador se sobrescriben con su marca de tiempo y no necesitan borrados.
- **Inicio de sesión en la PWA**: primero se prueba con popup. Si falla en la app instalada de Android, el plan B es iniciar sesión desde Chrome en la misma dirección: la PWA instalada comparte el almacenamiento con Chrome para ese dominio, así que queda dentro también (*pendiente de verificar en el móvil*). Mover el alojamiento a Firebase Hosting solo se plantearía si también falla eso, y se consultaría antes, porque cambia la dirección de la app instalada.
- **Cambio de cuenta**: en local se guarda con qué cuenta está unido el progreso. Si se entra con una cuenta distinta y hay progreso de otra, la app pregunta antes de unirlo. La app es de un solo usuario, así que en la práctica no debería pasar.

## Pruebas

- Conversión entre `Progress` y los documentos de Firestore, en los dos sentidos, sin pérdidas.
- La unión con ajustes por marca de tiempo.
- El servicio de sincronización contra un adaptador falso: primer inicio con datos en los dos lados, cambios sin conexión que se suben después, dos dispositivos que escriben a la vez, y cerrar sesión sin perder lo local.
- Los 67 tests actuales siguen en verde.

## Lo que queda al constructor

- Popup o redirección para el inicio de sesión en la PWA instalada en Android. Hay que probar cuál funciona, porque la redirección da problemas en algunos navegadores.
- Usar el SDK modular `firebase` directamente o `@angular/fire`, según su compatibilidad con Angular 21 (sin comprobar).
- Cómo cargar la configuración (archivo de entorno o constante).
- El diseño visual del bloque en Ajustes, siguiendo `DESIGN.md`.
