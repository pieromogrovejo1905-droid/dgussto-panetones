/**
 * Canje Panetones D'gussto · Backend (Google Apps Script)
 *
 * Recibe los registros de la app de impulsadoras (asistencia, canjes, incidencias, ingresos de premios),
 * los guarda en este Google Sheet y las fotos en una carpeta de Drive.
 * Los premios se recalculan aquí con la hoja Niveles (no se confía en el celular).
 * El stock de cada punto = ingresos/ajustes de la hoja Inventario − premios entregados en Canjes.
 *
 * Instalación: proyecto de Apps Script nuevo, pegar este archivo, correr setup() una vez
 * y publicar como aplicación web (ejecutar como: yo · acceso: cualquier persona).
 * Copiar la URL /exec en config.js → API_URL.
 */

const TZ = 'America/Lima';
const P = PropertiesService.getScriptProperties();
const ITEMS = ['mantequillera', 'cuchillo', 'cocoa', 'cafe'];
const ESTADOS = ['Pendiente', 'Válido', 'Observado'];

const PUNTOS_INICIALES = [
  ['vallesagrado', 'Valle Sagrado', 'Wualter Yonathan Mauricio Alvites', 'Av. Canto Grande 3729'],
  ['caqueta', 'Caquetá', 'Distribuidora Oskar', 'Esteban Salmón 851'],
  ['parada', 'La Parada', 'Distribuciones y Representaciones RTS', 'Jr. Pisagua 851'],
  ['muruhuay', 'Señor de Muruhuay', 'Palomino Rimache Wilfredo', 'Puesto 17'],
  ['productores22', 'Productores', 'Inversiones y Representaciones Anggie', 'Puesto 22'],
  ['brisas', 'Brisas', 'Wilber Pacori Mamani', 'Número 4'],
  ['sanmiguel', 'Modelo San Miguel', 'Acuña Galindos Américo', 'Puesto 136'],
  ['villapalmas', 'Villa Las Palmas', 'Durand Ventosilla Jenny', ''],
  ['productores47', 'Productores', 'Operadores Logísticos Lizandro', 'Pasaje C, Puesto 47'],
];

const ESQUEMA = {
  Canjes: ['id', 'registrado', 'fecha', 'hora', 'impulsadora', 'punto', 'mercado', 'cliente_mayorista', 'comprador', 'panetones', 'sabor',
    'niveles', 'mantequilleras', 'cuchillos', 'sobres', 'foto_boleta', 'nota', 'lat', 'lng',
    'validacion', 'validado_por', 'validado_en', 'nota_validacion'],
  Asistencia: ['id', 'registrado', 'fecha', 'hora', 'impulsadora', 'punto', 'marca', 'lat', 'lng', 'precision_m', 'foto'],
  Incidencias: ['id', 'registrado', 'fecha', 'hora', 'impulsadora', 'punto', 'tipo_incidencia', 'detalle', 'foto'],
  // movimiento: Ingreso (llegan premios al punto) o Ajuste (corrección, puede ser negativo)
  Inventario: ['id', 'registrado', 'fecha', 'hora', 'punto', 'item', 'cantidad', 'movimiento', 'registrado_por', 'nota'],
  Puntos: ['id', 'mercado', 'cliente', 'direccion', 'activo'],
  Equipo: ['nombre', 'rol', 'punto', 'activo', 'usuario', 'contrasena', 'celular'],
  Niveles: ['panetones_min', 'cuchillo', 'mantequillera', 'sobres', 'descripcion'],
  Config: ['clave', 'valor', 'nota'],
};
const COLUMNAS_TEXTO = ['id', 'fecha', 'hora', 'usuario', 'contrasena', 'celular', 'valor', 'punto'];

/* ------------------------------------------------------------------ */
/* Instalación                                                         */
/* ------------------------------------------------------------------ */

