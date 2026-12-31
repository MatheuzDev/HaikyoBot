// Menus no novo visual (caixas ╭┈━─═ com ◇⃞🤍 por item).
// Os textos são os que o dono enviou; /menu sem categoria mostra a lista de menus.
import cfg from './config.js'
import { enviar } from './visual.js'
import { aviso } from './estilo.js'
import { cartaoImagem } from './cartoes.js'
import { midiaDoMenu } from './comandos/menumedia.js'
import { prefixo, prefs } from './estado.js'

const TOPO = '╭┈━─═┈═─━┈◈'
const BASE = '╰┈━─═┈═─━┈◈'
const LINHA_A = '┃ ⦑⟜፞͜─͠━͜─͠━͜─፞⎈⟬🪷⟭⎈፞─͜━͠─͜━͠─፞⟝⦒'
const LINHA_B = '┃ ⦑⟜፞͜─͠━͜─͠━͜─፞⎈⟬🤍⟭⎈፞─͜━͠─͜━͠─፞⟝⦒'
const LINHA_C = '┃ ⦑⟜፞͜─͠━͜─͠━͜─፞⎈⟬🧊⟭⎈፞─͜━͠─͜━͠─፞⟝⦒'

// Id do comando -> título em negrito-itálico (o mesmo que aparece no WhatsApp).
export const MENUS = [
  {
    id: 'ia', titulo: '𝐌𝐞𝐧𝐮 𝐈𝐀', espaco: 'ㅤㅤㅤㅤ', itens: [
      '/nemo', '/mistral', '/muse', '/luna', '/claude', '/code', '/gpt', '/minimax',
      '/qwen', '/hy4', '/kimi', '/deep', '/gemini', '/imagem'
    ]
  },
  {
    id: 'adm', titulo: '𝐌𝐞𝐧𝐮 𝐀𝐝𝐦', espaco: 'ㅤㅤㅤㅤㅤ', itens: [
      '/ban', '/up', '/down', '/promover', '/rebaixar', '/marcar', '/hidetag', '/adv',
      '/mute', '/unmute', '/linkgp', '/revoke', '/fechar', '/abrir', '/admins', '/al',
      '/bv', '/bv1', '/bv2', '/setbv', '/setbv1', '/setbv2', '/setsaiu', '/setsaiu1', '/setsaiu2', '/adeus1', '/adeus2'
    ]
  },
  {
    id: 'dono', titulo: '𝐌𝐞𝐧𝐮 𝐃𝐨𝐧𝐨', espaco: 'ㅤㅤㅤㅤ', itens: [
      '/setprefix', '/addprefix', '/delprefix', '/multip', '/dmsg', '/reiniciar', '/addai',
      '/bot on/off', '/botoes on/off', '/bangp', '/atualizar', '/entrar', '/add', '/zip', '/setmenu'
    ]
  },
  {
    id: 'figurinhas', titulo: '𝐌𝐞𝐧𝐮 𝐅𝐢𝐠𝐮𝐫𝐢𝐧𝐡𝐚𝐬', espaco: 'ㅤㅤㅤ', itens: [
      '/s', '/spack', '/toimg', '/ts', '/getsticker', '/dlsticker', '/stickersearch',
      '/stickerfind', '/stickerdownload', '/tourl', '/ttp', '/attp',
      '!rename "sticker"', '!take "sticker"', '!rgtake "sticker"', '!rntake "sticker"',
      '!fsticker "marcar-foto"', '!sticker "marcar-foto"', '!toimg "sticker"', '!togif "sticker"',
      '!brat "texto"', '!qc "texto"', '!ttp "texto"', '!attp "texto"',
      ...Array.from({ length: 15 }, (_, i) => `!attp${i + 1} "texto"`),
      '!figurinhas "1/10"', '!figu_emoji', '!figu_flork', '!figu_coreana', '!figu_bebe',
      '!figu_animais', '!figu_desenho', '!figu_raiva', '!figu_engracadas', '!figu_roblox',
      '!figu_anime', '!figu_ale', '!figu_memes', '!figsom'
    ]
  },
  {
    id: 'logos', titulo: '𝐌𝐞𝐧𝐮 𝐋𝐨𝐠𝐨𝐬', espaco: 'ㅤㅤㅤㅤ', itens: [
      '/logo', '/logo3d', '/logopro', '/lgame', '/lesp', '/lbrand', '/lbiz', '/lpess',
      '/lmin', '/lluxo', '/lneon', '/lgold', '/lprata', '/ldiam', '/lfut', '/lcorp',
      '/lvint', '/lcria', '/lmasc', '/lfem', '/lmk', '/textlogo', '/nameart', '/textart',
      '/art', '/cmk', '/bmk', '/brand', '/3dname', '/stylename', '/cover', '/cover3d',
      '/gc', '/grafite', '/ytc', '/fbc', '/wac', '/dcb', '/ytb', '/pfb', '/tc', '/clan'
    ]
  },
  {
    id: 'pesquisa', titulo: '𝐌𝐞𝐧𝐮 𝐏𝐞𝐬𝐪𝐮𝐢𝐬𝐚', espaco: 'ㅤㅤㅤ', itens: [
      '/yts', '/ss', '/ms', '/vs', '/search', '/igs', '/tts', '/pins', '/imagesearch',
      '/stickersearch', '/stickerfind', '/clima'
    ]
  },
  {
    id: 'atividades', titulo: '𝐌𝐞𝐧𝐮 𝐀𝐭𝐢𝐯𝐚𝐜𝐨𝐞𝐬', espaco: 'ㅤㅤㅤ', itens: [
      '/antiall', '/antioff', '/antion', '/antistatus', '/antilist', '/antiset', '/antihelp',
      '/antimenu', '/antireset', '/antifloodmsg', '/antirepeat', '/antidupe', '/adel', '/avo',
      '/antiviewonce2', '/antistatusmention', '/astk', '/antispam', '/antiflood', '/al',
      '/antilinkgc', '/antiinvite', '/antitag', '/antitagall', '/antimention', '/antimentionall',
      '/aaud', '/avid', '/aimg', '/adoc', '/acont', '/aloc', '/apoll', '/antichannel',
      '/antidemote', '/antikick', '/antipromote', '/antideletegc', '/antichangeowner',
      '/antichangedesc', '/antichangename', '/antispamcall', '/antispammsg', '/antispamstcker',
      '/antispamimage', '/antispamvd', '/antispamdoc', '/antifloodtag', '/antifloodlink',
      '/antifloodmedia', '/antileave', '/antiadd', '/antiremove', '/antichinfo', '/anticp',
      '/antichs', '/antichset', '/antiprivacy', '/antijoin', '/antikickall', '/antidall',
      '/antipall', '/antiedit', '/antibot', '/antibug', '/antivirus', '/antivirusfile',
      '/antiscam', '/antiphishing', '/antifake', '/antiraid', '/antigroup', '/antinsfw',
      '/antinsult', '/antiprofanity', '/antiporn', '/antigore', '/antibroadcast'
    ]
  },
  {
    id: 'unknown', titulo: '𝐌𝐞𝐧𝐮 𝐔𝐧𝐤𝐧𝐨𝐰', espaco: 'ㅤㅤㅤㅤ', itens: [
      '/menu', '/ping', '/info', '/site', '/dono', '/listacmd', '/revelar', '/revelar dm',
      '/appstore', '/addhey', '/akinator', '/manga'
    ]
  }
]

