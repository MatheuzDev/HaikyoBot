// Cartões citados (estilo de resposta) para cada tipo de comando.
// São só apresentação: cada um cita uma mensagem de tipo fixo (contacto, localização, áudio,
// vídeo, imagem) para o WhatsApp desenhar a moldura. Não representam pedidos nem registos reais.
import fs from 'fs'
import cfg from './config.js'

const BANNER = fs.readFileSync(new URL('./banner.jpg', import.meta.url))

const base = quotedMessage => ({
  stanzaId: 'HAIKYO' + Date.now() + Math.random().toString(36).slice(2, 6),
  participant: '0@s.whatsapp.net',
  quotedMessage
})

// Cartão com a miniatura do banner e o nome do bot (menus e comandos gerais).
export const cartaoImagem = (legenda = cfg.nomeBot) => base({
  imageMessage: { caption: legenda, mimetype: 'image/jpeg', jpegThumbnail: BANNER }
})

// Cartão com ícone de voz (play, playlist, letra).
export const cartaoAudio = () => base({
  audioMessage: { mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds: 1 }
})

// Cartão com miniatura de vídeo (TikTok e downloads).
export const cartaoVideo = (legenda = cfg.nomeBot) => base({
  videoMessage: { caption: legenda, mimetype: 'video/mp4', seconds: 1, jpegThumbnail: BANNER }
})

// Cartão com o logótipo do modelo de IA (icones/<alias>.jpg). Para trocar um logótipo, substitui o ficheiro.
export const cartaoModelo = (alias, nome) => {
  let logo = BANNER
  try { logo = fs.readFileSync(new URL(`./icones/${alias}.jpg`, import.meta.url)) } catch {}
  return base({ imageMessage: { caption: nome, mimetype: 'image/jpeg', jpegThumbnail: logo } })
}

// Cartão de localização com o nome do bot ou do site oficial.
export const cartaoLocalizacao = (nome = cfg.nomeBot, endereco = cfg.site) => base({
  locationMessage: { degreesLatitude: -25.9655, degreesLongitude: 32.5832, name: nome, address: endereco }
})

// Cartão de contacto (vCard) com o nome e o número do dono.
export const cartaoContacto = (nome = cfg.donoNome, numero = cfg.numerosDonos[0]) => {
  const n = String(numero).replace(/\D/g, '')
  return base({
    contactMessage: {
      displayName: nome,
      vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${nome}\nTEL;type=CELL;type=VOICE;waid=${n}:+${n}\nEND:VCARD`
    }
  })
}
