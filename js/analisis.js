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

/* ===== INICIO: gfPosiciones — agrupa compras GBM por ticker =====
   Qué hace: costo promedio ponderado, cantidad neta (compras
   menos ventas), precio actual capturado, plusvalía $ y %,
   dividendos cobrados y próximos estimados por posición.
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
          currentPrice:0, priceUpdatedAt:null, compras:0, investmentIds:[]
        };
      }
      var p = porTicker[t];
      p.quantity += gfNum(inv.quantity);
      p.totalCost += gfNum(inv.amount) + gfNum(inv.commission);
      p.compras++;
      p.investmentIds.push(inv.id);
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
    p.dividendosCobrados = estado.dividendos
      .filter(function(d){ return p.investmentIds.indexOf(String(d.investmentId)) >= 0; })
      .reduce(function(s,d){ return s + gfNum(d.dividendAmount); }, 0);
    p.gananciaVentas = gananciaVentas;
    var pagosAnio = {mensual:12, trimestral:4, semestral:2, anual:1, no_paga:0}[p.dividendFrequency] || 0;
    p.dividendoAnualEstimado = (p.paysDividend && p.yieldPct > 0) ? p.currentValue * p.yieldPct / 100 : 0;
    p.proximoDividendoEstimado = pagosAnio > 0 ? p.dividendoAnualEstimado / pagosAnio : 0;
    p.pagosPorAnio = pagosAnio;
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
  var valorFijas = fijas.reduce(function(s,i){ return s + gfNum(i.amount) + gfNum(i.earnings) - gfNum(i.isr); }, 0);
  var invertidoFijas = fijas.reduce(function(s,i){ return s + gfNum(i.amount); }, 0);
  var valorGBM = posiciones.reduce(function(s,p){ return s + p.currentValue; }, 0);
  var costoGBM = posiciones.reduce(function(s,p){ return s + p.totalCost; }, 0);
  var dividendos = estado.dividendos.reduce(function(s,d){ return s + gfNum(d.dividendAmount); }, 0);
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
    dividendoAnualEstimado: posiciones.reduce(function(s,p){ return s + p.dividendoAnualEstimado; }, 0),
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
  var asignado = {base:0, personal:0, inversion:0, ppr:0, nuGbm:0};
  var distribucionesEnAlcance = 0;
  estado.presupuesto.forEach(function(b){
    if (anioSel && gfAnioDe(b.date) !== anioSel) return;
    distribucionesEnAlcance++;
    asignado.base += gfNum(b.essentials);
    asignado.personal += gfNum(b.personal);
    asignado.inversion += gfNum(b.investment);
    asignado.ppr += gfNum(b.ppr);
    asignado.nuGbm += gfNum(b.nuGbm);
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
      inversion:0, ppr:0, nuGbm:0};
    estado.presupuesto.forEach(function(b){
      if (gfAnioDe(b.date) !== anio) return;
      distribuciones.conteo++;
      distribuciones.total += gfNum(b.amount);
      distribuciones.base += gfNum(b.essentials);
      distribuciones.personal += gfNum(b.personal);
      distribuciones.inversion += gfNum(b.investment);
      distribuciones.ppr += gfNum(b.ppr);
      distribuciones.nuGbm += gfNum(b.nuGbm);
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

/* ===== INICIO: gfLiquidez — fondo de emergencia sin GBM/PPR =====
   Qué hace: separa el efectivo histórico (ingresos − gastos)
   del dinero que de verdad cuenta para una emergencia.
   Regla pedida por Alan (19 dic 2026): lo invertido en GBM
   (ETF/FIBRA/Acción) va a LARGO PLAZO y NO cuenta para el
   fondo de emergencia; tampoco el PPR apartado en las bolsas.
   Como comprar inversión no es un gasto en Transacciones, el
   efectivo histórico incluye implícitamente ese dinero, así
   que hay que restarlo para no inflar el fondo.
   - GBM excluido: valor actual de posiciones (mismo criterio
     que Portafolio; a costo si aún no captura precios).
   - PPR excluido: lo asignado a PPR en las bolsas.
   - El apartado Nu/GBM de las bolsas NO se resta aparte: el
     GBM real ya se resta por posiciones y restarlo otra vez
     sería doble resta. La parte Nu es renta fija líquida.
   - Renta fija líquida (Nu/DIDI/CETES): NO se resta; sigue
     contando como líquida porque ya está dentro del efectivo.
   - Si Alan captura su saldo real en cuentas líquidas en
     Ajustes, ese monto manda como fondo contado; si no, se
     usa el estimado y la UI lo etiqueta «estimado».
   Meses cubiertos, faltante y avance se calculan SOLO sobre
   el fondo contado, nunca sobre el efectivo total. */
