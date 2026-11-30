# Canje Panetones D'gussto · Registro de campo y dashboard

Sitio: **https://dgussto.holafree.com** (portal con 3 accesos)

- `index.html` · portal: impulsadora → `app.html`, equipo interno Free → `dashboard.html?interno`, cliente → `dashboard.html`.
- `app.html` · app de impulsadoras (un usuario por punto + supervisor/coordinador): asistencia con selfie y GPS, canje (panetones → premio calculado, cocoa o café, foto de la boleta), stock de premios del punto, incidencias. Supervisor y coordinador eligen punto y **cargan premios** (ingreso o ajuste). Funciona sin señal.
- `dashboard.html` · cliente: avance contra la meta, por punto, premios entregados, stock, detalle de canjes con boleta, CSV y PDF. Interno (`?interno`): además equipo en campo (entrada/tarde/salida, canjes vs meta, llamar/WhatsApp), validación de canjes (Válido/Observado), movimientos de premios e incidencias.
- `config.js` · URL del backend, puntos, niveles de premio, ítems de stock. `API_URL` vacío = modo demo (usuarios = id del punto, `supervisor`, `coordinador`; cliente `dgussto`; clave `dgussto2026`).
- `apps-script/Code.gs` · backend (Google Sheet + Drive). Hojas: Canjes, Asistencia, Incidencias, Inventario, Puntos, Equipo, Niveles, Config.

## Mecánica
| Panetones | Premio |
|---|---|
| 1 | 4 cocoa 10 g o café D'gussto |
| 2 a 5 | 1 cuchillo + 1 cocoa o café |
| 6 | 1 mantequillera + 1 cuchillo + 2 cocoa o café |

Sin máximo: cada 6 panetones suma el premio de 6 y lo que sobra suma su premio (8 = 6 + 2; 13 = 6 + 6 + 1). El comprador elige **cocoa o café** (uno solo por canje). Sin DNI ni vale. Meta: **10 canjes por punto al día**. Stock = premios cargados − entregados.

## Poner en marcha el backend
1. script.google.com → Proyecto nuevo "Canje Panetones D'gussto Backend" → pegar `Code.gs`.
2. Ejecutar `setup()` y aceptar permisos. Crea el Sheet, la carpeta de fotos y los accesos (pestaña Equipo, contraseñas aleatorias).
3. Implementar → Nueva implementación → Aplicación web · Ejecutar como: yo · Acceso: cualquier persona.
4. Copiar la URL `/exec` en `config.js` → `API_URL`, subir `sw.js` con un CACHE nuevo y hacer push.
5. En el Sheet: nombres y celulares reales en **Equipo**, `fecha_inicio` y `hora_ingreso` en **Config**, dirección de Villa Las Palmas en **Puntos**. Cargar los premios iniciales de cada punto desde la app (supervisor → Cargar premios).

Cada cambio en `Code.gs`: Implementar → Gestionar implementaciones → editar → Nueva versión (la URL no cambia).
