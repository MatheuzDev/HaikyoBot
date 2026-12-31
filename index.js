import './env.js'
import {
  makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, proto
} from 'baileys'
import pino from 'pino'
import os from 'os'
import { enviar, cartaoAdmin, cartaoEvento, cartaoPerfil } from './visual.js'
import { enviarMenu, categoriaDe, categoriaDoComando, menusDesligados } from './menu-novo.js'
import { perguntaCriador, responderCriador } from './identidade.js'
import { PROTECAO_REAL } from './atalhos.js'
import { AUTOMACOES } from './tipos.js'
import cfg, { listaDonos } from './config.js'
import { ATALHOS, curto } from './atalhos.js'
import { caixa, caixaCrua, estilizar, b, mini, linha, titulo, FECHO, falha, sucesso, aviso, MARCA } from './estilo.js'
import { menus, ACOES, FICHAS, DOWNLOADS } from './menus.js'
import { prefixo, prefixosAtivos, prefs, salvarPrefs, grupo, grupoSeguro } from './estado.js'
import { desembrulhar, textoDe, mesmo, mencao, ehVisualizacaoUnica } from './util.js'
import * as auto from './comandos/auto.js'
import * as extras from './comandos/extras.js'
import * as revelar from './comandos/revelar.js'
import * as antidelete from './comandos/antidelete.js'
import * as ia from './comandos/ia.js'
import * as tema from './comandos/tema.js'
import * as media from './comandos/media.js'
import * as agentes from './comandos/agentes.js'
import * as publicas from './comandos/publicas.js'
import * as menumedia from './comandos/menumedia.js'
import * as cartazes from './comandos/cartazes.js'
import * as aluguel from './comandos/aluguel.js'
import * as protecoes from './comandos/protecoes.js'
import * as figurinhas from './comandos/figurinhas.js'
import * as utilidades from './comandos/utilidades.js'
import * as devchat from './comandos/devchat.js'
import { enviarErro } from './erros.js'
import { cartaoLocalizacao, cartaoContacto } from './cartoes.js'
import { executarCatalogo, downloadsCatalogo, menusCatalogo } from './catalogo.js'
import { verificarLicenca } from './licenca.js'

verificarLicenca()

const logger = pino({ level: 'silent' })
const DONOS = listaDonos(cfg)
const REVOKE = proto?.Message?.ProtocolMessage?.Type?.REVOKE ?? 0
// Número que lê o código de ligação (só dígitos, como o WhatsApp espera).
const numeroBot = String(cfg.numeroBot || '').replace(/\D/g, '')
// O WhatsApp recusa pedidos repetidos ("rate-overlimit"): no máximo um pedido por hora.
const ESPERA_PEDIDO = 60 * 60 * 1000
let ultimoPedido = 0
const cacheMeta = new Map()
// Comandos que ficam à espera do link/texto na mensagem seguinte.
const PEDEM = /^(play|song|music|mp3|mp4|dl|ytmp3|ytmp4|ytdl|tiktok|ttkaud|ttkvid|fbdl|ig|pinterest|ytsearch|imagem|gemini|claude|claudecode|gpt|qwen|deepseek|kimi|mistral|nemotron|minimax|muse|luna|hy4|logo.*|.*cover|.*banner)$/
const pendentes = new Map()
const botoesLigados = jid => !prefs.semBotoes?.[jid]

async function metadados(sock, jid) {
  const agora = Date.now()
  const guardado = cacheMeta.get(jid)
  if (guardado && agora - guardado.hora < 20000) return guardado.meta
  const meta = await sock.groupMetadata(jid).catch(() => null)
  cacheMeta.set(jid, { meta, hora: agora })
  if (cacheMeta.size > 200) cacheMeta.delete(cacheMeta.keys().next().value)
  return meta
}