function gfLiquidez(estado){
  var bolsas = gfBolsas(estado);
  var ingresos = estado.transacciones.filter(function(t){ return t.type === 'income'; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var gastos = estado.transacciones.filter(function(t){ return t.type === 'expense' && !t.esLiquidacionTarjeta; })
    .reduce(function(s,t){ return s + gfNum(t.amount); }, 0);
  var efectivo = ingresos - gastos;
  var tarjeta = gfResumenTarjeta(estado);
  var efectivoTrasTarjeta = efectivo - tarjeta.deudaTarjetaTotal;

  /* --- INICIO: dinero de largo plazo excluido del fondo --- */
  var portafolio = gfAnalisisPortafolio(estado);
  var gbmExcluido = portafolio.posiciones
    .reduce(function(s,p){ return s + gfNum(p.currentValue); }, 0);
  var gbmCosto = portafolio.posiciones
    .reduce(function(s,p){ return s + gfNum(p.totalCost); }, 0);
  var gbmSinPrecio = portafolio.posiciones
    .filter(function(p){ return p.sinPrecioActual; }).length;
  var pprExcluido = Math.max(0, gfNum(bolsas.asignado.ppr));
  var largoPlazoExcluido = gbmExcluido + pprExcluido;
  /* Renta fija líquida (Nu/DIDI/CETES): se informa, no se resta. */
  var rentaFijaLiquida = estado.inversiones
    .filter(function(i){ return i.status === 'active' && !i.stockName; })
    .reduce(function(s,i){ return s + gfNum(i.amount) + gfNum(i.earnings) - gfNum(i.isr); }, 0);
  /* --- FIN: dinero de largo plazo excluido del fondo --- */

  /* --- INICIO: fondo contado (estimado o saldo real) --- */
  var fondoEstimado = Math.max(0, efectivoTrasTarjeta - largoPlazoExcluido);
  var saldoReal = estado.config ? estado.config.saldoLiquidoReal : null;
  var haySaldoReal = saldoReal !== null && saldoReal !== undefined &&
    saldoReal !== '' && isFinite(Number(saldoReal)) && Number(saldoReal) >= 0;
  var fondoContado = haySaldoReal ? Math.max(0, Number(saldoReal)) : fondoEstimado;
  /* --- FIN: fondo contado (estimado o saldo real) --- */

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
  return {
    efectivo: efectivo,
    deudaTarjeta: tarjeta.deudaTarjetaTotal,
    efectivoTrasTarjeta: efectivoTrasTarjeta,
    gbmExcluido: gbmExcluido,
    gbmCosto: gbmCosto,
    gbmSinPrecio: gbmSinPrecio,
    pprExcluido: pprExcluido,
    largoPlazoExcluido: largoPlazoExcluido,
    rentaFijaLiquida: rentaFijaLiquida,
    fondoEstimado: fondoEstimado,
    fondoContado: fondoContado,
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
    faltaEmergencia: Math.max(0, metaEmergencia - fondoContado),
    avanceEmergenciaPct: metaEmergencia > 0 ? Math.min(100, fondoContado / metaEmergencia * 100) : 0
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
    consejos.push({tipo: liquidez.mesesCubiertos >= liquidez.mesesMeta ? 'good' : 'info',
      titulo:'Liquidez y fondo de emergencia',
      texto:'Tu fondo de emergencia ' +
        (liquidez.fondoEsManual ? 'capturado' : 'estimado') + ' (' +
        fmt(liquidez.fondoContado) + ') cubre ~' + liquidez.mesesCubiertos.toFixed(1) +
        ' meses de gastos base. Meta: ' + liquidez.mesesMeta + ' meses (' +
        fmt(liquidez.metaEmergencia) + '); te faltan ' + fmt(liquidez.faltaEmergencia) + '.' +
        (liquidez.largoPlazoExcluido > 0
          ? ' No se cuenta tu GBM ni tu PPR (' + fmt(liquidez.largoPlazoExcluido) +
            ' excluidos): ese dinero va a largo plazo, no a emergencias.'
          : '')});
  }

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
