# Drum machine darkwave — especificación

Nov 28, 2026 · @Enzo

> Transcripción de `Drum machine darkwave — especificación.pdf`. Las decisiones tomadas al implementar están en la sección final «Decisiones de implementación».

## Visión y flujo de trabajo

Una web app independiente de cualquier DAW para componer bases rítmicas de dark wave, post punk, coldwave y 80's wave, con un copiloto LLM que propone y aplica patrones. El resultado se lleva a Nuendo 4 como pistas de audio.

Principios de diseño:

- **El sonido es de máquina.** En estos géneros lo rígido es una virtud: LinnDrum, Oberheim DMX, TR-808, TR-606, Boss Dr. Rhythm, toms Simmons, snares con reverb gateada.
- **Escribir y escuchar en loop.** El ritmo se edita como texto o en grilla y suena en loop mientras se ajusta.
- **La salida principal son stems.** Un WAV por instrumento, misma duración, arrancando en el compás 1, para arrastrar a Nuendo y mezclar ahí.

Flujo típico:

1. Elegir un preset de género o arrancar de cero.
2. Editar en texto o grilla, con el loop sonando.
3. Pedirle variaciones o fills al copiloto y escucharlas antes de aplicarlas.
4. Armar la estructura (intro, verso, estribillo) con fills.
5. Exportar stems WAV, mezcla estéreo y MIDI.
6. Importar en Nuendo 4 al mismo tempo y producir el track.

## Alcance

El MVP cubre secuenciador, síntesis, presets, exportación y copiloto básico. El resto queda para fases posteriores.

| Funcionalidad | MVP | Después |
|---|---|---|
| Grilla de 16 pasos por compás, sincronizada con editor de texto | Sí | Pasos de 32 y compás de 12/8 |
| Transporte: play, stop, BPM, swing | Sí | Tap tempo |
| Síntesis por máquina (808, 606, Linn, DMX, Simmons) | Sí | Carga de samples propios |
| Efectos: reverb gateada, chorus, bitcrush, saturación | Sí | Delay sincronizado |
| Presets de género | Sí | Guardar presets propios |
| Estructura de canción con secciones y fills | Sí | Automatización de parámetros |
| Export: stems WAV, mezcla WAV, MIDI | Sí | MP3 |
| Copiloto LLM con chat flotante y modo anclado | Sí | Memoria de preferencias entre sesiones |
| Pista de bajo simple en corcheas | No | Sí |

## Stack y arquitectura

Monorepo con dos partes: un frontend React que hace todo el audio en el navegador y un backend Express mínimo que solo habla con la API de Anthropic.

| Capa | Elección | Por qué |
|---|---|---|
| Frontend | Vite + React + TypeScript | React Bits es React. TypeScript tipa el modelo de patrones, que es el contrato con el copiloto. |
| Audio en vivo | Tone.js | Transport con scheduling anticipado (timing preciso), sintes, efectos y render offline incluidos. Web Audio crudo es demasiado bajo nivel. |
| Render de exportación | Tone.Offline (OfflineAudioContext) | Renderiza más rápido que tiempo real y es determinista: mismo patrón, mismo archivo. |
| Estado | Zustand | Liviano, sin boilerplate; un solo store para patrón, transporte y chat. |
| Validación | Zod | Valida lo que devuelve el LLM antes de tocar el estado. |
| MIDI | @tonejs/midi | Escribe SMF con tempo embebido; misma familia que Tone.js. |
| WAV | Encoder propio de PCM 24 bits | Las librerías comunes exportan 16 bits o float; es una función corta. |
| UI animada | React Bits, variante TS + CSS | Componentes de texto y fondos animados; se copian al repo y se modifican. |
| Backend | Node + Express en Render | Proxy del copiloto. La API key vive en una variable de entorno, nunca en el navegador. |
| LLM | API de Anthropic con tool use | Claude Sonnet 5.5 por calidad; probar Haiku 5.5 si la latencia molesta. Confirmar modelos vigentes en docs.claude.com al implementar. |

Estructura de carpetas sugerida:

```
/web            frontend (Vite + React + TS)
  /src/audio      motor: voces, efectos, transporte, render
  /src/pattern    modelo, parser y serializador de notación
  /src/export     WAV, MIDI, MP3
  /src/copilot    cliente del chat, aplicación de tool calls, undo
  /src/ui         grilla, editor, mixer, chat flotante
/server         proxy Express del copiloto
/docs           esta especificación
```

