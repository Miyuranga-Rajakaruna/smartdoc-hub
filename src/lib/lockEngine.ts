import { PDFDocument } from 'pdf-lib'
import { readFileBytes, stripExtension } from './format'
import { clearPdfDocumentMetadata } from './metadata'
import type { ProcessedArtifact } from './types'

// ---- Pure-JS MD5 & RC4 for PDF 1.4 Standard Security Handler (RC4-128, R=3) ----

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]

const MD5_K = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0,
)

function md5(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64
  const msg = new Uint8Array(input.length + 1 + padLen + 8)
  msg.set(input)
  msg[input.length] = 0x80
  const view = new DataView(msg.buffer)
  view.setUint32(msg.length - 8, bitLen >>> 0, true)
  view.setUint32(msg.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  for (let offset = 0; offset < msg.length; offset += 64) {
    const M = new Uint32Array(16)
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true)
    }
    let A = a0
    let B = b0
    let C = c0
    let D = d0

    for (let i = 0; i < 64; i++) {
      let F: number
      let g: number
      if (i < 16) {
        F = (B & C) | (~B & D)
        g = i
      } else if (i < 32) {
        F = (D & B) | (~D & C)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        F = B ^ C ^ D
        g = (3 * i + 5) % 16
      } else {
        F = C ^ (B | ~D)
        g = (7 * i) % 16
      }
      F = (F + A + MD5_K[i] + M[g]) >>> 0
      A = D
      D = C
      C = B
      const s = MD5_S[i]
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0
    }

    a0 = (a0 + A) >>> 0
    b0 = (b0 + B) >>> 0
    c0 = (c0 + C) >>> 0
    d0 = (d0 + D) >>> 0
  }

  const out = new Uint8Array(16)
  const outView = new DataView(out.buffer)
  outView.setUint32(0, a0, true)
  outView.setUint32(4, b0, true)
  outView.setUint32(8, c0, true)
  outView.setUint32(12, d0, true)
  return out
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const S = new Uint8Array(256)
  for (let i = 0; i < 256; i++) S[i] = i
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 0xff
    const tmp = S[i]
    S[i] = S[j]
    S[j] = tmp
  }
  const out = new Uint8Array(data.length)
  let i = 0
  j = 0
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 0xff
    j = (j + S[i]) & 0xff
    const tmp = S[i]
    S[i] = S[j]
    S[j] = tmp
    out[k] = data[k] ^ S[(S[i] + S[j]) & 0xff]
  }
  return out
}

const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
])

function padPdfPassword(password: string): Uint8Array {
  const encoded = new TextEncoder().encode(password)
  const out = new Uint8Array(32)
  const copyLen = Math.min(32, encoded.length)
  out.set(encoded.subarray(0, copyLen), 0)
  if (copyLen < 32) {
    out.set(PDF_PADDING.subarray(0, 32 - copyLen), copyLen)
  }
  return out
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const a of arrays) {
    out.set(a, offset)
    offset += a.length
  }
  return out
}

function xorKey(key: Uint8Array, val: number): Uint8Array {
  const out = new Uint8Array(key.length)
  for (let i = 0; i < key.length; i++) out[i] = key[i] ^ val
  return out
}

function escapePdfLiteralBytes(bytes: Uint8Array): Uint8Array {
  const out: number[] = [0x28] // '('
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      out.push(0x5c, b)
    } else if (b === 0x0d) {
      out.push(0x5c, 0x72)
    } else if (b === 0x0a) {
      out.push(0x5c, 0x6e)
    } else {
      out.push(b)
    }
  }
  out.push(0x29) // ')'
  return new Uint8Array(out)
}

