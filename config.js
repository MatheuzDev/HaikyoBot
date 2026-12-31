// Identidade e números do bot.
// numerosDonos: todos os números com acesso total (dono) — podes juntar quantos quiseres.
// numeroBot: o número que liga o bot (o que lê o código de ligação).
export default {
  nomeBot: 'Hɑɪƙყø 乂 ʙᴏᴛ',
  site: 'https://haikyo-bot-site-dev.vercel.app',
  marca: '🤍',
  versao: '3.2',
  email: 'matheuzdev61@gmail.com',
  github: 'https://github.com/MatheuzDev/HaikyoBot',
  donoNome: 'Big dev </>',
  numeroBot: '258858480084',
  numerosDonos: [
    '258870508082',
    '258858480084'
  ],
  prefixo: '/',
  fusoHorario: 'Etc/GMT-2'
}

// Planos de aluguer do bot. "gratis" não pede pagamento (acesso imediato de 24h).
// Edita preco e horas livremente; id é o que vai no botão, por isso evita espaços.
export const PLANOS = [
  { id: 'gratis', nome: '1 dia grátis', horas: 24, preco: 0 },
  { id: 'semanal', nome: 'Semanal', horas: 24 * 7, preco: 150 },
  { id: 'mensal', nome: 'Mensal', horas: 24 * 30, preco: 500 }
]

// Dados do Pix (preenche no .env: PIX_CHAVE, PIX_NOME, PIX_CIDADE).
export const pix = () => ({
  chave: process.env.PIX_CHAVE,
  nome: process.env.PIX_NOME || 'Haikyo Bot',
  cidade: process.env.PIX_CIDADE || 'Cidade'
})

// Lista de donos normalizada (só dígitos) para comparação segura.
export const listaDonos = (cfg) => {
  const bruto = Array.isArray(cfg?.numerosDonos)
    ? cfg.numerosDonos
    : [cfg?.numeroDono].filter(Boolean)
  return [...new Set(
    bruto
      .map(n => String(n).replace(/\D/g, ''))
      .filter(n => n.length >= 8)
  )]
}
