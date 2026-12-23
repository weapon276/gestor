/* ============================================================
   INICIO: analisis.js — Motor de cálculos del Gestor Financiero
   Qué hace: reimplementa en el navegador las funciones de
   análisis del codigo.gs (portafolio, evolución, análisis
   financiero, déficit, saldo anterior, plan de ahorro, despensa,
   amortización) corrigiendo el doble conteo de plusvalía, y
   suma: ciclo de tarjeta 22/9, bolsas 50/30/20 con inversión
   apartada, liquidez/fondo de emergencia, metas con reparto
   base/personal y consejos según comportamiento real.
   Todas las funciones son puras: reciben datos y devuelven cifras.
   ============================================================ */
'use strict';

/* ===== INICIO: utilidades de fecha ===== */
function gfMesDe(fecha){ return String(fecha || '').slice(0,7); }
function gfMesActual(){ return gfHoy().slice(0,7); }
function gfMesAnterior(mes){
  var p = String(mes || gfMesActual()).split('-');
  var d = new Date(parseInt(p[0],10), parseInt(p[1],10) - 2, 1);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
}
function gfDiasEnMes(mes){
  var p = String(mes).split('-');
  return new Date(parseInt(p[0],10), parseInt(p[1],10), 0).getDate();
}
function gfDiasEntre(a, b){
  var da = new Date(a + 'T12:00:00'), db = new Date(b + 'T12:00:00');
  return Math.round((db - da) / 86400000);
}
function gfSumarMeses(fecha, meses){
  var d = new Date(fecha + 'T12:00:00');
  d.setMonth(d.getMonth() + meses);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function gfNombreMes(mes){
  var nombres = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  var p = String(mes).split('-');
  return (nombres[parseInt(p[1],10)-1] || mes) + ' ' + p[0];
}
function gfAnioDe(fecha){ return String(fecha || '').slice(0,4); }
function gfAnioActual(){ return gfHoy().slice(0,4); }
function gfFechaLarga(fecha){
  var meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  var p = String(fecha || '').split('-');
  if (p.length !== 3) return String(fecha || '');
  return parseInt(p[2],10) + ' ' + (meses[parseInt(p[1],10)-1] || p[1]) + ' ' + p[0];
}
/* ===== FIN: utilidades de fecha ===== */

/* ===== INICIO: gfInteresCompuesto — equivale a calculateCompoundInterest ===== */
function gfInteresCompuesto(principal, tasaAnual, dias){
  principal = gfNum(principal); tasaAnual = gfNum(tasaAnual); dias = gfNum(dias);
  var tasaDiaria = tasaAnual / 100 / 365;
  var montoFinal = principal * Math.pow(1 + tasaDiaria, dias);
  var ganancia = montoFinal - principal;
  var isr = ganancia * 0.005;
  return {
    principal: principal, annualRate: tasaAnual, days: dias,
    dailyRate: tasaDiaria * 100, finalAmount: montoFinal,
    earnings: ganancia, isr: isr, netEarnings: ganancia - isr,
    effectiveAnnualRate: (Math.pow(1 + tasaDiaria, 365) - 1) * 100
  };
}
/* ===== FIN: gfInteresCompuesto ===== */

/* ===== INICIO: gfRentaFijaDevengada — ganancia solo desde el registro =====
   Qué hace: regla de Alan (19 dic 2026, v9): la renta fija solo
   cuenta desde la fecha en que se registró la inversión, no como
   si todo el año hubiera cobrado. Devengado a hoy =
   monto × ((1 + tasa/100/365)^min(días desde registro, plazo) − 1),
   con ISR devengado proporcional (0.5% de la ganancia devengada).
   Valor de la posición = monto + devengado − ISR devengado.
   El campo `earnings` importado de Sheets ya NO manda: venía
   proyectado/mal (ej. $874.40 sobre $608.82) y se conserva solo
   como dato importado para mostrar la diferencia, nunca se suma.
   Lo proyectado al vencimiento se devuelve aparte, etiquetado.
   Si faltan tasa, plazo o fecha: devengado 0 y sinDatos=true
   («sin tasa/plazo: no se estima»), nunca se inventa una ganancia. */
function gfRentaFijaDevengada(inv, hoy){
  inv = inv || {};
  hoy = hoy || gfHoy();
  var principal = gfNum(inv.amount);
  var tasa = gfNum(inv.rate);
  var plazo = Math.round(gfNum(inv.term));
  var fechaRegistro = gfFecha(inv.date);
  var earningsImportado = gfNum(inv.earnings);
  var sinDatos = !(tasa > 0 && plazo > 0 && fechaRegistro);
  var diasTranscurridos = fechaRegistro
    ? Math.max(0, gfDiasEntre(fechaRegistro, hoy)) : 0;
  var diasDevengados = sinDatos ? 0 : Math.min(diasTranscurridos, plazo);
  var devengado = sinDatos ? 0
    : principal * (Math.pow(1 + tasa / 100 / 365, diasDevengados) - 1);
  var isrDevengado = devengado * 0.005;
  var proyectadoVencimiento = sinDatos ? 0
    : principal * (Math.pow(1 + tasa / 100 / 365, plazo) - 1);
  var isrVencimiento = proyectadoVencimiento * 0.005;
  return {
    principal: principal, tasa: tasa, plazo: plazo,
    fechaRegistro: fechaRegistro,
    diasTranscurridos: diasTranscurridos,
    diasDevengados: diasDevengados,
    devengado: devengado, isrDevengado: isrDevengado,
    netoDevengado: devengado - isrDevengado,
    valor: principal + devengado - isrDevengado,
    proyectadoVencimiento: proyectadoVencimiento,
    isrVencimiento: isrVencimiento,
    netoVencimiento: proyectadoVencimiento - isrVencimiento,
    valorVencimiento: principal + proyectadoVencimiento - isrVencimiento,
    vencido: !sinDatos && diasTranscurridos >= plazo,
    sinDatos: sinDatos,
    earningsImportado: earningsImportado,
    diferenciaImportado: earningsImportado - devengado
  };
}
/* ===== FIN: gfRentaFijaDevengada ===== */

/* ===== INICIO: gfClasificarDividendo — cobrado solo desde la compra =====
   Qué hace: regla de Alan (v9): un dividendo cuenta como COBRADO
   solo si su fecha está entre la fecha de registro de su inversión
   y hoy. Fecha futura = «programado» (aún no cobrado, no suma en
   cobrados ni en rendimiento). Fecha anterior a la compra =
   «antes_de_compra» (no cuenta como cobrado de esa posición).
   Sin inversión enlazada = «historico»: posiciones ya cerradas en
   Sheets; no se puede verificar la compra, pero el pago quedó
   registrado y su fecha ya pasó, así que cuenta como cobrado y se
   etiqueta histórico (con los datos de Alan son 22 por $43.64). */
function gfClasificarDividendo(dividendo, inversion, hoy){
  hoy = hoy || gfHoy();
  var fecha = gfFecha(dividendo && dividendo.dividendDate);
  if (!fecha) return 'sin_fecha';
  if (fecha > hoy) return 'programado';
  if (!inversion) return 'historico';
  var fechaCompra = gfFecha(inversion.date);
  if (fechaCompra && fecha < fechaCompra) return 'antes_de_compra';
  return 'cobrado';
}
/* ===== FIN: gfClasificarDividendo ===== */

/* ===== INICIO: gfResumenDividendos — cobrados vs programados/excluidos =====
   Qué hace: separa los dividendos registrados en cobrados (únicos
   que suman en totales y rendimiento), programados (fecha futura)
   y excluidos por ser anteriores a la compra. Devuelve totales,
   conteos, desglose de cobrados por año y la clasificación de cada
   registro por id para pintar la tabla con su estado. */
function gfResumenDividendos(estado, hoy){
  hoy = hoy || gfHoy();
  var invPorId = {};
  (estado.inversiones || []).forEach(function(i){ invPorId[String(i.id)] = i; });
  var resumen = {
    cobrados: 0, conteoCobrados: 0,
    historicos: 0, conteoHistoricos: 0,
    programados: 0, conteoProgramados: 0,
    excluidosAntesCompra: 0, conteoExcluidos: 0,
    porAnio: {}, estadoPorId: {}
  };
  (estado.dividendos || []).forEach(function(d){
    var clase = gfClasificarDividendo(d, invPorId[String(d.investmentId)], hoy);
    resumen.estadoPorId[String(d.id)] = clase;
    var monto = gfNum(d.dividendAmount);
    if (clase === 'cobrado' || clase === 'historico'){
      resumen.cobrados += monto;
      resumen.conteoCobrados++;
      if (clase === 'historico'){
        resumen.historicos += monto;
        resumen.conteoHistoricos++;
      }
      var anio = gfAnioDe(d.dividendDate);
      resumen.porAnio[anio] = (resumen.porAnio[anio] || 0) + monto;
    } else if (clase === 'programado'){
      resumen.programados += monto;
      resumen.conteoProgramados++;
    } else if (clase === 'antes_de_compra'){
      resumen.excluidosAntesCompra += monto;
      resumen.conteoExcluidos++;
    }
  });
  return resumen;
}
/* ===== FIN: gfResumenDividendos ===== */

/* ===== INICIO: gfDividendoEstimadoRestoAnio — estimado prorrateado =====
   Qué hace: estima SOLO lo que falta del año en curso, no el año
   completo: una posición comprada en noviembre no estima 12 meses
   de dividendos de este año. Estimado = valor actual × yield% ×
   días que faltan del año/365, repartido según la frecuencia de
   pago (pagos que faltan ≈ días restantes × pagos por año/365).
   Es un ESTIMADO AÚN NO COBRADO: nunca se suma a cobrados ni al
   rendimiento. El yield lo captura Alan por posición (o viene de
   su registro); si no hay yield capturado, el estimado es 0: la
   app no inventa un yield de catálogo. */
function gfDividendoEstimadoRestoAnio(valorActual, yieldPct, frecuencia, hoy, fechaPrimeraCompra){
  hoy = hoy || gfHoy();
  var pagosAnio = {mensual:12, trimestral:4, semestral:2, anual:1, no_paga:0}[frecuencia] || 0;
  var anualTeorico = (gfNum(valorActual) > 0 && gfNum(yieldPct) > 0 && pagosAnio > 0)
    ? gfNum(valorActual) * gfNum(yieldPct) / 100 : 0;
  var inicio = hoy;
  if (fechaPrimeraCompra && gfFecha(fechaPrimeraCompra) > inicio){
    inicio = gfFecha(fechaPrimeraCompra);
  }
  var finAnio = gfAnioDe(inicio) + '-12-31';
  var diasRestantes = Math.max(0, gfDiasEntre(inicio, finAnio));
  var pagosRestantes = pagosAnio > 0 ? diasRestantes * pagosAnio / 365 : 0;
  return {
    anualTeorico: anualTeorico,
    restoAnio: anualTeorico * diasRestantes / 365,
    proximoPago: pagosAnio > 0 ? anualTeorico / pagosAnio : 0,
    pagosPorAnio: pagosAnio,
    pagosRestantesEstimados: pagosRestantes,
    diasRestantes: diasRestantes,
    anio: gfAnioDe(inicio)
  };
}
/* ===== FIN: gfDividendoEstimadoRestoAnio ===== */

/* ===== INICIO: gfPosiciones — agrupa compras GBM por ticker =====
   Qué hace: costo promedio ponderado, cantidad neta (compras
   menos ventas), precio actual capturado, plusvalía $ y %,
   dividendos cobrados (solo desde la fecha de compra, v9) y
   estimados prorrateados a lo que falta del año, sin cobrar.
   Corrección vs .gs: la plusvalía NO suma dos veces el valor
   de las acciones; valor = cantidad × precio actual y
   plusvalía = valor − costo neto + dividendos + ventas. */
function gfPosiciones(estado){
  var porTicker = {};
  estado.inversiones.filter(function(i){ return i.status === 'active' && i.stockName; })
    .forEach(function(inv){
      var t = inv.stockName;
      if (!porTicker[t]){
        porTicker[t] = {
          ticker:t, assetClass:inv.assetClass || 'Acción',
          paysDividend:!!inv.paysDividend, dividendFrequency:inv.dividendFrequency || 'no_paga',
          yieldPct:gfNum(inv.yieldPct), quantity:0, totalCost:0,
          currentPrice:0, priceUpdatedAt:null, compras:0, investmentIds:[],
          fechaPrimeraCompra:gfFecha(inv.date)
        };
      }
      var p = porTicker[t];
      p.quantity += gfNum(inv.quantity);
      p.totalCost += gfNum(inv.amount) + gfNum(inv.commission);
      p.compras++;
      p.investmentIds.push(inv.id);
      var fechaCompra = gfFecha(inv.date);
      if (fechaCompra && (!p.fechaPrimeraCompra || fechaCompra < p.fechaPrimeraCompra)){
        p.fechaPrimeraCompra = fechaCompra;
      }
      if (gfNum(inv.yieldPct) > 0) p.yieldPct = gfNum(inv.yieldPct);
      p.assetClass = inv.assetClass || p.assetClass;
      p.paysDividend = !!inv.paysDividend;
      p.dividendFrequency = inv.dividendFrequency || p.dividendFrequency;
    });

  Object.keys(porTicker).forEach(function(t){
    var p = porTicker[t];
    var precioGuardado = estado.precios && estado.precios[t];
    if (precioGuardado && gfNum(precioGuardado.precio) > 0){
      p.currentPrice = gfNum(precioGuardado.precio);
      p.priceUpdatedAt = precioGuardado.fecha || null;
    } else {
      var ultima = estado.inversiones.filter(function(i){ return i.stockName === t && gfNum(i.currentPrice) > 0; })
        .sort(function(a,b){ return String(b.priceUpdatedAt||'').localeCompare(String(a.priceUpdatedAt||'')); })[0];
      if (ultima){ p.currentPrice = gfNum(ultima.currentPrice); p.priceUpdatedAt = ultima.priceUpdatedAt; }
    }
    var ventas = estado.ventas.filter(function(v){ return p.investmentIds.indexOf(String(v.investmentId)) >= 0; });
    var vendidas = ventas.reduce(function(s,v){ return s + gfNum(v.quantitySold); }, 0);
    var gananciaVentas = ventas.reduce(function(s,v){ return s + gfNum(v.profitLoss); }, 0);
    var costoPromedioAntes = p.quantity > 0 ? p.totalCost / p.quantity : 0;
    p.quantitySold = vendidas;
    p.quantity = Math.max(0, p.quantity - vendidas);
    p.totalCost = costoPromedioAntes * p.quantity;
    p.averageCost = p.quantity > 0 ? p.totalCost / p.quantity : costoPromedioAntes;
    p.currentValue = p.currentPrice > 0 ? p.currentPrice * p.quantity : p.totalCost;
    p.sinPrecioActual = !(p.currentPrice > 0);
    p.plusvalia = p.currentValue - p.totalCost;
    p.plusvaliaPct = p.totalCost > 0 ? (p.plusvalia / p.totalCost) * 100 : 0;
    /* Dividendos de la posición por fecha (v9): cobrados solo
       entre la compra de cada inversión y hoy; futuros quedan
       programados y los anteriores a la compra no cuentan. */
    var invPorIdPos = {};
    estado.inversiones.forEach(function(i){ invPorIdPos[String(i.id)] = i; });
    p.dividendosCobrados = 0;
    p.dividendosProgramados = 0;
    p.dividendosExcluidos = 0;
    estado.dividendos
      .filter(function(d){ return p.investmentIds.indexOf(String(d.investmentId)) >= 0; })
      .forEach(function(d){
        var clase = gfClasificarDividendo(d, invPorIdPos[String(d.investmentId)]);
        if (clase === 'cobrado' || clase === 'historico') p.dividendosCobrados += gfNum(d.dividendAmount);
        else if (clase === 'programado') p.dividendosProgramados += gfNum(d.dividendAmount);
        else if (clase === 'antes_de_compra') p.dividendosExcluidos += gfNum(d.dividendAmount);
      });
    p.gananciaVentas = gananciaVentas;
    /* Estimado prorrateado a lo que falta del año (v9): ya no se
       asume el año completo para compras recientes. Sigue siendo
       estimado aún no cobrado, fuera de cobrados y rendimiento. */
    var estimado = p.paysDividend
      ? gfDividendoEstimadoRestoAnio(p.currentValue, p.yieldPct,
          p.dividendFrequency, null, p.fechaPrimeraCompra)
      : {anualTeorico:0, restoAnio:0, proximoPago:0, pagosPorAnio:0,
         pagosRestantesEstimados:0, diasRestantes:0, anio:gfAnioActual()};
    p.dividendoAnualTeorico = estimado.anualTeorico;
    p.dividendoEstimadoRestoAnio = estimado.restoAnio;
    /* Compatibilidad: el campo viejo ahora guarda el estimado del
       resto del año, no el año completo. */
    p.dividendoAnualEstimado = estimado.restoAnio;
    p.proximoDividendoEstimado = estimado.proximoPago;
    p.pagosPorAnio = estimado.pagosPorAnio;
    p.pagosRestantesEstimados = estimado.pagosRestantesEstimados;
  });
  return Object.keys(porTicker).map(function(t){ return porTicker[t]; })
    .filter(function(p){ return p.quantity > 0 || p.totalCost > 0; })
    .sort(function(a,b){ return b.currentValue - a.currentValue; });
}
/* ===== FIN: gfPosiciones ===== */

/* ===== INICIO: gfAnalisisPortafolio — equivale a getPortfolioAnalysis ===== */
function gfAnalisisPortafolio(estado){
  var posiciones = gfPosiciones(estado);
  var fijas = estado.inversiones.filter(function(i){ return i.status === 'active' && !i.stockName; });
  /* Renta fija por fecha de registro (v9): valor = principal +
     devengado a hoy − ISR devengado. El `earnings` importado de
     Sheets ya no se suma como cobrado; lo proyectado al
     vencimiento va aparte, etiquetado. */
  var rentaFija = {
    principal:0, devengado:0, isrDevengado:0, netoDevengado:0,
    valor:0, proyectadoVencimiento:0, netoVencimiento:0,
    valorVencimiento:0, earningsImportado:0, sinDatos:0,
    posiciones:fijas.length
  };
  fijas.forEach(function(i){
    var d = gfRentaFijaDevengada(i);
    rentaFija.principal += d.principal;
    rentaFija.devengado += d.devengado;
    rentaFija.isrDevengado += d.isrDevengado;
    rentaFija.netoDevengado += d.netoDevengado;
    rentaFija.valor += d.valor;
    rentaFija.proyectadoVencimiento += d.proyectadoVencimiento;
    rentaFija.netoVencimiento += d.netoVencimiento;
    rentaFija.valorVencimiento += d.valorVencimiento;
    rentaFija.earningsImportado += d.earningsImportado;
    if (d.sinDatos) rentaFija.sinDatos++;
  });
  var valorFijas = rentaFija.valor;
  var invertidoFijas = rentaFija.principal;
  var valorGBM = posiciones.reduce(function(s,p){ return s + p.currentValue; }, 0);
  var costoGBM = posiciones.reduce(function(s,p){ return s + p.totalCost; }, 0);
  /* Dividendos cobrados por fecha (v9): programados y anteriores
     a la compra no suman en cobrados ni en rendimiento total. */
  var resumenDividendos = gfResumenDividendos(estado);
  var dividendos = resumenDividendos.cobrados;
  var gananciaVentas = estado.ventas.reduce(function(s,v){ return s + gfNum(v.profitLoss); }, 0);
  var portfolioValue = valorGBM + valorFijas;
  var totalInvested = costoGBM + invertidoFijas;
  var plusvalia = portfolioValue - totalInvested;
  var totalReturn = plusvalia + dividendos + gananciaVentas;

  var porClase = {};
  posiciones.forEach(function(p){
    if (!porClase[p.assetClass]) porClase[p.assetClass] = {clase:p.assetClass, invertido:0, valor:0, posiciones:0};
    porClase[p.assetClass].invertido += p.totalCost;
    porClase[p.assetClass].valor += p.currentValue;
    porClase[p.assetClass].posiciones++;
  });
  if (fijas.length){
    if (!porClase['Fija']) porClase['Fija'] = {clase:'Fija', invertido:0, valor:0, posiciones:0};
    porClase['Fija'].invertido += invertidoFijas;
    porClase['Fija'].valor += valorFijas;
    porClase['Fija'].posiciones += fijas.length;
  }
  var composicion = Object.keys(porClase).map(function(k){
    var c = porClase[k];
    c.porcentaje = portfolioValue > 0 ? c.valor / portfolioValue * 100 : 0;
    c.plusvalia = c.valor - c.invertido;
    c.plusvaliaPct = c.invertido > 0 ? c.plusvalia / c.invertido * 100 : 0;
    return c;
  }).sort(function(a,b){ return b.valor - a.valor; });

  var hhi = posiciones.reduce(function(s,p){
    var pct = portfolioValue > 0 ? p.currentValue / portfolioValue * 100 : 0;
    return s + pct * pct;
  }, 0);
  if (valorFijas > 0 && portfolioValue > 0){
    var pctF = valorFijas / portfolioValue * 100;
    hhi += pctF * pctF;
  }
  return {
    posiciones: posiciones, composicion: composicion,
    portfolioValue: portfolioValue, totalInvested: totalInvested,
    plusvalia: plusvalia,
    plusvaliaPct: totalInvested > 0 ? plusvalia / totalInvested * 100 : 0,
    totalReturn: totalReturn,
    returnPercentage: totalInvested > 0 ? totalReturn / totalInvested * 100 : 0,
    totalDividends: dividendos, gananciaVentas: gananciaVentas,
    dividendosResumen: resumenDividendos,
    rentaFija: rentaFija,
    /* Estimado del resto del año, aún no cobrado (v9). El campo
       viejo dividendoAnualEstimado conserva ese mismo valor
       prorrateado por compatibilidad; el anual teórico completo
       va aparte y solo como referencia. */
    dividendoEstimadoRestoAnio: posiciones.reduce(function(s,p){ return s + p.dividendoEstimadoRestoAnio; }, 0),
    dividendoAnualEstimado: posiciones.reduce(function(s,p){ return s + p.dividendoEstimadoRestoAnio; }, 0),
    dividendoAnualTeorico: posiciones.reduce(function(s,p){ return s + p.dividendoAnualTeorico; }, 0),
    activeInvestmentsCount: estado.inversiones.filter(function(i){ return i.status === 'active'; }).length,
    soldInvestmentsCount: estado.inversiones.filter(function(i){ return i.status === 'sold'; }).length,
    concentrationIndex: hhi,
    concentrationLevel: hhi > 5000 ? 'Alta' : hhi > 2500 ? 'Media' : 'Baja',
    diversificationScore: Math.max(0, Math.min(100, Math.round(100 - hhi / 100))),
    ultimaActualizacionPrecios: estado.config.ultimaActualizacionPrecios || null
  };
}
/* ===== FIN: gfAnalisisPortafolio ===== */

/* ===== INICIO: gfEvolucionPortafolio — historial diario real + invertido =====
   Qué hace: usa el historial diario que se guarda al actualizar
   precios (valor real de ese día). Si aún no hay historial,
   reconstruye solo el capital invertido acumulado por fecha,
   sin inventar valores de mercado pasados. */
function gfEvolucionPortafolio(estado){
  var historial = (estado.historialPortafolio || []).slice()
    .sort(function(a,b){ return String(a.fecha).localeCompare(String(b.fecha)); });
  if (historial.length){
    return historial.map(function(h){
      return {date:h.fecha, portfolioValue:gfNum(h.valor), totalInvested:gfNum(h.invertido),
        totalReturn:gfNum(h.valor) - gfNum(h.invertido)};
    });
  }
  var eventos = [];
  estado.inversiones.forEach(function(i){ eventos.push({fecha:i.date, monto:gfNum(i.amount)}); });
  estado.ventas.forEach(function(v){ eventos.push({fecha:v.saleDate, monto:-gfNum(v.salePrice) * gfNum(v.quantitySold)}); });
  eventos.sort(function(a,b){ return String(a.fecha).localeCompare(String(b.fecha)); });
  var acumulado = 0, salida = [];
  eventos.forEach(function(e){
    acumulado += e.monto;
    salida.push({date:e.fecha, portfolioValue:acumulado, totalInvested:acumulado, totalReturn:0});
  });
  return salida;
}
/* ===== FIN: gfEvolucionPortafolio ===== */

/* ===== INICIO: gfRegistrarHistorialHoy — foto diaria del portafolio ===== */
function gfRegistrarHistorialHoy(estado){
  var analisis = gfAnalisisPortafolio(estado);
  var hoy = gfHoy();
  var existente = estado.historialPortafolio.find(function(h){ return h.fecha === hoy; });
  var foto = {id: existente ? existente.id : gfId(), fecha:hoy,
    valor: Math.round(analisis.portfolioValue * 100) / 100,
    invertido: Math.round(analisis.totalInvested * 100) / 100};
  if (existente) Object.assign(existente, foto);
  else estado.historialPortafolio.push(foto);
  return foto;
}
/* ===== FIN: gfRegistrarHistorialHoy ===== */

/* ===== INICIO: gfHistorialAccion — equivale a getStockHistory ===== */
function gfHistorialAccion(estado, ticker){
  var t = String(ticker || '').toUpperCase();
  var compras = estado.inversiones.filter(function(i){ return i.stockName === t; })
    .sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); });
  var ids = compras.map(function(i){ return i.id; });
  var ventas = estado.ventas.filter(function(v){ return ids.indexOf(String(v.investmentId)) >= 0; });
  var cantidad = 0, costo = 0, historial = [];
  compras.forEach(function(inv){
    cantidad += gfNum(inv.quantity);
    costo += gfNum(inv.amount) + gfNum(inv.commission);
    historial.push({date:inv.date, type:'compra', quantity:gfNum(inv.quantity),
      price:gfNum(inv.stockPrice), amount:gfNum(inv.amount),
      runningQuantity:cantidad, averageCost:cantidad > 0 ? costo / cantidad : 0});
  });
  ventas.forEach(function(v){
    var promedio = cantidad > 0 ? costo / cantidad : 0;
    cantidad = Math.max(0, cantidad - gfNum(v.quantitySold));
    costo = promedio * cantidad;
    historial.push({date:v.saleDate, type:'venta', quantity:-gfNum(v.quantitySold),
      price:gfNum(v.salePrice), amount:gfNum(v.salePrice) * gfNum(v.quantitySold),
      profitLoss:gfNum(v.profitLoss), runningQuantity:cantidad,
      averageCost:cantidad > 0 ? costo / cantidad : 0});
  });
  historial.sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); });
  return {stockName:t, currentHoldings:cantidad, totalCost:costo,
    averageCost:cantidad > 0 ? costo / cantidad : 0, history:historial};
}
/* ===== FIN: gfHistorialAccion ===== */

