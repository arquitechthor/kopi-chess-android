# Kopi Chess para Android

Juega al ajedrez contra cinco bots en el móvil, **sin cuenta y sin internet**:
la app ni siquiera pide permiso de red. Es una app nueva e independiente de
[Kopi Chess para PC](https://github.com/arquitechthor/kopi-chess).

**Instalar:** [APK más reciente](https://github.com/arquitechthor/kopi-chess-android/releases/download/android-latest/kopi-chess.apk)
(versión de prueba, se recompila con cada cambio en `main`). Si tienes la app
anterior, la que juega a través del PC, desinstálala antes.

## Estado

En desarrollo (0.5.1). El plan está en [`docs/plan.md`](docs/plan.md).

- [x] Reglas completas, comprobadas con *perft*
- [x] Los cinco bots: Peón, Caballo, Alfil, Torre y Dama
- [x] Las partidas se guardan y se retoman
- [x] Ganadas, perdidas y tablas contra cada bot
- [x] Medidor de velocidad del motor
- [x] Historial en SQLite: filtrar, ver jugada a jugada y borrar
- [x] Repaso: veredicto de cada jugada, la mejor alternativa, precisión, apertura y gráfica
- [x] Importar y exportar PGN, con el repaso incluido

## Cómo está hecho

TypeScript y Capacitor, con arquitectura hexagonal:

- `src/domain`: reglas, notación y partida. Sin dependencias.
- `src/application`: casos de uso y puertos.
- `src/adapters`: bots, Stockfish (WebAssembly en un Web Worker) y guardado (SQLite de Android,
  con un plugin propio: `DatabasePlugin.java`).
- `src/ui`: las pantallas, en español e inglés.
- `src/main.ts`: donde se conecta todo.

## Desarrollo

Node 24:

```bash
npm ci
npm run dev     # la app en el navegador
npm test        # reglas, bots y partidas, con el Stockfish real
npm run calibrate # los bots juegan entre sí para medir sus niveles
npm run openings  # regenera public/openings.tsv desde data/openings
npm run build   # comprobación de tipos y compilación
```

APK de prueba (JDK 21 y SDK de Android):

```bash
npm run sync
cd android && ./gradlew assembleDebug
```

La CI, además, instala el APK en un emulador sin red y comprueba que la app
abre, que Stockfish arranca y que una partida sigue ahí tras cerrarla
que se repasa y que se
exporta.

## Licencia

[GPL-3.0](LICENSE), como Stockfish y Chessground. Ver [`NOTICE`](NOTICE).
