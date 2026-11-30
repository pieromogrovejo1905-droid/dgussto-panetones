// Configuración compartida por la app de impulsadoras (app.html) y el dashboard (dashboard.html).
window.DG = {
  // URL de la app web de Apps Script (termina en /exec).
  // Vacío = modo demo: la app guarda todo solo en el celular y el dashboard muestra datos de ejemplo.
  API_URL: 'https://script.google.com/macros/s/AKfycbz4uBNDfB1-fwZ3X7SmmGUuG1iDz5Xh-jEKGzR6rK4OokXPMrQ9hhYilQAAfizzNw9U/exec',

  CAMPANA: "Canje Panetones D'gussto",
  META_DIARIA: 10, // canjes por punto al día (el backend manda la vigente, hoja Config)

  // Un punto = un cliente mayorista con una impulsadora y un usuario.
  PUNTOS: [
    { id: 'vallesagrado', mercado: 'Valle Sagrado', cliente: 'Wualter Yonathan Mauricio Alvites', direccion: 'Av. Canto Grande 3729' },
    { id: 'caqueta', mercado: 'Caquetá', cliente: 'Distribuidora Oskar', direccion: 'Esteban Salmón 851' },
    { id: 'parada', mercado: 'La Parada', cliente: 'Distribuciones y Representaciones RTS', direccion: 'Jr. Pisagua 851' },
    { id: 'muruhuay', mercado: 'Señor de Muruhuay', cliente: 'Palomino Rimache Wilfredo', direccion: 'Puesto 17' },
    { id: 'productores22', mercado: 'Productores', cliente: 'Inversiones y Representaciones Anggie', direccion: 'Puesto 22' },
    { id: 'brisas', mercado: 'Brisas', cliente: 'Wilber Pacori Mamani', direccion: 'Número 4' },
    { id: 'sanmiguel', mercado: 'Modelo San Miguel', cliente: 'Acuña Galindos Américo', direccion: 'Puesto 136' },
    { id: 'villapalmas', mercado: 'Villa Las Palmas', cliente: 'Durand Ventosilla Jenny', direccion: '' },
    { id: 'productores47', mercado: 'Productores', cliente: 'Operadores Logísticos Lizandro', direccion: 'Pasaje C, Puesto 47' },
  ],

  // Mecánica. Se arma con los niveles de mayor a menor: cada 6 panetones = nivel 6;
  // lo que sobra: 2 a 5 = nivel 2, 1 = nivel 1. Ej.: 8 = nivel 6 + nivel 2; 13 = 6 + 6 + 1.
  NIVELES: [
    { min: 6, cuchillo: 1, mantequillera: 1, sobres: 2, texto: '1 mantequillera + 1 cuchillo + 2 cocoa o café' },
    { min: 2, cuchillo: 1, mantequillera: 0, sobres: 1, texto: '1 cuchillo + 1 cocoa o café' },
    { min: 1, cuchillo: 0, mantequillera: 0, sobres: 4, texto: '4 cocoa o café' },
  ],
  SABORES: ['Cocoa', 'Café'],

  // Premios que se controlan en el inventario de cada punto.
  ITEMS: [
    { k: 'mantequillera', n: 'Mantequilleras' },
    { k: 'cuchillo', n: 'Cuchillos' },
    { k: 'cocoa', n: 'Cocoa 10 g' },
    { k: 'cafe', n: "Café D'gussto" },
  ],
  STOCK_BAJO: { mantequillera: 2, cuchillo: 3, cocoa: 8, cafe: 8 },

  INCIDENCIAS: ['Se acabaron los premios', 'No hay panetones en el puesto', 'Puesto cerrado / poco movimiento', 'Problema con el cliente mayorista', 'Reclamo de un comprador', 'Otro'],

  // Solo para el modo demo (sin backend). Con backend, los accesos están en la hoja Equipo.
  DEMO_CLAVE: 'dgussto2026',
};

// Calcula los premios de una compra de n panetones (misma fórmula que el backend).
window.DG.calcular = function (n, niveles) {
  niveles = niveles || window.DG.NIVELES;
  n = Math.floor(Number(n) || 0);
  const r = { panetones: n, detalle: [], cuchillo: 0, mantequillera: 0, sobres: 0 };
  let resto = n;
  const ord = niveles.slice().sort((a, b) => b.min - a.min);
  ord.forEach((nv, i) => {
    // El nivel mayor se repite; los demás se usan una vez con lo que sobra.
    let veces = i === 0 ? Math.floor(resto / nv.min) : (resto >= nv.min ? 1 : 0);
    if (!veces) return;
    resto -= i === 0 ? veces * nv.min : resto; // en los niveles menores el sobrante entero cuenta para ese nivel
    r.detalle.push({ min: nv.min, veces });
    r.cuchillo += veces * nv.cuchillo; r.mantequillera += veces * nv.mantequillera; r.sobres += veces * nv.sobres;
  });
  return r;
};
