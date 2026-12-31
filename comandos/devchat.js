// Ponte entre o WhatsApp e o chat de desenvolvimento do Base44.
//
// Usa a API oficial das "coding sessions" de apps importados:
//   POST /api/apps/{app_id}/imported/sessions              -> arranca a tarefa
//   GET  /api/apps/{app_id}/imported/sessions/{id}          -> estado real da sessão
//   POST /api/apps/{app_id}/imported/sessions/{id}/messages -> mensagens seguintes
//
// Nada aqui inventa progresso: cada linha do cartão vem dos campos `state`,
// `summary`, `error_reason`, `branch_name` e `pull_request` da própria sessão.
// Sem BASE44_TOKEN e BASE44_APP_ID o comando diz o que falta em vez de fingir
// que enviou o pedido.
import { caixa, linha } from '../estilo.js'

const API = 'https://app.base44.com/api'
const TOKEN = process.env.BASE44_TOKEN
const APP = process.env.BASE44_APP_ID
const INTERVALO = 8000
const LIMITE = 25 * 60 * 1000
const FIM = ['success', 'error', 'stopped', 'waiting_for_user_input']

const ESTADOS = {
  pending: 'À espera de vaga para começar',
  running: 'O Base44 está a trabalhar nesta sessão',
  waiting_for_user_input: 'O Base44 fez uma pergunta e espera resposta no editor',
  success: 'Sessão concluída',
  error: 'A sessão falhou',
  stopped: 'A sessão foi parada'
}

const pedir = async (metodo, caminho, corpo) => {
  const r = await fetch(`${API}/apps/${APP}${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(20000)
  })
  const texto = await r.text()
  let dados = null
  try { dados = texto ? JSON.parse(texto) : null } catch { dados = { message: texto } }
  if (!r.ok) throw new Error(dados?.error?.message || dados?.message || `HTTP ${r.status}`)
  return dados
}

const curto = (t, n = 140) => {
  const s = String(t).replace(/\s+/g, ' ').trim()
  return s.length > n ? `${s.slice(0, n)}…` : s
}

const emCurso = (sessao, pedido) => caixa('DevChat', [
  linha('pedido', curto(pedido)),
  linha('estado', ESTADOS[sessao.state] || sessao.state),
  sessao.branch_name ? linha('branch', sessao.branch_name) : null,
  sessao.pull_request?.url ? linha('pull request', sessao.pull_request.url) : null,
  'Esta mensagem é atualizada enquanto o Base44 trabalha.'
])

const resultado = sessao => {
  const falhou = sessao.state === 'error'
  return caixa(falhou ? 'DevChat falhou' : 'DevChat concluído', [
    linha('solicitação', falhou ? 'não concluída' : 'processada'),
    sessao.summary ? linha('resumo', curto(sessao.summary, 400)) : null,
    sessao.error_reason ? linha('erro', curto(sessao.error_reason, 400)) : null,
    sessao.branch_name ? linha('branch', sessao.branch_name) : null,
    sessao.pull_request?.url ? linha('pull request', sessao.pull_request.url) : null,
    sessao.has_unpublished_changes ? linha('nota', 'há alterações por publicar no GitHub') : null,
    linha('status', falhou ? 'FALHOU' : sessao.state === 'success' ? 'CONCLUÍDO' : sessao.state.toUpperCase())
  ])
}

const semLigacao = falta => caixa('DevChat sem ligação', [
  linha('falta', falta),
  'Sem esta variável não há pedido nenhum a caminho do Base44.',
  'BASE44_TOKEN: token pessoal do Base44 (Workspaces > Personal access tokens, full access).',
  'BASE44_APP_ID: id da app importada, nas definições da app no Base44.'
])

async function trabalho(sock, jid, m, pedido) {
  const enviada = await sock.sendMessage(jid, { text: emCurso({ state: 'pending' }, pedido) }, { quoted: m })
  const chave = enviada?.key
  let mostrado = ''
  const mostrar = async texto => {
    if (texto === mostrado) return
    mostrado = texto
    try {
      await sock.sendMessage(jid, { text: texto, edit: chave })
    } catch (e) {
      console.error('[devchat] edição falhou:', e.message)
    }
  }

  let sessao
  try {
    sessao = await pedir('POST', '/imported/sessions', {
      prompt: pedido,
      title: curto(pedido, 60),
      autopilot: true
    })
  } catch (e) {
    return mostrar(caixa('DevChat sem ligação', [
      linha('erro', curto(e.message, 300)),
      'O pedido não chegou ao Base44.'
    ]))
  }

  await mostrar(emCurso(sessao, pedido))
  const inicio = Date.now()

  while (Date.now() - inicio < LIMITE) {
    await new Promise(r => setTimeout(r, INTERVALO))
    try {
      sessao = await pedir('GET', `/imported/sessions/${sessao.id}`)
    } catch {
      continue // falha passageira de rede: mantém o cartão como está
    }
    if (FIM.includes(sessao.state)) break
    await mostrar(emCurso(sessao, pedido))
  }

  if (!FIM.includes(sessao.state)) {
    return mostrar(caixa('DevChat ainda a correr', [
      linha('estado', ESTADOS[sessao.state] || sessao.state),
      sessao.branch_name ? linha('branch', sessao.branch_name) : null,
      'Parei de acompanhar aqui; a sessão continua no Base44.'
    ]))
  }

  await mostrar(resultado(sessao))
  if (sessao.state === 'success' && sessao.pull_request?.url) {
    await sock.sendMessage(jid, {
      text: caixa('DevChat — próxima etapa', [
        linha('pull request', sessao.pull_request.url),
        'Revê e junta o pull request; só depois vale a pena reiniciar a hospedagem com /reiniciar.'
      ])
    })
  }
}

export async function executar(ctx) {
  if (ctx.cmd !== 'devchat') return false
  const { sock, jid, m, dono, resto, responder, erro } = ctx

  if (!dono) return erro('Acesso restrito ao dono do bot.'), true

  const pedido = String(resto || '').trim()
  if (!pedido) {
    await responder(caixa('DevChat', [
      linha('uso', '/devchat <pedido>'),
      linha('exemplo', '/devchat corrige o comando tema'),
      'O pedido vai para o chat de desenvolvimento do Base44 e o resultado volta para aqui.'
    ]))
    return true
  }
  if (!TOKEN) return responder(semLigacao('BASE44_TOKEN')), true
  if (!APP) return responder(semLigacao('BASE44_APP_ID')), true

  // O acompanhamento dura minutos: corre em segundo plano para não bloquear o resto do bot.
  trabalho(sock, jid, m, pedido).catch(e => console.error('[devchat]', e.message))
  return true
}
