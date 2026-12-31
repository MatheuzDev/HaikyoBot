// Carrega o .env antes de qualquer outro módulo ler process.env.
// Variáveis já injectadas pelo painel/ambiente têm prioridade sobre o ficheiro.
// Funciona com "node index.js" e com "npm start", sem dependências extra (Node 22+).
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const raiz = path.dirname(fileURLToPath(import.meta.url))
const ficheiro = path.join(raiz, '.env')

if (fs.existsSync(ficheiro) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(ficheiro)
  } catch (e) {
    console.error('[env] não consegui ler o .env:', e.message)
  }
}

// Diagnóstico sem revelar valores: mostra só quais chaves estão definidas.
const chaves = ['UNOROUTER_API_KEY', 'GEMINI_API_KEY', 'CLOUDFLARE_API_TOKEN', 'KAISEN_API_URL', 'KAISEN_API_KEY']
const estado = chaves.map(k => `${k}=${process.env[k] ? 'ok' : 'em falta'}`).join(' | ')
console.log('[env]', estado)
