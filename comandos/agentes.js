// Comandos sem API externa: adicionar agentes ao grupo e figurinhas com som (#setaudio / #figaudio).
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import * as baileys from 'baileys'
import pino from 'pino'
import cfg from '../config.js'
import { caixa, sucesso, falha, aviso } from '../estilo.js'
import { desembrulhar } from '../util.js'

const logger = pino({ level: 'silent' })
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PASTA = path.join(raiz, 'dados')
const BIN = path.join(PASTA, 'figaudio.ogg')
const META = path.join(PASTA, 'figaudio.json')

// ---------- Agentes: adicionar ao grupo ----------
// Comando -> número/ID do agente. Só o dono, só em grupos.
const AGENTES = {
  addai: { id: '867051314767696@bot', nome: 'Meta AI', artigo: 'a' },
  addhey: { id: '18442439728@s.whatsapp.net', nome: 'HeyPat', artigo: 'o' },
  adddola: { id: '16502234435@s.whatsapp.net', nome: 'Dola', artigo: 'a' },
  addluz: { id: '34613288116@s.whatsapp.net', nome: 'LuzIA', artigo: 'a' },
  addcopilot: { id: '18772241042@s.whatsapp.net', nome: 'Copilot', artigo: 'o' },
  addperp: { id: '18334363285@s.whatsapp.net', nome: 'Perplexity', artigo: 'a' }
}

async function adicionarAgente(ctx, agente) {
  if (!ctx.dono) return ctx.erro('Apenas o dono pode usar este comando.')
  if (!ctx.grupo) return ctx.erro('Este comando só funciona em grupos.')
  try {
    const [resultado] = await ctx.sock.groupParticipantsUpdate(ctx.jid, [agente.id], 'add')
    const status = resultado?.status
    if (String(status) === '200') return ctx.responder(sucesso(`${agente.nome} foi adicionad${agente.artigo === 'a' ? 'a' : 'o'} ao grupo.`))
    const motivo = { 403: 'o WhatsApp não permitiu a adição', 404: 'número não encontrado ou não adicionável', 406: 'recusou entrar no grupo' }[String(status)]
    return ctx.erro(`Não consegui adicionar ${agente.artigo === 'a' ? 'a' : 'o'} ${agente.nome}.\nEstado: ${status || 'desconhecido'}${motivo ? `\n${motivo}` : ''}`)
  } catch (e) {
    console.error('[agentes]', e.message)
    return ctx.erro(`Erro ao adicionar ${agente.nome}: ${e.message}`)
  }
}

// ---------- Figurinhas com som ----------
// Patch: acrescenta o AudioMessage (campo 26) a uma StickerMessage marcada.
function aplicarPatch(proto) {
  const S = proto?.Message?.StickerMessage
  if (!S || typeof S.encode !== 'function') throw new Error('esta versão do Baileys não expõe StickerMessage.encode')
  if (S.__figaudio) return
  const original = S.encode
  S.encode = function (mensagem, writer) {
    const r = original.call(this, mensagem, writer)
    const audio = mensagem?.__figaudio
    if (!audio) return r
    return r.uint32(210).bytes(audio) // (26 << 3) | 2
  }
  Object.defineProperty(S, '__figaudio', { value: true })
}

const citada = m => {
  const mensagem = desembrulhar(m.message) || {}
  const ctx = (mensagem.extendedTextMessage || mensagem.imageMessage || mensagem.videoMessage || mensagem.stickerMessage || {}).contextInfo
  return { ctx, q: desembrulhar(ctx?.quotedMessage) }
}

const baixar = (ctx, info, conteudo) => baileys.downloadMediaMessage(
  { key: { remoteJid: ctx.jid, id: info.stanzaId, participant: info.participant }, message: conteudo }, 'buffer', {},
  { logger, reuploadRequest: ctx.sock.updateMediaMessage }
)

function ffmpeg(entrada, args) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), 'figaudio-' + crypto.randomBytes(5).toString('hex'))
    fs.writeFileSync(tmp + '.in', entrada)
    const ff = spawn(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', '-i', tmp + '.in', ...args, tmp + '.out'])
    let err = ''
    ff.stderr.on('data', d => { err += d })
    ff.on('error', () => reject(new Error('ffmpeg não instalado')))
    ff.on('close', code => {
      try {
        const out = code === 0 ? fs.readFileSync(tmp + '.out') : null
        fs.rmSync(tmp + '.in', { force: true })
        fs.rmSync(tmp + '.out', { force: true })
        out ? resolve(out) : reject(new Error('falha ao converter o áudio'))
      } catch (e) { reject(e) }
    })
  })
}

const segundosDe = async buf => {
  try {
    const tmp = path.join(os.tmpdir(), 'figaudio-d-' + crypto.randomBytes(5).toString('hex'))
    fs.writeFileSync(tmp, buf)
    const saida = await new Promise((res, rej) => {
      const p = spawn(process.env.FFPROBE_PATH || 'ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', tmp])
      let o = ''
      p.stdout.on('data', d => { o += d })
      p.on('error', rej)
      p.on('close', () => { fs.rmSync(tmp, { force: true }); res(o) })
    })
    const n = Math.round(parseFloat(saida))
    return n > 0 ? n : null
  } catch { return null }
}

