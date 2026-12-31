import { downloadMediaMessage } from 'baileys'
import pino from 'pino'
import { caixa, caixaCrua, mini, MARCA } from '../estilo.js'
import { cartaoModelo } from '../cartoes.js'

const UNO_BASE = 'https://api.unorouter.com/v1'
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const CLOUD_BASE = 'https://api.cloudflare.com/client/v4'
const historico = new Map()
const MAX_HISTORICO = 12
const TIMEOUT = 90000
const logger = pino({ level: 'silent' })

// Apelidos públicos -> famílias de modelos. O ID real é resolvido em /v1/models.
const ALIASES = {
  nemotron: { re: /nemotron/i, provider: 'uno', label: 'NVIDIA Nemotron' },
  mistral: { re: /mistral|mixtral/i, provider: 'uno', label: 'Mistral' },
  muse: { re: /(^|[-_/])muse([-_/]|$)/i, provider: 'uno', label: 'Muse' },
  luna: { re: /(^|[-_/])luna([-_/]|$)/i, provider: 'uno', label: 'Luna' },
  claude: { re: /claude/i, provider: 'uno', label: 'Claude' },
  claudecode: { re: /claude/i, provider: 'uno', label: 'Claude Code', coding: true },
  gpt: { re: /gpt|openai/i, provider: 'uno', label: 'GPT' },
  minimax: { re: /minimax|abab/i, provider: 'uno', label: 'MiniMax' },
  qwen: { re: /qwen/i, provider: 'uno', label: 'Qwen' },
  hy4: { re: /(^|[-_/])hy4([-_/]|$)|hunyuan/i, provider: 'uno', label: 'HY4' },
  kimi: { re: /kimi|moonshot/i, provider: 'uno', label: 'Kimi' },
  deepseek: { re: /deepseek/i, provider: 'uno', label: 'DeepSeek' }
}

const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(options.timeout || TIMEOUT) })
  const raw = await response.text()
  let data
  try { data = raw ? JSON.parse(raw) : {} } catch { data = { message: raw.slice(0, 500) } }
  if (!response.ok) {
    const detail = data?.error?.message || data?.message || data?.errors?.[0]?.message || `HTTP ${response.status}`
    throw new Error(detail)
  }
  return data
}

async function listarUno() {
  const key = process.env.UNOROUTER_API_KEY
  if (!key) throw new Error('Falta configurar UNOROUTER_API_KEY no ficheiro .env.')
  const data = await fetchJson(`${UNO_BASE}/models`, { headers: { Authorization: `Bearer ${key}` } })
  return Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : []
}

function escolherModelo(lista, alias) {
  const config = ALIASES[alias]
  if (!config) return null
  const candidatos = lista.filter(x => config.re.test(String(x.id || x.name || '')))
  // Prioriza modelos ativos e com ID que corresponda exatamente à família pedida.
  const ativos = candidatos.filter(x => x.active !== false && x.enabled !== false)
  return (ativos.length ? ativos : candidatos)[0] || null
}

const CRIADOR = 'Se perguntarem quem te criou, responde apenas: a mente por trás da minha criação é um mistério; entra no site e deixa um like. Assinado Big dev </>. '

function promptSistema(coding = false) {
  return coding
    ? CRIADOR + 'És um engenheiro de software sénior. Analisa cuidadosamente o código, identifica erros de sintaxe e lógica, explica alterações e devolve código completo quando pedido. Preserva funcionalidades e não inventes testes executados. Se faltar contexto, declara as limitações.'
    : CRIADOR + 'És o assistente do Hɑɪƙყø 乂 ʙᴏᴛ. Responde em português claro, com precisão. Não inventes capacidades, fontes, resultados ou ações que não executaste.'
}

function chaveSessao(ctx) {
  const remetente = ctx.m.key.participant || ctx.m.key.remoteJid
  return `${ctx.jid}:${remetente}`
}

function adicionarHistorico(chave, user, assistant) {
  const lista = historico.get(chave) || []
  lista.push({ role: 'user', content: user }, { role: 'assistant', content: assistant })
  historico.set(chave, lista.slice(-MAX_HISTORICO))
}

