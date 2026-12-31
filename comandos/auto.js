import { caixaCrua, estilizar } from '../estilo.js'
import { grupoSeguro } from '../estado.js'
import { ehVisualizacaoUnica, mencao } from '../util.js'
import { TIPOS } from '../tipos.js'
import { revelarMensagem } from './revelar.js'
import { gerarCartaz } from '../cartaz.js'

const atividade = new Map()

// Flood: mais de 6 mensagens em 10 s. Repetição: o mesmo texto 3 vezes em 60 s.
function ritmo(chave, texto) {
  const agora = Date.now()
  const lista = (atividade.get(chave) || []).filter(x => agora - x.hora < 60000)
  lista.push({ hora: agora, texto })
  atividade.set(chave, lista.slice(-20))
  if (atividade.size > 2000) atividade.delete(atividade.keys().next().value)
  return {
    flood: lista.filter(x => agora - x.hora < 10000).length > 6,
    repetida: !!texto && lista.filter(x => x.texto === texto).length >= 3
  }
}

export async function moderar(ctx) {
  const { sock, m, msg, texto, jid, grupo, admin, dono } = ctx
  if (!grupo || admin || dono || m.key.fromMe) return false

  const config = grupoSeguro(jid)
  if (!config) return false

  const autor = m.key.participant || jid
  const silenciado = config.mute?.includes(autor)
  const tipoBloqueado = Object.entries(TIPOS).some(([chave, tipos]) =>
    config.on[chave] && tipos.some(t => msg[t]))
  const linkProibido = (config.on.antilinkgp && /chat\.whatsapp\.com\//i.test(texto))
    || (config.on.antilinkhard && /(https?:\/\/|www\.)/i.test(texto))
  const marcouTodos = config.on.antitodos
    && (msg.extendedTextMessage?.contextInfo?.mentionedJid?.length || 0) > 15
  const visualizacaoUnica = config.on.antiviewonce && ehVisualizacaoUnica(m.message)

  const { flood, repetida } = ritmo(`${jid}:${autor}`, texto)
  const contexto = Object.values(msg).find(v => v?.contextInfo)?.contextInfo
  const abuso = (config.on.antiflood && flood)
    || (config.on.antirepeat && repetida)
    || (config.on.antitag && contexto?.mentionedJid?.length)
    || (config.on.antichannel && (contexto?.forwardedNewsletterMessageInfo || msg.newsletterAdminInviteMessage))

  if (!abuso && !silenciado && !tipoBloqueado && !linkProibido && !marcouTodos && !visualizacaoUnica) return false

  await sock.sendMessage(jid, { delete: m.key }).catch(() => {})
  return true
}

export async function revelarAutomatico(ctx) {
  const { sock, m, jid, grupo } = ctx
  if (!grupo || !ehVisualizacaoUnica(m.message)) return false
  const config = grupoSeguro(jid)
  if (!config?.on.autorevelar) return false

  try {
    await revelarMensagem(sock, ctx, m.message, {
      id: m.key.id,
      participant: m.key.participant || jid
    })
    return true
  } catch (e) {
    console.error('[autorevelar]', e.message)
    return false
  }
}

export async function boasVindas(sock, evento) {
  const { id, participants, action } = evento || {}
  if (!id || !['add', 'remove'].includes(action)) return
  const config = grupoSeguro(id)
  if (!config?.on.bemvindo) return

  const entrada = estilizar('Bem-vindo(a) ao grupo, @user. Lê as regras e apresenta-te. 🤍')
  const saida = `@user ${estilizar('saiu do grupo. 🤍')}`
  const meta = await sock.groupMetadata(id).catch(() => null)
  const numero = meta?.participants?.length

  for (const p of participants) {
    const alvo = typeof p === 'string' ? p : p.id
    const base = action === 'add' ? (config.bv || entrada) : (config.saiu || saida)
    const texto = caixaCrua(action === 'add' ? 'Boas-vindas' : 'Até breve', base.replaceAll('@user', mencao(alvo)))
    const fotoUrl = await sock.profilePictureUrl(alvo, 'image').catch(() => null)
    const fotoBuf = fotoUrl ? await fetch(fotoUrl).then(r => r.arrayBuffer()).then(b => Buffer.from(b)).catch(() => null) : null
    // Alterna entre os dois fundos guardados (bv1/bv2 ou saiu1/saiu2), para variar o visual.
    const slot = (action === 'add' ? 'bv' : 'saiu') + (Math.random() < 0.5 ? '1' : '2')
    let imagem
    try {
      imagem = await gerarCartaz(action === 'add' ? 'bv' : 'saida', {
        jid: id, slot, foto: fotoBuf, nome: alvo.split('@')[0],
        titulo: action === 'add' ? 'Bem-vindo(a)!' : 'Saiu do grupo', numero
      })
    } catch (e) {
      console.error('[cartaz]', e.message)
    }
    const corpo = imagem ? { image: imagem, caption: texto } : fotoUrl ? { image: { url: fotoUrl }, caption: texto } : { text: texto }
    await sock.sendMessage(id, { ...corpo, mentions: [alvo] }).catch(() => {})
  }
}
