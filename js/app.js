/* ============================================================
   INICIO: app.js — Interfaz del Gestor Financiero PWA
   Qué hace: conecta la interfaz original (pestañas, tarjetas,
   tablas, modales, gráficas Highcharts) con la capa local de
   datos.js y el motor de analisis.js. Sin google.script.run:
   todo se guarda en localStorage. Cada función lleva bloque
   de inicio/fin y descripción breve, como pidió Alan.
   ============================================================ */
'use strict';

/* ===== INICIO: estado de la interfaz ===== */
var UI = {
  tab: 'accounting',
  privacidad: false,
  paginaInversiones: 1,
  paginaTransacciones: 1,
  paginaVentas: 1,
  paginaDividendos: 1,
  paginaPagos: 1,
  paginaDeudas: 1,
  paginaDistribuciones: 1,
  anioSeleccionado: gfAnioActual(),
  porPagina: 10,
  mesSeleccionado: gfMesActual(),
  mesGraficaGastos: 'all',
  confirmCallback: null,
  importPendiente: null,
  importPresentes: [],
  metaCalculada: null,
  deferredInstall: null
};
var ETIQUETAS_COLECCION = {
  inversiones:'Inversiones', transacciones:'Transacciones', ventas:'Ventas',
  dividendos:'Dividendos', pagos:'Pagos', deudas:'Deudas',
  amortizacion:'Amortización', metasAhorro:'Metas de ahorro',
  presupuesto:'Distribuciones 50/30/20', presupuestoDetallado:'Presupuesto detallado',
  plantillasRecurrentes:'Plantillas recurrentes', abonosMeta:'Abonos a metas',
  ajustesBolsa:'Ajustes de bolsa', historialPortafolio:'Historial del portafolio'
};
/* ===== FIN: estado de la interfaz ===== */

/* ===== INICIO: utilidades de formato y DOM ===== */
function $(id){ return document.getElementById(id); }
function esc(v){
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function fmtMXN(n){
  var v = gfNum(n);
  return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('es-MX',{minimumFractionDigits:2, maximumFractionDigits:2});
}
function fmtPct(n){ return gfNum(n).toFixed(2) + '%'; }
function setMoney(id, valor){
  var el = $(id); if (!el) return;
  el.textContent = fmtMXN(valor);
  el.classList.toggle('privacy-hidden', UI.privacidad);
}
function setText(id, texto){ var el = $(id); if (el) el.textContent = texto; }
function claseSigno(n){ return gfNum(n) > 0 ? 'positive' : gfNum(n) < 0 ? 'negative' : 'neutral'; }
function etiquetaCategoria(cat, tipo){
  if (tipo === 'income') cat = gfNormalizarCategoriaIngreso(cat);
  var lista = tipo === 'income' ? GF_CATEGORIAS_INGRESO : GF_CATEGORIAS_GASTO;
  var c = lista.find(function(x){ return x.valor === cat; });
  if (c) return c.etiqueta;
  var todas = GF_CATEGORIAS_INGRESO.concat(GF_CATEGORIAS_GASTO);
  var o = todas.find(function(x){ return x.valor === cat; });
  return o ? o.etiqueta : (cat || '—');
}
function etiquetaMetodo(m){
  var x = GF_METODOS_PAGO.find(function(p){ return p.valor === m; });
  return x ? x.etiqueta : (m || '—');
}
function etiquetaBolsa(b){
  return {base:'🏠 Base', personal:'🎯 Personal', inversion:'📈 Apartado'}[b] || '—';
}
function etiquetaTipoInversion(t){
  return {gbm:'GBM', cetes:'CETES', bonos:'Bonos', bondes:'Bondes', udibonos:'Udibonos',
    bonddia:'Bonddia', nu:'Nu', ppr:'PPR', DIDI:'DIDI', fija:'Renta fija'}[t] || t || '—';
}
function etiquetaTipoDeuda(t){
  return {seguro_carro:'🚗 Seguro del carro', tarjeta_credito:'💳 Tarjeta de crédito',
    prestamo_bancario:'🏦 Préstamo bancario', credito_personal:'👤 Crédito personal',
    hipoteca:'🏠 Hipoteca', credito_automotriz:'🚗 Crédito automotriz',
    prestamo_familiar:'👨‍👩‍👧‍👦 Préstamo familiar', otros:'📋 Otros'}[t] || t || '—';
}
function etiquetaFrecuencia(f){
  return {mensual:'Mensual', trimestral:'Trimestral', semestral:'Semestral',
    anual:'Anual', no_paga:'No paga', bimestral:'Bimestral'}[f] || f || '—';
}
function badgeClase(clase){
  var c = {ETF:'badge-etf', FIBRA:'badge-fibra', 'Acción':'badge-accion', Fija:'badge-fija'}[clase] || 'badge-investment';
  var texto = clase === 'Fija' ? 'Renta fija' : (clase || '—');
  return '<span class="badge ' + c + '">' + esc(texto) + '</span>';
}
function opcionesSelect(select, opciones, valorActual){
  select.innerHTML = opciones.map(function(o){
    return '<option value="' + esc(o.valor) + '"' + (o.valor === valorActual ? ' selected' : '') + '>' + esc(o.etiqueta) + '</option>';
  }).join('');
}
/* ===== FIN: utilidades de formato y DOM ===== */

/* ===== INICIO: toasts y modales ===== */
function toast(mensaje, tipo){
  var caja = $('toastContainer');
  var div = document.createElement('div');
  div.className = 'toast ' + (tipo || '');
  div.textContent = mensaje;
  caja.appendChild(div);
  setTimeout(function(){ div.remove(); }, 4200);
}
function abrirModal(id){
  var m = $(id); if (!m) return;
  m.classList.add('open');
  document.body.style.overflow = 'hidden';
  document.body.classList.add('modal-open');
}
function cerrarModal(modal){
  if (typeof modal === 'string') modal = $(modal);
  if (!modal) return;
  modal.classList.remove('open');
  if (!document.querySelector('.modal.open')){
    document.body.style.overflow = '';
    document.body.classList.remove('modal-open');
  }
}
function cerrarTodosModales(){
  document.querySelectorAll('.modal.open').forEach(function(m){ m.classList.remove('open'); });
  document.body.style.overflow = '';
  document.body.classList.remove('modal-open');
}
function confirmar(titulo, mensaje, callback){
  setText('confirmModalTitle', titulo);
  setText('confirmModalMessage', mensaje);
  UI.confirmCallback = callback;
  abrirModal('confirmModal');
}
function alerta(titulo, html){
  setText('alertModalTitle', titulo);
  $('alertModalBody').innerHTML = html;
  abrirModal('alertModal');
}
/* ===== FIN: toasts y modales ===== */

/* ===== INICIO: gráficas Highcharts con guarda sin red ===== */
function grafica(id, config){
  var el = $(id); if (!el) return;
  if (typeof Highcharts === 'undefined'){
    el.innerHTML = '<div class="chart-fallback">📊 Gráfica no disponible sin conexión (Highcharts se carga por CDN).<br>Tus datos y cálculos siguen funcionando.</div>';
    return;
  }
  try{
    config.chart = Object.assign({backgroundColor:'transparent', style:{fontFamily:'Roboto, sans-serif'}}, config.chart || {});
    config.credits = {enabled:false};
    config.accessibility = {enabled:false};
    config.title = config.title || {text:null};
    Highcharts.chart(id, config);
  }catch(e){
    console.error('Error en gráfica ' + id, e);
    el.innerHTML = '<div class="chart-fallback">No se pudo dibujar esta gráfica.</div>';
  }
}
function graficaPastel(id, datos){
  if (!datos.length){
    var el = $(id);
    if (el) el.innerHTML = '<div class="chart-fallback">Aún no hay datos para graficar.</div>';
    return;
  }
  grafica(id, {chart:{type:'pie'},
    tooltip:{pointFormat:'<b>{point.y:,.2f}</b> ({point.percentage:.1f}%)'},
    plotOptions:{pie:{allowPointSelect:true, cursor:'pointer',
      dataLabels:{enabled:true, format:'{point.name}: {point.percentage:.1f}%'}}},
    series:[{name:'Monto', colorByPoint:true, data:datos}]});
}
/* ===== FIN: gráficas Highcharts ===== */

/* ===== INICIO: paginación genérica ===== */
function paginar(lista, pagina, porPagina){
  var totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  var p = Math.min(Math.max(1, pagina), totalPaginas);
  return {items: lista.slice((p-1)*porPagina, p*porPagina), pagina:p, totalPaginas:totalPaginas, total:lista.length};
}
function renderPaginacion(idContenedor, pagina, totalPaginas, alCambiar){
  var c = $(idContenedor); if (!c) return;
  if (totalPaginas <= 1){ c.innerHTML = ''; return; }
  var html = '<button type="button" data-pag="prev"' + (pagina <= 1 ? ' disabled' : '') + '>← Anterior</button>';
  for (var i = 1; i <= totalPaginas; i++){
    if (totalPaginas > 9 && i > 2 && i < totalPaginas - 1 && Math.abs(i - pagina) > 1){
      if (i === 3 || i === totalPaginas - 2) html += '<span>…</span>';
      continue;
    }
    html += '<button type="button" data-pag="' + i + '"' + (i === pagina ? ' class="active"' : '') + '>' + i + '</button>';
  }
  html += '<button type="button" data-pag="next"' + (pagina >= totalPaginas ? ' disabled' : '') + '>Siguiente →</button>';
  c.innerHTML = html;
  c.querySelectorAll('button[data-pag]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var v = btn.getAttribute('data-pag');
      var nueva = v === 'prev' ? pagina - 1 : v === 'next' ? pagina + 1 : parseInt(v, 10);
      alCambiar(nueva);
    });
  });
}
/* ===== FIN: paginación genérica ===== */

/* ===== INICIO: refrescarTodo — repinta la pestaña activa y selectores ===== */
function refrescarTodo(){
  poblarSelectoresAnio();
  poblarSelectoresMes();
  renderContabilidad();
  renderInversiones();
  renderPortafolio();
  renderPresupuesto();
  renderMetas();
  renderReportes();
  renderAjustes();
  aplicarPrivacidad();
}
/* ===== FIN: refrescarTodo ===== */

/* ===== INICIO: aplicarPrivacidad — difumina montos ===== */
function aplicarPrivacidad(){
  document.querySelectorAll('.money').forEach(function(el){
    el.classList.toggle('privacy-hidden', UI.privacidad);
  });
}
/* ===== FIN: aplicarPrivacidad ===== */

/* ===== INICIO: poblarSelectoresMes — meses con datos + mes actual ===== */
function mesesDisponibles(){
  var set = {};
  var anio = UI.anioSeleccionado;
  if (anio === 'all' || gfAnioDe(gfHoy()) === anio) set[gfMesActual()] = true;
  DB.estado.transacciones.forEach(function(t){
    if (t.date && (anio === 'all' || gfAnioDe(t.date) === anio)) set[gfMesDe(t.date)] = true;
  });
  if (!Object.keys(set).length && anio !== 'all') set[anio + '-01'] = true;
  return Object.keys(set).sort().reverse();
}
/* ===== FIN: mesesDisponibles ===== */

/* ===== INICIO: poblarSelectoresAnio — años con datos + actual =====
   Qué hace: llena el selector de año de Contabilidad y el de
   Reportes (sincronizados, mismo UI.anioSeleccionado) con los
   años presentes en los datos más el año actual aunque esté
   vacío, y la opción «Todos los años» (acumulado). Si el año
   elegido ya no existe, cae al año actual. Nada se borra: 2026
   sigue en la lista cuando entre 2027. */
function poblarSelectoresAnio(){
  var anios = gfAniosDisponibles(DB.estado).slice().reverse();
  if (UI.anioSeleccionado !== 'all' && anios.indexOf(UI.anioSeleccionado) < 0){
    UI.anioSeleccionado = gfAnioActual();
  }
  var opciones = [{valor:'all', etiqueta:'Todos los años (acumulado)'}].concat(
    anios.map(function(a){ return {valor:a, etiqueta:a}; }));
  ['yearSelector','reportYearSelector'].forEach(function(id){
    var sel = $(id);
    if (sel) opcionesSelect(sel, opciones, UI.anioSeleccionado);
  });
  var optAnual = $('reportAnnualOption');
  if (optAnual) optAnual.textContent = UI.anioSeleccionado === 'all'
    ? '📆 Año actual (' + gfAnioActual() + ')'
    : '📆 Año seleccionado en el desglose (' + UI.anioSeleccionado + ')';
}
function poblarSelectoresMes(){
  var meses = mesesDisponibles();
  if (meses.indexOf(UI.mesSeleccionado) < 0) UI.mesSeleccionado = meses[0];
  if (UI.mesGraficaGastos !== 'all' && meses.indexOf(UI.mesGraficaGastos) < 0){
    UI.mesGraficaGastos = 'all';
  }
  var sel = $('monthSelector');
  var actual = UI.mesSeleccionado;
  sel.innerHTML = meses.map(function(m){
    return '<option value="' + m + '"' + (m === actual ? ' selected' : '') + '>' + esc(gfNombreMes(m)) + '</option>';
  }).join('');
  var selGrafica = $('expenseChartMonthSelector');
  selGrafica.innerHTML = '<option value="all">Todos los meses</option>' + meses.map(function(m){
    return '<option value="' + m + '"' + (m === UI.mesGraficaGastos ? ' selected' : '') + '>' + esc(gfNombreMes(m)) + '</option>';
  }).join('');
  var selFiltro = $('txMonthFilter');
  var valorFiltro = selFiltro.value || 'all';
  var todosMeses = (function(){
    var set = {}; set[gfMesActual()] = true;
    DB.estado.transacciones.forEach(function(t){ if (t.date) set[gfMesDe(t.date)] = true; });
    return Object.keys(set).sort().reverse();
  })();
  selFiltro.innerHTML = '<option value="all">Todos</option>' + todosMeses.map(function(m){
    return '<option value="' + m + '"' + (m === valorFiltro ? ' selected' : '') + '>' + esc(gfNombreMes(m)) + '</option>';
  }).join('');
}
/* ===== FIN: poblarSelectoresMes ===== */

/* ============================================================
   INICIO: render Contabilidad
   ============================================================ */