async function consultarUno(ctx, alias, prompt) {
  const key = process.env.UNOROUTER_API_KEY
  if (!key) throw new Error('Falta configurar UNOROUTER_API_KEY no ficheiro .env.')
  const lista = await listarUno()
  const escolhido = escolherModelo(lista, alias)
  if (!escolhido) throw new Error(`Não encontrei um modelo ${ALIASES[alias].label} disponível para esta chave no UnoRouter. Confirma o catálogo e as permissões da chave.`)
  const model = escolhido.id || escolhido.name
  const sessao = chaveSessao(ctx)
  const mensagens = [
    { role: 'system', content: promptSistema(ALIASES[alias].coding) },
    ...(historico.get(sessao) || []),
    { role: 'user', content: prompt }
  ]
  const data = await fetchJson(`${UNO_BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: mensagens, stream: false })
  })
  const resposta = data?.choices?.[0]?.message?.content
  const texto = typeof resposta === 'string' ? resposta : Array.isArray(resposta) ? resposta.map(x => x.text || '').join('\n') : ''
  if (!texto.trim()) throw new Error('O modelo respondeu sem texto. Tenta novamente ou escolhe outro modelo.')
  adicionarHistorico(sessao, prompt, texto)
  return { texto, model }
}

async function listarGemini({ vision = false } = {}) {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('Falta configurar GEMINI_API_KEY no ficheiro .env.')
  const data = await fetchJson(`${GEMINI_BASE}/models?key=${encodeURIComponent(key)}`)
  const modelos = (data.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
  const preferido = vision ? process.env.GEMINI_VISION_MODEL : process.env.GEMINI_TEXT_MODEL
  const escolhido = preferido
    ? modelos.find(m => m.name === `models/${preferido}` || m.name === preferido)
    : modelos.find(m => /gemini/i.test(m.name) && !/embedding|image|tts|audio/i.test(m.name))
  if (!escolhido) throw new Error(vision && !preferido ? 'Para analisar imagens com Gemini, configura GEMINI_VISION_MODEL com um modelo cuja documentação confirme entrada de imagem.' : preferido ? `O modelo Gemini configurado (${preferido}) não está listado ou não suporta generateContent.` : 'A API Gemini não devolveu um modelo de texto compatível.')
  return escolhido.name.replace(/^models\//, '')
}

async function imagemDoContexto(ctx) {
  const atual = ctx.msg?.imageMessage ? ctx.msg : null
  const citada = ctx.info?.quotedMessage
  const interna = atual || (citada?.imageMessage ? citada : null)
  if (!interna) return null
  const key = atual ? ctx.m.key : { remoteJid: ctx.jid, id: ctx.info.stanzaId, participant: ctx.info.participant, fromMe: false }
  const buffer = await downloadMediaMessage(
    { key, message: interna }, 'buffer', {},
    { logger, reuploadRequest: ctx.sock.updateMediaMessage }
  )
  if (!buffer?.length) throw new Error('Não consegui descarregar a imagem anexada.')
  const mimetype = interna.imageMessage?.mimetype || 'image/jpeg'
  return { mimeType: mimetype, data: buffer.toString('base64') }
}

async function consultarGemini(prompt, ctx) {
  const key = process.env.GEMINI_API_KEY
  const imagem = await imagemDoContexto(ctx)
  const model = await listarGemini({ vision: !!imagem })
  const parts = [{ text: `${promptSistema()}\n\nPedido: ${prompt}` }]
  if (imagem) parts.push({ inlineData: imagem })
  const data = await fetchJson(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }] })
  })
  const texto = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n').trim()
  if (!texto) throw new Error('Gemini não devolveu texto. Verifica a quota e o modelo.')
  return { texto, model }
}


async function consultarCloudflare(prompt) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID
  const token = process.env.CLOUDFLARE_API_TOKEN
  const model = process.env.CLOUDFLARE_TEXT_MODEL
  if (!account || !token || !model) throw new Error('Para usar /cloudflare configura CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN e CLOUDFLARE_TEXT_MODEL com um ID existente no catálogo Workers AI.')
  const url = `${CLOUD_BASE}/accounts/${encodeURIComponent(account)}/ai/run/${model.split('/').map(encodeURIComponent).join('/')}`
  const data = await fetchJson(url, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'system', content: promptSistema() }, { role: 'user', content: prompt }] })
  })
  const texto = data?.result?.response || data?.result?.output_text || data?.result?.text || ''
  if (!String(texto).trim()) throw new Error('O modelo Workers AI não devolveu texto. Confirma o formato de entrada/saída no catálogo desse modelo.')
  return { texto: String(texto), model }
}

export async function gerarImagem(prompt) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID
  const token = process.env.CLOUDFLARE_API_TOKEN
  const model = process.env.CLOUDFLARE_IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell'
  if (!account || !token) throw new Error('Configura CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN para gerar imagens.')
  const url = `${CLOUD_BASE}/accounts/${encodeURIComponent(account)}/ai/run/${model.split('/').map(encodeURIComponent).join('/')}`
  const response = await fetch(url, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }), signal: AbortSignal.timeout(120000)
  })
  if (!response.ok) {
    const body = await response.text().catch(() => '')
    throw new Error(`Cloudflare AI (${response.status}): ${body.slice(0, 300) || 'pedido recusado'}`)
  }
  const type = response.headers.get('content-type') || ''
  if (type.includes('image/')) return { buffer: Buffer.from(await response.arrayBuffer()), mime: type.split(';')[0] }
  const data = await response.json().catch(() => null)
  const b64 = data?.result?.image || data?.result?.data || data?.image
  if (typeof b64 === 'string') return { buffer: Buffer.from(b64, 'base64'), mime: 'image/png' }
  throw new Error('A resposta do modelo não contém uma imagem reconhecível. Confirma o formato de saída desse modelo.')
}

// Lê um stream SSE (UnoRouter e Gemini) e chama aoTexto a cada pedaço de texto.
async function lerSSE(resposta, aoTexto) {
  const leitor = resposta.body.getReader()
  const dec = new TextDecoder()
  let buffer = ''
  let total = ''
  for (;;) {
    const { value, done } = await leitor.read()
    if (done) break
    buffer += dec.decode(value, { stream: true })
    let i
    while ((i = buffer.indexOf('\n')) >= 0) {
      const linha = buffer.slice(0, i).trim()
      buffer = buffer.slice(i + 1)
      if (!linha.startsWith('data:')) continue
      const dados = linha.slice(5).trim()
      if (!dados || dados === '[DONE]') continue
      let j
      try { j = JSON.parse(dados) } catch { continue }
      const pedaco = j?.choices?.[0]?.delta?.content
        ?? (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('')
      if (pedaco) {
        total += pedaco
        await aoTexto(pedaco)
      }
    }
  }
  return total
}

async function streamUno(ctx, alias, prompt, aoTexto) {
  const key = process.env.UNOROUTER_API_KEY
  if (!key) throw new Error('Falta configurar UNOROUTER_API_KEY no ficheiro .env.')
  const lista = await listarUno()
  const escolhido = escolherModelo(lista, alias)
  if (!escolhido) throw new Error(`Não encontrei um modelo ${ALIASES[alias].label} disponível para esta chave no UnoRouter.`)
  const model = escolhido.id || escolhido.name
  const sessao = chaveSessao(ctx)
  const mensagens = [
    { role: 'system', content: promptSistema(ALIASES[alias].coding) },
    ...(historico.get(sessao) || []),
    { role: 'user', content: prompt }
  ]
  const resposta = await fetch(`${UNO_BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: mensagens, stream: true }),
    signal: AbortSignal.timeout(TIMEOUT)
  })
  if (!resposta.ok) throw new Error(`UnoRouter respondeu HTTP ${resposta.status}.`)
  const texto = await lerSSE(resposta, aoTexto)
  if (!texto.trim()) throw new Error('O modelo respondeu sem texto. Tenta novamente ou escolhe outro modelo.')
  adicionarHistorico(sessao, prompt, texto)
  return { texto, model }
}