async function ligar() {
  const { state, saveCreds } = await useMultiFileAuthState('sessao')
  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    markOnlineOnConnect: true,
    syncFullHistory: false
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    // O código de ligação pede-se quando o Baileys emite o QR (é o sinal de que o
    // servidor está pronto) e no máximo uma vez por hora: pedidos repetidos a cada
    // reconexão são recusados pelo WhatsApp com "rate-overlimit" (HTTP 429).
    if (qr && !state.creds.registered && Date.now() - ultimoPedido > ESPERA_PEDIDO) {
      ultimoPedido = Date.now()
      try {
        console.log('Código de ligação:', await sock.requestPairingCode(numeroBot))
        console.log('Abre o WhatsApp > Dispositivos ligados > Ligar com número de telefone e escreve o código.')
      } catch (e) {
        console.error('Não consegui gerar o código de ligação:', e.message)
        if (/rate-overlimit/i.test(e.message)) {
          console.error('O WhatsApp limitou os pedidos. Só volto a pedir o código dentro de 1 hora.')
        }
      }
    }
    if (connection === 'open') console.log(`${cfg.marca} ${cfg.nomeBot} ligado`)
    if (connection === 'close') {
      const codigo = lastDisconnect?.error?.output?.statusCode
      if (codigo === DisconnectReason.loggedOut) {
        console.log('Sessão terminada. Apaga a pasta sessao e volta a ligar.')
      } else if (!state.creds.registered && ultimoPedido) {
        // Sem ligação feita: reconectar depressa só multiplica os pedidos ao
        // WhatsApp e prolonga o bloqueio. Volta a tentar devagar.
        console.log('Ainda sem ligação. A tentar novamente dentro de 1 minuto...')
        setTimeout(ligar, 60000)
      } else {
        setTimeout(ligar, 2000)
      }
    }
  })

  sock.ev.on('group-participants.update', evento => {
    cacheMeta.delete(evento?.id)
    protecoes.participantes(sock, evento).catch(e => console.error('[proteções]', e.message))
    return auto.boasVindas(sock, evento).catch(e => console.error('[boasVindas]', e.message))
  })

  sock.ev.on('groups.update', lista => protecoes.definicoes(sock, lista).catch(e => console.error('[proteções]', e.message)))
  sock.ev.on('call', lista => protecoes.chamadas(sock, lista).catch(e => console.error('[chamada]', e.message)))

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const m of messages) {
      if (type === 'notify' && m.messageStubType === 22) {
        await protecoes.fotoMudou(sock, m).catch(e => console.error('[foto]', e.message))
      }
      if (!m.message) continue

      const apagada = m.message.protocolMessage
      if (apagada && apagada.type === REVOKE) {
        await antidelete.restaurarMensagem(sock, m, apagada.key)
          .catch(e => console.error('[antidelete]', e.message))
        continue
      }

      if (type !== 'notify') continue
      try {
        if (await protecoes.edicao(sock, m)) continue
        await tratar(sock, m)
      } catch (e) {
        console.error('[tratar]', e.message)
      }
    }
  })

  return sock
}