function renderContabilidad(){
  var e = DB.estado;
  /* KPIs del año elegido en el desglose (o acumulados en
     «Todos los años»); el disponible para gastar y la deuda
     son siempre el acumulado real de hoy. */
  var anio = UI.anioSeleccionado;
  var enAnio = function(t){ return anio === 'all' || gfAnioDe(t.date) === anio; };
  var ingresos = e.transacciones.filter(function(t){ return t.type === 'income' && enAnio(t); });
  var gastos = e.transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta && enAnio(t); });
  var totalIngresos = ingresos.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var totalGastos = gastos.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var variables = gastos.filter(function(t){ return ['variables','basura','entretenimiento','snacks_gustos','gastos_hormiga'].indexOf(t.category) >= 0; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var deudaTotal = e.deudas.filter(function(d){ return d.status === 'active'; })
    .reduce(function(s,d){ return s + gfNum(d.currentBalance); }, 0);
  var bolsas = gfBolsas(e);
  var sufijoAnio = anio === 'all' ? ' (todos los años)' : ' ' + anio;
  setText('totalIncomeLabel', '💰 Ingresos' + sufijoAnio);
  setText('totalExpensesLabel', '💸 Gastos' + sufijoAnio);
  setText('variableExpensesLabel', '🎭 Gastos Variables' + sufijoAnio);
  setText('netBalanceLabel', '⚖️ Balance Neto' + sufijoAnio);
  setMoney('totalIncome', totalIngresos);
  setMoney('totalExpenses', totalGastos);
  setMoney('variableExpenses', variables);
  setMoney('totalDebt', deudaTotal);
  setMoney('availableCash', bolsas.hayDistribuciones ? bolsas.disponibleParaGastar : totalIngresos - totalGastos);
  setMoney('netBalance', totalIngresos - totalGastos);
  $('netBalance').className = 'kpi-value money ' + claseSigno(totalIngresos - totalGastos);

  renderTarjeta();
  renderBolsasYLiquidez();
  renderDesgloseAnual();
  renderConsejosEn('consejosResumen', 4);
  renderDeficitMes();
  renderGraficasContabilidad();
  renderPresupuestosPanel();
  renderRecurrentesPanel();
  renderTransacciones();
  renderDeudas();
  renderPagos();
}
/* ===== FIN: render Contabilidad ===== */

/* ===== INICIO: renderTarjeta — panel del ciclo 22/9 ===== */
function renderTarjeta(){
  var t = gfResumenTarjeta(DB.estado);
  setText('cardCutLabel', t.corteDia);
  setText('cardPayLabel', t.pagoDia);
  setText('cardFinanceDays', t.diasFinanciamientoMax);
  setText('cardCurrentPeriod', t.periodoActual.inicio + ' → ' + t.periodoActual.corte);
  setText('cardCurrentNote', t.periodoActual.diasParaCorte >= 0
    ? 'Corta en ' + t.periodoActual.diasParaCorte + ' día(s)'
    : 'Corte vencido');
  setMoney('cardCurrentTotal', t.periodoActual.total);
  setText('cardCurrentCharges', t.periodoActual.cargos + ' cargo(s) · se paga a más tardar el ' + t.periodoActual.fechaLimite);
  setMoney('cardPreviousDue', t.corteAnterior.porPagar);
  setText('cardPreviousNote', t.corteAnterior.total > 0
    ? 'Corte ' + t.corteAnterior.corte + ' · total ' + fmtMXN(t.corteAnterior.total) +
      (t.corteAnterior.pagado > 0 ? ' · pagado ' + fmtMXN(t.corteAnterior.pagado) : '') +
      (t.corteAnterior.liquidado ? ' · ✅ liquidado' : '')
    : 'Sin cargos en el corte anterior');
  setText('cardDueDate', t.corteAnterior.fechaLimite);
  setText('cardDueNote', t.corteAnterior.porPagar > 0
    ? (t.corteAnterior.diasParaPagar >= 0
        ? 'Te quedan ' + t.corteAnterior.diasParaPagar + ' día(s)'
        : '⚠️ Venció hace ' + Math.abs(t.corteAnterior.diasParaPagar) + ' día(s)')
    : 'Nada por pagar de ese corte');
  var alertas = gfAlertas(DB.estado).filter(function(a){
    return a.texto.indexOf('tarjeta') >= 0 || a.texto.indexOf('corta') >= 0;
  });
  $('cardAlerts').innerHTML = alertas.map(function(a){
    return '<div class="alert alert-' + a.nivel + '" style="margin-bottom:8px;"><span>' + esc(a.texto) + '</span></div>';
  }).join('');
}
/* ===== FIN: renderTarjeta ===== */

/* ===== INICIO: renderBolsasYLiquidez ===== */
function renderBolsasYLiquidez(){
  var e = DB.estado;
  var anio = UI.anioSeleccionado;
  var b = gfBolsas(e, anio === 'all' ? null : anio);
  var acumulado = gfBolsas(e);
  setText('bolsasTitle', anio === 'all'
    ? '🧺 Bolsas (acumulado): base, personales e inversión apartada'
    : '🧺 Bolsas ' + anio + ': base, personales e inversión apartada');
  if (!b.hayDistribuciones){
    $('bolsasPanel').innerHTML = '<p class="muted">Aún no registras una distribución. Al registrar una nómina, tiempo extra, prima dominical o trabajo independiente con el interruptor de bolsas activado se crean las bolsas base, personales e inversión apartada.</p>';
  } else {
    function fila(nombre, asignado, gastado, saldo, color){
      var pct = asignado > 0 ? Math.min(100, gastado / asignado * 100) : 0;
      return '<div class="budget-line"><div class="budget-line-head"><strong>' + nombre + '</strong>' +
        '<span>Saldo: <strong class="money ' + claseSigno(saldo) + '">' + fmtMXN(saldo) + '</strong></span></div>' +
        '<div class="small muted">Asignado ' + fmtMXN(asignado) + ' · usado ' + fmtMXN(gastado) + '</div>' +
        '<div class="progress"><div class="progress-bar' + (pct >= 100 ? ' over' : pct >= 85 ? ' warn' : '') +
        '" style="width:' + pct + '%;' + (color ? 'background:' + color + ';' : '') + '"></div></div></div>';
    }
    var notaPeriodo = b.fechaInicio
      ? '<p class="small muted">Periodo de las bolsas: desde tu primera distribución registrada: <strong>' +
        esc(gfFechaLarga(b.fechaInicio)) + '</strong>. El «usado» solo cuenta gastos desde esa fecha.</p>' +
        (b.gastosAnteriores && b.gastosAnteriores.conteo > 0
          ? '<p class="small muted">ℹ️ Antes de esa fecha tienes ' + b.gastosAnteriores.conteo +
            ' gasto(s) por <span class="money">' + fmtMXN(b.gastosAnteriores.monto) +
            '</span> (base ' + fmtMXN(b.gastosAnteriores.porBolsa.base) + ' · personales ' +
            fmtMXN(b.gastosAnteriores.porBolsa.personal) +
            '). No se restan de las bolsas porque son anteriores a tu primera distribución; siguen en tu historial y en tus totales generales.</p>'
          : '')
      : '';
    var notaAnio = anio === 'all'
      ? '<p class="small muted">Viendo el <strong>acumulado</strong> de todos los años.</p>'
      : '<p class="small muted">Viendo solo <strong>' + esc(anio) + '</strong>' +
        (b.hayDistribucionesEnAlcance ? '' : ' (sin distribuciones registradas en este año)') +
        '. Como referencia, tu <strong>acumulado</strong> de todos los años: disponible ' +
        '<span class="money">' + fmtMXN(acumulado.disponibleParaGastar) + '</span> · apartado ' +
        '<span class="money">' + fmtMXN(acumulado.apartadoInversion) + '</span>.</p>';
    $('bolsasPanel').innerHTML = notaAnio + notaPeriodo +
      fila('🏠 Gastos base', b.asignado.base, b.gastado.base, b.saldo.base, '') +
      fila('🎯 Personales', b.asignado.personal, b.gastado.personal, b.saldo.personal, '') +
      fila('📈 Inversión APARTADA (no gastable)', b.asignado.inversion, b.gastado.inversion, b.saldo.inversion,
        'linear-gradient(90deg,#f8961e,#f72585)') +
      '<div class="summary-box blue"><strong>💵 Disponible para gastar (base + personales): ' +
      '<span class="money">' + fmtMXN(b.disponibleParaGastar) + '</span></strong><br>' +
      '<span class="small">Apartado para inversión: <span class="money">' + fmtMXN(b.apartadoInversion) +
      '</span> (PPR asignado ' + fmtMXN(b.asignado.ppr) + ' · Nu/GBM ' + fmtMXN(b.asignado.nuGbm) + ')</span></div>';
  }
  /* --- INICIO: panel Liquidez — desglose honesto del fondo ---
     Qué hace: muestra paso a paso cómo se llega al fondo de
     emergencia contado. El GBM (largo plazo) y el PPR apartado
     se restan y NO cuentan; la renta fija líquida (Nu/DIDI/
     CETES) sí cuenta y no se resta. Si Alan capturó su saldo
     real en Ajustes, ese monto manda; si no, es «estimado». */
  var l = gfLiquidez(e);
  function metricaLiquidez(etiqueta, valor, clase){
    return '<div class="portfolio-metric"><span class="portfolio-metric-label">' +
      etiqueta + '</span><span class="portfolio-metric-value money ' +
      (clase || '') + '">' + fmtMXN(valor) + '</span></div>';
  }
  var notaGbm = l.gbmSinPrecio > 0
    ? 'a costo con comisiones, sin precios actualizados' : 'a valor actual';
  var filaFondo = l.fondoEsManual
    ? metricaLiquidez('Fondo estimado desde tu historial (referencia)', l.fondoEstimado) +
      metricaLiquidez('Saldo real capturado en cuentas líquidas' +
        (l.saldoLiquidoRealFecha
          ? ' (' + esc(gfFechaLarga(l.saldoLiquidoRealFecha)) + ')' : ''),
        l.fondoContado, claseSigno(l.fondoContado))
    : metricaLiquidez('Fondo de emergencia contado (estimado)',
        l.fondoContado, claseSigno(l.fondoContado));
  $('liquidezPanel').innerHTML =
    metricaLiquidez('Efectivo histórico (ingresos − gastos)', l.efectivo) +
    metricaLiquidez('− Deuda de tarjeta por pagar', l.deudaTarjeta, 'negative') +
    metricaLiquidez('= Efectivo tras liquidar tarjeta', l.efectivoTrasTarjeta,
      claseSigno(l.efectivoTrasTarjeta)) +
    metricaLiquidez('− GBM excluido (' + notaGbm + ')', l.gbmExcluido, 'negative') +
    '<p class="small muted">🚫 Tu GBM no cuenta para emergencia: va a largo plazo.</p>' +
    metricaLiquidez('− PPR apartado excluido', l.pprExcluido, 'negative') +
    filaFondo +
    (l.rentaFijaLiquida > 0
      ? '<p class="small muted">✅ Tu renta fija líquida (Nu/DIDI/CETES) por ' +
        '<span class="money">' + fmtMXN(l.rentaFijaLiquida) +
        '</span> sí cuenta como líquida: ya está dentro del efectivo y no se resta.</p>'
      : '') +
    (l.fondoEsManual
      ? '<p class="small muted">Estás usando tu saldo real capturado en Ajustes. ' +
        'Borra ese campo y guarda para volver al estimado.</p>'
      : '<p class="small muted">Es un estimado desde tu historial. En Ajustes puedes ' +
        'capturar tu saldo real en cuentas líquidas y ese monto mandará.</p>') +
    metricaLiquidez('Gasto base mensual de referencia', l.referenciaMensual) +
    '<div class="portfolio-metric"><span class="portfolio-metric-label">Meses de gastos base cubiertos (solo fondo contado)</span><span class="portfolio-metric-value">' + l.mesesCubiertos.toFixed(1) + ' meses</span></div>' +
    metricaLiquidez('Meta de emergencia (' + l.mesesMeta + ' meses)', l.metaEmergencia) +
    '<div class="progress"><div class="progress-bar" style="width:' + l.avanceEmergenciaPct + '%;"></div></div>' +
    '<p class="small muted">' + (l.metaEmergencia > 0
      ? (l.faltaEmergencia > 0 ? 'Te faltan <span class="money">' + fmtMXN(l.faltaEmergencia) + '</span> para tu fondo de emergencia.'
        : '✅ Fondo de emergencia cubierto.')
      : 'Registra gastos base o activa presupuestos para calcular tu fondo de emergencia.') + '</p>';
  /* --- FIN: panel Liquidez --- */
}
/* ===== FIN: renderBolsasYLiquidez ===== */

/* ===== INICIO: renderDesgloseAnual — tabla comparativa por año =====
   Qué hace: una fila por año con ingresos por tipo (nómina,
   tiempo extra, prima dominical, independientes, resto),
   gastos base/personales, balance, distribuciones a bolsas y
   disponible del año. La fila del año elegido se resalta. */
function renderDesgloseAnual(){
  var filas = gfDesgloseAnual(DB.estado);
  function celda(v, clase){
    return '<td class="money ' + (clase || '') + '">' + fmtMXN(v) + '</td>';
  }
  $('desgloseAnualPanel').innerHTML =
    '<div class="table-wrap"><table><thead><tr>' +
    '<th>Año</th><th>Ingresos</th><th>💼 Nómina</th><th>⏰ Tiempo extra</th>' +
    '<th>🌞 Prima dominical</th><th>🛠️ Independientes</th><th>Otros ingresos</th>' +
    '<th>Gastos</th><th>🏠 Base</th><th>🎯 Personales</th><th>Balance</th>' +
    '<th>Distribuido a bolsas</th><th>📈 Apartado inversión</th><th>Disponible del año</th>' +
    '</tr></thead><tbody>' +
    filas.map(function(d){
      var activa = UI.anioSeleccionado === d.anio;
      return '<tr' + (activa ? ' style="background:rgba(67,97,238,.10);font-weight:600;"' : '') + '>' +
        '<td><strong>' + esc(d.anio) + '</strong>' + (activa ? ' 👈' : '') + '</td>' +
        celda(d.ingresosTotal, 'positive') +
        celda(d.ingresosPorTipo.salario) + celda(d.ingresosPorTipo.tiempo_extra) +
        celda(d.ingresosPorTipo.prima_dominical) + celda(d.ingresosPorTipo.trabajo_independiente) +
        celda(d.otrosIngresos) +
        celda(d.gastosTotal, 'negative') + celda(d.gastosBase) + celda(d.gastosPersonal) +
        celda(d.balance, claseSigno(d.balance)) +
        celda(d.distribuciones.total) + celda(d.distribuciones.inversion) +
        celda(d.bolsasDisponible, claseSigno(d.bolsasDisponible)) + '</tr>';
    }).join('') +
    '</tbody></table></div>' +
    '<p class="small muted">«Otros ingresos» suma inversiones, dividendos, ventas y otros. ' +
    'El disponible del año sale de las bolsas de ese año; tu disponible real de hoy es el acumulado.</p>';
}
/* ===== FIN: renderDesgloseAnual ===== */

/* ===== INICIO: renderConsejosEn — consejos en un contenedor ===== */
function renderConsejosEn(id, limite){
  var consejos = gfConsejos(DB.estado);
  if (limite) consejos = consejos.slice(0, limite);
  $(id).innerHTML = consejos.map(function(c){
    return '<div class="advice-item ' + esc(c.tipo) + '"><strong>' + esc(c.titulo) + '.</strong> ' + esc(c.texto) + '</div>';
  }).join('') || '<p class="muted">Sin consejos por ahora.</p>';
}
/* ===== FIN: renderConsejosEn ===== */

/* ===== INICIO: renderDeficitMes — déficit/superávit y saldo anterior ===== */
function renderDeficitMes(){
  var e = DB.estado;
  var mes = UI.mesSeleccionado;
  var txMes = e.transacciones.filter(function(t){ return gfMesDe(t.date) === mes; });
  var ingresos = txMes.filter(function(t){ return t.type === 'income'; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var gastosLista = txMes.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta; });
  var gastos = gastosLista.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var esenciales = gastosLista.filter(function(t){ return (t.bolsa || gfBolsaDeCategoria(t.category)) === 'base'; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var prescindibles = gastosLista.filter(function(t){
    return ['basura','entretenimiento','variables','snacks_gustos','gastos_hormiga'].indexOf(t.category) >= 0;
  }).reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var balance = ingresos - gastos;
  setMoney('monthlyDeficitValue', balance);
  $('monthlyDeficitValue').className = 'money ' + claseSigno(balance);
  setText('monthlyDeficitLabel', balance < 0 ? 'Déficit del mes' : 'Superávit del mes');
  $('monthlyDeficitStatus').innerHTML = ingresos === 0 && gastos === 0
    ? '<span class="badge badge-inactive">Sin movimientos</span>'
    : balance < 0 ? '<span class="badge badge-critical">Déficit</span>'
    : '<span class="badge badge-excellent">Superávit</span>';
  setText('monthlyDeficitMonth', gfNombreMes(mes));
  setMoney('monthlyIncome', ingresos);
  setMoney('monthlyExpenses', gastos);
  setMoney('monthlyEssential', esenciales);
  setMoney('monthlyDiscretionary', prescindibles);
  $('deficitAdvice').innerHTML = balance < 0
    ? '<div class="advice-item bad">Este mes gastaste ' + fmtMXN(Math.abs(balance)) +
      ' más de lo que ingresó. Revisa en Reportes qué categoría subió vs el mes anterior.</div>'
    : ingresos > 0
      ? '<div class="advice-item good">Vas con superávit de ' + fmtMXN(balance) +
        ' (' + (balance / ingresos * 100).toFixed(1) + '% de tus ingresos del mes).</div>'
      : '<div class="advice-item info">Registra ingresos y gastos de ' + esc(gfNombreMes(mes)) + ' para ver tu balance.</div>';
  var anterior = gfSaldoMesAnterior(e, mes);
  $('previousMonthBalanceContainer').innerHTML =
    '<div class="previous-balance-card"><div class="small muted">Saldo de ' + esc(gfNombreMes(anterior.month)) + '</div>' +
    '<div style="font-size:1.4rem;font-weight:700;" class="money ' + claseSigno(anterior.balance) + '">' + fmtMXN(anterior.balance) + '</div>' +
    '<div class="small muted">Ingresos ' + fmtMXN(anterior.income) + ' · Gastos ' + fmtMXN(anterior.expense) +
    (anterior.invested > 0 ? ' · Invertido ' + fmtMXN(anterior.invested) + ' (no se resta del saldo)' : '') + '</div></div>';
}
/* ===== FIN: renderDeficitMes ===== */

/* ===== INICIO: renderGraficasContabilidad ===== */
function renderGraficasContabilidad(){
  var e = DB.estado;
  var porCat = {};
  e.transacciones.filter(function(t){
    return t.type === 'expense' && !t.esLiquidacionTarjeta &&
      (UI.mesGraficaGastos === 'all' || gfMesDe(t.date) === UI.mesGraficaGastos);
  }).forEach(function(t){ porCat[t.category] = (porCat[t.category] || 0) + gfNum(t.amount); });
  graficaPastel('expensesDistributionChart', Object.keys(porCat).map(function(c){
    return {name: etiquetaCategoria(c, 'expense'), y: Math.round(porCat[c] * 100) / 100};
  }));
  var anioFlujo = UI.anioSeleccionado;
  var analisis = anioFlujo === 'all' ? gfAnalisisFinanciero(e)
    : gfAnalisisFinanciero(e, anioFlujo + '-01-01', anioFlujo + '-12-31');
  var meses = analisis.meses;
  grafica('monthlyFlowChart', {chart:{type:'column'},
    xAxis:{categories: meses.map(gfNombreMes)},
    yAxis:{title:{text:'MXN'}},
    tooltip:{shared:true, valuePrefix:'$'},
    series:[
      {name:'Ingresos', color:'#4cc9f0', data: meses.map(function(m){ return Math.round(analisis.monthlyAnalysis[m].income); })},
      {name:'Gastos', color:'#ef233c', data: meses.map(function(m){ return Math.round(analisis.monthlyAnalysis[m].expense); })},
      {name:'Balance', type:'line', color:'#4361ee', data: meses.map(function(m){ return Math.round(analisis.monthlyAnalysis[m].balance); })}
    ]});
}
/* ===== FIN: renderGraficasContabilidad ===== */

/* ===== INICIO: renderPresupuestosPanel — límites del mes con barras ===== */
function renderPresupuestosPanel(){
  var e = DB.estado;
  var presupuestos = e.config.presupuestos || {};
  var activos = GF_PRESUPUESTOS_SUGERIDOS.filter(function(s){
    return presupuestos[s.categoria] && presupuestos[s.categoria].activo;
  });
  if (!activos.length){
    $('budgetsPanel').innerHTML = '<p class="muted">Ningún presupuesto activo. Toca «Editar presupuestos» y activa los que quieras controlar (vienen tus cifras de referencia).</p>';
    return;
  }
  var mes = gfMesActual();
  $('budgetsPanel').innerHTML = activos.map(function(s){
    var limite = gfNum(presupuestos[s.categoria].monto);
    var gastado = e.transacciones.filter(function(t){
      return t.type === 'expense' && t.category === s.categoria && gfMesDe(t.date) === mes;
    }).reduce(function(sum,t){ return sum + gfNum(t.amount); }, 0);
    var pct = limite > 0 ? gastado / limite * 100 : 0;
    return '<div class="budget-line"><div class="budget-line-head"><strong>' + esc(s.etiqueta) + '</strong>' +
      '<span><span class="money">' + fmtMXN(gastado) + '</span> de <span class="money">' + fmtMXN(limite) + '</span> (' + pct.toFixed(0) + '%)</span></div>' +
      '<div class="progress"><div class="progress-bar' + (pct > 100 ? ' over' : pct >= 85 ? ' warn' : '') +
      '" style="width:' + Math.min(100, pct) + '%;"></div></div>' +
      '<div class="small muted">' + (gastado > limite
        ? '⚠️ Rebasado por ' + fmtMXN(gastado - limite)
        : 'Te quedan ' + fmtMXN(limite - gastado) + ' este mes') + ' · ' + esc(s.nota) + '</div></div>';
  }).join('');
}
/* ===== FIN: renderPresupuestosPanel ===== */

/* ===== INICIO: renderRecurrentesPanel — plantillas y estado del mes ===== */
function recurrenteAplicadaEsteMes(plantilla, mes){
  return DB.estado.transacciones.some(function(t){
    return t.recurrenteId === plantilla.id && gfMesDe(t.date) === mes;
  });
}
function renderRecurrentesPanel(){
  var lista = DB.estado.plantillasRecurrentes;
  if (!lista.length){
    $('recurrentsPanel').innerHTML = '<p class="muted">Sin plantillas. Crea las de renta, internet, gas, luz y seguro, o marca «Crear plantilla recurrente» al registrar un gasto.</p>';
    return;
  }
  var mes = gfMesActual();
  $('recurrentsPanel').innerHTML = '<div class="table-wrap"><table><thead><tr>' +
    '<th>Nombre</th><th>Categoría</th><th>Monto</th><th>Día</th><th>Frecuencia</th><th>Este mes</th><th>Acciones</th></tr></thead><tbody>' +
    lista.map(function(p){
      var aplicada = recurrenteAplicadaEsteMes(p, mes);
      return '<tr><td>' + esc(p.name) + (p.active ? '' : ' <span class="badge badge-inactive">Inactiva</span>') + '</td>' +
        '<td>' + esc(etiquetaCategoria(p.category, 'expense')) + '</td>' +
        '<td class="money">' + fmtMXN(p.amount) + '</td><td>' + esc(p.day) + '</td>' +
        '<td>' + esc(etiquetaFrecuencia(p.frequency)) + '</td>' +
        '<td>' + (aplicada ? '<span class="badge badge-active">✅ Pagado</span>' : '<span class="badge badge-sold">Pendiente</span>') + '</td>' +
        '<td>' +
        (aplicada || !p.active ? '' : '<button class="btn btn-success btn-sm" data-accion="aplicar-recurrente" data-id="' + esc(p.id) + '" type="button">Aplicar</button>') +
        '<button class="btn btn-primary btn-sm" data-accion="editar-recurrente" data-id="' + esc(p.id) + '" type="button">✏️</button>' +
        '<button class="btn btn-danger btn-sm" data-accion="borrar-recurrente" data-id="' + esc(p.id) + '" type="button">🗑️</button></td></tr>';
    }).join('') + '</tbody></table></div>';
}
/* ===== FIN: renderRecurrentesPanel ===== */

/* ===== INICIO: renderTransacciones — tabla con filtros y paginación ===== */
function renderTransacciones(){
  var busqueda = ($('txSearch').value || '').toLowerCase();
  var mes = $('txMonthFilter').value || 'all';
  var categoria = $('txCategoryFilter').value || 'all';
  var tipo = $('txTypeFilter').value || 'all';
  var lista = DB.estado.transacciones.slice()
    .sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); })
    .filter(function(t){
      if (mes !== 'all' && gfMesDe(t.date) !== mes) return false;
      if (categoria !== 'all' && t.category !== categoria) return false;
      if (tipo !== 'all' && t.type !== tipo) return false;
      if (busqueda){
        var texto = (t.description + ' ' + t.category + ' ' + (t.subcategory || '')).toLowerCase();
        if (texto.indexOf(busqueda) < 0) return false;
      }
      return true;
    });
  var pag = paginar(lista, UI.paginaTransacciones, UI.porPagina);
  UI.paginaTransacciones = pag.pagina;
  $('transactionsTableBody').innerHTML = pag.items.length ? pag.items.map(function(t){
    var ciclo = t.paymentMethod === 'tarjeta_credito'
      ? '<div class="small muted">Corte ' + esc(t.cardCycle || gfCorteDeFecha(t.date, DB.estado.config.corteDia)) + '</div>' : '';
    return '<tr><td>' + esc(t.date) + '</td>' +
      '<td><span class="badge ' + (t.type === 'income' ? 'badge-income' : 'badge-expense') + '">' +
      (t.type === 'income' ? 'Ingreso' : 'Gasto') + '</span></td>' +
      '<td>' + esc(etiquetaCategoria(t.category, t.type)) +
      (t.subcategory ? '<div class="small muted">' + esc(t.subcategory) + '</div>' : '') + '</td>' +
      '<td>' + esc(t.description || '—') + '</td>' +
      '<td>' + esc(etiquetaMetodo(t.paymentMethod)) + ciclo +
      (t.type === 'expense' ? '<div class="small muted">' + esc(etiquetaBolsa(t.bolsa || gfBolsaDeCategoria(t.category))) + '</div>' : '') + '</td>' +
      '<td class="money ' + (t.type === 'income' ? 'positive' : 'negative') + '">' +
      (t.type === 'income' ? '+' : '−') + fmtMXN(t.amount) + '</td>' +
      '<td><button class="btn btn-primary btn-sm" data-accion="editar-transaccion" data-id="' + esc(t.id) + '" type="button">✏️</button>' +
      '<button class="btn btn-outline-dark btn-sm" data-accion="recurrente-desde-gasto" data-id="' + esc(t.id) + '" type="button" title="Crear plantilla recurrente">🔁</button>' +
      '<button class="btn btn-danger btn-sm" data-accion="borrar-transaccion" data-id="' + esc(t.id) + '" type="button">🗑️</button></td></tr>';
  }).join('') : '<tr><td colspan="7" class="empty-state">Sin transacciones con esos filtros. Registra un ingreso o gasto, o importa tus datos de Google Sheets.</td></tr>';
  renderPaginacion('transactionsPagination', pag.pagina, pag.totalPaginas, function(n){
    UI.paginaTransacciones = n; renderTransacciones(); aplicarPrivacidad();
  });
}
/* ===== FIN: renderTransacciones ===== */