/* ===== INICIO: gfCicloTarjeta — ciclo de corte/pago de la tarjeta =====
   Qué hace: con corte día 22 y pago día 9 del mes siguiente,
   calcula para una fecha a qué corte pertenece el cargo, el
   periodo en curso, el corte anterior por pagar, su fecha
   límite y los días restantes. Comprar justo después del corte
   financia ~48 días sin intereses si se liquida el total. */
function gfFechaConDia(anio, mes, dia){
  var ultimo = new Date(anio, mes, 0).getDate();
  var d = Math.min(dia, ultimo);
  return anio + '-' + String(mes).padStart(2,'0') + '-' + String(d).padStart(2,'0');
}
function gfCorteDeFecha(fecha, corteDia){
  var p = String(fecha).split('-');
  var anio = parseInt(p[0],10), mes = parseInt(p[1],10), dia = parseInt(p[2],10);
  if (dia <= corteDia) return gfFechaConDia(anio, mes, corteDia);
  var sig = new Date(anio, mes, 1);
  return gfFechaConDia(sig.getFullYear(), sig.getMonth()+1, corteDia);
}
function gfFechaLimitePago(corte, pagoDia){
  var p = String(corte).split('-');
  var sig = new Date(parseInt(p[0],10), parseInt(p[1],10), 1);
  return gfFechaConDia(sig.getFullYear(), sig.getMonth()+1, pagoDia);
}
function gfResumenTarjeta(estado, hoy){
  hoy = hoy || gfHoy();
  var corteDia = gfNum(estado.config.corteDia) || 22;
  var pagoDia = gfNum(estado.config.pagoDia) || 9;
  var corteActual = gfCorteDeFecha(hoy, corteDia);
  var p = corteActual.split('-');
  var ant = new Date(parseInt(p[0],10), parseInt(p[1],10) - 2, 1);
  var corteAnterior = gfFechaConDia(ant.getFullYear(), ant.getMonth()+1, corteDia);
  var inicioActual = gfSumarMeses(corteAnterior, 0);
  var diaDespues = new Date(inicioActual + 'T12:00:00'); diaDespues.setDate(diaDespues.getDate() + 1);
  var inicioPeriodo = diaDespues.getFullYear() + '-' + String(diaDespues.getMonth()+1).padStart(2,'0') + '-' + String(diaDespues.getDate()).padStart(2,'0');

  function cargosDeCorte(corte){
    return estado.transacciones.filter(function(t){
      if (t.type !== 'expense' || t.paymentMethod !== 'tarjeta_credito') return false;
      var c = t.cardCycle || gfCorteDeFecha(t.date, corteDia);
      return c === corte;
    });
  }
  function liquidadoDeCorte(corte){
    return estado.pagos.filter(function(pg){
      return pg.kind === 'liquidacion_tarjeta' && pg.cardCycle === corte;
    }).reduce(function(s,pg){ return s + gfNum(pg.amount); }, 0);
  }
  var cargosActual = cargosDeCorte(corteActual);
  var cargosAnterior = cargosDeCorte(corteAnterior);
  var totalActual = cargosActual.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var totalAnterior = cargosAnterior.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var pagadoAnterior = liquidadoDeCorte(corteAnterior);
  var porPagarAnterior = Math.max(0, totalAnterior - pagadoAnterior);
  var limiteAnterior = gfFechaLimitePago(corteAnterior, pagoDia);
  var limiteActual = gfFechaLimitePago(corteActual, pagoDia);
  var deudaTarjetaTotal = 0;
  var cortes = {};
  estado.transacciones.forEach(function(t){
    if (t.type === 'expense' && t.paymentMethod === 'tarjeta_credito'){
      var c = t.cardCycle || gfCorteDeFecha(t.date, corteDia);
      cortes[c] = (cortes[c] || 0) + gfNum(t.amount);
    }
  });
  Object.keys(cortes).forEach(function(c){
    deudaTarjetaTotal += Math.max(0, cortes[c] - liquidadoDeCorte(c));
  });
  return {
    corteDia:corteDia, pagoDia:pagoDia,
    periodoActual:{inicio:inicioPeriodo, corte:corteActual, total:totalActual,
      cargos:cargosActual.length, fechaLimite:limiteActual,
      diasParaCorte:gfDiasEntre(hoy, corteActual)},
    corteAnterior:{corte:corteAnterior, total:totalAnterior, pagado:pagadoAnterior,
      porPagar:porPagarAnterior, fechaLimite:limiteAnterior,
      diasParaPagar:gfDiasEntre(hoy, limiteAnterior),
      liquidado: totalAnterior > 0 && porPagarAnterior <= 0.005},
    deudaTarjetaTotal: deudaTarjetaTotal,
    diasFinanciamientoMax: gfDiasEntre(inicioPeriodo, limiteActual)
  };
}
/* ===== FIN: gfCicloTarjeta ===== */

