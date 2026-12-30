(function () {
  "use strict";

  document.getElementById("membrete").src = "data:image/png;base64," + MEMBRETE_B64;

  if (CONFIG.demostracion) {
    var b = document.createElement("div");
    b.className = "aviso";
    b.style.margin = "0 0 18px";
    b.innerHTML = "<strong>Demostración</strong>Este formulario está publicado para " +
      "mostrar cómo funciona. No cargar datos reales de causas ni documentación de expedientes.";
    var w = document.querySelector(".wrap");
    w.insertBefore(b, w.children[1]);
  }

  function bytesDeB64(b64) {
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c];
    });
  }

  var estado = { denunciantes: [], denunciados: [], art92: null, art92ok: false };

  /* ---------------- lo que se sacó del Extractor de Datos ----------------
     El bot (Extractor de Datos) marca en body[data-ocultos] los datos que se sacaron de su
     lista con la ×: no se muestran y no van a la ficha (Word, PDF ni carpeta). Si a una
     sección no le queda ningún casillero, no se muestra. «Mostrar todo» y «Vaciar el
     formulario» vuelven a mostrar todo. El CUIJ y los nombres no se ocultan nunca. */
  var NOMBRES_OCULTOS = {
    mpf: "MPF", vencimiento: "Vencimiento de la IPP", caratula: "Carátula",
    asesoria: "Asesoría Tutelar", asesoriaTel: "Teléfono de la Asesoría",
    fiscalia: "Fiscalía interviniente", sumariante: "Sumariante",
    fiscaliaTel: "Teléfono de la fiscalía", fiscaliaMail: "Correo de la fiscalía",
    "denunciantes.doc": "DNI de los denunciantes", "denunciantes.telefono": "Teléfono de los denunciantes",
    "denunciantes.mail": "Correo de los denunciantes",
    "denunciados.doc": "DNI de los denunciados", "denunciados.telefono": "Teléfono de los denunciados",
    "denunciados.mail": "Correo de los denunciados", "denunciados.defensa": "Defensoría",
    "denunciados.defensaTel": "Teléfono de la defensa", "denunciados.defensaMail": "Correo de la defensa"
  };

  function ocultos() {
    var o = {};
    String(document.body.getAttribute("data-ocultos") || "").split(/\s+/).forEach(function (k) {
      if (NOMBRES_OCULTOS[k]) o[k] = true;
    });
    return o;
  }

  function aplicarOcultos() {
    var o = ocultos();
    ["mpf", "vencimiento", "caratula", "asesoria", "asesoriaTel", "fiscalia", "sumariante", "fiscaliaTel", "fiscaliaMail"]
      .forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.closest(".campo").classList.toggle("oculto-bot", !!o[id]);
      });
    ["denunciantes", "denunciados"].forEach(function (tipo) {
      Array.prototype.forEach.call(document.querySelectorAll("#" + tipo + " [data-k]"), function (el) {
        el.closest(".campo").classList.toggle("oculto-bot", !!o[tipo + "." + el.dataset.k]);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("section.paso[data-ocultable]"), function (sec) {
      var aLaVista = Array.prototype.some.call(sec.querySelectorAll(".campo"), function (c) {
        return !c.classList.contains("oculto-bot");
      });
      sec.classList.toggle("oculto-bot", !aLaVista);
    });
    var caja = document.getElementById("avisoOcultos");
    if (!caja) return;
    var lista = Object.keys(o).map(function (k) { return NOMBRES_OCULTOS[k]; });
    if (!lista.length) { caja.hidden = true; caja.innerHTML = ""; return; }
    caja.hidden = false;
    caja.innerHTML = '<p class="pie"><span>Sin estos datos, porque se sacaron del Extractor de Datos (no salen en la ficha): ' +
      esc(lista.join(" · ")) + '.</span><button class="sec mini" id="mostrarOcultos">Mostrar todo</button></p>';
    document.getElementById("mostrarOcultos").addEventListener("click", function () {
      document.body.removeAttribute("data-ocultos");
      aplicarOcultos();
    });
  }

  document.addEventListener("xd:ocultos", aplicarOcultos);

  // Campos comunes a toda parte. Un solo telefono: el de la parte, no el del abogado.
  var CAMPOS_BASE = [
    { k:"nombre",  et:"Nombre y apellido", ancho:true },
    { k:"doc",     et:"DNI / Pasaporte" },
    { k:"telefono", et:"Teléfono de contacto" },
    { k:"mail",    et:"Correo electrónico" }
  ];

  // Cada denunciado lleva su propia defensa: son distintas entre si.
  var CAMPOS_DEFENSA = [
    { k:"defensa",     et:"Defensoría / abogado particular", ancho:true },
    { k:"defensaTel",  et:"Teléfono de contacto" },
    { k:"defensaMail", et:"Correo electrónico" }
  ];

  function camposDe(tipo) {
    return tipo === "denunciados" ? CAMPOS_BASE.concat(CAMPOS_DEFENSA) : CAMPOS_BASE;
  }

  var ETIQUETA = { denunciantes: "Denunciante", denunciados: "Denunciado" };

  function nuevaParte(tipo) {
    var p = { nombre:"", doc:"", telefono:"", mail:"" };
    if (tipo === "denunciados") { p.defensa = ""; p.defensaTel = ""; p.defensaMail = ""; }
    return p;
  }

  function pintarPartes(tipo) {
    var cont = document.getElementById(tipo);
    var lista = estado[tipo];

    document.getElementById(tipo === "denunciantes" ? "cDte" : "cDdo").textContent = lista.length;

    if (!lista.length) {
      cont.innerHTML = '<p class="vacio">Todavía no hay ' + ETIQUETA[tipo].toLowerCase() + "s cargados.</p>";
      return;
    }

    cont.innerHTML = lista.map(function (p, i) {
      return '<div class="parte"><header><h3>' + ETIQUETA[tipo] + " " + (i + 1) + "</h3>" +
        '<button class="sec mini" data-quitar="' + tipo + '" data-i="' + i + '">Quitar</button></header>' +
        '<div class="cuerpo">' + camposDe(tipo).map(function (c) {
          var id = tipo + "-" + i + "-" + c.k;
          var control = c.ops
            ? '<select id="' + id + '" data-t="' + tipo + '" data-i="' + i + '" data-k="' + c.k + '">' +
              c.ops.map(function (o) {
                return '<option value="' + esc(o) + '"' + (p[c.k] === o ? " selected" : "") + ">" +
                  esc(o || "— elegir —") + "</option>";
              }).join("") + "</select>"
            : '<input type="text" id="' + id + '" value="' + esc(p[c.k]) +
              '" data-t="' + tipo + '" data-i="' + i + '" data-k="' + c.k + '">';
          return '<div class="campo' + (c.ancho ? " full" : "") + '">' +
            '<label class="et" for="' + id + '">' + esc(c.et) + "</label>" + control + "</div>";
        }).join("") + "</div></div>";
    }).join("");

    Array.prototype.forEach.call(cont.querySelectorAll("[data-k]"), function (el) {
      el.addEventListener("input", function () {
        estado[el.dataset.t][+el.dataset.i][el.dataset.k] = el.value;
      });
      el.addEventListener("change", function () {
        estado[el.dataset.t][+el.dataset.i][el.dataset.k] = el.value;
      });
    });

    Array.prototype.forEach.call(cont.querySelectorAll("[data-quitar]"), function (b) {
      b.addEventListener("click", function () {
        estado[b.dataset.quitar].splice(+b.dataset.i, 1);
        pintarPartes(b.dataset.quitar);
      });
    });

    aplicarOcultos();
  }

  // Pegar varias partes: una por linea, campos separados por tabulacion o punto y coma
  function pegarListado(tipo) {
    var texto = window.prompt(
      "Pegar una parte por línea.\n" +
      "Campos separados por tabulación o punto y coma, en este orden:\n\n" +
      "Nombre y apellido · DNI · Teléfono de contacto · Correo\n\n" +
      "Alcanza con el nombre; el resto puede quedar vacío.");
    if (!texto) return;

    var agregadas = 0;
    texto.split(/\r?\n/).forEach(function (linea) {
      if (!linea.trim()) return;
      var c = linea.split(/\t|;/).map(function (x) { return x.trim(); });
      var p = nuevaParte(tipo);
      p.nombre = c[0] || ""; p.doc = c[1] || "";
      p.telefono = c[2] || ""; p.mail = c[3] || "";
      estado[tipo].push(p);
      agregadas++;
    });

    pintarPartes(tipo);
    if (agregadas) {
      mostrar('<div class="listo"><strong>' + agregadas + " " +
        ETIQUETA[tipo].toLowerCase() + "(s) agregado(s)</strong>Revisá los datos antes de generar la ficha.</div>");
    }
  }

  function mostrar(html) { document.getElementById("resultado").innerHTML = html; }

  /* ---------------- art. 92 ---------------- */

  document.getElementById("art92").addEventListener("change", function (e) {
    var f = e.target.files[0];
    var caja = document.getElementById("estadoArt92");
    estado.art92 = null; estado.art92ok = false;
    if (!f) { caja.innerHTML = ""; return; }

    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
      caja.innerHTML = '<div class="aviso"><strong>Tiene que ser un PDF</strong>' +
        esc(f.name) + " no lo es.</div>";
      e.target.value = "";
      return;
    }

    caja.innerHTML = '<p class="pie">Contando las carillas…</p>';

    f.arrayBuffer().then(function (buf) {
      return PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
    }).then(function (pdf) {
      var n = pdf.getPageCount();
      if (n > 3) {
        caja.innerHTML = '<div class="aviso"><strong>El PDF tiene ' + n + " carillas</strong>" +
          "El art. 92 se admite con 3 como máximo. Recortalo antes de adjuntarlo.</div>";
        document.getElementById("art92").value = "";
      } else {
        estado.art92 = f; estado.art92ok = true;
        caja.innerHTML = '<div class="listo"><strong>Art. 92 correcto</strong>' +
          esc(f.name) + " · " + n + (n === 1 ? " carilla" : " carillas") +
          " · " + Math.round(f.size / 1024) + " KB. Adjuntalo al correo junto con la ficha.</div>";
      }
    }).catch(function () {
      caja.innerHTML = '<div class="aviso"><strong>No se pudo leer el PDF</strong>' +
        "Puede estar dañado o protegido. Probá abrirlo y volver a guardarlo.</div>";
      document.getElementById("art92").value = "";
    });
  });

  /* ---------------- nombre del archivo ---------------- */

  function nombreArchivo(cuij) {
    var m = String(cuij).match(/(?:[A-Z]-)?\d{2}-0*(\d+)-\d+\/(\d{2})(\d{2})-/i);
    return m ? m[1] + "-" + m[3] : "ficha";
  }

  /* ---------------- generación ---------------- */

  function leer(id) { return document.getElementById(id).value.trim(); }

  var DESTINO = CONFIG.destino;

  function recolectar() {
    var oc = ocultos();
    var d = {
      cuij: leer("cuij"), mpf: leer("mpf"), caratula: leer("caratula"),
      vencimiento: leer("vencimiento"),
      denunciantes: estado.denunciantes, denunciados: estado.denunciados,
      asesoria: leer("asesoria"), asesoriaTel: leer("asesoriaTel"),
      fiscalia: leer("fiscalia"), sumariante: leer("sumariante"),
      fiscaliaTel: leer("fiscaliaTel"), fiscaliaMail: leer("fiscaliaMail"),
      ocultos: oc
    };

    // lo que se sacó del Extractor de Datos no se reclama
    var faltan = [];
    if (!d.cuij) faltan.push("CUIJ EJE");
    if (!d.caratula && !oc.caratula) faltan.push("carátula");
    if (!d.vencimiento && !oc.vencimiento) faltan.push("vencimiento de la IPP");
    if (!d.denunciantes.length) faltan.push("al menos un denunciante");
    if (!d.denunciados.length) faltan.push("al menos un denunciado");
    if (!d.fiscalia && !oc.fiscalia) faltan.push("fiscalía interviniente");

    var sinTel = ["denunciantes", "denunciados"].reduce(function (n, tipo) {
      if (oc[tipo + ".telefono"]) return n;
      return n + d[tipo].filter(function (p) { return !p.telefono; }).length;
    }, 0);

    // Sin defensa designada no se fija audiencia. Se cuenta por denunciado.
    var sinDefensa = oc["denunciados.defensa"] ? 0 : d.denunciados.filter(function (p) { return !p.defensa; }).length;

    return { datos: d, faltan: faltan, sinTel: sinTel, sinDefensa: sinDefensa };
  }

  function avisosPendientes(r, incluirArt92) {
    var html = "";
    if (r.faltan.length) {
      html += '<div class="aviso"><strong>Quedó incompleta</strong>Falta: ' +
        esc(r.faltan.join(" · ")) + ".</div>";
    }
    if (r.sinDefensa) {
      html += '<div class="aviso"><strong>' + r.sinDefensa +
        " denunciado(s) sin defensa designada</strong>Sin defensa no se fija ni se " +
        "solicita audiencia. Es un bloqueante, no una observación.</div>";
    }
    if (r.sinTel) {
      html += '<div class="aviso"><strong>' + r.sinTel +
        " parte(s) sin teléfono</strong>Si la audiencia es virtual, los teléfonos de las partes " +
        "son imprescindibles. El del abogado no reemplaza al de la parte.</div>";
    }
    if (incluirArt92 && !estado.art92ok) {
      html += '<div class="aviso"><strong>Falta el art. 92</strong>' +
        "La ficha se remite junto con el Decreto de Determinación de los Hechos.</div>";
    }
    return html;
  }

  /* ---------------- Word ---------------- */

  document.getElementById("generar").addEventListener("click", function () {
    var r = recolectar();
    var zip = construirFicha(JSZip, r.datos, bytesDeB64(MEMBRETE_B64));
    zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    }).then(function (blob) {
      var nombre = nombreArchivo(r.datos.cuij) + ".docx";
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = nombre; a.click();
      URL.revokeObjectURL(url);
      mostrar('<div class="listo"><strong>Ficha en Word descargada</strong>' + esc(nombre) +
        " con " + r.datos.denunciantes.length + " denunciante(s) y " +
        r.datos.denunciados.length + " denunciado(s).</div>" + avisosPendientes(r, true));
    }).catch(function (err) {
      mostrar('<div class="aviso"><strong>No se pudo generar la ficha</strong>' +
        esc(err.message || err) + "</div>");
    });
  });

  /* ---------------- PDF ---------------- */

  function tablaHTML(filas) {
    return "<table>" + filas.map(function (f) {
      return '<tr><td class="lab">' + esc(f[0]) + "</td><td>" + esc(f[1] || "") + "</td></tr>";
    }).join("") + "</table>";
  }

  function vistaImpresion(d) {
    var oc = d.ocultos || {};
    var ver = function (filas) { return filas.filter(function (f) { return !(f[2] && oc[f[2]]); }); };
    var h = '<img class="mem" src="data:image/png;base64,' + MEMBRETE_B64 + '" alt="">';
    h += '<p class="frase">\u201CCentro de Mediación y Métodos Alternativos de Abordaje y Solución de Conflictos\u201D</p>';
    h += "<h1>PROTOCOLO DE ACTUACIÓN PARA MEDIACIÓN</h1>";
    h += '<p class="intro">Por el presente, y atento al protocolo de actuación previsto en la resolución ' +
      "del CM Nº 65/2020 que habilitó la tramitación de las causas de manera remota, y al MEMO 77-2020 " +
      "que reglamenta el sistema de la virtualidad en las mediaciones.</p>";
    h += '<p class="intro"><strong>La ficha con los datos completos de las partes:</strong></p>';

    h += "<h2>Identificación de la causa</h2>" + tablaHTML(ver([
      ["CUIJ EJE", d.cuij], ["MPF", d.mpf, "mpf"], ["Carátula", d.caratula, "caratula"],
      ["Vencimiento de la IPP", d.vencimiento, "vencimiento"]]));
    h += '<p class="nota">Debe consignarse el CUIJ de EJE. El objeto de autos (DDH) consta en el ' +
      "Decreto de Determinación de los Hechos que se remite adjunto.</p>";

    var bloque = function (t, p, conDefensa) {
      var tipo = conDefensa ? "denunciados" : "denunciantes";
      var filas = [
        ["Nombre y apellido", p.nombre], ["DNI / Pasaporte u otro", p.doc, tipo + ".doc"],
        ["Teléfono de contacto", p.telefono, tipo + ".telefono"], ["Correo electrónico", p.mail, tipo + ".mail"]];
      if (conDefensa) {
        filas.push(["Defensoría / abogado particular", p.defensa, "denunciados.defensa"]);
        filas.push(["Teléfono de contacto", p.defensaTel, "denunciados.defensaTel"]);
        filas.push(["Correo electrónico", p.defensaMail, "denunciados.defensaMail"]);
      }
      return "<h2>" + esc(t) + "</h2>" + tablaHTML(ver(filas));
    };
    d.denunciantes.forEach(function (p, i) { h += bloque("Parte denunciante " + (i + 1), p, false); });
    d.denunciados.forEach(function (p, i) { h += bloque("Parte denunciada " + (i + 1), p, true); });
    h += '<p class="nota">Los teléfonos de contacto de las partes son imprescindibles. El teléfono ' +
      "del abogado no reemplaza al de la parte. Sin defensa designada no se fija audiencia.</p>";

    var asesoria = ver([
      ["Asesoría Tutelar de la causa", d.asesoria, "asesoria"], ["Teléfono de contacto", d.asesoriaTel, "asesoriaTel"]]);
    if (asesoria.length) {
      h += "<h2>Asesoría Tutelar</h2>" + tablaHTML(asesoria);
      h += '<p class="nota">Se completa si hay personas menores de edad y resulta necesaria su intervención.</p>';
    }

    var fiscalia = ver([
      ["Fiscalía interviniente", d.fiscalia, "fiscalia"], ["Sumariante", d.sumariante, "sumariante"],
      ["Teléfono de contacto", d.fiscaliaTel, "fiscaliaTel"], ["Correo electrónico", d.fiscaliaMail, "fiscaliaMail"]]);
    if (fiscalia.length) h += "<h2>Contacto de fiscalía</h2>" + tablaHTML(fiscalia);

    h += '<p class="cierre">Remitir a ' + DESTINO + " o realizar la actuación por el sistema EJE, según corresponda.</p>";
    return h;
  }

  document.getElementById("generarPdf").addEventListener("click", function () {
    var r = recolectar();
    document.getElementById("impresion").innerHTML = vistaImpresion(r.datos);
    mostrar('<div class="listo"><strong>Se abre el diálogo de impresión</strong>' +
      "Elegir <em>Guardar como PDF</em> como destino y nombrar el archivo <strong>" +
      esc(nombreArchivo(r.datos.cuij)) + ".pdf</strong>.</div>" + avisosPendientes(r, true));
    window.setTimeout(function () { window.print(); }, 120);
  });

  /* ---------------- correo ---------------- */

  /* ---------------- armar la carpeta de la causa ---------------- */

  var soportaCarpetas = (typeof window.showDirectoryPicker === "function");

  // J-01-00161743-1/2026-0  ->  { carpeta: "161743-26", anio: "2026" }
  function ubicacion(cuij) {
    var m = String(cuij).match(/(?:[A-Z]-)?\d{2}-0*(\d+)-\d+\/(\d{2})(\d{2})-/i);
    if (!m) return null;
    return { carpeta: m[1] + "-" + m[3], anio: m[2] + m[3] };
  }

  function escribir(dir, nombre, contenido) {
    return dir.getFileHandle(nombre, { create: true }).then(function (fh) {
      return fh.createWritable().then(function (w) {
        return w.write(contenido).then(function () { return w.close(); });
      });
    });
  }

  document.getElementById("carpeta").addEventListener("click", function () {
    var r = recolectar();
    var u = ubicacion(r.datos.cuij);

    if (!u) {
      mostrar('<div class="aviso"><strong>Falta el CUIJ o tiene otro formato</strong>' +
        "De ah\u00ed sale el nombre de la carpeta. Formato esperado: J-01-00161743-1/2026-0.</div>");
      return;
    }

    if (!soportaCarpetas) {
      mostrar('<div class="aviso"><strong>Este navegador no puede crear carpetas</strong>' +
        "Abrir el formulario con Microsoft Edge o Chrome. Mientras tanto, a mano:<br><br>" +
        "1. Entrar a " + esc(CONFIG.rutaCausas) + "\\" + esc(u.anio) + "<br>" +
        "2. Crear la carpeta <strong>" + esc(u.carpeta) + "</strong><br>" +
        "3. Guardar ah\u00ed la ficha y el art. 92</div>");
      return;
    }

    var boton = this;
    boton.disabled = true;
    mostrar('<p class="pie">Eleg\u00ed la carpeta <strong>' + esc(u.anio) + "</strong>\u2026</p>");

    var carpetaAnio, destino, escritos = [];

    window.showDirectoryPicker({ mode: "readwrite" }).then(function (dir) {
      carpetaAnio = dir;
      return dir.getDirectoryHandle(u.carpeta, { create: true });
    }).then(function (sub) {
      destino = sub;
      var zip = construirFicha(JSZip, r.datos, bytesDeB64(MEMBRETE_B64));
      return zip.generateAsync({ type: "blob" });
    }).then(function (blob) {
      escritos.push(u.carpeta + ".docx");
      return escribir(destino, u.carpeta + ".docx", blob);
    }).then(function () {
      if (!estado.art92) return null;
      var nombre = "ART92_" + u.carpeta + ".pdf";
      escritos.push(nombre);
      return escribir(destino, nombre, estado.art92);
    }).then(function () {
      var html = '<div class="listo"><strong>Carpeta armada</strong>' +
        esc(carpetaAnio.name) + " \\ <strong>" + esc(u.carpeta) + "</strong><br>" +
        escritos.map(function (n) { return "\u00b7 " + esc(n); }).join("<br>") + "</div>";
      if (!estado.art92) {
        html += '<div class="aviso"><strong>Sin art. 92</strong>' +
          "La carpeta qued\u00f3 creada con la ficha, pero falta el Decreto de " +
          "Determinaci\u00f3n de los Hechos.</div>";
      }
      mostrar(html + avisosPendientes(r, false));
    }).catch(function (err) {
      if (err && err.name === "AbortError") { mostrar(""); return; }
      mostrar('<div class="aviso"><strong>No se pudo escribir en la carpeta</strong>' +
        esc(err.message || err) + "<br>Verific\u00e1 que la unidad de red est\u00e9 conectada " +
        "y que tengas permiso de escritura.</div>");
    }).then(function () {
      boton.disabled = false;
    });
  });

  document.getElementById("limpiar").addEventListener("click", function () {
    if (!window.confirm("¿Vaciar todo el formulario? Se pierde lo cargado.")) return;
    Array.prototype.forEach.call(document.querySelectorAll("input, select, textarea"), function (el) {
      if (el.type !== "file") el.value = ""; else el.value = "";
    });
    estado = { denunciantes: [], denunciados: [], art92: null, art92ok: false };
    document.body.removeAttribute("data-ocultos");
    pintarPartes("denunciantes"); pintarPartes("denunciados");
    aplicarOcultos();
    document.getElementById("estadoArt92").innerHTML = "";
    mostrar("");
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-agregar]"), function (b) {
    b.addEventListener("click", function () {
      estado[b.dataset.agregar].push(nuevaParte(b.dataset.agregar));
      pintarPartes(b.dataset.agregar);
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-pegar]"), function (b) {
    b.addEventListener("click", function () { pegarListado(b.dataset.pegar); });
  });

  estado.denunciantes.push(nuevaParte("denunciantes"));
  estado.denunciados.push(nuevaParte("denunciados"));
  pintarPartes("denunciantes");
  pintarPartes("denunciados");

  /* ---------------- constructor de la ficha ---------------- */
})();
