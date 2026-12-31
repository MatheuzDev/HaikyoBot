// Trava de arranque: o bot só liga se a variável LICENCA no .env corresponder à chave.
// O .env nunca vai para o GitHub (já está no .gitignore), por isso um fork não traz a
// chave consigo: quem fizer fork tem de escrever a chave certa no seu próprio .env.
// Isto não é encriptação nem segurança forte — o código continua visível no repositório,
// como acontece sempre com JavaScript; é só um portão para impedir que alguém ligue o
// bot sem saber a chave combinada contigo.
import crypto from 'crypto'

const hash = t => crypto.createHash('sha256').update(String(t)).digest('hex')
// SHA-256 da chave padrão (a chave em si não fica escrita no código).
const HASH_PADRAO = '2befba0c6d4cdcb96d78f0f779367d8a650b03fda2306b4376de2891b692c447'

export function verificarLicenca() {
  const chave = process.env.LICENCA
  // LICENCA_HASH (opcional): define-o no .env para trocar a chave sem a deixares em texto simples ali.
  const esperado = process.env.LICENCA_HASH || HASH_PADRAO
  if (!chave || hash(chave) !== esperado) {
    console.error('🔒 Bot bloqueado: falta a LICENCA correta no ficheiro .env.')
    console.error('   Define LICENCA=<chave> no .env (combinada contigo) para ligar.')
    process.exit(1)
  }
}
