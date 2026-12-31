import cfg from './config.js'

const mapa = (t, M, m) => [...String(t)].map(c => {
  const n = c.charCodeAt(0)
  if (n >= 65 && n <= 90) return String.fromCodePoint(M + n - 65)
  if (n >= 97 && n <= 122) return String.fromCodePoint(m + n - 97)
  return c
}).join('')

export const b = t => mapa(String(t).normalize('NFD'), 0x1D400, 0x1D41A)

const minusculas = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'
export const mini = t => [...String(t).toLowerCase()]
  .map(c => (/[a-z]/.test(c) ? [...minusculas][c.charCodeAt(0) - 97] : c)).join('')

// Converte para a letra do bot sem estragar links, comandos, menções, IDs nem on/off/dm.
const INTOCAVEL = /(https?:\/\/\S+|\S*[@_\/]\S*|[#!.]\w+|\w+(?:\.\w+)+|\b(?:on|off|dm)\b)/g
export const estilizar = t => String(t).split(INTOCAVEL).map((p, i) => (i % 2 ? p : [...p].map(c => (/[a-zA-Z]/.test(c) ? mini(c) : c)).join(''))).join('')

export const MARCA = '🤍'
export const titulo = t => `╭─ ${MARCA} ˚ ${String(t).split(cfg.nomeBot).map(p => b(p.toUpperCase())).join(cfg.nomeBot)} ˚ 💮`
export const FECHO = '╰──── 🪷 ── 🩵 ── 🪷 ────'

// Molde único do bot: cartão com moldura ╭╼┉═❀═ e linhas "┃║ 𝆺𝅥 🤍: ROTULO: valor".
// Todos os comandos passam por aqui (caixa, caixaCrua, sucesso, aviso, falha).
const TOPO_CARTAO = '╭╼┉═❀═┉═❀═┉═❀═┉╾╮'
const MEIO_CARTAO = '┣╥╼┉══┉══┉══┉╾'
const SEP_CARTAO = '┣╨╼┉══┉══┉══┉╾'
const FUNDO_CARTAO = '╰╼┉═❀═┉═❀═┉═❀═┉╾╯'
const ICONE_LINHA = '𝆺𝅥˚ঔৣ͜͡ 🤍'

// Rótulos em negrito monoespaçado, como no cartão de referência (𝚃𝙸́𝚃𝚄𝙻𝙾).
const monoespaco = t => [...String(t).normalize('NFD')].map(c => {
  const n = c.codePointAt(0)
  if (n >= 65 && n <= 90) return String.fromCodePoint(0x1D670 + n - 65)
  if (n >= 97 && n <= 122) return String.fromCodePoint(0x1D68A + n - 97)
  return c
}).join('')

const montar = (formatar, tituloTexto, linhas) => {
  const itens = linhas.flat()
    .filter(l => l !== undefined && l !== null && l !== '')
    .flatMap(l => String(l).split('\n'))
  const corpo = itens.map(l => {
    const i = l.indexOf(': ')
    if (i > 0 && i <= 30) return `┃║ ${ICONE_LINHA}: ${monoespaco(l.slice(0, i).toUpperCase())}: ${l.slice(i + 2)}`
    return `┃║ ${ICONE_LINHA}: ${l}`
  })
  return [
    TOPO_CARTAO,
    `┃ㅤㅤ🪷 ${cfg.nomeBot} ${b(tituloTexto)}`,
    MEIO_CARTAO,
    '┃║',
    ...corpo,
    '┃║',
    SEP_CARTAO,
    FUNDO_CARTAO
  ].join('\n')
}

export const caixa = (titulo, ...linhas) => montar(x => x, titulo, linhas)
// Para texto escrito por pessoas (avisos, boas-vindas, títulos): fica como foi escrito.
export const caixaCrua = (titulo, ...linhas) => montar(String, titulo, linhas)

export const linha = (chave, valor) => `${mini(chave)}: ${valor}`

export const sucesso = t => caixa('Concluído', t)
export const aviso = t => caixa('Aviso', t)
export const falha = t => caixa('Não concluído', t)
