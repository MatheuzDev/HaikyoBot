import fs from 'fs'
import path from 'path'
import pino from 'pino'
import { downloadMediaMessage } from 'baileys'
import { caixa, caixaCrua, sucesso, estilizar } from '../estilo.js'
import { definirTema, definirImagemTema } from '../estado.js'

const logger = pino({ level: 'silent' })
const CORES = {
  vermelho: '🔴', azul: '🔵', verde: '🟢', roxo: '🟣', rosa: '🌸',
  preto: '⚫', branco: '🤍', amarelo: '🟡', ciano: '🩵'
}

export function imagemDoTema(jid) {
  const caminho = definirImagemTema.obter?.(jid)
  return caminho && fs.existsSync(caminho) ? caminho : null
}

export async function executar(ctx) {
  if (ctx.cmd !== 'tema') return false
  const { args, responder, erro, sock, jid, m, msg, info } = ctx
  const cor = (args[0] || '').toLowerCase()

  if (!args.length && info?.quotedMessage) {
    const citada = info.quotedMessage
    const imagem = citada.imageMessage
    if (!imagem) {
      await erro('Marca uma imagem para usar como banner do menu, ou escolhe /tema vermelho. O fundo nativo do WhatsApp não pode ser alterado pelo Baileys.')
      return true
    }
    try {
      const buffer = await downloadMediaMessage({
        key: { remoteJid: jid, id: info.stanzaId, participant: info.participant, fromMe: false },
        message: citada
      }, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })
      if (!buffer?.length || buffer.length > 8 * 1024 * 1024) throw new Error('A imagem está vazia ou ultrapassa 8 MB.')
      const pasta = path.resolve('dados', 'temas')
      fs.mkdirSync(pasta, { recursive: true })
      const ext = /png/i.test(imagem.mimetype || '') ? 'png' : /webp/i.test(imagem.mimetype || '') ? 'webp' : 'jpg'
      const destino = path.join(pasta, `${jid.replace(/[^a-zA-Z0-9]/g, '_')}.${ext}`)
      fs.writeFileSync(destino, buffer)
      definirImagemTema(jid, destino)
      await responder(sucesso('Imagem guardada como banner personalizado do menu. Isto não altera o papel de parede do WhatsApp.'))
    } catch (e) {
      await erro(`Não consegui guardar a imagem: ${e.message}`)
    }
    return true
  }

  if (!cor) {
    await responder(caixaCrua('Tema do Hɑɪƙყø', [
      estilizar('Cores para as respostas do bot:'),
      ...Object.entries(CORES).map(([nome, emoji]) => `${emoji} /tema ${nome}`),
      estilizar('Imagem: responde a uma foto com /tema para a usar como banner do menu.'),
      estilizar('O tema/papel de parede nativo do WhatsApp não pode ser alterado remotamente pelo Baileys.')
    ]))
    return true
  }
  if (!CORES[cor]) {
    await erro('Cor não reconhecida. Usa /tema para ver as opções.')
    return true
  }
  definirTema(jid, cor)
  await responder(sucesso(`Tema visual das respostas definido para ${CORES[cor]} ${cor}.`))
  return true
}
