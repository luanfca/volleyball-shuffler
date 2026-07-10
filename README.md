# 🏐 VolleyShuffle

<p align="center">
  <img src="public/icon-512.png" alt="VolleyShuffle" width="120" height="120" />
</p>

<p align="center">
  <strong>Embaralhe times de vôlei de forma justa, rápida e automática.</strong><br />
  Quarteto de areia ou sexteto de quadra — com equilíbrio de posições e bloqueadores.
</p>

<p align="center">
  <a href="https://github.com/luanfca/volleyball-shuffler/stargazers"><img src="https://img.shields.io/github/stars/luanfca/volleyball-shuffler?style=for-the-badge&color=FF6B35" alt="Stars" /></a>
  <a href="https://github.com/luanfca/volleyball-shuffler/blob/main/package.json"><img src="https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=next.js" alt="Next.js" /></a>
  <a href="#-tecnologias"><img src="https://img.shields.io/badge/PWA-Instalável-10B981?style=for-the-badge" alt="PWA" /></a>
  <a href="https://vercel.com"><img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel" alt="Vercel" /></a>
</p>

---

## O que é

O **VolleyShuffle** é um app web feito para quem organiza pelada, treino ou torneio de vôlei e não quer perder tempo montando times “no olho”.

Você escolhe o modo (areia ou quadra), a quantidade de times, cadastra os jogadores por posição e o app **embaralha com regras**:

| Regra | O que garante |
| --- | --- |
| Posições | Cada time recebe a formação correta (líbero, levantador, atacantes…) |
| Atacante A | Destaques marcados como **A** não caem no mesmo time |
| Bloqueadores | Distribui quem bloqueia de forma equilibrada entre os times |

No final, você **envia no WhatsApp** (texto limpo) ou **compartilha uma imagem** profissional dos times.

---

## Como usar

### 1. Escolha o modo de jogo

| Modo | Contexto | Jogadores por time |
| --- | --- | --- |
| **Quarteto** | Vôlei de areia | 4 (1 líbero + 2 atacantes + 1 levantador) |
| **Sexteto** | Vôlei de quadra | 6 (líbero, 2 atacantes, levantador, central, oposto) |

### 2. Defina quantos times

Escolha **2, 3 ou 4** times. O app mostra quantos jogadores no total serão necessários.

### 3. Cadastre os jogadores

Duas formas:

**Manual**
1. Digite o nome  
2. Selecione a posição  
3. Toque em **+**

**Colar lista**  
Use o botão **Colar lista**. O exemplo no app muda conforme o modo.

**Quarteto** (sem central/oposto):

```text
LEVANTADOR
01: Levantador 1
02: Levantador 2

LÍBERO
03: Libero 1
04: Libero 2

ATACANTE
05: Atacante 1
06: Atacante 2
07: Atacante 3
08: Atacante 4
```

**Sexteto** (inclui central e oposto):

```text
LEVANTADOR
01: Levantador 1
02: Levantador 2

LÍBERO
03: Libero 1

ATACANTE
04: Atacante 1
05: Atacante 2

CENTRAL
06: Central 1

OPOSTO
07: Oposto 1
```

O app identifica as posições automaticamente.

**Limpar lista**  
Use o botão **Limpar lista** para remover todos os jogadores de uma vez.

#### Opções extras por jogador

| Opção | Quando usar |
| --- | --- |
| **Marcar A** | Atacante especial / destaque — não fica no mesmo time que outro A |
| **Bloqueia** | Marca quem tem boa rede — o sorteio equilibra os bloqueadores |

> Líbero não recebe a opção de bloqueio (faz sentido na regra do vôlei).

### 4. Embaralhe

Toque em **Embaralhar** e aguarde a animação. Os times aparecem com:

- Nome do time  
- Posição de cada um (badge `LEV`, `ATA`, `LIB`, `CEN`, `OPO`…)  
- Tags **A** (atacante especial) e **B** (bloqueia)

Se quiser outro sorteio sem refazer a lista: **Reembaralhar**.

