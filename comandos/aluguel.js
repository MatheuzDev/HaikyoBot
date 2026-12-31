// /alugar: mostra os planos; ao escolher um, envia o cartão de pagamento (Pix) ou,
// no plano grátis, confirma logo o acesso. A confirmação do pagamento é manual: o
// WhatsApp/Baileys não avisa quando um Pix cai na tua conta, por isso o bot não liga
// nem desliga nada sozinho aqui — é só a vitrine e o cartão de cobrança.
import { caixa, caixaCrua, sucesso } from '../estilo.js'
import { enviar } from '../visual.js'
import cfg, { PLANOS, pix } from '../config.js'
import { gerarCopiaECola } from '../pix.js'

export async function executar(ctx) {
  if (ctx.cmd !== 'alugar') return false
  const { sock, jid, m, args, responder, erro } = ctx

  if (args[0] !== 'escolher') {
    await enviar(sock, jid, m, caixa('Alugar o bot', [
      'Escolhe um plano abaixo.',
      ...PLANOS.map(p => p.preco ? `${p.nome}: ${p.horas}h — R$ ${p.preco.toFixed(2)}` : `${p.nome}: ${p.horas}h — grátis`)
    ]), {
      botoes: PLANOS.map(p => ({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({ display_text: p.nome, id: `${ctx.prefixoUsado || '/'}alugar escolher ${p.id}` })
      })),
      botao: { texto: '🪷 Ver planos no site', url: cfg.site }
    })
    return true
  }

  const plano = PLANOS.find(p => p.id === args[1])
  if (!plano) { await erro('Esse plano já não está disponível. Usa /alugar para ver as opções atuais.'); return true }

  if (!plano.preco) {
    await responder(sucesso(`Plano ${plano.nome} ativado: tens ${plano.horas}h de acesso. Fala com ${cfg.donoNome} se precisares de mais tempo.`))
    return true
  }

  const { chave, nome, cidade } = pix()
  if (!chave) {
    await erro('O dono ainda não configurou a chave Pix (PIX_CHAVE no .env). Pede para a definir antes de cobrar.')
    return true
  }

  let codigo
  try {
    codigo = gerarCopiaECola({ chave, nome, cidade, valor: plano.preco, txid: `HKY${plano.id.slice(0, 8).toUpperCase()}` })
  } catch (e) {
    await erro(e.message)
    return true
  }

  await responder(caixaCrua('Pagamento Pix', [
    `Plano: ${plano.nome} (${plano.horas}h)`,
    `Valor: R$ ${plano.preco.toFixed(2)}`,
    `Chave: ${chave}`,
    '',
    'Copia e cola o código abaixo no teu banco:',
    codigo,
    '',
    `Depois de pagares, envia o comprovativo para ${cfg.donoNome} para ativar o plano.`
  ]))
  return true
}
