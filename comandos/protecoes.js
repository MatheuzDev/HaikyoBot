// Proteções de grupo: conteúdo, ritmo, membros, definições, edições e chamadas.
import fs from 'fs'
import path from 'path'
import { caixa, sucesso } from '../estilo.js'
import { grupo, grupoSeguro, salvarGrupos, prefs, salvarPrefs } from '../estado.js'
import { desembrulhar, textoDe, mesmo, mencao, soDigitos } from '../util.js'
import cfg, { listaDonos } from '../config.js'
import { obterMensagem } from './antidelete.js'

const DONOS = listaDonos(cfg)
const DDI_PADRAO = ['258', '244', '351', '55']
const DADOS_GRUPO = ['antichangename', 'antichangesubject', 'antichangedesc', 'antichangepic', 'antichangeinfo', 'antichangesettings', 'antichangepermissions']

export const PROTECOES_EXTRA = [
  ...DADOS_GRUPO,
  'antidemote', 'antikick', 'antipromote', 'antiremove', 'antileave', 'antiadd', 'antijoin', 'antikickall', 'antidemoteall', 'antipromoteall', 'antiraid', 'antifake',
  'antiedit', 'antibot', 'antibug', 'antivirus', 'antivirusfile', 'antiscam', 'antiphishing', 'antiprivacy', 'antigroup', 'antibroadcast',
  'antinsfw', 'antiporn', 'antigore', 'antinsult', 'antiprofanity',
  'antispammsg', 'antispamsticker', 'antispamimage', 'antispamvideo', 'antispamdoc', 'antifloodtag', 'antifloodlink', 'antifloodmedia'
]

const IMPOSSIVEIS = {
  antichangeowner: 'O WhatsApp não deixa terceiros mudar nem repor o criador do grupo.',
  antideletegc: 'No WhatsApp não existe “apagar grupo” por outro membro, por isso não há nada a bloquear.'
}

// ---------- Conteúdo ----------
const PERIGOSOS = /\.(apk|xapk|exe|msi|bat|cmd|scr|com|pif|vbs|js|jar|ps1|sh)$/i
const ADULTO = /\b(porn[oô]?|porno|xvideos|xnxx|pornhub|redtube|nudes?|hentai|onlyfans|sexo expl[ií]cito)\b/i
const GORE = /\b(gore|bestgore|liveleak|decapita\w*|esquartej\w*)\b/i
const INSULTOS = /(^|[^\p{L}])(caralho|porra|merda|puta|fdp|filho da puta|vai se foder|fode-se|foda-se|corno|otário|otario|idiota|imbecil|arrombado|cabrão|cabrao)(?![\p{L}])/iu
const GOLPE = /(ganh[ea]\s+(dinheiro|r\$|\d+\s*(mt|mzn))|renda (extra )?garantida|investimento garantido|duplic\w+ (o )?(teu|seu) dinheiro|pr[eé]mio.*clica|clica.*pr[eé]mio|envia(r)? o c[oó]digo|c[oó]digo de verifica[cç][aã]o)/i
const PHISHING = /https?:\/\/(\d{1,3}(\.\d{1,3}){3}|[^\s/]*xn--|[^\s/]*@|[^\s/]*(whatsapp|mpesa|emola|paypal|facebook|instagram)[^\s/]*\.(xyz|top|tk|ml|ga|cf|click|info))/i

const contextoDe = msg => Object.values(msg).find(v => v?.contextInfo)?.contextInfo || {}

const janelas = new Map()
// Conta acontecimentos por chave numa janela de tempo.
function contar(chave, janela = 30000, quantos = 1) {
  const agora = Date.now()
  const lista = (janelas.get(chave) || []).filter(h => agora - h < janela)
  for (let i = 0; i < quantos; i++) lista.push(agora)
  janelas.set(chave, lista.slice(-50))
  if (janelas.size > 3000) janelas.delete(janelas.keys().next().value)
  return lista.length
}

