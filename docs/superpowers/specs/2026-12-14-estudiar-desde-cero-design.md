# Estudiar desde cero, sin abrir los PDF

Fecha: 2026-12-14. Fernando eligió la opción 1 («rehacer las lecciones para que enseñen») y dejó el resto de decisiones a Claude: «sé ambicioso, toma tú las decisiones».

## Por qué

La app se diseñó para repasar después de leer los apuntes (tarjetas de 60 palabras como mucho). Fernando la usa para estudiar sin abrir los PDF, así que hace los tests sin entender y se desmotiva. Trabaja, acaba cansado de pantallas y estudia a ratos, a menudo en la tablet y sin ordenador. La app tiene que enseñar de verdad todo lo importante de los apuntes, mejor explicado que el PDF, sin que estudiar se haga cuesta arriba.

## Objetivos

- Cada apartado de la unidad se aprende entero en la app: explicación, ejemplos, código y por qué importa. Nada importante de los apuntes se queda fuera (se comprueba contra el temario).
- Comprobar que se entiende mientras se lee: cada 2 o 3 tarjetas, una pregunta corta dentro de la lección, con su explicación al responder. Cuenta para el repaso como las demás.
- En las unidades de Python, «Pruébalo»: el código de la tarjeta se puede editar y ejecutar en la propia app (también en la tablet y sin conexión, salvo NumPy y pandas la primera vez).
- Que no canse: tarjetas de una idea, de 80 a 180 palabras, con un ejemplo concreto; lecciones de 10 a 20 minutos; texto que suena a un compañero que lo explica bien, no a apuntes.
- Piloto: PIA UD3. Si convence, se extiende por orden de examen (las de febrero primero).

## Lo que no se hace

- No se cambian los ids de preguntas ni de lecciones publicadas (el progreso depende de ellos).
- No hay tutor de IA ni nada que necesite Claude o una clave.
- Las prácticas de PC con herramientas que no corren en el navegador (Colab con OpenCV, Matplotlib con ventanas) siguen como pasos de PC.

## Enfoques considerados

1. Rehacer las lecciones de lectura para que enseñen, con preguntas intercaladas y código ejecutable. **Elegido.**
2. Dejar las tarjetas y añadir «Profundiza» con el texto largo: dos niveles y el largo se acaba saltando.
3. Tutor de IA en la app: necesita conexión y clave; la app es a propósito independiente de Claude.

## Diseño

Contenido (`Card` en `models.ts`, campos nuevos opcionales):

- `code`: bloque de código que acompaña a la tarjeta.
- `output`: lo que sale al ejecutarlo (se ve debajo, «Sale:»).
- `run: true`: el código se puede editar y ejecutar con Pyodide («Pruébalo»).
- `check`: id de una pregunta de la unidad que se hace justo después de la tarjeta, dentro de la lección.

Una lección de lectura por apartado (las actuales se reescriben con el mismo id, y si un apartado necesita más se añaden lecciones nuevas). Se quita el límite de 6 tarjetas para estas lecciones (hasta 16). La primera tarjeta de la unidad cuenta qué se va a aprender y para qué sirve. La última de cada lección resume lo clave.

App:

- La tarjeta pinta el código (`pre`) con su salida; si `run`, un editor sencillo (`textarea` con fuente de código) y el botón «Ejecutar», que carga Pyodide la primera vez (aviso «Preparando Python…») y enseña la salida o el error en español.
- Si la tarjeta tiene `check`, la pregunta sale debajo con los componentes de pregunta que ya existen; al responder se guarda con `recordAnswer` y se ve la explicación. No bloquea «Siguiente».
- Pyodide se sirve desde la propia web (`/pyodide/`, copiado de `node_modules/pyodide` en el build) y el service worker lo guarda al usarlo la primera vez. Los paquetes (NumPy, pandas) se cargan del CDN de Pyodide y se guardan igual.

Contenido de PIA UD3: se lee el temario completo de Moodle (Claude in Chrome sobre la sesión de Fernando, solo lectura). Un agente por bloque de apartados lo escribe siguiendo `docs/contenido/estudiar.md`; otro lo revisa contra el temario (cobertura completa, exactitud, que se entiende para alguien que empieza) y ejecuta todo el código. Después, una pasada final de lectura de principio a fin como si fuera Fernando.
