// Estilo das respostas: nome em verde, "reencaminhada muitas vezes", cartões e botão do site.
import fs from 'fs'
import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys'
import cfg from './config.js'
import { obterTema } from './estado.js'

export const BOTAO_SITE = { texto: 'Hɑɪƙყø 乂 site Offc', url: cfg.site }

// Cartão decorativo mostrado por cima da resposta.
const cartao = (quotedMessage, participant = '0@s.whatsapp.net') =>
  ({ stanzaId: 'HAIKYO' + Date.now(), participant, quotedMessage })

export const cartaoAdmin = texto => cartao({
  documentMessage: { title: texto, fileName: texto, mimetype: 'application/pdf' }
})

export const cartaoEvento = (nome, local) => cartao({
  eventMessage: { name: nome, location: { name: local, degreesLatitude: 0, degreesLongitude: 0 }, startTime: Math.floor(Date.now() / 1000) }
})

// Cartão com a foto de perfil de quem escreveu.
export async function cartaoPerfil(sock, quem, titulo) {
  let foto
  try {
    const url = await sock.profilePictureUrl(quem, 'preview')
    foto = Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(8000) })).arrayBuffer())
  } catch {
    // foto privada ou sem foto
  }
  return cartao({
    orderMessage: { orderId: '1', itemCount: 1, message: titulo, orderTitle: titulo, thumbnail: foto, status: 1, surface: 1 }
  })
}

export async function enviar(sock, jid, m, texto, { cartao: citado, imagem, video, botao = BOTAO_SITE, botoes, mentions = [] } = {}) {
  const grupoNome = jid.endsWith('@g.us') ? jid : '120363000000000000@g.us'
  const cores = { vermelho: '🔴', azul: '🔵', verde: '🟢', roxo: '🟣', rosa: '🌸', preto: '⚫', branco: '🤍', amarelo: '🟡', ciano: '🩵' }
  const marca = cores[obterTema(jid)] || '🤍'
  const textoTematizado = String(texto).replaceAll('🤍', marca)
  const corpo = `@${grupoNome}\n\n${textoTematizado}`
  const contextInfo = {
    ...(citado || { stanzaId: m.key.id, participant: m.key.participant || m.key.remoteJid, quotedMessage: m.message }),
    isForwarded: true,
    forwardingScore: 999,
    mentionedJid: mentions,
    groupMentions: [{ groupJid: grupoNome, groupSubject: cfg.nomeBot }]
  }

  try {
    const header = video
      ? { hasMediaAttachment: true, ...(await prepareWAMessageMedia({ video: fs.readFileSync(video) }, { upload: sock.waUploadToServer })) }
      : imagem
      ? { hasMediaAttachment: true, ...(await prepareWAMessageMedia({ image: fs.readFileSync(imagem) }, { upload: sock.waUploadToServer })) }
      : undefined
    const mensagem = generateWAMessageFromContent(jid, {
      interactiveMessage: {
        header,
        body: { text: corpo },
        contextInfo,
        nativeFlowMessage: {
          buttons: [...(botoes || []), {
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({ display_text: botao.texto, url: botao.url, merchant_url: botao.url })
          }]
        }
      }
    }, { userJid: sock.user.id })

    // Sem estes nós o WhatsApp não mostra o botão.
    const nos = [{
      tag: 'biz', attrs: {},
      content: [{
        tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
      }]
    }]
    if (!jid.endsWith('@g.us')) nos.push({ tag: 'bot', attrs: { biz_bot: '1' } })

    await sock.relayMessage(jid, mensagem.message, { messageId: mensagem.key.id, additionalNodes: nos })
  } catch (e) {
    console.error('[visual]', e.message)
    await sock.sendMessage(jid, { text: `${textoTematizado}\n\n${botao.url}`, mentions }, { quoted: m })
  }
}
