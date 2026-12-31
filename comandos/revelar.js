import { downloadMediaMessage } from 'baileys'
import pino from 'pino'
import { caixa, b, mini, sucesso, MARCA } from '../estilo.js'
import { desembrulhar, mencao } from '../util.js'
import { prefixo } from '../estado.js'

const logger = pino({ level: 'silent' })
const TIPOS = ['imageMessage', 'videoMessage', 'audioMessage']
const VALIDADE = 30 * 60 * 1000
const LIMITE = 40
const cache = new Map()

const tipoDe = interna => TIPOS.find(t => interna?.[t]) || null

function guardar(id, dados) {
  if (!id) return
  cache.set(id, { ...dados, hora: Date.now() })
  while (cache.size > LIMITE) cache.delete(cache.keys().next().value)
}

async function baixar(sock, jid, interna, participant, id) {
  const buffer = await downloadMediaMessage(
    { key: { remoteJid: jid, id, participant, fromMe: false }, message: interna },
    'buffer',
    {},
    { logger, reuploadRequest: sock.updateMediaMessage }
  )
  if (!buffer || !buffer.length) throw new Error('media vazia')
  return buffer
}

// Guarda a media assim que a visualização única chega: a revelação
// continua a funcionar mesmo depois de a mensagem expirar no WhatsApp.
export async function guardarVisualizacao(sock, m) {
  const id = m?.key?.id
  const interna = desembrulhar(m?.message)
  const tipo = tipoDe(interna)
  if (!id || !tipo) return false

  const guardado = cache.get(id)
  if (guardado && Date.now() - guardado.hora < VALIDADE) return true

  try {
    const buffer = await baixar(sock, m.key.remoteJid, interna, m.key.participant, id)
    guardar(id, {
      buffer,
      tipo,
      autor: m.key.participant || m.key.remoteJid,
      mimetype: interna[tipo]?.mimetype
    })
    return true
  } catch {
    return false
  }
}

export async function revelarMensagem(sock, ctx, mensagem, chave, destino = ctx.jid) {
  const interna = desembrulhar(mensagem)
  const tipo = tipoDe(interna)
  if (!tipo) return false

  const guardado = cache.get(chave.id)
  const valido = guardado && Date.now() - guardado.hora < VALIDADE
  let buffer = valido ? guardado.buffer : null
  const mimetype = (valido ? guardado.mimetype : interna[tipo]?.mimetype) || 'audio/mp4'

  if (!buffer) {
    buffer = await baixar(sock, ctx.jid, interna, chave.participant, chave.id)
    guardar(chave.id, { buffer, tipo, autor: chave.participant, mimetype })
  }

  const autor = chave.participant || guardado?.autor || ctx.jid
  const legenda = `${MARCA}  ${b('Visualização única revelada')}\n${mini('autor')}: ${mencao(autor)}`
  const opcoes = destino === ctx.jid ? { quoted: ctx.m } : {}
  const mencoes = { mentions: [autor] }

  if (tipo === 'imageMessage') {
    await sock.sendMessage(destino, { image: buffer, caption: legenda, ...mencoes }, opcoes)
  } else if (tipo === 'videoMessage') {
    await sock.sendMessage(destino, { video: buffer, caption: legenda, ...mencoes }, opcoes)
  } else {
    await sock.sendMessage(destino, { audio: buffer, mimetype, ptt: false, ...mencoes }, opcoes)
    await sock.sendMessage(destino, { text: legenda, ...mencoes }, opcoes)
  }
  return true
}

export async function comando(ctx) {
  const { cmd, args, info, jid, m, sock, responder, erro } = ctx
  if (cmd !== 'revelar') return false

  if (!info?.quotedMessage) {
    await responder(caixa('Revelar visualização única', [
      `Marca a mensagem e escreve ${prefixo()}revelar.`,
      `Para receber no privado: ${prefixo()}revelar dm.`,
      'Foto, vídeo e áudio.'
    ]))
    return true
  }

  const privado = (args[0] || '').toLowerCase() === 'dm'
  const destino = privado ? (m.key.participant || m.key.remoteJid) : jid
  const chave = { id: info.stanzaId, participant: info.participant || jid }

  try {
    const ok = await revelarMensagem(sock, ctx, info.quotedMessage, chave, destino)
    if (!ok) {
      await erro('Essa mensagem não é uma visualização única de foto, vídeo ou áudio.')
      return true
    }
    if (privado) await responder(sucesso('Revelação enviada no teu privado.'))
  } catch (e) {
    console.error('[revelar]', e.message)
    await erro(`Não consegui abrir. Se expirou, ${prefixo()}autorevelar on evita o problema.`)
  }
  return true
}
