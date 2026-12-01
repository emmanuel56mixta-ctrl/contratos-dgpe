/* Actualización contractual conforme a los contratos DGPE 946 y 953/2026.
   Exclusiva de esta copia. No modifica datos personales ni cálculos. */
(function () {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const X = 'http://www.w3.org/XML/1998/namespace';
  const nuevo = 'Para efectos del presente contrato, la ejecución de los servicios por parte de “EL PRESTADOR DE SERVICIOS” podrá comprender la totalidad o sólo una parte de los señalados en la presente cláusula, conforme a las necesidades, prioridades y objetivos que establezca la Dirección de Alfabetización Digital para el logro de sus fines institucionales.';
  const previo = generarContratoIndividual;
  const nodos = p => Array.from(p.getElementsByTagNameNS(W, 't'));
  const texto = p => nodos(p).map(t => t.textContent).join('');
  const limpio = s => s.replace(/\s+/g, ' ').trim();
  function unico(ps, pred, etiqueta) {
    const hits = ps.filter(pred);
    if (hits.length !== 1) throw new Error('No se pudo validar: ' + etiqueta + ' (' + hits.length + ')');
    return hits[0];
  }
  function sustituir(p, anterior, siguiente) {
    const ts = nodos(p), s = texto(p), inicio = s.indexOf(anterior);
    if (inicio < 0 || s.indexOf(anterior, inicio + anterior.length) >= 0) throw new Error('Texto contractual no localizado de forma única: ' + anterior);
    const fin = inicio + anterior.length;
    let pos = 0, insertado = false;
    for (const t of ts) {
      const a = t.textContent, end = pos + a.length;
      if (pos < fin && end > inicio) {
        const antes = a.slice(0, Math.max(0, inicio - pos));
        const despues = a.slice(Math.min(a.length, fin - pos));
        t.textContent = antes + (insertado ? '' : siguiente) + despues;
        t.setAttributeNS(X, 'xml:space', 'preserve');
        insertado = true;
      }
      pos = end;
    }
  }
  function parrafoComo(doc, modelo, partes) {
    const p = doc.createElementNS(W, 'w:p');
    const pr = Array.from(modelo.children).find(e => e.localName === 'pPr');
    if (pr) p.appendChild(pr.cloneNode(true));
    for (const [s, modeloRun] of partes) {
      const r = doc.createElementNS(W, 'w:r');
      const rpr = Array.from(modeloRun.children).find(e => e.localName === 'rPr');
      if (rpr) r.appendChild(rpr.cloneNode(true));
      const t = doc.createElementNS(W, 'w:t');
      t.setAttributeNS(X, 'xml:space', 'preserve'); t.textContent = s;
      r.appendChild(t); p.appendChild(r);
    }
    return p;
  }
  function actualizarXML(xml, persona, meses) {
    if (!Number.isInteger(meses) || meses < 1) throw new Error('Vigencia inválida');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('XML de Word inválido');
    const ps = () => Array.from(doc.getElementsByTagNameNS(W, 'p'));
    const a = unico(ps(), p => texto(p).includes('se obliga a realizar sus servicios profesionales acatando la normatividad correspondiente'), 'cláusula primera');
    const lista = ps();
    const obj = unico(lista, p => limpio(texto(p)).startsWith('PRIMERA. - DEL OBJETO DEL CONTRATO.'), 'objeto del contrato');
    const vig = unico(lista, p => limpio(texto(p)).startsWith('SEGUNDA. - DE LA VIGENCIA.'), 'vigencia');
    if (!(lista.indexOf(obj) < lista.indexOf(a) && lista.indexOf(a) < lista.indexOf(vig))) throw new Error('Orden inesperado de cláusulas');
    const existentes = lista.filter(p => limpio(texto(p)) === nuevo);
    if (!existentes.length) {
      const rs = Array.from(a.getElementsByTagNameNS(W, 'r'));
      if (rs.length < 2) throw new Error('Formato inesperado de cláusula primera');
      const marca = '“EL PRESTADOR DE SERVICIOS”';
      const [antes, despues] = nuevo.split(marca);
      a.parentNode.insertBefore(parrafoComo(doc, a, [[antes,rs[1]],[marca,rs[0]],[despues,rs[1]]]), a);
      const vacio = doc.createElementNS(W, 'w:p');
      a.parentNode.insertBefore(vacio, a);
    } else if (existentes.length !== 1 || lista.indexOf(existentes[0]) >= lista.indexOf(a) || lista.indexOf(existentes[0]) <= lista.indexOf(obj)) throw new Error('Párrafo nuevo duplicado o fuera de lugar');
    const honor = unico(ps(), p => texto(p).includes('MONTO DEL CONTRATO.') && texto(p).includes('Neto a pagar'), 'honorarios');
    const singular = 'para el mes de', plural = 'para los meses de';
    const esperado = meses === 1 ? singular : plural;
    const otro = meses === 1 ? plural : singular;
    if (texto(honor).includes(otro)) sustituir(honor, otro, esperado);
    if (!texto(honor).includes(esperado)) throw new Error('No se pudo validar el periodo de pago');
    const dom = unico(ps(), p => limpio(texto(p)).startsWith('II.3') && texto(p).includes('domicilio físico'), 'declaración II.3');
    if (persona.programa === 'DMD') {
      if (texto(dom).includes('domicilio físico el ubicado en el número ')) sustituir(dom, 'domicilio físico el ubicado en el número ', 'domicilio físico el ubicado en ');
      const cargo = ps().filter(p => limpio(texto(p)) === 'DIRECTOR DE ALFABETIZACIÓN DIGITAL');
      if (cargo.length === 1) {
        const p = cargo[0], r = p.getElementsByTagNameNS(W,'r')[0];
        const linea = parrafoComo(doc, p, [['DIRECCIÓN DE ALFABETIZACIÓN DIGITAL',r]]);
        sustituir(p, 'DIRECTOR DE ALFABETIZACIÓN DIGITAL', 'ENCARGADO DEL DESPACHO DE LA');
        p.parentNode.insertBefore(linea, p.nextSibling);
      } else if (cargo.length || !ps().some(p => limpio(texto(p)) === 'ENCARGADO DEL DESPACHO DE LA')) throw new Error('Cargo de testigo no localizado');
    } else if (persona.programa === 'Robotica') {
      if (texto(dom).includes('domicilio físico y fiscal')) sustituir(dom, 'domicilio físico y fiscal', 'domicilio físico');
      if (texto(dom).includes('domicilio Fiscal el ubicado en la calle')) sustituir(dom, 'domicilio Fiscal el ubicado en la calle', 'domicilio fiscal el ubicado en');
      const inicio = unico(ps(), p => texto(p).startsWith('En la ciudad de Zapopan, Jalisco'), 'comparecencia');
      if (texto(inicio).includes('al al día')) sustituir(inicio, 'al al día', 'al día');
    } else throw new Error('Programa no reconocido');
    const nombre = limpio(persona.nombre.toUpperCase());
    unico(ps(), p => limpio(texto(p)) === 'C. ' + nombre, 'nombre en firma');
    unico(ps(), p => limpio(texto(p)).startsWith('HOJA DE FIRMAS') && limpio(texto(p)).endsWith('EL PRESTADOR DE SERVICIOS ' + nombre + '.'), 'nombre en hoja de firmas');
    unico(ps(), p => limpio(texto(p)) === nuevo, 'párrafo contractual nuevo');
    return new XMLSerializer().serializeToString(doc);
  }
  generarContratoIndividual = async function(persona, datos) {
    const resultado = await previo(persona, datos);
    const zip = await JSZip.loadAsync(await resultado.blob.arrayBuffer());
    const ruta = 'word/document.xml';
    const archivo = zip.file(ruta);
    if (!archivo) throw new Error('El contrato no contiene el documento principal');
    zip.file(ruta, actualizarXML(await archivo.async('string'), persona, resultado.numMeses));
    resultado.blob = await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});
    return resultado;
  };
})();