La licencia de React Bits es MIT + Commons Clause: libre para uso propio, pero no permite vender el software como producto si la herramienta se comercializa alguna vez (repo oficial).

## Modelo de datos y notación

El patrón se guarda como JSON tipado y se edita como texto; grilla y texto son dos vistas del mismo estado, sincronizadas en ambos sentidos.

### Notación de texto

Una línea por pista, 16 pasos por compás, compases separados por `|`.

| Símbolo | Significado | Velocity |
|---|---|---|
| `X` | Golpe acentuado | 127 |
| `x` | Golpe normal | 100 |
| `o` | Ghost note | 50 |
| `.` | Silencio | — |

```
BPM 138  SWING 0  MACHINE linn
BD: x.......x.x.....|x.......x.......
SD: ....X.......X...|....X.......X.xo
CH: x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.
```

Cabecera con BPM, swing (0 a 100) y máquina. El parser debe tolerar espacios y reportar errores por línea y columna. Pistas con distinta cantidad de compases: la más corta se repite.

### Pistas

Códigos fijos: `BD` bombo, `SD` caja, `CL` clap, `RS` rimshot, `CH` hi-hat cerrado, `OH` hi-hat abierto, `LT` `MT` `HT` toms, `CY` crash, `RD` ride, `CB` cowbell, `PR` percusión libre.

### Modelo JSON

```ts
type Step = 0 | 50 | 100 | 127;          // velocity; 0 = silencio
type Track = {
  id: 'BD' | 'SD' | 'CL' | 'RS' | 'CH' | 'OH' | 'LT' | 'MT' | 'HT' | 'CY' | 'RD' | 'CB' | 'PR';
  steps: Step[];                         // múltiplo de 16
  voice: VoiceParams;                    // parámetros de síntesis
  fx: { gatedVerb: number; chorus: number; crush: number; drive: number };
  gain: number; pan: number; mute: boolean; solo: boolean;
};
type Pattern = { id: string; name: string; bpm: number; swing: number; machine: Machine; tracks: Track[] };
type Section = { name: string; patternId: string; bars: number; fillEvery?: number; fillPatternId?: string };
type Song = { patterns: Pattern[]; sections: Section[] };
```

Este esquema es también el contrato del copiloto: todo lo que devuelve el LLM se valida con Zod contra estos tipos.

## Motor de sonido

Todos los sonidos del MVP son sintetizados: sin samples no hay temas de licencia y cada parámetro se puede modelar. La máquina define los valores por defecto de cada voz; después se ajustan por pista.

Una aclaración honesta: la 808, la 606 y los Simmons eran analógicos, así que la síntesis los aproxima bien. LinnDrum y DMX usaban samples digitales de 8 bits; la síntesis los evoca, no los replica. Para ese realismo está la carga de samples propios en una fase posterior.

| Máquina | Bombo | Caja | Hats | Toms | Carácter |
|---|---|---|---|---|---|
| 808 | Seno con caída de pitch, decay largo | Dos osciladores + ruido filtrado | Ruido metálico (6 cuadradas) por pasabanda | Seno con pitch glide | Grave, redondo, coldwave |
| 606 | Seno corto, más ataque | Más ruido, menos cuerpo | Ruido brillante, decay corto | Seno corto | Seco, nervioso, post punk |
| Linn | Seno + click de ataque, decay medio | Ruido + tono, cuerpo medio, ideal para reverb gateada | Ruido con pasaaltos y bitcrush leve | Seno con ataque marcado | Pop oscuro, The Cure |
| DMX | Similar a Linn, más pegada | Más ataque y crujido | Bitcrush más notorio | Similar a Linn | Electro oscuro, EBM |
| Simmons | — | — | — | Seno + ruido con barrido de pitch descendente | Toms eléctricos de los 80 |

La máquina se puede mezclar por pista: por ejemplo, bombo 808, caja Linn y toms Simmons.

### Efectos por pista

- **Reverb gateada:** reverb larga seguida de un gate con hold de 150 a 300 ms. Es el sonido de caja por excelencia de la época.
- **Chorus:** sobre hats y caja, para el brillo típico de la cold wave.
- **Bitcrush:** reduce bits y frecuencia de muestreo para emular las máquinas digitales tempranas.
- **Saturación:** drive suave para pegada y suciedad.

### Transporte

- **Swing:** 0 a 100, desplaza los pasos pares. Por defecto en 0, porque lo rígido es la estética.
- **Humanize:** desactivado por defecto; pequeñas variaciones de timing y velocity cuando se activa.
- **Rango de BPM:** 60 a 200.

