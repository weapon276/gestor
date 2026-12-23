# 💰 Gestor Financiero PWA

Tu Dashboard de Inversiones y Contabilidad, migrado de Google Sheets / Apps Script a una
**PWA privada para GitHub Pages**: HTML, CSS animado y JavaScript con gráficas Highcharts,
responsive para celular, tablet y computadora, instalable como app.

> **Privacidad:** GitHub Pages solo publica el *código*. Tus movimientos, inversiones, metas
> y deudas se guardan **solo en el navegador de tu dispositivo** (`localStorage`).
> Nada de tus datos se sube a GitHub ni a ningún servidor.

## 📁 Estructura

```
gestor-financiero-pwa/
├── index.html                  Interfaz completa (pestañas, tarjetas, modales)
├── css/estilos.css             Estilos responsive + animaciones + impresión/PDF
├── js/datos.js                 Capa de datos local (reemplaza google.script.run)
├── js/analisis.js              Cálculos: portafolio, tarjeta, bolsas, consejos…
├── js/app.js                   Interfaz: tablas, gráficas, formularios, modales
├── manifest.webmanifest        Manifiesto PWA (start_url y scope ".")
├── sw.js                       Service worker (app shell sin conexión)
├── icons/icon-192.png          Icono PWA 192×192
├── icons/icon-512.png          Icono PWA 512×512 (any + maskable)
├── icons/icon-180.png          Icono iPhone/iPad (apple-touch-icon)
├── exportador-apps-script.gs   Exporta tu Google Sheet a JSON (pegar en Apps Script)
└── README.md                   Este archivo
```

Todo el código lleva **comentarios en español con inicio y fin de cada función/bloque**.

## 🚀 Subirlo a GitHub Pages (paso a paso)

1. En GitHub crea un repositorio nuevo, por ejemplo `gestor-financiero`.
   Puede ser público (Pages gratis) porque **solo contiene código, no tus datos**.
2. Sube **el contenido** de esta carpeta a la raíz del repositorio
   (que `index.html` quede en la raíz, no dentro de otra carpeta):
   - Opción web: *Add file → Upload files* y arrastra todos los archivos y carpetas.
   - Opción git:
     ```bash
     cd gestor-financiero-pwa
     git init
     git add .
     git commit -m "Gestor financiero PWA"
     git branch -M main
     git remote add origin https://github.com/TU-USUARIO/gestor-financiero.git
     git push -u origin main
     ```
3. En el repositorio ve a **Settings → Pages**.
4. En *Build and deployment* elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`. Guarda.
5. Espera 1–2 minutos. Tu app quedará en:
   `https://TU-USUARIO.github.io/gestor-financiero/`
6. Ábrela en tu celular y usa **«Agregar a pantalla de inicio»** (o el botón
   «📲 Instalar app» cuando aparezca) para usarla como PWA.

Todas las rutas son **relativas**, así que funciona en subruta
(`usuario.github.io/repositorio/`) y también en local con un servidor
(`python3 -m http.server`). Abrir `index.html` con doble clic (`file://`)
no es lo recomendado: el service worker y la instalación requieren http/https.

## 📥 Importar tus datos de Google Sheets (sin recapturar)

### Opción A — JSON completo (recomendada)

1. Abre tu proyecto de Apps Script actual (el de `codigo.gs`).
2. Crea un archivo nuevo llamado `exportador` y pega el contenido de
   **`exportador-apps-script.gs`**.
3. Ejecuta la función **`exportarTodoJSON()`** y acepta los permisos.
4. En tu Google Drive aparecerá **`respaldo-gestor-financiero.json`**. Descárgalo.
5. En la PWA toca **«📥 Importar datos»**, sube el JSON, revisa la **vista previa**
   de conteos por hoja y elige:
   - **Fusionar**: conserva lo que ya tienes, deduplica por `id` y
     sobrescribe los registros con el mismo `id`.
   - **Reemplazar**: sustituye **solo las colecciones que trae la
     importación** (un CSV de una hoja solo reemplaza esa hoja);
     las demás quedan intactas.
