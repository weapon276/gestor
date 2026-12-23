/* ============================================================
   INICIO: datos.js — Capa de datos local del Gestor Financiero
   Qué hace: reemplaza por completo a Google Apps Script /
   google.script.run. Todos los datos viven en localStorage del
   navegador del usuario (privados, no se suben a GitHub).
   Incluye: estado versionado, CRUD de todas las colecciones,
   categorías, presupuestos sugeridos, clasificación de tickers,
   importación JSON/CSV, exportación de respaldo y borrado total.
   ============================================================ */
'use strict';

/* ===== INICIO: constantes generales ===== */
var GF_CLAVE = 'gestorFinancieroPWA.v2';
var GF_VERSION_ESQUEMA = 4;
var GF_COLECCIONES = ['inversiones','transacciones','ventas','dividendos','pagos','deudas','amortizacion','metasAhorro','presupuesto','presupuestoDetallado','plantillasRecurrentes','abonosMeta','ajustesBolsa','historialPortafolio','despensa'];
/* ===== FIN: constantes generales ===== */

/* ===== INICIO: categorías de ingreso y gasto =====
   Qué hace: categorías detalladas pedidas por Alan. Cada gasto
   lleva bolsa: 'base' (gastos base 50%), 'personal' (30%) o
   'inversion' (apartado 20%, nunca disponible para gastar). */
var GF_CATEGORIAS_INGRESO = [
  {valor:'salario', etiqueta:'💼 Nómina (salario base)'},
  {valor:'tiempo_extra', etiqueta:'⏰ Tiempo extra'},
  {valor:'prima_dominical', etiqueta:'🌞 Prima dominical'},
  {valor:'trabajo_independiente', etiqueta:'🛠️ Trabajos independientes'},
  {valor:'inversiones', etiqueta:'📈 Ingresos por inversiones'},
  {valor:'dividendos', etiqueta:'💎 Dividendos'},
  {valor:'ventas', etiqueta:'🛒 Ventas'},
  {valor:'otros', etiqueta:'🎯 Otros ingresos'}
];
/* Tipos de ingreso que por defecto se distribuyen en bolsas
   50/30/20 al registrarlos (Alan puede apagarlo por registro).
   Dividendos/ventas/otros/inversiones no distribuyen por
   defecto, pero el interruptor del modal puede activarlo. */
var GF_INGRESOS_DISTRIBUIBLES = ['salario','tiempo_extra','prima_dominical','trabajo_independiente'];
var GF_CATEGORIAS_GASTO = [
  {valor:'renta', etiqueta:'🏠 Renta', bolsa:'base'},
  {valor:'despensa', etiqueta:'🛒 Despensa / Comida', bolsa:'base'},
  {valor:'internet', etiqueta:'🌐 Internet', bolsa:'base'},
  {valor:'gas', etiqueta:'🔥 Gas', bolsa:'base'},
  {valor:'luz', etiqueta:'💡 Luz (bimestral)', bolsa:'base'},
  {valor:'agua', etiqueta:'💧 Agua', bolsa:'base'},
  {valor:'seguro_carro', etiqueta:'🚗 Seguro del carro', bolsa:'base'},
  {valor:'transporte_trabajo', etiqueta:'🚙 Transporte / Trabajo', bolsa:'base'},
  {valor:'salud', etiqueta:'🏥 Salud', bolsa:'base'},
  {valor:'educacion', etiqueta:'📚 Educación', bolsa:'base'},
  {valor:'servicios', etiqueta:'⚡ Servicios', bolsa:'base'},
  {valor:'vivienda', etiqueta:'🏡 Vivienda / Mantenimiento', bolsa:'base'},
  {valor:'alimentacion', etiqueta:'🍽️ Alimentación', bolsa:'base'},
  {valor:'transporte', etiqueta:'🚗 Transporte', bolsa:'base'},
  {valor:'creatina_cuidado', etiqueta:'💪 Creatina y cuidado personal', bolsa:'personal'},
  {valor:'snacks_gustos', etiqueta:'🍫 Snacks y gustos', bolsa:'personal'},
  {valor:'gastos_hormiga', etiqueta:'🐜 Gastos hormiga (tortillas/gustitos)', bolsa:'personal'},
  {valor:'entretenimiento', etiqueta:'🎮 Entretenimiento', bolsa:'personal'},
  {valor:'variables', etiqueta:'🎭 Gastos variables', bolsa:'personal'},
  {valor:'basura', etiqueta:'🗑️ Gastos prescindibles', bolsa:'personal'},
  {valor:'deudas', etiqueta:'💳 Pago de deudas', bolsa:'base'},
  {valor:'inversion', etiqueta:'📈 Inversión (apartado)', bolsa:'inversion'},
  {valor:'otros', etiqueta:'📦 Otros gastos', bolsa:'personal'}
];
var GF_METODOS_PAGO = [
  {valor:'tarjeta_credito', etiqueta:'💳 Tarjeta de crédito'},
  {valor:'debito', etiqueta:'🏦 Tarjeta de débito'},
  {valor:'efectivo', etiqueta:'💵 Efectivo'},
  {valor:'transferencia', etiqueta:'🔁 Transferencia'},
  {valor:'otros', etiqueta:'📋 Otros'}
];
/* ===== FIN: categorías de ingreso y gasto ===== */

/* ===== INICIO: gfNormalizarCategoriaIngreso — tipo de ingreso canónico =====
   Qué hace: convierte variantes históricas o de texto libre a la
   categoría canónica: 'freelance'/'independiente'/'honorarios' ->
   'trabajo_independiente', 'tiempo extra'/'horas extra' ->
   'tiempo_extra', 'dominical' -> 'prima_dominical',
   'nómina'/'sueldo' -> 'salario'. Así el histórico de Sheets se
   reclasifica solo al cargar/importar, sin recapturar. */
function gfNormalizarCategoriaIngreso(valor){
  var v = String(valor || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s\-]+/g, '_');
  var mapa = {
    salario:'salario', nomina:'salario', sueldo:'salario',
    salario_base:'salario',
    tiempo_extra:'tiempo_extra', horas_extra:'tiempo_extra',
    hora_extra:'tiempo_extra', extra:'tiempo_extra',
    prima_dominical:'prima_dominical', dominical:'prima_dominical',
    prima_domingos:'prima_dominical', domingos:'prima_dominical',
    trabajo_independiente:'trabajo_independiente',
    trabajos_independientes:'trabajo_independiente',
    independiente:'trabajo_independiente',
    independientes:'trabajo_independiente',
    freelance:'trabajo_independiente', freelancer:'trabajo_independiente',
    honorarios:'trabajo_independiente',
    inversiones:'inversiones', inversion:'inversiones',
    rendimientos:'inversiones',
    dividendos:'dividendos', dividendo:'dividendos',
    ventas:'ventas', venta:'ventas',
    otros:'otros', otro:'otros', otros_ingresos:'otros'
  };
  return mapa[v] || v || 'otros';
}
/* ===== FIN: gfNormalizarCategoriaIngreso ===== */

/* ===== INICIO: gfDistribuyePorDefecto — interruptor 50/30/20 inicial ===== */
function gfDistribuyePorDefecto(categoria){
  return GF_INGRESOS_DISTRIBUIBLES.indexOf(gfNormalizarCategoriaIngreso(categoria)) >= 0;
}
/* ===== FIN: gfDistribuyePorDefecto ===== */

/* ===== INICIO: presupuestos sugeridos de Alan =====
   Qué hace: cifras reales que Alan declaró, SOLO como límites
   sugeridos editables. No son movimientos ni datos precargados;
   Alan decide activarlos en la pestaña Presupuesto. */
