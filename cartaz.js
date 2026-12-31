// Gera os cartazes de boas-vindas e saída (imagem com o texto escrito nela).
// Fundo: dados/cartazes/<jid>-bv1.jpg | bv2 | saiu1 | saiu2 (definidos com /setbv1, /setbv2, /setsaiu1, /setsaiu2).
// Sem fundo próprio, usa um gradiente do tema do grupo.
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import cfg from './config.js'

const PASTA = path.resolve('dados', 'cartazes')
fs.mkdirSync(PASTA, { recursive: true })

const TEMAS = {
  vermelho: ['#7a1f2b', '#2a0a10'], azul: ['#1c3f8a', '#060c22'], verde: ['#1f6b3a', '#06210f'],
  roxo: ['#5a1f8a', '#180a2a'], rosa: ['#a3336f', '#2a0a1c'], preto: ['#2a2a2a', '#060606'],
  branco: ['#4a4a5a', '#0c0c14'], amarelo: ['#8a6a1f', '#2a1c06'], ciano: ['#1f7a8a', '#06202a']
}

export const caminhoFundo = (jid, slot) => path.join(PASTA, `${jid.replace(/[^a-zA-Z0-9]/g, '_')}-${slot}.jpg`)

export async function guardarFundo(jid, slot, buffer) {
  const destino = caminhoFundo(jid, slot)
  await sharp(buffer).resize(900, 500, { fit: 'cover' }).jpeg({ quality: 90 }).toFile(destino)
  return destino
}

const escapar = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Corta um texto comprido em até duas linhas que caibam na largura do cartaz.
function duasLinhas(texto, maxCaracteres) {
  const t = String(texto).trim()
  if (t.length <= maxCaracteres) return [t]
  const corte = t.lastIndexOf(' ', maxCaracteres)
  const i = corte > 10 ? corte : maxCaracteres
  return [t.slice(0, i).trim(), t.slice(i).trim().slice(0, maxCaracteres - 1) + (t.length - i > maxCaracteres ? '…' : '')]
}

async function fundoBase(jid, tipo, slotPreferido) {
  const slots = tipo === 'bv' ? ['bv1', 'bv2'] : ['saiu1', 'saiu2']
  const ordem = slotPreferido ? [slotPreferido, ...slots.filter(s => s !== slotPreferido)] : slots
  for (const slot of ordem) {
    const p = caminhoFundo(jid, slot)
    if (fs.existsSync(p)) return { buffer: fs.readFileSync(p), slot }
  }
  const [c1, c2] = TEMAS[tipo === 'bv' ? 'ciano' : 'roxo']
  const degrade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="900" height="500" fill="url(#g)"/></svg>`)
  return { buffer: await sharp(degrade).jpeg().toBuffer(), slot: null }
}

/**
 * Gera o cartaz.
 * tipo: 'bv' (entrada) ou 'saida' (saída).
 * opts: { jid, slot ('bv1'|'bv2'|'saiu1'|'saiu2', opcional), foto (buffer, opcional),
 *         titulo, nome, rodape, numero (contagem de membros) }
 */
export async function gerarCartaz(tipo, opts) {
  const { jid, slot, foto, titulo, nome, rodape, numero } = opts
  const W = 900, H = 500
  const { buffer: fundoBuf } = await fundoBase(jid, tipo, slot)
  const fundo = await sharp(fundoBuf).resize(W, H, { fit: 'cover' }).toBuffer()

  const vinheta = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0.15"/>
      <stop offset="0.55" stop-color="#000" stop-opacity="0.25"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.82"/>
    </linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#v)"/>
  </svg>`)

  const camadas = [{ input: vinheta, top: 0, left: 0 }]
  const raio = 72
  const cx = W / 2, cy = 150

  if (foto) {
    const avatar = await sharp(foto).resize(raio * 2, raio * 2, { fit: 'cover' })
      .composite([{ input: Buffer.from(`<svg><circle cx="${raio}" cy="${raio}" r="${raio}" /></svg>`), blend: 'dest-in' }])
      .png().toBuffer()
    camadas.push({ input: avatar, top: Math.round(cy - raio), left: Math.round(cx - raio) })
  }

  const corMarca = tipo === 'bv' ? '#8be9ff' : '#ff9ecb'
  const etiqueta = tipo === 'bv' ? 'NOVO MEMBRO' : 'ATÉ BREVE'
  const linhasTitulo = duasLinhas(titulo || (tipo === 'bv' ? 'Seja bem-vindo(a)!' : 'Saiu do grupo'), 26)
  // Sem foto não há círculo a reservar espaço, por isso o bloco de texto sobe.
  const yEtiqueta = foto ? 252 : 210
  const yNome = yEtiqueta + 36
  const yTitulo = (nome ? yNome : yEtiqueta) + 56

  const texto = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Verdana, Arial, sans-serif">
    ${foto ? `<circle cx="${cx}" cy="${cy}" r="${raio + 4}" fill="none" stroke="${corMarca}" stroke-width="5"/>` : ''}
    <text x="${cx}" y="${yEtiqueta}" text-anchor="middle" fill="${corMarca}" font-size="22" font-weight="bold" letter-spacing="3">${escapar(etiqueta)}</text>
    ${nome ? `<text x="${cx}" y="${yNome}" text-anchor="middle" fill="#ffffff" font-size="26" font-weight="bold">${escapar(nome)}</text>` : ''}
    ${linhasTitulo.map((l, i) => `<text x="${cx}" y="${yTitulo + i * 46}" text-anchor="middle" fill="#ffffff" font-size="36" font-weight="bold">${escapar(l)}</text>`).join('')}
    ${numero !== undefined ? `<text x="${cx}" y="${yTitulo + linhasTitulo.length * 46 + 30}" text-anchor="middle" fill="#d8d8e0" font-size="20">Membro nº ${escapar(numero)}</text>` : ''}
    <text x="${cx}" y="${H - 28}" text-anchor="middle" fill="${corMarca}" font-size="20" font-weight="bold" letter-spacing="2">${escapar(rodape || cfg.nomeBot)}</text>
  </svg>`)
  camadas.push({ input: texto, top: 0, left: 0 })

  return sharp(fundo).composite(camadas).jpeg({ quality: 92 }).toBuffer()
}