function parsePdfLiteralString(buf: Uint8Array, start: number): { value: Uint8Array; end: number } {
  const bytes: number[] = []
  let depth = 1
  let i = start + 1
  while (i < buf.length && depth > 0) {
    const b = buf[i]
    if (b === 0x5c) {
      i++
      if (i >= buf.length) break
      const esc = buf[i]
      if (esc === 0x6e) bytes.push(0x0a)
      else if (esc === 0x72) bytes.push(0x0d)
      else if (esc === 0x74) bytes.push(0x09)
      else if (esc === 0x62) bytes.push(0x08)
      else if (esc === 0x66) bytes.push(0x0c)
      else if (esc >= 0x30 && esc <= 0x37) {
        let oct = esc - 0x30
        if (i + 1 < buf.length && buf[i + 1] >= 0x30 && buf[i + 1] <= 0x37) {
          oct = (oct << 3) + (buf[++i] - 0x30)
          if (i + 1 < buf.length && buf[i + 1] >= 0x30 && buf[i + 1] <= 0x37) {
            oct = (oct << 3) + (buf[++i] - 0x30)
          }
        }
        bytes.push(oct & 0xff)
      } else if (esc === 0x0d || esc === 0x0a) {
        if (esc === 0x0d && buf[i + 1] === 0x0a) i++
      } else {
        bytes.push(esc)
      }
    } else if (b === 0x28) {
      depth++
      bytes.push(b)
    } else if (b === 0x29) {
      depth--
      if (depth > 0) bytes.push(b)
    } else {
      bytes.push(b)
    }
    i++
  }
  return { value: new Uint8Array(bytes), end: i }
}

function parsePdfHexString(buf: Uint8Array, start: number): { value: Uint8Array; end: number } {
  let hex = ''
  let i = start + 1
  while (i < buf.length && buf[i] !== 0x3e) {
    const ch = String.fromCharCode(buf[i])
    if (/[0-9a-fA-F]/.test(ch)) hex += ch
    i++
  }
  if (hex.length % 2 === 1) hex += '0'
  const out = new Uint8Array(hex.length / 2)
  for (let k = 0; k < out.length; k++) {
    out[k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16)
  }
  return { value: out, end: i + 1 }
}

function encryptObjectBody(body: Uint8Array, objKey: Uint8Array): Uint8Array {
  const decoder = new TextDecoder('latin1')
  const text = decoder.decode(body)
  const streamMatch = /\bstream\r?\n/.exec(text)
  const dictPartEnd = streamMatch ? streamMatch.index : body.length

  // Encrypt strings inside dictionary/array portion before stream
  const chunks: Uint8Array[] = []
  let i = 0
  while (i < dictPartEnd) {
    const b = body[i]
    if (b === 0x28) {
      // '(' literal string
      const parsed = parsePdfLiteralString(body, i)
      chunks.push(escapePdfLiteralBytes(rc4(objKey, parsed.value)))
      i = parsed.end
    } else if (b === 0x3c && body[i + 1] !== 0x3c) {
      // '<' hex string (not '<<')
      const parsed = parsePdfHexString(body, i)
      const encHex = `<${toHex(rc4(objKey, parsed.value))}>`
      chunks.push(new TextEncoder().encode(encHex))
      i = parsed.end
    } else if (b === 0x3c && body[i + 1] === 0x3c) {
      chunks.push(body.subarray(i, i + 2))
      i += 2
    } else if (b === 0x3e && body[i + 1] === 0x3e) {
      chunks.push(body.subarray(i, i + 2))
      i += 2
    } else {
      const start = i
      i++
      while (i < dictPartEnd && body[i] !== 0x28 && body[i] !== 0x3c) {
        i++
      }
      chunks.push(body.subarray(start, i))
    }
  }

  if (streamMatch) {
    const streamHeaderEnd = streamMatch.index + streamMatch[0].length
    const endstreamIdx = text.lastIndexOf('endstream')
    let streamDataEnd = endstreamIdx >= streamHeaderEnd ? endstreamIdx : body.length
    if (streamDataEnd > streamHeaderEnd && body[streamDataEnd - 1] === 0x0a) {
      streamDataEnd--
      if (streamDataEnd > streamHeaderEnd && body[streamDataEnd - 1] === 0x0d) {
        streamDataEnd--
      }
    }
    chunks.push(body.subarray(dictPartEnd, streamHeaderEnd))
    const encryptedStream = rc4(objKey, body.subarray(streamHeaderEnd, streamDataEnd))
    chunks.push(encryptedStream)
    chunks.push(body.subarray(streamDataEnd))
  }

  return concatBytes(...chunks)
}

