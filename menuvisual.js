// Menu principal + submenus, com lista tocável ou só texto (/botoes off).
import cfg from './config.js'
import { enviar } from './visual.js'
import { b, mini, estilizar } from './estilo.js'
import { menus } from './menus.js'
import { curto } from './atalhos.js'
import { prefixo } from './estado.js'
import * as tema from './comandos/tema.js'

const CATEGORIAS = [
  ['sistema', '🤍', ['SISTEMA']], ['dono', '💮', ['DONO']], ['grupo', '🩵', ['GRUPO']],
  ['diversao', '🪷', ['DIVERSÃO']], ['ia', '🤍', ['INTELIGÊNCIA ARTIFICIAL']],
  ['downloads', '💮', ['DOWNLOADS', 'DOWNLOAD']], ['musica', '🩵', ['MUSICA']],
  ['stickers', '🪷', ['FIGURINHAS', 'STICKER']], ['logos', '🤍', ['LOGOS']],
  ['pesquisa', '💮', ['PESQUISA']], ['ativacoes', '🩵', ['MODERACAO']], ['revelar', '🪷', ['REVELAÇÃO']]
]

const limpo = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const categoriaDe = nome => CATEGORIAS.find(([id]) => id === limpo(nome) || (id === 'ativacoes' && limpo(nome) === 'moderacao'))

// Um comando por linha; os que ainda não funcionam vão para o fim, com ⏳.
function comandos(chaves) {
  const vistos = new Map()
  for (const [linha, desc] of chaves.flatMap(k => menus[k] || [])) {
    for (let parte of linha.split(' / ')) {
      parte = parte.replace(/ (<.*>|on\/off)$/, '')
      const [nome, ...extra] = parte.split(' ')
      const cmd = [curto(nome), ...extra].join(' ')
      if (!vistos.has(cmd)) vistos.set(cmd, { cmd, nome: parte, desc, falta: false })
    }
  }
  return [...vistos.values()].sort((a, z) => a.falta - z.falta)
}

const cabecalho = ctx => {
  const hora = new Date().toLocaleTimeString('pt-PT', { timeZone: cfg.fusoHorario })
  const cargo = ctx.dono ? 'dono' : ctx.admin ? 'administrador' : 'membro comum'
  return [
    '╭─ׂ┄ׅ─ׂ┄『🪷』┄ׂ─ׅ┄ׂ─╮',
    '│╭╌╌╌❀ 🤍 💮 🤍 ❀╌╌╌╮',
    `││ᯓ🩵 ${mini('bot')}: ${cfg.nomeBot}`,
    `││ᯓ💮 ${mini('usuário')}: ${ctx.m.pushName || '—'}`,
    `││ᯓ🤍 ${mini('cargo')}: ${mini(cargo)}`,
    `││ᯓ🪷 ${mini('hora')}: ${hora}`,
    '│╰╌╌╌❀ 🤍 💮 🤍 ❀╌╌╌╯',
    '╰─ׂ┄ׅ─ׂ┄『🩵』┄ׂ─ׅ┄ׂ─╯'
  ].join('\n')
}

const lista = (titulo, rows) => ({
  name: 'single_select',
  buttonParamsJson: JSON.stringify({ title: titulo, sections: [{ title: titulo, rows }] })
})

export async function enviarMenu(ctx, nome, comBotoes) {
  const p = ctx.prefixoUsado || prefixo()
  const imagem = tema.imagemDoTema(ctx.jid) || new URL('./banner.jpg', import.meta.url)
  const cat = categoriaDe(nome)
  let texto = cabecalho(ctx)
  let botoes

  if (!cat) {
    if (comBotoes) {
      botoes = [lista('🪷 # LIST', CATEGORIAS.map(([id, e]) => ({ id: `menu ${id}`, title: `${e} -_ ${b(id.toUpperCase())} 🩵_` })))]
    } else {
      texto += '\n\n' + CATEGORIAS.map(([id, e]) => `${e} ╽• ${p}menu ${id}`).join('\n')
    }
  } else {
    const [id, emoji, chaves] = cat
    const itens = comandos(chaves)
    texto += `\n\n╭─ ${emoji} ˚ ${b(id.toUpperCase())} ˚ 💮`
    if (comBotoes) {
      const rows = itens.map(i => ({
        id: p + i.cmd,
        title: `╽• ${p}${i.cmd}`,
        description: `╰➤ ✦ ${i.desc}`
      }))
      botoes = []
      for (let n = 0; n < rows.length; n += 30) {
        botoes.push(lista(rows.length > 30 ? `🪷 LIST ${n / 30 + 1}` : '🪷 # LIST', rows.slice(n, n + 30)))
      }
    } else {
      texto += '\n' + itens.map(i => `╽• ${p}${i.cmd}\n╰➤ ${emoji} ${estilizar(i.desc)}`).join('\n')
    }
  }
  return enviar(ctx.sock, ctx.jid, ctx.m, texto, { imagem, botoes })
}
