# Plan

App nueva, no una evolución de la que juega a través del PC. Todo ocurre en el
móvil: sin cuenta Kopi y sin conexión.

## Decisiones

| | Decisión |
|---|---|
| D1 | Peón, Caballo y Alfil son bots propios; Torre y Dama usan Stockfish 19 *lite* limitado, dentro de la app. Cinco escalones parecidos, al alcance de una persona ([calibración](calibracion.md)). |
| D2 | El repaso tiene un solo modo, el profundo: 500.000 nodos por posición, los mismos en todos los móviles. Puede ser lento (en el móvil más lento probado, unos 7 min por cada 40 jugadas); se muestra el progreso. Se piden 2 líneas, como en el PC, aunque solo se usa la primera: en 152 jugadas, comparado con 4 millones de nodos, distinguir error de no error coincidió un 95 % con 2 líneas y un 93 % con 1 (que tarda un 28 % menos). |
| D3 | Un repaso hecho se guarda y no se repite. |
| D4 | Se importa y exporta PGN. |
| D5 | Las estadísticas contra cada bot (ganadas, perdidas, tablas) salen de las partidas terminadas; abandonar cuenta como derrota. |
| D6 | Sin permiso de internet. |
| D7 | Mismo identificador que la app anterior (`com.arquitechthor.kopichess`), que no se publicará en Google Play. |

## Fases

1. **Prototipo jugable** (hecho): reglas, cinco bots, guardar y retomar, medidor
   de velocidad.
2. **Historial** (hecho): partidas en SQLite; lista con filtros por bot y
   resultado; ver una partida jugada a jugada; borrar (sin que cambien las
   estadísticas).
3. **Repaso** (hecho): portar el clasificador, la precisión y las aperturas. Cada
   posición se guarda al terminar, para seguir donde estaba si Android cierra
   la app. Se guarda también la versión del motor y los ajustes.
4. **PGN** (hecho): importar y exportar. Al exportar una partida repasada, las
   evaluaciones van como comentarios `[%eval]`, para no repetir el repaso al
   importarla en otro móvil. Las etiquetas `Kopi…` y `[%line]` son nuestras; otros
   programas las ignoran. Las partidas ajenas no cuentan en las estadísticas. No
   se importan partidas que empiezan en otra posición (etiqueta `FEN`).
5. **Calibración** (hecha): [`calibracion.md`](calibracion.md).
6. **Publicación:** firma y ficha de Google Play.
