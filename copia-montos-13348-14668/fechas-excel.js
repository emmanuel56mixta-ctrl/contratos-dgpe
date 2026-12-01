/* Lectura de fechas reales de Excel y texto en formato mexicano. Solo esta copia. */
(function instalarFechasExcel() {
  function fechaLocal(y,m,d) {
    if (![y,m,d].every(Number.isInteger) || y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) throw new Error("Fecha inválida");
    const f = new Date(y,m-1,d);
    if (f.getFullYear() !== y || f.getMonth() !== m-1 || f.getDate() !== d) throw new Error("Fecha inexistente en el calendario");
    return f;
  }
  function leerFecha(valor, date1904 = false) {
    if (valor instanceof Date) return fechaLocal(valor.getFullYear(),valor.getMonth()+1,valor.getDate());
    if (typeof valor === "number") {
      if (!Number.isFinite(valor) || valor < 0) throw new Error("Fecha de Excel inválida");
      const p = XLSX.SSF.parse_date_code(valor, {date1904});
      if (!p) throw new Error("Fecha de Excel inválida");
      return fechaLocal(p.y,p.m,p.d);
    }
    const s = String(valor ?? "").trim();
    let a = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (a) return fechaLocal(+a[1],+a[2],+a[3]);
    a = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2}|\d{4})$/);
    if (a) return fechaLocal(a[3].length===2 ? 2000 + +a[3] : +a[3],+a[2],+a[1]);
    throw new Error("Fecha inválida; usa DD/MM/AAAA, DD/MM/AA o AAAA-MM-DD");
  }
  function iso(f) {
    return [f.getFullYear(),String(f.getMonth()+1).padStart(2,"0"),String(f.getDate()).padStart(2,"0")].join("-");
  }
  parsearFecha = valor => leerFecha(valor);
  parsearExcel = async function(file) {
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), {type:"array",cellDates:false,raw:true});
    const ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) throw new Error("El archivo no contiene hojas");
    const raw = XLSX.utils.sheet_to_json(ws,{header:1,raw:true,blankrows:true});
    const display = XLSX.utils.sheet_to_json(ws,{header:1,raw:false,blankrows:true});
    const date1904 = !!wb.Workbook?.WBProps?.date1904;
    const encabezado = detectarHeaders(raw);
    return raw.map((r,i) => {
      if (i <= encabezado) return r;
      const fila = (display[i] || r).slice();
      for (let c=2;c<=4;c++) {
        const v = r[c];
        if (v === undefined || v === null || v === "") {fila[c]=v;continue;}
        try { fila[c] = iso(leerFecha(v,date1904)); }
        catch { fila[c] = String(v); }
      }
      return fila;
    });
  };
  function validar(fila) {
    const fechas={};
    for (const [campo,etiqueta] of [["fechaInicio","Inicio"],["fechaFin","Fin"],["fechaFirma","Firma"]]) {
      try {fechas[campo]=leerFecha(fila[campo]);}
      catch(e) {throw new Error(etiqueta + ": " + e.message);}
    }
    if (fechas.fechaFin < fechas.fechaInicio) throw new Error("La fecha final es anterior a la inicial");
    return fechas;
  }
  const previewOriginal=renderizarPreview;
  renderizarPreview=function(filas) {
    previewOriginal(filas);
    if (!filas.length) return;
    const rows=document.getElementById("preview-tbody").rows;
    let correctos=0;
    filas.forEach((fila,i)=>{
      if (!PRESTADORES_POR_NOMBRE[normalizarNombre(fila.nombre)]) return;
      const tr=rows[i];
      try {validar(fila);correctos++;}
      catch(e) {
        tr.classList.add("fila-error");
        const status=tr.cells[0].querySelector("span");
        if(status){status.className="status-error";status.textContent="✕";}
        tr.cells[3].textContent=e.message;
        tr.cells[4].textContent="—";
        try {tr.cells[5].textContent=formatearFechaCorta(leerFecha(fila.fechaFirma));}
        catch {tr.cells[5].textContent="Fecha inválida";}
      }
    });
    document.getElementById("preview-contador").textContent=correctos+" de "+filas.length;
    document.getElementById("btn-generar").disabled=correctos===0;
  };
  const generarOriginal=generarContratoIndividual;
  generarContratoIndividual=async function(persona,datos) {
    const fechas=validar(datos);
    return generarOriginal(persona,{...datos,...fechas});
  };
})();