/* ===== INICIO: renderDeudas ===== */
function renderDeudas(){
  var lista = DB.estado.deudas.slice()
    .sort(function(a,b){ return String(b.registrationDate).localeCompare(String(a.registrationDate)); });
  var pag = paginar(lista, UI.paginaDeudas, UI.porPagina);
  UI.paginaDeudas = pag.pagina;
  $('debtsTableBody').innerHTML = pag.items.length ? pag.items.map(function(d){
    var estado = d.status === 'paid' || gfNum(d.currentBalance) <= 0.005
      ? '<span class="badge badge-paid">Pagada</span>' : '<span class="badge badge-active">Activa</span>';
    return '<tr><td>' + esc(d.registrationDate) + '</td><td>' + esc(etiquetaTipoDeuda(d.debtType)) + '</td>' +
      '<td>' + esc(d.description) + (d.cargadaATarjeta ? '<div class="small muted">Cargada a la tarjeta</div>' : '') + '</td>' +
      '<td class="money">' + fmtMXN(d.originalAmount) + '</td>' +
      '<td class="money">' + fmtMXN(d.currentBalance) + '</td>' +
      '<td class="money">' + fmtMXN(d.monthlyPayment) + '</td>' +
      '<td>' + gfNum(d.interestRate) + '%</td><td>' + esc(d.dueDate || '—') + '</td><td>' + estado + '</td>' +
      '<td><button class="btn btn-success btn-sm" data-accion="pagar-deuda" data-id="' + esc(d.id) + '" type="button">💳 Pagar</button>' +
      '<button class="btn btn-primary btn-sm" data-accion="editar-deuda" data-id="' + esc(d.id) + '" type="button">✏️</button>' +
      '<button class="btn btn-outline-dark btn-sm" data-accion="amortizacion-deuda" data-id="' + esc(d.id) + '" type="button">📊</button>' +
      '<button class="btn btn-danger btn-sm" data-accion="borrar-deuda" data-id="' + esc(d.id) + '" type="button">🗑️</button></td></tr>';
  }).join('') : '<tr><td colspan="10" class="empty-state">Sin deudas registradas. Agrega el seguro del carro o cualquier compromiso.</td></tr>';
  renderPaginacion('debtsPagination', pag.pagina, pag.totalPaginas, function(n){
    UI.paginaDeudas = n; renderDeudas(); aplicarPrivacidad();
  });
}
/* ===== FIN: renderDeudas ===== */

/* ===== INICIO: renderPagos ===== */
function renderPagos(){
  var lista = DB.estado.pagos.slice()
    .sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
  var pag = paginar(lista, UI.paginaPagos, UI.porPagina);
  UI.paginaPagos = pag.pagina;
  $('paymentsTableBody').innerHTML = pag.items.length ? pag.items.map(function(p){
    var tipo = p.kind === 'liquidacion_tarjeta'
      ? '💳 Liquidación tarjeta (corte ' + esc(p.cardCycle) + ')'
      : esc(p.paymentType);
    return '<tr><td>' + esc(p.date) + '</td><td>' + tipo + '</td><td>' + esc(p.description || '—') + '</td>' +
      '<td>' + esc(etiquetaMetodo(p.paymentMethod)) + '</td>' +
      '<td class="money">' + fmtMXN(p.amount) + '</td>' +
      '<td><button class="btn btn-primary btn-sm" data-accion="editar-pago" data-id="' + esc(p.id) + '" type="button">✏️</button>' +
      '<button class="btn btn-danger btn-sm" data-accion="borrar-pago" data-id="' + esc(p.id) + '" type="button">🗑️</button></td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty-state">Sin pagos registrados.</td></tr>';
  renderPaginacion('paymentsPagination', pag.pagina, pag.totalPaginas, function(n){
    UI.paginaPagos = n; renderPagos(); aplicarPrivacidad();
  });
}
/* ===== FIN: renderPagos ===== */

/* ============================================================
   INICIO: render Inversiones y Portafolio
   ============================================================ */
function renderInversiones(){
  var e = DB.estado;
  var activas = e.inversiones.filter(function(i){ return i.status === 'active'; });
  var totalInvertido = activas.reduce(function(s,i){ return s + gfNum(i.amount); }, 0);
  var ganancias = activas.reduce(function(s,i){ return s + gfNum(i.earnings); }, 0);
  var isr = activas.reduce(function(s,i){ return s + gfNum(i.isr); }, 0);
  var dividendos = e.dividendos.reduce(function(s,d){ return s + gfNum(d.dividendAmount); }, 0);
  setMoney('totalInvested', totalInvertido);
  setMoney('grossEarnings', ganancias);
  setMoney('taxWithheld', isr);
  setMoney('netEarnings', ganancias - isr);
  setMoney('totalDividends', dividendos);

  /* Distribución por clase real de activo: ETF / FIBRA / Acción /
     Renta fija (DIDI, Nu, CETES… son renta fija, no clases
     separadas; el detalle por plataforma sigue en la tabla). */
  var ordenClases = ['ETF','FIBRA','Acción','Renta fija'];
  var porTipo = {};
  activas.forEach(function(i){
    var clave = i.stockName ? (i.assetClass || 'Acción') : 'Renta fija';
    if (clave === 'Fija') clave = 'Renta fija';
    porTipo[clave] = (porTipo[clave] || 0) + gfNum(i.amount);
  });
  graficaPastel('investmentDistributionChart', ordenClases
    .filter(function(k){ return porTipo[k] > 0; })
    .map(function(k){ return {name:k, y:Math.round(porTipo[k] * 100) / 100}; }));
  /* Rendimiento por tipo: plusvalía % por clase (incluye la
     ganancia de renta fija). El detalle por posición está en
     la pestaña Portafolio. Sin precios capturados, la plusvalía
     GBM es 0 y eso es correcto: se avisa bajo la gráfica. */
  var analisisInv = gfAnalisisPortafolio(e);
  var rendimientoClases = ordenClases.map(function(clase){
    var interna = clase === 'Renta fija' ? 'Fija' : clase;
    return analisisInv.composicion.find(function(c){ return c.clase === interna; }) || null;
  }).filter(function(c){ return !!c; });
  grafica('performanceByTypeChart', {chart:{type:'column'},
    xAxis:{categories: rendimientoClases.map(function(c){
      return c.clase === 'Fija' ? 'Renta fija' : c.clase; })},
    yAxis:{title:{text:'Plusvalía %'}},
    tooltip:{valueSuffix:'%'},
    series:[{name:'Plusvalía %', colorByPoint:true,
      data: rendimientoClases.map(function(c){ return Math.round(c.plusvaliaPct * 100) / 100; })}]});
  var sinPrecio = analisisInv.posiciones.some(function(p){ return p.sinPrecioActual; });
  setText('performanceByTypeNote', sinPrecio
    ? 'ℹ️ La plusvalía GBM se ve en 0 porque aún no capturas precios actuales: usa «Actualizar precios de hoy» en Portafolio. La renta fija ya incluye su ganancia.'
    : 'ℹ️ Plusvalía por clase con los precios que capturaste. El detalle por posición está en Portafolio.');

  var busqueda = ($('invSearch').value || '').toLowerCase();
  var clase = $('invClassFilter').value || 'all';
  var lista = e.inversiones.slice()
    .sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); })
    .filter(function(i){
      if (clase !== 'all' && (i.assetClass || 'Fija') !== clase) return false;
      if (busqueda && (i.stockName + ' ' + i.type + ' ' + i.platform).toLowerCase().indexOf(busqueda) < 0) return false;
      return true;
    });
  var pag = paginar(lista, UI.paginaInversiones, UI.porPagina);
  UI.paginaInversiones = pag.pagina;
  $('investmentsTableBody').innerHTML = pag.items.length ? pag.items.map(function(i){
    var estado = i.status === 'active' ? '<span class="badge badge-active">Activa</span>'
      : i.status === 'sold' ? '<span class="badge badge-sold">Vendida</span>'
      : '<span class="badge badge-inactive">Inactiva</span>';
    var dividendo = i.stockName
      ? (i.paysDividend ? '💎 ' + etiquetaFrecuencia(i.dividendFrequency) +
          (gfNum(i.yieldPct) > 0 ? ' · ' + gfNum(i.yieldPct) + '%' : '')
        : 'No paga')
      : '—';
    return '<tr><td>' + esc(i.date) + '</td><td>' + esc(etiquetaTipoInversion(i.type)) + '</td>' +
      '<td>' + (i.stockName ? '<strong>' + esc(i.stockName) + '</strong> ' + badgeClase(i.assetClass) : '—') + '</td>' +
      '<td>' + esc(i.platform || '—') + '</td>' +
      '<td class="money">' + fmtMXN(i.amount) + '</td>' +
      '<td>' + (gfNum(i.quantity) || '—') + '</td>' +
      '<td class="money">' + (gfNum(i.stockPrice) ? fmtMXN(i.stockPrice) : '—') + '</td>' +
      '<td>' + esc(dividendo) + '</td><td>' + estado + '</td>' +
      '<td><button class="btn btn-primary btn-sm" data-accion="editar-inversion" data-id="' + esc(i.id) + '" type="button">✏️</button>' +
      (i.stockName && i.status === 'active'
        ? '<button class="btn btn-warning btn-sm" data-accion="vender-inversion" data-id="' + esc(i.id) + '" type="button">💰</button>' +
          '<button class="btn btn-success btn-sm" data-accion="dividendo-inversion" data-id="' + esc(i.id) + '" type="button">💎</button>' : '') +
      '<button class="btn btn-danger btn-sm" data-accion="borrar-inversion" data-id="' + esc(i.id) + '" type="button">🗑️</button></td></tr>';
  }).join('') : '<tr><td colspan="10" class="empty-state">Sin inversiones. Registra tu primera compra GBM o importa tus datos.</td></tr>';
  renderPaginacion('investmentsPagination', pag.pagina, pag.totalPaginas, function(n){
    UI.paginaInversiones = n; renderInversiones(); aplicarPrivacidad();
  });

  function tickerDe(inversionId){
    var inv = DB.buscar('inversiones', inversionId);
    /* Ventas/dividendos de posiciones ya cerradas en Sheets: son
       históricos válidos y cuentan en totales, sin inventar ticker. */
    return inv ? (inv.stockName || etiquetaTipoInversion(inv.type))
      : 'Histórico (sin posición actual)';
  }
  var ventasOrdenadas = e.ventas.slice()
    .sort(function(a,b){ return String(b.saleDate).localeCompare(String(a.saleDate)); });
  var pagVentas = paginar(ventasOrdenadas, UI.paginaVentas, UI.porPagina);
  UI.paginaVentas = pagVentas.pagina;
  $('salesTableBody').innerHTML = pagVentas.items.length ? pagVentas.items
    .map(function(v){
      return '<tr><td>' + esc(v.saleDate) + '</td><td>' + esc(tickerDe(v.investmentId)) + '</td>' +
        '<td class="money">' + fmtMXN(v.salePrice) + '</td><td>' + esc(v.quantitySold) + '</td>' +
        '<td class="money ' + claseSigno(v.profitLoss) + '">' + fmtMXN(v.profitLoss) + '</td>' +
        '<td><button class="btn btn-primary btn-sm" data-accion="editar-venta" data-id="' + esc(v.id) + '" type="button">✏️</button>' +
        '<button class="btn btn-danger btn-sm" data-accion="borrar-venta" data-id="' + esc(v.id) + '" type="button">🗑️</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="empty-state">Sin ventas.</td></tr>';
  renderPaginacion('salesPagination', pagVentas.pagina, pagVentas.totalPaginas, function(n){
    UI.paginaVentas = n; renderInversiones(); aplicarPrivacidad();
  });
  var dividendosOrdenados = e.dividendos.slice()
    .sort(function(a,b){ return String(b.dividendDate).localeCompare(String(a.dividendDate)); });
  var pagDividendos = paginar(dividendosOrdenados, UI.paginaDividendos, UI.porPagina);
  UI.paginaDividendos = pagDividendos.pagina;
  $('dividendsTableBody').innerHTML = pagDividendos.items.length ? pagDividendos.items
    .map(function(d){
      return '<tr><td>' + esc(d.dividendDate) + '</td><td>' + esc(tickerDe(d.investmentId)) + '</td>' +
        '<td class="money positive">' + fmtMXN(d.dividendAmount) + '</td>' +
        '<td>' + (gfNum(d.yieldPercentage) ? gfNum(d.yieldPercentage) + '%' : '—') + '</td>' +
        '<td>' + esc(etiquetaFrecuencia(d.frequency)) + '</td>' +
        '<td><button class="btn btn-primary btn-sm" data-accion="editar-dividendo" data-id="' + esc(d.id) + '" type="button">✏️</button>' +
        '<button class="btn btn-danger btn-sm" data-accion="borrar-dividendo" data-id="' + esc(d.id) + '" type="button">🗑️</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="empty-state">Sin dividendos cobrados.</td></tr>';
  renderPaginacion('dividendsPagination', pagDividendos.pagina, pagDividendos.totalPaginas, function(n){
    UI.paginaDividendos = n; renderInversiones(); aplicarPrivacidad();
  });
}
/* ===== FIN: render Inversiones ===== */

/* ===== INICIO: renderPortafolio ===== */
function renderPortafolio(){
  var e = DB.estado;
  var a = gfAnalisisPortafolio(e);
  setMoney('portfolioValue', a.portfolioValue);
  setMoney('portfolioReturn', a.plusvalia);
  $('portfolioReturn').className = 'kpi-value money ' + claseSigno(a.plusvalia);
  setText('portfolioReturnPct', fmtPct(a.plusvaliaPct));
  $('portfolioReturnPct').className = 'kpi-value ' + claseSigno(a.plusvaliaPct);
  setText('portfolioROI', fmtPct(a.returnPercentage));
  setText('diversificationScore', a.diversificationScore + '/100');
  setMoney('portfolioDivYear', a.dividendoAnualEstimado);
  setText('lastPriceUpdate', a.ultimaActualizacionPrecios
    ? 'Última actualización de precios: ' + new Date(a.ultimaActualizacionPrecios).toLocaleString('es-MX')
    : 'Sin actualización registrada todavía. Captura los precios de hoy para ver la plusvalía real.');

  graficaPastel('portfolioCompositionChart', a.composicion.map(function(c){
    return {name:c.clase, y:Math.round(c.valor * 100) / 100};
  }));
  graficaPastel('portfolioAssetChart', a.posiciones.map(function(p){
    return {name:p.ticker, y:Math.round(p.currentValue * 100) / 100};
  }));
  var evolucion = gfEvolucionPortafolio(e);
  grafica('portfolioEvolutionChart', {chart:{type:'areaspline'},
    xAxis:{categories: evolucion.map(function(p){ return p.date; })},
    yAxis:{title:{text:'MXN'}},
    tooltip:{shared:true, valuePrefix:'$'},
    series:[
      {name:'Valor del portafolio', color:'#4361ee',
        data: evolucion.map(function(p){ return Math.round(p.portfolioValue); })},
      {name:'Capital invertido', color:'#f8961e',
        data: evolucion.map(function(p){ return Math.round(p.totalInvested); })}
    ]});

  $('concentrationAnalysis').innerHTML = a.posiciones.length
    ? '<div class="portfolio-metric"><span class="portfolio-metric-label">Nivel de concentración</span>' +
      '<span class="portfolio-metric-value">' + esc(a.concentrationLevel) + ' (HHI ' + Math.round(a.concentrationIndex) + ')</span></div>' +
      '<div class="portfolio-metric"><span class="portfolio-metric-label">Diversificación</span>' +
      '<span class="portfolio-metric-value">' + a.diversificationScore + '/100</span></div>' +
      a.posiciones.slice(0, 8).map(function(p){
        var pct = a.portfolioValue > 0 ? p.currentValue / a.portfolioValue * 100 : 0;
        var nivel = pct > 40 ? 'high' : pct > 20 ? 'medium' : 'low';
        return '<div style="margin-top:10px;"><div class="portfolio-metric" style="border:none;padding:0;">' +
          '<span class="portfolio-metric-label">' + esc(p.ticker) + ' · ' + esc(p.assetClass) + '</span>' +
          '<span class="portfolio-metric-value">' + pct.toFixed(1) + '%</span></div>' +
          '<div class="concentration-bar"><div class="concentration-fill ' + nivel + '" style="width:' + Math.min(100, pct) + '%;"></div></div></div>';
      }).join('') +
      '<p class="small muted" style="margin-top:10px;">Dividendos cobrados: ' + fmtMXN(a.totalDividends) +
      ' · Ganancia por ventas: ' + fmtMXN(a.gananciaVentas) + '</p>'
    : '<p class="muted">Sin posiciones GBM activas. Registra compras para ver concentración y diversificación.</p>';

  $('positionsTableBody').innerHTML = a.posiciones.length ? a.posiciones.map(function(p){
    return '<tr><td><strong>' + esc(p.ticker) + '</strong></td><td>' + badgeClase(p.assetClass) + '</td>' +
      '<td>' + esc(p.quantity) + '</td>' +
      '<td class="money">' + fmtMXN(p.averageCost) + '</td>' +
      '<td class="money">' + (p.sinPrecioActual ? '<span class="muted">sin capturar</span>' : fmtMXN(p.currentPrice)) +
      (p.priceUpdatedAt ? '<div class="small muted">' + esc(String(p.priceUpdatedAt).slice(0,10)) + '</div>' : '') + '</td>' +
      '<td class="money">' + fmtMXN(p.currentValue) + '</td>' +
      '<td class="money ' + claseSigno(p.plusvalia) + '">' + fmtMXN(p.plusvalia) + '</td>' +
      '<td class="' + claseSigno(p.plusvaliaPct) + '">' + fmtPct(p.plusvaliaPct) + '</td>' +
      '<td>' + (p.paysDividend ? '💎 ' + etiquetaFrecuencia(p.dividendFrequency) +
        (p.yieldPct > 0 ? ' · ' + p.yieldPct + '%' : '') +
        '<div class="small muted">cobrados ' + fmtMXN(p.dividendosCobrados) + '</div>' : 'No paga') + '</td>' +
      '<td class="money">' + (p.proximoDividendoEstimado > 0 ? fmtMXN(p.proximoDividendoEstimado) : '—') + '</td></tr>';
  }).join('') : '<tr><td colspan="10" class="empty-state">Sin posiciones. Agrega compras GBM en Inversiones.</td></tr>';

  $('portfolioDetailTableBody').innerHTML = a.composicion.length ? a.composicion.map(function(c){
    return '<tr><td>' + badgeClase(c.clase) + '</td>' +
      '<td class="money">' + fmtMXN(c.invertido) + '</td>' +
      '<td class="money">' + fmtMXN(c.valor) + '</td>' +
      '<td>' + c.porcentaje.toFixed(1) + '%</td>' +
      '<td class="money ' + claseSigno(c.plusvalia) + '">' + fmtMXN(c.plusvalia) + ' (' + fmtPct(c.plusvaliaPct) + ')</td>' +
      '<td>' + c.posiciones + '</td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty-state">Sin datos del portafolio.</td></tr>';
}
/* ===== FIN: renderPortafolio ===== */

/* ===== INICIO: renderPresupuesto ===== */
function renderPresupuesto(){
  var e = DB.estado;
  var dist = e.config.distribucion;
  setText('pctBaseLabel', dist.base);
  setText('pctPersonalLabel', dist.personal);
  setText('pctInversionLabel', dist.inversion);
  var ultima = e.presupuesto.slice().sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); })[0];
  var bolsas = gfBolsas(e);
  if (ultima){
    $('lastSalaryInfo').innerHTML = '<p>Última distribución (' +
      esc(etiquetaCategoria(ultima.type, 'income')) + ') del <strong>' + esc(ultima.date) + '</strong>: ' +
      '<strong class="money">' + fmtMXN(ultima.amount) + '</strong></p>' +
      '<p class="small muted">Base ' + fmtMXN(ultima.essentials) + ' · Personales ' + fmtMXN(ultima.personal) +
      ' · Inversión apartada ' + fmtMXN(ultima.investment) + '</p>';
    setMoney('budgetEssentials', ultima.essentials);
    setMoney('budgetPersonal', ultima.personal);
    setMoney('budgetInvestment', ultima.investment);
    setMoney('budgetPPR', ultima.ppr);
    setMoney('budgetOtherInvestments', ultima.nuGbm);
    setMoney('budgetPantry', gfPresupuestoDespensa(ultima.essentials, 1).total);
  } else {
    $('lastSalaryInfo').innerHTML = '<p class="muted">Aún no hay distribuciones. Registra una nómina, tiempo extra, prima dominical o trabajo independiente con el interruptor de bolsas activado para ver la distribución automática.</p>';
    ['budgetEssentials','budgetPersonal','budgetInvestment','budgetPPR','budgetOtherInvestments','budgetPantry']
      .forEach(function(id){ setMoney(id, 0); });
  }
  setMoney('bolsaBaseSaldo', bolsas.saldo.base);
  setMoney('bolsaPersonalSaldo', bolsas.saldo.personal);
  setMoney('bolsaInversionSaldo', bolsas.apartadoInversion);
  setMoney('budgetPersonalAvailable', bolsas.disponibleParaGastar);
  var historialDist = e.presupuesto.slice()
    .sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); });
  var pagDist = paginar(historialDist, UI.paginaDistribuciones, UI.porPagina);
  UI.paginaDistribuciones = pagDist.pagina;
  $('budgetHistoryBody').innerHTML = pagDist.items.length ? pagDist.items
    .map(function(b){
      return '<tr><td>' + esc(b.date) + '</td><td>' + esc(etiquetaCategoria(b.type, 'income')) +
        '</td><td class="money">' + fmtMXN(b.amount) + '</td>' +
        '<td class="money">' + fmtMXN(b.essentials) + '</td><td class="money">' + fmtMXN(b.personal) + '</td>' +
        '<td class="money">' + fmtMXN(b.investment) + '</td><td class="money">' + fmtMXN(b.ppr) + '</td>' +
        '<td class="money">' + fmtMXN(b.nuGbm) + '</td>' +
        '<td><button class="btn btn-danger btn-sm" data-accion="borrar-distribucion" data-id="' + esc(b.id) + '" type="button">🗑️</button></td></tr>';
    }).join('') : '<tr><td colspan="9" class="empty-state">Sin distribuciones todavía.</td></tr>';
  renderPaginacion('budgetHistoryPagination', pagDist.pagina, pagDist.totalPaginas, function(n){
    UI.paginaDistribuciones = n; renderPresupuesto(); aplicarPrivacidad();
  });
}
/* ===== FIN: renderPresupuesto ===== */