var GF_PRESUPUESTOS_SUGERIDOS = [
  {categoria:'renta', etiqueta:'🏠 Renta', monto:3900, nota:'Mensual'},
  {categoria:'despensa', etiqueta:'🛒 Despensa / Comida', monto:2000, nota:'A veces dura 2 meses'},
  {categoria:'creatina_cuidado', etiqueta:'💪 Creatina y cuidado personal', monto:500, nota:'Creatina, desodorante, etc.'},
  {categoria:'snacks_gustos', etiqueta:'🍫 Snacks y gustos', monto:500, nota:'Separado de la despensa'},
  {categoria:'gastos_hormiga', etiqueta:'🐜 Gastos hormiga', monto:280, nota:'~$70/semana: 1.5 kg tortillas a $28/kg + gustito'},
  {categoria:'seguro_carro', etiqueta:'🚗 Seguro del carro', monto:1100, nota:'Renovación anual a la tarjeta, pago mes con mes'},
  {categoria:'internet', etiqueta:'🌐 Internet', monto:275, nota:'Mensual'},
  {categoria:'gas', etiqueta:'🔥 Gas', monto:165, nota:'Entre $150 y $180 al mes'},
  {categoria:'luz', etiqueta:'💡 Luz', monto:125, nota:'~$250 bimestral = $125/mes promedio'}
];
/* ===== FIN: presupuestos sugeridos de Alan ===== */

/* ===== INICIO: clasificación sugerida de tickers GBM =====
   Qué hace: sugiere clase de activo (ETF/FIBRA/Acción) y si paga
   dividendos. Es editable por posición; no inventa precios. */
var GF_TICKERS = {
  'FMTY14':{clase:'FIBRA',paga:true,frecuencia:'mensual'},
  'FUNO11':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'DANHOS13':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'FSHOP13':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'FIBRAHD15':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'FIHO12':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'FCFE18':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'VESTA':{clase:'FIBRA',paga:true,frecuencia:'trimestral'},
  'SPYLN':{clase:'ETF',paga:false,frecuencia:'no_paga'},
  'VWRA':{clase:'ETF',paga:false,frecuencia:'no_paga'},
  'VTI':{clase:'ETF',paga:true,frecuencia:'trimestral'},
  'WALMEX':{clase:'Acción',paga:true,frecuencia:'anual'},
  'VOLARA':{clase:'Acción',paga:false,frecuencia:'no_paga'},
  'AERO':{clase:'Acción',paga:true,frecuencia:'anual'},
  'TRAXIONA':{clase:'Acción',paga:false,frecuencia:'no_paga'},
  'ECARN':{clase:'Acción',paga:false,frecuencia:'no_paga'},
  'ALSEA':{clase:'Acción',paga:true,frecuencia:'anual'}
};
/* ===== FIN: clasificación sugerida de tickers GBM ===== */

/* ===== INICIO: despensa — plantilla de Alan y normalizador =====
   Qué hace: checklist de despensa editable. La lista que Alan
   compartió trae el frijol duplicado; aquí va UNA sola vez con
   cantidadTipica '2'. OJO conteo: la lista enumerada suma
   $3,561.74 en precios de referencia y contiene 49 artículos
   únicos (no 48 como se estimó al pedirla); se siembran los 49
   para no perder ninguno. precioReferencia es el precio de la
   lista por pieza/presentación (el frijol cuenta una vez en el
   total de referencia aunque su cantidad típica sea '2').
   cantidadTipica es TEXTO tal cual (jalapeño '20', tomate
   verde '10', jitomate '8'…): es la cantidad que Alan suele
   comprar, no un multiplicador del precio de referencia.
   duracionDias inicial por categoría: fresco 5-10, proteína
   15-30, lácteos 15-30, despensa seca 60-90, limpieza/hogar
   60-90, gustos 30. Todo editable por artículo. */
var GF_CATEGORIAS_DESPENSA = ['fresco','proteina','lacteos',
  'despensa_seca','limpieza_hogar','gustos'];
var GF_DURACION_DESPENSA = {fresco:7, proteina:21, lacteos:21,
  despensa_seca:75, limpieza_hogar:75, gustos:30};
var GF_ESTADOS_DESPENSA = ['sin_revisar','tengo','poco','falta'];
/* [nombre, cantidadTipica, precioReferencia, categoria, duracionDias, nota?] */
var GF_DESPENSA_PLANTILLA = [
  ['Chile jalapeño fresco por kilo','20',9.60,'fresco',7],
  ['Cilantro por pieza','1',11.90,'fresco',5],
  ['Cebollitas cambray por manojo','1',18,'fresco',7],
  ['Lechuga romana por pieza','1',24,'fresco',5],
  ['Set de peines Prichos 12 piezas','1',25,'limpieza_hogar',90],
  ['Chile poblano por kilo','2',26.70,'fresco',10],
  ['Refresco Coca Cola 1.25 l','1',27,'gustos',30],
  ['Harina para hot cakes Gamesa 630 g','1',30,'despensa_seca',90],
  ['Leche saborizada Santa Clara vainilla 750 ml','1',30,'lacteos',21],
  ['Leche Santa Clara helado de chocolate 750 ml','1',30,'lacteos',21],
  ['Chiles jalapeños Great Value enteros 780 g','1',37,'despensa_seca',90],
  ['Galletas Gamesa Florentinas fresa 332 g','1',39,'gustos',30],
  ['Aguacate Hass en malla 750 g','1',40,'fresco',7],
  ['Aceite vegetal Cristal 1 l','1',41,'despensa_seca',90],
  ['Catsup Heinz 567 g','1',41,'despensa_seca',90],
  ['Tortillas de harina Tía Rosa 765 g','1',42,'despensa_seca',60],
  ['Frijol peruano Great Value 900 g','2',42,'despensa_seca',90,
    'En la lista de Alan venía duplicado; aquí va una vez con cantidad 2. Precio por pieza.'],
  ['Cebolla blanca en malla 1 kg','1',42,'fresco',10],
  ['Leche condensada La Lechera 670 g','1',50,'despensa_seca',90],
  ['Tomate verde sin cáscara por kilo','10',52.50,'fresco',7],
  ['Jarabe Great Value maple 690 g','1',53,'despensa_seca',90],
  ['Azúcar morena Zulka 2 kg','1',55,'despensa_seca',90],
  ['Pan Bimbo blanco 620 g','1',58,'despensa_seca',60],
  ['Jitomate saladet por kilo','8',61.84,'fresco',7],
  ['Queso cheddar Great Value 300 g','1',62,'lacteos',30],
  ['Queso monterrey jack Great Value 300 g','1',62,'lacteos',30],
  ['Trozos de piña Great Value 800 g','1',63,'despensa_seca',90],
  ['Sustituto de crema Great Value vainilla 400 g','1',63,'lacteos',21],
  ['Mantequilla Gloria sin sal 225 g','1',65,'lacteos',30],
  ['Pan dulce Bimbo Bimbolunch 6 paquetes','1',65,'gustos',30],
  ['Chorizo para asar Corona 300 g','1',65,'proteina',21],
  ['Salchicha para asar Kir 800 g','1',69,'proteina',21],
  ['Jamón de pavo FUD virginia 450 g','1',76,'proteina',15],
  ['Queso manchego Great Value 400 g','1',76,'lacteos',30],
  ['Galletas Emperador chocolate 303 g','2',78,'gustos',30],
  ['Yoghurt Yoplait griego natural 750 g','1',78,'lacteos',21],
  ['Pollo entero en piezas (2 a 2.3 kg)','1',98.60,'proteina',15],
  ['Masa de hojaldre por kilo','2',99,'fresco',7],
  ['Salchicha de pavo San Rafael 1 kg','1',106,'proteina',21],
  ['Sustituto de crema Great Value 950 g','1',110,'lacteos',21],
  ['Carne para hamburguesa Sukarne 8 piezas','1',116,'proteina',15],
  ['Milanesa de pechuga Freskecito 6 piezas','1',119,'proteina',15],
  ['Helado Aurrera napolitano 3.89 l','1',130,'gustos',30],
  ['Chuleta de cerdo ahumada por kilo','2',132,'proteina',21],
  ['Papel higiénico Cottonelle 16 rollos','1',135,'limpieza_hogar',90],
  ['Café soluble Great Value colombiano 200 g','1',161,'despensa_seca',90],
  ['Leche Santa Clara deslactosada caja con 6','1',173,'lacteos',30],
  ['Chambarete de res por kg','2',176,'proteina',15],
  ['Costilla de cerdo entera por kg','2',297.60,'proteina',21]
];