function setup() {
  let ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { }
  if (!ss && P.getProperty('SS_ID')) ss = SpreadsheetApp.openById(P.getProperty('SS_ID'));
  if (!ss) ss = SpreadsheetApp.create("Canje Panetones D'gussto · Base de datos");
  P.setProperty('SS_ID', ss.getId());

  Object.keys(ESQUEMA).forEach(function (nombre) {
    const cols = ESQUEMA[nombre];
    const sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    cols.forEach(function (c, i) {
      if (COLUMNAS_TEXTO.indexOf(c) >= 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    });
  });
  ['Hoja 1', 'Sheet1', 'Hoja1'].forEach(function (n) {
    const sh = ss.getSheetByName(n);
    if (sh && ss.getSheets().length > 1 && sh.getLastRow() <= 1) ss.deleteSheet(sh);
  });

  const pu = ss.getSheetByName('Puntos');
  if (pu.getLastRow() < 2) pu.getRange(2, 1, PUNTOS_INICIALES.length, 5).setValues(PUNTOS_INICIALES.map(function (p) { return p.concat(['SI']); }));

  const nv = ss.getSheetByName('Niveles');
  if (nv.getLastRow() < 2) nv.getRange(2, 1, 3, 5).setValues([
    [6, 1, 1, 2, '1 mantequillera + 1 cuchillo + 2 cocoa o café (se repite cada 6)'],
    [2, 1, 0, 1, '1 cuchillo + 1 cocoa o café (2 a 5 panetones)'],
    [1, 0, 0, 4, '4 cocoa o café (1 panetón)'],
  ]);

  const eq = ss.getSheetByName('Equipo');
  if (eq.getLastRow() < 2) {
    const filas = PUNTOS_INICIALES.map(function (p) { return ['Impulsadora ' + p[1] + (p[3] ? ' · ' + p[3] : ''), 'impulsadora', p[0], 'SI', p[0], claveAleatoria_(), '']; });
    filas.push(['Supervisor', 'supervisor', '', 'SI', 'supervisor', claveAleatoria_(), '']);
    filas.push(['Coordinador Free', 'coordinador', '', 'SI', 'coordinador', claveAleatoria_(), '']);
    eq.getRange(2, 1, filas.length, 7).setValues(filas);
  }

  const cfg = ss.getSheetByName('Config');
  if (cfg.getLastRow() < 2) {
    cfg.getRange(2, 1, 6, 3).setValues([
      ['fecha_inicio', '', 'AAAA-MM-DD · primer día de campaña (lo anterior son pruebas)'],
      ['fecha_fin', '', 'AAAA-MM-DD · último día de campaña'],
      ['hora_ingreso', '09:00', 'Hora de ingreso; tarde = después de 10 minutos'],
      ['meta_diaria', 10, 'Canjes por punto al día'],
      ['cliente_usuario', 'dgussto', 'Usuario del dashboard del cliente'],
      ['cliente_clave', claveAleatoria_(), 'Contraseña del dashboard del cliente'],
    ]);
  }

  if (!P.getProperty('FOLDER_ID')) {
    const folder = DriveApp.createFolder("Canje Panetones D'gussto · Evidencias");
    try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
    P.setProperty('FOLDER_ID', folder.getId());
  }
  if (!P.getProperty('DASH_TOKEN')) P.setProperty('DASH_TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  verAccesos();
}

function verAccesos() {
  Logger.log('Google Sheet: ' + ss_().getUrl());
  Logger.log('Fotos: https://drive.google.com/drive/folders/' + P.getProperty('FOLDER_ID'));
  Logger.log('Accesos: pestaña Equipo (usuario y contrasena) · cliente: pestaña Config');
  Logger.log('Token del dashboard: ' + P.getProperty('DASH_TOKEN'));
}

function renovarTokenDashboard() {
  P.setProperty('DASH_TOKEN', Utilities.getUuid().replace(/-/g, '').slice(0, 20));
  verAccesos();
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'data') {
      if (!p.k || p.k !== P.getProperty('DASH_TOKEN')) return out_({ ok: false, code: 'auth', error: 'Link no autorizado' });
      return out_(datos_(false));
    }
    return out_({ ok: true, servicio: "Canje Panetones D'gussto" });
  } catch (err) {
    return out_({ ok: false, code: 'server', error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, code: 'val', error: 'Datos inválidos' }); }
  try {
    if (b.tipo === 'login_cliente') {
      const c = config_();
      const ok = normUsuario_(b.usuario) === normUsuario_(c.cliente_usuario) && normClave_(b.clave) !== '' && normClave_(b.clave) === normClave_(c.cliente_clave);
      return out_(ok ? { ok: true, k: P.getProperty('DASH_TOKEN') } : { ok: false, code: 'auth', error: 'Usuario o contraseña incorrectos' });
    }
    const u = auth_(b);
    if (!u) return out_({ ok: false, code: 'auth', error: 'Usuario o contraseña incorrectos' });
    if (b.tipo === 'login') return out_(Object.assign({ ok: true, usuario: u }, base_()));
    if (b.tipo === 'stock') return out_({ ok: true, stock: stock_(), meta: meta_() });
    if (b.tipo === 'datos_interno') {
      if (!esJefe_(u)) return out_({ ok: false, code: 'auth', error: 'El acceso interno es solo para el supervisor y el coordinador' });
      return out_(Object.assign(datos_(true), { usuario: u }));
    }
    if (b.tipo === 'validar') return out_(validar_(b, u));
    const fn = { asistencia: asistencia_, canje: canje_, incidencia: incidencia_, inventario: inventario_ }[b.tipo];
    if (!fn) return out_({ ok: false, code: 'val', error: 'Tipo de registro desconocido' });
    if (!b.id) return out_({ ok: false, code: 'val', error: 'Falta el id del registro' });
    return out_(fn(b, u));
  } catch (err) {
    return out_({ ok: false, code: err && err.val ? 'val' : 'server', error: String(err && err.message || err) });
  }
}