/* ===== INICIO: renderMetas ===== */
function renderMetas(){
  var e = DB.estado;
  if (!e.metasAhorro.length){
    $('savingsGoalsList').innerHTML = '<p class="muted" style="text-align:center;padding:20px;">No hay metas de ahorro definidas. ¡Crea tu primera meta o usa la plantilla del carro!</p>';
    return;
  }
  $('savingsGoalsList').innerHTML = e.metasAhorro.map(function(meta){
    var r = gfResumenMeta(e, meta);
    var abonos = (e.abonosMeta || []).filter(function(a){ return String(a.metaId) === String(meta.id); });
    return '<div class="goal-card">' +
      '<div class="budget-line-head"><strong>' + esc(meta.name) + '</strong>' +
      '<span class="badge ' + (r.completada ? 'badge-excellent' : 'badge-investment') + '">' +
      (r.completada ? '✅ Completada' : r.avancePct.toFixed(1) + '%') + '</span></div>' +
      '<div class="savings-progress"><div class="savings-progress-bar" style="width:' + r.avancePct + '%;"></div></div>' +
      '<div class="monthly-breakdown">' +
      '<div class="monthly-item"><div class="monthly-item-label">Objetivo</div><div class="monthly-item-value money">' + fmtMXN(r.objetivo) + '</div></div>' +
      '<div class="monthly-item"><div class="monthly-item-label">Ahorrado</div><div class="monthly-item-value money">' + fmtMXN(r.ahorrado) + '</div></div>' +
      '<div class="monthly-item"><div class="monthly-item-label">Falta</div><div class="monthly-item-value money">' + fmtMXN(r.falta) + '</div></div>' +
      '<div class="monthly-item"><div class="monthly-item-label">Apartar / mes</div><div class="monthly-item-value money">' + fmtMXN(r.mensual) + '</div></div>' +
      '<div class="monthly-item"><div class="monthly-item-label">Por nómina (' + esc(r.frecuencia) + ')</div><div class="monthly-item-value money">' + fmtMXN(r.porNomina) + '</div></div>' +
      '<div class="monthly-item"><div class="monthly-item-label">Fecha objetivo</div><div class="monthly-item-value">' + esc(r.fechaMeta || '—') + '</div></div>' +
      '</div>' +
      '<p class="small">Reparto: <strong>' + gfNum(meta.pctBase) + '% base</strong> (' + fmtMXN(r.desdeBase) + '/mes · ' +
      fmtMXN(r.porNominaBase) + '/nómina) + <strong>' + gfNum(meta.pctPersonal) + '% personal</strong> (' +
      fmtMXN(r.desdePersonal) + '/mes · ' + fmtMXN(r.porNominaPersonal) + '/nómina).</p>' +
      (r.atraso > 0 && !r.completada
        ? '<div class="advice-item bad">Vas atrasado ' + fmtMXN(r.atraso) + ' contra lo esperado a hoy. ' +
          'Apartando ' + fmtMXN(r.mensual) + ' al mes desde ahora llegas en la fecha objetivo.</div>'
        : (!r.completada ? '<div class="advice-item good">Vas al ritmo necesario para llegar en ' + esc(r.fechaMeta || 'tu fecha') + '.</div>' : '')) +
      (abonos.length ? '<p class="small muted">' + abonos.length + ' abono(s) registrado(s). Último: ' +
        esc(abonos[abonos.length-1].date) + ' por ' + fmtMXN(abonos[abonos.length-1].amount) + '.</p>' : '') +
      '<div class="toolbar">' +
      '<button class="btn btn-success btn-sm" data-accion="abonar-meta" data-id="' + esc(meta.id) + '" type="button">💵 Abonar</button>' +
      '<button class="btn btn-primary btn-sm" data-accion="editar-meta" data-id="' + esc(meta.id) + '" type="button">✏️ Editar</button>' +
      '<button class="btn btn-danger btn-sm" data-accion="borrar-meta" data-id="' + esc(meta.id) + '" type="button">🗑️ Eliminar</button>' +
      '</div></div>';
  }).join('');
}
/* ===== FIN: renderMetas ===== */

/* ===== INICIO: renderReportes ===== */
function renderReportes(){
  var e = DB.estado;
  var alertas = gfAlertas(e);
  $('financialAlerts').innerHTML = alertas.length ? alertas.map(function(a){
    return '<div class="alert alert-' + a.nivel + '"><span>' + esc(a.texto) + '</span></div>';
  }).join('') : '<div class="alert alert-success"><span>✅ Sin alertas por ahora: tarjeta, deudas y presupuestos en orden.</span></div>';
  renderConsejosEn('consejosCompletos', 0);

  var anioRep = UI.anioSeleccionado;
  var a = anioRep === 'all' ? gfAnalisisFinanciero(e)
    : gfAnalisisFinanciero(e, anioRep + '-01-01', anioRep + '-12-31');
  setText('reportYearNote', anioRep === 'all'
    ? 'Análisis acumulado de todos los años (sincronizado con Contabilidad).'
    : 'Análisis solo de ' + anioRep + ' (sincronizado con el desglose de Contabilidad). ' +
      'Los consejos y la supervivencia siguen usando tu comportamiento reciente completo.');
  setText('analysisROI', fmtPct(a.investments.roi));
  setText('analysisEfficiency', fmtPct(a.ratios.efficiencyRatio));
  setText('analysisSavingsRate', fmtPct(a.balance.savingsRate));
  setText('analysisDeficitMonths', a.ratios.deficitMonths + ' / ' + a.ratios.totalMonths);
  setMoney('analysisVolatility', a.ratios.volatility);
  setText('analysisHealthScore', a.healthScore + '/100');
  var ingresosTipo = GF_CATEGORIAS_INGRESO
    .map(function(c){ return {etiqueta:c.etiqueta, monto:a.income.byCategory[c.valor] || 0}; })
    .filter(function(x){ return x.monto > 0; });
  $('analysisIncomeByType').innerHTML =
    '<h4>💰 Ingresos por tipo' + (anioRep === 'all' ? ' (acumulado)' : ' en ' + esc(anioRep)) + '</h4>' +
    (ingresosTipo.length ? ingresosTipo.map(function(x){
      return '<div class="portfolio-metric"><span class="portfolio-metric-label">' + esc(x.etiqueta) +
        '</span><span class="portfolio-metric-value money">' + fmtMXN(x.monto) + '</span></div>';
    }).join('') : '<p class="muted">Sin ingresos en este periodo.</p>');
  $('analysisRecommendations').innerHTML =
    '<div class="financial-health-indicator ' +
    (a.healthScore >= 60 ? 'health-good' : a.healthScore >= 40 ? 'health-warning' : 'health-danger') +
    '"><strong>Salud financiera: ' + esc(a.healthStatus) + ' (' + a.healthScore + '/100)</strong></div>' +
    a.recommendations.map(function(r){
      return '<div class="advice-item ' + (r.priority === 'Crítica' || r.priority === 'Alta' ? 'bad' : 'info') +
        '"><strong>[' + esc(r.priority) + '] ' + esc(r.category) + ':</strong> ' + esc(r.message) +
        '<br><span class="small">' + esc(r.action) + '</span></div>';
    }).join('');

  var red = a.expenseAnalysis;
  $('expenseReductionAnalysis').innerHTML = red.categories.length
    ? '<div class="expense-reduction-card"><div class="expense-reduction-title">Categorías con mayor gasto</div>' +
      red.categories.slice(0, 6).map(function(c){
        return '<div class="expense-category-item"><div class="expense-category-info">' +
          '<div class="expense-category-name">' + esc(etiquetaCategoria(c.category, 'expense')) + '</div>' +
          '<div class="expense-category-stats">' + c.percentageOfIncome.toFixed(1) + '% de tus ingresos · promedio mensual ' + fmtMXN(c.average) + '</div></div>' +
          '<div class="expense-category-amount money">' + fmtMXN(c.amount) + '</div></div>';
      }).join('') +
      (red.totalPotentialSavings > 0
        ? '<div class="savings-potential">💡 Si reduces 20% en tus categorías objetivo podrías ahorrar <strong>' +
          fmtMXN(red.totalPotentialSavings) + '</strong> en el periodo analizado.</div>' : '') +
      red.reductionTargets.slice(0, 3).map(function(t){
        return '<div class="advice-item"><strong>' + esc(etiquetaCategoria(t.category, 'expense')) + ':</strong> ' +
          esc(t.recommendation) + ' Ahorro potencial: ' + fmtMXN(t.potentialSavings) + '.</div>';
      }).join('') + '</div>'
    : '<p class="muted">Registra gastos para ver dónde puedes reducir.</p>';

  grafica('financialAnalysisChart', {chart:{type:'column'},
    xAxis:{categories: a.meses.map(gfNombreMes)},
    yAxis:{title:{text:'MXN'}},
    tooltip:{shared:true, valuePrefix:'$'},
    series:[
      {name:'Ingresos', color:'#4cc9f0', data:a.meses.map(function(m){ return Math.round(a.monthlyAnalysis[m].income); })},
      {name:'Gastos', color:'#ef233c', data:a.meses.map(function(m){ return Math.round(a.monthlyAnalysis[m].expense); })},
      {name:'Balance', type:'spline', color:'#4361ee', data:a.meses.map(function(m){ return Math.round(a.monthlyAnalysis[m].balance); })}
    ]});
  $('financialInsights').innerHTML =
    '<div class="portfolio-metric"><span class="portfolio-metric-label">Ingreso mensual promedio</span><span class="portfolio-metric-value money">' + fmtMXN(a.income.averageMonthly) + '</span></div>' +
    '<div class="portfolio-metric"><span class="portfolio-metric-label">Gasto mensual promedio</span><span class="portfolio-metric-value money">' + fmtMXN(a.expenses.averageMonthly) + '</span></div>' +
    '<div class="portfolio-metric"><span class="portfolio-metric-label">Balance neto total</span><span class="portfolio-metric-value money ' + claseSigno(a.balance.net) + '">' + fmtMXN(a.balance.net) + '</span></div>' +
    '<div class="portfolio-metric"><span class="portfolio-metric-label">Meses con déficit</span><span class="portfolio-metric-value">' + a.ratios.deficitMonths + ' de ' + a.ratios.totalMonths + '</span></div>';

  var hoy = gfHoy();
  var mes = gfMesDe(hoy);
  var dia = parseInt(hoy.slice(8,10), 10);
  var diasMes = gfDiasEnMes(mes);
  var hace7 = new Date(hoy + 'T12:00:00'); hace7.setDate(hace7.getDate() - 6);
  var desde7 = hace7.getFullYear() + '-' + String(hace7.getMonth()+1).padStart(2,'0') + '-' + String(hace7.getDate()).padStart(2,'0');
  var flujoSemana = e.transacciones.filter(function(t){ return t.date >= desde7 && t.date <= hoy; })
    .reduce(function(s,t){ return s + (t.type === 'income' ? gfNum(t.amount) : -gfNum(t.amount)); }, 0);
  var liquidez = gfLiquidez(e);
  setMoney('weeklyMinimum', liquidez.referenciaMensual / 4.33);
  setMoney('thisWeekFlow', flujoSemana);
  $('thisWeekFlow').className = 'kpi-value money ' + claseSigno(flujoSemana);
  setText('daysRemaining', diasMes - dia);
  setText('financialStatus', a.healthStatus);
  $('survivalAnalysis').innerHTML = '<p class="small muted">Tu gasto base de referencia es ' +
    fmtMXN(liquidez.referenciaMensual) + ' al mes; necesitas al menos ' +
    fmtMXN(liquidez.referenciaMensual / 4.33) + ' por semana para cubrirlo. ' +
    'Fondo de emergencia ' + (liquidez.fondoEsManual ? 'capturado' : 'estimado') +
    ' (sin contar GBM ni PPR, que van a largo plazo): ' +
    '<span class="money">' + fmtMXN(liquidez.fondoContado) + '</span>, ' +
    liquidez.mesesCubiertos.toFixed(1) + ' meses cubiertos.</p>';
}
/* ===== FIN: renderReportes ===== */

/* ===== INICIO: renderAjustes ===== */
function resumenDatosHTML(){
  return '<div class="table-wrap"><table style="min-width:0;"><tbody>' +
    GF_COLECCIONES.map(function(c){
      return '<tr><td>' + esc(ETIQUETAS_COLECCION[c] || c) + '</td><td><strong>' + DB.estado[c].length + '</strong></td></tr>';
    }).join('') + '</tbody></table></div>';
}
function renderAjustes(){
  var cfg = DB.estado.config;
  $('cfgCorteDia').value = cfg.corteDia;
  $('cfgPagoDia').value = cfg.pagoDia;
  $('cfgFrecuenciaNomina').value = cfg.frecuenciaNomina;
  $('cfgMesesEmergencia').value = cfg.mesesEmergencia;
  /* Saldo real líquido opcional: vacío = estimado. */
  $('cfgSaldoLiquidoReal').value =
    (cfg.saldoLiquidoReal === null || cfg.saldoLiquidoReal === undefined)
      ? '' : cfg.saldoLiquidoReal;
  $('cfgSaldoLiquidoNota').textContent =
    (cfg.saldoLiquidoReal === null || cfg.saldoLiquidoReal === undefined)
      ? 'Ahora mismo tu fondo se estima desde tu historial, excluyendo GBM y PPR.'
      : 'Saldo real capturado' + (cfg.saldoLiquidoRealFecha
          ? ' el ' + gfFechaLarga(cfg.saldoLiquidoRealFecha) : '') +
        '. Ese monto manda como fondo contado.';
  $('cfgPctBase').value = cfg.distribucion.base;
  $('cfgPctPersonal').value = cfg.distribucion.personal;
  $('cfgPctInversion').value = cfg.distribucion.inversion;
  $('cfgPctPpr').value = cfg.distribucion.ppr;
  $('cfgPctNuGbm').value = cfg.distribucion.nuGbm;
  actualizarNotaDistribucion();
  $('dataSummary').innerHTML = '<h4>Datos guardados en este navegador</h4>' + resumenDatosHTML();
}
function actualizarNotaDistribucion(){
  var suma = gfNum($('cfgPctBase').value) + gfNum($('cfgPctPersonal').value) + gfNum($('cfgPctInversion').value);
  var sumaInv = gfNum($('cfgPctPpr').value) + gfNum($('cfgPctNuGbm').value);
  $('cfgDistribucionNota').textContent =
    'Base + personales + inversión = ' + suma + '% (debe ser 100%). ' +
    'PPR + Nu/GBM = ' + sumaInv + '% de la nómina (debe igualar el % de inversión).';
  $('cfgDistribucionNota').style.color = (suma === 100 && sumaInv === gfNum($('cfgPctInversion').value)) ? 'var(--success-dark)' : 'var(--danger)';
}
/* ===== FIN: renderAjustes ===== */

/* ============================================================
   INICIO: formularios — inversión
   ============================================================ */
function actualizarFormularioInversion(){
  var tipo = $('investmentType').value;
  var esGBM = tipo === 'gbm';
  $('stockFields').style.display = esGBM ? 'block' : 'none';
  $('normalInvestmentFields').style.display = esGBM ? 'none' : 'grid';
  if (esGBM && !$('investmentPlatform').value) $('investmentPlatform').value = 'gbm';
  calcularInversionUI();
}
function sugerirTickerUI(){
  var ticker = $('stockName').value.trim().toUpperCase();
  if (!ticker){ setText('tickerSuggestion', ''); return; }
  var s = gfClasificarTicker(ticker);
  $('assetClass').value = s.clase;
  $('paysDividend').value = s.paga ? 'true' : 'false';
  $('dividendFrequencyInv').value = s.frecuencia;
  setText('tickerSuggestion', 'Sugerencia para ' + ticker + ': ' + s.clase +
    (s.paga ? ', paga dividendos (' + etiquetaFrecuencia(s.frecuencia) + ')' : ', no paga dividendos (acumulativo)') +
    '. Puedes cambiarlo.');
}
function calcularInversionUI(){
  var monto = gfNum($('investmentAmount').value);
  var tipo = $('investmentType').value;
  if (tipo === 'gbm'){
    var precio = gfNum($('stockPrice').value);
    var cantidad = gfNum($('stockQuantity').value);
    if (precio > 0 && cantidad > 0 && monto === 0){
      monto = Math.round(precio * cantidad * 100) / 100;
      $('investmentAmount').value = monto;
    }
    var comision = monto * gfNum($('gbmCommission').value) / 100;
    setText('calculatedTax', fmtMXN(0));
    setText('calculatedEarnings', 'Según precio de mercado');
    setText('calculatedNet', 'Según precio de mercado');
    setText('calculatedCommission', fmtMXN(comision));
    $('compoundInterestInfo').style.display = 'none';
    return;
  }
  var plazo = gfNum($('investmentTerm').value) || 365;
  var tasa = gfNum($('investmentRate').value);
  var c = gfInteresCompuesto(monto, tasa, plazo);
  setText('calculatedTax', fmtMXN(c.isr));
  setText('calculatedEarnings', fmtMXN(c.earnings));
  setText('calculatedNet', fmtMXN(c.netEarnings));
  setText('calculatedCommission', fmtMXN(0));
  $('compoundInterestInfo').style.display = monto > 0 && tasa > 0 ? 'block' : 'none';
  setText('dailyRate', c.dailyRate.toFixed(4) + '%');
  setText('compoundFinalAmount', fmtMXN(c.finalAmount));
  setText('effectiveAnnualRate', c.effectiveAnnualRate.toFixed(2) + '%');
}
function abrirInversion(id){
  var inv = id ? DB.buscar('inversiones', id) : null;
  setText('investmentModalTitle', inv ? '✏️ Editar Inversión' : '📈 Nueva Inversión');
  $('investmentId').value = inv ? inv.id : '';
  $('investmentDate').value = inv ? inv.date : gfHoy();
  $('investmentType').value = inv ? inv.type : '';
  $('investmentPlatform').value = inv ? inv.platform : '';
  $('investmentAmount').value = inv ? inv.amount : '';
  $('investmentTerm').value = inv && inv.term ? inv.term : '';
  $('investmentRate').value = inv && inv.rate ? inv.rate : '';
  $('stockName').value = inv ? inv.stockName : '';
  $('stockPrice').value = inv && inv.stockPrice ? inv.stockPrice : '';
  $('stockQuantity').value = inv && inv.quantity ? inv.quantity : '';
  $('gbmCommission').value = inv && inv.commissionRate ? String(inv.commissionRate) : '0.25';
  $('assetClass').value = inv ? (inv.assetClass || 'Acción') : 'Acción';
  $('paysDividend').value = inv && inv.paysDividend ? 'true' : 'false';
  $('dividendFrequencyInv').value = inv ? (inv.dividendFrequency || 'no_paga') : 'no_paga';
  $('yieldPct').value = inv && inv.yieldPct ? inv.yieldPct : '';
  $('currentPriceInv').value = inv && inv.currentPrice ? inv.currentPrice : '';
  $('investmentStatus').value = inv ? inv.status : 'active';
  setText('tickerSuggestion', '');
  actualizarFormularioInversion();
  abrirModal('investmentModal');
}
function guardarInversionUI(){
  var tipo = $('investmentType').value;
  var monto = gfNum($('investmentAmount').value);
  if (!$('investmentDate').value || !tipo || !$('investmentPlatform').value || monto <= 0){
    toast('Completa fecha, tipo, plataforma y monto mayor a cero.', 'warning'); return;
  }
  var esGBM = tipo === 'gbm';
  var ticker = $('stockName').value.trim().toUpperCase();
  if (esGBM && (!ticker || gfNum($('stockPrice').value) <= 0 || gfNum($('stockQuantity').value) <= 0)){
    toast('Para GBM captura ticker, precio y cantidad.', 'warning'); return;
  }
  var plazo = gfNum($('investmentTerm').value);
  var tasa = gfNum($('investmentRate').value);
  var calculo = esGBM ? {earnings:0, isr:0} : gfInteresCompuesto(monto, tasa, plazo || 365);
  var comisionRate = esGBM ? gfNum($('gbmCommission').value) : 0;
  var registro = gfNormalizarInversion({
    id: $('investmentId').value || undefined,
    date: $('investmentDate').value, type: tipo, platform: $('investmentPlatform').value,
    amount: monto, term: plazo, rate: tasa,
    earnings: calculo.earnings, isr: calculo.isr,
    stockName: esGBM ? ticker : '', stockPrice: esGBM ? gfNum($('stockPrice').value) : 0,
    quantity: esGBM ? gfNum($('stockQuantity').value) : 0,
    commissionRate: comisionRate, commission: monto * comisionRate / 100,
    status: $('investmentStatus').value,
    assetClass: esGBM ? $('assetClass').value : 'Fija',
    paysDividend: esGBM ? $('paysDividend').value === 'true' : false,
    dividendFrequency: esGBM ? $('dividendFrequencyInv').value : 'no_paga',
    yieldPct: esGBM ? gfNum($('yieldPct').value) : 0,
    currentPrice: esGBM ? gfNum($('currentPriceInv').value) : 0,
    priceUpdatedAt: gfNum($('currentPriceInv').value) > 0 ? new Date().toISOString() : null
  });
  if (registro.currentPrice > 0 && registro.stockName){
    DB.estado.precios[registro.stockName] = {precio: registro.currentPrice, fecha: new Date().toISOString()};
  }
  DB.guardarRegistro('inversiones', registro);
  cerrarModal('investmentModal');
  refrescarTodo();
  toast('Inversión guardada.', 'success');
}
/* ===== FIN: formularios — inversión ===== */