async function tratar(sock, m) {
  const jid = m.key.remoteJid
  if (!jid || jid === 'status@broadcast') return

  const msg = desembrulhar(m.message)
  const texto = textoDe(msg).trim()
  const ehGrupo = jid.endsWith('@g.us')
  const meta = ehGrupo ? await metadados(sock, jid) : null
  const eu = m.key.participant || jid
  const candidatos = [eu, m.key.participantAlt, m.key.remoteJidAlt, m.key.participantPn, m.key.senderPn].filter(Boolean)
  const admin = !!meta?.participants?.find(p =>
    candidatos.some(c => mesmo(c, p.id)) || candidatos.some(c => mesmo(c, p.phoneNumber)))?.admin
  const dono = !!m.key.fromMe || candidatos.some(c => DONOS.some(n => mesmo(c, n)))
  const info = msg.extendedTextMessage?.contextInfo
    || msg.imageMessage?.contextInfo
    || msg.videoMessage?.contextInfo
    || msg.documentMessage?.contextInfo
    || msg.audioMessage?.contextInfo
  const alvo = info?.mentionedJid?.[0] || info?.participant || null

  const responder = (t, opcoes = {}) => {
    const restrito = /Apenas administradores|Apenas o dono|restrito ao dono/.exec(t)
    return enviar(sock, jid, m, t, {
      cartao: restrito
        ? cartaoAdmin(/dono/.test(restrito[0]) ? 'Apenas O Dono Tem Acesso' : 'Apenas Administradores Têm Acesso')
        : undefined,
      ...opcoes
    })
  }
  const erro = t => enviarErro(sock, jid, m, String(t), responder)

  const ctx = { sock, m, msg, jid, texto, grupo: ehGrupo, meta, admin, dono, eu, info, alvo, responder, erro }

  if (ehVisualizacaoUnica(m.message)) revelar.guardarVisualizacao(sock, m).catch(() => {})
  if (ehGrupo && (grupoSeguro(jid)?.on.antidelete || grupoSeguro(jid)?.on.antiedit)) antidelete.guardarMensagem(m, m.message, jid)

  if (await auto.moderar(ctx)) return
  if (await protecoes.moderarExtra(ctx)) return
  if (await auto.revelarAutomatico(ctx)) return
  // Grupo com o bot desligado ou banido: só o dono (e admins, para voltar a ligar) passam.
  const estadoGrupo = ehGrupo ? grupoSeguro(jid) : null
  if (!dono && estadoGrupo?.banido) return
  if (!dono && estadoGrupo?.desligado && !(admin && /^\S?bot\s+on$/i.test(texto))) return
  if (await media.autoDownload(ctx)) return

  if (!texto) return

  if (texto.toLowerCase() === 'prefixo') {
    return enviar(sock, jid, m, `🪷┆°ஐ🤍 : ${mini('use para comandos')}`, {
      cartao: await cartaoPerfil(sock, eu, `〔💮〕- ${mini('prefixo')} 『 ${prefixo()} 』`)
    })
  }
  const usado = prefixosAtivos().slice().sort((a, z) => z.length - a.length).find(p => texto.startsWith(p))
  if (!usado) {
    const [primeira, segunda, ...mais] = texto.toLowerCase().split(/\s+/)
    if (primeira === 'menu' && !mais.length && (!segunda || categoriaDe(segunda))) return enviarMenu(ctx, segunda, botoesLigados(jid))
    if (!ehGrupo && !m.key.fromMe && perguntaCriador(texto)) return responderCriador(ctx)
    const chave = `${jid}:${eu}`
    const espera = pendentes.get(chave)
    if (!espera) return
    pendentes.delete(chave)
    if (Date.now() - espera.hora > 120000) return
    return despachar({ ...ctx, cmd: espera.cmd, args: texto.split(/\s+/), resto: texto, prefixoUsado: prefixo() })
  }

  const partes = texto.slice(usado.length).trim().split(/\s+/).filter(Boolean)
  const nome = (partes.shift() || '').toLowerCase()
  if (!nome) return
  const cmd = Object.hasOwn(ATALHOS, nome) ? ATALHOS[nome] : nome
  // Texto depois do comando, com as quebras de linha originais.
  const resto = texto.slice(usado.length).trim().replace(/^\S+\s*/, '')

  try {
    pendentes.delete(`${jid}:${eu}`)
    if (!partes.length && PEDEM.test(cmd) && !info?.quotedMessage) pendentes.set(`${jid}:${eu}`, { cmd, hora: Date.now() })
    await despachar({ ...ctx, cmd, args: partes, resto, prefixoUsado: usado })
  } catch (e) {
    console.error(`[${cmd}]`, e.message)
    await ctx.erro('Não consegui executar o comando. Confirma se o bot é administrador do grupo.')
  }
}

function listaRapida(ctx) {
  const p = ctx.prefixoUsado || prefixo()
  return Object.entries(menus)
    .map(([categoria, itens]) => `${MARCA} ${b(categoria)}\n💮 ` + itens.map(([c]) => p + c.replace(/[a-z0-9]+/g, curto)).join(' · '))
    .join('\n\n')
}

