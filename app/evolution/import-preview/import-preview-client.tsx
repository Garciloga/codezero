'use client';

import {useRef,useState} from 'react';
import {parseStaffImportCsv,MAX_STAFF_CSV_ROWS} from '../../../lib/future-modules/staff-import-csv';
import own from './import-preview.module.css';
type Issue={index:number;column:string;code:string};
type Preview={
  valid:boolean;rowCount:number;acceptedCount?:number;errors?:Issue[];
  fingerprint?:string;expiresAt?:string;batchId?:string;
  writeEnabled:false;
};
const explanations:Record<string,string>={
 MISSING:'Campo obligatorio vacío',
 INVALID:'Formato no válido',
 DUPLICATE:'Dato duplicado',
 FORMULA_RISK:'Posible fórmula de hoja de cálculo',
};
const parseErrors:Record<string,string>={
 FILE_TOO_LARGE:'Archivo demasiado grande (máximo 48 KB).',
 INVALID_CSV:'El archivo contiene comillas, saltos de línea o caracteres no válidos.',
 INVALID_HEADER:'Encabezados incorrectos o repetidos.',
 INVALID_ROW:'Una fila no contiene exactamente cuatro columnas.',
 TOO_MANY_ROWS:'Se permiten máximo 100 filas por revisión.',
 NO_ROWS:'El archivo no contiene registros.',
};
export default function ImportPreviewClient({organizationId}:{organizationId:string}){
  const input=useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Preview|null>(null);
  const [message,setMessage]=useState<string|null>(null);
  const [fileName,setFileName]=useState<string|null>(null);
  async function review(){
    const file=input.current?.files?.[0];
    setResult(null);setMessage(null);
    if(!file){setMessage('Selecciona un CSV para revisar.');return;}
    if(!file.name.toLowerCase().endsWith('.csv')||file.size>48000||file.size===0){
      setMessage('Selecciona un archivo .csv UTF-8 de hasta 48 KB.');return;
    }
    setBusy(true);
    try{
      const text=await file.text();
      const parsed=parseStaffImportCsv(text);
      if(!parsed.ok){setMessage((parseErrors[parsed.reason]??'CSV no válido')+' Línea '+parsed.line+'.');return;}
      if(parsed.rows.length>MAX_STAFF_CSV_ROWS){setMessage('Se permiten como máximo 100 filas.');return;}
      const response=await fetch('/api/evolution/import-preview',{
        method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({organizationId,rows:parsed.rows}),
      });
      if(!response.ok){setMessage(response.status===403?'No tienes permiso para revisar este archivo.':
        response.status===429?'Se alcanzó el límite de solicitudes; inténtalo más tarde.':
        response.status===404?'La previsualización no está disponible para esta organización.':
        'No fue posible validar el lote. Ninguna información fue guardada.');return;}
      const data:unknown=await response.json();
      if(!data||typeof data!=='object'||Array.isArray(data)){
        setMessage('Respuesta de validación no reconocida.');return;
      }
      const value=data as Record<string,unknown>;
      if(typeof value.valid!=='boolean'||value.writeEnabled!==false||
         !Number.isSafeInteger(value.rowCount)||typeof value.rowCount!=='number'||
         value.rowCount!==parsed.rows.length){setMessage('Respuesta de validación incompleta.');return;}
      if(value.valid){
        if(typeof value.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(value.fingerprint)||
           typeof value.expiresAt!=='string'){
          setMessage('No se pudo verificar la huella de la revisión.');return;
        }
        setResult({valid:true,rowCount:value.rowCount,fingerprint:value.fingerprint,
          expiresAt:value.expiresAt,writeEnabled:false});
      }else{
        if(!Array.isArray(value.errors)||typeof value.acceptedCount!=='number'||
           value.errors.length>400){
          setMessage('La lista de errores no se pudo validar.');return;
        }
        const issues:Issue[]=[];
        for(const issue of value.errors){
          if(!issue||typeof issue!=='object'||Array.isArray(issue))continue;
          const row=issue as Record<string,unknown>;
          if(typeof row.index!=='number'||!Number.isSafeInteger(row.index)||
             row.index<0||row.index>=parsed.rows.length||
             typeof row.column!=='string'||typeof row.code!=='string'||
             !['externalEmployeeId','email','teamCode','positionKey'].includes(row.column)||
             !Object.hasOwn(explanations,row.code))continue;
          issues.push({index:row.index,column:row.column,code:row.code});
        }
        setResult({valid:false,rowCount:value.rowCount,
          acceptedCount:value.acceptedCount,errors:issues,writeEnabled:false});
      }
    }catch{
      setMessage('No se pudo procesar el archivo. Comprueba que esté en UTF-8 y vuelve a intentarlo.');
    }finally{
      // File bytes and employee rows are not persisted in state or browser storage.
      setBusy(false);
    }
  }
  function clear(){
    if(input.current)input.current.value='';
    setFileName(null);setMessage(null);setResult(null);
  }
  return <div className={own.preview}>
    <div className={own.fileBox}>
      <label className={own.fileLabel} htmlFor="evolution-staff-file">Seleccionar CSV</label>
      <input id="evolution-staff-file" ref={input} type="file" accept=".csv,text/csv"
        disabled={busy} aria-describedby="evolution-file-help"
        onChange={event=>{setResult(null);setMessage(null);
          setFileName(event.currentTarget.files?.[0]?.name??null);}}/>
      <p id="evolution-file-help" className={own.help}>CSV UTF-8 · Máximo 48 KB · 100 filas · Sin registros guardados.</p>
      {fileName&&<p className={own.selected}>Archivo seleccionado: {fileName}</p>}
    </div>
    <div className={own.actions}>
      <button className={own.primary} type="button" disabled={busy}
        onClick={()=>{void review();}}>{busy?'Comprobando…':'Validar sin guardar'}</button>
      <button className={own.secondary} type="button" disabled={busy} onClick={clear}>Limpiar</button>
    </div>
    {message&&<p role="alert" className={own.error}>{message}</p>}
    {result&&<section className={own.report} aria-label="Resultado de validación" aria-live="polite">
      <div className={own.reportHeader}>
        <h3>{result.valid?'Archivo validado':'Se detectaron problemas'}</h3>
        <span className={own.state} data-valid={result.valid}>{result.valid?'Sin errores':'Requiere corrección'}</span>
      </div>
      <div className={own.statistics}>
        <div><span>Filas analizadas</span><strong>{result.rowCount}</strong></div>
        <div><span>Sin errores</span><strong>{result.valid?result.rowCount:(result.acceptedCount??0)}</strong></div>
        <div><span>Altas realizadas</span><strong>0</strong></div>
      </div>
      {!result.valid&&<div className={own.issues}>
        <h4>Errores por fila</h4>
        <div className={own.tableScroll} tabIndex={0} role="region" aria-label="Tabla de errores de importación">
          <table><thead><tr><th scope="col">Fila CSV</th><th scope="col">Columna</th><th scope="col">Descripción</th></tr></thead>
          <tbody>{(result.errors??[]).map((error,i)=><tr key={i}>
            <td>{error.index+2}</td><td>{error.column}</td>
            <td>{explanations[error.code]??'Dato inválido'}</td>
          </tr>)}</tbody></table>
        </div>
      </div>}
      {result.valid&&<p className={own.fingerprint}>Huella de revisión: <code>{result.fingerprint?.slice(0,16)}…</code>. Es temporal y no autoriza importaciones.</p>}
      <p className={own.disclaimer}>No se ha guardado una aprobación, enviado invitaciones ni modificado usuarios. La ejecución transaccional permanecerá deshabilitada hasta su certificación.</p>
    </section>}
  </div>;
}