/* ===== INICIO: gfBolsas — saldos 50/30/20 con inversión apartada =====
   Qué hace: suma las distribuciones registradas y resta los
   gastos de cada bolsa SOLO desde la fecha de la primera
   distribución histórica (inclusive), para comparar periodos
   iguales: el asignado nace con la primera distribución, así
   que los gastos anteriores no pueden restarse de bolsas que
   aún no existían. Esos gastos anteriores no se borran: se
   reportan aparte en gastosAnteriores como nota honesta.
   Con `anio` (ej. '2026'): asignado = distribuciones de ese
   año y usado = gastos de ese año (respetando la regla de la
   primera distribución histórica); los ajustes manuales cuentan
   solo si su fecha cae en ese año. Sin año: acumulado histórico
   completo, porque el dinero disponible y lo apartado no
   desaparecen el 1 de enero (liquidez y consejos usan el
   acumulado). El disponible para gastar es SOLO base +
   personales; lo apartado para inversión nunca es gastable.
   Sin distribuciones, fechaInicio es null y se cuentan todos
   los gastos del alcance (comportamiento anterior). */
function gfBolsas(estado, anio){
  var anioSel = (anio === null || anio === undefined || anio === '' || anio === 'all')
    ? null : String(anio);
  var fechaInicio = null;
  estado.presupuesto.forEach(function(b){
    if (b.date && (!fechaInicio || String(b.date) < fechaInicio)) fechaInicio = String(b.date);
  });
  /* asignado v7 suma también el destino del 20%: gbm y
     fondoEmergencia (de montoGBM/montoFondoEmergencia) y ppr
     (montoPPR nuevo o ppr histórico). Se normaliza cada
     distribución para que registros viejos o creados por la UI
     sin campos nuevos cuenten igual. El nuGbm histórico sin
     destino NO se atribuye a gbm ni a fondo: queda solo en
     nuGbm, sin inventar. */
  var asignado = {base:0, personal:0, inversion:0, ppr:0, nuGbm:0,
    gbm:0, fondoEmergencia:0};
  var distribucionesEnAlcance = 0;
  estado.presupuesto.forEach(function(b){
    if (anioSel && gfAnioDe(b.date) !== anioSel) return;
    distribucionesEnAlcance++;
    var bn = gfNormalizarPresupuesto(b);
    asignado.base += gfNum(bn.essentials);
    asignado.personal += gfNum(bn.personal);
    asignado.inversion += gfNum(bn.investment);
    asignado.ppr += gfNum(bn.ppr);
    asignado.nuGbm += gfNum(bn.nuGbm);
    asignado.gbm += gfNum(bn.montoGBM);
    asignado.fondoEmergencia += gfNum(bn.montoFondoEmergencia);
  });
  var gastado = {base:0, personal:0, inversion:0};
  var gastosAnteriores = {conteo:0, monto:0, porBolsa:{base:0, personal:0, inversion:0}};
  estado.transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta; })
    .forEach(function(t){
      if (anioSel && gfAnioDe(t.date) !== anioSel) return;
      var bolsa = t.bolsa || gfBolsaDeCategoria(t.category);
      if (gastado[bolsa] === undefined) bolsa = 'personal';
      if (fechaInicio && t.date && String(t.date) < fechaInicio){
        gastosAnteriores.conteo++;
        gastosAnteriores.monto += gfNum(t.amount);
        gastosAnteriores.porBolsa[bolsa] += gfNum(t.amount);
      } else {
        gastado[bolsa] += gfNum(t.amount);
      }
    });
  var ajustes = {base:0, personal:0, inversion:0};
  (estado.ajustesBolsa || []).forEach(function(a){
    if (anioSel && a.date && gfAnioDe(a.date) !== anioSel) return;
    if (ajustes[a.bolsa] !== undefined) ajustes[a.bolsa] += gfNum(a.amount);
  });
  var saldo = {
    base: asignado.base - gastado.base + ajustes.base,
    personal: asignado.personal - gastado.personal + ajustes.personal,
    inversion: asignado.inversion - gastado.inversion + ajustes.inversion
  };
  return {
    anio: anioSel,
    asignado:asignado, gastado:gastado, ajustes:ajustes, saldo:saldo,
    disponibleParaGastar: saldo.base + saldo.personal,
    apartadoInversion: saldo.inversion,
    hayDistribuciones: estado.presupuesto.length > 0,
    hayDistribucionesEnAlcance: distribucionesEnAlcance > 0,
    distribucionesEnAlcance: distribucionesEnAlcance,
    fechaInicio: fechaInicio,
    gastosAnteriores: gastosAnteriores
  };
}
/* ===== FIN: gfBolsas ===== */

/* ===== INICIO: gfAniosDisponibles — años con datos + año actual =====
   Qué hace: años presentes en transacciones y distribuciones,
   más el año actual aunque esté vacío (al llegar enero 2027 el
   selector ya lo ofrece sin borrar ni reiniciar 2026). */
function gfAniosDisponibles(estado){
  var set = {};
  set[gfAnioActual()] = true;
  (estado.transacciones || []).forEach(function(t){
    var a = gfAnioDe(t.date); if (/^\d{4}$/.test(a)) set[a] = true;
  });
  (estado.presupuesto || []).forEach(function(b){
    var a = gfAnioDe(b.date); if (/^\d{4}$/.test(a)) set[a] = true;
  });
  return Object.keys(set).sort();
}
/* ===== FIN: gfAniosDisponibles ===== */

/* ===== INICIO: gfDesgloseAnual — resumen comparativo por año =====
   Qué hace: por cada año, ingresos totales y por tipo (nómina,
   tiempo extra, prima dominical, trabajos independientes y el
   resto), gastos totales con base vs personales, balance,
   distribuciones a bolsas del año y disponible/apartado de las
   bolsas de ese año. Nada se borra al cambiar de año: 2026
   queda consultable cuando entre 2027. */
function gfDesgloseAnual(estado){
  return gfAniosDisponibles(estado).map(function(anio){
    var ingresosPorTipo = {salario:0, tiempo_extra:0, prima_dominical:0,
      trabajo_independiente:0, inversiones:0, dividendos:0, ventas:0, otros:0};
    var ingresosTotal = 0, gastosTotal = 0;
    var gastosPorBolsa = {base:0, personal:0, inversion:0};
    estado.transacciones.forEach(function(t){
      if (gfAnioDe(t.date) !== anio) return;
      if (t.type === 'income'){
        var cat = gfNormalizarCategoriaIngreso(t.category);
        if (ingresosPorTipo[cat] === undefined) cat = 'otros';
        ingresosPorTipo[cat] += gfNum(t.amount);
        ingresosTotal += gfNum(t.amount);
      } else if (!t.esLiquidacionTarjeta){
        var bolsa = t.bolsa || gfBolsaDeCategoria(t.category);
        if (gastosPorBolsa[bolsa] === undefined) bolsa = 'personal';
        gastosPorBolsa[bolsa] += gfNum(t.amount);
        gastosTotal += gfNum(t.amount);
      }
    });
    var distribuciones = {conteo:0, total:0, base:0, personal:0,
      inversion:0, ppr:0, nuGbm:0, gbm:0, fondoEmergencia:0};
    estado.presupuesto.forEach(function(b){
      if (gfAnioDe(b.date) !== anio) return;
      var bn = gfNormalizarPresupuesto(b);
      distribuciones.conteo++;
      distribuciones.total += gfNum(bn.amount);
      distribuciones.base += gfNum(bn.essentials);
      distribuciones.personal += gfNum(bn.personal);
      distribuciones.inversion += gfNum(bn.investment);
      distribuciones.ppr += gfNum(bn.ppr);
      distribuciones.nuGbm += gfNum(bn.nuGbm);
      distribuciones.gbm += gfNum(bn.montoGBM);
      distribuciones.fondoEmergencia += gfNum(bn.montoFondoEmergencia);
    });
    var bolsas = gfBolsas(estado, anio);
    return {
      anio: anio,
      ingresosTotal: ingresosTotal,
      ingresosPorTipo: ingresosPorTipo,
      otrosIngresos: ingresosPorTipo.inversiones + ingresosPorTipo.dividendos +
        ingresosPorTipo.ventas + ingresosPorTipo.otros,
      gastosTotal: gastosTotal,
      gastosBase: gastosPorBolsa.base,
      gastosPersonal: gastosPorBolsa.personal,
      gastosInversion: gastosPorBolsa.inversion,
      balance: ingresosTotal - gastosTotal,
      distribuciones: distribuciones,
      bolsasDisponible: bolsas.disponibleParaGastar,
      bolsasApartado: bolsas.apartadoInversion,
      bolsasUsadoBase: bolsas.gastado.base,
      bolsasUsadoPersonal: bolsas.gastado.personal
    };
  });
}
/* ===== FIN: gfDesgloseAnual ===== */