/* ------------------------------------------------------------------ */
/* Registros                                                           */
/* ------------------------------------------------------------------ */

function puntoDe_(b, u) {
  const id = esJefe_(u) ? limpio_(b.punto) : u.punto;
  const p = puntos_().find(function (x) { return x.id === id; });
  if (!p) throw val_('Punto inválido: ' + id);
  return p;
}

function asistencia_(b, u) {
  if (existeId_('Asistencia', b.id)) return { ok: true, duplicado: true };
  const p = puntoDe_(b, u);
  if (['Entrada', 'Salida'].indexOf(b.marca) < 0) throw val_('Marca inválida');
  if (!b.foto) throw val_('Falta la selfie');
  const t = cuando_(b.capturado), subidas = [];
  const foto = foto_(b.foto, t.fecha + '_' + p.id + '_' + b.marca, t.fecha, subidas);
  return conLock_(function () {
    if (existeId_('Asistencia', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Asistencia', { id: b.id, registrado: ahora_(), fecha: t.fecha, hora: t.hora, impulsadora: u.nombre, punto: p.id,
      marca: b.marca, lat: num_(b.lat), lng: num_(b.lng), precision_m: num_(b.acc), foto: foto });
    return { ok: true };
  });
}

function canje_(b, u) {
  if (existeId_('Canjes', b.id)) return { ok: true, duplicado: true };
  const p = puntoDe_(b, u);
  const n = Math.floor(Number(b.panetones));
  if (!(n > 0) || n > 5000) throw val_('Cantidad de panetones inválida');
  const sabor = limpio_(b.sabor);
  if (['Cocoa', 'Café'].indexOf(sabor) < 0) throw val_('Elige cocoa o café');
  if (!b.foto_boleta) throw val_('Falta la foto de la boleta');
  const r = calcular_(n);
  const t = cuando_(b.capturado), subidas = [];
  const fb = foto_(b.foto_boleta, t.fecha + '_' + t.hora.replace(':', '') + '_' + p.id + '_boleta', t.fecha, subidas);
  return conLock_(function () {
    if (existeId_('Canjes', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Canjes', { id: b.id, registrado: ahora_(), fecha: t.fecha, hora: t.hora, impulsadora: u.nombre, punto: p.id, mercado: p.mercado,
      cliente_mayorista: p.cliente, comprador: limpio_(b.comprador), panetones: n, sabor: sabor, niveles: textoNiveles_(r),
      mantequilleras: r.mantequillera, cuchillos: r.cuchillo, sobres: r.sobres, foto_boleta: fb, nota: limpio_(b.nota),
      lat: num_(b.lat), lng: num_(b.lng), validacion: 'Pendiente' });
    return { ok: true, premios: r, stock: stock_()[p.id] };
  });
}