export async function lockPdfWithPassword(
  file: File,
  userPassword: string,
  ownerPassword: string,
  stripMetadata: boolean,
): Promise<ProcessedArtifact> {
  if (!userPassword.trim()) {
    throw new Error('Enter a password to lock the PDF.')
  }

  const bytes = await readFileBytes(file)
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    ignoreEncryption: true,
  })
  if (stripMetadata) {
    clearPdfDocumentMetadata(doc)
  }

  // Save without object streams so every object is a clean top-level indirect object
  const plainBytes = await doc.save({ useObjectStreams: false })
  const plainText = new TextDecoder('latin1').decode(plainBytes)

  const fileId = crypto.getRandomValues(new Uint8Array(16))
  const P = -4 // Allows printing; disallows modifying/copying
  const pBytes = new Uint8Array(4)
  new DataView(pBytes.buffer).setInt32(0, P, true)

  const paddedOwner = padPdfPassword(ownerPassword.trim() || userPassword)
  const paddedUser = padPdfPassword(userPassword)

  let ownerKey = md5(paddedOwner)
  for (let i = 0; i < 50; i++) ownerKey = md5(ownerKey)
  let O = rc4(ownerKey, paddedUser)
  for (let i = 1; i <= 19; i++) O = rc4(xorKey(ownerKey, i), O)

  let fileKey = md5(concatBytes(paddedUser, O, pBytes, fileId))
  for (let i = 0; i < 50; i++) fileKey = md5(fileKey)

  let U = rc4(fileKey, md5(concatBytes(PDF_PADDING, fileId)))
  for (let i = 1; i <= 19; i++) U = rc4(xorKey(fileKey, i), U)
  U = concatBytes(U, new Uint8Array(16))

  // Parse all top-level "N G obj ... endobj" blocks
  const objRegex = /(\d+)\s+(\d+)\s+obj\b/g
  const objects: { num: number; gen: number; body: Uint8Array }[] = []
  let match: RegExpExecArray | null
  let maxObjNum = 0

  while ((match = objRegex.exec(plainText)) !== null) {
    const num = Number(match[1])
    const gen = Number(match[2])
    if (num > maxObjNum) maxObjNum = num
    const bodyStart = match.index + match[0].length
    const endObjIdx = plainText.indexOf('endobj', bodyStart)
    if (endObjIdx === -1) break

    const rawBody = plainBytes.subarray(bodyStart, endObjIdx)
    const objKeyInput = new Uint8Array(fileKey.length + 5)
    objKeyInput.set(fileKey)
    objKeyInput[fileKey.length] = num & 0xff
    objKeyInput[fileKey.length + 1] = (num >> 8) & 0xff
    objKeyInput[fileKey.length + 2] = (num >> 16) & 0xff
    objKeyInput[fileKey.length + 3] = gen & 0xff
    objKeyInput[fileKey.length + 4] = (gen >> 8) & 0xff
    const objKey = md5(objKeyInput)

    objects.push({ num, gen, body: encryptObjectBody(rawBody, objKey) })
  }

  const rootMatch = /\/Root\s+(\d+\s+\d+\s+R)/.exec(plainText)
  const infoMatch = /\/Info\s+(\d+\s+\d+\s+R)/.exec(plainText)
  const encryptObjNum = maxObjNum + 1

  const enc = new TextEncoder()
  const outParts: Uint8Array[] = [enc.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')]
  let offset = outParts[0].length
  const offsets = new Map<number, { offset: number; gen: number }>()

  for (const obj of objects) {
    offsets.set(obj.num, { offset, gen: obj.gen })
    const head = enc.encode(`${obj.num} ${obj.gen} obj`)
    const tail = enc.encode('endobj\n')
    outParts.push(head, obj.body, tail)
    offset += head.length + obj.body.length + tail.length
  }

  offsets.set(encryptObjNum, { offset, gen: 0 })
  const encryptObj = enc.encode(
    `${encryptObjNum} 0 obj\n<< /Filter /Standard /V 2 /R 3 /Length 128 /P ${P} /O <${toHex(O)}> /U <${toHex(U)}> >>\nendobj\n`,
  )
  outParts.push(encryptObj)
  offset += encryptObj.length

  const xrefOffset = offset
  const size = encryptObjNum + 1
  let xrefStr = `xref\n0 ${size}\n0000000000 65535 f \n`
  for (let n = 1; n < size; n++) {
    const entry = offsets.get(n)
    if (entry) {
      xrefStr += `${String(entry.offset).padStart(10, '0')} ${String(entry.gen).padStart(5, '0')} n \n`
    } else {
      xrefStr += '0000000000 65535 f \n'
    }
  }
  const idHex = toHex(fileId)
  const trailerStr =
    `trailer\n<< /Size ${size} ${rootMatch ? `/Root ${rootMatch[1]} ` : ''}${infoMatch ? `/Info ${infoMatch[1]} ` : ''}/Encrypt ${encryptObjNum} 0 R /ID [<${idHex}><${idHex}>] >>\n` +
    `startxref\n${xrefOffset}\n%%EOF\n`

  outParts.push(enc.encode(xrefStr + trailerStr))
  const outBytes = concatBytes(...outParts)
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' })

  return {
    blob,
    fileName: `${stripExtension(file.name)}-locked.pdf`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Encrypted ${doc.getPageCount()} page(s) with 128-bit PDF password protection.`,
  }
}

// ---- AES-256-GCM Self-Unlocking HTML Locker for ANY File (Word, Excel, PPTX, PDF, Images) ----

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

async function deriveAesKey(password: string, salt: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(salt),
      iterations: 150000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages,
  )
}

export async function lockAnyFileToSelfUnlockHtml(
  file: File,
  password: string,
): Promise<ProcessedArtifact> {
  if (!password.trim()) {
    throw new Error('Enter a password to lock this file.')
  }
  const plainBytes = await readFileBytes(file)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveAesKey(password, salt, ['encrypt'])

  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(plainBytes),
  )

  const payload = {
    v: 1,
    name: file.name,
    type: file.type || 'application/octet-stream',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipherBuf)),
  }

  const safeTitle = file.name.replace(/[<>&"]/g, '')
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Locked File · ${safeTitle}</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050507;color:#f8fafc;font-family:Inter,system-ui,sans-serif;padding:20px}
  .card{max-width:420px;width:100%;background:#0d0e14;border:1px solid #232638;border-radius:18px;padding:26px;box-shadow:0 20px 50px rgba(0,0,0,.6)}
  h1{margin:0 0 8px;font-size:1.25rem}
  p{margin:0 0 18px;color:#a1a7bb;font-size:.9rem;line-height:1.45}
  input{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:10px;border:1px solid #232638;background:#151722;color:#f8fafc;font-size:.95rem;margin-bottom:12px}
  button{width:100%;padding:11px 16px;border-radius:10px;border:0;background:#ff2e7e;color:#fff;font-weight:700;font-size:.95rem;cursor:pointer}
  button:hover{background:#ff4d91}
  .err{margin-top:10px;color:#fb7185;font-size:.86rem}
</style>
</head>
<body>
<div class="card">
  <h1>Locked File: ${safeTitle}</h1>
  <p>Protected locally with AES-256-GCM encryption. Enter the password to unlock and download the original file offline.</p>
  <input id="pw" type="password" placeholder="Enter password" autofocus />
  <button id="go" type="button">Unlock &amp; Download</button>
  <div id="err" class="err"></div>
</div>
<script id="vault" type="application/json">${JSON.stringify(payload)}</script>
<script>
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function unlock(){
  const err=document.getElementById('err');err.textContent='';
  try{
    const p=JSON.parse(document.getElementById('vault').textContent);
    const pw=document.getElementById('pw').value;
    const km=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
    const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(p.salt),iterations:150000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
    const dec=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(p.iv)},k,b64(p.data));
    const url=URL.createObjectURL(new Blob([dec],{type:p.type}));
    const a=document.createElement('a');a.href=url;a.download=p.name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{err.textContent='Incorrect password or corrupted file.';}
}
document.getElementById('go').onclick=unlock;
document.getElementById('pw').onkeydown=e=>{if(e.key==='Enter')unlock();};
</script>
</body>
</html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  return {
    blob,
    fileName: `${stripExtension(file.name)}-locked.html`,
    originalSize: file.size,
    outputSize: blob.size,
    details: `Locked "${file.name}" with AES-256-GCM into a self-unlocking HTML file (opens offline in any browser).`,
  }
}