async function despachar(ctx) {
  const { sock, m, jid, cmd, args, grupo: ehGrupo, meta, admin, dono, responder, erro, alvo, eu, info } = ctx
  const p = ctx.prefixoUsado || prefixo()
  const soGrupo = () => erro('Este comando só funciona em grupos.')
  const soAdmin = () => erro('Apenas administradores têm acesso a este comando.')

  if (perguntaCriador(ctx.resto) && PEDEM.test(cmd)) return responderCriador(ctx)

  const alterna = AUTOMACOES.includes(cmd) || Object.hasOwn(PROTECAO_REAL, cmd) || protecoes.PROTECOES_EXTRA.includes(cmd)
  if (alterna && !args[0] && ehGrupo && (admin || dono) && botoesLigados(jid)) {
    return enviar(sock, jid, m, caixa(cmd, 'Escolhe uma opção:'), {
      botoes: ['on', 'off'].map(v => ({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({ display_text: v === 'on' ? '🩵 ON' : '🤍 OFF', id: `${p}${cmd} ${v}` })
      }))
    })
  }

  if (cmd === 'menu') return enviarMenu(ctx, args[0], botoesLigados(jid))
  if (cmd === 'botoes') {
    if (ehGrupo && !admin && !dono) return soAdmin()
    if (!['on', 'off'].includes(args[0])) return erro(`Usa ${p}botoes on ou off.`)
    prefs.semBotoes = { ...prefs.semBotoes, [jid]: args[0] === 'off' }
    salvarPrefs()
    return responder(sucesso(args[0] === 'on' ? 'Botões ligados. Escreve menu.' : 'Botões desligados. Escreve menu para ver os nomes.'))
  }

  const menuDoCmd = categoriaDoComando(cmd)
  if (ehGrupo && menuDoCmd && menusDesligados(jid).has(menuDoCmd)) {
    return erro(`O menu ${menuDoCmd.toUpperCase()} está desligado neste grupo. Um admin liga com ${p}menuon ${menuDoCmd}.`)
  }
  if (await devchat.executar(ctx)) return
  if (await menumedia.executar(ctx)) return
  if (await protecoes.executar(ctx)) return
  if (await figurinhas.executar(ctx)) return
  if (await utilidades.executar(ctx)) return
  if (await publicas.executar(ctx)) return
  if (await executarCatalogo(ctx)) return
  if (downloadsCatalogo[cmd]) return media.executar(ctx)
  if (await tema.executar(ctx)) return
  if (await revelar.comando(ctx)) return
  if (await ia.executar(ctx)) return
  if (await extras.executar(ctx)) return
  if (await agentes.executar(ctx)) return
  if (await cartazes.executar(ctx)) return
  if (await aluguel.executar(ctx)) return
  if (DOWNLOADS[cmd]) return media.executar(ctx)

  switch (cmd) {
    case 'menuoff':
    case 'desligarmenu':
    case 'menuon':
    case 'ligarmenu': {
      if (!ehGrupo) return erro('Este comando só funciona em grupos.')
      if (!admin && !dono) return soAdmin()
      const cat = categoriaDe(args[0])
      if (!cat) return erro(`Menu inválido. Usa ${p}menu para ver os nomes.`)
      const desligar = cmd === 'menuoff' || cmd === 'desligarmenu'
      const atuais = new Set(prefs.menusOff?.[jid] || [])
      if (desligar) atuais.add(cat.id)
      else atuais.delete(cat.id)
      prefs.menusOff = { ...prefs.menusOff, [jid]: [...atuais] }
      salvarPrefs()
      return responder(sucesso(`Menu ${cat.titulo.replace(/𝐌𝐞𝐧𝐮 /, '')} ${desligar ? 'desligado' : 'ligado'} neste grupo.`))
    }

    case 'atalhos':
      return responder(caixa('Atalhos', Object.entries(ATALHOS).map(([a, n]) => `${p}${a} → ${p}${n}`)))
    case 'listacmd':
      return responder(listaRapida(ctx))

    case 'ping': {
      const ms = Math.max(0, Date.now() - Number(m.messageTimestamp) * 1000)
      const gb = n => (n / 1048576).toFixed(0) + ' MB'
      return responder(caixa('Sistema', [
        linha('latência', `${ms} ms`),
        linha('ram', `${gb(os.totalmem() - os.freemem())} de ${gb(os.totalmem())}`),
        linha('uptime', `${Math.floor(process.uptime() / 60)} min`),
        linha('node', process.version),
        linha('versão', cfg.versao)
      ]), { cartao: cartaoEvento(`${cfg.nomeBot} - Status do servidor`, 'Online') })
    }

    case 'site':
      return enviar(sock, jid, m, caixa('Site oficial', cfg.site), { botao: { texto: 'Hɑɪƙყø 乂 site Offc', url: cfg.site }, cartao: cartaoLocalizacao(cfg.nomeBot, cfg.site) })

    case 'info':
      return responder(caixa(cfg.nomeBot, [
        linha('versão', cfg.versao),
        linha('prefixo', prefixosAtivos().join('  ')),
        linha('dono', cfg.donoNome),
        linha('comandos', Object.values(menus).flat().length)
      ]))

    case 'dono':
      return responder(caixa('Dono', [cfg.donoNome, `email: ${cfg.email}`, `github: ${cfg.github}`, ...DONOS.map(n => `wa.me/${n}`)]), {
        cartao: cartaoContacto(cfg.donoNome, DONOS[0]),
        botoes: [{ name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: '📞 Ligar ao dono', phone_number: `+${DONOS[0]}` }) }]
      })

    case 'criador':
      return enviar(sock, jid, m, [
        `〔💮〕˙ ${b('Site')} > ${cfg.site}`,
        `〔🩵〕˙ ${b('Contact')} > wa.me/${DONOS[0]}`,
        `〔🪷〕˙ ${b('Email')} > ${cfg.email}`,
        `© ${cfg.donoNome}`
      ].join('\n'), {
        cartao: cartaoEvento(`🪷 Hey, ${m.pushName || 'amigo'}`, 'Online'),
        botao: { texto: '〔🤍〕 Dono', url: `https://wa.me/${DONOS[0]}` }
      })

    case 'id':
      return responder(caixa('Identificadores', [
        linha('nome', m.pushName || '—'),
        linha('teu id', eu),
        ehGrupo ? linha('grupo', jid) : null
      ]))

    case 'painel': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      const config = grupo(jid)
      const estado = chave => (config.on[chave] ? 'ativo' : 'inativo')
      return responder(caixa('Painel do grupo', [
        linha('grupo', meta?.subject || '—'),
        linha('membros', meta?.participants?.length || 0),
        linha('boas-vindas', estado('bemvindo')),
        linha('anti-link', estado('antilinkgp')),
        linha('antidelete', estado('antidelete')),
        linha('auto-revelar', estado('autorevelar')),
        linha('anti-visualização', estado('antiviewonce')),
        linha('auto-download', estado('autodown')),
        linha('silenciados', config.mute?.length || 0)
      ]))
    }

    case 'setprefix':
    case 'addprefix':
    case 'delprefix':
    case 'multiprefix': {
      if (!dono) return erro('Acesso restrito ao dono do bot.')
      const valor = args[0]
      if (cmd === 'multiprefix') {
        if (!['on', 'off'].includes(valor)) return erro(`Usa ${p}multiprefix on ou off.`)
        prefs.multi = valor === 'on'
      } else if (cmd === 'delprefix') {
        if (!valor) return erro('Indica o prefixo a remover.')
        if (prefs.lista.length === 1 || !prefs.lista.includes(valor)) return erro('Não é possível remover esse prefixo.')
        prefs.lista = prefs.lista.filter(x => x !== valor)
      } else {
        if (!valor || valor.length > 3) return erro('Indica um prefixo de até 3 caracteres.')
        prefs.lista = prefs.lista.filter(x => x !== valor)
        if (cmd === 'setprefix') prefs.lista.unshift(valor)
        else prefs.lista.push(valor)
      }
      salvarPrefs()
      return responder(sucesso(`Prefixos ativos: ${prefixosAtivos().join('  ')}`))
    }

    case 'ban':
    case 'promover':
    case 'rebaixar': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      if (!alvo) return erro('Marca o membro que queres alterar.')
      const acao = { ban: 'remove', promover: 'promote', rebaixar: 'demote' }[cmd]
      const efeito = { ban: 'removido', promover: 'promovido', rebaixar: 'rebaixado' }[cmd]
      await sock.groupParticipantsUpdate(jid, [alvo], acao)
      return responder(sucesso(`${mencao(alvo)} — ${efeito}.`), { mentions: [alvo] })
    }

    case 'add': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      const numero = args.join('').replace(/\D/g, '')
      if (numero.length < 8) return erro('Indica o número com indicativo.')
      await sock.groupParticipantsUpdate(jid, [`${numero}@s.whatsapp.net`], 'add')
      return responder(sucesso('Pedido de entrada enviado.'))
    }

    case 'link':
    case 'linkgp': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      const codigo = await sock.groupInviteCode(jid)
      return responder(caixa('Link do grupo', `https://chat.whatsapp.com/${codigo}`))
    }

    case 'revoke': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      await sock.groupRevokeInvite(jid)
      return responder(sucesso('Link do grupo redefinido.'))
    }

    case 'fechar':
    case 'abrir': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      await sock.groupSettingUpdate(jid, cmd === 'fechar' ? 'announcement' : 'not_announcement')
      return responder(sucesso(cmd === 'fechar' ? 'Só administradores podem falar.' : 'Todos podem falar.'))
    }

    case 'marcar': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      const ids = meta?.participants?.map(x => x.id) || []
      return responder(caixaCrua('Aviso', ctx.resto || '—'), { mentions: ids })
    }

    case 'admins': {
      if (!ehGrupo) return soGrupo()
      const ids = meta?.participants?.filter(x => x.admin).map(x => x.id) || []
      if (!ids.length) return erro('Este grupo não tem administradores.')
      return responder(caixa('Administradores', ids.map(mencao)), { mentions: ids })
    }

    case 'sair': {
      if (!ehGrupo) return soGrupo()
      if (!admin && !dono) return soAdmin()
      await sock.groupParticipantsUpdate(jid, [eu], 'remove')
      return
    }

    case 'dmsg': {
      if (!dono) return erro('Acesso restrito ao dono do bot.')
      if (!info?.stanzaId) return erro('Marca a mensagem que queres apagar.')
      await sock.sendMessage(jid, {
        delete: { remoteJid: jid, id: info.stanzaId, participant: info.participant, fromMe: false }
      })
      return
    }

    case 'reiniciar': {
      if (!dono) return erro('Acesso restrito ao dono do bot.')
      await responder(sucesso('A reiniciar o sistema.'))
      return process.exit(1)
    }

    case 'casal': {
      if (!ehGrupo) return soGrupo()
      const ids = [...(meta?.participants?.map(x => x.id) || [])].sort(() => Math.random() - 0.5).slice(0, 2)
      if (ids.length < 2) return erro('Membros insuficientes para o sorteio.')
      return responder(caixa('Casal do dia', ids.map(mencao)), { mentions: ids })
    }

    default: {
      if (ACOES[cmd]) {
        if (!alvo) return erro('Marca a pessoa.')
        return responder(`${mencao(eu)} ${estilizar(ACOES[cmd])} ${mencao(alvo)}`, { mentions: [eu, alvo] })
      }
      if (cmd === 'perfil' || FICHAS.includes(cmd)) {
        const pessoa = alvo || eu
        const valor = Math.floor(Math.random() * 101)
        const etiqueta = cmd === 'perfil' ? 'Perfil' : cmd.charAt(0).toUpperCase() + cmd.slice(1)
        return responder(caixa(etiqueta, [mencao(pessoa), `${valor}%`]), { mentions: [pessoa] })
      }
      return erro(`Verifica a escrita do comando ou usa ${p}menu.`)
    }
  }
}

ligar().catch(e => {
  console.error('Falha ao arrancar:', e.message)
  process.exit(1)
})