const lerAudio = () => {
  try {
    return { buffer: fs.readFileSync(BIN), ...JSON.parse(fs.readFileSync(META, 'utf8')) }
  } catch { return null }
}

// Marca única no WebP, para cada figurinha com som ser "nova" para o WhatsApp.
async function marcar(webp) {
  try {
    const { Image } = await import('node-webpmux')
    const img = new Image()
    await img.load(webp)
    const json = { 'sticker-pack-id': crypto.randomBytes(16).toString('hex'), 'sticker-pack-name': cfg.nomeBot, 'sticker-pack-publisher': cfg.nomeBot, emojis: ['🔊'] }
    const cab = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
    const j = Buffer.from(JSON.stringify(json), 'utf8')
    const exif = Buffer.concat([cab, j])
    exif.writeUIntLE(j.length, 14, 4)
    img.exif = exif
    return await img.save(null)
  } catch (e) {
    console.log('[figaudio] sem marca única:', e?.message)
    return webp
  }
}

async function setaudio(ctx) {
  if (!ctx.dono) return ctx.erro('Só o dono pode definir o áudio das figurinhas.')
  const { ctx: info, q } = citada(ctx.m)
  const a = q?.audioMessage
  if (!a) {
    const atual = lerAudio()
    return ctx.responder(caixa('Áudio das figurinhas',
      `Responde a um áudio com ${ctx.prefixoUsado || '/'}setaudio para definir o som.`,
      atual ? `Áudio atual: ${atual.seconds || '?'}s` : 'Ainda não há áudio definido.'))
  }
  const bruto = await baixar(ctx, info, { audioMessage: a })
  let ogg
  try {
    ogg = await ffmpeg(bruto, ['-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', '-f', 'ogg'])
  } catch (e) {
    console.log('[figaudio] sem opus, a usar o original:', e.message)
    ogg = bruto
  }
  const seg = Number(a.seconds) || (await segundosDe(ogg)) || 1
  fs.mkdirSync(PASTA, { recursive: true })
  fs.writeFileSync(BIN, ogg)
  fs.writeFileSync(META, JSON.stringify({ seconds: seg, quando: Date.now() }))
  return ctx.responder(sucesso(`Áudio definido (${seg}s). Responde a qualquer figurinha com ${ctx.prefixoUsado || '/'}figaudio.`))
}

async function figaudio(ctx) {
  const { ctx: info, q } = citada(ctx.m)
  const st = q?.stickerMessage
  if (!st) return ctx.responder(caixa('Figurinha com som', `Responde a uma figurinha com ${ctx.prefixoUsado || '/'}figaudio.`))
  const audio = lerAudio()
  if (!audio) return ctx.responder(caixa('Figurinha com som', 'O dono ainda não definiu o áudio.'))
  await ctx.sock.sendMessage(ctx.jid, { react: { text: '🔊', key: ctx.m.key } }).catch(() => {})
  aplicarPatch(baileys.proto)
  const up = ctx.sock.waUploadToServer
  const webp = await marcar(await baixar(ctx, info, { stickerMessage: st }))
  const animada = !!st.isAnimated
  const ps = (await baileys.prepareWAMessageMedia({ sticker: webp, mimetype: 'image/webp', isAnimated: animada }, { upload: up })).stickerMessage
  if (!ps) throw new Error('o upload da figurinha falhou')
  ps.width = 512
  ps.height = 512
  ps.isAnimated = animada
  const pa = (await baileys.prepareWAMessageMedia({ audio: audio.buffer, mimetype: 'audio/ogg; codecs=opus', ptt: false, seconds: audio.seconds }, { upload: up })).audioMessage
  if (!pa || !(pa.url || pa.directPath) || !pa.mediaKey) throw new Error('o upload do áudio falhou')
  const A = baileys.proto.Message.AudioMessage
  const bytes = A.encode(A.fromObject ? A.fromObject(pa) : pa).finish()
  const S = baileys.proto.Message.StickerMessage
  const sp = S.fromObject ? S.fromObject(ps) : { ...ps }
  Object.defineProperty(sp, '__figaudio', { value: bytes, enumerable: false })
  const id = baileys.generateMessageIDV2 ? baileys.generateMessageIDV2(ctx.sock.user?.id) : baileys.generateMessageID()
  await ctx.sock.relayMessage(ctx.jid, { stickerMessage: sp, messageContextInfo: { messageSecret: crypto.randomBytes(32) } }, { messageId: id })
}

// Ponto de entrada: devolve true se o comando foi tratado aqui.
export async function executar(ctx) {
  const { cmd } = ctx
  if (Object.hasOwn(AGENTES, cmd)) {
    await adicionarAgente(ctx, AGENTES[cmd])
    return true
  }
  if (cmd === 'figaudio' || cmd === 'figsom') {
    await figaudio(ctx).catch(e => ctx.erro(`Não consegui: ${e.message}`))
    return true
  }
  if (cmd === 'setaudio' || cmd === 'setsom' || cmd === 'defaudio') {
    await setaudio(ctx).catch(e => ctx.erro(`Não consegui definir o áudio: ${e.message}`))
    return true
  }
  return false
}
