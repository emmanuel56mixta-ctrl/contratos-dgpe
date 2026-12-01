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

/* Plantilla con fechas como texto para impedir conversiones automáticas de Excel. */
(function instalarPlantillaTexto(){
  // El formato de texto (numFmtId 49) se asigna a las columnas completas
  // y a cada celda vacía de captura, para evitar conversiones regionales.
  const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg="http://schemas.openxmlformats.org/package/2006/relationships";
  const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  function construirPlantilla(zip, prestadores){
    const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    const celda=(ref,s)=>`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
    const headers=["Nombre completo","Número DGPE","Fecha inicio","Fecha fin","Fecha firma"];
    const fila1='<row r="1">'+headers.map((s,i)=>celda(String.fromCharCode(65+i)+"1",s)).join("")+'</row>';
    const filas=prestadores.map((p,i)=>{
      const n=i+2;
      return `<row r="${n}">${celda("A"+n,p.nombre)}<c r="B${n}"/><c r="C${n}" s="1"/><c r="D${n}" s="1"/><c r="E${n}" s="1"/></row>`;
    }).join("");
    const parts={
      "[Content_Types].xml":`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      "_rels/.rels":`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml":`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Generar" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels":`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml":`<styleSheet xmlns="${ns}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      "xl/worksheets/sheet1.xml":`<worksheet xmlns="${ns}"><dimension ref="A1:E${prestadores.length+1}"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="18" customWidth="1"/><col min="3" max="5" width="17" style="1" customWidth="1"/></cols><sheetData>${fila1}${filas}</sheetData></worksheet>`
    };
    for(const [name,xml] of Object.entries(parts)) zip.file(name,decl+xml);
    return zip;
  }
  descargarPlantillaExcel=async function(){
    try {
      const zip=construirPlantilla(new JSZip(),PRESTADORES);
      const blob=await zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",compression:"DEFLATE"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      a.href=url;a.download="PLANTILLA_GENERAR_FECHAS.xlsx";
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch(e) {
      alert("No se pudo descargar la plantilla: "+e.message);
    }
  };
})();