6. Toca **«✅ Importar ahora»**. Listo: inversiones, transacciones, ventas,
   dividendos, pagos, deudas, amortización, metas y presupuestos quedan cargados.

### Opción B — CSV por hoja

En Google Sheets: **Archivo → Descargar → Valores separados por comas (.csv)**
con la hoja que quieras (Inversiones, Transacciones, Deudas…). Sube el CSV en
«Importar datos»: la app detecta la hoja por sus encabezados originales.
La **vista previa muestra conteos y sumas** (monto de inversiones, ingresos/
gastos, ganancia de ventas, dividendos…) para verificar contra Sheets antes
de aplicar, y avisa si el archivo trae filas duplicadas.

> **Números con coma decimal:** los CSV de Sheets en español traen montos como
> `6182,68`. La app ya los interpreta bien (6182.68), igual que `6,462.89`,
> `$1,234.56` o `15%`. Los tickers de GBM (`SPYL N • MX`, `VTI * • MX`,
> `FCFE 18`…) se normalizan solos a `SPYLN`, `VTI`, `FCFE18` y se clasifican
> en ETF / FIBRA / Acción; DIDI y Nu cuentan como **renta fija**.

### Opción C — Pegar el JSON

Pega el texto JSON directamente en el modal de importación.

## 🔄 Actualización 2026-12-19 — corrección de importación CSV

La primera versión interpretaba mal la **coma decimal** de los CSV de Sheets
(`6182,68` se volvía `618268`) y los totales salían inflados. Ya está corregido,
junto con la clasificación de tickers y las gráficas por clase.

Si ya importaste datos con la versión anterior:

1. Sube el código corregido a tu repo de GitHub (reemplaza los archivos).
2. Abre la app y recarga forzado: **Ctrl+Shift+R**. Si aún ves la versión
   vieja, borra los datos del sitio en el navegador (**con un respaldo JSON
   exportado antes**, porque eso también borra tus datos locales) y vuelve
   a entrar.
3. **Reimporta los mismos CSV** (o el JSON del exportador) eligiendo
   **Fusionar**: sobrescribe por `id` los montos inflados con los correctos,
   sin duplicar registros. Los montos ya guardados no se pueden corregir
   solos porque el decimal se perdió; por eso hay que reimportar.
4. Verifica en la vista previa que las sumas coincidan con tu Google Sheets
   antes de tocar «Importar ahora».

## 🔄 Actualización 2026-12-19 — v7: destino del 20%, fondo DIDI+Nu, despensa y tablas móviles

### 🎯 Destino del apartado en cada nómina (GBM / fondo)

Al registrar una nómina (o tiempo extra, prima dominical o trabajo
independiente) con la distribución 50/30/20 activada, el modal pregunta
**«¿A dónde va el apartado de inversión?»** con tarjetas táctiles:
**📈 GBM largo plazo**, **🛡️ Fondo emergencia DIDI/Nu** o **🔀 Repartido**
(con montos editables que deben sumar el apartado). La app **sugiere
alternar**: si la vez pasada fue GBM, esta quincena sugiere fondo, y al
revés («Sugerencia: la vez pasada fue X, esta quincena toca Y. Tú
decides.»). Es solo una sugerencia: tú eliges en cada nómina y el destino
queda guardado en el historial de distribuciones y en el desglose por año
(columnas «A GBM» y «Al fondo DIDI/Nu»).

### 🏦 PPR opcional (apagado por defecto)

Como hoy **no tienes PPR**, viene apagado: no aparece en el modal de
nómina, ni en Presupuesto, ni en el historial, ni en el desglose. Si algún
día tienes uno, enciende **«Tengo PPR» en Ajustes** y todo reaparece,
incluido el % de PPR. Lo asignado a PPR en registros anteriores no se
borra: la app lo avisa con una nota.

### 🛟 Fondo de emergencia = solo DIDI + Nu

