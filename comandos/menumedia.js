// Foto ou vídeo do cabeçalho dos menus. O dono troca com /setmenu (foto ou vídeo, respondendo
// ou com a legenda /setmenu). /setmenu reset volta ao banner padrão.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import * as baileys from 'baileys'
import pino from 'pino'
import { caixa, sucesso, aviso } from '../estilo.js'
import { desembrulhar } from '../util.js'

const logger = pino({ level: 'silent' })
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DADOS = path.join(raiz, 'dados')
const IMAGEM = path.join(DADOS, 'menu.jpg')
const VIDEO = path.join(DADOS, 'menu.mp4')
const BANNER = path.join(raiz, 'banner.jpg')
const LIMITE = 16 * 1024 * 1024

// Usado por menu-novo.js: devolve { video } ou { imagem } para o cabeçalho.
export function midiaDoMenu() {
  if (fs.existsSync(VIDEO)) return { video: VIDEO }
  if (fs.existsSync(IMAGEM)) return { imagem: IMAGEM }
  return { imagem: BANNER }
}

// Encontra a foto/vídeo na própria mensagem (legenda) ou na mensagem citada, e guarda-a.
async function guardar(ctx) {
  const direta = desembrulhar(ctx.m.message)
  const citada = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  let fonte = null
  if (direta?.imageMessage || direta?.videoMessage) {
    fonte = { msg: direta, id: ctx.m.key.id, participant: ctx.m.key.participant }
  } else if (citada?.imageMessage || citada?.videoMessage) {
    fonte = { msg: citada, id: ctx.info.stanzaId, participant: ctx.info.participant }
  }
  if (!fonte) return null
  const eVideo = !!fonte.msg.videoMessage
  const conteudo = eVideo ? fonte.msg.videoMessage : fonte.msg.imageMessage
  if ((conteudo.fileLength || 0) > LIMITE) throw new Error('o ficheiro passa de 16 MB')
  const buffer = await baileys.downloadMediaMessage(
    { key: { remoteJid: ctx.jid, id: fonte.id, participant: fonte.participant }, message: fonte.msg },
    'buffer', {}, { logger, reuploadRequest: ctx.sock.updateMediaMessage }
  )
  if (buffer.length > LIMITE) throw new Error('o ficheiro passa de 16 MB')
  fs.mkdirSync(DADOS, { recursive: true })
  fs.rmSync(eVideo ? IMAGEM : VIDEO, { force: true })
  fs.writeFileSync(eVideo ? VIDEO : IMAGEM, buffer)
  return eVideo ? 'vídeo' : 'foto'
}

export async function executar(ctx) {
  if (ctx.cmd !== 'setmenu' && ctx.cmd !== 'resetmenu') return false
  const p = ctx.prefixoUsado || '/'
  if (!ctx.dono) {
    await ctx.erro('Só o dono pode mudar o cabeçalho dos menus.')
    return true
  }
  if (ctx.cmd === 'resetmenu' || ctx.args[0] === 'reset') {
    fs.rmSync(IMAGEM, { force: true })
    fs.rmSync(VIDEO, { force: true })
    await ctx.responder(sucesso('Os menus voltaram ao banner padrão.'))
    return true
  }
  try {
    const tipo = await guardar(ctx)
    if (!tipo) {
      await ctx.responder(caixa('Mudar menus', `Responde a uma foto ou vídeo com ${p}setmenu.`, `Para voltar ao padrão: ${p}setmenu reset`))
      return true
    }
    await ctx.responder(sucesso(`Cabeçalho dos menus atualizado (${tipo}).`))
  } catch (e) {
    await ctx.erro(`Não consegui guardar o ficheiro: ${e.message}`)
  }
  return true
}