/* ===== INICIO: gfSugerirDestinoInversion — alterna GBM / fondo =====
   Qué hace: esquema pensado por Alan (no fijo): una quincena el
   20% va a GBM y la siguiente al fondo de emergencia (DIDI/Nu),
   decidiendo en cada nómina. Mira la última distribución con
   destino conocido y sugiere el contrario:
   - última 'gbm' -> sugiere 'fondo_emergencia'
   - última 'fondo_emergencia' -> sugiere 'gbm'
   - última 'repartido' o 'ppr' -> sugiere 'fondo_emergencia'
     (tras repartir/PPR, reforzar el fondo primero)
   - sin historial con destino (solo históricos '') -> 'gbm'
   excluirTransactionId: al editar una nómina, excluye su propia
   distribución (coincide contra transactionId o contra el id
   de la distribución) para no sugerir contra sí misma.
   Devuelve {destino, ultimoDestino, ultimaFecha, motivo}. */
function gfSugerirDestinoInversion(estado, excluirTransactionId){
  var excluir = (excluirTransactionId === null ||
    excluirTransactionId === undefined || excluirTransactionId === '')
    ? null : String(excluirTransactionId);
  var candidatas = (estado.presupuesto || [])
    .map(function(b, i){ return {b: gfNormalizarPresupuesto(b), i: i}; })
    .filter(function(x){
      if (!x.b.destinoInversion) return false;
      if (excluir && (String(x.b.transactionId) === excluir ||
          String(x.b.id) === excluir)) return false;
      return true;
    })
    .sort(function(a, b){
      var c = String(b.b.date).localeCompare(String(a.b.date));
      return c !== 0 ? c : b.i - a.i;
    });
  if (!candidatas.length){
    return {destino:'gbm', ultimoDestino:'', ultimaFecha:null,
      motivo:'Sin historial de destino: se sugiere empezar por GBM; la siguiente quincena tocaría fondo de emergencia.'};
  }
  var ultima = candidatas[0].b;
  var destino = ultima.destinoInversion === 'fondo_emergencia'
    ? 'gbm' : 'fondo_emergencia';
  var motivo = ultima.destinoInversion === 'gbm'
    ? 'La última nómina fue a GBM; esta quincena toca fondo de emergencia (DIDI/Nu).'
    : ultima.destinoInversion === 'fondo_emergencia'
      ? 'La última nómina fue al fondo de emergencia; esta quincena toca GBM.'
      : 'La última nómina fue ' +
        (ultima.destinoInversion === 'ppr' ? 'a PPR' : 'repartida') +
        '; se sugiere reforzar el fondo de emergencia (DIDI/Nu).';
  return {destino: destino, ultimoDestino: ultima.destinoInversion,
    ultimaFecha: ultima.date, motivo: motivo};
}
/* ===== FIN: gfSugerirDestinoInversion ===== */

/* ===== INICIO: gfLiquidez — fondo de emergencia SOLO DIDI+Nu =====
   Qué hace: regla de Alan (19 dic 2026, v7): el ÚNICO dinero
   que cuenta como fondo de ahorro/emergencia es el de DIDI y
   Nu. GBM va a largo plazo y NO cuenta; PPR tampoco (hoy ni
   tiene); CETES y otra renta fija NO cuentan para este fondo
   (se informan aparte como rentaFijaNoContada). Ya NO se
   estima el fondo como ingresos − gastos − GBM − PPR.
   - fondoDidiNu: valor actual de inversiones activas sin
     stockName cuya plataforma/tipo normalizado sea didi o nu
     (sin importar mayúsculas), calculado por fecha de registro
     (v9): principal + devengado a hoy − ISR devengado. El
     `earnings` importado de Sheets ya no infla el fondo.
   - fondoContado: saldoLiquidoReal manual si Alan lo capturó
     (la UI lo reetiqueta como ajuste DIDI+Nu); si no,
     fondoDidiNu.
   - Meta: referenciaMensual (gasto base mensual histórico o
     presupuestos base activos) × mesesMeta.
   - nominaTipica: promedio de las últimas 6 transacciones de
     ingreso categoría salario; si no hay, promedio de las
     últimas 6 distribuciones tipo salario; si tampoco, 0.
   - apartado20Tipico: nominaTipica × % inversión de config.
   - metaEnQuincenas: metaEmergencia / nominaTipica.
   - quincenasAlternando: ceil(falta / (apartado20Tipico/2)),
     quincenas calendario metiendo el 20% una quincena sí y
     otra no; mesesAlternando = quincenasAlternando / 2.
   - quincenasCadaQuincena: ceil(falta / apartado20Tipico).
   Si falta es 0, las quincenas son 0. Si no se puede calcular
   (nómina típica o apartado en 0 con falta > 0), el campo es
   null: la UI debe decir «registra tu nómina», no inventar.
   Campos viejos que consume app.js se conservan:
   efectivo, deudaTarjeta, efectivoTrasTarjeta, gbmExcluido,
   gbmCosto, gbmSinPrecio, pprExcluido, largoPlazoExcluido,
   rentaFijaLiquida (= fondoDidiNu), fondoEstimado
   (= fondoDidiNu, ya no es estimado de historial),
   fondoContado, fondoEsManual, saldoLiquidoReal,
   saldoLiquidoRealFecha, disponibleParaGastar,
   apartadoInversion (saldo bolsa inversión, distinto del
   apartado20Tipico), gastoBaseMensual, referenciaMensual,
   mesesCubiertos, mesesMeta, metaEmergencia,
   faltaEmergencia, avanceEmergenciaPct. */
function gfLiquidez(estado){
  var bolsas = gfBolsas(estado);
  var ingresos = estado.transacciones.filter(function(t){ return t.type === 'income'; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var gastos = estado.transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var efectivo = ingresos - gastos;
  var tarjeta = gfResumenTarjeta(estado);
  var efectivoTrasTarjeta = efectivo - tarjeta.deudaTarjetaTotal;

  /* --- INICIO: clasificación DIDI/Nu vs renta fija no contada --- */
  function plataformaFondo(inv){
    var texto = ((inv.platform || '') + ' ' + (inv.type || ''))
      .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/(^|[^a-z])didi([^a-z]|$)/.test(texto)) return 'didi';
    if (/(^|[^a-z])(nu|nubank)([^a-z]|$)/.test(texto)) return 'nu';
    return '';
  }
  var fondoDidi = 0, fondoNu = 0, rentaFijaNoContada = 0;
  var devengadoDidi = 0, devengadoNu = 0;
  var conteoDidi = 0, conteoNu = 0, conteoNoContada = 0;
  estado.inversiones
    .filter(function(i){ return i.status === 'active' && !i.stockName; })
    .forEach(function(i){
      /* Valor por fecha de registro (v9), no earnings de la hoja. */
      var detalle = gfRentaFijaDevengada(i);
      var valor = detalle.valor;
      var plataforma = plataformaFondo(i);
      if (plataforma === 'didi'){ fondoDidi += valor; devengadoDidi += detalle.netoDevengado; conteoDidi++; }
      else if (plataforma === 'nu'){ fondoNu += valor; devengadoNu += detalle.netoDevengado; conteoNu++; }
      else { rentaFijaNoContada += valor; conteoNoContada++; }
    });
  var fondoDidiNu = fondoDidi + fondoNu;
  /* --- FIN: clasificación DIDI/Nu vs renta fija no contada --- */

  /* --- INICIO: dinero excluido del fondo (GBM y PPR) --- */
  var portafolio = gfAnalisisPortafolio(estado);
  var gbmExcluido = portafolio.posiciones
    .reduce(function(s,p){ return s + gfNum(p.currentValue); }, 0);
  var gbmCosto = portafolio.posiciones
    .reduce(function(s,p){ return s + gfNum(p.totalCost); }, 0);
  var gbmSinPrecio = portafolio.posiciones
    .filter(function(p){ return p.sinPrecioActual; }).length;
  var pprExcluido = Math.max(0, gfNum(bolsas.asignado.ppr));
  var largoPlazoExcluido = gbmExcluido + pprExcluido;
  /* --- FIN: dinero excluido del fondo (GBM y PPR) --- */

  /* --- INICIO: fondo contado (DIDI+Nu o ajuste manual) --- */
  var saldoReal = estado.config ? estado.config.saldoLiquidoReal : null;
  var haySaldoReal = saldoReal !== null && saldoReal !== undefined &&
    saldoReal !== '' && isFinite(Number(saldoReal)) && Number(saldoReal) >= 0;
  var fondoContado = haySaldoReal
    ? Math.max(0, Number(saldoReal)) : Math.max(0, fondoDidiNu);
  /* --- FIN: fondo contado (DIDI+Nu o ajuste manual) --- */

  /* --- INICIO: referencia mensual y meta de emergencia --- */
  var mesesConDatos = {};
  estado.transacciones.forEach(function(t){ if (t.date) mesesConDatos[gfMesDe(t.date)] = true; });
  var nMeses = Math.max(1, Object.keys(mesesConDatos).length);
  var gastoBaseMensual = estado.transacciones
    .filter(function(t){ return t.type === 'expense' && (t.bolsa || gfBolsaDeCategoria(t.category)) === 'base'; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0) / nMeses;
  var presupuestos = estado.config.presupuestos || {};
  var basePresupuestada = GF_PRESUPUESTOS_SUGERIDOS
    .filter(function(s){ return presupuestos[s.categoria] && presupuestos[s.categoria].activo; })
    .reduce(function(s,p){ return s + gfNum(presupuestos[p.categoria].monto); }, 0);
  var referenciaMensual = gastoBaseMensual > 0 ? gastoBaseMensual : basePresupuestada;
  var mesesMeta = gfNum(estado.config.mesesEmergencia) || 3;
  var metaEmergencia = referenciaMensual * mesesMeta;
  var faltaEmergencia = Math.max(0, metaEmergencia - fondoContado);
  /* --- FIN: referencia mensual y meta de emergencia --- */

  /* --- INICIO: nómina típica y quincenas para la meta --- */
  function ultimasSeis(lista){
    return lista
      .map(function(r, i){ return {r: r, i: i}; })
      .sort(function(a, b){
        var c = String(b.r.date).localeCompare(String(a.r.date));
        return c !== 0 ? c : b.i - a.i;
      })
      .slice(0, 6)
      .map(function(x){ return x.r; });
  }
  var nominas = ultimasSeis(estado.transacciones.filter(function(t){
    return t.type === 'income' &&
      gfNormalizarCategoriaIngreso(t.category) === 'salario';
  }));
  var nominaTipicaFuente = 'transacciones_salario';
  if (!nominas.length){
    nominas = ultimasSeis((estado.presupuesto || [])
      .map(gfNormalizarPresupuesto)
      .filter(function(b){ return b.type === 'salario'; }));
    nominaTipicaFuente = nominas.length
      ? 'distribuciones_salario' : 'sin_datos';
  }
  var nominaTipica = nominas.length
    ? nominas.reduce(function(s,t){ return s + gfNum(t.amount); }, 0) / nominas.length
    : 0;
  var distribucion = (estado.config && estado.config.distribucion) || {};
  var pctInversion = gfNum(distribucion.inversion) || 20;
  var apartado20Tipico = nominaTipica * pctInversion / 100;
  var metaEnQuincenas = nominaTipica > 0
    ? metaEmergencia / nominaTipica
    : (metaEmergencia === 0 ? 0 : null);
  var quincenasAlternando = faltaEmergencia <= 0 ? 0
    : apartado20Tipico > 0
      ? Math.ceil(faltaEmergencia / (apartado20Tipico / 2)) : null;
  var quincenasCadaQuincena = faltaEmergencia <= 0 ? 0
    : apartado20Tipico > 0
      ? Math.ceil(faltaEmergencia / apartado20Tipico) : null;
  /* --- FIN: nómina típica y quincenas para la meta --- */

  return {
    efectivo: efectivo,
    deudaTarjeta: tarjeta.deudaTarjetaTotal,
    efectivoTrasTarjeta: efectivoTrasTarjeta,
    gbmExcluido: gbmExcluido,
    gbmCosto: gbmCosto,
    gbmSinPrecio: gbmSinPrecio,
    pprExcluido: pprExcluido,
    largoPlazoExcluido: largoPlazoExcluido,
    tienePPR: !!(estado.config &&
      (estado.config.tienePPR === true || estado.config.tienePPR === 'true')),
    fondoDidiNu: fondoDidiNu,
    fondoDidi: fondoDidi,
    fondoNu: fondoNu,
    devengadoDidi: devengadoDidi,
    devengadoNu: devengadoNu,
    devengadoDidiNu: devengadoDidi + devengadoNu,
    conteoDidi: conteoDidi,
    conteoNu: conteoNu,
    rentaFijaNoContada: rentaFijaNoContada,
    conteoRentaFijaNoContada: conteoNoContada,
    rentaFijaLiquida: fondoDidiNu,
    fondoEstimado: fondoDidiNu,
    fondoContado: fondoContado,
    fondoContadoFuente: haySaldoReal
      ? 'manual_didi_nu' : 'inversiones_didi_nu',
    fondoEsManual: haySaldoReal,
    saldoLiquidoReal: haySaldoReal ? Number(saldoReal) : null,
    saldoLiquidoRealFecha: haySaldoReal
      ? (estado.config.saldoLiquidoRealFecha || null) : null,
    disponibleParaGastar: bolsas.disponibleParaGastar,
    apartadoInversion: bolsas.apartadoInversion,
    gastoBaseMensual: gastoBaseMensual,
    referenciaMensual: referenciaMensual,
    mesesCubiertos: referenciaMensual > 0 ? fondoContado / referenciaMensual : 0,
    mesesMeta: mesesMeta,
    metaEmergencia: metaEmergencia,
    faltaEmergencia: faltaEmergencia,
    falta: faltaEmergencia,
    avanceEmergenciaPct: metaEmergencia > 0 ? Math.min(100, fondoContado / metaEmergencia * 100) : 0,
    nominaTipica: nominaTipica,
    nominaTipicaConteo: nominas.length,
    nominaTipicaFuente: nominaTipicaFuente,
    pctInversion: pctInversion,
    apartado20Tipico: apartado20Tipico,
    metaEnQuincenas: metaEnQuincenas,
    quincenasAlternando: quincenasAlternando,
    mesesAlternando: quincenasAlternando === null
      ? null : quincenasAlternando / 2,
    quincenasCadaQuincena: quincenasCadaQuincena
  };
}
/* ===== FIN: gfLiquidez ===== */

/* ===== INICIO: gfAnalisisFinanciero — equivale a getFinancialAnalysis ===== */
function gfAnalisisFinanciero(estado, inicio, fin){
  var transacciones = estado.transacciones.filter(function(t){
    if (inicio && t.date < inicio) return false;
    if (fin && t.date > fin) return false;
    return true;
  });
  var ingresos = transacciones.filter(function(t){ return t.type === 'income'; });
  var gastos = transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta; });
  var totalIncome = ingresos.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var totalExpenses = gastos.reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var portafolio = gfAnalisisPortafolio(estado);
  var netBalance = totalIncome - totalExpenses;
  var savingsRate = totalIncome > 0 ? netBalance / totalIncome * 100 : 0;
  var investmentRate = totalIncome > 0 ? portafolio.totalInvested / totalIncome * 100 : 0;
  var efficiencyRatio = totalIncome > 0 ? totalExpenses / totalIncome * 100 : 0;

  var expensesByCategory = {}, incomeByCategory = {}, monthlyAnalysis = {};
  gastos.forEach(function(t){ expensesByCategory[t.category] = (expensesByCategory[t.category] || 0) + gfNum(t.amount); });
  ingresos.forEach(function(t){ incomeByCategory[t.category] = (incomeByCategory[t.category] || 0) + gfNum(t.amount); });
  transacciones.forEach(function(t){
    var mes = gfMesDe(t.date);
    if (!monthlyAnalysis[mes]) monthlyAnalysis[mes] = {income:0, expense:0, count:0, expensesByCategory:{}};
    if (t.type === 'income') monthlyAnalysis[mes].income += gfNum(t.amount);
    else if (!t.esLiquidacionTarjeta){
      monthlyAnalysis[mes].expense += gfNum(t.amount);
      monthlyAnalysis[mes].expensesByCategory[t.category] =
        (monthlyAnalysis[mes].expensesByCategory[t.category] || 0) + gfNum(t.amount);
    }
    monthlyAnalysis[mes].count++;
  });
  Object.keys(monthlyAnalysis).forEach(function(mes){
    var m = monthlyAnalysis[mes];
    m.balance = m.income - m.expense;
    m.deficit = m.balance < 0 ? Math.abs(m.balance) : 0;
    m.surplus = m.balance > 0 ? m.balance : 0;
  });
  var meses = Object.keys(monthlyAnalysis).sort();
  var deficitMonths = meses.filter(function(m){ return monthlyAnalysis[m].deficit > 0; }).length;
  var balances = meses.map(function(m){ return monthlyAnalysis[m].balance; });
  var promedio = balances.length ? balances.reduce(function(s,b){ return s+b; },0) / balances.length : 0;
  var varianza = balances.length ? balances.reduce(function(s,b){ return s + Math.pow(b-promedio,2); },0) / balances.length : 0;

  var healthScore = 50;
  if (savingsRate > 20) healthScore += 20; else if (savingsRate > 10) healthScore += 10;
  else if (savingsRate > 0) healthScore += 5; else if (totalIncome > 0) healthScore -= 10;
  if (investmentRate > 20) healthScore += 15; else if (investmentRate > 10) healthScore += 10;
  else if (investmentRate > 5) healthScore += 5;
  if (totalIncome > 0){
    if (efficiencyRatio < 70) healthScore += 15; else if (efficiencyRatio < 85) healthScore += 10;
    else if (efficiencyRatio < 100) healthScore += 5; else healthScore -= 15;
  }
  if (meses.length){
    if (deficitMonths === 0) healthScore += 10;
    else if (deficitMonths / meses.length < 0.25) healthScore += 5;
    else healthScore -= 10;
  }
  healthScore = Math.max(0, Math.min(100, Math.round(healthScore)));

  var expenseAnalysis = gfAnalizarReduccionGastos(expensesByCategory, totalIncome, monthlyAnalysis);
  return {
    income:{total:totalIncome, byCategory:incomeByCategory,
      averageMonthly: meses.length ? totalIncome / meses.length : 0},
    expenses:{total:totalExpenses, byCategory:expensesByCategory,
      averageMonthly: meses.length ? totalExpenses / meses.length : 0},
    investments:{total:portafolio.totalInvested, returns:portafolio.plusvalia,
      dividends:portafolio.totalDividends, roi:portafolio.returnPercentage},
    balance:{net:netBalance, deficit:netBalance < 0 ? Math.abs(netBalance) : 0,
      surplus:netBalance > 0 ? netBalance : 0, savingsRate:savingsRate,
      investmentRate:investmentRate},
    ratios:{efficiencyRatio:efficiencyRatio, deficitMonths:deficitMonths,
      totalMonths:meses.length,
      deficitFrequency: meses.length ? deficitMonths / meses.length * 100 : 0,
      volatility:Math.sqrt(varianza)},
    monthlyAnalysis:monthlyAnalysis, meses:meses,
    expenseAnalysis:expenseAnalysis,
    healthScore:healthScore,
    healthStatus: healthScore >= 80 ? 'Excelente' : healthScore >= 60 ? 'Bueno'
      : healthScore >= 40 ? 'Regular' : healthScore >= 20 ? 'Malo' : 'Crítico',
    recommendations: gfRecomendaciones(savingsRate, efficiencyRatio,
      portafolio.returnPercentage, deficitMonths, meses.length, healthScore, expenseAnalysis)
  };
}
/* ===== FIN: gfAnalisisFinanciero ===== */