Tu fondo contado es **únicamente tu dinero en DIDI y Nu** registrados en
Inversiones. Tu **GBM va a largo plazo y no cuenta**, y otra renta fija
tampoco. La meta es tu gasto base mensual de referencia por los meses que
elijas (3 por defecto), y el panel explica en **cuántas quincenas** la
completas con tu nómina típica: alternando el 20% (una quincena a GBM y
otra al fondo) o metiéndolo al fondo cada quincena. En Ajustes, el campo
**«Ajuste saldo DIDI+Nu (opcional)»** sirve solo si tu saldo real de
DIDI+Nu ya cambió frente a lo registrado; vacío = contar tus inversiones
DIDI/Nu.

### 🎯 Plan de ahorro desde la nómina

Si tienes una meta activa, el modal de ingreso pregunta **«¿Descontar del
apartado para tu plan de ahorro?»**: eliges la meta y el abono (sugerido
por nómina, editable, con tope = el apartado de esa nómina) y la app te
dice cuánto queda del apartado tras el abono. Al editar la nómina el abono
se actualiza sin duplicarse; si apagas el interruptor o borras el ingreso,
el abono ligado se retira.

### 🛒 Mi despensa (en Presupuesto, y botón ＋ → Mi despensa)

Checklist con tu lista de **49 artículos** (el frijol va una vez con
cantidad 2). La primera vez todo está **sin revisar**: marca **✅ Tengo /
⚠️ Poco / ❌ Falta** en cada artículo (puedes editar cantidad típica,
precio de referencia, duración en días y queda %). El panel **«¿Necesito
gastar $2,000?»** estima tus **días de comida** (o capturas los tuyos y
esos mandan), arma la **lista de compra** (falta completo + poco a la
mitad) y te da el **presupuesto ajustado de esta vez** contra tu
referencia de $2,000: cuánto sobra o falta, y si conviene posponer. Al
**registrar la compra** seleccionas lo comprado, capturas precios nuevos
y el total real del ticket si lo tienes; se crea el gasto de despensa y
los artículos quedan marcados como «tengo». Puedes agregar y quitar
artículos; todo se guarda al momento en tu dispositivo.

### 📱 Tablas móviles y «Cómo se calcula»

En celular (≤768px) las tablas de transacciones, inversiones, ventas,
dividendos, deudas, pagos, distribuciones, desglose anual y posiciones se
ven como **tarjetas etiqueta:valor sin scroll horizontal**, con botones
grandes; en tablet y computadora se ven como tabla normal. Las tarjetas
principales traen un **«ℹ️ Cómo se calcula»** plegable con la explicación
en 1-2 líneas (bolsas, liquidez, desglose por año, tarjeta 22/9,
distribución 50/30/20, plusvalía, meta y despensa).

Caché `gestor-financiero-v7`. Para aplicar: sube el código nuevo a GitHub
y recarga con **Ctrl+Shift+R** (en la app instalada llega el aviso de
nueva versión). **No necesitas reimportar nada**; tus datos guardados se
recalculan solos y tu despensa se siembra sola la primera vez.

## 🔄 Actualización 2026-12-19 — periodo de las bolsas 50/30/20

El panel de **Bolsas** comparaba periodos distintos: el «asignado» salía de
tus distribuciones de nómina registradas, pero el «usado» restaba **todos**
tus gastos históricos, incluso los anteriores a tu primera distribución.
Por eso el saldo podía salir negativo gigante sin que debieras eso.

Ahora el «usado» solo cuenta gastos **desde la fecha de tu primera
distribución registrada** (el panel dice esa fecha), y los gastos anteriores
se muestran en una nota con su monto: no se borran ni se esconden, siguen en
tu historial y en tus totales generales, solo no se restan de bolsas que aún
no existían.

Para aplicar: sube el código nuevo a GitHub y recarga con **Ctrl+Shift+R**.
**No necesitas reimportar nada** para esta corrección; tus datos guardados se
recalculan solos al abrir la app.

## 🔄 Actualización 2026-12-19 — desglose por año, tipos de ingreso y paginación

