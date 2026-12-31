'use strict'
// Retain native project metadata, references and object IDs. The G-code in a
// packet must be the same program that was analysed in the main window.
const {unzipSync,zipSync,strToU8,strFromU8}=require('../lib/fflate.js')
const {createHash}=require('node:crypto')
const {validPreview}=require('./thumbnail.mjs')
const safe=s=>String(s||'').replace(/[<>"&\x00-\x1f]/g,'').slice(0,100)
const thumbnailRel='http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail'
function attachProjectPictures(files,images,current=0){
 const available=new Set(),links=[]
 for(let [i,picture] of images.entries()){
  if(!validPreview(picture?.cover,512,512)||!validPreview(picture?.small,128,128))continue
  const n=i+1
  available.add(n)
  for(let [suffix,bytes] of [['',picture.cover],['_small',picture.small]]){
   const path='Metadata/plate_'+n+suffix+'.png'
   files[path]=bytes
   links.push('<Relationship Target="/'+path+'" Id="plate-'+n+suffix+'" Type="'+thumbnailRel+'"/>')
  }
 }
 if(!available.size)return
 const cover=available.has(current+1)?current+1:[...available][0]
 const config='Metadata/model_settings.config'
 let plate=0
 files[config]=strToU8(strFromU8(files[config]).replace(/<plate>/g,()=>available.has(++plate)?'<plate><metadata key="thumbnail_file" value="Metadata/plate_'+plate+'.png"/>':'<plate>'))
 files['[Content_Types].xml']=strToU8(strFromU8(files['[Content_Types].xml']).replace('</Types>','<Default Extension="png" ContentType="image/png"/></Types>'))
 files['3D/_rels/3dmodel.model.rels']=strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+links.join('')+'</Relationships>')
 const relations=[['',thumbnailRel],['','http://schemas.bambulab.com/package/2021/cover-thumbnail-middle'],['_small','http://schemas.bambulab.com/package/2021/cover-thumbnail-small']]
 const added=relations.map(([suffix,type],i)=>'<Relationship Target="/Metadata/plate_'+cover+suffix+'.png" Id="preview-'+(i+1)+'" Type="'+type+'"/>').join('')
 files['_rels/.rels']=strToU8(strFromU8(files['_rels/.rels']).replace('</Relationships>',added+'</Relationships>'))
}
function attachPictures(files,pictures){
 let main=pictures?.cover,small=pictures?.small
 if(!validPreview(main,512,512)||!validPreview(small,128,128))return
 files['Metadata/plate_1.png']=main
 files['Metadata/plate_1_small.png']=small
 let types=strFromU8(files['[Content_Types].xml'])
 if(!/Extension="png"/i.test(types))types=types.replace('</Types>','<Default Extension="png" ContentType="image/png"/></Types>')
 files['[Content_Types].xml']=strToU8(types)
 let rel=strFromU8(files['_rels/.rels'])
 if(!rel.includes('relationships/metadata/thumbnail')){
  rel=rel.replace('</Relationships>',[
   ['plate_1.png','http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail'],
   ['plate_1.png','http://schemas.bambulab.com/package/2021/cover-thumbnail-middle'],
   ['plate_1_small.png','http://schemas.bambulab.com/package/2021/cover-thumbnail-small']
  ].map(([file,type],i)=>'<Relationship Target="/Metadata/'+file+'" Id="preview-'+(i+1)+'" Type="'+type+'"/>').join('\n')+'</Relationships>')
  files['_rels/.rels']=strToU8(rel)
 }
 const key='Metadata/model_settings.config'
 let description=strFromU8(files[key])
 if(!description.includes('key="thumbnail_file"'))description=description.replace('<plate>','<plate>\n<metadata key="thumbnail_file" value="Metadata/plate_1.png"/>')
 files[key]=strToU8(description)
}
function packet(input,raw,code,pictures,model){
 const files=unzipSync(input)
 const main='Metadata/plate_1.gcode',info='Metadata/slice_info.config'
 if(!files[main]||!files[info]||!Buffer.from(files[main]).equals(Buffer.from(raw,'utf8')))throw Error('Das Paket enthält abweichende Werkzeugwege.')
 const program=Buffer.from(code,'utf8')
 files[main]=program
 // File-format checksum defined by the exporting backend.
 files[main+'.md5']=strToU8(createHash('md5').update(program).digest('hex').toUpperCase())
 const id=safe(model?.model_id)
 if(id)files[info]=strToU8(strFromU8(files[info]).replace('key="printer_model_id" value=""','key="printer_model_id" value="'+id+'"'))
 attachPictures(files,pictures)
 return zipSync(files,{level:3})
}
module.exports={attachPictures,attachProjectPictures,packet}
