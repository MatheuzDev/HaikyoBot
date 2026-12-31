// Backend de download KAISEN (YouTube, TikTok, Facebook, Pinterest).
// Configuração só por variáveis de ambiente (ver .env.example). Sem chave, fica desligado
// e o media.js usa o yt-dlp como antes.
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'

const LIMITE_MB = Number(process.env.MAX_DOWNLOAD_MB) || 200
const TIMEOUT_MS = (Number(process.env.DOWNLOAD_TIMEOUT) || 600) * 1000

const PLATAFORMAS = {
  youtube: ['youtube.com', 'youtu.be'],
  tiktok: ['tiktok.com'],
  facebook: ['facebook.com', 'fb.watch'],
  pinterest: ['pinterest.com', 'pinterest.pt', 'pinterest.co.uk', 'pin.it']
}

export const kaisenAtivo = () => Boolean(process.env.KAISEN_API_URL && process.env.KAISEN_API_KEY)

export function plataformaKaisen(link) {
  let host
  try { host = new URL(link).hostname.toLowerCase() } catch { return null }
  return Object.keys(PLATAFORMAS).find(p => PLATAFORMAS[p].some(d => host === d || host.endsWith(`.${d}`))) || null
}

// Rota: variável KAISEN_<PLATAFORMA>_<TIPO> ou o caminho padrão da API.
function rota(plataforma, tipo) {
  const definida = process.env[`KAISEN_${plataforma.toUpperCase()}_${tipo.toUpperCase()}`]
  if (definida) return definida
  if (plataforma === 'youtube') return `/v1/api/download/${tipo === 'audio' ? 'ytmp3' : 'ytmp4'}`
  if (plataforma === 'pinterest') return '/v1/api/pinterest/download'
  return `/v1/api/${plataforma}/download/${tipo === 'audio' ? 'mp3' : 'mp4'}`
}

const http = v => (typeof v === 'string' && /^https?:\/\//i.test(v) ? v : null)
function linkDeMedia(d, tipo) {
  const v = d?.[tipo]
  return http(v) || http(v?.url) || http(d?.download_url) || http(d?.downloadUrl) || http(d?.url) || http(d?.link)
}

// Chamada à API. Devolve { binario: Response } ou { json: objeto }.
async function chamar(rotaPedida, url, tipo) {
  const base = process.env.KAISEN_API_URL
  const chave = process.env.KAISEN_API_KEY
  const resposta = await fetch(new URL(rotaPedida, base), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': chave },
    body: JSON.stringify({ url, format: tipo, type: tipo === 'audio' ? 'video' : tipo }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  if (!resposta.ok) {
    // Não devolve o corpo com URLs nem a chave nas mensagens de erro.
    throw new Error(`API KAISEN HTTP ${resposta.status}`)
  }
  const tipoConteudo = resposta.headers.get('content-type') || ''
  if (!tipoConteudo.includes('json')) return { binario: resposta }
  const j = await resposta.json()
  if (j.success === false || j.status === false) throw new Error('API KAISEN recusou o pedido')
  return { json: j.data || j.result || j }
}

async function gravar(resposta, pasta, nome) {
  const buffer = Buffer.from(await resposta.arrayBuffer())
  const limite = LIMITE_MB * 1024 * 1024
  if (buffer.length > limite) throw new Error(`O ficheiro tem ${(buffer.length / 1048576).toFixed(1)} MB e o limite é ${LIMITE_MB} MB.`)
  if (buffer.length < 10000) throw new Error('A API não devolveu media válida.')
  const ficheiro = path.join(pasta, nome)
  fs.writeFileSync(ficheiro, buffer)
  return ficheiro
}

// Mesma forma de retorno do baixar() do media.js: { ficheiro, pasta, titulo }.
export async function baixarKaisen(link, modo) {
  if (!kaisenAtivo()) throw new Error('KAISEN não configurado')
  const plataforma = plataformaKaisen(link)
  if (!plataforma) throw new Error('plataforma sem suporte na KAISEN')
  const tipo = modo === 'audio' ? 'audio' : 'video'
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kaisen-'))
  const id = crypto.randomBytes(4).toString('hex')

  try {
    const r = await chamar(rota(plataforma, tipo), link, tipo)
    const extensao = tipo === 'audio' ? 'mp3' : 'mp4'
    let ficheiro
    if (r.binario) {
      ficheiro = await gravar(r.binario, pasta, `${id}.${extensao}`)
    } else {
      const midia = linkDeMedia(r.json, tipo)
      if (!midia) throw new Error('a resposta da KAISEN não traz link de media')
      const res = await fetch(midia, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (!res.ok) throw new Error(`HTTP ${res.status} ao baixar a media`)
      ficheiro = await gravar(res, pasta, `${id}.${extensao}`)
    }
    const titulo = String(r.json?.title || r.json?.titulo || `${plataforma} ${id}`).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 70)
    return { ficheiro, pasta, titulo }
  } catch (e) {
    fs.rmSync(pasta, { recursive: true, force: true })
    throw e
  }
}