/* ===== INICIO: gfAnalizarReduccionGastos — equivale a analyzeExpenseReduction ===== */
function gfAnalizarReduccionGastos(expensesByCategory, totalIncome, monthlyAnalysis){
  var sumas = {}, conteos = {};
  Object.keys(monthlyAnalysis).forEach(function(mes){
    var cats = monthlyAnalysis[mes].expensesByCategory || {};
    Object.keys(cats).forEach(function(c){
      sumas[c] = (sumas[c] || 0) + cats[c];
      conteos[c] = (conteos[c] || 0) + 1;
    });
  });
  var categorias = Object.keys(expensesByCategory).map(function(c){
    var monto = expensesByCategory[c];
    var promedio = conteos[c] ? sumas[c] / conteos[c] : 0;
    return {category:c, amount:monto, average:promedio,
      percentageOfIncome: totalIncome > 0 ? monto / totalIncome * 100 : 0,
      differenceFromAverage: promedio > 0 ? (monto - promedio) / promedio * 100 : 0};
  }).sort(function(a,b){ return b.amount - a.amount; });

  var discrecionales = ['entretenimiento','basura','variables','otros','snacks_gustos','gastos_hormiga'];
  var reductionTargets = categorias.filter(function(c){
    return discrecionales.indexOf(c.category) >= 0 || c.percentageOfIncome > 15;
  }).map(function(c){
    return Object.assign({}, c, {
      potentialSavings: c.amount * 0.20,
      recommendation: gfRecomendacionReduccion(c.category)
    });
  });
  return {
    categories:categorias, reductionTargets:reductionTargets,
    totalPotentialSavings: reductionTargets.reduce(function(s,c){ return s + c.potentialSavings; }, 0),
    topExpenseCategory: categorias[0] || null,
    topThreeCategories: categorias.slice(0,3)
  };
}
/* ===== FIN: gfAnalizarReduccionGastos ===== */

/* ===== INICIO: gfRecomendacionReduccion — consejo por categoría ===== */
function gfRecomendacionReduccion(categoria){
  var r = {
    entretenimiento:'Reduce suscripciones no usadas, busca alternativas gratuitas y pon un límite semanal.',
    basura:'Identifica gastos impulsivos y aplica la regla de 48 horas antes de comprar.',
    variables:'Planifica los gastos variables y usa efectivo para controlarlos mejor.',
    despensa:'Planifica menús semanales, compra con lista y separa despensa de snacks.',
    alimentacion:'Planifica menús semanales y evita comer fuera entre semana.',
    snacks_gustos:'Pon un tope semanal de snacks; si se mezcla con despensa, al final falta comida.',
    gastos_hormiga:'Registra tortillas y gustitos: $70/semana son ~$280 al mes sin darte cuenta.',
    creatina_cuidado:'Compra creatina/cuidado en paquete mensual y compara precio por gramo.',
    transporte_trabajo:'Revisa rutas y mantenimiento: el carro también es gasto de trabajo.',
    transporte:'Usa transporte público o comparte viajes cuando se pueda.',
    servicios:'Reduce consumo de luz/agua y cancela servicios que no uses.',
    renta:'La renta es fija: el ajuste debe venir de categorías variables.',
    deudas:'Prioriza la deuda con mayor interés y liquida la tarjeta completa cada mes.',
    otros:'Revisa y recategoriza estos gastos para ver cuáles son realmente necesarios.'
  };
  return r[categoria] || 'Revisa esta categoría y busca oportunidades de reducción.';
}
/* ===== FIN: gfRecomendacionReduccion ===== */

/* ===== INICIO: gfRecomendaciones — equivale a generateFinancialRecommendations ===== */
function gfRecomendaciones(savingsRate, efficiencyRatio, roi, deficitMonths, totalMonths, healthScore, expenseAnalysis){
  var recs = [];
  if (savingsRate < 10) recs.push({priority:'Alta', category:'Ahorro',
    message:'Tu tasa de ahorro es baja (' + savingsRate.toFixed(1) + '%). Intenta ahorrar al menos el 20% de tus ingresos.',
    action:'Revisa gastos prescindibles y aplica la regla 50-30-20.'});
  if (efficiencyRatio > 85) recs.push({priority:'Alta', category:'Gastos',
    message:'Gastas el ' + efficiencyRatio.toFixed(1) + '% de lo que ganas.',
    action:'Identifica gastos prescindibles y reduce entretenimiento o compras impulsivas.'});
  if (roi < 0) recs.push({priority:'Media', category:'Inversiones',
    message:'Tu rendimiento total es negativo (' + roi.toFixed(1) + '%).',
    action:'Diversifica más y mantén aportaciones constantes (DCA); no vendas por pánico.'});
  if (totalMonths > 0 && deficitMonths / totalMonths > 0.5) recs.push({priority:'Crítica', category:'Balance',
    message:'El ' + Math.round(deficitMonths / totalMonths * 100) + '% de los meses tienes déficit.',
    action:'Plan de emergencia: reduce gastos ya o busca ingresos extra.'});
  if (expenseAnalysis && expenseAnalysis.reductionTargets.length){
    var t = expenseAnalysis.reductionTargets[0];
    recs.push({priority:'Alta', category:'Reducción de Gastos',
      message:'Tu mayor oportunidad de reducción es "' + t.category + '".',
      action:t.recommendation});
  }
  if (healthScore < 40) recs.push({priority:'Crítica', category:'Salud Financiera',
    message:'Tu salud financiera está en estado crítico (' + healthScore + '/100).',
    action:'Elabora un plan de acción inmediato: gastos fijos, tarjeta y fondo de emergencia.'});
  if (!recs.length) recs.push({priority:'Baja', category:'General',
    message:'Tus finanzas se ven saludables. Sigue así.',
    action:'Considera aumentar inversión a largo plazo y revisar metas de ahorro.'});
  return recs;
}
/* ===== FIN: gfRecomendaciones ===== */