function incidencia_(b, u) {
  if (existeId_('Incidencias', b.id)) return { ok: true, duplicado: true };
  const p = puntoDe_(b, u);
  const tipo = limpio_(b.tipo_incidencia);
  if (!tipo) throw val_('Falta el tipo de incidencia');
  const t = cuando_(b.capturado), subidas = [];
  const foto = b.foto ? foto_(b.foto, t.fecha + '_' + p.id + '_incidencia', t.fecha, subidas) : '';
  return conLock_(function () {
    if (existeId_('Incidencias', b.id)) { borrar_(subidas); return { ok: true, duplicado: true }; }
    agregar_('Incidencias', { id: b.id, registrado: ahora_(), fecha: t.fecha, hora: t.hora, impulsadora: u.nombre, punto: p.id,
      tipo_incidencia: tipo, detalle: limpio_(b.detalle), foto: foto });
    return { ok: true };
  });
}

/** Ingreso o ajuste de premios en un punto. Solo supervisor y coordinador. b.items = {mantequillera: n, ...} */
function inventario_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o el coordinador cargan premios');
  if (existeId_('Inventario', b.id)) return { ok: true, duplicado: true };
  const p = puntoDe_(b, u);
  const mov = b.movimiento === 'Ajuste' ? 'Ajuste' : 'Ingreso';
  const items = b.items || {};
  const filas = ITEMS.filter(function (k) { return Number(items[k]) && isFinite(Number(items[k])); })
    .map(function (k) { return { k: k, n: Math.round(Number(items[k])) }; });
  if (!filas.length) throw val_('Escribe al menos una cantidad');
  if (mov === 'Ingreso' && filas.some(function (f) { return f.n < 0; })) throw val_('En un ingreso las cantidades van en positivo');
  if (mov === 'Ajuste' && !limpio_(b.nota)) throw val_('El ajuste necesita un motivo');
  const t = cuando_(b.capturado);
  return conLock_(function () {
    if (existeId_('Inventario', b.id)) return { ok: true, duplicado: true };
    filas.forEach(function (f, i) {
      agregar_('Inventario', { id: i ? b.id + '-' + i : b.id, registrado: ahora_(), fecha: t.fecha, hora: t.hora, punto: p.id, item: f.k,
        cantidad: f.n, movimiento: mov, registrado_por: u.nombre, nota: limpio_(b.nota) });
    });
    return { ok: true, stock: stock_()[p.id] };
  });
}

/** Validación de un canje desde el dashboard interno. */
function validar_(b, u) {
  if (!esJefe_(u)) throw val_('Solo el supervisor o el coordinador validan');
  const estado = limpio_(b.estado);
  if (ESTADOS.indexOf(estado) < 0) throw val_('Estado inválido');
  if (estado === 'Observado' && !limpio_(b.nota)) throw val_('Escribe el motivo de la observación');
  return conLock_(function () {
    const sh = hoja_('Canjes');
    if (sh.getLastRow() < 2) throw val_('Canje no encontrado');
    const cel = sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(String(b.id)).matchEntireCell(true).findNext();
    if (!cel) throw val_('Canje no encontrado');
    const col = function (k) { return ESQUEMA.Canjes.indexOf(k) + 1; };
    const fila = cel.getRow();
    sh.getRange(fila, col('validacion')).setValue(estado);
    sh.getRange(fila, col('validado_por')).setValue(estado === 'Pendiente' ? '' : u.nombre);
    sh.getRange(fila, col('validado_en')).setValue(estado === 'Pendiente' ? '' : ahora_());
    sh.getRange(fila, col('nota_validacion')).setValue(estado === 'Observado' ? limpio_(b.nota) : '');
    return { ok: true };
  });
}

/**
 * Datos para el dashboard.
 * Cliente: canjes sin ubicación, notas internas ni quién validó; incidencias solo tipo; sin celulares.
 * Interno (Free): todo, más asistencia, equipo e inventario.
 */