## Presets de género

Seis presets iniciales, escritos en la notación de la app. Son puntos de partida inspirados en cada estilo, no transcripciones de canciones.

**Motorik post punk** — 138 BPM, Linn. Pulso constante y obsesivo.

```
BD: x...x...x...x...
SD: ....X.......X...
CH: x.x.x.x.x.x.x.x.
```

**Post punk acelerado** — 150 BPM, 606. Hats en semicorcheas, bombo sincopado.

```
BD: x.......x.x.....
SD: ....X.......X...
CH: XxxxXxxxXxxxXxxx
```

**Tribal de toms** — 140 BPM, Linn + toms Simmons. Floor tom conduciendo, estilo Siouxsie o The Cure temprano.

```
BD: x.......x.......
SD: ....X.......X...
LT: X.x.X.x.X.x.X.x.
HT: ..........x...x.
```

**Coldwave minimal** — 118 BPM, 808. Espacio, clap y hats en contratiempo.

```
BD: x.....x...x.....
SD: ....X.......X...
CL: ............x...
CH: ..x...x...x...x.
```

**EBM temprano** — 122 BPM, DMX. Bombo en negras y abierto en contratiempo.

```
BD: X...X...X...X...
SD: ....X.......X...
OH: ..x...x...x...x.
```

**Darkwave lento, half-time** — 96 BPM, Linn con reverb gateada en la caja.

```
BD: x.........x.....
SD: ........X.......
CH: x.x.x.x.x.x.x.x.
```

La lista crece: cada preset es un archivo JSON en `/web/src/pattern/presets/`.

## Exportación

Todas las salidas se renderizan offline desde el mismo `Song`, así que stems, mezcla y MIDI quedan alineados al sample. Se descargan como un ZIP con nombre `<proyecto>_<bpm>bpm`.

| Salida | Formato | Detalle |
|---|---|---|
| Stems | WAV PCM 24 bits, 44,1 o 48 kHz | Un archivo por pista no muteada, todos de igual duración, desde el compás 1. Opción de stem con o sin efectos. |
| Mezcla | WAV PCM 24 bits | Suma estéreo con efectos y pan. |
| Loop | WAV PCM 24 bits | El patrón actual, N compases, cortado exacto para que loopee sin clic. |
| MIDI | SMF tipo 1, canal 10 | Una pista por instrumento, tempo embebido, mapeo General MIDI. |
| MP3 | 320 kbps (fase posterior) | Solo para escuchar o compartir. Evaluar lamejs o un fork mantenido. |

### Reglas para que Nuendo 4 lo abra sin fricción

- **Frecuencia de muestreo elegible** en el panel de export, para igualar la del proyecto de Nuendo y evitar conversiones.
- **Cola de efectos:** opción de sumar un compás extra al final para no cortar la reverb. Si se suma, se suma a todos los stems por igual.
- **Nombres de archivo** con número de pista y BPM, por ejemplo `01_BD_138bpm.wav`, para que queden ordenados al importar.
- **Sin normalizar por stem:** se respeta la ganancia relativa del mixer de la app.

### Mapeo General MIDI

| Pista | Nota |
|---|---|
| BD | 36 |
| RS | 37 |
| SD | 38 |
| CL | 39 |
| LT / MT / HT | 45 / 47 / 50 |
| CH | 42 |
| OH | 46 |
| CY | 49 |
| RD | 51 |
| CB | 56 |
| PR | 60 (configurable) |

## Copiloto LLM

El copiloto no solo conversa: propone cambios como tool calls estructurados que la app valida, deja escuchar y aplica con deshacer. Es la misma lógica que un agente con procedures.

### Backend

- Endpoint `POST /api/copilot` en Express, desplegado en Render.
- Recibe el historial del chat y el estado actual del `Song` en cada llamada, porque el modelo no guarda memoria entre llamadas.
- `ANTHROPIC_API_KEY` en variable de entorno de Render; nunca en el frontend ni en el repo.
- CORS restringido al origen de la app y rate limit básico por IP.

### Tools del agente

| Tool | Qué hace |
|---|---|
| `propose_pattern` | Devuelve un patrón completo nuevo o variado. |
| `edit_tracks` | Cambia pasos de una o más pistas en compases puntuales. |
| `propose_fill` | Genera un fill de 1 o 2 compases para una sección. |
| `set_transport` | Cambia BPM o swing. |
| `set_sound` | Ajusta máquina, parámetros de voz o efectos de una pista. |
| `apply_preset` | Carga un preset por nombre. |