/* ===== INICIO: formularios — ingreso y distribución en bolsas =====
   Qué hace: nómina, tiempo extra, prima dominical y trabajos
   independientes traen el interruptor «Distribuir en bolsas
   50/30/20» activado por defecto; dividendos/ventas/otros/
   inversiones lo traen apagado pero activable. La distribución
   se guarda ligada por transactionId con el tipo real de
   ingreso: editar no duplica, y apagar el interruptor al
   editar elimina la distribución ligada. */
function actualizarPreviewNomina(opciones){
  opciones = opciones || {};
  var categoria = $('incomeCategory').value;
  if (opciones.reiniciarInterruptor){
    $('incomeDistribuye').checked = categoria ? gfDistribuyePorDefecto(categoria) : false;
  }
  var distribuye = $('incomeDistribuye').checked;
  $('distFields').style.display = distribuye ? 'block' : 'none';
  if (!distribuye || opciones.preservarMontos){
    if (distribuye) verificarDistribucionUI();
    return;
  }
  var monto = gfNum($('incomeAmount').value);
  var d = DB.estado.config.distribucion;
  $('distBase').value = (monto * d.base / 100).toFixed(2);
  $('distPersonal').value = (monto * d.personal / 100).toFixed(2);
  $('distInversion').value = (monto * d.inversion / 100).toFixed(2);
  $('distPpr').value = (monto * d.ppr / 100).toFixed(2);
  $('distNuGbm').value = (monto * d.nuGbm / 100).toFixed(2);
  verificarDistribucionUI();
}
function verificarDistribucionUI(){
  var monto = gfNum($('incomeAmount').value);
  var suma = gfNum($('distBase').value) + gfNum($('distPersonal').value) + gfNum($('distInversion').value);
  var sumaInv = gfNum($('distPpr').value) + gfNum($('distNuGbm').value);
  var ok = Math.abs(suma - monto) < 0.02;
  $('distCheck').textContent = 'Base + personales + inversión = ' + fmtMXN(suma) +
    ' de ' + fmtMXN(monto) + (ok ? ' ✅' : ' ⚠️ debe igualar el ingreso') +
    ' · PPR + Nu/GBM = ' + fmtMXN(sumaInv) + '. Disponible para gastar: ' +
    fmtMXN(gfNum($('distBase').value) + gfNum($('distPersonal').value)) + '.';
  $('distCheck').style.color = ok ? 'var(--success-dark)' : 'var(--danger)';
}
function abrirIngreso(id){
  var t = id ? DB.buscar('transacciones', id) : null;
  setText('incomeModalTitle', t ? '✏️ Editar Ingreso' : '💰 Registrar Ingreso');
  $('incomeId').value = t ? t.id : '';
  $('incomeDate').value = t ? t.date : gfHoy();
  $('incomeCategory').value = t ? gfNormalizarCategoriaIngreso(t.category) : '';
  $('incomeDescription').value = t ? t.description : '';
  $('incomeAmount').value = t ? t.amount : '';
  var existente = t ? DB.estado.presupuesto.find(function(b){
    return b.transactionId && String(b.transactionId) === String(t.id);
  }) : null;
  $('incomeDistribuye').checked = existente ? true
    : (t && t.distribuyeBolsas !== null && t.distribuyeBolsas !== undefined)
      ? !!t.distribuyeBolsas
      : (t ? gfDistribuyePorDefecto(t.category) : false);
  if (existente){
    /* Precarga la distribución ya guardada para no perder un
       reparto personalizado al editar solo la descripción. */
    $('distBase').value = gfNum(existente.essentials).toFixed(2);
    $('distPersonal').value = gfNum(existente.personal).toFixed(2);
    $('distInversion').value = gfNum(existente.investment).toFixed(2);
    $('distPpr').value = gfNum(existente.ppr).toFixed(2);
    $('distNuGbm').value = gfNum(existente.nuGbm).toFixed(2);
    actualizarPreviewNomina({preservarMontos:true});
  } else {
    actualizarPreviewNomina({});
  }
  abrirModal('incomeModal');
}
function guardarIngresoUI(){
  var monto = gfNum($('incomeAmount').value);
  if (!$('incomeDate').value || !$('incomeCategory').value || monto <= 0){
    toast('Completa fecha, categoría y monto mayor a cero.', 'warning'); return;
  }
  var categoria = gfNormalizarCategoriaIngreso($('incomeCategory').value);
  var distribuye = $('incomeDistribuye').checked;
  if (distribuye){
    var suma = gfNum($('distBase').value) + gfNum($('distPersonal').value) + gfNum($('distInversion').value);
    if (Math.abs(suma - monto) >= 0.02){
      toast('La distribución debe sumar exactamente el ingreso (' + fmtMXN(monto) + ').', 'warning'); return;
    }
  }
  var id = $('incomeId').value || gfId();
  DB.guardarRegistro('transacciones', gfNormalizarTransaccion({
    id:id, date:$('incomeDate').value, type:'income',
    category:categoria, description:$('incomeDescription').value, amount:monto,
    distribuyeBolsas:distribuye
  }));
  var existente = DB.estado.presupuesto.find(function(b){
    return b.transactionId && String(b.transactionId) === String(id);
  });
  if (distribuye){
    DB.guardarRegistro('presupuesto', gfNormalizarPresupuesto({
      id: existente ? existente.id : undefined,
      date:$('incomeDate').value, type:categoria, amount:monto,
      essentials:gfNum($('distBase').value), personal:gfNum($('distPersonal').value),
      investment:gfNum($('distInversion').value), ppr:gfNum($('distPpr').value),
      nuGbm:gfNum($('distNuGbm').value), transactionId:id
    }));
    toast(etiquetaCategoria(categoria, 'income') + ' registrado. Inversión apartada: ' +
      fmtMXN(gfNum($('distInversion').value)) + ' · Disponible: ' +
      fmtMXN(gfNum($('distBase').value) + gfNum($('distPersonal').value)), 'success');
  } else {
    if (existente) DB.eliminar('presupuesto', existente.id);
    toast('Ingreso guardado sin distribución en bolsas.', 'success');
  }
  cerrarModal('incomeModal');
  refrescarTodo();
}
/* ===== FIN: formularios — ingreso ===== */

/* ===== INICIO: formularios — gasto ===== */
function actualizarInfoGasto(){
  var categoria = $('expenseCategory').value;
  var metodo = $('expensePaymentMethod').value;
  var fecha = $('expenseDate').value || gfHoy();
  $('debtPaymentFields').style.display = categoria === 'deudas' ? 'block' : 'none';
  if (metodo === 'tarjeta_credito'){
    var corte = gfCorteDeFecha(fecha, DB.estado.config.corteDia);
    var limite = gfFechaLimitePago(corte, DB.estado.config.pagoDia);
    $('cardCycleInfo').style.display = 'block';
    $('cardCycleInfo').innerHTML = '💳 Este cargo entra al corte del <strong>' + esc(corte) +
      '</strong> y se paga a más tardar el <strong>' + esc(limite) + '</strong> (' +
      gfDiasEntre(fecha, limite) + ' días de financiamiento si liquidas el total).';
  } else {
    $('cardCycleInfo').style.display = 'none';
  }
  var presupuesto = DB.estado.config.presupuestos[categoria];
  var monto = gfNum($('expenseAmount').value);
  if (presupuesto && presupuesto.activo && gfNum(presupuesto.monto) > 0){
    var mes = gfMesDe(fecha);
    var gastado = DB.estado.transacciones.filter(function(t){
      return t.type === 'expense' && t.category === categoria && gfMesDe(t.date) === mes &&
        String(t.id) !== String($('expenseId').value);
    }).reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
    if (gastado + monto > gfNum(presupuesto.monto)){
      $('budgetWarning').style.display = 'block';
      setText('budgetWarningText', 'Con este gasto llevarías ' + fmtMXN(gastado + monto) +
        ' de ' + fmtMXN(presupuesto.monto) + ' en ' + etiquetaCategoria(categoria, 'expense') + ' este mes.');
      return;
    }
  }
  $('budgetWarning').style.display = 'none';
}
function abrirGasto(id){
  var t = id ? DB.buscar('transacciones', id) : null;
  setText('expenseModalTitle', t ? '✏️ Editar Gasto' : '💸 Registrar Gasto');
  $('expenseId').value = t ? t.id : '';
  $('expenseDate').value = t ? t.date : gfHoy();
  $('expenseCategory').value = t ? t.category : '';
  $('expenseSubcategory').value = t ? (t.subcategory || '') : '';
  $('expenseBolsa').value = t ? (t.bolsa || gfBolsaDeCategoria(t.category)) : 'base';
  $('expenseDescription').value = t ? t.description : '';
  $('expenseAmount').value = t ? t.amount : '';
  $('expensePaymentMethod').value = t ? (t.paymentMethod || 'debito') : 'tarjeta_credito';
  $('expenseMakeRecurrent').checked = false;
  poblarSelectDeudas($('debtSelect'), true);
  actualizarInfoGasto();
  abrirModal('expenseModal');
}
function guardarGastoUI(){
  var monto = gfNum($('expenseAmount').value);
  if (!$('expenseDate').value || !$('expenseCategory').value || monto <= 0){
    toast('Completa fecha, categoría y monto mayor a cero.', 'warning'); return;
  }
  var metodo = $('expensePaymentMethod').value;
  var registro = gfNormalizarTransaccion({
    id: $('expenseId').value || undefined,
    date:$('expenseDate').value, type:'expense', category:$('expenseCategory').value,
    subcategory:$('expenseSubcategory').value, description:$('expenseDescription').value,
    amount:monto, paymentMethod:metodo, bolsa:$('expenseBolsa').value,
    cardCycle: metodo === 'tarjeta_credito'
      ? gfCorteDeFecha($('expenseDate').value, DB.estado.config.corteDia) : ''
  });
  DB.guardarRegistro('transacciones', registro);
  var deudaId = $('debtSelect').value;
  if ($('expenseCategory').value === 'deudas' && deudaId && !$('expenseId').value){
    try{
      gfProcesarPagoDeuda(DB.estado, deudaId, monto, $('expenseDate').value);
      DB.guardar();
    }catch(e){ toast(e.message, 'danger'); }
  }
  if ($('expenseMakeRecurrent').checked){
    DB.guardarRegistro('plantillasRecurrentes', {
      id:gfId(), name: registro.description || etiquetaCategoria(registro.category, 'expense'),
      category:registro.category, amount:monto,
      day: parseInt(registro.date.slice(8,10), 10) || 1,
      frequency:'mensual', paymentMethod:metodo, active:true
    });
    toast('Gasto guardado y plantilla recurrente creada.', 'success');
  } else {
    toast('Gasto guardado.', 'success');
  }
  cerrarModal('expenseModal');
  refrescarTodo();
}
/* ===== FIN: formularios — gasto ===== */

/* ===== INICIO: formularios — pago / liquidación de tarjeta ===== */
function poblarSelectDeudas(select, conVacio){
  var activas = DB.estado.deudas.filter(function(d){ return d.status === 'active'; });
  select.innerHTML = (conVacio ? '<option value="">Seleccionar deuda...</option>' : '') +
    activas.map(function(d){
      return '<option value="' + esc(d.id) + '">' + esc(d.description) + ' — saldo ' + fmtMXN(d.currentBalance) + '</option>';
    }).join('');
}
function poblarCiclosTarjeta(){
  var t = gfResumenTarjeta(DB.estado);
  var cortes = {};
  DB.estado.transacciones.forEach(function(tx){
    if (tx.type === 'expense' && tx.paymentMethod === 'tarjeta_credito'){
      var c = tx.cardCycle || gfCorteDeFecha(tx.date, DB.estado.config.corteDia);
      cortes[c] = (cortes[c] || 0) + gfNum(tx.amount);
    }
  });
  cortes[t.corteAnterior.corte] = cortes[t.corteAnterior.corte] || 0;
  cortes[t.periodoActual.corte] = cortes[t.periodoActual.corte] || 0;
  var lista = Object.keys(cortes).sort().reverse();
  $('paymentCardCycle').innerHTML = lista.map(function(c){
    var pagado = DB.estado.pagos.filter(function(p){
      return p.kind === 'liquidacion_tarjeta' && p.cardCycle === c;
    }).reduce(function(s,p){ return s + gfNum(p.amount); }, 0);
    var porPagar = Math.max(0, cortes[c] - pagado);
    return '<option value="' + esc(c) + '" data-porpagar="' + porPagar + '">Corte ' + esc(c) +
      ' · cargos ' + fmtMXN(cortes[c]) + ' · por pagar ' + fmtMXN(porPagar) +
      ' · límite ' + gfFechaLimitePago(c, DB.estado.config.pagoDia) + '</option>';
  }).join('');
  $('paymentCardCycle').value = t.corteAnterior.corte;
}
function actualizarFormularioPago(){
  var esTarjeta = $('paymentType').value === 'tarjeta_credito';
  $('paymentCardFields').style.display = esTarjeta ? 'block' : 'none';
  if (esTarjeta){
    var opcion = $('paymentCardCycle').selectedOptions[0];
    if (opcion && gfNum($('paymentAmount').value) === 0){
      $('paymentAmount').value = gfNum(opcion.getAttribute('data-porpagar')).toFixed(2);
    }
    if (!$('paymentDescription').value) $('paymentDescription').value = 'Pago total de tarjeta';
  }
}
function abrirPago(id, presetTarjeta){
  var p = id ? DB.buscar('pagos', id) : null;
  setText('paymentModalTitle', p ? '✏️ Editar Pago' : '💳 Registrar Pago');
  $('paymentId').value = p ? p.id : '';
  $('paymentDate').value = p ? p.date : gfHoy();
  $('paymentType').value = p ? p.paymentType : (presetTarjeta ? 'tarjeta_credito' : 'tarjeta_credito');
  $('paymentDescription').value = p ? p.description : '';
  $('paymentAmount').value = p ? p.amount : '';
  $('paymentMethod').value = p ? (p.paymentMethod || 'transferencia') : 'transferencia';
  poblarCiclosTarjeta();
  if (p && p.cardCycle) $('paymentCardCycle').value = p.cardCycle;
  poblarSelectDeudas($('paymentDebtSelect'), true);
  $('paymentDebtSelect').value = p && p.debtId ? p.debtId : '';
  actualizarFormularioPago();
  abrirModal('paymentModal');
}
function guardarPagoUI(){
  var monto = gfNum($('paymentAmount').value);
  if (!$('paymentDate').value || !$('paymentType').value || monto <= 0){
    toast('Completa fecha, tipo y monto mayor a cero.', 'warning'); return;
  }
  var esTarjeta = $('paymentType').value === 'tarjeta_credito';
  var registro = gfNormalizarPago({
    id: $('paymentId').value || undefined,
    date:$('paymentDate').value, paymentType:$('paymentType').value,
    description:$('paymentDescription').value, amount:monto,
    paymentMethod:$('paymentMethod').value,
    kind: esTarjeta ? 'liquidacion_tarjeta' : 'pago',
    cardCycle: esTarjeta ? $('paymentCardCycle').value : '',
    debtId: $('paymentDebtSelect').value || ''
  });
  DB.guardarRegistro('pagos', registro);
  if (registro.debtId && !$('paymentId').value){
    try{ gfProcesarPagoDeuda(DB.estado, registro.debtId, monto, registro.date); DB.guardar(); }
    catch(e){ toast(e.message, 'danger'); }
  }
  cerrarModal('paymentModal');
  refrescarTodo();
  toast(esTarjeta ? 'Liquidación de tarjeta registrada (sin doble conteo).' : 'Pago registrado.', 'success');
}
/* ===== FIN: formularios — pago ===== */

/* ===== INICIO: formularios — deuda ===== */
function calcularDeudaUI(){
  var monto = gfNum($('debtAmount').value);
  var plazo = gfNum($('debtTerm').value);
  var mensual = gfNum($('debtMonthlyPayment').value);
  if (monto > 0 && plazo > 0 && mensual === 0){
    var tasaMensual = gfNum($('debtInterestRate').value) / 100 / 12;
    mensual = tasaMensual > 0
      ? monto * tasaMensual / (1 - Math.pow(1 + tasaMensual, -plazo))
      : monto / plazo;
    $('debtMonthlyPayment').value = mensual.toFixed(2);
  }
  setText('calculatedDebtAmount', fmtMXN(monto));
  setText('calculatedDebtTerm', plazo + ' meses');
  setText('calculatedMonthlyPayment', fmtMXN(mensual));
  setText('calculatedTotalPayment', fmtMXN(mensual * plazo));
  setText('calculatedTotalInterest', fmtMXN(Math.max(0, mensual * plazo - monto)));
}
function abrirDeuda(id, presetSeguro){
  var d = id ? DB.buscar('deudas', id) : null;
  setText('debtModalTitle', d ? '✏️ Editar Deuda' : '🏦 Registrar Nueva Deuda');
  $('debtId').value = d ? d.id : '';
  $('debtDate').value = d ? d.registrationDate : gfHoy();
  $('debtType').value = d ? d.debtType : (presetSeguro ? 'seguro_carro' : 'otros');
  $('debtDescription').value = d ? d.description : (presetSeguro ? 'Seguro del carro (renovación anual)' : '');
  $('debtAmount').value = d ? d.originalAmount : (presetSeguro ? 13200 : '');
  $('debtCurrentBalance').value = d ? d.currentBalance : (presetSeguro ? 13200 : '');
  $('debtTerm').value = d ? d.termMonths : (presetSeguro ? 12 : '');
  $('debtMonthlyPayment').value = d ? d.monthlyPayment : (presetSeguro ? 1100 : '');
  $('debtInterestRate').value = d ? d.interestRate : 0;
  $('debtPaymentDay').value = d && d.paymentDay ? d.paymentDay : '';
  $('debtChargedToCard').checked = d ? !!d.cargadaATarjeta : !!presetSeguro;
  $('debtStatus').value = d ? d.status : 'active';
  calcularDeudaUI();
  abrirModal('debtModal');
}
function guardarDeudaUI(){
  var monto = gfNum($('debtAmount').value);
  var plazo = gfNum($('debtTerm').value);
  if (!$('debtDate').value || !$('debtDescription').value.trim() || monto <= 0 || plazo <= 0){
    toast('Completa fecha, descripción, monto y plazo.', 'warning'); return;
  }
  var saldo = $('debtCurrentBalance').value === '' ? monto : gfNum($('debtCurrentBalance').value);
  var tipo = $('debtType').value;
  DB.guardarRegistro('deudas', gfNormalizarDeuda({
    id: $('debtId').value || undefined,
    registrationDate:$('debtDate').value, debtType:tipo,
    description:$('debtDescription').value.trim(), originalAmount:monto,
    termMonths:plazo, interestRate:gfNum($('debtInterestRate').value),
    monthlyPayment:gfNum($('debtMonthlyPayment').value), currentBalance:saldo,
    status: saldo <= 0.005 ? 'paid' : $('debtStatus').value,
    dueDate: gfSumarMeses($('debtDate').value, Math.round(plazo)),
    paymentDay: gfNum($('debtPaymentDay').value) || null,
    cargadaATarjeta: $('debtChargedToCard').checked,
    esSeguroCarro: tipo === 'seguro_carro'
  }));
  cerrarModal('debtModal');
  refrescarTodo();
  toast('Deuda guardada.', 'success');
}
/* ===== FIN: formularios — deuda ===== */