/* ===== INICIO: gfSaldoMesAnterior — equivale a getPreviousMonthBalance ===== */
function gfSaldoMesAnterior(estado, mesReferencia){
  var mes = gfMesAnterior(mesReferencia || gfMesActual());
  var ingresos = estado.transacciones.filter(function(t){ return t.type === 'income' && gfMesDe(t.date) === mes; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var gastos = estado.transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta && gfMesDe(t.date) === mes; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var invertido = estado.inversiones.filter(function(i){ return gfMesDe(i.date) === mes; })
    .reduce(function(s,i){ return s + gfNum(i.amount); }, 0);
  return {month:mes, income:ingresos, expense:gastos, invested:invertido,
    balance:ingresos - gastos, hasData: ingresos > 0 || gastos > 0};
}
/* ===== FIN: gfSaldoMesAnterior ===== */

/* ===== INICIO: gfPresupuestoDespensa — equivale a calculatePantryBudget ===== */
function gfPresupuestoDespensa(presupuestoBase, personas){
  personas = Math.max(1, gfNum(personas) || 1);
  var despensa = presupuestoBase * 0.40;
  return {
    total: despensa, perPerson: despensa / personas, people: personas,
    distribution:{pantry:despensa, housing:presupuestoBase * 0.35,
      transport:presupuestoBase * 0.15, services:presupuestoBase * 0.10},
    recommendations:{economy:1800 * personas, base:2500 * personas, comfortable:3500 * personas},
    suggestedWeekly: despensa / 4.33, suggestedDaily: despensa / 30
  };
}
/* ===== FIN: gfPresupuestoDespensa ===== */

/* ===== INICIO: gfPlanAhorroDetallado — equivale a calculateDetailedSavingsPlan ===== */
function gfPlanAhorroDetallado(datos){
  var meta = gfNum(datos.goalAmount), anios = gfNum(datos.targetYears) || 1;
  var ingreso = gfNum(datos.monthlyIncome), gastoActual = gfNum(datos.currentExpenses);
  var personas = Math.max(1, gfNum(datos.people) || 1);
  var meses = Math.max(1, Math.round(anios * 12));
  var mensualNecesario = meta / meses;
  var ahorroActual = ingreso - gastoActual;
  var brecha = mensualNecesario - ahorroActual;
  var baseActual = ingreso * 0.50, personalActual = ingreso * 0.30, inversionActual = ingreso * 0.20;
  if (brecha <= 0){
    return {feasible:true, goalName:datos.goalName, goalAmount:meta, targetYears:anios,
      monthlyNeeded:mensualNecesario, currentMonthlySavings:ahorroActual, savingsGap:0,
      newMonthlySavings:ahorroActual, adjustedMonthsNeeded:ahorroActual > 0 ? Math.ceil(meta / ahorroActual) : meses,
      adjustedYearsNeeded:(ahorroActual > 0 ? Math.ceil(meta / ahorroActual) : meses) / 12,
      originalBudget:{essentials:baseActual, personal:personalActual, investment:inversionActual},
      adjustedBudget:{essentials:baseActual, personal:personalActual, investment:inversionActual},
      pantryBudget:gfPresupuestoDespensa(baseActual, personas), adjustmentPlan:[],
      message:'¡Felicidades! Ya estás ahorrando lo suficiente para alcanzar tu meta.'};
  }
  var nuevoPersonal = personalActual, nuevoBase = baseActual;
  if (brecha <= personalActual * 0.5){
    nuevoPersonal = personalActual - brecha;
  } else if (brecha <= personalActual){
    nuevoPersonal = Math.max(personalActual * 0.5, personalActual - brecha);
    var resto = brecha - (personalActual - nuevoPersonal);
    if (resto > 0) nuevoBase = baseActual - resto;
  } else {
    nuevoPersonal = personalActual * 0.4;
    var resto2 = brecha - personalActual * 0.6;
    nuevoBase = Math.max(baseActual * 0.7, baseActual - resto2);
  }
  nuevoPersonal = Math.max(0, nuevoPersonal);
  nuevoBase = Math.max(0, nuevoBase);
  var nuevoAhorro = ingreso - nuevoBase - nuevoPersonal;
  var mesesAjustados = nuevoAhorro > 0 ? Math.ceil(meta / nuevoAhorro) : 999;
  var factible = nuevoBase >= ingreso * 0.35 && nuevoPersonal >= 0;
  var ajustes = [];
  if (personalActual - nuevoPersonal > 0) ajustes.push({
    category:'Gastos Personales', current:personalActual, adjusted:nuevoPersonal,
    reduction:personalActual - nuevoPersonal,
    percentage:personalActual > 0 ? (personalActual - nuevoPersonal) / personalActual * 100 : 0,
    actions:['Reduce entretenimiento y salidas','Cancela suscripciones no usadas',
      'Pon límite semanal a snacks y gastos hormiga','Compra ropa solo en ofertas']});
  if (baseActual - nuevoBase > 0){
    var despensa = gfPresupuestoDespensa(nuevoBase, personas);
    ajustes.push({category:'Gastos Esenciales', current:baseActual, adjusted:nuevoBase,
      reduction:baseActual - nuevoBase,
      percentage:baseActual > 0 ? (baseActual - nuevoBase) / baseActual * 100 : 0,
      actions:['Despensa sugerida: $' + despensa.total.toFixed(2) + ' ($' + despensa.perPerson.toFixed(2) + ' por persona)',
        'Compra semanal: $' + despensa.suggestedWeekly.toFixed(2),
        'Planifica menús y compra con lista','Reduce consumo de servicios']});
  }
  ajustes.push({category:'Inversión', current:inversionActual, adjusted:inversionActual,
    reduction:0, percentage:0, actions:['✅ Mantén tu inversión del 20% para el futuro']});
  return {feasible:factible, goalName:datos.goalName, goalAmount:meta, targetYears:anios,
    monthlyNeeded:mensualNecesario, currentMonthlySavings:ahorroActual,
    newMonthlySavings:nuevoAhorro, savingsGap:brecha,
    adjustmentPercentage: ingreso > 0 ? brecha / ingreso * 100 : 0,
    originalBudget:{essentials:baseActual, personal:personalActual, investment:inversionActual},
    adjustedBudget:{essentials:nuevoBase, personal:nuevoPersonal, investment:inversionActual},
    pantryBudget:gfPresupuestoDespensa(nuevoBase, personas), adjustmentPlan:ajustes,
    adjustedMonthsNeeded:mesesAjustados, adjustedYearsNeeded:mesesAjustados / 12,
    message: factible
      ? 'Puedes alcanzar tu meta en ' + mesesAjustados + ' meses (' + (mesesAjustados/12).toFixed(1) + ' años) ajustando tu presupuesto.'
      : 'Con tus ingresos actuales necesitarías ' + mesesAjustados + ' meses (' + (mesesAjustados/12).toFixed(1) + ' años). Considera aumentar ingresos o reducir el costo de la meta.'};
}
/* ===== FIN: gfPlanAhorroDetallado ===== */

/* ===== INICIO: gfResumenMeta — avance, apartar por mes/nómina y reparto =====
   Qué hace: cuánto apartar al mes y por nómina según frecuencia,
   reparto entre bolsa base y personal (ej. carro trabajo/personal),
   avance con abonos y ajuste si va atrasado. */
function gfResumenMeta(estado, meta, hoy){
  hoy = hoy || gfHoy();
  var abonos = (estado.abonosMeta || []).filter(function(a){ return String(a.metaId) === String(meta.id); });
  var ahorrado = gfNum(meta.savedAmount) + abonos.reduce(function(s,a){ return s + gfNum(a.amount); }, 0);
  var objetivo = gfNum(meta.targetAmount);
  var falta = Math.max(0, objetivo - ahorrado);
  var fechaMeta = meta.targetDate || (meta.targetYears ? gfSumarMeses(meta.createdAt || hoy, Math.round(meta.targetYears * 12)) : '');
  var mesesRestantes = fechaMeta ? Math.max(1, Math.ceil(gfDiasEntre(hoy, fechaMeta) / 30.44)) : Math.max(1, gfNum(meta.monthsNeeded) || 12);
  var mensual = falta / mesesRestantes;
  var frecuencia = estado.config.frecuenciaNomina || 'quincenal';
  var nominasPorMes = frecuencia === 'semanal' ? 4.33 : frecuencia === 'mensual' ? 1 : 2;
  var porNomina = mensual / nominasPorMes;
  var mesesTranscurridos = Math.max(0, Math.floor(gfDiasEntre(meta.createdAt || hoy, hoy) / 30.44));
  var esperado = objetivo > 0 && fechaMeta
    ? objetivo * Math.min(1, Math.max(0, gfDiasEntre(meta.createdAt || hoy, hoy) / Math.max(1, gfDiasEntre(meta.createdAt || hoy, fechaMeta))))
    : 0;
  var atraso = Math.max(0, esperado - ahorrado);
  return {
    ahorrado:ahorrado, falta:falta, objetivo:objetivo,
    abonosTotal: abonos.reduce(function(s,a){ return s + gfNum(a.amount); }, 0),
    abonosConteo: abonos.length,
    ultimoAbonoFecha: abonos.length
      ? abonos.slice().sort(function(a,b){
          return String(b.date).localeCompare(String(a.date));
        })[0].date : null,
    /* Monto sugerido a abonar: porNomina (alias explícito para
       que la UI precargue el abono al registrar la nómina). */
    montoSugeridoPorNomina: porNomina,
    montoSugeridoMensual: mensual,
    avancePct: objetivo > 0 ? Math.min(100, ahorrado / objetivo * 100) : 0,
    fechaMeta:fechaMeta, mesesRestantes:mesesRestantes,
    mensual:mensual, porNomina:porNomina, frecuencia:frecuencia,
    desdeBase: mensual * gfNum(meta.pctBase) / 100,
    desdePersonal: mensual * gfNum(meta.pctPersonal) / 100,
    porNominaBase: porNomina * gfNum(meta.pctBase) / 100,
    porNominaPersonal: porNomina * gfNum(meta.pctPersonal) / 100,
    esperado:esperado, atraso:atraso, mesesTranscurridos:mesesTranscurridos,
    completada: falta <= 0.005 && objetivo > 0
  };
}
/* ===== FIN: gfResumenMeta ===== */

/* ===== INICIO: gfMontoSugeridoPorNominaMeta — atajo del resumen =====
   Qué hace: monto sugerido a abonar a la meta en cada nómina
   (mismo cálculo de gfResumenMeta, según frecuenciaNomina). */
function gfMontoSugeridoPorNominaMeta(estado, meta, hoy){
  return gfResumenMeta(estado, meta, hoy).porNomina;
}
/* ===== FIN: gfMontoSugeridoPorNominaMeta ===== */

/* ===== INICIO: gfAnalisisDespensa — checklist, costo y días de comida =====
   Qué hace: analiza estado.despensa (ya migrada/sembrada; esta
   función NO siembra ni muta el estado).
   - conteos/conteosPorEstado: {total, sin_revisar, tengo,
     poco, falta}.
   - listaCompra: artículos en 'falta' o 'poco', cada uno con
     precioUsado (ultimoPrecio si existe, si no
     precioReferencia) y costoEstimado ('falta' = precio
     completo; 'poco' = 50% del precio, porque aún queda algo).
   - costoLista = suma de costoEstimado (costoFalta/costoPoco
     por separado). presupuestoAjustado = costoLista: lo que
     de verdad hay que gastar esta vez, no los $2,000 parejos.
   - presupuestoReferencia: config.presupuestoDespensa
     (editable, defecto $2,000). diferenciaVsReferencia =
     referencia − ajustado (positivo sobra, negativo falta);
     sobraVsReferencia/faltaVsReferencia en positivo.
   - totalReferenciaPlantilla: suma de precioReferencia de
     todos los artículos (referencia, no presupuesto).
   - diasComidaEstimados: promedio ponderado por
     precioReferencia de los días restantes de proteína,
     fresco, lácteos y despensa seca YA revisados (sin_revisar
     se excluye y se cuenta en conteoSinRevisarComida).
     Días restantes por artículo: 'tengo' = duracionDias (o
     duracionDias × quedaPct/100 si capturó quedaPct), 'poco'
     = duracionDias × 0.35 (o × quedaPct/100), 'falta' = 0.
     Es un índice promedio, no una garantía: diasPorCategoria
     y diasLimitante (menor promedio entre proteína/fresco/
     lácteos) muestran qué se acaba primero. Sin artículos de
     comida revisados es null. Si config.diasComidaManual está
     capturado, ese manda (diasComidaEsManual=true) y el
     calculado queda en diasComidaCalculados.
   - porCategoria: desglose por categoría con conteos,
     costoLista y diasPromedio (null sin revisados). */
function gfAnalisisDespensa(estado){
  var items = (estado.despensa || []).map(gfNormalizarDespensaItem);
  var conteos = {total: items.length, sin_revisar:0, tengo:0, poco:0, falta:0};
  var porCategoria = {};
  GF_CATEGORIAS_DESPENSA.forEach(function(cat){
    porCategoria[cat] = {categoria:cat, total:0, sin_revisar:0, tengo:0,
      poco:0, falta:0, costoLista:0, diasPromedio:null,
      _diasPonderados:0, _pesoDias:0};
  });
  var categoriasComida = ['proteina','fresco','lacteos','despensa_seca'];
  function diasRestantes(item){
    if (item.estado === 'falta') return 0;
    if (item.quedaPct !== null) return item.duracionDias * item.quedaPct / 100;
    if (item.estado === 'poco') return item.duracionDias * 0.35;
    return item.duracionDias;
  }
  var listaCompra = [], costoFalta = 0, costoPoco = 0;
  var diasPonderados = 0, pesoDias = 0;
  var conteoRevisadosComida = 0, conteoSinRevisarComida = 0;
  items.forEach(function(item){
    conteos[item.estado]++;
    var pc = porCategoria[item.categoria];
    pc.total++; pc[item.estado]++;
    if (item.estado === 'falta' || item.estado === 'poco'){
      var precioUsado = (item.ultimoPrecio !== null && item.ultimoPrecio > 0)
        ? item.ultimoPrecio : item.precioReferencia;
      var costoEstimado = item.estado === 'falta'
        ? precioUsado : precioUsado * 0.5;
      listaCompra.push(Object.assign({}, item, {
        precioUsado: precioUsado, costoEstimado: costoEstimado}));
      pc.costoLista += costoEstimado;
      if (item.estado === 'falta') costoFalta += costoEstimado;
      else costoPoco += costoEstimado;
    }
    if (categoriasComida.indexOf(item.categoria) >= 0){
      if (item.estado === 'sin_revisar'){
        conteoSinRevisarComida++;
      } else {
        conteoRevisadosComida++;
        var peso = item.precioReferencia > 0 ? item.precioReferencia : 1;
        diasPonderados += diasRestantes(item) * peso;
        pesoDias += peso;
        pc._diasPonderados += diasRestantes(item) * peso;
        pc._pesoDias += peso;
      }
    }
  });
  GF_CATEGORIAS_DESPENSA.forEach(function(cat){
    var pc = porCategoria[cat];
    pc.diasPromedio = pc._pesoDias > 0
      ? pc._diasPonderados / pc._pesoDias : null;
    delete pc._diasPonderados; delete pc._pesoDias;
  });
  var costoLista = costoFalta + costoPoco;
  var refRaw = estado.config ? estado.config.presupuestoDespensa : null;
  var presupuestoReferencia = (refRaw !== null && refRaw !== undefined &&
      refRaw !== '' && isFinite(Number(refRaw)) && Number(refRaw) >= 0)
    ? Number(refRaw) : 2000;
  var diasComidaCalculados = pesoDias > 0
    ? diasPonderados / pesoDias : null;
  var manualRaw = estado.config ? estado.config.diasComidaManual : null;
  var diasComidaEsManual = manualRaw !== null && manualRaw !== undefined &&
    manualRaw !== '' && isFinite(Number(manualRaw)) && Number(manualRaw) > 0;
  var diasLimitante = null;
  ['proteina','fresco','lacteos'].forEach(function(cat){
    var d = porCategoria[cat].diasPromedio;
    if (d !== null && (diasLimitante === null || d < diasLimitante)){
      diasLimitante = d;
    }
  });
  return {
    conteos: conteos,
    conteosPorEstado: conteos,
    listaCompra: listaCompra,
    costoLista: costoLista,
    costoFalta: costoFalta,
    costoPoco: costoPoco,
    presupuestoReferencia: presupuestoReferencia,
    presupuestoAjustado: costoLista,
    diferenciaVsReferencia: presupuestoReferencia - costoLista,
    sobraVsReferencia: Math.max(0, presupuestoReferencia - costoLista),
    faltaVsReferencia: Math.max(0, costoLista - presupuestoReferencia),
    totalReferenciaPlantilla: items.reduce(function(s,i){
      return s + i.precioReferencia; }, 0),
    diasComidaEstimados: diasComidaEsManual
      ? Number(manualRaw) : diasComidaCalculados,
    diasComidaCalculados: diasComidaCalculados,
    diasComidaEsManual: diasComidaEsManual,
    diasPorCategoria: {
      proteina: porCategoria.proteina.diasPromedio,
      fresco: porCategoria.fresco.diasPromedio,
      lacteos: porCategoria.lacteos.diasPromedio,
      despensa_seca: porCategoria.despensa_seca.diasPromedio
    },
    diasLimitante: diasLimitante,
    conteoRevisadosComida: conteoRevisadosComida,
    conteoSinRevisarComida: conteoSinRevisarComida,
    notaDiasComida: diasComidaEsManual
      ? 'Días de comida capturados manualmente.'
      : diasComidaCalculados === null
        ? 'Revisa proteína, frescos, lácteos y despensa seca para estimar los días de comida.'
        : 'Promedio ponderado por precio de referencia de los días restantes de proteína, frescos, lácteos y despensa seca revisados; lo sin revisar no cuenta.',
    porCategoria: porCategoria
  };
}
/* ===== FIN: gfAnalisisDespensa ===== */

/* ===== INICIO: gfRegistrarCompraDespensa — marca comprados =====
   Qué hace: actualiza EN EL ESTADO recibido (sin DOM ni
   DB.guardar: la UI persiste) los artículos comprados:
   estado='tengo', quedaPct=100, ultimaCompraFecha=fecha. Si
   preciosPorId trae precio nuevo > 0 para un id, actualiza
   ultimoPrecio y precioReferencia y lo agrega a
   historialPrecios (acotado a 24, sin duplicar misma
   fecha+precio). NO crea la transacción de gasto: devuelve
   gastoSugerido para que la UI la cree con su modal/flujo.
   totalReal: si viene válido (>= 0) manda; si no, se suma el
   precio nuevo o de referencia de los artículos encontrados.
   Devuelve {actualizados, noEncontrados, fecha, totalReal,
   totalRealEsManual, articulos, gastoSugerido}. */
function gfRegistrarCompraDespensa(estado, ids, preciosPorId, totalReal, fecha){
  fecha = gfFecha(fecha) || gfHoy();
  preciosPorId = preciosPorId || {};
  estado.despensa = (estado.despensa || []).map(gfNormalizarDespensaItem);
  var porId = {};
  estado.despensa.forEach(function(item){ porId[String(item.id)] = item; });
  var actualizados = [], noEncontrados = [], articulos = [];
  var sumaPrecios = 0;
  (ids || []).forEach(function(id){
    var item = porId[String(id)];
    if (!item){ noEncontrados.push(String(id)); return; }
    item.estado = 'tengo';
    item.quedaPct = 100;
    item.ultimaCompraFecha = fecha;
    var precioNuevo = gfNum(preciosPorId[String(id)]);
    if (precioNuevo > 0){
      item.ultimoPrecio = precioNuevo;
      item.precioReferencia = precioNuevo;
      var ultimo = item.historialPrecios[item.historialPrecios.length - 1];
      if (!ultimo || ultimo.fecha !== fecha || ultimo.precio !== precioNuevo){
        item.historialPrecios.push({fecha: fecha, precio: precioNuevo});
        item.historialPrecios = item.historialPrecios.slice(-24);
      }
      sumaPrecios += precioNuevo;
    } else {
      sumaPrecios += (item.ultimoPrecio !== null && item.ultimoPrecio > 0)
        ? item.ultimoPrecio : item.precioReferencia;
    }
    actualizados.push(String(id));
    articulos.push(Object.assign({}, item));
  });
  var totalRealEsManual = totalReal !== null && totalReal !== undefined &&
    totalReal !== '' && isFinite(Number(totalReal)) && Number(totalReal) >= 0;
  var total = totalRealEsManual ? Number(totalReal) : sumaPrecios;
  return {
    actualizados: actualizados,
    noEncontrados: noEncontrados,
    fecha: fecha,
    totalReal: total,
    totalRealEsManual: totalRealEsManual,
    articulos: articulos,
    gastoSugerido: {
      date: fecha, type: 'expense', category: 'despensa',
      description: 'Compra de despensa (' + actualizados.length + ' artículos)',
      amount: total, paymentMethod: '', bolsa: 'base'
    }
  };
}
/* ===== FIN: gfRegistrarCompraDespensa ===== */

/* ===== INICIO: gfTablaAmortizacion — pagos reales + proyección =====
   Qué hace: muestra los pagos registrados (amortizacion) y, si
   falta, proyecta los pagos restantes con interés mensual. */
function gfTablaAmortizacion(estado, deuda){
  var reales = estado.amortizacion.filter(function(a){ return String(a.debtId) === String(deuda.id); })
    .sort(function(a,b){ return gfNum(a.paymentNumber) - gfNum(b.paymentNumber); });
  var filas = reales.map(function(a){
    return {numero:gfNum(a.paymentNumber), fecha:a.paymentDate, saldoAnterior:gfNum(a.previousBalance),
      pago:gfNum(a.paymentMade), interes:gfNum(a.interestPaid), capital:gfNum(a.principalPaid),
      saldoRestante:gfNum(a.remainingBalance), proyectado:false};
  });
  var saldo = gfNum(deuda.currentBalance);
  var pago = gfNum(deuda.monthlyPayment);
  var tasaMensual = gfNum(deuda.interestRate) / 100 / 12;
  var numero = filas.length;
  var fechaBase = filas.length ? filas[filas.length-1].fecha : (deuda.registrationDate || gfHoy());
  var guard = 0;
  while (saldo > 0.005 && pago > 0 && guard < 600){
    guard++;
    var interes = saldo * tasaMensual;
    var capital = Math.min(saldo, pago - interes);
    if (capital <= 0) break;
    var pagoReal = interes + capital;
    var nuevoSaldo = Math.max(0, saldo - capital);
    numero++;
    fechaBase = gfSumarMeses(fechaBase, 1);
    filas.push({numero:numero, fecha:fechaBase, saldoAnterior:saldo, pago:pagoReal,
      interes:interes, capital:capital, saldoRestante:nuevoSaldo, proyectado:true});
    saldo = nuevoSaldo;
  }
  return filas;
}
/* ===== FIN: gfTablaAmortizacion ===== */

/* ===== INICIO: gfProcesarPagoDeuda — equivale a processDebtPayment ===== */
function gfProcesarPagoDeuda(estado, deudaId, monto, fecha){
  var deuda = estado.deudas.find(function(d){ return String(d.id) === String(deudaId); });
  if (!deuda) throw new Error('Deuda no encontrada');
  monto = gfNum(monto);
  var interes = gfNum(deuda.currentBalance) * (gfNum(deuda.interestRate) / 100 / 12);
  var capital = Math.min(Math.max(0, monto - interes), gfNum(deuda.currentBalance));
  var nuevoSaldo = Math.max(0, gfNum(deuda.currentBalance) - capital);
  var numero = estado.amortizacion.filter(function(a){ return String(a.debtId) === String(deudaId); }).length + 1;
  var registro = {id:gfId(), debtId:String(deudaId), paymentNumber:numero,
    paymentDate:fecha || gfHoy(), previousBalance:gfNum(deuda.currentBalance),
    paymentMade:monto, interestPaid:interes, principalPaid:capital, remainingBalance:nuevoSaldo};
  estado.amortizacion.push(registro);
  deuda.currentBalance = nuevoSaldo;
  deuda.status = nuevoSaldo <= 0.005 ? 'paid' : 'active';
  return {success:true, newBalance:nuevoSaldo, interestPaid:interes,
    principalPaid:capital, paymentNumber:numero};
}
/* ===== FIN: gfProcesarPagoDeuda ===== */

/* ===== INICIO: gfConsejos — motor de reglas según comportamiento real =====
   Qué hace: compara mes actual vs anterior por categoría, ritmo
   de gasto, hormiga, despensa vs snacks, presupuestos rebasados,
   déficit, tasa de ahorro, tarjeta vs ingreso y liquidez.
   Sin datos suficientes lo dice honestamente. */
function gfConsejos(estado, hoy){
  hoy = hoy || gfHoy();
  var consejos = [];
  var mes = gfMesDe(hoy), mesAnt = gfMesAnterior(mes);
  function gastosMes(m){
    var porCat = {}, total = 0;
    estado.transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta && gfMesDe(t.date) === m; })
      .forEach(function(t){ porCat[t.category] = (porCat[t.category] || 0) + gfNum(t.amount); total += gfNum(t.amount); });
    return {porCat:porCat, total:total};
  }
  function ingresosMes(m){
    return estado.transacciones.filter(function(t){ return t.type === 'income' && gfMesDe(t.date) === m; })
      .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  }
  var actual = gastosMes(mes), anterior = gastosMes(mesAnt);
  var ingresoActual = ingresosMes(mes), ingresoAnterior = ingresosMes(mesAnt);
  var fmt = function(n){ return '$' + Math.abs(n).toLocaleString('es-MX',{minimumFractionDigits:2, maximumFractionDigits:2}); };

  if (!estado.transacciones.length){
    return [{tipo:'info', titulo:'Sin datos todavía',
      texto:'Registra tu primera nómina y tus gastos (o importa tus datos de Google Sheets) y aquí aparecerán consejos con tus cifras reales.'}];
  }

  Object.keys(actual.porCat).forEach(function(cat){
    var hoyCat = actual.porCat[cat], antCat = anterior.porCat[cat] || 0;
    if (antCat > 0 && hoyCat > antCat * 1.2 && hoyCat - antCat >= 100){
      consejos.push({tipo:'bad', titulo:'Subió ' + cat,
        texto:'En ' + cat + ' llevas ' + fmt(hoyCat) + ' este mes vs ' + fmt(antCat) +
          ' el mes pasado: ' + fmt(hoyCat - antCat) + ' más (+' +
          Math.round((hoyCat - antCat) / antCat * 100) + '%). ' + gfRecomendacionReduccion(cat)});
    } else if (antCat > 0 && hoyCat < antCat * 0.8 && antCat - hoyCat >= 100){
      consejos.push({tipo:'good', titulo:'Bajó ' + cat,
        texto:'En ' + cat + ' llevas ' + fmt(hoyCat) + ' vs ' + fmt(antCat) +
          ' el mes pasado: ahorraste ' + fmt(antCat - hoyCat) + '. Sigue así.'});
    }
  });

  var diaMes = parseInt(hoy.slice(8,10), 10);
  var diasMes = gfDiasEnMes(mes);
  if (actual.total > 0 && diaMes >= 5){
    var proyeccion = actual.total / diaMes * diasMes;
    var referencia = ingresoActual > 0 ? ingresoActual : ingresoAnterior;
    consejos.push({tipo: referencia > 0 && proyeccion > referencia ? 'bad' : 'info',
      titulo:'Ritmo de gasto del mes',
      texto:'Vas en el día ' + diaMes + ' de ' + diasMes + ' y llevas ' + fmt(actual.total) +
        ' gastados. A este ritmo cerrarías en ~' + fmt(proyeccion) +
        (referencia > 0 ? ' contra un ingreso de referencia de ' + fmt(referencia) + '.' : '.')});
  }

  var hormiga = actual.porCat['gastos_hormiga'] || 0;
  if (hormiga > 0){
    consejos.push({tipo: hormiga > 350 ? 'bad' : 'info', titulo:'Gastos hormiga acumulados',
      texto:'Este mes llevas ' + fmt(hormiga) + ' en gastos hormiga (tortillas/gustitos). ' +
        'Tu referencia es ~$70/semana (~$280/mes); en un año serían ~' + fmt(hormiga * 12) + ' si se mantiene.'});
  }
  var despensa = actual.porCat['despensa'] || 0;
  var snacks = actual.porCat['snacks_gustos'] || 0;
  if (despensa > 0 || snacks > 0){
    if (snacks > despensa * 0.5 && snacks >= 200){
      consejos.push({tipo:'bad', titulo:'Snacks mezclándose con despensa',
        texto:'Snacks/gustos: ' + fmt(snacks) + ' vs despensa ' + fmt(despensa) +
          '. Cuando se mezclan, al final falta comida. Tu tope sugerido de snacks es $500 y despensa $2,000.'});
    } else {
      consejos.push({tipo:'good', titulo:'Despensa y snacks separados',
        texto:'Despensa ' + fmt(despensa) + ' y snacks ' + fmt(snacks) +
          ' van separados. Esa separación es justo la que querías llevar.'});
    }
  }

  var presupuestos = estado.config.presupuestos || {};
  Object.keys(presupuestos).forEach(function(cat){
    var p = presupuestos[cat];
    if (!p || !p.activo || gfNum(p.monto) <= 0) return;
    var gastado = actual.porCat[cat] || 0;
    if (gastado > gfNum(p.monto)){
      consejos.push({tipo:'bad', titulo:'Presupuesto rebasado: ' + cat,
        texto:'Llevas ' + fmt(gastado) + ' de ' + fmt(p.monto) + ' (' +
          Math.round(gastado / gfNum(p.monto) * 100) + '%). Te pasaste por ' + fmt(gastado - gfNum(p.monto)) + '.'});
    } else if (gastado > gfNum(p.monto) * 0.85){
      consejos.push({tipo:'info', titulo:'Cerca del límite: ' + cat,
        texto:'Llevas ' + fmt(gastado) + ' de ' + fmt(p.monto) + ' (' +
          Math.round(gastado / gfNum(p.monto) * 100) + '%). Te quedan ' + fmt(gfNum(p.monto) - gastado) + '.'});
    }
  });

  var balanceMes = ingresoActual - actual.total;
  if (ingresoActual > 0){
    var tasa = balanceMes / ingresoActual * 100;
    consejos.push({tipo: balanceMes < 0 ? 'bad' : tasa >= 20 ? 'good' : 'info',
      titulo: balanceMes < 0 ? 'Déficit este mes' : 'Superávit y tasa de ahorro',
      texto:'Ingresos ' + fmt(ingresoActual) + ', gastos ' + fmt(actual.total) +
        ', balance ' + (balanceMes < 0 ? '−' : '') + fmt(balanceMes) +
        ' (tasa de ahorro ' + tasa.toFixed(1) + '%). Recuerda: lo apartado para inversión no es dinero para gastar.'});
  }

  var tarjeta = gfResumenTarjeta(estado, hoy);
  var ingresoRef = ingresoActual || ingresoAnterior;
  if (tarjeta.deudaTarjetaTotal > 0 && ingresoRef > 0){
    var pctTarjeta = tarjeta.deudaTarjetaTotal / ingresoRef * 100;
    consejos.push({tipo: pctTarjeta > 50 ? 'bad' : 'info', titulo:'Uso de tarjeta vs ingreso',
      texto:'Debes ' + fmt(tarjeta.deudaTarjetaTotal) + ' en la tarjeta, el ' +
        Math.round(pctTarjeta) + '% de tu ingreso de referencia. Liquida el total antes del día ' +
        tarjeta.pagoDia + ' para no pagar intereses.'});
  }
  if (tarjeta.corteAnterior.porPagar > 0){
    consejos.push({tipo: tarjeta.corteAnterior.diasParaPagar <= 3 ? 'bad' : 'info',
      titulo:'Pago de tarjeta próximo',
      texto:'Del corte del ' + tarjeta.corteAnterior.corte + ' debes ' +
        fmt(tarjeta.corteAnterior.porPagar) + '; fecha límite ' + tarjeta.corteAnterior.fechaLimite +
        ' (' + tarjeta.corteAnterior.diasParaPagar + ' días).'});
  }

  var liquidez = gfLiquidez(estado);
  if (liquidez.referenciaMensual > 0){
    var sugerencia = gfSugerirDestinoInversion(estado);
    consejos.push({tipo: liquidez.mesesCubiertos >= liquidez.mesesMeta ? 'good' : 'info',
      titulo:'Liquidez y fondo de emergencia (solo DIDI+Nu)',
      texto:'Tu fondo de emergencia es solo tu dinero en DIDI y Nu' +
        (liquidez.fondoEsManual ? ' (ajuste manual capturado)' : '') + ': ' +
        fmt(liquidez.fondoContado) + ' (DIDI ' + fmt(liquidez.fondoDidi) +
        ' + Nu ' + fmt(liquidez.fondoNu) + '), que cubre ~' +
        liquidez.mesesCubiertos.toFixed(1) +
        ' meses de gastos base. Meta: ' + liquidez.mesesMeta + ' meses (' +
        fmt(liquidez.metaEmergencia) + '); te faltan ' +
        fmt(liquidez.faltaEmergencia) + '.' +
        (liquidez.faltaEmergencia > 0 && liquidez.quincenasAlternando !== null
          ? ' Alternando el 20% (una quincena a GBM y otra al fondo) lo completas en ~' +
            liquidez.quincenasAlternando + ' quincenas (~' +
            liquidez.mesesAlternando + ' meses); metiendo el 20% cada quincena, en ~' +
            liquidez.quincenasCadaQuincena + ' quincenas.'
          : '') +
        ' Sugerencia para tu próxima nómina: ' +
        (sugerencia.destino === 'gbm' ? 'GBM' : 'fondo de emergencia (DIDI/Nu)') +
        '. No cuenta tu GBM' +
        (liquidez.tienePPR ? ' ni tu PPR' : '') +
        (liquidez.rentaFijaNoContada > 0
          ? ' ni tu otra renta fija (' + fmt(liquidez.rentaFijaNoContada) + ')'
          : '') +
        ': para emergencias solo manda DIDI+Nu.'});
  }

  /* --- INICIO: consejo dividendos cobrados y renta fija devengada ---
     Cifras por fecha de registro (v9): lo estimado/proyectado se
     dice como tal y nunca se presenta como ya cobrado. */
  var portafolioConsejo = gfAnalisisPortafolio(estado);
  if (portafolioConsejo.totalDividends > 0 ||
      portafolioConsejo.rentaFija.posiciones > 0){
    var rf = portafolioConsejo.rentaFija;
    consejos.push({tipo:'info',
      titulo:'Dividendos cobrados y renta fija devengada (por fecha)',
      texto:'Dividendos realmente cobrados: ' +
        fmt(portafolioConsejo.totalDividends) +
        ' (solo pagos con fecha desde tu compra hasta hoy' +
        (portafolioConsejo.dividendosResumen.conteoProgramados > 0
          ? '; hay ' + fmt(portafolioConsejo.dividendosResumen.programados) +
            ' programados a futuro que aún no cuentan' : '') +
        '). Estimado de dividendos para lo que falta del año: ' +
        fmt(portafolioConsejo.dividendoEstimadoRestoAnio) +
        ' (estimado, aún no cobrado; no suma en tu rendimiento).' +
        (rf.posiciones > 0
          ? ' Tu renta fija lleva devengados ' + fmt(rf.devengado) +
            ' desde que registraste cada inversión; al vencimiento de ' +
            'todos los plazos serían ' + fmt(rf.proyectadoVencimiento) +
            '. La ganancia que traía tu hoja (' +
            fmt(rf.earningsImportado) + ') ya no se toma como cobrada.'
          : '')});
  }
  /* --- FIN: consejo dividendos cobrados y renta fija devengada --- */

  var bolsas = gfBolsas(estado);
  if (bolsas.hayDistribuciones){
    consejos.push({tipo: bolsas.disponibleParaGastar < 0 ? 'bad' : 'info',
      titulo:'Bolsas 50/30/20',
      texto:'Disponible para gastar (base + personales): ' + fmt(bolsas.disponibleParaGastar) +
        '. Apartado para inversión (no gastable): ' + fmt(bolsas.apartadoInversion) +
        (bolsas.fechaInicio ? '. Bolsas contadas desde tu primera distribución registrada (' +
          gfFechaLarga(bolsas.fechaInicio) + ').' : '.')});
  }

  if (consejos.length < 2){
    consejos.push({tipo:'info', titulo:'Aún hay pocos datos para comparar',
      texto:'Con al menos dos meses de movimientos, la comparación por categoría y el ritmo de gasto serán mucho más precisos.'});
  }
  return consejos;
}
/* ===== FIN: gfConsejos ===== */

