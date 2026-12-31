import fs from 'fs'
import path from 'path'

const DIR = './dados'
fs.mkdirSync(DIR, { recursive: true })

const ler = (ficheiro, padrao) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(DIR, ficheiro), 'utf8'))
  } catch {
    return padrao
  }
}

const gravar = (ficheiro, valor) => {
  const alvo = path.join(DIR, ficheiro)
  fs.writeFileSync(`${alvo}.tmp`, JSON.stringify(valor, null, 2))
  fs.renameSync(`${alvo}.tmp`, alvo)
}

export const prefs = ler('prefs.json', { multi: true, lista: ['/', '#', '!', '.'] })
if (!Array.isArray(prefs.lista) || !prefs.lista.length) prefs.lista = ['/']
export const salvarPrefs = () => gravar('prefs.json', prefs)
export const prefixo = () => prefs.lista[0]
export const prefixosAtivos = () => (prefs.multi ? prefs.lista : [prefs.lista[0]])

const grupos = ler('grupos.json', {})

const migrar = config => {
  if (config?.on && config.on.antiapagar !== undefined && config.on.antidelete === undefined) {
    config.on.antidelete = config.on.antiapagar
  }
  return config
}

export const grupo = jid => migrar(grupos[jid] ||= { on: {}, adv: {}, mute: [] })
export const grupoSeguro = jid => migrar(grupos[jid])
export const salvarGrupos = () => gravar('grupos.json', grupos)

const temas = ler('temas.json', {})
export const definirTema = (jid, tema) => {
  const atual = typeof temas[jid] === 'object' && temas[jid] ? temas[jid] : { cor: temas[jid] || 'branco' }
  temas[jid] = { ...atual, cor: tema }
  gravar('temas.json', temas)
}
export const definirImagemTema = Object.assign((jid, imagem) => {
  const atual = typeof temas[jid] === 'object' && temas[jid] ? temas[jid] : { cor: temas[jid] || 'branco' }
  temas[jid] = { ...atual, imagem }
  gravar('temas.json', temas)
}, { obter: jid => temas[jid]?.imagem || null })
export const obterTema = jid => (typeof temas[jid] === 'string' ? temas[jid] : temas[jid]?.cor) || 'branco'