- **📅 Desglose por año** en Contabilidad: tabla comparativa de todos tus
  años (ingresos por tipo, gastos base/personales, balance, distribuciones
  y disponible del año) con selector de año. Al elegir un año, las bolsas,
  el balance mensual y el flujo muestran ese año; «Todos los años» muestra
  el acumulado. **Nada se borra al cambiar de año**: al entrar 2027 el
  dinero nuevo se desglosa aparte y 2026 queda intacto y consultable.
  El análisis de Reportes y el reporte PDF anual usan el mismo año elegido.
- **Tipos de ingreso separados de la nómina:** 💼 Nómina (salario base),
  ⏰ Tiempo extra, 🌞 Prima dominical y 🛠️ Trabajos independientes, además
  de inversiones, dividendos, ventas y otros. Tu histórico `freelance` se
  reclasifica solo a trabajos independientes. En el modal de ingreso, el
  interruptor **«Distribuir en bolsas 50/30/20»** viene activado para
  nómina, tiempo extra, prima dominical e independientes (puedes apagarlo
  por registro) y apagado para dividendos/ventas/otros (puedes activarlo).
  Cada distribución guarda el tipo real de ingreso y se ve en el historial.
- **Paginación** en las tablas de Ventas, Dividendos, Pagos, Deudas e
  historial de distribuciones (10 por página, más reciente primero), igual
  que Inversiones y Transacciones. Los totales no cambian.

Para aplicar: sube el código nuevo a GitHub y recarga con **Ctrl+Shift+R**.
**No necesitas reimportar nada**; tus datos guardados se reclasifican solos.

## 🔄 Actualización 2026-12-19 — fondo de emergencia sin GBM ni PPR

El fondo de emergencia ya **no cuenta el dinero invertido en GBM**
(ETF/FIBRA/Acción) ni el **PPR apartado**: ese dinero va a largo plazo.
Antes, la liquidez salía del efectivo histórico (ingresos − gastos) y,
como comprar inversión no es un gasto registrado, ese efectivo incluía
implícitamente lo que ya está en GBM, inflando el fondo.

Ahora el panel **Liquidez** muestra el desglose completo: efectivo
histórico, menos deuda de tarjeta, menos GBM excluido (a valor actual,
o a costo si aún no capturas precios), menos PPR apartado, igual a
**fondo de emergencia contado**. Los meses cubiertos, la meta y el
faltante se calculan solo sobre ese fondo contado. Tu renta fija
líquida (**Nu/DIDI/CETES**) sí sigue contando como líquida y no se resta.
El apartado Nu/GBM de las bolsas no se resta aparte, porque el GBM real
ya se resta por posiciones y sería doble resta.

En **Ajustes** puedes capturar tu **«Saldo real en cuentas líquidas
(emergencia)»**: si lo llenas, ese monto manda como fondo contado (con
su fecha de captura); si lo dejas vacío, se usa el estimado desde tu
historial. El botón «Volver al estimado» limpia el campo.

Para aplicar: sube el código nuevo a GitHub y recarga con **Ctrl+Shift+R**.
**No necesitas reimportar nada**; tus datos guardados se recalculan solos.

## 📱 Instalarla como app (PWA) en celular, tablet y computadora

La app es responsive e intuitiva en los tres tamaños:

- **Celular:** navegación inferior fija tipo app (Contabilidad, Inversiones,
  Portafolio, Presupuesto, Ahorro, Reportes, Ajustes), botón flotante **＋**
  de acción rápida (registrar gasto/ingreso, pagar tarjeta, actualizar
  precios GBM), encabezado compacto, modales tipo hoja inferior con los
  botones siempre visibles y objetivos táctiles grandes.
- **Tablet:** pestañas superiores fijas al hacer scroll, botón ＋ flotante,
  tarjetas y gráficas que se acomodan al ancho y al rotar.
- **Computadora:** pestañas superiores fijas (sticky), todo el ancho útil
  con tarjetas en columnas.

**Cómo instalar:**

- **Android (Chrome):** abre tu URL de GitHub Pages y toca el botón
  «📲 Instalar» del encabezado, o menú ⋮ → «Instalar app» / «Agregar a
  pantalla de inicio». Queda con icono propio y atajos a Contabilidad,
  Inversiones y Portafolio (mantén presionado el icono).
