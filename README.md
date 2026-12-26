# Portal Walter Luiz Heck — Desenvolvimento Regional, Palestras & Agrocooperativismo

Portal editorial e cívico oficial de **Walter Luiz Heck** (Crissiumal/RS — Região Celeiro), construído com **React 19, TypeScript, Express, PostgreSQL 16 (Drizzle ORM)**, Google Maps Platform e deploy automatizado com Docker + Caddy HTTPS — **100% independente de Firebase/Firestore**.

- **Produção**: `https://walterheck.duckdns.org`
- **Repositório**: `https://github.com/edinhogrubert/Blog1`
- **Documentação Operacional**: veja [`AGENTS.md`](./AGENTS.md), [`HANDOFF.md`](./HANDOFF.md) e [`ALTERAR.md`](./ALTERAR.md)

---

## Principais Recursos

- **6 Páginas Dedicadas**:
  - `Início`: capa editorial em tela cheia, conceitos das palestras, indicadores numéricos, agenda em campo/imprensa, diretório e clima em tempo real (Open-Meteo).
  - `Jornal & Mídia`: reportagens regionais, galeria fotográfica, vídeos e comentários cidadãos.
  - `Palestras & Coop`: portfólio de palestras, livro *"Por que minha cidade encolheu"*, emendas e dados abertos federais (Câmara, Senado, IBGE).
  - `Mapa de Obras`: mapa interativo georreferenciado via Google Maps Platform (`@vis.gl/react-google-maps` + `AdvancedMarker`).
  - `Sobre & Docs`: trajetória em Crissiumal/RS, assessoria parlamentar, acervo documental e contato direto.
  - `Participar`: solicitações comunitárias sem login com protocolo em tempo real via SSE (`/api/events`), avaliação de serviços e newsletter.
- **Painel Self-Service ("Hoje") + 2 Níveis de Administração**:
  - **Painel do Cliente (`client_admin` / `content_editor`)**: tela inicial **"Hoje"** focada em tarefas (*Publicar notícia*, *Atualizar obra*, *Responder participação*), caixa única de pendências, formulários curtos com upload de foto otimizada no navegador (suporte a fotos grandes de celular e iPhone HEIC), avisos informativos de conteúdo parado (30+ dias), Biblioteca de Fotos/PDFs (com lixeira e restauração) e **Histórico transparente do suporte e versões**.
  - **Painel Técnico do Provedor (`provider_admin`)**: gestão multi-cliente (`clients`, `sites` com isolamento obrigatório por `siteId` no backend), troca de contexto de suporte com motivo auditado, gestão de contas e geração de links de redefinição de senha (uso único, 30 min), revogação de sessões ativas, subdomínios e auditoria global.
- **Editor Visual Blindado**:
  - Confirmação antes de sair/descartar/restaurar, aviso ao fechar aba com alterações pendentes, rascunho automático local no navegador + rascunho por usuário no PostgreSQL, botão **Desfazer** visível na barra, Prévia Antes/Depois e Mapa Numerado `01–39`.
- **Autenticação & Tempo Real 100% Próprios (PostgreSQL + SSE)**:
  - Senhas com `scrypt` + salt aleatório, sessões revogáveis persistidas no PostgreSQL (`user_sessions`) via cookie `HttpOnly` (sobrevive a F5), recuperação de senha com token de uso único e expiração de 30 min (+ SMTP opcional) e atualizações ao vivo por Server-Sent Events (`GET /api/events`) com fallback de polling leve.

---

## Stack Técnica

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4, Lucide Icons, `heic2any` |
| Mapas | Google Maps Platform (`@vis.gl/react-google-maps`) |
| Backend | Node.js 22, Express 4 (`server.ts` / esbuild em produção) |
| Banco Relacional | PostgreSQL 16 + Drizzle ORM (`src/db/schema.ts` — 28 tabelas com `siteId`) |
| Tempo Real | Server-Sent Events nativos (`/api/events`) + fallback polling |
| Proxy & SSL | Caddy 2 com HTTPS automático Let's Encrypt |
| Infraestrutura | Docker Compose otimizado para VPS 1 GB RAM + 2 GB Swap |

---

## Configuração de Variáveis de Ambiente

O projeto separa intencionalmente as configurações mínimas de desenvolvimento/sandbox das configurações completas da VPS:

- **`.env.example`** — **Sandbox do Google AI Studio / desenvolvimento local mínimo.** Contém apenas as variáveis essenciais de execução (`APP_URL`, `PORT` e conexão PostgreSQL `SQL_*`). No sandbox do AI Studio essas variáveis já são injetadas automaticamente pelo ambiente e pelo Cloud SQL, sem exigir configuração de domínio, SMTP ou Rclone.
- **`.env.vps.example`** — **Infraestrutura oficial da VPS (produção).** Modelo completo com todas as variáveis usadas por `docker-compose.yml`, `deploy.sh`, `backup.sh`, subdomínios (`BASE_DOMAIN`, `APP_BIND_HOST`), banco TCP (`SQL_PORT`), segurança (`AUTH_SECRET`, `ADMIN_PASSCODE`), envio de e-mail opcional (`SMTP_*`), backup externo 3-2-1 (`PORTAL_RCLONE_REMOTE`, `PORTAL_BACKUP_*`) e integrações opcionais (`VITE_GOOGLE_MAPS_API_KEY`, `TRANSPARENCIA_API_KEY`).

> **Importante:** Nunca commite o arquivo `.env` real. Na VPS, o `deploy.sh` cria e preserva o `.env` automaticamente sem sobrescrever credenciais existentes.

---

## Desenvolvimento Local

```bash
# 1. Instalar dependências
npm install

# 2. Copiar o modelo adequado para o seu ambiente
cp .env.example .env            # Sandbox / desenvolvimento mínimo
# ou: cp .env.vps.example .env  # Ambiente completo estilo VPS (Docker/SMTP/Rclone)

# 3. Sincronizar schema no PostgreSQL
npx drizzle-kit push --config=src/db/drizzle.config.ts

# 4. Rodar em modo desenvolvimento (Express + Vite na porta 3000)
npm run dev

# 5. Validar TypeScript e build de produção
npm run lint
npm run build
```

---

## Deploy, Subdomínios & Backup (VPS Ubuntu 24.04 / Oracle Cloud)

```bash
# Atualização plug-and-play (sem perguntas)
curl -fsSL "https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh?t=$(date +%s)" | sudo bash

# Adicionar subdomínio isolado para outro blog/app
sudo bash /opt/portal-walter-heck/add-subdomain.sh blog.walterheck.duckdns.org 127.0.0.1:4001

# Backup consistente PostgreSQL + uploads + envio off-site (rclone)
sudo bash /opt/portal-walter-heck/backup.sh

# Verificar integridade do último backup e destino off-site
sudo bash /opt/portal-walter-heck/backup.sh --verify
```
