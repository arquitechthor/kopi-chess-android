# Calibración de los bots

Objetivo: cinco escalones parecidos, y que el último lo pueda alcanzar una
persona que mejora. Cada bot debe ganar al anterior unas nueve de cada diez
veces.

`npm run calibrate` juega 100 partidas por pareja con el código y el motor de
la app: 8 aperturas, cada una con los dos colores, y tablas a las 300 medias
jugadas. Tarda unos minutos.

## Niveles (0.5.0, 2026-12-29)

| Bot | Cómo juega |
|---|---|
| PAWN | Al azar, con preferencia por capturas, jaques y coronar dama |
| KNIGHT | Mira 2 medias jugadas; el 50 % de las veces se despista y mueve como PAWN |
| BISHOP | Igual, pero se despista el 18 % |
| ROOK | Stockfish *lite*, `UCI_Elo` 1320, 10.000 nodos |
| QUEEN | Stockfish *lite*, `UCI_Elo` 1800, 20.000 nodos |

| Más fuerte | Más débil | Gana | Tablas | Pierde | Puntos |
|---|---|---|---|---|---|
| KNIGHT | PAWN | 89 | 11 | 0 | 95 % ± 4 |
| BISHOP | KNIGHT | 92 | 2 | 6 | 93 % ± 5 |
| ROOK | BISHOP | 89 | 10 | 1 | 94 % ± 5 |
| QUEEN | ROOK | 92 | 3 | 5 | 94 % ± 5 |

## Por qué así

- **Nodos y no tiempo:** con un tiempo fijo, el bot sería más débil en un móvil
  lento, y las estadísticas de dos móviles no se podrían comparar.
- **Los niveles de antes eran desiguales:** el Caballo sin despistes le sacaba
  un 98 % al Peón, y Stockfish sin límites, un 100 % a uno de 1800.
- **La Dama no juega a plena fuerza:** sin límites no la vence ninguna persona.
  El repaso sí usa el motor sin límites.

## Límites

Mide unos bots contra otros, no contra personas: los fallos de un bot no se
parecen a los de alguien que aprende. `UCI_Elo` es la escala de Stockfish, no
un Elo de torneo, y por eso la app no enseña números.