- **iPhone/iPad (Safari):** abre la URL, toca Compartir (cuadro con flecha)
  → «Agregar a pantalla de inicio» → Agregar. Se abre a pantalla completa
  como app.
- **Computadora (Chrome/Edge):** abre la URL y toca el icono de instalar
  en la barra de direcciones, o el botón «📲 Instalar» del encabezado.

Sin conexión la app sigue abriendo (tus datos viven en el dispositivo) y
muestra el aviso «📴 Sin conexión». Cuando subas una versión nueva a
GitHub, la app instalada muestra «✨ Hay una nueva versión» con botón
Recargar, sin perder datos.

## 🔄 Actualización 2026-12-19 — PWA intuitiva y responsive

Navegación inferior tipo app en celular sincronizada con las pestañas,
botón flotante ＋ con acciones rápidas, encabezado compacto, sin
desbordamiento horizontal, gráficas que se reajustan al rotar, modales
tipo hoja inferior en móvil, iconos maskable con zona segura, atajos del
manifest, aviso sin conexión y aviso de nueva versión. Caché
`gestor-financiero-v7`.

Para aplicar: sube el código nuevo a GitHub y recarga con **Ctrl+Shift+R**
(en la app instalada llega el aviso de nueva versión). **No necesitas
reimportar nada**; tus datos guardados no se tocan.

## 💾 Respaldos (tu responsabilidad)

Tus datos viven en el navegador. Si cambias de celular, borras datos del
navegador o reinstalas, **sin respaldo se pierde el historial local**.

- Botón **«💾 Respaldo y datos» → Exportar respaldo JSON completo**: descarga
  todo. Guárdalo en tu Drive o donde prefieras. Hazlo seguido (ej. cada quincena).
- También puedes exportar **CSV por tabla**.
- Para restaurar: **Importar datos** con ese JSON (fusionar o reemplazar).
- El mismo modal tiene **borrar todos los datos** con doble confirmación.

## ✨ Qué incluye

- **Contabilidad primero:** categorías detalladas separando despensa/comida,
  creatina y cuidado personal, snacks/gustos, gastos hormiga (tortillas),
  renta, internet, gas, luz bimestral, seguro del carro, transporte/trabajo…
  con subcategoría, método de pago y bolsa 50/30/20.
- **Tarjeta de crédito (corte 22 / pago 9, editable):** periodo en curso,
  cargado del ciclo, monto a pagar del corte anterior, fecha límite, días
  restantes, alertas y liquidación sin doble conteo. Comprar justo después
  del corte financia ~48 días sin intereses si liquidas el total.
- **Nómina con inversión apartada:** distribución editable 50/30/20 para
  nómina, tiempo extra, prima dominical y trabajos independientes, con
  interruptor por registro. En cada nómina eliges el destino del apartado
  (GBM largo plazo, fondo DIDI/Nu o repartido; la app sugiere alternar).
  PPR solo si enciendes «Tengo PPR» en Ajustes. El disponible para gastar
  muestra **solo** base + personales; lo apartado nunca cuenta como
  gastable. Si tienes meta activa, puedes abonar a tu plan de ahorro
  desde el apartado de la misma nómina.
- **Desglose por año:** ingresos por tipo, gastos, balance y bolsas por
  año sin borrar años anteriores; el acumulado sigue disponible.
- **Presupuestos detallados** con tus cifras de referencia editables
  (renta $3,900, despensa $2,000, creatina/cuidado $500, snacks $500,
  hormiga ~$280, seguro $1,100, internet $275, gas $165, luz $125/mes prom.)
  y **plantillas recurrentes** aplicables con un toque.
- **Consejos según tu comportamiento real:** mes actual vs anterior por
  categoría, ritmo de gasto, hormiga acumulado, despensa vs snacks,
  presupuestos rebasados, déficit, tasa de ahorro, tarjeta vs ingreso y liquidez.
- **Metas de ahorro** con monto, fecha/plazo, cuánto apartar por mes y por
  nómina, reparto % base/personal (ej. carro $20,000 en 12 meses), abonos
  y aviso si vas atrasado.