/* ===== INICIO: formularios — venta y dividendo ===== */
function poblarInversionesGBM(select, valor){
  var lista = DB.estado.inversiones.filter(function(i){ return i.stockName && i.status === 'active'; });
  select.innerHTML = lista.length ? lista.map(function(i){
    return '<option value="' + esc(i.id) + '">' + esc(i.stockName) + ' · ' + esc(i.assetClass || '') +
      ' · ' + esc(i.quantity) + ' títulos · compra ' + esc(i.date) + '</option>';
  }).join('') : '<option value="">Sin inversiones GBM activas</option>';
  if (valor) select.value = valor;
}
function actualizarVentaUI(){
  var inv = DB.buscar('inversiones', $('saleInvestment').value);
  var precio = gfNum($('salePrice').value);
  var cantidad = gfNum($('quantitySold').value);
  if (!inv){
    setText('availableQuantity', 'Primero registra una compra GBM.');
    return;
  }
  var vendidas = DB.estado.ventas.filter(function(v){ return String(v.investmentId) === String(inv.id); })
    .reduce(function(s,v){ return s + gfNum(v.quantitySold); }, 0);
  var disponible = Math.max(0, gfNum(inv.quantity) - vendidas);
  setText('availableQuantity', 'Disponibles de esta compra: ' + disponible + ' títulos.');
  setText('purchaseDate', inv.date);
  setText('originalPrice', fmtMXN(inv.stockPrice));
  setText('currentSalePrice', fmtMXN(precio));
  var bruto = (precio - gfNum(inv.stockPrice)) * cantidad;
  var comision = precio * cantidad * gfNum(inv.commissionRate) / 100;
  setText('totalProfitLoss', fmtMXN(bruto));
  setText('profitPercentage', gfNum(inv.stockPrice) > 0
    ? ((precio - gfNum(inv.stockPrice)) / gfNum(inv.stockPrice) * 100).toFixed(2) + '%' : '0%');
  setText('saleCommissionAmount', fmtMXN(comision));
  setText('netProfit', fmtMXN(bruto - comision));
}
function abrirVenta(id, inversionId){
  var v = id ? DB.buscar('ventas', id) : null;
  setText('saleModalTitle', v ? '✏️ Editar Venta' : '💰 Venta de Acciones');
  $('saleId').value = v ? v.id : '';
  poblarInversionesGBM($('saleInvestment'), v ? v.investmentId : inversionId);
  $('saleDate').value = v ? v.saleDate : gfHoy();
  $('salePrice').value = v ? v.salePrice : '';
  $('quantitySold').value = v ? v.quantitySold : '';
  actualizarVentaUI();
  abrirModal('saleModal');
}
function guardarVentaUI(){
  var inv = DB.buscar('inversiones', $('saleInvestment').value);
  var precio = gfNum($('salePrice').value);
  var cantidad = gfNum($('quantitySold').value);
  if (!inv || precio <= 0 || cantidad <= 0 || !$('saleDate').value){
    toast('Selecciona la inversión y captura fecha, precio y cantidad.', 'warning'); return;
  }
  var bruto = (precio - gfNum(inv.stockPrice)) * cantidad;
  var comision = precio * cantidad * gfNum(inv.commissionRate) / 100;
  DB.guardarRegistro('ventas', gfNormalizarVenta({
    id: $('saleId').value || undefined, investmentId: inv.id,
    saleDate:$('saleDate').value, salePrice:precio, quantitySold:cantidad,
    profitLoss: bruto - comision,
    profitPercentage: gfNum(inv.stockPrice) > 0
      ? (precio - gfNum(inv.stockPrice)) / gfNum(inv.stockPrice) * 100 : 0,
    saleCommission: comision
  }));
  var vendidas = DB.estado.ventas.filter(function(v){ return String(v.investmentId) === String(inv.id); })
    .reduce(function(s,v){ return s + gfNum(v.quantitySold); }, 0);
  if (vendidas >= gfNum(inv.quantity)){
    inv.status = 'sold'; inv.saleDate = $('saleDate').value; inv.salePrice = precio;
    DB.guardar();
  }
  cerrarModal('saleModal');
  refrescarTodo();
  toast('Venta registrada. Ganancia neta: ' + fmtMXN(bruto - comision), 'success');
}
function actualizarDividendoUI(){
  var inv = DB.buscar('inversiones', $('dividendInvestment').value);
  var monto = gfNum($('dividendAmount').value);
  if (!inv){ setText('dividendPurchaseDate', '--'); return; }
  var acumulado = DB.estado.dividendos.filter(function(d){ return String(d.investmentId) === String(inv.id); })
    .reduce(function(s,d){ return s + gfNum(d.dividendAmount); }, 0);
  var frecuencia = $('dividendFrequency').value;
  var pagosAnio = {mensual:12, trimestral:4, semestral:2, anual:1}[frecuencia] || 1;
  var meses = 12 / pagosAnio;
  setText('dividendPurchaseDate', inv.date);
  setText('originalInvestment', fmtMXN(inv.amount));
  setText('dividendYield', gfNum(inv.amount) > 0 ? (monto / gfNum(inv.amount) * 100).toFixed(2) + '%' : '0%');
  setText('annualProjection', fmtMXN(monto * pagosAnio));
  setText('nextDividend', $('dividendDate').value ? gfSumarMeses($('dividendDate').value, meses) : '--');
  setText('totalDividendsReceived', fmtMXN(acumulado));
  if (gfNum($('yieldPercentage').value) === 0 && gfNum(inv.yieldPct) > 0){
    $('yieldPercentage').value = inv.yieldPct;
  }
}
function abrirDividendo(id, inversionId){
  var d = id ? DB.buscar('dividendos', id) : null;
  setText('dividendModalTitle', d ? '✏️ Editar Dividendo' : '💎 Registro de Dividendos');
  $('dividendId').value = d ? d.id : '';
  poblarInversionesGBM($('dividendInvestment'), d ? d.investmentId : inversionId);
  $('dividendDate').value = d ? d.dividendDate : gfHoy();
  $('dividendAmount').value = d ? d.dividendAmount : '';
  $('yieldPercentage').value = d && d.yieldPercentage ? d.yieldPercentage : '';
  var inv = DB.buscar('inversiones', $('dividendInvestment').value);
  $('dividendFrequency').value = d ? (d.frequency || 'trimestral')
    : (inv && inv.dividendFrequency && inv.dividendFrequency !== 'no_paga' ? inv.dividendFrequency : 'trimestral');
  actualizarDividendoUI();
  abrirModal('dividendModal');
}
function guardarDividendoUI(){
  var inv = DB.buscar('inversiones', $('dividendInvestment').value);
  var monto = gfNum($('dividendAmount').value);
  if (!inv || monto <= 0 || !$('dividendDate').value){
    toast('Selecciona el activo y captura fecha y monto.', 'warning'); return;
  }
  DB.guardarRegistro('dividendos', gfNormalizarDividendo({
    id: $('dividendId').value || undefined, investmentId: inv.id,
    dividendDate:$('dividendDate').value, dividendAmount:monto,
    yieldPercentage:gfNum($('yieldPercentage').value), frequency:$('dividendFrequency').value
  }));
  cerrarModal('dividendModal');
  refrescarTodo();
  toast('Dividendo registrado.', 'success');
}
/* ===== FIN: formularios — venta y dividendo ===== */

/* ===== INICIO: actualizar precios de hoy ===== */
function abrirPrecios(){
  var posiciones = gfPosiciones(DB.estado);
  if (!posiciones.length){
    alerta('🔄 Actualizar precios', '<p>Aún no tienes posiciones GBM. Registra una compra en Inversiones y vuelve aquí para capturar su precio diario.</p>');
    return;
  }
  $('pricesTableBody').innerHTML = posiciones.map(function(p){
    return '<tr><td><strong>' + esc(p.ticker) + '</strong></td><td>' + badgeClase(p.assetClass) + '</td>' +
      '<td>' + esc(p.quantity) + '</td><td class="money">' + fmtMXN(p.averageCost) + '</td>' +
      '<td class="money">' + (p.currentPrice > 0 ? fmtMXN(p.currentPrice) : '—') + '</td>' +
      '<td><input type="number" step="0.0001" min="0" class="precio-hoy" data-ticker="' + esc(p.ticker) +
      '" value="' + (p.currentPrice > 0 ? p.currentPrice : '') + '" placeholder="Precio en GBM"></td></tr>';
  }).join('');
  abrirModal('pricesModal');
}
function guardarPreciosUI(){
  var ahora = new Date().toISOString();
  var guardados = 0;
  document.querySelectorAll('.precio-hoy').forEach(function(input){
    var precio = gfNum(input.value);
    var ticker = input.getAttribute('data-ticker');
    if (precio > 0){
      DB.estado.precios[ticker] = {precio:precio, fecha:ahora};
      DB.estado.inversiones.forEach(function(inv){
        if (inv.stockName === ticker && inv.status === 'active'){
          inv.currentPrice = precio; inv.priceUpdatedAt = ahora;
        }
      });
      guardados++;
    }
  });
  if (!guardados){ toast('Captura al menos un precio mayor a cero.', 'warning'); return; }
  DB.estado.config.ultimaActualizacionPrecios = ahora;
  var foto = gfRegistrarHistorialHoy(DB.estado);
  DB.guardar();
  cerrarModal('pricesModal');
  refrescarTodo();
  var a = gfAnalisisPortafolio(DB.estado);
  toast('Precios guardados. Portafolio hoy: ' + fmtMXN(foto.valor) +
    ' · Plusvalía: ' + fmtMXN(a.plusvalia) + ' (' + fmtPct(a.plusvaliaPct) + ')', 'success');
}
/* ===== FIN: actualizar precios de hoy ===== */

/* ===== INICIO: metas — calculadora, formulario y abonos ===== */
function calcularMetaUI(){
  var nombre = $('goalName').value.trim();
  var monto = gfNum($('goalAmount').value);
  var anios = gfNum($('goalYears').value);
  var ingreso = gfNum($('goalMonthlyIncome').value);
  var ahorro = gfNum($('goalMonthlySavings').value);
  if (!nombre || monto <= 0 || anios <= 0 || ingreso <= 0){
    toast('Completa nombre, costo, plazo e ingreso mensual.', 'warning'); return;
  }
  var plan = gfPlanAhorroDetallado({
    goalName:nombre, goalAmount:monto, targetYears:anios,
    monthlyIncome:ingreso, currentExpenses: ingreso - ahorro,
    people: gfNum($('goalPeople').value) || 1
  });
  UI.metaCalculada = plan;
  $('goalResults').style.display = 'block';
  setText('goalResultName', plan.goalName);
  setMoney('goalResultTotal', plan.goalAmount);
  setMoney('goalResultMonthly', plan.monthlyNeeded);
  setMoney('goalResultCurrentSavings', plan.currentMonthlySavings);
  setMoney('goalResultGap', plan.savingsGap);
  setText('goalResultMonths', plan.adjustedMonthsNeeded);
  setText('goalResultYears', plan.adjustedYearsNeeded.toFixed(1));
  var pct = plan.monthlyNeeded > 0
    ? Math.min(100, Math.max(0, plan.currentMonthlySavings / plan.monthlyNeeded * 100)) : 0;
  $('goalProgressBar').style.width = pct + '%';
  setText('goalProgressText', pct.toFixed(0) + '% del ahorro mensual necesario ya lo cubres');
  $('goalFeasibility').innerHTML = '<div class="advice-item ' + (plan.feasible ? 'good' : 'bad') + '">' +
    esc(plan.message) + '</div>';
  var despensa = plan.pantryBudget;
  $('pantryBudgetSection').style.display = 'block';
  setText('pantryPeopleCount', despensa.people);
  setMoney('pantryTotal', despensa.total);
  setMoney('pantryPerPerson', despensa.perPerson);
  setMoney('pantryWeekly', despensa.suggestedWeekly);
  setMoney('pantryDaily', despensa.suggestedDaily);
  setMoney('pantryEconomy', despensa.recommendations.economy);
  setMoney('pantryBase', despensa.recommendations.base);
  setMoney('pantryComfortable', despensa.recommendations.comfortable);
  $('adjustmentPlanSection').style.display = 'block';
  $('adjustmentPlanContent').innerHTML = plan.adjustmentPlan.map(function(aj){
    return '<div class="adjustment-category"><div class="adjustment-header">' +
      '<span class="adjustment-category-name">' + esc(aj.category) + '</span>' +
      '<span class="adjustment-amounts"><span class="adjustment-current">' + fmtMXN(aj.current) + '</span>' +
      '<span class="adjustment-new">' + fmtMXN(aj.adjusted) + '</span></span></div>' +
      (aj.reduction > 0 ? '<p class="small">Reducción: ' + fmtMXN(aj.reduction) + ' (' + aj.percentage.toFixed(1) + '%)</p>' : '') +
      '<div class="adjustment-actions"><ul>' +
      aj.actions.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div>';
  }).join('');
  $('goalAdvice').innerHTML = '<div class="advice-item info">Aparta el ahorro el mismo día que cae tu nómina, ' +
    'antes de gastar. Si la meta es del carro, repártela entre bolsa base (trabajo) y personal al guardarla.</div>';
  aplicarPrivacidad();
}
function actualizarPreviewMeta(){
  var pctBase = gfNum($('goalPctBase').value);
  var pctPersonal = gfNum($('goalPctPersonal').value);
  var suma = pctBase + pctPersonal;
  $('goalPctCheck').textContent = 'Suma: ' + suma + '%' + (suma === 100 ? ' ✅' : ' ⚠️ debe sumar 100%');
  $('goalPctCheck').style.color = suma === 100 ? 'var(--success-dark)' : 'var(--danger)';
  var monto = gfNum($('goalFormAmount').value);
  var meses = gfNum($('goalFormMonths').value);
  if (!meses && $('goalFormDate').value){
    meses = Math.max(1, Math.ceil(gfDiasEntre(gfHoy(), $('goalFormDate').value) / 30.44));
  }
  if (monto > 0 && meses > 0){
    var mensual = monto / meses;
    var nominas = DB.estado.config.frecuenciaNomina === 'semanal' ? 4.33
      : DB.estado.config.frecuenciaNomina === 'mensual' ? 1 : 2;
    $('goalFormPreview').innerHTML = 'Aparta <strong>' + fmtMXN(mensual) + ' al mes</strong> (' +
      fmtMXN(mensual / nominas) + ' por nómina ' + esc(DB.estado.config.frecuenciaNomina) + '): ' +
      fmtMXN(mensual * pctBase / 100) + ' de gastos base + ' +
      fmtMXN(mensual * pctPersonal / 100) + ' de personales.';
  } else {
    $('goalFormPreview').textContent = 'Captura monto y plazo para ver cuánto apartar por mes y por nómina.';
  }
}
function abrirMeta(id, plantillaCarro){
  var meta = id ? DB.buscar('metasAhorro', id) : null;
  setText('goalModalTitle', meta ? '✏️ Editar meta' : '🎯 Nueva meta de ahorro');
  $('goalId').value = meta ? meta.id : '';
  $('goalFormName').value = meta ? meta.name : (plantillaCarro ? 'Reparar el carro' : '');
  $('goalFormAmount').value = meta ? meta.targetAmount : (plantillaCarro ? 20000 : '');
  $('goalFormType').value = meta ? (meta.tipo || 'general') : (plantillaCarro ? 'carro' : 'general');
  $('goalFormDate').value = meta ? (meta.targetDate || '') : '';
  $('goalFormMonths').value = meta ? (meta.monthsNeeded || '') : (plantillaCarro ? 12 : '');
  $('goalFormSaved').value = meta ? meta.savedAmount : 0;
  $('goalPctBase').value = meta ? meta.pctBase : 50;
  $('goalPctPersonal').value = meta ? meta.pctPersonal : 50;
  actualizarPreviewMeta();
  abrirModal('goalModal');
}
function guardarMetaUI(){
  var nombre = $('goalFormName').value.trim();
  var monto = gfNum($('goalFormAmount').value);
  var pctBase = gfNum($('goalPctBase').value);
  var pctPersonal = gfNum($('goalPctPersonal').value);
  if (!nombre || monto <= 0){ toast('Captura nombre y monto objetivo.', 'warning'); return; }
  if (pctBase + pctPersonal !== 100){ toast('El reparto base + personal debe sumar 100%.', 'warning'); return; }
  var meses = gfNum($('goalFormMonths').value);
  var fecha = $('goalFormDate').value;
  if (!meses && fecha) meses = Math.max(1, Math.ceil(gfDiasEntre(gfHoy(), fecha) / 30.44));
  if (!meses) meses = 12;
  if (!fecha) fecha = gfSumarMeses(gfHoy(), Math.round(meses));
  var existente = $('goalId').value ? DB.buscar('metasAhorro', $('goalId').value) : null;
  DB.guardarRegistro('metasAhorro', gfNormalizarMeta({
    id: $('goalId').value || undefined, name:nombre, targetAmount:monto,
    targetYears: meses / 12, targetDate:fecha, monthlySavings: monto / meses,
    createdAt: existente ? existente.createdAt : gfHoy(), monthsNeeded:meses,
    feasible:true, tipo:$('goalFormType').value, pctBase:pctBase, pctPersonal:pctPersonal,
    savedAmount: gfNum($('goalFormSaved').value)
  }));
  cerrarModal('goalModal');
  refrescarTodo();
  toast('Meta guardada: aparta ' + fmtMXN(monto / meses) + ' al mes.', 'success');
}
function abrirAbonoMeta(id){
  var meta = DB.buscar('metasAhorro', id);
  if (!meta) return;
  $('goalPaymentGoalId').value = id;
  setText('goalPaymentName', 'Meta: ' + meta.name);
  $('goalPaymentDate').value = gfHoy();
  $('goalPaymentAmount').value = '';
  $('goalPaymentNote').value = '';
  abrirModal('goalPaymentModal');
}
function guardarAbonoMetaUI(){
  var monto = gfNum($('goalPaymentAmount').value);
  if (monto <= 0){ toast('Captura un monto mayor a cero.', 'warning'); return; }
  DB.guardarRegistro('abonosMeta', {
    id:gfId(), metaId:$('goalPaymentGoalId').value,
    date:$('goalPaymentDate').value || gfHoy(), amount:monto,
    note:$('goalPaymentNote').value
  });
  cerrarModal('goalPaymentModal');
  refrescarTodo();
  toast('Abono registrado.', 'success');
}
/* ===== FIN: metas ===== */

/* ===== INICIO: presupuestos editables ===== */
function abrirPresupuestos(){
  var presupuestos = DB.estado.config.presupuestos || {};
  $('budgetsFormRows').innerHTML = GF_PRESUPUESTOS_SUGERIDOS.map(function(s){
    var actual = presupuestos[s.categoria] || {activo:false, monto:s.monto};
    return '<div class="form-row" style="align-items:end;border-bottom:1px solid var(--gray-light);padding-bottom:10px;">' +
      '<label class="check-line"><input type="checkbox" class="presupuesto-activo" data-cat="' + esc(s.categoria) + '"' +
      (actual.activo ? ' checked' : '') + '> ' + esc(s.etiqueta) +
      '<span class="small muted">(' + esc(s.nota) + ')</span></label>' +
      '<div class="form-group" style="margin-bottom:0;"><label>Límite mensual</label>' +
      '<input type="number" step="0.01" min="0" class="presupuesto-monto" data-cat="' + esc(s.categoria) +
      '" value="' + gfNum(actual.monto) + '"></div></div>';
  }).join('');
  abrirModal('budgetsModal');
}
function guardarPresupuestosUI(){
  var presupuestos = {};
  document.querySelectorAll('.presupuesto-activo').forEach(function(check){
    var cat = check.getAttribute('data-cat');
    var input = document.querySelector('.presupuesto-monto[data-cat="' + cat + '"]');
    presupuestos[cat] = {activo: check.checked, monto: gfNum(input.value)};
  });
  DB.estado.config.presupuestos = presupuestos;
  DB.guardar();
  cerrarModal('budgetsModal');
  refrescarTodo();
  toast('Presupuestos guardados.', 'success');
}
/* ===== FIN: presupuestos editables ===== */

/* ===== INICIO: plantillas recurrentes ===== */
function abrirRecurrente(id, desdeTransaccion){
  var p = id ? DB.buscar('plantillasRecurrentes', id) : null;
  setText('recurrentModalTitle', p ? '✏️ Editar plantilla recurrente' : '🔁 Plantilla de gasto recurrente');
  $('recurrentId').value = p ? p.id : '';
  $('recurrentName').value = p ? p.name : (desdeTransaccion ? (desdeTransaccion.description || '') : '');
  $('recurrentCategory').value = p ? p.category : (desdeTransaccion ? desdeTransaccion.category : 'renta');
  $('recurrentAmount').value = p ? p.amount : (desdeTransaccion ? desdeTransaccion.amount : '');
  $('recurrentDay').value = p ? p.day : (desdeTransaccion ? parseInt(desdeTransaccion.date.slice(8,10),10) : 1);
  $('recurrentFrequency').value = p ? p.frequency : 'mensual';
  $('recurrentMethod').value = p ? p.paymentMethod : (desdeTransaccion ? (desdeTransaccion.paymentMethod || 'debito') : 'debito');
  $('recurrentActive').checked = p ? !!p.active : true;
  abrirModal('recurrentModal');
}
function guardarRecurrenteUI(){
  if (!$('recurrentName').value.trim() || gfNum($('recurrentAmount').value) <= 0){
    toast('Captura nombre y monto.', 'warning'); return;
  }
  DB.guardarRegistro('plantillasRecurrentes', {
    id: $('recurrentId').value || gfId(),
    name:$('recurrentName').value.trim(), category:$('recurrentCategory').value,
    amount:gfNum($('recurrentAmount').value), day:gfNum($('recurrentDay').value) || 1,
    frequency:$('recurrentFrequency').value, paymentMethod:$('recurrentMethod').value,
    active:$('recurrentActive').checked
  });
  cerrarModal('recurrentModal');
  refrescarTodo();
  toast('Plantilla guardada.', 'success');
}
function aplicarRecurrente(plantilla, mes){
  mes = mes || gfMesActual();
  if (recurrenteAplicadaEsteMes(plantilla, mes)) return false;
  var dia = Math.min(gfNum(plantilla.day) || 1, gfDiasEnMes(mes));
  var fecha = mes + '-' + String(dia).padStart(2,'0');
  DB.guardarRegistro('transacciones', gfNormalizarTransaccion({
    date:fecha, type:'expense', category:plantilla.category,
    description:plantilla.name, amount:gfNum(plantilla.amount),
    paymentMethod:plantilla.paymentMethod || 'debito',
    bolsa:gfBolsaDeCategoria(plantilla.category),
    cardCycle: plantilla.paymentMethod === 'tarjeta_credito'
      ? gfCorteDeFecha(fecha, DB.estado.config.corteDia) : '',
    recurrenteId: plantilla.id
  }));
  return true;
}
function aplicarRecurrentesDelMes(){
  var mes = gfMesActual();
  var numeroMes = parseInt(mes.slice(5,7), 10);
  var aplicadas = 0, omitidas = 0;
  DB.estado.plantillasRecurrentes.filter(function(p){ return p.active; }).forEach(function(p){
    if (p.frequency === 'bimestral' && numeroMes % 2 === 0){ omitidas++; return; }
    if (p.frequency === 'anual' && numeroMes !== 1){ omitidas++; return; }
    if (aplicarRecurrente(p, mes)) aplicadas++; else omitidas++;
  });
  refrescarTodo();
  toast(aplicadas ? 'Se aplicaron ' + aplicadas + ' gasto(s) recurrente(s) de este mes.'
    : 'No había recurrentes pendientes este mes' + (omitidas ? ' (' + omitidas + ' omitida(s) por frecuencia o ya aplicadas).' : '.'),
    aplicadas ? 'success' : 'warning');
}
/* ===== FIN: plantillas recurrentes ===== */

