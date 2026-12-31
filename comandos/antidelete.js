import { downloadMediaMessage } from 'baileys'
import pino from 'pino'
import cfg from '../config.js'
import { b, mini, MARCA } from '../estilo.js'
import { desembrulhar, mencao } from '../util.js'

const logger = pino({ level: 'silent' })
const LIMITE = 400
const VALIDADE = 6 * 60 * 60 * 1000
const cache = new Map()

const TIPOS = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage']

export const obterMensagem = id => cache.get(id)

export function guardarMensagem(m, mensagem, jid) {
  const id = m?.key?.id
  if (!id || !mensagem) return
  cache.set(id, {
    mensagem,
    jid,
    autor: m.key.participant || jid,
    hora: Date.now()
  })
  while (cache.size > LIMITE) cache.delete(cache.keys().next().value)
}

export async function restaurarMensagem(sock, m, chave) {
  const guardado = cache.get(chave?.id)
  if (!guardado) return false
  if (Date.now() - guardado.hora > VALIDADE) {
    cache.delete(chave.id)
    return false
  }

  const { jid, autor, mensagem } = guardado
  const interna = desembrulhar(mensagem)
  const texto = interna.conversation || interna.extendedTextMessage?.text || ''
  const tipo = TIPOS.find(t => interna[t]) || null
  const hora = new Date(guardado.hora).toLocaleTimeString('pt-PT', {
    timeZone: cfg.fusoHorario,
    hour: '2-digit',
    minute: '2-digit'
  })

  const cabeca = `${MARCA}  ${b('Mensagem apagada')}\n${mini('autor')}: ${mencao(autor)}\n${mini('hora')}: ${hora}`
  const mencoes = { mentions: [autor] }

  const buffer = tipo
    ? await downloadMediaMessage(
      { key: { remoteJid: jid, id: chave.id, participant: autor, fromMe: false }, message: interna },
      'buffer',
      {},
      { logger, reuploadRequest: sock.updateMediaMessage }
    ).catch(() => null)
    : null

  if (!tipo || !buffer?.length) {
    if (!texto) return false
    await sock.sendMessage(jid, { text: `${cabeca}\n\n${texto}`, ...mencoes })
    return true
  }

  const media = {
    imageMessage: { image: buffer, caption: cabeca },
    videoMessage: { video: buffer, caption: cabeca },
    audioMessage: {
      audio: buffer,
      mimetype: interna.audioMessage?.mimetype || 'audio/mp4',
      ptt: !!interna.audioMessage?.ptt
    },
    stickerMessage: { sticker: buffer },
    documentMessage: {
      document: buffer,
      mimetype: interna.documentMessage?.mimetype || 'application/octet-stream',
      fileName: interna.documentMessage?.fileName || 'documento'
    }
  }[tipo]

  await sock.sendMessage(jid, { ...media, ...mencoes })
  if (texto && tipo !== 'documentMessage') {
    await sock.sendMessage(jid, { text: `${MARCA}  ${mini('legenda')}: ${texto}`, ...mencoes })
  }
  return true
}
