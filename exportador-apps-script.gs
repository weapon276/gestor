/* ============================================================
   INICIO: exportador-apps-script.gs
   Qué hace: exporta TODAS las hojas de tu Google Sheet actual a
   un solo archivo JSON, con los mismos nombres de campo que ya
   devuelven tus funciones get* del codigo.gs, para importarlo
   en la PWA sin recapturar registro por registro.

   CÓMO USARLO (una sola vez):
   1. Abre tu proyecto de Apps Script actual (el de codigo.gs).
   2. Crea un archivo nuevo llamado "exportador" y pega TODO
      este código.
   3. Ejecuta la función exportarTodoJSON() y acepta permisos.
   4. Se crea en tu Google Drive el archivo
      "respaldo-gestor-financiero.json". Descárgalo.
   5. En la PWA toca "Importar datos", sube ese JSON, revisa
      la vista previa y elige Fusionar o Reemplazar.

   NOTA: este archivo NO contiene tu spreadsheetId ni secretos.
   Lee el libro activo; si tu script no está ligado al libro,
   cambia usarLibroActivo a false y pega tu ID en la constante
   (solo en tu copia, nunca lo subas a GitHub).
   ============================================================ */

/* ===== INICIO: configuración del exportador ===== */
var EXPORTADOR_USAR_LIBRO_ACTIVO = true;
var EXPORTADOR_SPREADSHEET_ID = ''; // Solo si el script NO está ligado a tu Sheet.
/* ===== FIN: configuración del exportador ===== */

/* ===== INICIO: definición de hojas y campos (encabezados exactos de tu .gs) =====
   Cada hoja mapea sus columnas, en orden, a los nombres de
   campo que devuelven tus get*: id, date, type, platform... */
var EXPORTADOR_HOJAS = [
  { hoja: 'Inversiones', clave: 'inversiones', campos: [
    'id','date','type','platform','amount','term','rate','earnings','isr',
    'stockName','stockPrice','quantity','commissionRate','commission','status',
    'saleDate','salePrice'] },
  { hoja: 'Transacciones', clave: 'transacciones', campos: [
    'id','date','type','category','description','amount'] },
  { hoja: 'Ventas', clave: 'ventas', campos: [
    'id','investmentId','saleDate','salePrice','quantitySold',
    'profitLoss','profitPercentage','saleCommission'] },
  { hoja: 'Dividendos', clave: 'dividendos', campos: [
    'id','investmentId','dividendDate','dividendAmount','yieldPercentage','frequency'] },
  { hoja: 'Pagos', clave: 'pagos', campos: [
    'id','date','paymentType','description','amount','paymentMethod'] },
  { hoja: 'Deudas', clave: 'deudas', campos: [
    'id','registrationDate','debtType','description','originalAmount','termMonths',
    'interestRate','monthlyPayment','currentBalance','status','dueDate'] },
  { hoja: 'Amortizacion', clave: 'amortizacion', campos: [
    'id','debtId','paymentNumber','paymentDate','previousBalance','paymentMade',
    'interestPaid','principalPaid','remainingBalance'] },
  { hoja: 'MetasAhorro', clave: 'metasAhorro', campos: [
    'id','name','targetAmount','targetYears','monthlySavings','createdAt',
    'monthsNeeded','feasible'] },
  { hoja: 'Presupuesto', clave: 'presupuesto', campos: [
    'id','date','type','amount','essentials','personal','investment','ppr','nuGbm'] },
  { hoja: 'PresupuestoDetallado', clave: 'presupuestoDetallado', campos: [
    'id','date','category','subcategory','budget','spent','available',
    'percentageUsed','people','notes'] }
];
/* ===== FIN: definición de hojas y campos ===== */

/* ===== INICIO: exportarTodoJSON — función principal =====
   Lee todas las hojas, arma el JSON y lo guarda en tu Drive.
   También lo deja en el registro (Ver > Registros) por si
   prefieres copiarlo y pegarlo en la PWA. */
function exportarTodoJSON() {
  var libro = EXPORTADOR_USAR_LIBRO_ACTIVO
    ? SpreadsheetApp.getActiveSpreadsheet()
    : SpreadsheetApp.openById(EXPORTADOR_SPREADSHEET_ID);

  if (!libro) {
    throw new Error('No se encontró el libro. Liga este script a tu Google Sheet ' +
      'o pon EXPORTADOR_USAR_LIBRO_ACTIVO = false y pega tu ID en tu copia.');
  }

  var resultado = {};
  var resumen = [];

  EXPORTADOR_HOJAS.forEach(function(definicion) {
    var registros = exportadorLeerHoja_(libro, definicion);
    resultado[definicion.clave] = registros;
    resumen.push(definicion.hoja + ': ' + registros.length + ' registro(s)');
  });

  var json = JSON.stringify(resultado, null, 2);
  var archivo = DriveApp.createFile('respaldo-gestor-financiero.json', json, 'application/json');

  Logger.log('Exportación terminada:\n' + resumen.join('\n'));
  Logger.log('Archivo creado en Drive: ' + archivo.getName() + ' (' + archivo.getId() + ')');
  Logger.log('Descárgalo y súbelo en la PWA con el botón "Importar datos".');

  try {
    SpreadsheetApp.getUi().alert(
      'Exportación terminada',
      resumen.join('\n') + '\n\nArchivo creado en tu Drive: respaldo-gestor-financiero.json\n' +
      'Descárgalo y súbelo en la PWA con "Importar datos".',
      SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {
    // Sin interfaz (ejecución desde el editor): el resumen ya quedó en el registro.
  }

  return resultado;
}
/* ===== FIN: exportarTodoJSON ===== */

/* ===== INICIO: exportadorLeerHoja_ — convierte una hoja a objetos =====
   Salta el encabezado, ignora filas vacías y normaliza fechas
   a YYYY-MM-DD y números a tipo número, igual que tus get*. */
function exportadorLeerHoja_(libro, definicion) {
  var hoja = libro.getSheetByName(definicion.hoja);
  if (!hoja) {
    Logger.log('Hoja no encontrada (se exporta vacía): ' + definicion.hoja);
    return [];
  }
  var datos = hoja.getDataRange().getValues();
  if (datos.length <= 1) return [];

  return datos.slice(1)
    .filter(function(fila) { return fila[0] !== '' && fila[0] !== null && fila[0] !== undefined; })
    .map(function(fila) {
      var objeto = {};
      definicion.campos.forEach(function(campo, indice) {
        objeto[campo] = exportadorNormalizarValor_(fila[indice]);
      });
      if (objeto.id !== undefined) objeto.id = String(objeto.id);
      return objeto;
    });
}
/* ===== FIN: exportadorLeerHoja_ ===== */

/* ===== INICIO: exportadorNormalizarValor_ — fechas y tipos seguros ===== */
function exportadorNormalizarValor_(valor) {
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) {
    return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return valor;
}
/* ===== FIN: exportadorNormalizarValor_ ===== */

/* ============================================================
   FIN: exportador-apps-script.gs
   ============================================================ */
