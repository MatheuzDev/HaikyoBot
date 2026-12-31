// /setbv1, /setbv2, /setsaiu1, /setsaiu2: define os fundos dos cartazes (responde a uma imagem).
// /adeus1, /adeus2: testam o cartaz de saída sem ninguém sair de verdade.
//   adeus1 -> o texto vai escrito no próprio cartaz (imagem).
//   adeus2 -> o cartaz vai só com o fundo, e o texto vai na legenda da mensagem (podes copiar).
import fs from 'fs'
import path from 'path'
import pino from 'pino'
import { downloadMediaMessage } from 'baileys'
import { caixaCrua, sucesso } from '../estilo.js'
import { desembrulhar, mencao } from '../util.js'
import { gerarCartaz, guardarFundo } from '../cartaz.js'

const logger = pino({ level: 'silent' })
const COMANDOS = ['setbv1', 'setbv2', 'setsaiu1', 'setsaiu2', 'adeus1', 'adeus2']
const SLOT = { setbv1: 'bv1', setbv2: 'bv2', setsaiu1: 'saiu1', setsaiu2: 'saiu2' }

async function imagemCitadaOuAtual(ctx) {
  const atual = desembrulhar(ctx.msg).imageMessage ? desembrulhar(ctx.msg) : null
  const citada = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  const fonte = atual || (citada?.imageMessage ? citada : null)
  if (!fonte) return null
  const key = atual
    ? { remoteJid: ctx.jid, id: ctx.m.key.id, participant: ctx.m.key.participant, fromMe: false }
    : { remoteJid: ctx.jid, id: ctx.info.stanzaId, participant: ctx.info.participant, fromMe: false }
  return downloadMediaMessage({ key, message: fonte }, 'buffer', {}, { logger, reuploadRequest: ctx.sock.updateMediaMessage })
}

export async function executar(ctx) {
  const { cmd, grupo: ehGrupo, admin, dono, jid, sock, eu, meta, m, responder, erro } = ctx
  if (!COMANDOS.includes(cmd)) return false

  if (!ehGrupo) { await erro('Este comando só funciona em grupos.'); return true }
  if (!admin && !dono) { await erro('Apenas administradores têm acesso a este comando.'); return true }

  if (SLOT[cmd]) {
    const buffer = await imagemCitadaOuAtual(ctx)
    if (!buffer?.length) {
      await erro(`Manda ou responde a uma imagem com /${cmd} para a guardar como fundo.`)
      return true
    }
    await guardarFundo(jid, SLOT[cmd], buffer)
    const tipo = cmd.startsWith('setbv') ? 'boas-vindas' : 'saída'
    const slotNum = cmd.slice(-1)
    await responder(sucesso(`Fundo ${slotNum} de ${tipo} guardado. Usa ${cmd.startsWith('setbv') ? '/adeus1 ou /adeus2' : '/adeus1 ou /adeus2'} ou aguarda a próxima entrada/saída para ver.`))
    return true
  }

  // adeus1 / adeus2: demonstração do cartaz de saída, sem ninguém sair.
  const foto = await sock.profilePictureUrl(eu, 'image').catch(() => null)
  const fotoBuf = foto ? await fetch(foto).then(r => r.arrayBuffer()).then(b => Buffer.from(b)).catch(() => null) : null
  const numero = meta?.participants?.length
  const slot = cmd === 'adeus1' ? 'saiu1' : 'saiu2'

  if (cmd === 'adeus1') {
    const imagem = await gerarCartaz('saida', {
      jid, slot, foto: fotoBuf, nome: m.pushName || 'Alguém', titulo: 'Saiu do grupo', numero
    })
    await sock.sendMessage(jid, { image: imagem }, { quoted: m })
    return true
  }

  // adeus2: fundo sem texto embutido; o texto vai na legenda (copiável).
  const imagem = await gerarCartaz('saida', { jid, slot, foto: null, titulo: '', numero: undefined })
  await sock.sendMessage(jid, {
    image: imagem,
    caption: caixaCrua('Até breve', `${mencao(eu)} ${('saiu do grupo. 🤍')}`)
  }, { quoted: m, mentions: [eu] })
  return true
}