/* ===== INICIO: amortización ===== */
function abrirAmortizacion(deudaId){
  var select = $('amortizationDebtSelect');
  select.innerHTML = DB.estado.deudas.length ? DB.estado.deudas.map(function(d){
    return '<option value="' + esc(d.id) + '">' + esc(d.description) + ' — saldo ' + fmtMXN(d.currentBalance) + '</option>';
  }).join('') : '<option value="">Sin deudas registradas</option>';
  if (deudaId) select.value = deudaId;
  actualizarAmortizacionUI();
  abrirModal('amortizationModal');
}
function actualizarAmortizacionUI(){
  var deuda = DB.buscar('deudas', $('amortizationDebtSelect').value);
  if (!deuda){
    $('amortizationTableBody').innerHTML = '<tr><td colspan="8" class="empty-state">Registra una deuda para ver su amortización.</td></tr>';
    return;
  }
  var filas = gfTablaAmortizacion(DB.estado, deuda);
  $('amortizationTableBody').innerHTML = filas.length ? filas.map(function(f){
    return '<tr><td>' + f.numero + '</td><td>' + esc(f.fecha) + '</td>' +
      '<td class="money">' + fmtMXN(f.saldoAnterior) + '</td>' +
      '<td class="money">' + fmtMXN(f.pago) + '</td>' +
      '<td class="money">' + fmtMXN(f.interes) + '</td>' +
      '<td class="money">' + fmtMXN(f.capital) + '</td>' +
      '<td class="money">' + fmtMXN(f.saldoRestante) + '</td>' +
      '<td>' + (f.proyectado ? '<span class="badge badge-inactive">Proyectado</span>' : '<span class="badge badge-active">Pagado</span>') + '</td></tr>';
  }).join('') : '<tr><td colspan="8" class="empty-state">Saldo en cero o sin pago mensual: nada que amortizar.</td></tr>';
  aplicarPrivacidad();
}
/* ===== FIN: amortización ===== */

/* ===== INICIO: importar / exportar / borrar datos ===== */
function mostrarVistaPreviaImportacion(resultado, origen){
  if (!resultado.ok){
    UI.importPendiente = null;
    UI.importPresentes = [];
    $('applyImportBtn').disabled = true;
    $('importPreview').innerHTML = '<div class="alert alert-danger"><span>❌ ' +
      resultado.errores.map(esc).join('<br>') + '</span></div>';
    return;
  }
  UI.importPendiente = resultado.datos;
  UI.importPresentes = resultado.presentes || [];
  $('applyImportBtn').disabled = false;
  var filas = UI.importPresentes.map(function(c){
    var sumas = (resultado.sumas && resultado.sumas[c]) || [];
    var textoSumas = sumas.map(function(x){
      return esc(x.etiqueta) + ': <strong>' + fmtMXN(x.valor) + '</strong>';
    }).join('<br>');
    return '<tr><td>' + esc(ETIQUETAS_COLECCION[c] || c) + '</td>' +
      '<td><strong>' + (resultado.conteos[c] || 0) + '</strong></td>' +
      '<td>' + (textoSumas || '—') + '</td></tr>';
  }).join('');
  var totalDuplicados = Object.keys(resultado.duplicados || {})
    .reduce(function(s2, c){ return s2 + (resultado.duplicados[c] || 0); }, 0);
  var nombresPresentes = UI.importPresentes
    .map(function(c){ return ETIQUETAS_COLECCION[c] || c; }).join(', ');
  $('importPreview').innerHTML = '<div class="alert alert-success"><span>✅ Vista previa (' + esc(origen) +
    '): verifica los conteos y las sumas contra Google Sheets antes de importar.</span></div>' +
    (totalDuplicados > 0
      ? '<div class="alert alert-warning"><span>⚠️ Se detectaron <strong>' + totalDuplicados +
        '</strong> fila(s) duplicadas dentro del archivo; se importará una sola vez cada registro.</span></div>'
      : '') +
    '<div class="table-wrap"><table style="min-width:0;"><thead><tr><th>Colección</th>' +
    '<th>Registros</th><th>Sumas para verificar</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
    '<p class="small muted" style="margin-top:8px;">Con <strong>Fusionar</strong> se sobrescribe por id ' +
    '(así se corrigen montos ya importados). Con <strong>Reemplazar</strong> solo se reemplaza: ' +
    esc(nombresPresentes) + '. Las demás colecciones quedan intactas.</p>';
}
function previsualizarImportacion(){
  var archivo = $('importFile').files[0];
  var texto = $('importText').value.trim();
  function procesar(contenido, nombre){
    var limpio = String(contenido || '').trim();
    if (!limpio){ toast('Sube un archivo o pega el JSON.', 'warning'); return; }
    if (limpio.charAt(0) === '{'){
      try{
        mostrarVistaPreviaImportacion(gfValidarImportacion(JSON.parse(limpio)), nombre || 'JSON pegado');
      }catch(e){
        mostrarVistaPreviaImportacion({ok:false, errores:['JSON inválido: ' + e.message]}, nombre);
      }
    } else {
      var resultado = gfDetectarHojaCSV(limpio);
      mostrarVistaPreviaImportacion(resultado,
        resultado.ok ? 'CSV de ' + (ETIQUETAS_COLECCION[resultado.coleccion] || resultado.coleccion) : 'CSV');
    }
  }
  if (archivo){
    var lector = new FileReader();
    lector.onload = function(){ procesar(lector.result, archivo.name); };
    lector.onerror = function(){ toast('No se pudo leer el archivo.', 'danger'); };
    lector.readAsText(archivo);
  } else {
    procesar(texto, 'texto pegado');
  }
}
function aplicarImportacionUI(){
  if (!UI.importPendiente){ toast('Primero genera la vista previa.', 'warning'); return; }
  var modo = $('importMode').value;
  function ejecutar(){
    gfAplicarImportacion(UI.importPendiente, modo, UI.importPresentes);
    UI.importPendiente = null;
    UI.importPresentes = [];
    $('importFile').value = '';
    $('importText').value = '';
    $('importPreview').innerHTML = '';
    $('applyImportBtn').disabled = true;
    cerrarModal('importModal');
    refrescarTodo();
    alerta('✅ Importación terminada',
      '<p>Tus datos ya están en la app. Revisa Contabilidad e Inversiones.</p>' +
      '<p class="small muted">Recuerda exportar un respaldo JSON de vez en cuando.</p>');
  }
  if (modo === 'reemplazar'){
    var nombres = UI.importPresentes
      .map(function(c){ return ETIQUETAS_COLECCION[c] || c; }).join(', ');
    confirmar('⚠️ Reemplazar solo lo importado',
      'Se reemplazarán únicamente estas colecciones: ' + nombres +
      '. Todo lo demás que tienes en este navegador queda intacto. ¿Continuar?', ejecutar);
  } else {
    ejecutar();
  }
}
function exportarRespaldoJSON(){
  var respaldo = Object.assign({}, DB.estado, {exportadoEl: new Date().toISOString()});
  gfDescargar('respaldo-gestor-financiero-' + gfHoy() + '.json',
    JSON.stringify(respaldo, null, 2), 'application/json');
  toast('Respaldo JSON descargado. Guárdalo en un lugar seguro.', 'success');
}
function exportarCSVUI(){
  var coleccion = $('exportCsvSelect').value;
  var registros = DB.estado[coleccion] || [];
  if (!registros.length){ toast('Esa tabla está vacía.', 'warning'); return; }
  gfDescargar(coleccion + '-' + gfHoy() + '.csv', gfACSV(registros), 'text/csv;charset=utf-8');
  toast('CSV descargado.', 'success');
}
function borrarTodosDatosUI(){
  confirmar('🗑️ Borrar TODOS tus datos',
    'Se borrarán movimientos, inversiones, metas, deudas y ajustes guardados en este navegador. No se puede deshacer. ¿Continuar?',
    function(){
      confirmar('⚠️ Última confirmación',
        '¿Seguro? Si no tienes respaldo JSON, perderás tu historial local.',
        function(){
          DB.borrarTodo();
          cerrarTodosModales();
          refrescarTodo();
          toast('Todos los datos locales fueron borrados.', 'danger');
        });
    });
}
/* ===== FIN: importar / exportar / borrar datos ===== */

/* ===== INICIO: reporte PDF imprimible ===== */
function generarReporteUI(){
  var tipo = $('reportType').value;
  var periodo = $('reportPeriod').value;
  var hoy = gfHoy();
  var inicio, fin = hoy;
  if (periodo === 'custom'){
    inicio = $('startDate').value; fin = $('endDate').value;
    if (!inicio || !fin || inicio > fin){
      toast('Elige un rango de fechas válido.', 'warning'); return;
    }
  } else if (periodo === 'weekly'){
    var d = new Date(hoy + 'T12:00:00'); d.setDate(d.getDate() - 6);
    inicio = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  } else if (periodo === 'annual'){
    var anioReporte = UI.anioSeleccionado === 'all' ? hoy.slice(0,4) : UI.anioSeleccionado;
    inicio = anioReporte + '-01-01';
    fin = anioReporte < hoy.slice(0,4) ? anioReporte + '-12-31' : hoy;
  } else {
    inicio = gfMesActual() + '-01';
  }
  var e = DB.estado;
  var titulos = {investment:'Reporte de Inversiones', accounting:'Reporte de Contabilidad',
    performance:'Reporte de Rendimiento'};
  var html = '<h1>' + esc(titulos[tipo]) + '</h1>' +
    '<p>Periodo: ' + esc(inicio) + ' a ' + esc(fin) + ' · Generado el ' +
    new Date().toLocaleString('es-MX') + '</p>';

  if (tipo === 'investment' || tipo === 'performance'){
    var a = gfAnalisisPortafolio(e);
    html += '<h2>Resumen del portafolio</h2><table><tbody>' +
      '<tr><td>Valor actual</td><td>' + fmtMXN(a.portfolioValue) + '</td></tr>' +
      '<tr><td>Capital invertido</td><td>' + fmtMXN(a.totalInvested) + '</td></tr>' +
      '<tr><td>Plusvalía</td><td>' + fmtMXN(a.plusvalia) + ' (' + fmtPct(a.plusvaliaPct) + ')</td></tr>' +
      '<tr><td>Dividendos cobrados</td><td>' + fmtMXN(a.totalDividends) + '</td></tr>' +
      '<tr><td>Rendimiento total</td><td>' + fmtMXN(a.totalReturn) + ' (' + fmtPct(a.returnPercentage) + ')</td></tr>' +
      '</tbody></table>';
    html += '<h2>Posiciones</h2><table><thead><tr><th>Activo</th><th>Clase</th><th>Cantidad</th>' +
      '<th>Costo promedio</th><th>Precio actual</th><th>Valor</th><th>Plusvalía</th><th>Dividendo</th></tr></thead><tbody>' +
      (a.posiciones.map(function(p){
        return '<tr><td>' + esc(p.ticker) + '</td><td>' + esc(p.assetClass) + '</td><td>' + p.quantity + '</td>' +
          '<td>' + fmtMXN(p.averageCost) + '</td><td>' + fmtMXN(p.currentPrice) + '</td>' +
          '<td>' + fmtMXN(p.currentValue) + '</td><td>' + fmtMXN(p.plusvalia) + ' (' + fmtPct(p.plusvaliaPct) + ')</td>' +
          '<td>' + (p.paysDividend ? etiquetaFrecuencia(p.dividendFrequency) : 'No paga') + '</td></tr>';
      }).join('') || '<tr><td colspan="8">Sin posiciones</td></tr>') + '</tbody></table>';
    var inversionesPeriodo = e.inversiones.filter(function(i){ return i.date >= inicio && i.date <= fin; });
    html += '<h2>Compras del periodo</h2><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Activo</th><th>Monto</th><th>Estado</th></tr></thead><tbody>' +
      (inversionesPeriodo.map(function(i){
        return '<tr><td>' + esc(i.date) + '</td><td>' + esc(etiquetaTipoInversion(i.type)) + '</td>' +
          '<td>' + esc(i.stockName || '—') + '</td><td>' + fmtMXN(i.amount) + '</td><td>' + esc(i.status) + '</td></tr>';
      }).join('') || '<tr><td colspan="5">Sin compras en el periodo</td></tr>') + '</tbody></table>';
  }
  if (tipo === 'accounting' || tipo === 'performance'){
    var analisis = gfAnalisisFinanciero(e, inicio, fin);
    var tarjeta = gfResumenTarjeta(e);
    var bolsas = gfBolsas(e);
    var anioPeriodo = gfAnioDe(inicio) === gfAnioDe(fin) ? gfAnioDe(inicio) : null;
    var bolsasPeriodo = anioPeriodo ? gfBolsas(e, anioPeriodo) : null;
    html += '<h2>Resumen de contabilidad</h2><table><tbody>' +
      '<tr><td>Ingresos</td><td>' + fmtMXN(analisis.income.total) + '</td></tr>' +
      '<tr><td>Gastos</td><td>' + fmtMXN(analisis.expenses.total) + '</td></tr>' +
      '<tr><td>Balance</td><td>' + fmtMXN(analisis.balance.net) + '</td></tr>' +
      (bolsasPeriodo
        ? '<tr><td>Disponible de las bolsas ' + esc(anioPeriodo) + '</td><td>' +
          fmtMXN(bolsasPeriodo.disponibleParaGastar) + '</td></tr>' +
          '<tr><td>Apartado para inversión ' + esc(anioPeriodo) + '</td><td>' +
          fmtMXN(bolsasPeriodo.apartadoInversion) + '</td></tr>'
        : '') +
      '<tr><td>Disponible para gastar acumulado (base + personales)</td><td>' + fmtMXN(bolsas.disponibleParaGastar) + '</td></tr>' +
      '<tr><td>Apartado para inversión acumulado</td><td>' + fmtMXN(bolsas.apartadoInversion) + '</td></tr>' +
      '<tr><td>Tarjeta por pagar (corte anterior)</td><td>' + fmtMXN(tarjeta.corteAnterior.porPagar) +
      ' · límite ' + esc(tarjeta.corteAnterior.fechaLimite) + '</td></tr>' +
      '<tr><td>Salud financiera</td><td>' + analisis.healthScore + '/100 (' + esc(analisis.healthStatus) + ')</td></tr>' +
      '</tbody></table>';
    html += '<h2>Ingresos por tipo</h2><table><thead><tr><th>Tipo</th><th>Monto</th></tr></thead><tbody>' +
      (GF_CATEGORIAS_INGRESO.filter(function(c){ return (analisis.income.byCategory[c.valor] || 0) > 0; })
        .map(function(c){
          return '<tr><td>' + esc(c.etiqueta) + '</td><td>' +
            fmtMXN(analisis.income.byCategory[c.valor]) + '</td></tr>';
        }).join('') || '<tr><td colspan="2">Sin ingresos en el periodo</td></tr>') + '</tbody></table>';
    html += '<h2>Gastos por categoría</h2><table><thead><tr><th>Categoría</th><th>Monto</th></tr></thead><tbody>' +
      (Object.keys(analisis.expenses.byCategory).sort(function(x,y){
        return analisis.expenses.byCategory[y] - analisis.expenses.byCategory[x];
      }).map(function(c){
        return '<tr><td>' + esc(etiquetaCategoria(c, 'expense')) + '</td><td>' +
          fmtMXN(analisis.expenses.byCategory[c]) + '</td></tr>';
      }).join('') || '<tr><td colspan="2">Sin gastos en el periodo</td></tr>') + '</tbody></table>';
    var txPeriodo = e.transacciones.filter(function(t){ return t.date >= inicio && t.date <= fin; })
      .sort(function(x,y){ return String(x.date).localeCompare(String(y.date)); });
    html += '<h2>Movimientos del periodo</h2><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Descripción</th><th>Monto</th></tr></thead><tbody>' +
      (txPeriodo.map(function(t){
        return '<tr><td>' + esc(t.date) + '</td><td>' + (t.type === 'income' ? 'Ingreso' : 'Gasto') + '</td>' +
          '<td>' + esc(etiquetaCategoria(t.category, t.type)) + '</td><td>' + esc(t.description || '—') + '</td>' +
          '<td>' + fmtMXN(t.amount) + '</td></tr>';
      }).join('') || '<tr><td colspan="5">Sin movimientos en el periodo</td></tr>') + '</tbody></table>';
    html += '<h2>Consejos</h2>' + gfConsejos(e).map(function(c){
      return '<p><strong>' + esc(c.titulo) + '.</strong> ' + esc(c.texto) + '</p>';
    }).join('');
  }
  $('printReport').innerHTML = html;
  toast('Elige «Guardar como PDF» en la ventana de impresión.', 'success');
  setTimeout(function(){ window.print(); }, 250);
}
/* ===== FIN: reporte PDF imprimible ===== */

/* ===== INICIO: acciones delegadas de tablas (editar/borrar/pagar) ===== */
function borrarConConfirmacion(coleccion, id, nombre){
  confirmar('🗑️ Eliminar ' + nombre, '¿Seguro que quieres eliminar este registro? No se puede deshacer.', function(){
    DB.eliminar(coleccion, id);
    refrescarTodo();
    toast('Registro eliminado.', 'danger');
  });
}
document.addEventListener('click', function(ev){
  var btn = ev.target.closest ? ev.target.closest('[data-accion]') : null;
  if (!btn) return;
  var accion = btn.getAttribute('data-accion');
  var id = btn.getAttribute('data-id');
  if (accion === 'editar-transaccion'){
    var t = DB.buscar('transacciones', id);
    if (t && t.type === 'income') abrirIngreso(id); else abrirGasto(id);
  }
  else if (accion === 'borrar-transaccion'){
    confirmar('🗑️ Eliminar transacción',
      '¿Seguro que quieres eliminar este registro? Si tiene una distribución en bolsas ligada, también se elimina. No se puede deshacer.',
      function(){
        var ligada = DB.estado.presupuesto.find(function(b){
          return b.transactionId && String(b.transactionId) === String(id);
        });
        if (ligada) DB.eliminar('presupuesto', ligada.id);
        DB.eliminar('transacciones', id);
        refrescarTodo();
        toast('Registro eliminado.', 'danger');
      });
  }
  else if (accion === 'recurrente-desde-gasto'){
    var tx = DB.buscar('transacciones', id);
    if (tx) abrirRecurrente(null, tx);
  }
  else if (accion === 'editar-inversion') abrirInversion(id);
  else if (accion === 'borrar-inversion') borrarConConfirmacion('inversiones', id, 'inversión');
  else if (accion === 'vender-inversion') abrirVenta(null, id);
  else if (accion === 'dividendo-inversion') abrirDividendo(null, id);
  else if (accion === 'editar-venta') abrirVenta(id);
  else if (accion === 'borrar-venta') borrarConConfirmacion('ventas', id, 'venta');
  else if (accion === 'editar-dividendo') abrirDividendo(id);
  else if (accion === 'borrar-dividendo') borrarConConfirmacion('dividendos', id, 'dividendo');
  else if (accion === 'editar-deuda') abrirDeuda(id);
  else if (accion === 'borrar-deuda') borrarConConfirmacion('deudas', id, 'deuda');
  else if (accion === 'amortizacion-deuda') abrirAmortizacion(id);
  else if (accion === 'pagar-deuda'){
    var deuda = DB.buscar('deudas', id);
    if (!deuda) return;
    abrirPago(null, false);
    $('paymentType').value = deuda.esSeguroCarro ? 'seguro' : 'otros';
    $('paymentDescription').value = 'Pago mensual: ' + deuda.description;
    $('paymentAmount').value = gfNum(deuda.monthlyPayment).toFixed(2);
    $('paymentDebtSelect').value = id;
    actualizarFormularioPago();
  }
  else if (accion === 'editar-pago') abrirPago(id);
  else if (accion === 'borrar-pago') borrarConConfirmacion('pagos', id, 'pago');
  else if (accion === 'editar-meta') abrirMeta(id);
  else if (accion === 'borrar-meta') borrarConConfirmacion('metasAhorro', id, 'meta');
  else if (accion === 'abonar-meta') abrirAbonoMeta(id);
  else if (accion === 'editar-recurrente') abrirRecurrente(id);
  else if (accion === 'borrar-recurrente') borrarConConfirmacion('plantillasRecurrentes', id, 'plantilla');
  else if (accion === 'aplicar-recurrente'){
    var plantilla = DB.buscar('plantillasRecurrentes', id);
    if (plantilla && aplicarRecurrente(plantilla)){
      refrescarTodo();
      toast('Gasto recurrente aplicado: ' + plantilla.name, 'success');
    }
  }
  else if (accion === 'borrar-distribucion') borrarConConfirmacion('presupuesto', id, 'distribución');
});
/* ===== FIN: acciones delegadas ===== */