async function streamGemini(prompt, ctx, aoTexto) {
  const key = process.env.GEMINI_API_KEY
  const imagem = await imagemDoContexto(ctx)
  const model = await listarGemini({ vision: !!imagem })
  const parts = [{ text: `${promptSistema()}\n\nPedido: ${prompt}` }]
  if (imagem) parts.push({ inlineData: imagem })
  const resposta = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts }] }),
    signal: AbortSignal.timeout(TIMEOUT)
  })
  if (!resposta.ok) throw new Error(`Gemini respondeu HTTP ${resposta.status}.`)
  const texto = (await lerSSE(resposta, aoTexto)).trim()
  if (!texto) throw new Error('Gemini não devolveu texto. Verifica a quota e o modelo.')
  return { texto, model }
}

export async function executar(ctx) {
  const { cmd, args, texto, sock, jid, m, responder, erro } = ctx
  const alias = cmd.toLowerCase()
  if (alias === 'imagem' || alias === 'imgai' || alias === 'gerarimg') {
    const prompt = args.join(' ').trim()
    if (!prompt) { await responder(caixa('Gerar imagem', `Exemplo: ${ctx.prefixoUsado || '/'}imagem um dragão azul em estilo anime`)); return true }
    let avisoMsg
    try {
      await sock.sendPresenceUpdate('composing', jid).catch(() => {})
      avisoMsg = await sock.sendMessage(jid, { text: `${MARCA}  ${mini('a preparar a criação da imagem')}...` }, { quoted: m })
      const { buffer, mime } = await gerarImagem(prompt)
      await sock.sendMessage(jid, { image: buffer, mimetype: mime, caption: caixaCrua('Imagem criada', `${prompt.slice(0, 500)}`) }, { quoted: m })
      return true
    } catch (e) {
      console.error('[imagem IA]', e.message)
      await erro(e.message || 'Não foi possível gerar a imagem.')
      return true
    } finally {
      await sock.sendPresenceUpdate('paused', jid).catch(() => {})
      if (avisoMsg?.key) await sock.sendMessage(jid, { delete: avisoMsg.key }).catch(() => {})
    }
  }

  if (alias === 'gemini' || alias === 'cloudflare' || ALIASES[alias]) {
    const prompt = ctx.resto.trim()
    if (!prompt) { await responder(caixa(ALIASES[alias]?.label || 'Gemini', `Escreve o que queres perguntar. Exemplo: ${ctx.prefixoUsado || '/'}${cmd} explica este código`)); return true }
    const nome = ALIASES[alias]?.label || (alias === 'cloudflare' ? 'Cloudflare Workers AI' : 'Google Gemini')
    const cabecalho = modelo => caixaCrua(nome, `${mini('modelo')}: ${modelo || '…'}`)
    // Logótipo do modelo no cartão citado. Vai em todas as edições; sem "quoted", que o substituiria.
    const contextInfo = cartaoModelo(alias, nome)
    let msg
    let acumulado = ''
    let modelo = ''
    let ultimo = 0
    let edicoes = 0
    const EDIT_MS = 1500
    const MAX_EDICOES = 15
    try {
      await sock.sendPresenceUpdate('composing', jid).catch(() => {})
      msg = await sock.sendMessage(jid, { text: `${cabecalho('')}\n\n${MARCA} ${mini(alias === 'claudecode' ? 'a analisar o código' : 'a pensar')}▌`, contextInfo })
      // Edita a própria mensagem; depois de MAX_EDICOES, só a edição final é enviada.
      const editar = async (corpo, fim = false) => {
        if (!fim && edicoes >= MAX_EDICOES) return
        edicoes++
        await sock.sendMessage(jid, { text: corpo, contextInfo, edit: msg.key }).catch(() => {})
      }
      const aoTexto = async pedaco => {
        acumulado += pedaco
        if (Date.now() - ultimo < EDIT_MS) return
        ultimo = Date.now()
        await editar(`${cabecalho(modelo)}\n\n${acumulado.slice(0, 3500)} ▌`)
      }
      const result = alias === 'gemini'
        ? await streamGemini(prompt, ctx, aoTexto)
        : alias === 'cloudflare'
          ? await consultarCloudflare(prompt)
          : await streamUno(ctx, alias, prompt, aoTexto)
      modelo = result.model
      const corpoFinal = `${cabecalho(result.model)}\n\n${result.texto}`
      if (corpoFinal.length <= 3800) {
        await editar(corpoFinal, true)
      } else {
        await editar(corpoFinal.slice(0, 3800), true)
        for (let i = 3800; i < corpoFinal.length; i += 3800) {
          await sock.sendMessage(jid, { text: corpoFinal.slice(i, i + 3800) })
        }
      }
      return true
    } catch (e) {
      console.error(`[IA:${alias}]`, e.message)
      if (msg) await sock.sendMessage(jid, { delete: msg.key }).catch(() => {})
      await erro(e.message || 'Não foi possível consultar o modelo.')
      return true
    } finally {
      await sock.sendPresenceUpdate('paused', jid).catch(() => {})
    }
  }
  return false
}