### Flujo de una propuesta

1. El agente responde con texto corto y, si corresponde, un tool call.
2. El frontend valida el tool call con Zod. Si falla, se descarta y se avisa en el chat.
3. La propuesta aparece con dos acciones: **Escuchar** (la suena sin tocar el estado) y **Aplicar**.
4. Aplicar guarda el estado anterior en la pila de deshacer.

### Personalidad (system prompt)

- Productor y coach de dark wave, post punk y cold wave, con referencias de época.
- Mensajes de una o dos frases: el formato flotante no admite párrafos.
- Explica el porqué musical de cada propuesta en una línea.
- Responde en el idioma del usuario.

## UI y estética

Dashboard de escritorio con estética de monitor CRT de los 80; el chat del copiloto flota como texto sobre la pantalla y se puede anclar como panel.

### Dashboard

- **Barra de transporte** arriba: play/stop, BPM, swing, máquina, compás actual.
- **Grilla** en el centro, una fila por pista, el paso actual iluminado durante el loop.
- **Editor de texto** debajo o al costado, sincronizado con la grilla.
- **Mixer** por pista: ganancia, pan, mute, solo y los cuatro efectos.
- **Estructura** de canción como una fila de bloques de secciones.
- **Panel de export** con frecuencia de muestreo, cola de efectos y formatos.

### Chat flotante

- El texto del agente flota sin card visible, con glow para que se lea sobre cualquier fondo.
- Movimiento lento y orgánico con ruido simplex, no saltos aleatorios.
- Evita la grilla: el área de la grilla es una zona de exclusión para la trayectoria.
- Se congela al pasar el mouse y muestra el campo para responder; también se abre con una tecla (por ejemplo, `/`).
- Se desvanece tras unos segundos sin interacción; nunca hay más de dos mensajes flotando.
- Pulsa levemente al tempo del loop.
- Botón de anclar: pasa a un panel abajo a la derecha, estilo Intercom, con todo el historial.
- Si el sistema tiene `prefers-reduced-motion`, arranca anclado.

### Estética

- Fondo casi negro, texto en fósforo verde o ámbar, seleccionable como tema.
- Scanlines y leve curvatura o viñeta de CRT por CSS.
- Tipografías monoespaciadas de terminal (por ejemplo, VT323 o IBM Plex Mono, de Google Fonts).

### React Bits

Se usa para animaciones de texto del copiloto (aparición, glitch, decodificación) y fondos tipo terminal o ruido. Se instala por componente con shadcn o jsrepo, en la variante TS + CSS. Revisar el catálogo en reactbits.dev y elegir pocos componentes: la grilla y el mixer tienen que ser livianos para no competir con el audio.

## Riesgos y decisiones abiertas

| Riesgo | Mitigación |
|---|---|
| El navegador no deja sonar audio sin un gesto del usuario | Iniciar el contexto de audio en el primer clic de play. |
| Animaciones pesadas que generan cortes en el audio | El audio se agenda con anticipación en Tone.js; limitar React Bits a pocos componentes y medir con el loop sonando. |
| La síntesis no suena como Linn o DMX reales | Ajustar por oído y sumar carga de samples propios en fase 2. |
| El LLM devuelve patrones inválidos | Validación con Zod, descarte y aviso en el chat. |
| Costo de la API | Mensajes cortos, estado compacto en cada llamada, rate limit. |

Preguntas abiertas:

- [ ] ¿Frecuencia de muestreo por defecto: 44,1 o 48 kHz? Depende de cómo trabajás los proyectos en Nuendo 4.
- [ ] ¿Tema por defecto: fósforo verde o ámbar?
- [ ] ¿Dónde se guardan los proyectos? En el MVP, archivo JSON descargable y cargable; después, decidir si hace falta backend.

## Roadmap

Cinco fases, cada una cierra con algo que se puede escuchar o usar. Dueño de todas las tareas: Enzo Caceres. Fechas sin definir.

### Fase 1 — Loop que suena

Criterio de cierre: escribir un patrón en texto y escucharlo en loop, con la grilla sincronizada.

Cerrada el 2026-11-28.

- [x] Crear el monorepo con /web (Vite + React + TS) y /server (Express)
- [x] Implementar el modelo de datos y el parser/serializador de notación con tests
- [x] Implementar transporte y voces 808 en Tone.js
- [x] Construir la grilla y el editor de texto sincronizados