/* --- INICIO: gfSlugDespensa — id estable desde el nombre --- */
function gfSlugDespensa(nombre){
  var slug = String(nombre || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return 'despensa-' + (slug || 'articulo');
}
/* --- FIN: gfSlugDespensa --- */

/* --- INICIO: gfNormalizarDespensaItem — forma única del artículo ---
   Campos: id (slug estable), nombre, cantidadTipica (texto),
   precioReferencia, categoria, duracionDias, estado
   ('sin_revisar'|'tengo'|'poco'|'falta'), quedaPct (null o
   0-100), ultimoPrecio (null o monto), ultimaCompraFecha
   (null o YYYY-MM-DD), historialPrecios [{fecha,precio}]
   acotado a los últimos 24, nota. */
function gfNormalizarDespensaItem(r){
  r = r || {};
  var nombre = String(r.nombre || r.name || '').trim() || 'Artículo';
  var categoria = GF_CATEGORIAS_DESPENSA.indexOf(r.categoria) >= 0
    ? r.categoria : 'despensa_seca';
  var duracion = gfNum(r.duracionDias);
  var queda = (r.quedaPct === null || r.quedaPct === undefined || r.quedaPct === '')
    ? null : Math.max(0, Math.min(100, gfNum(r.quedaPct)));
  var ultimoPrecio = (r.ultimoPrecio === null || r.ultimoPrecio === undefined ||
      r.ultimoPrecio === '')
    ? null : Math.max(0, gfNum(r.ultimoPrecio));
  var historial = (Array.isArray(r.historialPrecios) ? r.historialPrecios : [])
    .map(function(h){
      h = h || {};
      return {fecha: gfFecha(h.fecha), precio: Math.max(0, gfNum(h.precio))};
    })
    .filter(function(h){ return h.fecha; })
    .slice(-24);
  var cantidad = (r.cantidadTipica !== undefined && r.cantidadTipica !== null &&
      r.cantidadTipica !== '')
    ? String(r.cantidadTipica)
    : (r.cantidad !== undefined && r.cantidad !== null && r.cantidad !== ''
      ? String(r.cantidad) : '1');
  return {
    id: r.id ? String(r.id) : gfSlugDespensa(nombre),
    nombre: nombre,
    cantidadTipica: cantidad,
    precioReferencia: Math.max(0, gfNum(r.precioReferencia)),
    categoria: categoria,
    duracionDias: duracion > 0 ? duracion : GF_DURACION_DESPENSA[categoria],
    estado: GF_ESTADOS_DESPENSA.indexOf(r.estado) >= 0 ? r.estado : 'sin_revisar',
    quedaPct: queda,
    ultimoPrecio: ultimoPrecio,
    ultimaCompraFecha: r.ultimaCompraFecha ? (gfFecha(r.ultimaCompraFecha) || null) : null,
    historialPrecios: historial,
    nota: r.nota || ''
  };
}
/* --- FIN: gfNormalizarDespensaItem --- */

/* --- INICIO: gfPlantillaDespensa — copia fresca de la plantilla ---
   Cada llamada devuelve objetos nuevos (editar la despensa de
   Alan nunca muta la plantilla). Estado inicial 'sin_revisar'. */
function gfPlantillaDespensa(){
  return GF_DESPENSA_PLANTILLA.map(function(fila){
    return gfNormalizarDespensaItem({
      nombre: fila[0], cantidadTipica: fila[1],
      precioReferencia: fila[2], categoria: fila[3],
      duracionDias: fila[4], nota: fila[5] || '',
      estado: 'sin_revisar', quedaPct: null,
      ultimoPrecio: null, ultimaCompraFecha: null,
      historialPrecios: []
    });
  });
}
/* --- FIN: gfPlantillaDespensa --- */
/* ===== FIN: despensa — plantilla de Alan y normalizador ===== */

/* ===== INICIO: gfEstadoVacio — estado inicial sin datos falsos ===== */
function gfEstadoVacio(){
  return {
    version: GF_VERSION_ESQUEMA,
    inversiones:[], transacciones:[], ventas:[], dividendos:[],
    pagos:[], deudas:[], amortizacion:[], metasAhorro:[],
    presupuesto:[], presupuestoDetallado:[],
    plantillasRecurrentes:[], abonosMeta:[], ajustesBolsa:[],
    historialPortafolio:[],
    /* Despensa: estado nuevo nace con la plantilla editable de
       Alan ya sembrada (ver gfPlantillaDespensa). */
    despensa: gfPlantillaDespensa(),
    precios:{},
    config:{
      corteDia:22, pagoDia:9,
      /* PPR OPCIONAL (v7): Alan actualmente NO tiene PPR.
         tienePPR=false manda en la UI: no se ofrece ni se
         reparte PPR aunque una config vieja conserve ppr:10.
         El ppr histórico de distribuciones pasadas NO se borra.
         distribucion por defecto ya no reparte 10/10: ppr:0 y
         nuGbm:20 quedan solo como compatibilidad de campos
         viejos; el destino real del 20% se elige por nómina
         (destinoInversion en cada distribución). */
      tienePPR:false,
      distribucion:{base:50, personal:30, inversion:20, ppr:0, nuGbm:20},
      /* Despensa (v7): referencia editable y días de comida
         manuales opcionales (null = usar el cálculo). */
      presupuestoDespensa:2000,
      diasComidaManual:null,
      /* true una vez sembrada la plantilla: si Alan borra
         artículos NO deben resucitar en cada carga. */
      despensaSembrada:true,
      frecuenciaNomina:'quincenal',
      mesesEmergencia:3,
      /* Ajuste manual opcional del fondo DIDI+Nu (v7: la UI lo
         reetiqueta así). null = contar las inversiones DIDI/Nu
         reales. Si Alan captura un monto (incluido $0), ese
         monto manda como fondo contado y se guarda la fecha. */
      saldoLiquidoReal:null,
      saldoLiquidoRealFecha:null,
      presupuestos:{},
      privacidad:false,
      ultimaActualizacionPrecios:null
    }
  };
}
/* ===== FIN: gfEstadoVacio ===== */

/* ===== INICIO: gfId — identificador único local ===== */
function gfId(){
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,10);
}
/* ===== FIN: gfId ===== */

