# Lecciones para estudiar desde cero

La app ya no es solo para repasar: quien la usa estudia con ella sin abrir los PDF. Trabaja, llega cansado, estudia a ratos y a menudo en la tablet. Si una lección no le enseña algo, no lo va a aprender en otro sitio. Esta guía manda sobre el límite de 60 palabras de `GUIA-CONTENIDO.md` para las lecciones de lectura.

## Qué tiene que conseguir cada lección

Que al terminarla sepa explicar con sus palabras lo que dice ese apartado de los apuntes y, si hay código, que lo entienda línea a línea y sepa escribir algo parecido. Todo lo que los apuntes cuentan de ese apartado tiene que estar (definiciones, listas, ejemplos, código, advertencias, cifras); lo que no se puede quitar sin que se pierda algo, se queda. Lo que se añade para explicar mejor (una analogía, un ejemplo más pequeño, el porqué) no puede contradecir los apuntes.

## Cómo se escribe

- Una idea por tarjeta, de 80 a 180 palabras. Mejor 12 tarjetas claras que 6 apretadas.
- Primero el para qué, luego el qué y luego el cómo. Ejemplo: «Una lista guarda varias cosas en orden, como la lista de la compra. En Python se escribe entre corchetes…».
- Lenguaje de compañero que lo explica bien: frases cortas, segunda persona, sin muletillas ni frases de libro («cabe destacar», «es importante señalar»). Nada de «En este apartado veremos».
- Cada concepto con un ejemplo concreto y pequeño. Los nombres del ejemplo pueden ser los de los apuntes.
- Términos nuevos en **negrita** la primera vez, con su definición en la misma frase.
- Quien lee no sabe programar: no des nada por sabido. Si aparece `len()` antes de explicarlo, explícalo ahí en media frase.
- Lo que suele caer en examen (definiciones, diferencias, nombres de funciones, cifras) se dice de forma que se pueda recordar: una frase redonda que lo resuma.

## Estructura de cada lección de lectura

1. Primera tarjeta: de qué va el apartado y para qué sirve, con un ejemplo de la vida real o del trabajo con datos.
2. Tarjetas de contenido, en el orden de los apuntes.
3. Cada 2 o 3 tarjetas, una pregunta intercalada (`check`) sobre lo que se acaba de leer. Fácil o media: comprueba que se ha entendido, no que se ha memorizado una coma. Su explicación tiene que enseñar, no solo decir cuál es la buena.
4. Última tarjeta, «Lo clave»: de 3 a 6 puntos con lo que hay que llevarse (lista con «- »).

## Código

- Cada trozo de código que enseñan los apuntes sale en una tarjeta con `code` y su `output` exacto (ejecutado, no supuesto).
- Si es Python que corre en el navegador (sin ficheros, sin `input()`, sin ventanas; NumPy y pandas sí valen), lleva `run: true` para que se pueda tocar y ejecutar. En el `body`, invita a cambiar algo concreto: «Prueba a cambiar el 3 por un 5 y ejecútalo».
- Explica el código línea a línea en el `body` cuando tenga más de 3 líneas o algo nuevo.
- Lo que se entiende mejor viéndolo pasar (bucles, índices, métodos que cambian una lista) lleva además su entrada en `explain` (ver `explicaciones.md`).

## Preguntas intercaladas

- Son preguntas normales de la unidad (`questions`), con id nuevo (`<unidad>-qNNN`, sin reutilizar números) y `source` del apartado.
- También cuentan para el repaso. Pueden estar además en una práctica.
- Variadas: test, verdadero o falso, completa el código (`fill`) y, cuando haya código, «¿qué sale?».

## Lo que no se toca

- Los ids de lecciones y preguntas que ya existen. Una lección de lectura se reescribe con el mismo id; si un apartado necesita más, se añade otra lección con un id nuevo, en su sitio del orden.
- Las preguntas existentes y sus prácticas, salvo erratas.
- Las entradas de `explain` que siguen sirviendo (si el texto que explican desaparece de las tarjetas, se quitan o se cambia el término).