export async function moderarExtra(ctx) {
  const { sock, m, msg, texto, jid, grupo: ehGrupo, admin, dono, eu } = ctx
  if (!ehGrupo) return false
  const config = grupoSeguro(jid)
  if (!config) return false
  if (DADOS_GRUPO.some(k => config.on[k]) && !config.snap) await fotografar(sock, jid).catch(() => {})
  if (admin || dono || m.key.fromMe) return false

  const on = config.on
  const c = contextoDe(msg)
  const mencoes = c.mentionedJid?.length || 0
  const ficheiro = msg.documentMessage?.fileName || ''
  const temLink = /(https?:\/\/|www\.)/i.test(texto)
  const media = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'].some(t => msg[t])
  const k = `${jid}:${eu}`
  const rapido = (nome, condicao, max) => on[nome] && condicao && contar(`${nome}:${k}`) > max

  const bloquear =
    (on.antibot && /^BAE5[0-9A-F]{12}$/.test(m.key.id || ''))
    || (on.antibug && (texto.length > 8000 || mencoes > 100 || /[\u0300-\u036f]{30,}/.test(texto)))
    || ((on.antivirus || on.antivirusfile) && PERIGOSOS.test(ficheiro))
    || (on.antiscam && GOLPE.test(texto))
    || ((on.antiphishing || on.antivirus) && PHISHING.test(texto))
    || (on.antiprivacy && (/(\+?\d[\s-]?){9,}/.test(texto.replace(/https?:\S+|@\d+/g, '')) || msg.contactMessage || msg.contactsArrayMessage))
    || (on.antigroup && (msg.groupInviteMessage || msg.groupMentionedMessage || c.groupMentions?.length))
    || (on.antibroadcast && (c.forwardingScore >= 5 || c.forwardedNewsletterMessageInfo))
    || ((on.antinsfw || on.antiporn) && ADULTO.test(`${texto} ${ficheiro}`))
    || ((on.antinsfw || on.antigore) && GORE.test(`${texto} ${ficheiro}`))
    || ((on.antinsult || on.antiprofanity) && INSULTOS.test(texto))
    || rapido('antispammsg', true, 8)
    || rapido('antispamsticker', msg.stickerMessage, 3)
    || rapido('antispamimage', msg.imageMessage, 4)
    || rapido('antispamvideo', msg.videoMessage, 3)
    || rapido('antispamdoc', msg.documentMessage, 3)
    || rapido('antifloodtag', mencoes, 3)
    || rapido('antifloodlink', temLink, 2)
    || rapido('antifloodmedia', media, 5)

  if (!bloquear) return false
  await sock.sendMessage(jid, { delete: m.key }).catch(() => {})
  return true
}

// ---------- Membros ----------
const idDe = p => (typeof p === 'string' ? p : p?.id)
const telefoneDe = p => {
  const n = typeof p === 'string' ? p : p?.phoneNumber || p?.id
  return String(n || '').endsWith('@lid') ? '' : soDigitos(n)
}
const eBot = (sock, j) => mesmo(j, sock.user?.id) || mesmo(j, sock.user?.lid)

// Quem pode mexer sem ser revertido: o bot, os donos do bot e o criador do grupo.
function autorizado(sock, meta, ...ids) {
  return ids.filter(Boolean).some(a => eBot(sock, a)
    || DONOS.some(n => mesmo(a, n))
    || mesmo(a, meta?.owner) || mesmo(a, meta?.ownerPn)
    || meta?.participants?.some(p => mesmo(a, p.id) && DONOS.some(n => mesmo(p.phoneNumber, n))))
}

