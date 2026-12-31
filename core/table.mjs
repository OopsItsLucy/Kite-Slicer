// Spreadsheet-friendly UTF-8 CSV with quoted line breaks and literal text cells.
export function csv(rows){
 const field=value=>{
  if(typeof value==='number')return Number.isFinite(value)?String(value).replace('.',','):''
  let s=String(value??'')
  if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
 }
 return '\uFEFF'+rows.map(row=>row.map(field).join(';')).join('\r\n')+'\r\n'
}
export function readCSV(text,{max=10000}={}){
 text=String(text).replace(/^\uFEFF/,'').replaceAll('\r\n','\n').replaceAll('\r','\n')
 if(text.length>20*1024**2)throw Error('CSV-Datei ist größer als 20 MB.')
 const head=text.split('\n',1)[0].replace(/"([^"]|"")*"/g,'')
 const sep=[';',',','\t'].sort((a,b)=>head.split(b).length-head.split(a).length)[0]
 const rows=[]
 let quoted=false,row=[],cell=''
 for(let i=0;i<text.length;i++){
  const c=text[i]
  if(c==='"'&&(quoted||!cell)){
   if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted
  }else if(!quoted&&(c===sep||c==='\n')){
   row.push(cell);cell=''
   if(row.length>300)throw Error('Zu viele Spalten.')
   if(c==='\n'){
    if(row.some(c=>c.trim()))rows.push(row)
    row=[]
    if(rows.length>max+1)throw Error('Für den Import bis zu '+max+' Zeilen auf einmal wählen.')
   }
  }else cell+=c
 }
 if(quoted)throw Error('Unvollständige CSV-Zeile.')
 if(row.length||cell){
  if(row.length>=300)throw Error('Zu viele Spalten.')
  if(rows.length>max)throw Error('Für den Import bis zu '+max+' Zeilen auf einmal wählen.')
  rows.push([...row,cell])
 }
 if(!rows[0]||rows.length<2)throw Error('Spaltennamen und mindestens eine Zeile erforderlich.')
 return rows
}
export const spoolColumns={
 name:'Name',brand:'Hersteller',type:'Material',color:'Farbe',total:'Nenngewicht_g',remaining:'Rest_g',tare:'Leergewicht_g',
 diameter:'Durchmesser_mm',density:'Dichte_g_cm3',price:'Preis_kg',threshold:'Warnung_g',location:'Ort',code:'Code',lot:'Charge',bought:'Gekauft',opened:'Geöffnet',dried:'Getrocknet',notes:'Notizen',profile:'Materialprofil'
}
export const spoolCSV=spools=>csv([Object.values(spoolColumns),...spools.map(s=>Object.keys(spoolColumns).map(k=>s[k]))])
export function spoolTable(text){
 const [head,...rows]=readCSV(text,{max:2000})
 const strip=s=>String(s).toLowerCase().replace(/[^a-z0-9äöü]/g,'')
 const aliases={material:'type',filament:'type',materialtype:'type',vendor:'brand',manufacturer:'brand',colorhex:'color',colour:'color',farbehex:'color',weight:'total',weightg:'total',initialweight:'total',nominalweight:'total',totalg:'total',remainingg:'remaining',remainingweight:'remaining',restgewicht:'remaining',rest:'remaining',tareweight:'tare',spoolweight:'tare',durchmesser:'diameter',diametermm:'diameter',dichte:'density',pricekg:'price',preis:'price',remark:'notes',barcode:'code'}
 for(let [k,label] of Object.entries(spoolColumns)){
  aliases[strip(label)]=k;aliases[strip(k)]=k
 }
 const keys=head.map(label=>aliases[strip(label)])
 for(let k of ['name','type','remaining'])if(!keys.includes(k))throw Error('CSV-Spalte „'+spoolColumns[k]+'“ fehlt.')
 return rows.map(row=>{
  const record=Object.fromEntries(keys.flatMap((k,i)=>!k||!row[i]?.trim()?[]:[[k,row[i].trim().replace(/^'(?=\s*[=+@-])/,'')]]))
  for(let k of ['total','remaining','tare','diameter','density','price','threshold'])if(record[k]!=null)record[k]=Number(record[k].replace(',','.'))
  if(record.color&&/^[\da-f]{6}$/i.test(record.color))record.color='#'+record.color
  return record
 })
}
