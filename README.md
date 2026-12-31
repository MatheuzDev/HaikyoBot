<div align="center">

</div>

<img src="haikyo.svg" alt="Haikyo X Bot" width="100%">

<div align="center">

### Hɑɪƙყø 乂 ʙᴏᴛ

<img src="capa.jpg" alt="Banner do Haikyo X Bot" width="100%">

![Versão](https://img.shields.io/badge/VERS%C3%83O-3.2.0-black?style=for-the-badge)
![Autor](https://img.shields.io/badge/AUTOR-MATHEUZDEV-white?style=for-the-badge&logo=github&logoColor=white&labelColor=555555)
![Node](https://img.shields.io/badge/NODE-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Direitos reservados](https://img.shields.io/badge/DIREITOS-RESERVADOS-e0182d?style=for-the-badge)

[![WhatsApp](https://img.shields.io/badge/WHATSAPP-DONO-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://wa.me/258870508082)
[![Site](https://img.shields.io/badge/SITE-OFICIAL-black?style=for-the-badge&logo=vercel)](https://haikyo-bot-site-dev.vercel.app)
[![Email](https://img.shields.io/badge/EMAIL-CONTACTO-EA4335?style=for-the-badge&logo=gmail&logoColor=white)](mailto:matheuzdev61@gmail.com)

</div>

---

## ⚠️ Atenção

> [!IMPORTANT]
> Para ligar o bot é preciso uma **chave de acesso** (`LICENCA` no `.env`). [Fala com o dono no WhatsApp](https://wa.me/258870508082).

> [!WARNING]
> Antes de ligar, troca em `config.js` o `numeroBot` e os `numerosDonos` pelos **teus** números. Quem estiver nessa lista controla o bot.

## ✨ Funções

| Sistema | O que faz |
|---|---|
| <img src="https://api.iconify.design/lucide/bot.svg?color=%239ca0ab" width="18" alt=""> Inteligência Artificial | Gemini, Claude, GPT, DeepSeek, Qwen e mais (com as tuas chaves de API) |
| <img src="https://api.iconify.design/lucide/shield-check.svg?color=%239ca0ab" width="18" alt=""> Proteções | Anti-link, anti-spam, anti-flood, anti-fake, anti-raid e outras |
| <img src="https://api.iconify.design/lucide/crown.svg?color=%239ca0ab" width="18" alt=""> Administração | Ban, promover, mute, advertências, marcar todos |
| <img src="https://api.iconify.design/lucide/palette.svg?color=%239ca0ab" width="18" alt=""> Logos | Logótipos, capas e banners com IA |
| <img src="https://api.iconify.design/lucide/sticker.svg?color=%239ca0ab" width="18" alt=""> Figurinhas | Sticker, texto animado, `brat`, `qc`, packs por tema |
| <img src="https://api.iconify.design/lucide/download.svg?color=%239ca0ab" width="18" alt=""> Downloads | YouTube, TikTok, Instagram, Facebook, Pinterest, MEGA, MediaFire |
| <img src="https://api.iconify.design/lucide/search.svg?color=%239ca0ab" width="18" alt=""> Pesquisas | Web, imagens, TikTok, clima, APK |
| <img src="https://api.iconify.design/lucide/hand.svg?color=%239ca0ab" width="18" alt=""> Boas-vindas | Cartazes com foto e fundo personalizado |
| <img src="https://api.iconify.design/lucide/eye.svg?color=%239ca0ab" width="18" alt=""> Revelação | Visualização única e mensagens apagadas |
| <img src="https://api.iconify.design/lucide/wallet.svg?color=%239ca0ab" width="18" alt=""> Aluguer | Planos com pagamento Pix (ativação manual) |

Algumas funções dependem de chaves de API ou de serviços externos, que podem mudar ou falhar.

## 📋 Requisitos

<details><summary><b>Ver requisitos</b></summary>

- Node.js 22 ou superior
- ffmpeg, yt-dlp, git e python3
- Um número de WhatsApp para o bot
- Chaves de API (opcionais) no `.env`

</details>

## 🎮 Instalar numa hospedagem ou VPS

```bash
git clone https://github.com/SEU-USUARIO/haikyo-bot.git
cd haikyo-bot
cp .env.example .env
nano .env        # escreve a LICENCA e as tuas chaves
nano config.js   # escreve os teus números
bash start.sh
```

O terminal mostra o **código de ligação**. No WhatsApp: *Dispositivos ligados → Ligar com número de telefone*.

Com Docker (define as variáveis no ambiente; guarda `sessao` e `dados` em volumes):

```bash
docker build -t haikyo-bot .
docker run -it --env-file .env -v "$PWD/sessao:/app/sessao" -v "$PWD/dados:/app/dados" haikyo-bot
```

## 📱 Instalar pelo Termux

> [!CAUTION]
> No Termux o bot pode ser instável. A biblioteca de imagens (`sharp`) não instala bem no Termux puro, por isso usa o Ubuntu dentro do Termux.

<details><summary><b>Ver comandos</b></summary>

```bash
pkg update -y && pkg install -y proot-distro
proot-distro install ubuntu
proot-distro login ubuntu
```

Já dentro do Ubuntu:

```bash
apt update && apt install -y curl git ffmpeg python3 python3-pip fonts-dejavu-core nano
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
pip install --break-system-packages yt-dlp
```

Depois segue os passos da hospedagem.

</details>

## ⚙️ Configuração

As chaves de API, o Pix e os cartazes estão explicados em [docs/CONFIGURACAO.md](docs/CONFIGURACAO.md).

## 📌 Comandos

Escreve `menu` para ver as categorias ou `/listacmd` para a lista rápida.

## 📜 Regras

- Usa o bot com moderação, para evitar o bloqueio do número.
- Não partilhes a tua chave de acesso nem o teu `.env` ou a pasta `sessao`.
- Mantém os créditos do autor.

> Este projeto não é afiliado ao WhatsApp nem à Meta.

## 👨🏻‍💻 Desenvolvedor

<table>
  <tr>
    <td align="center">
      <b>Matheuzdev</b><br>
      Desenvolvedor principal<br><br>
      <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black">
      <img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white"><br>
      <a href="https://wa.me/258870508082">WhatsApp</a>
    </td>
  </tr>
</table>

## 📄 Licença

© 2027 Matheuzdev. **Todos os direitos reservados.** Não é permitido copiar, modificar, redistribuir ou vender este projeto sem autorização escrita do autor. Ver [LICENSE](LICENSE).
