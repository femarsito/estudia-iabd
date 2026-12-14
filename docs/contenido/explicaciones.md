# Explicaciones visuales (glosario `explain`)

Cada unidad puede llevar un campo `explain`: una lista de explicaciones. En las tarjetas y en los pasos de PC, el `código` o la **negrita** cuyo texto coincide exactamente con un `term` se subraya con puntos y, al tocarlo, se abre una hoja con la explicación. Sirve para lo que la tarjeta nombra pero cuesta imaginar.

## Qué merece explicación

Lo que se entiende mejor viéndolo pasar que leyéndolo:

- Código cuyo efecto no es evidente: bucles, `range`, índices y rebanadas (`lista[-3:]`), métodos que cambian una estructura (`append`, `insert`, `pop`, `remove`), `*args`/`**kwargs`, comprensiones, `yield`, operaciones de pandas o NumPy sobre una tabla pequeña, consultas de MongoDB, comandos de HDFS, funciones de R.
- Procesos o algoritmos que avanzan por pasos: búsqueda en anchura y en profundidad, A*, MapReduce, replicación de bloques en HDFS, descenso por gradiente, validación cruzada, un árbol de decisión que separa datos…
- Conceptos abstractos que un ejemplo con números de juguete aclara (una matriz de confusión con 10 casos, una normalización con 3 valores).

No la merecen: definiciones que la tarjeta ya da completas, nombres propios, fechas, siglas. Mejor 4 explicaciones que ayuden de verdad que 15 de relleno. Por unidad, entre 3 y 12, según cuánto haya que imaginar.

## Formato

```json
"explain": [
  {
    "term": "insert(pos, x)",
    "what": "Mete x en la posición pos y corre una posición a la derecha todo lo que había desde ahí.",
    "example": "nombres = [\"Ana\", \"Kiko\"]\nnombres.insert(1, \"Paco\")\nprint(nombres)",
    "steps": [
      { "say": "Antes: dos elementos, en las posiciones 0 y 1.", "boxes": ["Ana", "Kiko"] },
      { "say": "`insert(1, \"Paco\")`: Paco entra en la posición 1 y Kiko pasa a la 2.", "boxes": ["Ana", "Paco", "Kiko"], "mark": [1] },
      { "say": "Sale `['Ana', 'Paco', 'Kiko']`." }
    ]
  }
]
```

- `term`: copia exacta del texto entre comillas invertidas o entre `**` de una tarjeta (`lessons[].cards[].body`) o de un paso de PC (`lessons[].steps[].text`) de la misma unidad, sin las marcas. Si una tarjeta pone `` `insert(pos, x)` ``, el término es `insert(pos, x)`. Una negrita con código dentro (`**`pop(i)`**`) también vale y su término va sin comillas: `pop(i)`. No se tocan las tarjetas para que coincida: se elige un término que ya esté.
- `what`: una o dos frases normales, como se lo explicarías a un compañero. Admite `**negrita**` y `` `código` ``.
- `example`: opcional. Código (o datos) cortos, de 1 a 8 líneas, que se pueda ejecutar tal cual.
- `steps`: opcional, de 2 a 7 pasos. Cada paso lleva `say` (qué pasa en ese momento, en una frase) y, si ayuda, `boxes` (una fila de cajitas: la lista, la cola, los nodos, los bloques…; debajo de cada una sale su posición 0, 1, 2…) y `mark` (posiciones de las cajitas que hay que mirar en ese paso).
- Hace falta `example` o `steps`, y casi siempre conviene llevar los dos: el ejemplo enseña el código y los pasos enseñan qué pasa por dentro.
- En un bucle, un paso por vuelta: «Vuelta 2: `i` vale 1, `nombres[1]` es Paco → imprime `1 Paco`». Si hay muchas vueltas, las tres primeras y la última.
- En los pasos, las cajitas sirven para lo que tiene posiciones o casillas. Si no las tiene (una variable que va sumando, un diccionario), basta con `say`.

## Reglas

- Lo que se explica sale de la unidad: de sus tarjetas, pasos, preguntas y explicaciones, que ya están revisados contra los apuntes. No se añade materia nueva; el ejemplo puede ser inventado, pero el comportamiento tiene que ser el que dice la unidad y el real (el código se ejecuta).
- Español de España, frases normales, sin muletillas.
- Si los apuntes tienen una errata confirmada (ver los avisos de las tarjetas), la explicación sigue la aclaración del profesor y lo dice.
- Ejecuta `npm run validate`: comprueba que cada término sale en la unidad, que no se repite, que hay `example` o `steps` y que los `mark` caen dentro de las cajitas.

## Cómo añadirlas sin tocar el resto del archivo

El JSON de las unidades está escrito exactamente como lo deja Python, así que se añade así y el resto del archivo no cambia:

```python
import json
p = 'public/content/pia/ud03.json'
u = json.load(open(p, encoding='utf-8'))
u['explain'] = [...]
open(p, 'w', encoding='utf-8').write(json.dumps(u, ensure_ascii=False, indent=2) + '\n')
```

## Revisión

Otro agente revisa cada explicación: que el término está bien elegido (cuesta imaginarlo), que coincide con los apuntes, que el ejemplo se ejecuta y da lo que dicen los pasos (Python con `py`; R, mongosh o HDFS se recalculan a mano y se marca así), y que las cajitas y los `mark` enseñan lo que dice `say`.
