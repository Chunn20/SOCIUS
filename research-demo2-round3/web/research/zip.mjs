// UTF-8, uncompressed ZIP. Browser downloads and platform extraction share the same files.
const crcTable=Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
  return n>>>0
})
const crc32=bytes=>(bytes.reduce((c,b)=>(c>>>8)^crcTable[(c^b)&255],-1)^-1)>>>0
export function zip(files){
  const enc=new TextEncoder(), locals=[], central=[]
  let offset=0, directoryBytes=0
  for(const [path,text] of Object.entries(files)){
    const name=enc.encode(path),data=typeof text==='string'?enc.encode(text):text,crc=crc32(data)
    const local=new Uint8Array(30+name.length), l=new DataView(local.buffer)
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(6,0x800,true); l.setUint16(12,33,true)
    l.setUint32(14,crc,true); l.setUint32(18,data.length,true); l.setUint32(22,data.length,true); l.setUint16(26,name.length,true)
    local.set(name,30)
    const c=new Uint8Array(46+name.length), d=new DataView(c.buffer)
    d.setUint32(0,0x02014b50,true); d.setUint16(4,20,true); d.setUint16(6,20,true)
    c.set(local.subarray(6,30),8); d.setUint32(42,offset,true); c.set(name,46)
    locals.push(local,data); central.push(c)
    offset+=local.length+data.length;directoryBytes+=c.length
  }
  const tail=new DataView(new ArrayBuffer(22)), count=central.length
  tail.setUint32(0,0x06054b50,true);tail.setUint16(8,count,true);tail.setUint16(10,count,true)
  tail.setUint32(12,directoryBytes,true);tail.setUint32(16,offset,true)
  return new Blob([...locals,...central,tail.buffer],{type:'application/zip'})
}
export function saveBlob(name,blob){
  const url=URL.createObjectURL(blob),link=document.createElement('a')
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export async function svgToPng(svg){
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}))
  try{
    const img=new Image();img.src=url;await img.decode()
    const canvas=document.createElement('canvas');canvas.width=img.naturalWidth*3;canvas.height=img.naturalHeight*3
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
    return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG 导出失败')),'image/png'))
  }finally{URL.revokeObjectURL(url)}
}