### Fase 2 — Sonido de época

Criterio de cierre: los seis presets suenan reconocibles y cada pista tiene sus efectos.

- [ ] Sumar las voces 606, Linn, DMX y toms Simmons
- [ ] Implementar reverb gateada, chorus, bitcrush y saturación por pista
- [ ] Cargar los seis presets de género y el mixer

### Fase 3 — Export a Nuendo

Criterio de cierre: stems y MIDI importados en Nuendo 4 quedan alineados al compás 1.

- [ ] Implementar estructura de canción con secciones y fills
- [ ] Implementar render offline y encoder WAV PCM de 24 bits
- [ ] Exportar stems, mezcla, loop y MIDI en un ZIP
- [ ] Probar la importación en Nuendo 4

### Fase 4 — Copiloto

Criterio de cierre: pedir un fill por chat, escucharlo y aplicarlo con deshacer.

- [ ] Desplegar el proxy en Render con la API key como variable de entorno
- [ ] Implementar tools, validación con Zod y pila de deshacer
- [ ] Construir el chat anclado estilo Intercom

### Fase 5 — Chat flotante y estética

Criterio de cierre: el texto flota sin tapar la grilla y el audio no se corta.

- [ ] Aplicar tema CRT con scanlines y tipografías de terminal
- [ ] Implementar texto flotante con ruido simplex y zona de exclusión
- [ ] Integrar componentes de React Bits y medir rendimiento con el loop sonando

## Decisiones de implementación

Aprobadas por Enzo el 2026-11-28, antes de la Fase 1.

1. `Machine = '808' | '606' | 'linn' | 'dmx'`. Simmons no es máquina global (solo tiene toms): es una opción de voz por pista (Fase 2). `VoiceParams` se define en Fase 2.
2. La máquina por pista no está en la notación ni en el JSON; se resuelve en Fase 2.
3. En Fase 1 `MACHINE` se parsea y se guarda, pero todo suena con voces 808.
4. Pistas con distinta cantidad de compases: la duración es la de la pista más larga; las cortas se repiten cíclicamente y se truncan (3 contra 2 compases → A B A). El JSON guarda los pasos expandidos.
5. Parser: espacios ignorados en cualquier parte de la línea de pasos; códigos de pista sin distinguir mayúsculas; pasos sensibles (`X` ≠ `x`). Errores con línea y columna: compás distinto de 16 pasos, símbolo inválido, pista duplicada, código desconocido, BPM fuera de 60–200, swing fuera de 0–100.
6. Cabecera opcional; por defecto `BPM 120 SWING 0 MACHINE 808`.
7. Swing: «pasos pares» contando desde 1 = semicorcheas a contratiempo (`Tone.Transport.swing` con `swingSubdivision = "16n"`). Entra en Fase 1.
8. La grilla muestra las 13 pistas; el serializador omite las pistas vacías.
9. Grilla: clic prende (`x`) o apaga un paso; shift+clic rota la intensidad `x` → `X` → `o` → `x` (sobre vacío pone `X`).
10. Con errores en el texto, grilla y controles de BPM, swing y máquina se bloquean (no regeneran el texto ni pisan lo escrito); sigue sonando el último patrón válido.
11. BPM y swing solo aceptan enteros. Las líneas de cabecera pueden ir en cualquier lugar; una clave repetida es error. Una línea con `:` es pista; sin `:`, cabecera.

Aprobadas por Enzo el 2026-11-28, al planificar la Fase 2.

12. Máquina por pista: campo opcional `Track.machine` que pisa la global. Se elige en el mixer, se guarda en el JSON y no se escribe en el texto. Simmons solo en LT, MT y HT.
13. `VoiceParams = { tune, decay }`, relativos a la máquina: tune ±12 semitonos, decay ×0,25 a ×2.
14. Lo que una máquina no define suena con la 808 (606: sin CL, RS, CY, RD, CB, PR; Simmons: solo toms). El mixer muestra qué máquina suena en cada pista.
15. Reverb gateada y chorus como buses con envío por pista; saturación y bitcrush como inserts creados solo cuando su valor es mayor que 0. Bitcrush propio (AudioWorklet) que reduce bits y frecuencia de muestreo.
16. Presets en JSON con el texto en notación más los ajustes por pista. Mute y solo junto a cada fila de la grilla; el resto del mixer en una tabla plegable.
17. Samples propios fuera de la Fase 2; se evalúa al terminar Linn y DMX.