/* ===== INICIO: gfHoy — fecha local de hoy en formato YYYY-MM-DD ===== */
function gfHoy(){
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
/* ===== FIN: gfHoy ===== */

/* ===== INICIO: gfNum — convierte cualquier valor a número seguro =====
   Qué hace: interpreta números en formato de Google Sheets es-MX
   (coma decimal: "6182,68" = 6182.68, "0,3052" = 0.3052) y en
   formato en-US (coma de miles: "6,462.89"), además de "$1,234.56",
   "15%", "-0,06" y "(1.234,56)" como negativo contable.
   Regla: si hay coma y punto, el último separador es el decimal;
   si solo hay comas, una sola coma es decimal (formato de Alan) y
   varias comas en grupos de 3 son miles ("1,234,567").
   Los inputs type=number entregan "1234.56" y pasan intactos.
   Corrección 2026-12-19: antes se borraba la coma y "6182,68"
   se convertía en 618268, inflando los totales importados. */
function gfNum(v){
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (v === null || v === undefined) return 0;
  var s = String(v).trim();
  if (s === '') return 0;
  var negativo = false;
  if (/^\(.*\)$/.test(s)){ negativo = true; s = s.slice(1, -1).trim(); }
  s = s.replace(/[$%\s]/g, '').replace(/MXN$/i, '');
  if (s.charAt(0) === '-'){ negativo = true; s = s.slice(1); }
  else if (s.charAt(0) === '+'){ s = s.slice(1); }
  if (s === '' || !/^[0-9.,]+$/.test(s)) return 0;
  var hayComa = s.indexOf(',') >= 0, hayPunto = s.indexOf('.') >= 0;
  if (hayComa && hayPunto){
    /* El último separador que aparece es el decimal. */
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (hayComa){
    var partes = s.split(',');
    var esMiles = partes.length > 2 && partes.slice(1).every(function(p){ return p.length === 3; });
    s = esMiles ? partes.join('') : s.replace(',', '.');
  } else if (hayPunto){
    var partesP = s.split('.');
    if (partesP.length > 2){
      /* "1.234.567" = miles; "1.234.567,89" ya cayó en el caso mixto. */
      var ultimo = partesP[partesP.length - 1];
      s = ultimo.length === 3 ? partesP.join('')
        : partesP.slice(0, -1).join('') + '.' + ultimo;
    }
  }
  var n = parseFloat(s);
  if (!isFinite(n)) return 0;
  return negativo ? -n : n;
}
/* ===== FIN: gfNum ===== */

/* ===== INICIO: gfFecha — normaliza fechas a YYYY-MM-DD ===== */
function gfFecha(v){
  if (!v) return '';
  var s = String(v).trim();
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1]+'-'+m[2]+'-'+m[3];
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return m[3]+'-'+String(m[2]).padStart(2,'0')+'-'+String(m[1]).padStart(2,'0');
  var d = new Date(s);
  if (!isNaN(d)) return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  return '';
}
/* ===== FIN: gfFecha ===== */

/* ===== INICIO: objeto DB — cargar, guardar y migrar el estado ===== */
var DB = {
  estado: gfEstadoVacio(),

  /* --- INICIO: DB.cargar — lee localStorage y migra versiones --- */
  cargar: function(){
    try{
      var crudo = localStorage.getItem(GF_CLAVE);
      if (!crudo){ this.estado = gfEstadoVacio(); this.guardar(); return this.estado; }
      var datos = JSON.parse(crudo);
      this.estado = gfMigrarEstado(datos);
    }catch(e){
      console.error('Error al cargar datos locales:', e);
      this.estado = gfEstadoVacio();
    }
    return this.estado;
  },
  /* --- FIN: DB.cargar --- */

  /* --- INICIO: DB.guardar — persiste el estado completo --- */
  guardar: function(){
    try{ localStorage.setItem(GF_CLAVE, JSON.stringify(this.estado)); return true; }
    catch(e){ console.error('No se pudo guardar en localStorage:', e); return false; }
  },
  /* --- FIN: DB.guardar --- */

  /* --- INICIO: DB.lista — devuelve una colección --- */
  lista: function(coleccion){ return this.estado[coleccion] || []; },
  /* --- FIN: DB.lista --- */

  /* --- INICIO: DB.buscar — busca un registro por id --- */
  buscar: function(coleccion, id){
    return this.lista(coleccion).find(function(r){ return String(r.id) === String(id); }) || null;
  },
  /* --- FIN: DB.buscar --- */

  /* --- INICIO: DB.guardarRegistro — crea o actualiza por id --- */
  guardarRegistro: function(coleccion, registro){
    if (!registro.id) registro.id = gfId();
    var lista = this.estado[coleccion];
    var i = lista.findIndex(function(r){ return String(r.id) === String(registro.id); });
    if (i >= 0) lista[i] = Object.assign({}, lista[i], registro);
    else lista.push(registro);
    this.guardar();
    return registro.id;
  },
  /* --- FIN: DB.guardarRegistro --- */

  /* --- INICIO: DB.eliminar — borra un registro por id --- */
  eliminar: function(coleccion, id){
    var antes = this.estado[coleccion].length;
    this.estado[coleccion] = this.estado[coleccion].filter(function(r){ return String(r.id) !== String(id); });
    this.guardar();
    return this.estado[coleccion].length < antes;
  },
  /* --- FIN: DB.eliminar --- */

  /* --- INICIO: DB.borrarTodo — elimina todos los datos locales --- */
  borrarTodo: function(){
    this.estado = gfEstadoVacio();
    this.guardar();
  }
  /* --- FIN: DB.borrarTodo --- */
};
/* ===== FIN: objeto DB ===== */

/* ===== INICIO: gfMigrarEstado — completa campos faltantes sin perder datos ===== */
function gfMigrarEstado(datos){
  var base = gfEstadoVacio();
  if (!datos || typeof datos !== 'object') return base;
  GF_COLECCIONES.forEach(function(c){
    if (Array.isArray(datos[c])) base[c] = datos[c];
  });
  if (datos.precios && typeof datos.precios === 'object') base.precios = datos.precios;
  /* Banderas crudas ANTES de fusionar config: el estado vacío ya
     trae tienePPR=false/despensaSembrada=true y no deben tapar
     lo que (no) traigan los datos viejos. */
  var tienePPRRaw = !!(datos.config &&
    (datos.config.tienePPR === true || datos.config.tienePPR === 'true'));
  var despensaSembradaRaw = !!(datos.config &&
    (datos.config.despensaSembrada === true ||
     datos.config.despensaSembrada === 'true'));
  if (datos.config && typeof datos.config === 'object'){
    base.config = Object.assign(base.config, datos.config);
    /* Config vieja con ppr:10/nuGbm:10 se CONSERVA en datos
       (no se reescribe el historial), pero tienePPR=false
       manda en la UI. Solo un config nuevo sin esos campos
       recibe el defecto ppr:0/nuGbm:20. */
    base.config.distribucion = Object.assign(
      {base:50,personal:30,inversion:20,ppr:0,nuGbm:20},
      datos.config.distribucion || {});
    if (!base.config.presupuestos) base.config.presupuestos = {};
    /* Migración segura PPR opcional: sin campo => false; solo
       true si viene true/'true' explícito. */
    base.config.tienePPR = tienePPRRaw;
    /* Despensa: referencia y días manuales con valores sanos. */
    var presDesp = base.config.presupuestoDespensa;
    base.config.presupuestoDespensa =
      (presDesp !== null && presDesp !== undefined && presDesp !== '' &&
       isFinite(Number(presDesp)) && Number(presDesp) >= 0)
        ? Number(presDesp) : 2000;
    var diasMan = base.config.diasComidaManual;
    base.config.diasComidaManual =
      (diasMan !== null && diasMan !== undefined && diasMan !== '' &&
       isFinite(Number(diasMan)) && Number(diasMan) > 0)
        ? Number(diasMan) : null;
    /* Migración segura del saldo líquido real: datos viejos sin
       el campo quedan en null (estimado). Solo se conserva un
       monto numérico >= 0; cualquier otro valor vuelve a null
       para no inflar ni romper el fondo de emergencia. */
    var saldoReal = base.config.saldoLiquidoReal;
    if (saldoReal === null || saldoReal === undefined || saldoReal === '' ||
        !isFinite(Number(saldoReal)) || Number(saldoReal) < 0){
      base.config.saldoLiquidoReal = null;
      base.config.saldoLiquidoRealFecha = null;
    } else {
      base.config.saldoLiquidoReal = Number(saldoReal);
      base.config.saldoLiquidoRealFecha =
        gfFecha(base.config.saldoLiquidoRealFecha) || null;
    }
  }
  /* Migración a v3: los datos importados con la versión anterior
     traían tickers sin normalizar ("SPYL N • MX") y clase Acción
     para todo; se reclasifican una sola vez. OJO: los montos ya
     guardados inflados por la coma decimal NO se pueden corregir
     aquí (el decimal se perdió); se arreglan reimportando los CSV
     con "Fusionar", que sobrescribe por id. */
  var reclasificar = !(gfNum(datos.version) >= 3);
  base.version = GF_VERSION_ESQUEMA;
  base.inversiones = base.inversiones.map(function(r){
    return gfNormalizarInversion(r, {forzarClasificacion: reclasificar});
  });
  var preciosNorm = {};
  Object.keys(base.precios).forEach(function(k){
    preciosNorm[gfNormalizarTicker(k) || k] = base.precios[k];
  });
  base.precios = preciosNorm;
  base.presupuesto = base.presupuesto.map(gfNormalizarPresupuesto);
  base.transacciones = base.transacciones.map(gfNormalizarTransaccion);
  /* Migración a v4: 'freelance' histórico ya quedó como
     'trabajo_independiente' en gfNormalizarTransaccion. Para
     ingresos viejos sin marca de distribución, el interruptor
     refleja si ya tienen una distribución ligada por
     transactionId; así editar una nómina histórica importada
     (cuya distribución de Sheets no trae liga) no crea una
     distribución duplicada. Los registros nuevos guardan su
     marca explícita desde el modal. */
  var conDistribucion = {};
  base.presupuesto.forEach(function(b){
    if (b.transactionId) conDistribucion[String(b.transactionId)] = true;
  });
  base.transacciones.forEach(function(t){
    if (t.type === 'income' && (t.distribuyeBolsas === null || t.distribuyeBolsas === undefined)){
      t.distribuyeBolsas = !!conDistribucion[String(t.id)];
    }
  });
  base.deudas = base.deudas.map(gfNormalizarDeuda);
  base.metasAhorro = base.metasAhorro.map(gfNormalizarMeta);
  base.abonosMeta = (base.abonosMeta || []).map(gfNormalizarAbonoMeta);
  /* --- INICIO: siembra única de la plantilla de despensa ---
     Solo se siembra si NUNCA se sembró (sin bandera) y la
     colección viene ausente/vacía (estado viejo). Si Alan ya
     borró artículos, despensaSembrada=true impide que
     resuciten. Si ya hay artículos, la bandera queda true. */
  base.despensa = (base.despensa || []).map(gfNormalizarDespensaItem);
  if (!despensaSembradaRaw && base.despensa.length === 0){
    base.despensa = gfPlantillaDespensa();
  }
  base.config.despensaSembrada = true;
  /* --- FIN: siembra única de la plantilla de despensa --- */
  return base;
}
/* ===== FIN: gfMigrarEstado ===== */

/* ===== INICIO: gfBolsaDeCategoria — bolsa 50/30/20 de una categoría ===== */
function gfBolsaDeCategoria(categoria){
  var c = GF_CATEGORIAS_GASTO.find(function(x){ return x.valor === categoria; });
  return c ? c.bolsa : 'personal';
}
/* ===== FIN: gfBolsaDeCategoria ===== */

/* ===== INICIO: gfNormalizarTicker — limpia el formato GBM/Sheets =====
   Qué hace: "SPYL N • MX" -> "SPYLN", "VTI * • MX" -> "VTI",
   "FCFE 18" -> "FCFE18", "ECAR N • MX" -> "ECARN",
   "TRAXION A " -> "TRAXIONA", "ALSEA *" -> "ALSEA".
   Quita espacios, asteriscos y sufijos de mercado (• MX, • M). */
function gfNormalizarTicker(ticker){
  var t = String(ticker || '').trim().toUpperCase();
  t = t.replace(/[•·]/g, ' ');
  t = t.replace(/\*+/g, ' ');
  var partes = t.split(/\s+/).filter(function(p){ return p && p !== 'MX' && p !== 'M'; });
  return partes.join('');
}
/* ===== FIN: gfNormalizarTicker ===== */

/* ===== INICIO: gfClasificarTicker — clase/dividendo sugerido por ticker ===== */
function gfClasificarTicker(ticker){
  var t = gfNormalizarTicker(ticker);
  if (GF_TICKERS[t]) return Object.assign({}, GF_TICKERS[t]);
  return {clase:'Acción', paga:false, frecuencia:'no_paga'};
}
/* ===== FIN: gfClasificarTicker ===== */

/* ===== INICIO: gfNormalizarInversion — forma única de una inversión ===== */
function gfNormalizarInversion(r, opciones){
  r = r || {};
  var forzar = !!(opciones && opciones.forzarClasificacion === true);
  var ticker = gfNormalizarTicker(r.stockName);
  var sugerido = gfClasificarTicker(ticker);
  var conocido = !!GF_TICKERS[ticker];
  var esGBM = (r.type === 'gbm') || !!ticker;
  return {
    id: r.id ? String(r.id) : gfId(),
    date: gfFecha(r.date) || gfHoy(),
    type: r.type || (esGBM ? 'gbm' : 'cetes'),
    platform: r.platform || '',
    amount: gfNum(r.amount),
    term: gfNum(r.term),
    rate: gfNum(r.rate),
    earnings: gfNum(r.earnings),
    isr: gfNum(r.isr),
    stockName: ticker,
    stockPrice: gfNum(r.stockPrice),
    quantity: gfNum(r.quantity),
    commissionRate: gfNum(r.commissionRate),
    commission: gfNum(r.commission),
    status: r.status || 'active',
    saleDate: r.saleDate ? gfFecha(r.saleDate) : null,
    salePrice: gfNum(r.salePrice),
    assetClass: (forzar && conocido) ? sugerido.clase
      : (r.assetClass || (esGBM ? sugerido.clase : 'Fija')),
    paysDividend: (forzar && conocido) ? sugerido.paga
      : (r.paysDividend === true || r.paysDividend === 'true') ? true
      : (r.paysDividend === false || r.paysDividend === 'false') ? false
      : (esGBM ? sugerido.paga : false),
    dividendFrequency: (forzar && conocido) ? sugerido.frecuencia
      : (r.dividendFrequency || (esGBM ? sugerido.frecuencia : 'no_paga')),
    yieldPct: gfNum(r.yieldPct),
    currentPrice: gfNum(r.currentPrice),
    priceUpdatedAt: r.priceUpdatedAt || null
  };
}
/* ===== FIN: gfNormalizarInversion ===== */

/* ===== INICIO: gfNormalizarTransaccion — forma única de ingreso/gasto ===== */
function gfNormalizarTransaccion(r){
  r = r || {};
  var tipo = r.type === 'income' ? 'income' : 'expense';
  var categoria = tipo === 'income'
    ? gfNormalizarCategoriaIngreso(r.category || 'otros')
    : (r.category || 'otros');
  var distribuye = (r.distribuyeBolsas === true || r.distribuyeBolsas === 'true') ? true
    : (r.distribuyeBolsas === false || r.distribuyeBolsas === 'false') ? false
    : null;
  return {
    id: r.id ? String(r.id) : gfId(),
    date: gfFecha(r.date) || gfHoy(),
    type: tipo,
    category: categoria,
    subcategory: r.subcategory || '',
    description: r.description || '',
    amount: Math.abs(gfNum(r.amount)),
    paymentMethod: r.paymentMethod || '',
    bolsa: r.bolsa || (tipo === 'expense' ? gfBolsaDeCategoria(categoria) : ''),
    cardCycle: r.cardCycle || '',
    recurrenteId: r.recurrenteId || '',
    distribuyeBolsas: tipo === 'income' ? distribuye : null,
    esLiquidacionTarjeta: !!r.esLiquidacionTarjeta
  };
}
/* ===== FIN: gfNormalizarTransaccion ===== */

/* ===== INICIO: gfNormalizarDeuda — forma única de una deuda/compromiso ===== */
function gfNormalizarDeuda(r){
  r = r || {};
  var original = gfNum(r.originalAmount);
  return {
    id: r.id ? String(r.id) : gfId(),
    registrationDate: gfFecha(r.registrationDate) || gfHoy(),
    debtType: r.debtType || 'otros',
    description: r.description || '',
    originalAmount: original,
    termMonths: gfNum(r.termMonths),
    interestRate: gfNum(r.interestRate),
    monthlyPayment: gfNum(r.monthlyPayment),
    currentBalance: (r.currentBalance === undefined || r.currentBalance === null || r.currentBalance === '')
      ? original : gfNum(r.currentBalance),
    status: r.status || 'active',
    dueDate: r.dueDate ? gfFecha(r.dueDate) : '',
    paymentDay: gfNum(r.paymentDay) || null,
    cargadaATarjeta: !!r.cargadaATarjeta,
    esSeguroCarro: !!r.esSeguroCarro
  };
}
/* ===== FIN: gfNormalizarDeuda ===== */

/* ===== INICIO: gfNormalizarMeta — forma única de una meta de ahorro ===== */
function gfNormalizarMeta(r){
  r = r || {};
  var anios = gfNum(r.targetYears);
  return {
    id: r.id ? String(r.id) : gfId(),
    name: r.name || 'Meta de ahorro',
    targetAmount: gfNum(r.targetAmount),
    targetYears: anios,
    targetDate: r.targetDate ? gfFecha(r.targetDate) : '',
    monthlySavings: gfNum(r.monthlySavings),
    createdAt: r.createdAt ? gfFecha(r.createdAt) : gfHoy(),
    monthsNeeded: gfNum(r.monthsNeeded) || (anios ? anios * 12 : 0),
    feasible: r.feasible === true || r.feasible === 'true',
    tipo: r.tipo || 'general',
    pctBase: (r.pctBase === undefined || r.pctBase === null) ? 50 : gfNum(r.pctBase),
    pctPersonal: (r.pctPersonal === undefined || r.pctPersonal === null) ? 50 : gfNum(r.pctPersonal),
    savedAmount: gfNum(r.savedAmount)
  };
}
/* ===== FIN: gfNormalizarMeta ===== */

/* ===== INICIO: normalizadores del resto de colecciones ===== */
function gfNormalizarVenta(r){ r=r||{}; return {id:r.id?String(r.id):gfId(), investmentId:String(r.investmentId||''), saleDate:gfFecha(r.saleDate)||gfHoy(), salePrice:gfNum(r.salePrice), quantitySold:gfNum(r.quantitySold), profitLoss:gfNum(r.profitLoss), profitPercentage:gfNum(r.profitPercentage), saleCommission:gfNum(r.saleCommission)}; }
function gfNormalizarDividendo(r){ r=r||{}; return {id:r.id?String(r.id):gfId(), investmentId:String(r.investmentId||''), dividendDate:gfFecha(r.dividendDate)||gfHoy(), dividendAmount:gfNum(r.dividendAmount), yieldPercentage:gfNum(r.yieldPercentage), frequency:r.frequency||''}; }
function gfNormalizarPago(r){ r=r||{}; return {id:r.id?String(r.id):gfId(), date:gfFecha(r.date)||gfHoy(), paymentType:r.paymentType||'otros', description:r.description||'', amount:Math.abs(gfNum(r.amount)), paymentMethod:r.paymentMethod||'', kind:r.kind||'', cardCycle:r.cardCycle||'', debtId:r.debtId?String(r.debtId):''}; }
function gfNormalizarAmortizacion(r){ r=r||{}; return {id:r.id?String(r.id):gfId(), debtId:String(r.debtId||''), paymentNumber:gfNum(r.paymentNumber), paymentDate:gfFecha(r.paymentDate)||gfHoy(), previousBalance:gfNum(r.previousBalance), paymentMade:gfNum(r.paymentMade), interestPaid:gfNum(r.interestPaid), principalPaid:gfNum(r.principalPaid), remainingBalance:gfNum(r.remainingBalance)}; }
/* ===== INICIO: gfNormalizarPresupuesto — distribución con destino del 20% =====
   Qué hace: forma única de una distribución de nómina (bolsas).
   Campos viejos (compatibilidad, no se pierden): id, date, type,
   amount, essentials, personal, investment, ppr, nuGbm,
   transactionId.
   Campos nuevos v7 — destino del apartado de inversión (20%):
   - destinoInversion: 'gbm' | 'fondo_emergencia' | 'ppr' |
     'repartido' | '' ('' = histórico sin destino conocido; NO
     se inventa un destino para registros viejos).
   - montoGBM, montoFondoEmergencia, montoPPR: cuánto del
     apartado fue a cada destino en esa nómina.
   Reglas de compatibilidad:
   - Si vienen montos nuevos, los campos viejos se derivan:
     ppr = montoPPR y nuGbm = montoGBM + montoFondoEmergencia
     (nuGbm histórico agrupaba Nu+GBM; el fondo va a DIDI/Nu).
   - Si solo viene destinoInversion sin montos, se deriva del
     campo viejo que corresponda (gbm/fondo_emergencia toman
     nuGbm; ppr toma ppr). Excepción honesta para no perder
     dinero en papel: destino 'repartido'/'ppr' sin montos
     nuevos conserva nuGbm viejo tal cual (no se conoce el
     reparto), así montoGBM+montoFondoEmergencia puede no
     igualar nuGbm solo en ese caso parcial.
   - Si solo vienen ppr/nuGbm viejos (CSV de Sheets, datos
     históricos): destinoInversion='', montoPPR=ppr y
     montoGBM=montoFondoEmergencia=0, porque no se sabe si el
     nuGbm histórico fue a GBM o a Nu/DIDI. */
var GF_DESTINOS_INVERSION = ['gbm','fondo_emergencia','ppr','repartido'];
function gfNormalizarPresupuesto(r){
  r = r || {};
  var destino = GF_DESTINOS_INVERSION.indexOf(r.destinoInversion) >= 0
    ? r.destinoInversion : '';
  function presente(v){ return v !== undefined && v !== null && v !== ''; }
  var hayMontos = presente(r.montoGBM) || presente(r.montoFondoEmergencia) ||
    presente(r.montoPPR);
  var pprViejo = gfNum(r.ppr), nuGbmViejo = gfNum(r.nuGbm);
  var montoGBM = 0, montoFondoEmergencia = 0, montoPPR = 0;
  var ppr = pprViejo, nuGbm = nuGbmViejo;
  if (hayMontos){
    montoGBM = presente(r.montoGBM) ? gfNum(r.montoGBM) : 0;
    montoFondoEmergencia = presente(r.montoFondoEmergencia)
      ? gfNum(r.montoFondoEmergencia) : 0;
    montoPPR = presente(r.montoPPR) ? gfNum(r.montoPPR) : pprViejo;
    ppr = montoPPR;
    nuGbm = montoGBM + montoFondoEmergencia;
  } else if (destino){
    montoPPR = pprViejo;
    if (destino === 'gbm') montoGBM = nuGbmViejo;
    else if (destino === 'fondo_emergencia') montoFondoEmergencia = nuGbmViejo;
    if (destino === 'gbm' || destino === 'fondo_emergencia'){
      nuGbm = montoGBM + montoFondoEmergencia;
    }
    /* 'repartido'/'ppr' sin montos: nuGbm viejo se conserva. */
  } else {
    montoPPR = pprViejo;
  }
  return {
    id: r.id ? String(r.id) : gfId(),
    date: gfFecha(r.date) || gfHoy(),
    type: gfNormalizarCategoriaIngreso(r.type || 'salario'),
    amount: gfNum(r.amount),
    essentials: gfNum(r.essentials),
    personal: gfNum(r.personal),
    investment: gfNum(r.investment),
    ppr: ppr,
    nuGbm: nuGbm,
    destinoInversion: destino,
    montoGBM: montoGBM,
    montoFondoEmergencia: montoFondoEmergencia,
    montoPPR: montoPPR,
    transactionId: r.transactionId ? String(r.transactionId) : ''
  };
}
/* ===== FIN: gfNormalizarPresupuesto ===== */

/* ===== INICIO: gfNormalizarAbonoMeta — abono ligado a una meta =====
   Qué hace: forma única del abono a meta. La UI actual guarda
   {id, metaId, date, amount, note}; v7 suma la liga opcional a
   la nómina que lo originó: transactionId (ingreso) y
   distribucionId (distribución de bolsas), '' si no aplica.
   amount se conserva tal cual (sin abs) para no reescribir un
   posible abono de corrección histórico. */
function gfNormalizarAbonoMeta(r){
  r = r || {};
  return {
    id: r.id ? String(r.id) : gfId(),
    metaId: r.metaId ? String(r.metaId) : '',
    amount: gfNum(r.amount),
    date: gfFecha(r.date) || gfHoy(),
    transactionId: r.transactionId ? String(r.transactionId) : '',
    distribucionId: r.distribucionId ? String(r.distribucionId) : '',
    note: r.note || ''
  };
}
/* ===== FIN: gfNormalizarAbonoMeta ===== */


function gfNormalizarPresupuestoDetallado(r){ r=r||{}; return {id:r.id?String(r.id):gfId(), date:gfFecha(r.date)||gfHoy(), category:r.category||'', subcategory:r.subcategory||'', budget:gfNum(r.budget), spent:gfNum(r.spent), available:gfNum(r.available), percentageUsed:gfNum(r.percentageUsed), people:gfNum(r.people)||1, notes:r.notes||''}; }
var GF_NORMALIZADORES = {
  inversiones: gfNormalizarInversion,
  transacciones: gfNormalizarTransaccion,
  ventas: gfNormalizarVenta,
  dividendos: gfNormalizarDividendo,
  pagos: gfNormalizarPago,
  deudas: gfNormalizarDeuda,
  amortizacion: gfNormalizarAmortizacion,
  metasAhorro: gfNormalizarMeta,
  presupuesto: gfNormalizarPresupuesto,
  presupuestoDetallado: gfNormalizarPresupuestoDetallado,
  abonosMeta: gfNormalizarAbonoMeta,
  despensa: gfNormalizarDespensaItem
};
/* ===== FIN: normalizadores del resto de colecciones ===== */

/* ===== INICIO: gfDeduplicarImportados — quita duplicados dentro del archivo =====
   Qué hace: si el archivo trae filas exactamente duplicadas (mismo
   id y mismos datos, como pasa en Inversiones de Sheets), se
   importa una sola vez y se cuenta cuántas sobraron. Si un id se
   repite con datos distintos, gana la última fila. Devuelve la
   lista limpia y el conteo de duplicados exactos detectados. */
function gfDeduplicarImportados(registros){
  var vistos = {}, orden = [], duplicadosExactos = 0, idsRepetidos = 0;
  registros.forEach(function(r){
    var clave = String(r.id);
    var huella = JSON.stringify(r);
    if (vistos[clave]){
      if (vistos[clave].huella === huella) duplicadosExactos++;
      else idsRepetidos++;
      vistos[clave] = {registro:r, huella:huella};
    } else {
      vistos[clave] = {registro:r, huella:huella};
      orden.push(clave);
    }
  });
  return {
    registros: orden.map(function(k){ return vistos[k].registro; }),
    duplicadosExactos: duplicadosExactos,
    idsRepetidos: idsRepetidos
  };
}
/* ===== FIN: gfDeduplicarImportados ===== */

/* ===== INICIO: gfResumenImportacion — conteos y sumas para la vista previa =====
   Qué hace: además de cuántos registros trae cada colección,
   suma los montos clave (inversiones, ingresos/gastos, ganancia
   de ventas, dividendos, presupuesto…) para que Alan verifique
   contra Google Sheets ANTES de aplicar la importación. */
function gfResumenImportacion(datos, presentes){
  function suma(lista, campo){
    return (lista || []).reduce(function(s2, r){ return s2 + gfNum(r[campo]); }, 0);
  }
  var sumas = {};
  (presentes || []).forEach(function(c){
    var lista = datos[c] || [];
    if (c === 'inversiones'){
      var activas = lista.filter(function(i){ return i.status === 'active'; });
      /* Renta fija por fecha (v9): la ganancia de la hoja NO se
         toma tal cual; se recalcula devengada desde la fecha de
         registro con tasa y plazo. En la vista previa se muestran
         ambas para que Alan vea la diferencia antes de importar. */
      var fijasActivas = activas.filter(function(i){ return !i.stockName; });
      var devengado = 0;
      if (typeof gfRentaFijaDevengada === 'function'){
        devengado = fijasActivas.reduce(function(s2, i){
          return s2 + gfRentaFijaDevengada(i).devengado;
        }, 0);
      }
      sumas[c] = [
        {etiqueta:'Monto total', valor:suma(lista, 'amount')},
        {etiqueta:'Activas (' + activas.length + ')', valor:suma(activas, 'amount')},
        {etiqueta:'Ganancia de renta fija según la hoja (NO se usa tal cual)',
          valor:suma(fijasActivas, 'earnings')},
        {etiqueta:'Renta fija devengada recalculada por fecha/tasa/plazo',
          valor:devengado}
      ];
    } else if (c === 'transacciones'){
      sumas[c] = [
        {etiqueta:'Ingresos', valor:suma(lista.filter(function(t){ return t.type === 'income'; }), 'amount')},
        {etiqueta:'Gastos', valor:suma(lista.filter(function(t){ return t.type !== 'income'; }), 'amount')}
      ];
    } else if (c === 'ventas'){
      sumas[c] = [{etiqueta:'Ganancia/pérdida total', valor:suma(lista, 'profitLoss')}];
    } else if (c === 'dividendos'){
      /* Solo cuentan como cobrados los de fecha entre la compra y
         hoy (v9); el total del archivo se muestra para verificar
         contra Sheets y la app clasifica al importar. */
      sumas[c] = [{etiqueta:'Dividendos en el archivo (cobran solo los de fecha desde la compra hasta hoy)',
        valor:suma(lista, 'dividendAmount')}];
    } else if (c === 'presupuesto'){
      sumas[c] = [{etiqueta:'Total distribuido', valor:suma(lista, 'amount')}];
    } else if (c === 'pagos'){
      sumas[c] = [{etiqueta:'Total de pagos', valor:suma(lista, 'amount')}];
    } else if (c === 'deudas'){
      sumas[c] = [{etiqueta:'Saldo actual total', valor:suma(lista, 'currentBalance')}];
    } else if (c === 'metasAhorro'){
      sumas[c] = [{etiqueta:'Monto objetivo total', valor:suma(lista, 'targetAmount')}];
    } else if (c === 'amortizacion'){
      sumas[c] = [{etiqueta:'Pagos realizados', valor:suma(lista, 'paymentMade')}];
    } else if (c === 'abonosMeta'){
      sumas[c] = [{etiqueta:'Abonos a metas', valor:suma(lista, 'amount')}];
    } else if (c === 'despensa'){
      sumas[c] = [{etiqueta:'Precios de referencia', valor:suma(lista, 'precioReferencia')}];
    } else if (c === 'presupuestoDetallado'){
      sumas[c] = [
        {etiqueta:'Presupuesto', valor:suma(lista, 'budget')},
        {etiqueta:'Gastado', valor:suma(lista, 'spent')}
      ];
    } else {
      sumas[c] = [];
    }
  });
  return sumas;
}
/* ===== FIN: gfResumenImportacion ===== */

/* ===== INICIO: gfValidarImportacion — valida la forma del JSON importado =====
   Qué hace: acepta el JSON del exportador de Apps Script
   {inversiones:[],transacciones:[],...} y también un respaldo
   completo de esta PWA. Devuelve conteos y errores claros. */
function gfValidarImportacion(obj){
  var errores = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)){
    return {ok:false, errores:['El contenido no es un objeto JSON válido.'], conteos:{}, datos:null, presentes:[], duplicados:{}, sumas:{}};
  }
  var datos = {};
  var conteos = {};
  var duplicados = {};
  var presentes = [];
  var alguna = false;
  Object.keys(GF_NORMALIZADORES).forEach(function(c){
    if (obj[c] === undefined){ datos[c] = []; conteos[c] = 0; return; }
    if (!Array.isArray(obj[c])){ errores.push('La sección "' + c + '" no es una lista.'); datos[c] = []; conteos[c] = 0; return; }
    alguna = true;
    presentes.push(c);
    var limpios = gfDeduplicarImportados(
      obj[c].filter(function(r){ return r && typeof r === 'object'; })
        .map(function(r){ return GF_NORMALIZADORES[c](r); }));
    datos[c] = limpios.registros;
    duplicados[c] = limpios.duplicadosExactos + limpios.idsRepetidos;
    conteos[c] = datos[c].length;
  });
  ['plantillasRecurrentes','ajustesBolsa','historialPortafolio'].forEach(function(c){
    datos[c] = Array.isArray(obj[c]) ? obj[c] : [];
    conteos[c] = datos[c].length;
    if (Array.isArray(obj[c])){ presentes.push(c); alguna = true; }
  });
  if (obj.precios && typeof obj.precios === 'object') datos.precios = obj.precios;
  if (obj.config && typeof obj.config === 'object') datos.config = obj.config;
  if (!alguna) errores.push('No se encontró ninguna sección conocida (inversiones, transacciones, deudas, etc.). Revisa que sea el JSON del exportador o un respaldo de esta app.');
  return {ok: errores.length === 0, errores:errores, conteos:conteos, datos:datos,
    presentes:presentes, duplicados:duplicados,
    sumas:gfResumenImportacion(datos, presentes)};
}
/* ===== FIN: gfValidarImportacion ===== */