export async function participantes(sock, evento) {
  const { id: jid, participants = [], action, author, authorPn } = evento || {}
  const config = grupoSeguro(jid)
  if (!config) return
  const on = config.on
  if (!PROTECOES_EXTRA.some(k => on[k])) return
  const meta = await sock.groupMetadata(jid).catch(() => null)
  const livre = autorizado(sock, meta, author, authorPn)
  const alvos = participants.map(idDe).filter(j => j && !eBot(sock, j))
  if (!alvos.length) return
  const agir = (quem, acao) => sock.groupParticipantsUpdate(jid, quem, acao).catch(e => console.error('[proteção]', acao, e.message))
  const emMassa = nome => on[nome] && !livre && author && contar(`${nome}:${jid}:${author}`, 60000, alvos.length) >= 3

  if (action === 'add') {
    if (on.antiraid && contar(`raid:${jid}`, 60000, alvos.length) >= 5) {
      await sock.groupSettingUpdate(jid, 'announcement').catch(() => {})
      await sock.sendMessage(jid, { text: caixa('Anti-raid', 'Muitas entradas seguidas: grupo fechado. Um admin reabre com /abrir.') })
    }
    if (on.antijoin && !livre) return agir(alvos, 'remove')
    if (on.antiadd && !livre && author && !alvos.some(a => mesmo(a, author))) return agir(alvos, 'remove')
    if (on.antifake) {
      const ddis = config.ddi?.length ? config.ddi : DDI_PADRAO
      const falsos = participants.filter(p => {
        const n = telefoneDe(p)
        return n && !eBot(sock, idDe(p)) && !DONOS.includes(n) && !ddis.some(d => n.startsWith(d))
      }).map(idDe)
      if (falsos.length) await agir(falsos, 'remove')
    }
    return
  }

  if (livre) return
  if (action === 'remove') {
    const saiuSozinho = alvos.length === 1 && mesmo(alvos[0], author)
    if (saiuSozinho) { if (on.antileave) await agir(alvos, 'add'); return }
    if (emMassa('antikickall')) await agir([author], 'demote')
    if (on.antikick || on.antiremove || on.antikickall) await agir(alvos, 'add')
  } else if (action === 'promote') {
    if (emMassa('antipromoteall')) await agir([author], 'demote')
    if (on.antipromote || on.antipromoteall) await agir(alvos, 'demote')
  } else if (action === 'demote') {
    if (emMassa('antidemoteall')) await agir([author], 'demote')
    if (on.antidemote || on.antidemoteall) await agir(alvos, 'promote')
  }
}

// ---------- Definições do grupo ----------
const fotoDe = jid => path.resolve('dados', `foto-${jid.replace(/\W/g, '_')}.jpg`)

async function guardarFoto(sock, jid) {
  const url = await sock.profilePictureUrl(jid, 'image').catch(() => null)
  if (!url) return
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (r.ok) fs.writeFileSync(fotoDe(jid), Buffer.from(await r.arrayBuffer()))
}

export async function fotografar(sock, jid) {
  const meta = await sock.groupMetadata(jid)
  grupo(jid).snap = {
    subject: meta.subject, desc: meta.desc || '', announce: !!meta.announce, restrict: !!meta.restrict,
    memberAddMode: !!meta.memberAddMode, joinApprovalMode: !!meta.joinApprovalMode
  }
  salvarGrupos()
  await guardarFoto(sock, jid)
}

export async function definicoes(sock, atualizacoes) {
  for (const u of atualizacoes || []) {
    const config = grupoSeguro(u.id)
    if (!config?.snap || !DADOS_GRUPO.some(k => config.on[k])) continue
    const meta = await sock.groupMetadata(u.id).catch(() => null)
    const livre = autorizado(sock, meta, u.author, u.authorPn)
    const on = config.on
    const tudo = on.antichangeinfo
    const regras = [
      ['subject', tudo || on.antichangename || on.antichangesubject, v => sock.groupUpdateSubject(u.id, v)],
      ['desc', tudo || on.antichangedesc, v => sock.groupUpdateDescription(u.id, v)],
      ['announce', on.antichangesettings, v => sock.groupSettingUpdate(u.id, v ? 'announcement' : 'not_announcement')],
      ['restrict', on.antichangesettings || on.antichangepermissions, v => sock.groupSettingUpdate(u.id, v ? 'locked' : 'unlocked')],
      ['memberAddMode', on.antichangepermissions, v => sock.groupMemberAddMode(u.id, v ? 'all_member_add' : 'admin_add')],
      ['joinApprovalMode', on.antichangepermissions, v => sock.groupJoinApprovalMode(u.id, v ? 'on' : 'off')]
    ]
    for (const [campo, ativo, repor] of regras) {
      if (u[campo] === undefined) continue
      const novo = typeof config.snap[campo] === 'boolean' ? !!u[campo] : u[campo] || ''
      if (novo === config.snap[campo]) continue
      if (ativo && !livre) await repor(config.snap[campo]).catch(e => console.error('[proteção]', campo, e.message))
      else config.snap[campo] = novo
    }
    salvarGrupos()
  }
}