- **Deudas** con seguro del carro anual a la tarjeta ($1,100/mes),
  amortización (pagos reales + proyección), registrar pago, editar y eliminar.
- **Inversiones GBM:** clase ETF / FIBRA / Acción (sugerida por ticker y
  editable), si paga dividendos y cada cuánto, yield editable, costo
  promedio, **«Actualizar precios de hoy»** con captura rápida, plusvalía
  por posición y total, dividendos cobrados y próximos estimados,
  composición por clase y por activo, concentración/diversificación.
- **Liquidez y fondo de emergencia solo DIDI+Nu:** el fondo contado es
  únicamente tu dinero en DIDI y Nu; GBM va a largo plazo y no cuenta.
  Meta = gasto base mensual × meses elegidos, con explicación en
  quincenas de tu nómina típica (alternando el 20% o cada quincena).
  Ajuste saldo DIDI+Nu opcional en Ajustes.
- **Mi despensa:** checklist de 49 artículos (tengo/poco/falta), días de
  comida estimados o manuales, lista de compra y presupuesto ajustado
  contra tu referencia de $2,000 en vez de gastar parejo; registrar la
  compra crea el gasto y actualiza precios y estados.
- **Tablas móviles compactas** sin scroll horizontal y «Cómo se calcula»
  plegable en las tarjetas principales.
- Todo botón y modal funcionando: crear/editar/eliminar en transacciones,
  inversiones, deudas, metas, pagos, ventas y dividendos; filtros, búsqueda,
  paginación, modo privacidad, alertas, confirmaciones y toasts.
- **Reporte PDF** generado en tu dispositivo (vista de impresión →
  «Guardar como PDF»), sin Drive.

## ⚠️ Límites honestos

- **Precios GBM manuales:** no hay una API pública gratuita y confiable de
  precios BMV/GBM sin claves, así que los precios se capturan a mano una vez
  al día con el botón «Actualizar precios de hoy» (tarda menos de un minuto).
  Cada captura guarda fecha/hora y la foto diaria del portafolio.
- **Highcharts por CDN:** necesita internet para dibujar gráficas; sin red la
  app sigue funcionando (datos, cálculos y formularios) y muestra un aviso en
  lugar de la gráfica. Highcharts es gratis para uso personal/no comercial
  según su licencia; si algún día lo usas comercialmente, revisa su licencia.
- **Un dispositivo = una copia:** sin servidor no hay sincronización entre
  celular y computadora. El respaldo JSON es la forma de mover tus datos.

## 🔧 Actualizar la app después

Sube los archivos cambiados al repositorio. Si cambiaste CSS/JS, sube el
número de `VERSION_CACHE` en `sw.js` (ej. `gestor-financiero-v7`) para que
los navegadores tomen la versión nueva sin quedarse con caché vieja.

## 🔄 Actualización 2026-12-19 — v8: adiós al error `addEventListener` de null

Si viste en consola `Uncaught TypeError: Cannot read properties of null
(reading 'addEventListener')`, era una **mezcla de versiones por el caché**:
la página nueva cargaba con un `app.js` viejo (o al revés) y ese código
buscaba botones que ya no existían igual. Corregido en tres frentes:

- El service worker ahora pide **HTML, CSS y JS siempre primero a la red**
  (solo usa el caché sin conexión), así nunca conviven versiones mezcladas
  estando en línea. Caché `gestor-financiero-v8` y referencias `?v=8`.
- Conectar eventos ya es seguro: si un elemento no existe, se avisa en
  consola y la app sigue; ningún botón ausente tumba el arranque.
- El arranque y cada sección se pintan por separado: aunque algo falle,
  la app se muestra y el resto funciona.

**Si aún ves la versión vieja:** sube el código nuevo a GitHub, abre la app
y recarga forzado con **Ctrl+Shift+R** (en celular, cierra la app instalada
y vuelve a abrirla; debe salir el aviso de nueva versión). Como último
recurso, borrar los datos del sitio en el navegador **solo con un respaldo
JSON exportado antes**, porque tus datos viven en ese navegador y se
perderían.