/* ===== INICIO: gfAplicarImportacion — fusiona (por id) o reemplaza =====
   Qué hace: "fusionar" sobrescribe por id (así se corrigen los
   montos inflados reimportando el mismo CSV) y "reemplazar"
   sustituye SOLO las colecciones presentes en la importación:
   un CSV de una hoja no borra las demás colecciones. */
function gfAplicarImportacion(datos, modo, presentes){
  var resumen = {};
  var alcance = (presentes && presentes.length) ? presentes
    : GF_COLECCIONES.filter(function(c){ return datos[c] && datos[c].length; });
  alcance.forEach(function(c){
    var entrantes = datos[c] || [];
    if (modo === 'reemplazar'){
      DB.estado[c] = entrantes.slice();
      resumen[c] = entrantes.length;
    } else {
      var porId = {};
      DB.estado[c].forEach(function(r){ porId[String(r.id)] = r; });
      var nuevos = 0, actualizados = 0;
      entrantes.forEach(function(r){
        if (porId[String(r.id)]){ Object.assign(porId[String(r.id)], r); actualizados++; }
        else { DB.estado[c].push(r); porId[String(r.id)] = r; nuevos++; }
      });
      resumen[c] = {nuevos:nuevos, actualizados:actualizados};
    }
  });
  if (datos.precios) DB.estado.precios = Object.assign({}, DB.estado.precios, datos.precios);
  if (datos.config && modo === 'reemplazar'){
    DB.estado.config = Object.assign(gfEstadoVacio().config, datos.config);
  }
  DB.estado = gfMigrarEstado(DB.estado);
  DB.guardar();
  return resumen;
}
/* ===== FIN: gfAplicarImportacion ===== */