// A troca de foto chega como mensagem de sistema (GROUP_CHANGE_ICON = 22).
export async function fotoMudou(sock, m) {
  const jid = m.key?.remoteJid
  const config = grupoSeguro(jid)
  if (!config || !(config.on.antichangepic || config.on.antichangeinfo)) return
  const meta = await sock.groupMetadata(jid).catch(() => null)
  if (autorizado(sock, meta, m.key.participant, m.key.participantAlt)) return guardarFoto(sock, jid)
  if (fs.existsSync(fotoDe(jid))) await sock.updateProfilePicture(jid, fs.readFileSync(fotoDe(jid)))
}

// ---------- Mensagens editadas ----------
export async function edicao(sock, m) {
  const p = m.message?.protocolMessage || m.message?.editedMessage?.message?.protocolMessage
  if (!p?.editedMessage) return false
  const jid = m.key.remoteJid
  if (!grupoSeguro(jid)?.on.antiedit) return true
  const antes = obterMensagem(p.key?.id)
  if (!antes || m.key.fromMe) return true
  const original = textoDe(antes.mensagem)
  const novo = textoDe(desembrulhar(p.editedMessage))
  if (original && original !== novo) {
    await sock.sendMessage(jid, { text: caixa('Mensagem editada', `Autor: ${mencao(antes.autor)}`, `Antes: ${original}`, `Depois: ${novo}`), mentions: [antes.autor] })
  }
  return true
}

// ---------- Chamadas ----------
export async function chamadas(sock, lista) {
  if (!prefs.antiChamada) return
  for (const c of lista || []) {
    if (c.status !== 'offer' || DONOS.some(n => mesmo(c.from, n) || mesmo(c.callerPn, n))) continue
    await sock.rejectCall(c.id, c.from).catch(e => console.error('[chamada]', e.message))
    await sock.sendMessage(c.from, { text: 'O bot não atende chamadas.' }).catch(() => {})
  }
}

// ---------- Comandos (o on/off normal continua a ser tratado pelo catálogo) ----------
export async function executar(ctx) {
  const { cmd, args, jid, sock, admin, dono, responder, erro, grupo: ehGrupo } = ctx
  const valor = (args[0] || '').toLowerCase()

  if (IMPOSSIVEIS[cmd]) { await responder(caixa(cmd, IMPOSSIVEIS[cmd])); return true }

  if (cmd === 'antispamcall') {
    if (!dono) await erro('Acesso restrito ao dono do bot.')
    else if (!['on', 'off'].includes(valor)) await erro('Usa antispamcall on ou off.')
    else {
      prefs.antiChamada = valor === 'on'
      salvarPrefs()
      await responder(sucesso(`Rejeição de chamadas: ${valor === 'on' ? 'ativada' : 'desativada'} (vale para todo o bot).`))
    }
    return true
  }

  if (!ehGrupo || !(admin || dono)) return false
  if (cmd === 'antifake' && /\d/.test(valor)) {
    const ddi = args.join(',').split(',').map(x => x.replace(/\D/g, '')).filter(Boolean)
    grupo(jid).ddi = ddi
    grupo(jid).on.antifake = true
    salvarGrupos()
    await responder(sucesso(`Anti-fake ativo. Indicativos permitidos: ${ddi.join(', ')}`))
    return true
  }
  // Ao ligar uma proteção de definições, guarda o estado atual para o poder repor.
  if (DADOS_GRUPO.includes(cmd) && valor === 'on') await fotografar(sock, jid).catch(e => console.error('[proteção]', e.message))
  return false
}
