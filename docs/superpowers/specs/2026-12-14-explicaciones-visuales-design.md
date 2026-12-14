# Explicaciones visuales al tocar un concepto

Fecha: 2026-12-14. Aprobado por Fernando («me encaja el diseño que me diste al principio»).

## Por qué

Leyendo PIA UD3, Fernando se topa con cosas como `for i in range(len(nombres)):` o `insert(pos, x)` que la tarjeta nombra pero que no consigue imaginar. Quiere tocar esa parte y que se abra una ventanita con un ejemplo que se lo haga ver. No solo en código: en cualquier módulo donde un concepto se entienda mejor viéndolo (búsqueda en anchura, bloques de HDFS, MapReduce, una consulta de MongoDB…).

## Objetivos

- En las tarjetas de lectura y en los pasos «En el PC», los trozos de `código` o **negrita** que tengan explicación se ven subrayados con puntos y se pueden tocar.
- Al tocarlos se abre una hoja (abajo en el móvil, centrada en pantallas anchas) con: qué es en una frase normal, un ejemplo pequeño y un paso a paso que enseña cómo cambia el estado (tabla de vueltas o cajitas con posiciones).
- Toda la app: las 15 unidades publicadas se repasan y se añaden explicaciones donde haga falta, no en todo.

## Lo que no se hace

- No se tocan las tarjetas existentes ni las preguntas.
- No se ejecuta código en el navegador ni hay animaciones paso a paso automáticas: los pasos se ven todos a la vez, como una tabla.
- Sin dependencias nuevas.

## Enfoques considerados

1. Glosario por unidad que la app empareja sola con el `código` y la **negrita** de las tarjetas. **Elegido**: no reescribe tarjetas y añadir una explicación es añadir una entrada.
2. Marcas dentro del texto de las tarjetas: más control, pero obliga a reescribir 15 unidades con riesgo de romper contenido.
3. Botón «No lo entiendo» por tarjeta: más simple, pero explica la tarjeta entera y no la parte que falla.

## Diseño

Contenido (en cada `udNN.json`, campo opcional):

```json
"explain": [
  {
    "term": "insert(pos, x)",
    "what": "Mete x en la posición pos y corre a la derecha lo que había desde ahí.",
    "example": "nombres = [\"Ana\", \"Kiko\"]\nnombres.insert(1, \"Paco\")",
    "steps": [
      { "say": "Antes", "boxes": ["Ana", "Kiko"] },
      { "say": "insert(1, \"Paco\"): entra en la posición 1 y Kiko se corre", "boxes": ["Ana", "Paco", "Kiko"], "mark": [1] }
    ]
  }
]
```

- `term`: texto exacto de un `código` o **negrita** de alguna tarjeta o paso de la unidad. Se subrayan todas sus apariciones.
- `what` obligatorio; `example` (se ve como bloque de código) y `steps` opcionales, pero al menos uno de los dos.
- Cada paso: `say` (texto con el formato de siempre), `boxes` opcional (fila de cajitas con su índice debajo) y `mark` opcional (índices de cajitas resaltadas).

App:

- `RichTextPipe` recibe opcionalmente la lista de términos de la unidad y envuelve las coincidencias en un `<button class="explain" data-term="N">`. El texto sigue escapándose antes, así que no entra HTML del contenido; por eso puede devolver HTML de confianza.
- La lección escucha los clics en el cuerpo de la tarjeta y en los pasos, y abre un `<dialog>` nativo (Escape, foco y fondo los da el navegador). Mientras está abierto, las flechas no pasan de tarjeta.
- El validador comprueba que cada `term` aparece como código o negrita en la unidad, que hay `example` o `steps` y que los índices de `mark` caen dentro de `boxes`.

Contenido: un agente escritor por módulo repasa todas las tarjetas, elige lo que de verdad cuesta imaginar y escribe las entradas; otro agente las revisa contra los apuntes y ejecuta el código que se pueda (Python) para comprobar cada paso. Se documenta en `docs/contenido/`.

## Lo que queda a quien lo construya

El aspecto exacto de la hoja y de las cajitas (siguiendo `DESIGN.md`), cuántas explicaciones lleva cada unidad y cuáles.
