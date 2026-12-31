// Erros no formato "resposta interativa" do WhatsApp ("Resposta recebida · Ver resposta").
// O detalhe técnico fica só no terminal; no chat vai o motivo e, nos erros técnicos, o código.
import { generateWAMessageFromContent } from 'baileys'

const TIPOS = [
  ['101', /falta (configurar|a variável)|configura |api_key|_token|chave/i, 'Serviço ainda não configurado'],
  ['102', /timeout|timed out|aborted|demorou/i, 'O serviço demorou demasiado'],
  ['103', /429|quota|rate.?limit|too many|limite de pedidos/i, 'Limite de pedidos atingido'],
  ['107', /administrador|forbidden|not-authorized|403|permiss/i, 'Falta permissão para isto'],
  ['104', /modelo|gemini|unorouter|workers ai/i, 'Modelo não disponível'],
  ['105', /fetch failed|ENOTFOUND|ECONN|HTTP 5\d\d|network|indisponível/i, 'Sem ligação ao serviço'],
  ['106', /media|vídeo|áudio|figurinha|imagem|link|plataforma|yt-dlp|comprim|capítulo|manga|pinterest|página/i, 'Ficheiro ou link não aceite']
]

// Frases escritas pelo próprio bot (uso e permissões): aparecem tal como estão.
const DO_BOT = /^(Este comando|Este grupo|Usa |Menu |O menu |Indica|Escreve|Responde|Marca |Não é possível|Só |Apenas |Acesso |Membros |Esse |Essa |Esses |O vídeo é grande|Cor não|Pedido de|Nenhum|Verifica )/

// Letra monoespaçada em negrito.
const mono = t => [...String(t).normalize('NFD')].map(c => {
  const n = c.codePointAt(0)
  if (n >= 65 && n <= 90) return String.fromCodePoint(0x1D670 + n - 65)
  if (n >= 97 && n <= 122) return String.fromCodePoint(0x1D68A + n - 97)
  if (n >= 48 && n <= 57) return String.fromCodePoint(0x1D7F6 + n - 48)
  return c
}).join('')

export function textoErro(mensagem) {
  if (DO_BOT.test(mensagem)) return mono(mensagem)
  const [codigo, , motivo] = TIPOS.find(t => t[1].test(mensagem)) || ['100', null, 'Algo correu mal']
  console.error(`[HKY-${codigo}]`, mensagem)
  return mono(`${motivo} (HKY-${codigo})`)
}

export async function enviarErro(sock, jid, m, mensagem, responder) {
  const texto = textoErro(mensagem)
  try {
    const msg = generateWAMessageFromContent(jid, {
      interactiveResponseMessage: {
        body: { text: texto, format: 0 },
        nativeFlowResponseMessage: { name: 'galaxy_message', paramsJson: '{}', version: 3 },
        contextInfo: { stanzaId: m.key.id, participant: m.key.participant || m.key.remoteJid, quotedMessage: m.message }
      }
    }, { userJid: sock.user.id })
    await sock.relayMessage(jid, msg.message, { messageId: msg.key.id })
  } catch (e) {
    console.error('[erros]', e.message)
    await responder(texto)
  }
}