/* ===== INICIO: gfParsearCSV — lector CSV con comillas ===== */
function gfParsearCSV(texto){
  var filas = [], fila = [], campo = '', enComillas = false;
  texto = String(texto || '').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  for (var i = 0; i < texto.length; i++){
    var ch = texto[i];
    if (enComillas){
      if (ch === '"'){
        if (texto[i+1] === '"'){ campo += '"'; i++; }
        else enComillas = false;
      } else campo += ch;
    } else if (ch === '"'){ enComillas = true; }
    else if (ch === ','){ fila.push(campo); campo = ''; }
    else if (ch === '\n'){ fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else campo += ch;
  }
  if (campo !== '' || fila.length){ fila.push(campo); filas.push(fila); }
  return filas.filter(function(f){ return f.some(function(c){ return String(c).trim() !== ''; }); });
}
/* ===== FIN: gfParsearCSV ===== */

/* ===== INICIO: gfDetectarHojaCSV — detecta la hoja por encabezados exactos =====
   Qué hace: reconoce los encabezados de las hojas del codigo.gs
   original y convierte cada fila a los nombres de campo get*. */
var GF_MAPAS_CSV = [
  {coleccion:'inversiones', claves:['Nombre Acción','Comisión GBM'], campos:['id','date','type','platform','amount','term','rate','earnings','isr','stockName','stockPrice','quantity','commissionRate','commission','status','saleDate','salePrice']},
  {coleccion:'transacciones', claves:['Categoría','Descripción','Monto'], campos:['id','date','type','category','description','amount']},
  {coleccion:'ventas', claves:['ID Inversión','Cantidad Vendida'], campos:['id','investmentId','saleDate','salePrice','quantitySold','profitLoss','profitPercentage','saleCommission']},
  {coleccion:'dividendos', claves:['Fecha Dividendo','Monto Dividendo'], campos:['id','investmentId','dividendDate','dividendAmount','yieldPercentage','frequency']},
  {coleccion:'pagos', claves:['Tipo Pago','Método Pago'], campos:['id','date','paymentType','description','amount','paymentMethod']},
  {coleccion:'deudas', claves:['Tipo Deuda','Saldo Actual'], campos:['id','registrationDate','debtType','description','originalAmount','termMonths','interestRate','monthlyPayment','currentBalance','status','dueDate']},
  {coleccion:'amortizacion', claves:['Numero Pago','Saldo Restante'], campos:['id','debtId','paymentNumber','paymentDate','previousBalance','paymentMade','interestPaid','principalPaid','remainingBalance']},
  {coleccion:'metasAhorro', claves:['Nombre Meta','Monto Objetivo'], campos:['id','name','targetAmount','targetYears','monthlySavings','createdAt','monthsNeeded','feasible']},
  {coleccion:'presupuestoDetallado', claves:['Subcategoría','Porcentaje Usado'], campos:['id','date','category','subcategory','budget','spent','available','percentageUsed','people','notes']},
  {coleccion:'presupuesto', claves:['Tipo Ingreso','50% Gastos Base'], campos:['id','date','type','amount','essentials','personal','investment','ppr','nuGbm']}
];
function gfDetectarHojaCSV(texto){
  var filas = gfParsearCSV(texto);
  if (filas.length < 1) return {ok:false, errores:['El CSV está vacío.']};
  var encabezados = filas[0].map(function(h){ return String(h).trim(); });
  var textoEnc = encabezados.join('|');
  var mapa = null;
  for (var i = 0; i < GF_MAPAS_CSV.length; i++){
    var m = GF_MAPAS_CSV[i];
    if (m.claves.every(function(k){ return textoEnc.indexOf(k) >= 0; })){ mapa = m; break; }
  }
  if (!mapa){
    return {ok:false, errores:['No reconozco los encabezados: ' + encabezados.join(', ') + '. Exporta la hoja tal cual desde Google Sheets (Archivo > Descargar > CSV).']};
  }
  var crudos = filas.slice(1).map(function(fila){
    var obj = {};
    mapa.campos.forEach(function(campo, idx){ obj[campo] = fila[idx] !== undefined ? fila[idx] : ''; });
    return GF_NORMALIZADORES[mapa.coleccion](obj);
  }).filter(function(r){ return r.id; });
  var limpios = gfDeduplicarImportados(crudos);
  var datos = {};
  Object.keys(GF_NORMALIZADORES).forEach(function(c){ datos[c] = []; });
  datos[mapa.coleccion] = limpios.registros;
  var conteos = {};
  Object.keys(datos).forEach(function(c){ conteos[c] = datos[c].length; });
  var duplicados = {};
  duplicados[mapa.coleccion] = limpios.duplicadosExactos + limpios.idsRepetidos;
  return {ok:true, errores:[], coleccion:mapa.coleccion, conteos:conteos, datos:datos,
    presentes:[mapa.coleccion], duplicados:duplicados,
    sumas:gfResumenImportacion(datos, [mapa.coleccion])};
}
/* ===== FIN: gfDetectarHojaCSV ===== */

/* ===== INICIO: gfACSV — convierte registros a CSV descargable ===== */
function gfACSV(registros){
  if (!registros.length) return '';
  var campos = [];
  registros.forEach(function(r){ Object.keys(r).forEach(function(k){ if (campos.indexOf(k) < 0) campos.push(k); }); });
  function celda(v){
    var s = (v === null || v === undefined) ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
  }
  var lineas = [campos.join(',')];
  registros.forEach(function(r){ lineas.push(campos.map(function(c){ return celda(r[c]); }).join(',')); });
  return lineas.join('\n');
}
/* ===== FIN: gfACSV ===== */

/* ===== INICIO: gfDescargar — descarga un archivo generado en el navegador ===== */
function gfDescargar(nombre, contenido, tipo){
  var blob = new Blob([contenido], {type: tipo || 'application/octet-stream'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
}
/* ===== FIN: gfDescargar ===== */

/* ============================================================
   FIN: datos.js
   ============================================================ */