## 🔄 Actualización 2026-12-19 — v9: dividendos y renta fija por fecha de registro

La app ya no muestra como cobrado dinero que aún no cobras:

- **Dividendos cobrados:** solo pagos registrados con fecha entre tu
  compra y hoy. Los de fecha futura quedan **programados** y los
  anteriores a tu compra **no cuentan**; ninguno de los dos suma en
  cobrados ni en rendimiento. Los históricos de posiciones ya cerradas
  cuentan como cobrados y se etiquetan como históricos.
- **Dividendos estimados:** solo para **lo que falta del año**,
  prorrateados por días restantes y frecuencia de pago, con el yield
  que tú capturaste por posición. Etiquetados «estimado, aún no
  cobrado» y fuera del rendimiento.
- **Renta fija devengada:** cada inversión devenga solo desde su fecha
  de registro: `monto × ((1 + tasa/365)^min(días, plazo) − 1)`, menos
  ISR proporcional (0.5%). La ganancia que traía tu hoja de Sheets ya
  no se toma como cobrada; lo que ganarías al vencimiento se muestra
  aparte como proyectado. Sin tasa/plazo no se estima nada.
- El **fondo de emergencia DIDI+Nu** se valúa con esta misma regla, así
  que baja a su valor real devengado y el faltante para tu meta sube en
  consecuencia: no es que hayas perdido dinero, es que antes contaba
  ganancia que todavía no cobrabas.
- Caché `gestor-financiero-v9` y referencias `?v=9`. Para aplicar: sube
  el código nuevo a GitHub y recarga con **Ctrl+Shift+R**, sin
  reimportar tus datos.

## 🔄 Actualización 2026-12-23 — v10: resumen corto y detalle en modales

La PWA ya no es una página infinita por sección. Cada pestaña muestra
solo un resumen corto (KPIs y lo importante) y botones grandes de
acceso con un dato en vivo; el detalle se abre en un modal tipo hoja
(bottom sheet en celular, modal centrado amplio en tablet/computadora),
igual que el checklist de despensa:

- **Contabilidad:** KPIs + ciclo de tarjeta 22/9. Botones: Bolsas
  50/30/20, Liquidez y emergencia, Desglose por año, Consejos,
  Déficit/superávit y gráficas, Transacciones, Presupuestos y
  recurrentes, Deudas e Historial de pagos.
- **Inversiones:** KPIs. Botones: Distribución y rendimiento,
  Mis inversiones, Ventas y Dividendos.
- **Portafolio:** KPIs + Actualizar precios. Botones: Detalle por
  posición, Composición, Evolución y Concentración/detalle por clase.
- **Presupuesto:** última distribución. Botones: Historial de
  distribuciones, Mi despensa (checklist completo en su modal) y
  Consejos de inversión.
- **Plan de Ahorro:** metas activas y avance. Botones: Nueva
  meta/calculadora y Mis metas.
- **Reportes:** alertas críticas si hay. Botones: Generar reporte,
  Alertas, Consejos completo, Desglose por año, Análisis financiero
  completo, Dónde reducir gastos, Análisis avanzado y Supervivencia.
- **Ajustes:** Tarjeta y nómina, Distribución/PPR/emergencia,
  Privacidad y datos e Importar/exportar respaldo. Los dos modales
  de ajustes comparten el mismo formulario y guardado de siempre.

Las hojas se cierran con la X, tocando fuera o con ESC (por capas:
primero el formulario abierto encima, luego la hoja), el fondo no se
desplaza, el foco regresa al botón que la abrió y las gráficas se
redibujan al ancho del modal al abrir. Nada se perdió: son las mismas
tarjetas, ids, cálculos y datos de la v9, solo reorganizados. La
barra inferior, el botón ＋ y sus acciones rápidas se conservan; la
acción rápida de despensa abre directo su modal.

- Caché `gestor-financiero-v10` y referencias `?v=10`. Para aplicar:
  sube el código nuevo a GitHub y recarga con **Ctrl+Shift+R** (en
  celular cierra la app instalada y vuelve a abrirla), sin reimportar
  tus datos.