/* ===== INICIO: gfAlertas — alertas de tarjeta, deudas y presupuestos ===== */
function gfAlertas(estado, hoy){
  hoy = hoy || gfHoy();
  var alertas = [];
  var tarjeta = gfResumenTarjeta(estado, hoy);
  if (tarjeta.corteAnterior.porPagar > 0){
    if (tarjeta.corteAnterior.diasParaPagar < 0)
      alertas.push({nivel:'danger', texto:'⚠️ El pago de tu tarjeta venció el ' + tarjeta.corteAnterior.fechaLimite + '. Liquida cuanto antes para frenar intereses.'});
    else if (tarjeta.corteAnterior.diasParaPagar <= 3)
      alertas.push({nivel:'danger', texto:'🚨 En ' + tarjeta.corteAnterior.diasParaPagar + ' día(s) vence el pago de tu tarjeta (' + tarjeta.corteAnterior.fechaLimite + ').'});
    else if (tarjeta.corteAnterior.diasParaPagar <= 7)
      alertas.push({nivel:'warning', texto:'⏰ El pago de tu tarjeta vence el ' + tarjeta.corteAnterior.fechaLimite + ' (' + tarjeta.corteAnterior.diasParaPagar + ' días).'});
  }
  if (tarjeta.periodoActual.diasParaCorte <= 3 && tarjeta.periodoActual.diasParaCorte >= 0)
    alertas.push({nivel:'warning', texto:'✂️ Tu tarjeta corta el ' + tarjeta.periodoActual.corte + ' (en ' + tarjeta.periodoActual.diasParaCorte + ' día(s)). Lo que compres después entra al siguiente ciclo.'});
  estado.deudas.filter(function(d){ return d.status === 'active'; }).forEach(function(d){
    if (d.dueDate && gfDiasEntre(hoy, d.dueDate) >= 0 && gfDiasEntre(hoy, d.dueDate) <= 7)
      alertas.push({nivel:'warning', texto:'🏦 "' + d.description + '" vence el ' + d.dueDate + '.'});
    if (d.esSeguroCarro)
      alertas.push({nivel:'info', texto:'🚗 Seguro del carro activo: pago mensual de $' + gfNum(d.monthlyPayment).toLocaleString('es-MX') + ', saldo $' + gfNum(d.currentBalance).toLocaleString('es-MX') + '.'});
  });
  var mes = gfMesDe(hoy);
  var presupuestos = estado.config.presupuestos || {};
  Object.keys(presupuestos).forEach(function(cat){
    var p = presupuestos[cat];
    if (!p || !p.activo || gfNum(p.monto) <= 0) return;
    var gastado = estado.transacciones
      .filter(function(t){ return t.type === 'expense' && t.category === cat && gfMesDe(t.date) === mes; })
      .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
    if (gastado > gfNum(p.monto))
      alertas.push({nivel:'danger', texto:'📊 Presupuesto de ' + cat + ' rebasado: $' + gastado.toLocaleString('es-MX') + ' de $' + gfNum(p.monto).toLocaleString('es-MX') + '.'});
  });
  return alertas;
}
/* ===== FIN: gfAlertas ===== */

/* ============================================================
   FIN: analisis.js
   ============================================================ */