const CABECALHO = (m) => [
  TOPO, LINHA_A, `┃ ╏⸽${m.espaco} ${m.titulo}`, LINHA_B, BASE
]

// Texto de um menu: cabeçalho + itens, com o prefixo do grupo substituído.
export function textoDoMenu(m, prefixoAtual) {
  const p = prefixoAtual || prefixo()
  const itens = m.itens.map(i => (i.startsWith('/') ? p + i.slice(1) : i))
  return [
    ...CABECALHO(m),
    TOPO, LINHA_C, ...itens.map(i => `┃ ╏⸽ ◇⃞🤍 ${i}`), LINHA_C, BASE
  ].join('\n')
}

// Lista de categorias quando se escreve só /menu.
function textoIndice(p, jid) {
  const off = menusDesligados(jid)
  const linhas = MENUS.filter(m => !off.has(m.id)).map(m => `┃ ╏⸽ ◇⃞🤍 ${p}menu ${m.id}`)
  return [TOPO, LINHA_A, `┃ ╏⸽ㅤㅤ 𝐌𝐞𝐧𝐮 𝐏𝐫𝐢𝐧𝐜𝐢𝐩𝐚𝐥`, LINHA_B, BASE, '',
    TOPO, LINHA_C, ...linhas, LINHA_C, BASE].join('\n')
}

export const categoriaDe = nome => {
  const limpo = String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (limpo === 'figurinhas' || limpo === 'sticker' || limpo === 'stickers') return MENUS.find(m => m.id === 'figurinhas')
  if (limpo === 'moderacao' || limpo === 'antiativacoes') return MENUS.find(m => m.id === 'atividades')
  if (limpo === 'admin') return MENUS.find(m => m.id === 'adm')
  return MENUS.find(m => m.id === limpo)
}

export const menusDesligados = jid => new Set(prefs.menusOff?.[jid] || [])

// Id do menu a que pertence um comando (ex.: 'ban' -> 'adm'), ou undefined.
export function categoriaDoComando(cmd) {
  return MENUS.find(m => m.itens.some(i => i.replace(/^[\/!]/, '').split(' ')[0].toLowerCase() === cmd))?.id
}

export async function enviarMenu(ctx, nome) {
  const p = ctx.prefixoUsado || prefixo()
  const cat = categoriaDe(nome)
  if (cat && menusDesligados(ctx.jid).has(cat.id)) {
    return ctx.erro(`O menu ${cat.titulo.replace(/𝐌𝐞𝐧𝐮 /, '')} está desligado neste grupo.`)
  }
  const texto = cat ? textoDoMenu(cat, p) : textoIndice(p, ctx.jid)
  return enviar(ctx.sock, ctx.jid, ctx.m, texto, { cartao: cartaoImagem('Menu'), ...midiaDoMenu() })
}

export const NOME_BOT = cfg.nomeBot