function datos_(interno) {
  const c = config_(), ini = c.fecha_inicio || '';
  const f = function (r) { return !ini || r.fecha >= ini; };
  const canjes = leer_('Canjes').filter(f).map(function (r) {
    r.validacion = r.validacion || 'Pendiente';
    if (!interno) { delete r.lat; delete r.lng; delete r.nota; delete r.validado_por; delete r.nota_validacion; }
    return r;
  });
  const incidencias = leer_('Incidencias').filter(f).map(function (r) {
    return interno ? r : { fecha: r.fecha, hora: r.hora, punto: r.punto, tipo_incidencia: r.tipo_incidencia };
  });
  const o = Object.assign({ ok: true, generado: ahora_(), canjes: canjes, incidencias: incidencias,
    fecha_inicio: ini, fecha_fin: c.fecha_fin || '' }, base_());
  if (interno) {
    o.asistencia = leer_('Asistencia').filter(f);
    o.inventario = leer_('Inventario');
    o.hora_ingreso = c.hora_ingreso || '09:00';
    o.equipo = leer_('Equipo').filter(function (r) { return !/^no$/i.test(r.activo); })
      .map(function (r) { return { nombre: r.nombre, rol: r.rol, punto: r.punto, celular: r.celular }; });
  } else {
    // El cliente ve la asistencia solo como "activa hoy" por punto.
    const hoy = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    o.activos_hoy = leer_('Asistencia').filter(function (r) { return r.fecha === hoy && r.marca === 'Entrada'; })
      .map(function (r) { return r.punto; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
  }
  return o;
}

/** Lo que la app necesita para trabajar sin señal. */
function base_() { return { puntos: puntos_(), niveles: niveles_(), meta: meta_(), stock: stock_() }; }

function esJefe_(u) { return /^(supervisor|coordinador)/.test(String(u && u.rol || '')); }

/* ------------------------------------------------------------------ */
/* Mecánica e inventario                                               */
/* ------------------------------------------------------------------ */

function puntos_() {
  return leer_('Puntos').filter(function (r) { return r.id && !/^no$/i.test(r.activo); })
    .map(function (r) { return { id: r.id, mercado: r.mercado, cliente: r.cliente, direccion: r.direccion }; });
}

function niveles_() {
  return leer_('Niveles').map(function (r) {
    return { min: Number(r.panetones_min), cuchillo: Number(r.cuchillo) || 0, mantequillera: Number(r.mantequillera) || 0,
      sobres: Number(r.sobres) || 0, texto: r.descripcion };
  }).filter(function (n) { return n.min > 0; }).sort(function (a, b) { return b.min - a.min; });
}

function meta_() { return Number(config_().meta_diaria) || 10; }

/**
 * Premios para n panetones: el nivel mayor se repite (cada 6), lo que sobra
 * cae en el siguiente nivel que alcance (2 a 5 → nivel 2; 1 → nivel 1).
 */
function calcular_(n, niv) {
  const ord = (niv || niveles_()).slice().sort(function (a, b) { return b.min - a.min; });
  if (!ord.length) throw new Error('La hoja Niveles está vacía');
  const r = { panetones: n, detalle: [], cuchillo: 0, mantequillera: 0, sobres: 0 };
  let resto = n;
  ord.forEach(function (nv, i) {
    const veces = i === 0 ? Math.floor(resto / nv.min) : (resto >= nv.min ? 1 : 0);
    if (!veces) return;
    resto -= i === 0 ? veces * nv.min : resto;
    r.detalle.push({ min: nv.min, veces: veces });
    r.cuchillo += veces * nv.cuchillo; r.mantequillera += veces * nv.mantequillera; r.sobres += veces * nv.sobres;
  });
  return r;
}

function textoNiveles_(r) {
  return r.detalle.map(function (d) { return (d.veces > 1 ? d.veces + '×' : '') + 'N' + d.min; }).join(' + ');
}

/** { punto: { mantequillera: {ingreso, entregado, stock}, ... } } */
function stock_() {
  const o = {};
  puntos_().forEach(function (p) {
    o[p.id] = {}; ITEMS.forEach(function (k) { o[p.id][k] = { ingreso: 0, entregado: 0, stock: 0 }; });
  });
  leer_('Inventario').forEach(function (r) {
    if (o[r.punto] && o[r.punto][r.item]) o[r.punto][r.item].ingreso += Number(r.cantidad) || 0;
  });
  leer_('Canjes').forEach(function (r) {
    const s = o[r.punto]; if (!s) return;
    s.mantequillera.entregado += Number(r.mantequilleras) || 0;
    s.cuchillo.entregado += Number(r.cuchillos) || 0;
    s[r.sabor === 'Café' ? 'cafe' : 'cocoa'].entregado += Number(r.sobres) || 0;
  });
  Object.keys(o).forEach(function (p) { ITEMS.forEach(function (k) { o[p][k].stock = o[p][k].ingreso - o[p][k].entregado; }); });
  return o;
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function ss_() { return SpreadsheetApp.openById(P.getProperty('SS_ID')); }
function hoja_(n) { return ss_().getSheetByName(n); }

function leer_(nombre) {
  const sh = hoja_(nombre);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
  const h = v.shift();
  return v.filter(function (r) { return r[0] !== ''; }).map(function (r) {
    const o = {}; h.forEach(function (k, i) { o[k] = r[i]; }); return o;
  });
}

function agregar_(nombre, obj) {
  hoja_(nombre).appendRow(ESQUEMA[nombre].map(function (k) { return obj[k] === undefined || obj[k] === null ? '' : obj[k]; }));
}

function existeId_(nombre, id) {
  const sh = hoja_(nombre);
  if (sh.getLastRow() < 2 || !id) return false;
  return !!sh.getRange(2, 1, sh.getLastRow() - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
}

function auth_(b) {
  const usuario = normUsuario_(b.usuario), clave = normClave_(b.clave);
  if (!usuario || !clave) return null;
  const r = leer_('Equipo').find(function (x) {
    return normUsuario_(x.usuario) === usuario && normClave_(x.contrasena) === clave && !/^no$/i.test(x.activo);
  });
  return r ? { nombre: r.nombre, rol: String(r.rol || 'impulsadora').toLowerCase(), punto: r.punto, usuario: r.usuario } : null;
}

function config_() { const o = {}; leer_('Config').forEach(function (r) { if (r.clave) o[r.clave] = r.valor; }); return o; }

function foto_(dataUrl, nombre, fecha, subidas) {
  if (!dataUrl) return '';
  const m = String(dataUrl).match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) throw val_('Formato de foto inválido');
  const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], String(nombre).replace(/[^\w\-áéíóúñÁÉÍÓÚÑ]+/g, '_') + '.' + ext);
  const f = carpetaDia_(fecha).createFile(blob);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
  subidas.push(f);
  return 'https://drive.google.com/file/d/' + f.getId() + '/view';
}

function carpetaDia_(fecha) {
  const raiz = DriveApp.getFolderById(P.getProperty('FOLDER_ID'));
  const it = raiz.getFoldersByName(fecha);
  return it.hasNext() ? it.next() : raiz.createFolder(fecha);
}

function borrar_(archivos) { archivos.forEach(function (f) { try { f.setTrashed(true); } catch (e) { } }); }
function conLock_(fn) { const l = LockService.getScriptLock(); l.waitLock(30000); try { return fn(); } finally { l.releaseLock(); } }
function cuando_(iso) {
  let d = iso ? new Date(iso) : new Date();
  if (isNaN(d.getTime()) || d.getTime() - Date.now() > 3600 * 1000) d = new Date();
  return { fecha: Utilities.formatDate(d, TZ, 'yyyy-MM-dd'), hora: Utilities.formatDate(d, TZ, 'HH:mm') };
}
function ahora_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function limpio_(s) { return String(s === undefined || s === null ? '' : s).trim().slice(0, 500); }
function normUsuario_(s) { return limpio_(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''); }
function normClave_(s) { return limpio_(s).toLowerCase().replace(/\s+/g, ''); }
function num_(x) { const n = Number(x); return isFinite(n) && x !== '' && x !== null && x !== undefined ? n : ''; }
function val_(msg) { const e = new Error(msg); e.val = true; return e; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function claveAleatoria_() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = '';
  for (let i = 0; i < 8; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return s;
}
