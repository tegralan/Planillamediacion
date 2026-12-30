/* Construye la ficha .docx desde cero. Se usa igual en Node y en el navegador. */

function construirFicha(JSZipRef, datos, membreteBytes) {
  var esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  };

  var run = function (t, o) {
    o = o || {};
    return '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>' +
      (o.b ? "<w:b/>" : "") + (o.i ? "<w:i/>" : "") +
      '<w:sz w:val="' + (o.sz || 20) + '"/>' +
      (o.color ? '<w:color w:val="' + o.color + '"/>' : "") +
      '</w:rPr><w:t xml:space="preserve">' + esc(t) + "</w:t></w:r>";
  };

  var parrafo = function (contenido, o) {
    o = o || {};
    var pr = "<w:pPr>";
    if (o.align) pr += '<w:jc w:val="' + o.align + '"/>';
    pr += '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after || 80) + '"/>';
    if (o.borde) {
      pr += '<w:pBdr><w:bottom w:val="single" w:sz="' + (o.bordeSz || 6) +
            '" w:color="' + (o.bordeColor || "1F5F5B") + '"/></w:pBdr>';
    }
    pr += "</w:pPr>";
    return "<w:p>" + pr + contenido + "</w:p>";
  };

  var seccion = function (t) {
    return parrafo(run(t.toUpperCase(), { b: true, sz: 19, color: "1F5F5B" }),
                   { before: 250, after: 100, borde: true });
  };

  var nota = function (t) {
    return parrafo(run(t, { i: true, sz: 17, color: "595959" }), { before: 70, after: 70 });
  };

  var CELDA_BORDES =
    '<w:tcBorders>' +
    '<w:top w:val="single" w:sz="4" w:color="BFBFBF"/>' +
    '<w:left w:val="single" w:sz="4" w:color="BFBFBF"/>' +
    '<w:bottom w:val="single" w:sz="4" w:color="BFBFBF"/>' +
    '<w:right w:val="single" w:sz="4" w:color="BFBFBF"/></w:tcBorders>' +
    '<w:tcMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/>' +
    '<w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar>';

  var tabla = function (filas) {
    var trs = filas.map(function (f) {
      return "<w:tr>" +
        '<w:tc><w:tcPr><w:tcW w:w="3400" w:type="dxa"/>' +
        '<w:shd w:val="clear" w:fill="F2F2F2"/>' + CELDA_BORDES + "</w:tcPr>" +
        parrafo(run(f[0], { b: true })) + "</w:tc>" +
        '<w:tc><w:tcPr><w:tcW w:w="5960" w:type="dxa"/>' + CELDA_BORDES + "</w:tcPr>" +
        parrafo(run(f[1] || "")) + "</w:tc></w:tr>";
    }).join("");

    return '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>' +
      '<w:tblGrid><w:gridCol w:w="3400"/><w:gridCol w:w="5960"/></w:tblGrid>' + trs + "</w:tbl>";
  };

  var cuerpo = "";

  // Modelo de ficha: sin membrete, titulo ni introduccion; solo las secciones con sus tablas.
  membreteBytes = null;

  // Lo que se saco del Extractor de Datos (datos.ocultos) no va a la ficha;
  // una seccion que se queda sin filas no sale.
  var oc = datos.ocultos || {};
  var ver = function (filas) { return filas.filter(function (f) { return !(f[2] && oc[f[2]]); }); };
  var seccionCon = function (titulo, filas) {
    var v = ver(filas);
    return v.length ? seccion(titulo) + tabla(v) : "";
  };

  // ---- causa ----
  cuerpo += seccionCon("Identificaci\u00F3n de la causa", [
    ["CUIJ EJE", datos.cuij],
    ["MPF", datos.mpf, "mpf"],
    ["Car\u00E1tula", datos.caratula, "caratula"],
    ["Vencimiento de la IPP", datos.vencimiento, "vencimiento"]
  ]);

  // ---- partes ----
  // Cada denunciado lleva su propia defensa dentro del mismo bloque.
  var bloqueParte = function (titulo, p, conDefensa) {
    var tipo = conDefensa ? "denunciados" : "denunciantes";
    var filas = [
      ["Nombre y apellido", p.nombre],
      ["DNI / Pasaporte u otro", p.doc, tipo + ".doc"],
      ["Tel\u00E9fono de contacto", p.telefono, tipo + ".telefono"],
      ["Correo electr\u00F3nico", p.mail, tipo + ".mail"]
    ];
    if (conDefensa) {
      filas.push(["Defensor\u00EDa / abogado particular", p.defensa, "denunciados.defensa"]);
      filas.push(["Tel\u00E9fono de contacto", p.defensaTel, "denunciados.defensaTel"]);
      filas.push(["Correo electr\u00F3nico", p.defensaMail, "denunciados.defensaMail"]);
    }
    return seccion(titulo) + tabla(ver(filas));
  };

  datos.denunciantes.forEach(function (p, i) {
    cuerpo += bloqueParte("Parte denunciante " + (i + 1), p, false);
  });
  datos.denunciados.forEach(function (p, i) {
    cuerpo += bloqueParte("Parte denunciada " + (i + 1), p, true);
  });

  // ---- asesoria ----
  cuerpo += seccionCon("Asesor\u00EDa Tutelar", [
    ["Asesor\u00EDa Tutelar de la causa", datos.asesoria, "asesoria"],
    ["Tel\u00E9fono de contacto", datos.asesoriaTel, "asesoriaTel"]
  ]);

  // ---- fiscalia ----
  cuerpo += seccionCon("Contacto de fiscal\u00EDa", [
    ["Fiscal\u00EDa interviniente", datos.fiscalia, "fiscalia"],
    ["Sumariante", datos.sumariante, "sumariante"],
    ["Tel\u00E9fono de contacto", datos.fiscaliaTel, "fiscaliaTel"],
    ["Correo electr\u00F3nico", datos.fiscaliaMail, "fiscaliaMail"]
  ]);

  cuerpo += parrafo("", { before: 260 });

  // ---- documento ----
  var documento =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
    "<w:body>" + cuerpo +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="900" w:right="1080" w:bottom="900" w:left="1080"/></w:sectPr>' +
    "</w:body></w:document>";

  var zip = new JSZipRef();

  zip.file("[Content_Types].xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    "</Types>");

  zip.file("_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    "</Relationships>");

  var rels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  if (membreteBytes) {
    rels += '<Relationship Id="rId10" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/membrete.png"/>';
    zip.file("word/media/membrete.png", membreteBytes);
  }
  rels += "</Relationships>";

  zip.file("word/_rels/document.xml.rels", rels);
  zip.file("word/document.xml", documento);

  return zip;
}