### 5. Compartilhe

| Botão | Resultado |
| --- | --- |
| **Enviar no WhatsApp** | Abre o WhatsApp com texto limpo e legível (sem caracteres quebrados) |
| **Compartilhar imagem** | Gera um card em PNG dos times (Canvas 2D, nítido e pronto pro grupo) |

Exemplo de texto no WhatsApp:

```text
*VOLLEYSHUFFLE*
--------------------
Quarteto de Areia | 2 times
--------------------

*TIME ALPHA*
4 jogadores | 2 bloqueadores
- Levantador 1 (Levantador)
- Atacante 1 (Atacante) [A, Bloqueia]
- Atacante 2 (Atacante) [Bloqueia]
- Libero 1 (Líbero)
...
```

---

## Instalar como app (PWA)

O VolleyShuffle pode ser instalado no **celular** ou no **PC** e funcionar como aplicativo (tela cheia, atalho na área de trabalho / tela inicial).

| Plataforma | Como instalar |
| --- | --- |
| **Android (Chrome)** | Banner **Instalar VolleyShuffle** ou menu ⋮ → **Instalar app** |
| **PC (Chrome / Edge)** | Ícone de instalação na barra de endereço ou o banner do app |
| **iPhone / iPad (Safari)** | Compartilhar → **Adicionar à Tela de Início** |

---

## Rodando localmente

### Pré-requisitos

- [Node.js](https://nodejs.org/) 18+  
- npm (vem com o Node)

### Passos

```bash
# clone
git clone https://github.com/luanfca/volleyball-shuffler.git
cd volleyball-shuffler

# dependências
npm install

# desenvolvimento
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

### Scripts úteis

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm start` | Sobe o build (após `build`) |

---

## Deploy no Vercel

1. Acesse [vercel.com/new](https://vercel.com/new)  
2. Importe o repositório `luanfca/volleyball-shuffler`  
3. Framework: **Next.js** (detectado automaticamente)  
4. Clique em **Deploy**  

Não precisa de variáveis de ambiente.

Depois, se quiser, configure um domínio em **Project → Settings → Domains** (ex.: `volleyshuffle.vercel.app`).

---

## Tecnologias

- **[Next.js 14](https://nextjs.org/)** — App Router  
- **[React 18](https://react.dev/)** + **TypeScript**  
- **[Tailwind CSS](https://tailwindcss.com/)** — UI  
- **Canvas 2D** — imagem de compartilhamento (sem bugs de screenshot)  
- **PWA** — `manifest.json` + Service Worker (`public/sw.js`)

---

## Estrutura do projeto

```text
volleyball-shuffler/
├── app/
│   ├── globals.css      # tema premium, glass, mobile safe-area
│   ├── layout.tsx       # meta PWA, Open Graph
│   └── page.tsx         # fluxo completo do app + sorteio + share
├── public/
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── apple-touch-icon.png
│   ├── manifest.json
│   └── sw.js            # service worker (offline / install)
├── next.config.js
├── tailwind.config.js
├── vercel.json
└── package.json
```

---

## Fluxo do app

```text
Modo → Times → Jogadores → Embaralhar → Resultado
                                      ↘ WhatsApp / Imagem
```

Algoritmo (resumo):

1. Distribui **levantadores** em rodízio  
2. Distribui **líberos** em rodízio  
3. Coloca **atacantes** equilibrando bloqueadores e separando Atacantes A  
4. No sexteto, distribui **centrais** e **opostos**  
5. Ordena a lista de cada time por posição  

---

## Contribuindo

Sugestões e melhorias são bem-vindas.

1. Faça um fork  
2. Crie uma branch (`git checkout -b feature/minha-ideia`)  
3. Commit e push  
4. Abra um Pull Request  

---

## Licença

Projeto de uso livre para a comunidade do vôlei.  
Feito com 🏐 por [luanfca](https://github.com/luanfca).

---

<p align="center">
  <sub>Embaralhe. Jogue. Compartilhe.</sub>
</p>
