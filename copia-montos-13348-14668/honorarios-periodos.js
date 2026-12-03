/* Cláusula tercera, inciso A: periodos de pago por mes completo o quincena.
   Exclusiva de la copia. No altera las tarifas mensuales ni las tasas de ISR. */
(function () {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const X = 'http://www.w3.org/XML/1998/namespace';
  const previo = generarContratoIndividual;
  const previewPrevio = renderizarPreview;
  const textos = p => Array.from(p.getElementsByTagNameNS(W,'t'));
  const texto = p => textos(p).map(t => t.textContent).join('');
  const limpio = s => s.replace(/\s+/g,' ').trim();
  const fecha = (y,m,d) => new Date(y,m,d);
  const ultimoDia = (y,m) => fecha(y,m+1,0).getDate();
  function planificar(persona,datos) {
    const inicio=parsearFecha(datos.fechaInicio), fin=parsearFecha(datos.fechaFin);
    if (!Number.isFinite(+inicio) || !Number.isFinite(+fin) || fin<inicio) throw new Error('Vigencia inválida');
    const mensual=Math.round(persona.montoMensual*100), tasa=Math.round(persona.isrPct*100);
    if (!Number.isSafeInteger(mensual) || mensual<=0 || !Number.isInteger(tasa) || tasa<0 || tasa>10000) throw new Error('Monto o tasa de ISR inválidos');
    const periodos=[];
    let total=0, quincenas=0;
    for(let y=inicio.getFullYear(),m=inicio.getMonth(); y<fin.getFullYear() || (y===fin.getFullYear() && m<=fin.getMonth());) {
      const ultimo=ultimoDia(y,m);
      const d1=y===inicio.getFullYear()&&m===inicio.getMonth()?inicio.getDate():1;
      const d2=y===fin.getFullYear()&&m===fin.getMonth()?fin.getDate():ultimo;
      const completo=d1===1&&d2===ultimo;
      if (!completo && !((d1===1&&d2===15)||(d1===16&&d2===ultimo))) throw new Error('Vigencia fuera de quincena autorizada: '+d1+'–'+d2+' de '+MESES_ES[m+1]+' de '+y+'. Usa mes completo, 1–15 o 16–fin de mes.');
      const base=completo?mensual:Math.round(mensual/2);
      const iva=Math.floor((base*1600+5000)/10000), isr=Math.floor((base*tasa+5000)/10000);
      const p={inicio:fecha(y,m,d1),fin:fecha(y,m,d2),completo,base,iva,isr,neto:base+iva-isr,cantidad:1};
      total+=base;quincenas+=completo?2:1;
      const anterior=periodos[periodos.length-1];
      if(completo&&anterior&&anterior.completo){anterior.fin=p.fin;anterior.cantidad++;}
      else periodos.push(p);
      if(++m===12){m=0;y++;}
    }
    return {periodos,total,meses:quincenas/2,tasa:persona.isrPct};
  }
  function moneda(centavos,mayuscula=false){
    const entero=Math.floor(centavos/100);
    let letras=numeroALetras(entero).replace(/\bveintiuno(?= mil\b| millones\b|$)/g,'veintiún').replace(/\buno(?= mil\b| millones\b|$)/g,'un');
    if(mayuscula)letras=letras.charAt(0).toUpperCase()+letras.slice(1);
    return formatearMonto(centavos/100)+' ('+letras+' pesos '+String(centavos%100).padStart(2,'0')+'/100 M.N.)';
  }
  function periodoTexto(p){
    if(p.completo) return (p.cantidad===1?'para el mes de ':'para los meses de ')+construirMesPago(p.inicio,p.fin);
    const a=p.inicio.getDate(),b=p.fin.getDate(),y=p.inicio.getFullYear();
    return 'para el periodo comprendido del '+a+' '+DIAS_LETRA_CARDINAL[a]+' al '+b+' '+DIAS_LETRA_CARDINAL[b]+' de '+MESES_ES[p.inicio.getMonth()+1]+' de '+y+' '+numeroALetras(y);
  }
  function redactar(plan){
    const tasa=String(plan.tasa)+' %';
    const partes=[[moneda(plan.total,true),false],[' más el Impuesto al Valor agregado (IVA) menos retención del ',false],[tasa,true],[' del Impuesto Sobre la Renta (ISR) correspondiente al Régimen que tributa ',false],['“EL PRESTADOR DE SERVICIOS”',true],[', contraprestación que será pagada a razón de ',false]];
    plan.periodos.forEach((p,i)=>{
      if(i>0)partes.push([i===plan.periodos.length-1?'; y a razón de ':'; a razón de ',false]);
      partes.push([moneda(p.base),false],[' más IVA por la cantidad de '+moneda(p.iva)+' menos la retención del ',false],[tasa,true],[' de ISR por la cantidad de '+moneda(p.isr)+', dando un neto a pagar de ',false],[moneda(p.neto),true],[' '+periodoTexto(p),true]);
    });
    partes.push(['.',false]);
    return partes;
  }
  function actualizarHonorarios(xml,plan){
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw new Error('XML inválido en honorarios');
    const hits=Array.from(doc.getElementsByTagNameNS(W,'p')).filter(p=>limpio(texto(p)).startsWith('MONTO DEL CONTRATO.')&&/neto a pagar/i.test(texto(p)));
    if(hits.length!==1)throw new Error('No se localizó un único inciso A de honorarios');
    const p=hits[0], original=texto(p), marca='es la cantidad de ', inicio=original.indexOf(marca);
    if(inicio<0||original.indexOf(marca,inicio+marca.length)>=0)throw new Error('No se localizó el inicio de los importes');
    const corte=inicio+marca.length, prefijo=original.slice(0,corte);
    const runs=Array.from(p.children).filter(r=>r.namespaceURI===W&&r.localName==='r');
    const normal=runs.find(r=>texto(r).includes('convienen que'));
    const negrita=runs.find(r=>texto(r).includes('MONTO DEL CONTRATO'));
    if(!normal||!negrita||runs.map(texto).join('')!==original)throw new Error('Formato inesperado del inciso A de honorarios');
    const estilo=r=>Array.from(r.children).find(n=>n.namespaceURI===W&&n.localName==='rPr');
    const estiloNormal=estilo(normal)?.cloneNode(true), estiloNegrita=estilo(negrita)?.cloneNode(true);
    let pos=0;
    for(const r of runs){
      const s=texto(r), end=pos+s.length;
      if(pos>=corte)r.remove();
      else if(end>corte){
        let restante=corte-pos;
        for(const t of textos(r)){
          const n=t.textContent.length;
          t.textContent=t.textContent.slice(0,Math.max(0,restante));
          t.setAttributeNS(X,'xml:space','preserve');restante-=n;
        }
      }
      pos=end;
    }
    if(texto(p)!==prefijo)throw new Error('No se pudo preservar el encabezado del inciso A');
    const partes=redactar(plan);
    for(const [s,bold] of partes){
      const r=doc.createElementNS(W,'w:r'), pr=bold?estiloNegrita:estiloNormal;
      if(pr)r.appendChild(pr.cloneNode(true));
      const t=doc.createElementNS(W,'w:t');t.setAttributeNS(X,'xml:space','preserve');t.textContent=s;r.appendChild(t);p.appendChild(r);
    }
    if(texto(p)!==prefijo+partes.map(x=>x[0]).join(''))throw new Error('No se pudo verificar la redacción de honorarios');
    return new XMLSerializer().serializeToString(doc);
  }
  generarContratoIndividual=async function(persona,datos){
    const plan=planificar(persona,datos);
    const resultado=await previo(persona,datos);
    const zip=await JSZip.loadAsync(await resultado.blob.arrayBuffer());
    const ruta='word/document.xml',archivo=zip.file(ruta);
    if(!archivo)throw new Error('El contrato no contiene el documento principal');
    zip.file(ruta,actualizarHonorarios(await archivo.async('string'),plan));
    resultado.blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});
    resultado.numMeses=plan.meses;
    return resultado;
  };
  renderizarPreview=function(filas){
    previewPrevio(filas);
    if(!filas.length)return;
    const rows=document.getElementById('preview-tbody').rows;
    let correctos=0;
    filas.forEach((fila,i)=>{
      const persona=PRESTADORES_POR_NOMBRE[normalizarNombre(fila.nombre)],tr=rows[i];
      if(!persona||!tr||tr.classList.contains('fila-error'))return;
      try{
        const plan=planificar(persona,fila);
        tr.cells[4].textContent=plan.meses+' '+(plan.meses===1?'mes':'meses');
        tr.cells[4].title='Total base: '+formatearMonto(plan.total/100);
        correctos++;
      }catch(e){
        tr.classList.add('fila-error');
        const status=tr.cells[0].querySelector('span');
        if(status){status.className='status-error';status.textContent='✕';}
        tr.cells[3].textContent=e.message;tr.cells[4].textContent='—';
      }
    });
    document.getElementById('preview-contador').textContent=correctos+' de '+filas.length;
    document.getElementById('btn-generar').disabled=correctos===0;
  };
})();
