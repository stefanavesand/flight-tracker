import {distance,bearing} from './geo.mjs'
import {ahead} from './coming.mjs'

export const keyFor=hit=>JSON.stringify([hit.name,...hit.point])
export function stops(path,bands,land){
  const stops=new Map()
  // Sample the whole route, interleaving the closest choices at each stop.
  const groups=[]
  const end=path.at(-1)
  for(let i=0;i<120;i+=4){
    const p=path[i]
    groups.push(ahead(bands,p,bearing(p,end),land,distance(p,end)))
  }
  for(let rank=0;rank<5;rank++){
    for(const group of groups){
      const hit=group[rank]
      if(hit)stops.set(keyFor(hit),hit)
    }
  }
  return [...stops.values()].slice(0,30).sort((a,b)=>distance(path[0],a.point)-distance(path[0],b.point))
}

async function request(url){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),12000)
  try{
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'})
    if(!response.ok)throw Error('HTTP '+response.status)
    return await response.blob()
  }finally{clearTimeout(timer)}
}
async function query(host,options){
  const params=new URLSearchParams({action:'query',format:'json',formatversion:2,origin:'*',...options})
  const data=JSON.parse(await (await request('https://'+host+'/w/api.php?'+params)).text())
  if(!data.query)throw Error('Wikipedia')
  return data.query
}

export function match(hit,q){
  let title=hit.name
  for(const entry of [...(q.normalized||[]),...(q.redirects||[])]){
    if(entry.from===title)title=entry.to
  }
  const page=q.pages.find(p=>p.title===title)
  const coord=page?.coordinates?.[0]
  if(!page?.extract||!coord||page.pageprops?.disambiguation!==undefined)return
  if(distance(hit.point,[coord.lat,coord.lon])<=(hit.label.startsWith('Ort')?5:1))return page
}

async function articles(list,lang,books){
  const host=lang+'.wikipedia.org'
  for(let i=0;i<list.length;i+=10){
    const group=list.slice(i,i+10)
    const q=await query(host,{titles:group.map(h=>h.name).join('|'),redirects:1,
      prop:'coordinates|extracts|pageimages|pageprops',ppprop:'disambiguation',
      exintro:1,explaintext:1,exlimit:10,exchars:950,piprop:'name',pilimit:10,pilicense:'free'})
    for(const hit of group){
      const page=match(hit,q)
      if(page)books[keyFor(hit)]={name:hit.name,title:page.title,lang,text:page.extract,
        url:'https://'+host+'/?curid='+page.pageid,file:page.pageimage}
    }
  }
}

async function pictures(books,report){
  const rows=Object.values(books).filter(b=>b.file&&!b.image)
  for(let i=0;i<rows.length;i+=10){
    const group=rows.slice(i,i+10)
    const q=await query('commons.wikimedia.org',{titles:group.map(b=>'File:'+b.file).join('|'),
      prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:500,
      iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl'})
    for(const book of group){
      const file=q.pages.find(p=>p.title.replaceAll(' ','_')==='File:'+book.file.replaceAll(' ','_'))
      const info=file?.imageinfo?.[0], meta=info?.extmetadata
      const license=meta?.LicenseShortName?.value
      if(!info?.thumburl)continue
      const imageURL=info.thumburl.replace('https://thumb.wikimedia.org/','https://upload.wikimedia.org/')
      if(!imageURL.startsWith('https://upload.wikimedia.org/')||!license||!meta.Artist?.value)continue
      const artist=meta.Artist.value.replace(/<[^>]*>/g,'').trim()
      if(!artist||!(/^(CC BY(-SA)? [1-4]\.0|CC0|Public domain)$/i.test(license)))continue
      const terms=meta.LicenseUrl?.value?.replace(/^http:/,'https:')
      if(/^CC BY/i.test(license)&&!terms?.startsWith('https://creativecommons.org/'))continue
      report('Hämtar bild · '+book.name)
      try{
        const blob=await request(imageURL.split('?')[0])
        if(blob.size>900000||!/^image\/(jpeg|png|webp)$/.test(blob.type))continue
        book.image=await new Promise((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(reader.result)
          reader.onerror=reject
          reader.readAsDataURL(blob)
        })
        book.credit={artist,license,terms:terms?.startsWith('https://creativecommons.org/')?terms:null,
          url:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(book.file)}
      }catch{ /* Keep the article when a thumbnail is unavailable. */ }
    }
  }
}
export async function download(list,previous,report){
  const books={}
  for(const lang of ['sv','en']){
    report(lang==='sv'?'Söker på svenska…':'Kompletterar på engelska…')
    try{await articles(list.filter(h=>!books[keyFor(h)]),lang,books)}catch{ /* Try the other language. */ }
  }
  if(!Object.keys(books).length)throw Error('Inga matchande artiklar hämtades. Kontrollera nätet eller prova en annan rutt.')
  for(const [key,old] of Object.entries(previous)){
    if(!books[key]||old.image&&old.file===books[key].file)books[key]=old
  }
  try{await pictures(books,report)}catch{ /* Text remains usable offline. */ }
  return Object.fromEntries(list.map(keyFor).filter(key=>books[key]).map(key=>[key,books[key]]))
}