/* ===== INICIO: poblar selectores fijos ===== */
function poblarSelectoresFijos(){
  opcionesSelect($('incomeCategory'),
    [{valor:'', etiqueta:'Seleccionar...'}].concat(GF_CATEGORIAS_INGRESO), '');
  opcionesSelect($('expenseCategory'),
    [{valor:'', etiqueta:'Seleccionar...'}].concat(GF_CATEGORIAS_GASTO), '');
  opcionesSelect($('expensePaymentMethod'), GF_METODOS_PAGO, 'tarjeta_credito');
  opcionesSelect($('recurrentCategory'), GF_CATEGORIAS_GASTO, 'renta');
  opcionesSelect($('recurrentMethod'), GF_METODOS_PAGO, 'debito');
  var categoriasFiltro = [{valor:'all', etiqueta:'Todas'}].concat(
    GF_CATEGORIAS_GASTO.concat(GF_CATEGORIAS_INGRESO).map(function(c){
      return {valor:c.valor, etiqueta:c.etiqueta};
    }));
  opcionesSelect($('txCategoryFilter'), categoriasFiltro, 'all');
  opcionesSelect($('exportCsvSelect'), GF_COLECCIONES.map(function(c){
    return {valor:c, etiqueta:ETIQUETAS_COLECCION[c] || c};
  }), 'transacciones');
}
/* ===== FIN: poblar selectores fijos ===== */

/* ===== INICIO: reflow de gráficas al redimensionar o rotar =====
   Qué hace: Highcharts se ajusta al nuevo ancho (rotar el
   celular, cambiar de pestaña, redimensionar la ventana) para
   que ninguna gráfica se salga de su tarjeta. */
var temporizadorReflow = null;
function reflowGraficas(){
  if (typeof Highcharts === 'undefined' || !Highcharts.charts) return;
  Highcharts.charts.forEach(function(g){
    if (g && g.renderTo && g.renderTo.offsetParent !== null){
      try{ g.reflow(); }catch(e){ /* gráfica ya destruida: se ignora */ }
    }
  });
}
function programarReflow(){
  clearTimeout(temporizadorReflow);
  temporizadorReflow = setTimeout(reflowGraficas, 180);
}
/* ===== FIN: reflow de gráficas ===== */

/* ===== INICIO: pestañas + barra inferior móvil sincronizadas =====
   Qué hace: la pestaña activa se marca igual arriba (tablet/
   computadora) y en la barra inferior (celular). En celular,
   al cambiar de sección la vista sube al inicio del contenido,
   como en una app. */
function activarTab(tabId){
  UI.tab = tabId;
  document.querySelectorAll('.tab, .bottom-tab').forEach(function(tab){
    var activa = tab.getAttribute('data-tab') === tabId;
    tab.classList.toggle('active', activa);
    if (activa) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  document.querySelectorAll('.tab-content').forEach(function(seccion){
    seccion.classList.toggle('active', seccion.id === tabId);
  });
  refrescarTodo();
  if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches){
    window.scrollTo({top:0, behavior:'auto'});
  }
  requestAnimationFrame(reflowGraficas);
}
/* ===== FIN: pestañas + barra inferior móvil ===== */

/* ===== INICIO: acción rápida (botón ＋) =====
   Qué hace: reutiliza los modales existentes; no duplica lógica
   de registro. Cierra la hoja y abre el modal elegido. */
function conectarAccionRapida(){
  var fab = $('quickActionBtn');
  if (fab) fab.addEventListener('click', function(){ abrirModal('quickActionsModal'); });
  document.querySelectorAll('[data-quick]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var accion = btn.getAttribute('data-quick');
      cerrarModal('quickActionsModal');
      if (accion === 'gasto') abrirGasto();
      else if (accion === 'ingreso') abrirIngreso();
      else if (accion === 'tarjeta') abrirPago(null, true);
      else if (accion === 'precios') abrirPrecios();
    });
  });
}
/* ===== FIN: acción rápida ===== */

/* ===== INICIO: aviso sin conexión =====
   Qué hace: muestra una franja discreta cuando no hay red; la
   app y los datos viven en el dispositivo, así que todo sigue
   funcionando. Se oculta sola al volver la conexión. */
function actualizarAvisoConexion(){
  var banner = $('offlineBanner');
  if (banner) banner.hidden = navigator.onLine !== false;
}
function conectarAvisoConexion(){
  window.addEventListener('online', actualizarAvisoConexion);
  window.addEventListener('offline', actualizarAvisoConexion);
  actualizarAvisoConexion();
}
/* ===== FIN: aviso sin conexión ===== */

/* ===== INICIO: conectar eventos de la interfaz ===== */
function conectarEventos(){
  document.querySelectorAll('.tab, .bottom-tab').forEach(function(tab){
    tab.addEventListener('click', function(){ activarTab(tab.getAttribute('data-tab')); });
  });
  conectarAccionRapida();
  conectarAvisoConexion();
  window.addEventListener('resize', programarReflow);
  window.addEventListener('orientationchange', programarReflow);
  document.querySelectorAll('[data-close]').forEach(function(btn){
    btn.addEventListener('click', function(){ cerrarModal(btn.closest('.modal')); });
  });
  document.querySelectorAll('.modal').forEach(function(modal){
    modal.addEventListener('click', function(ev){
      if (ev.target === modal) cerrarModal(modal);
    });
  });
  document.addEventListener('keydown', function(ev){
    if (ev.key === 'Escape') cerrarTodosModales();
  });
  $('cancelConfirmBtn').addEventListener('click', function(){ cerrarModal('confirmModal'); });
  $('acceptConfirmBtn').addEventListener('click', function(){
    cerrarModal('confirmModal');
    if (UI.confirmCallback){ var cb = UI.confirmCallback; UI.confirmCallback = null; cb(); }
  });

  $('togglePrivacyBtn').addEventListener('click', function(){
    UI.privacidad = !UI.privacidad;
    DB.estado.config.privacidad = UI.privacidad;
    DB.guardar();
    aplicarPrivacidad();
    toast(UI.privacidad ? 'Valores ocultos.' : 'Valores visibles.');
  });
  $('openImportBtn').addEventListener('click', function(){ abrirModal('importModal'); });
  $('settingsImportBtn').addEventListener('click', function(){ abrirModal('importModal'); });
  $('openDataBtn').addEventListener('click', function(){
    $('dataModalSummary').innerHTML = resumenDatosHTML();
    abrirModal('dataModal');
  });
  $('settingsDataBtn').addEventListener('click', function(){
    $('dataModalSummary').innerHTML = resumenDatosHTML();
    abrirModal('dataModal');
  });
  $('previewImportBtn').addEventListener('click', previsualizarImportacion);
  $('importFile').addEventListener('change', previsualizarImportacion);
  $('applyImportBtn').addEventListener('click', aplicarImportacionUI);
  $('exportJsonBtn').addEventListener('click', exportarRespaldoJSON);
  $('exportCsvBtn').addEventListener('click', exportarCSVUI);
  $('deleteAllBtn').addEventListener('click', borrarTodosDatosUI);

  /* Contabilidad */
  $('addIncomeBtn').addEventListener('click', function(){ abrirIngreso(); });
  $('addExpenseBtn').addEventListener('click', function(){ abrirGasto(); });
  $('addPaymentBtn').addEventListener('click', function(){ abrirPago(); });
  $('addDebtBtn').addEventListener('click', function(){ abrirDeuda(); });
  $('addCarInsuranceBtn').addEventListener('click', function(){ abrirDeuda(null, true); });
  $('payCardBtn').addEventListener('click', function(){ abrirPago(null, true); });
  $('cardSettingsBtn').addEventListener('click', function(){ activarTab('settings'); });
  $('viewAmortizationBtn').addEventListener('click', function(){ abrirAmortizacion(); });
  $('amortizationDebtSelect').addEventListener('change', actualizarAmortizacionUI);
  ['yearSelector','reportYearSelector'].forEach(function(id){
    $(id).addEventListener('change', function(){
      UI.anioSeleccionado = this.value;
      refrescarTodo();
    });
  });
  $('monthSelector').addEventListener('change', function(){
    UI.mesSeleccionado = this.value; renderDeficitMes(); aplicarPrivacidad();
  });
  $('expenseChartMonthSelector').addEventListener('change', function(){
    UI.mesGraficaGastos = this.value; renderGraficasContabilidad();
  });
  ['txSearch','txMonthFilter','txCategoryFilter','txTypeFilter'].forEach(function(id){
    $(id).addEventListener('input', function(){
      UI.paginaTransacciones = 1; renderTransacciones(); aplicarPrivacidad();
    });
    $(id).addEventListener('change', function(){
      UI.paginaTransacciones = 1; renderTransacciones(); aplicarPrivacidad();
    });
  });
  $('editBudgetsBtn').addEventListener('click', abrirPresupuestos);
  $('saveBudgetsBtn').addEventListener('click', guardarPresupuestosUI);
  $('addRecurrentBtn').addEventListener('click', function(){ abrirRecurrente(); });
  $('saveRecurrentBtn').addEventListener('click', guardarRecurrenteUI);
  $('applyRecurrentsBtn').addEventListener('click', aplicarRecurrentesDelMes);
  $('adjustBolsaBtn').addEventListener('click', function(){
    $('bolsaAdjustDate').value = gfHoy();
    $('bolsaAdjustAmount').value = '';
    $('bolsaAdjustNote').value = '';
    abrirModal('bolsaAdjustModal');
  });
  $('saveBolsaAdjustBtn').addEventListener('click', function(){
    var monto = gfNum($('bolsaAdjustAmount').value);
    if (monto === 0){ toast('Captura un monto distinto de cero.', 'warning'); return; }
    DB.guardarRegistro('ajustesBolsa', {
      id:gfId(), bolsa:$('bolsaAdjustSelect').value,
      date:$('bolsaAdjustDate').value || gfHoy(), amount:monto,
      note:$('bolsaAdjustNote').value
    });
    cerrarModal('bolsaAdjustModal');
    refrescarTodo();
    toast('Ajuste de bolsa guardado.', 'success');
  });

  /* Formularios contabilidad */
  $('saveIncomeBtn').addEventListener('click', guardarIngresoUI);
  $('incomeCategory').addEventListener('change', function(){
    actualizarPreviewNomina({reiniciarInterruptor:true});
  });
  $('incomeAmount').addEventListener('input', function(){ actualizarPreviewNomina({}); });
  $('incomeDistribuye').addEventListener('change', function(){ actualizarPreviewNomina({}); });
  ['distBase','distPersonal','distInversion','distPpr','distNuGbm'].forEach(function(id){
    $(id).addEventListener('input', verificarDistribucionUI);
  });
  $('saveExpenseBtn').addEventListener('click', guardarGastoUI);
  $('expenseCategory').addEventListener('change', function(){
    $('expenseBolsa').value = gfBolsaDeCategoria(this.value);
    actualizarInfoGasto();
  });
  ['expenseDate','expensePaymentMethod','expenseAmount'].forEach(function(id){
    $(id).addEventListener('input', actualizarInfoGasto);
    $(id).addEventListener('change', actualizarInfoGasto);
  });
  $('savePaymentBtn').addEventListener('click', guardarPagoUI);
  $('paymentType').addEventListener('change', actualizarFormularioPago);
  $('paymentCardCycle').addEventListener('change', function(){
    var opcion = this.selectedOptions[0];
    if (opcion) $('paymentAmount').value = gfNum(opcion.getAttribute('data-porpagar')).toFixed(2);
  });
  $('saveDebtBtn').addEventListener('click', guardarDeudaUI);
  ['debtAmount','debtTerm','debtMonthlyPayment','debtInterestRate'].forEach(function(id){
    $(id).addEventListener('input', calcularDeudaUI);
  });

  /* Inversiones y portafolio */
  $('addInvestmentBtn').addEventListener('click', function(){ abrirInversion(); });
  $('sellStockBtn').addEventListener('click', function(){ abrirVenta(); });
  $('addDividendBtn').addEventListener('click', function(){ abrirDividendo(); });
  $('saveInvestmentBtn').addEventListener('click', guardarInversionUI);
  $('investmentType').addEventListener('change', actualizarFormularioInversion);
  $('stockName').addEventListener('change', sugerirTickerUI);
  ['investmentAmount','investmentTerm','investmentRate','stockPrice','stockQuantity','gbmCommission']
    .forEach(function(id){ $(id).addEventListener('input', calcularInversionUI); });
  $('saveSaleBtn').addEventListener('click', guardarVentaUI);
  ['saleInvestment','salePrice','quantitySold'].forEach(function(id){
    $(id).addEventListener('input', actualizarVentaUI);
    $(id).addEventListener('change', actualizarVentaUI);
  });
  $('saveDividendBtn').addEventListener('click', guardarDividendoUI);
  ['dividendInvestment','dividendAmount','dividendFrequency','dividendDate'].forEach(function(id){
    $(id).addEventListener('input', actualizarDividendoUI);
    $(id).addEventListener('change', actualizarDividendoUI);
  });
  ['invSearch','invClassFilter'].forEach(function(id){
    $(id).addEventListener('input', function(){ UI.paginaInversiones = 1; renderInversiones(); aplicarPrivacidad(); });
    $(id).addEventListener('change', function(){ UI.paginaInversiones = 1; renderInversiones(); aplicarPrivacidad(); });
  });
  $('updatePricesBtn').addEventListener('click', abrirPrecios);
  $('savePricesBtn').addEventListener('click', guardarPreciosUI);

  /* Metas */
  $('calculateGoalBtn').addEventListener('click', calcularMetaUI);
  $('peopleMinusBtn').addEventListener('click', function(){
    $('goalPeople').value = Math.max(1, gfNum($('goalPeople').value) - 1);
  });
  $('peoplePlusBtn').addEventListener('click', function(){
    $('goalPeople').value = Math.min(10, gfNum($('goalPeople').value) + 1);
  });
  $('goalTemplateBtn').addEventListener('click', function(){ abrirMeta(null, true); });
  $('addGoalBtn').addEventListener('click', function(){ abrirMeta(); });
  $('saveCalculatedGoalBtn').addEventListener('click', function(){
    if (!UI.metaCalculada) return;
    abrirMeta();
    $('goalFormName').value = UI.metaCalculada.goalName;
    $('goalFormAmount').value = UI.metaCalculada.goalAmount;
    $('goalFormMonths').value = Math.round(UI.metaCalculada.targetYears * 12);
    actualizarPreviewMeta();
  });
  $('saveGoalBtn').addEventListener('click', guardarMetaUI);
  ['goalFormAmount','goalFormMonths','goalFormDate','goalPctBase','goalPctPersonal'].forEach(function(id){
    $(id).addEventListener('input', actualizarPreviewMeta);
    $(id).addEventListener('change', actualizarPreviewMeta);
  });
  $('goalFormType').addEventListener('change', function(){
    if (this.value === 'carro'){ $('goalPctBase').value = 50; $('goalPctPersonal').value = 50; }
    if (this.value === 'vivienda' || this.value === 'emergencia'){ $('goalPctBase').value = 80; $('goalPctPersonal').value = 20; }
    if (this.value === 'viaje'){ $('goalPctBase').value = 0; $('goalPctPersonal').value = 100; }
    actualizarPreviewMeta();
  });
  $('saveGoalPaymentBtn').addEventListener('click', guardarAbonoMetaUI);

  /* Reportes */
  $('reportPeriod').addEventListener('change', function(){
    $('customDateRange').style.display = this.value === 'custom' ? 'block' : 'none';
  });
  $('generateReportBtn').addEventListener('click', generarReporteUI);

  /* Ajustes */
  ['cfgPctBase','cfgPctPersonal','cfgPctInversion','cfgPctPpr','cfgPctNuGbm'].forEach(function(id){
    $(id).addEventListener('input', actualizarNotaDistribucion);
  });
  /* Volver al estimado: limpia el campo; al guardar ajustes
     el fondo vuelve a estimarse desde el historial. */
  $('cfgSaldoLiquidoEstimadoBtn').addEventListener('click', function(){
    $('cfgSaldoLiquidoReal').value = '';
    $('cfgSaldoLiquidoNota').textContent =
      'Al guardar ajustes, tu fondo volverá al estimado desde tu historial (sin GBM ni PPR).';
    toast('Saldo real borrado del campo. Guarda ajustes para volver al estimado.', 'info');
  });
  $('settingsForm').addEventListener('submit', function(ev){
    ev.preventDefault();
    var suma = gfNum($('cfgPctBase').value) + gfNum($('cfgPctPersonal').value) + gfNum($('cfgPctInversion').value);
    if (suma !== 100){
      toast('Base + personales + inversión debe sumar 100%.', 'warning'); return;
    }
    DB.estado.config.corteDia = Math.min(31, Math.max(1, gfNum($('cfgCorteDia').value) || 22));
    DB.estado.config.pagoDia = Math.min(31, Math.max(1, gfNum($('cfgPagoDia').value) || 9));
    DB.estado.config.frecuenciaNomina = $('cfgFrecuenciaNomina').value;
    DB.estado.config.mesesEmergencia = Math.min(12, Math.max(1, gfNum($('cfgMesesEmergencia').value) || 3));
    /* --- INICIO: guardar saldo real líquido (opcional) ---
       Vacío vuelve al estimado. Un monto >= 0 (incluido $0)
       manda como fondo contado; la fecha se actualiza solo
       cuando el monto cambia o aún no había captura. */
    var saldoRealTexto = String($('cfgSaldoLiquidoReal').value || '').trim();
    if (saldoRealTexto === ''){
      DB.estado.config.saldoLiquidoReal = null;
      DB.estado.config.saldoLiquidoRealFecha = null;
    } else {
      var saldoRealNuevo = Number(saldoRealTexto);
      if (!isFinite(saldoRealNuevo) || saldoRealNuevo < 0){
        toast('El saldo real en cuentas líquidas debe ser un monto válido mayor o igual a $0, o déjalo vacío para usar el estimado.', 'warning');
        return;
      }
      if (DB.estado.config.saldoLiquidoReal !== saldoRealNuevo ||
          !DB.estado.config.saldoLiquidoRealFecha){
        DB.estado.config.saldoLiquidoRealFecha = gfHoy();
      }
      DB.estado.config.saldoLiquidoReal = saldoRealNuevo;
    }
    /* --- FIN: guardar saldo real líquido --- */
    DB.estado.config.distribucion = {
      base:gfNum($('cfgPctBase').value), personal:gfNum($('cfgPctPersonal').value),
      inversion:gfNum($('cfgPctInversion').value), ppr:gfNum($('cfgPctPpr').value),
      nuGbm:gfNum($('cfgPctNuGbm').value)
    };
    /* Recalcula el ciclo de los cargos con tarjeta según el nuevo corte */
    DB.estado.transacciones.forEach(function(t){
      if (t.type === 'expense' && t.paymentMethod === 'tarjeta_credito'){
        t.cardCycle = gfCorteDeFecha(t.date, DB.estado.config.corteDia);
      }
    });
    DB.guardar();
    refrescarTodo();
    toast('Ajustes guardados.', 'success');
  });

  /* Instalación PWA */
  window.addEventListener('beforeinstallprompt', function(ev){
    ev.preventDefault();
    UI.deferredInstall = ev;
    $('installBtn').style.display = 'inline-block';
  });
  $('installBtn').addEventListener('click', function(){
    if (!UI.deferredInstall) return;
    UI.deferredInstall.prompt();
    UI.deferredInstall.userChoice.then(function(){ UI.deferredInstall = null; });
  });
  window.addEventListener('appinstalled', function(){
    UI.deferredInstall = null;
    $('installBtn').style.display = 'none';
    toast('App instalada. Ya la puedes abrir desde tu pantalla de inicio.', 'success');
  });
}
/* ===== FIN: conectar eventos ===== */

/* ===== INICIO: avisos al abrir (corte y pago cercanos) ===== */
function avisosAlAbrir(){
  var alertas = gfAlertas(DB.estado).filter(function(a){ return a.nivel === 'danger'; });
  if (alertas.length){
    alerta('🚨 Avisos importantes', alertas.map(function(a){
      return '<div class="alert alert-danger"><span>' + esc(a.texto) + '</span></div>';
    }).join(''));
  }
}
/* ===== FIN: avisos al abrir ===== */

/* ===== INICIO: arranque de la aplicación ===== */
document.addEventListener('DOMContentLoaded', function(){
  DB.cargar();
  UI.privacidad = !!DB.estado.config.privacidad;
  poblarSelectoresFijos();
  conectarEventos();
  $('loadingIndicator').style.display = 'none';
  $('mainContent').style.display = 'block';
  /* Atajos del manifest: ./?tab=investments abre esa sección. */
  var tabInicial = 'accounting';
  try{
    var paramTab = new URLSearchParams(window.location.search).get('tab');
    if (['accounting','investments','portfolio','budget','savings','reports','settings'].indexOf(paramTab) >= 0){
      tabInicial = paramTab;
    }
  }catch(e){ /* sin parámetros: Contabilidad */ }
  activarTab(tabInicial);
  avisosAlAbrir();
  if ('serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').then(function(registro){
      /* Aviso de nueva versión: sin recargar a la fuerza. */
      registro.addEventListener('updatefound', function(){
        var nuevo = registro.installing;
        if (!nuevo) return;
        nuevo.addEventListener('statechange', function(){
          if (nuevo.state === 'installed' && navigator.serviceWorker.controller){
            var banner = $('updateBanner');
            if (banner) banner.hidden = false;
          }
        });
      });
    }).catch(function(e){
      console.warn('Service worker no registrado:', e);
    });
    var btnRecargar = $('updateReloadBtn');
    if (btnRecargar) btnRecargar.addEventListener('click', function(){ window.location.reload(); });
    var btnDespues = $('updateDismissBtn');
    if (btnDespues) btnDespues.addEventListener('click', function(){
      $('updateBanner').hidden = true;
    });
  }
});
/* ===== FIN: arranque de la aplicación ===== */

/* ============================================================
   FIN: app.js
   ============================================================ */
