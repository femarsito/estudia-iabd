# Activar la sincronización con Google

La app ya trae todo el código. Para encenderla hace falta un proyecto de Firebase, que se crea gratis y en unos 10 minutos. Los nombres de los menús pueden cambiar un poco. **Si en cualquier paso te pide una tarjeta o pasar a un plan de pago, para y avisa:** esto no la necesita.

1. **Crear el proyecto.** Entra en https://console.firebase.google.com con tu cuenta de Google y pulsa «Crear un proyecto». Ponle el nombre `estudia-iabd`. Cuando pregunte por Google Analytics, desactívalo.

2. **Activar el inicio de sesión con Google.** En el menú de la izquierda, Compilación → Authentication → «Comenzar» → pestaña «Método de acceso» → Google → Habilitar. Elige tu correo como correo de asistencia y guarda.

3. **Autorizar la web de la app.** En Authentication → Configuración → «Dominios autorizados» → «Añadir dominio» → `femarsito.github.io`. (`localhost` ya viene puesto.)

4. **Crear la base de datos.** Compilación → Firestore Database → «Crear base de datos». Elige una ubicación de la UE (por ejemplo `eur3`) y el modo **producción**.

5. **Pegar las reglas.** En Firestore, pestaña «Reglas»: borra lo que haya, pega el contenido del archivo `firestore.rules` de este repositorio y pulsa «Publicar». Con esas reglas cada persona solo puede leer y escribir lo suyo.

6. **Registrar la app web.** Rueda de ajustes → Configuración del proyecto → «Tus apps» → icono web `</>` → nombre `Estudia IABD`, sin marcar Firebase Hosting → «Registrar app». Te enseñará un bloque con cuatro valores: `apiKey`, `authDomain`, `projectId` y `appId`. **Pásaselos a Claude** (no son secretos: van en el navegador de cualquiera que abra la app) y los pone en `src/app/core/sync/firebase-config.ts`.

Cuando eso esté publicado, en Ajustes aparece «Sincronizar entre dispositivos».

## Probarlo

1. En el ordenador: Ajustes → «Sincronizar con Google», elige tu cuenta y haz unas preguntas. En la consola de Firebase, Firestore → Datos, tiene que aparecer `users` → tu identificador → `answers`.
2. En el móvil (la app instalada): Ajustes → «Sincronizar con Google». Si la ventana de Google no se abre o falla, abre `https://femarsito.github.io/estudia-iabd/` en Chrome, inicia sesión ahí y comprueba si la app instalada ya lo tiene.
3. Modo avión en el móvil: estudia un rato, vuelve a conectar y comprueba que lo hecho aparece en el ordenador.

## Cómo funciona, en corto

- Cada día se guarda en un documento (`users/{tu id}/answers/{día}`) y lo demás (lecciones, marcas y ajustes) en `users/{tu id}/meta/state`.
- La app sigue guardando todo en el propio dispositivo. La nube es una copia que se junta con lo local; al juntar no se pierde nada, porque las respuestas solo se añaden.
- Al cerrar sesión, lo que hay en el dispositivo se queda. Si luego entras con otra cuenta de Google, la app te pregunta antes de unir el progreso de la anterior.
