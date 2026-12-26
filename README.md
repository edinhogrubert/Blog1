# Portal Walter Luiz Heck — Desenvolvimento Regional, Palestras & Agrocooperativismo

Portal editorial e cívico oficial de **Walter Luiz Heck** (Crissiumal/RS — Região Celeiro), construído com React, TypeScript, Express, PostgreSQL 16 (Drizzle ORM), Firebase/Firestore, Google Maps Platform e deploy automatizado com Docker + Caddy HTTPS.

- **Produção**: `https://walterheck.duckdns.org`
- **Repositório**: `https://github.com/edinhogrubert/Blog1`
- **Documentação para Agentes (Muse)**: veja [`AGENTS.md`](./AGENTS.md) e [`HANDOFF.md`](./HANDOFF.md)

---

## Principais Recursos

- **6 Páginas Dedicadas**:
  - `Início`: capa editorial em tela cheia, conceitos das palestras, indicadores numéricos, agenda em campo/imprensa, diretório e clima em tempo real (Open-Meteo).
  - `Jornal & Mídia`: reportagens regionais, galeria fotográfica, vídeos e comentários cidadãos.
  - `Palestras & Coop`: portfólio de palestras, livro *"Por que minha cidade encolheu"*, emendas e dados abertos federais (Câmara, Senado, IBGE).
  - `Mapa de Obras`: mapa interativo georreferenciado via Google Maps Platform (`@vis.gl/react-google-maps` + `AdvancedMarker`).
  - `Sobre & Docs`: trajetória em Crissiumal/RS, assessoria parlamentar, acervo documental e contato direto.
  - `Participar`: solicitações comunitárias sem login com protocolo em tempo real, avaliação de serviços e newsletter.
- **Modo Gestor Visual ("Editar Site")**:
  - Edição direta de textos, troca/upload de imagens (`/api/media/upload`), ocultação de blocos, adição e reordenação de seções personalizadas e **Guia de Aliases** para comunicação rápida com IA.
  - Persistência automática no **PostgreSQL** (VM) e **Firestore** (nuvem).
- **Painel Administrativo & Cofre de Senhas (PostgreSQL + `scrypt`)**:
  - Gestão de contas com senha protegida (`scrypt` + salt aleatório), controle de transparências da capa, auditoria de segurança e **escopo flexível** (Site Principal, um único subdomínio, vários subdomínios ou acesso global).
- **Subdomínios Livres para Blogs & Outros Sites**:
  - O portal principal opera exclusivamente em `walterheck.duckdns.org`, mantendo todos os `*.walterheck.duckdns.org` livres para blogs ou outros apps na mesma VM via `/etc/caddy/sites.d/*.caddy`.

---

## Stack Técnica

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4, Lucide Icons |
| Mapas | Google Maps Platform (`@vis.gl/react-google-maps`) |
| Backend | Node.js 22, Express 4 (`server.ts` / esbuild em produção) |
| Banco Relacional | PostgreSQL 16 + Drizzle ORM (`src/db/schema.ts`) |
| Tempo Real / Nuvem | Firebase Auth & Cloud Firestore (`firestore.rules`) |
| Proxy & SSL | Caddy 2 com HTTPS automático Let's Encrypt |
| Infraestrutura | Docker Compose otimizado para VPS 1 GB RAM + 2 GB Swap |

---

## Estrutura do Projeto

```text
.
├── AGENTS.md                 # Regras e mapa de aliases para agentes de IA (Muse)
├── HANDOFF.md                # Documento de passagem de bastão operacional para Muse
├── server.ts                 # Servidor Express (APIs REST, auth scrypt, uploads, proxy)
├── deploy.sh                 # Instalador/atualizador plug-and-play (8 etapas com checkpoint)
├── add-subdomain.sh          # Adiciona subdomínio de blog/app no Caddy sem downtime
├── backup.sh                 # Backup diário automatizado do PostgreSQL + uploads
├── Dockerfile                # Build multi-stage otimizado para pouca RAM
├── docker-compose.yml        # Orquestração portal-app + postgres:16-alpine
├── Caddyfile.template        # Modelo Caddy (apenas domínio principal + sites.d/*.caddy)
├── .env.example              # Variáveis de ambiente suportadas (sem segredos)
└── src/
    ├── App.tsx               # Shell multi-página, estado unificado de auth e hidratação
    ├── contexts/
    │   └── VisualEditorContext.tsx
    ├── components/
    │   ├── AdminDashboardModal.tsx
    │   ├── AdminInfrastructureTab.tsx
    │   ├── VisualEditorOverlay.tsx
    │   ├── VisualEditorPrimitives.tsx
    │   ├── CustomPageSection.tsx
    │   ├── PublicWorksMapSection.tsx
    │   ├── NewspaperAndMediaSection.tsx
    │   ├── TransparencyAndFederalSection.tsx
    │   ├── SenatorAboutAndDocsSection.tsx
    │   ├── CitizenEngagementSection.tsx
    │   ├── WeatherAndAlertsStrip.tsx
    │   └── AdvancedSearchModal.tsx
    ├── db/
    │   ├── index.ts          # Pool PostgreSQL + Drizzle
    │   ├── schema.ts         # Tabelas: users, local_credentials, portal_subdomains, security_audit_logs, portal_settings
    │   ├── repository.ts     # Queries tipadas e hash scrypt
    │   └── drizzle.config.ts
    ├── lib/
    │   ├── visualBuilder.ts  # Aliases, galeria de fotos e templates de seções
    │   ├── appearance.ts     # Controles de opacidade/transparência
    │   └── firebase.ts
    └── services/
        └── portalService.ts
```

---

## Desenvolvimento Local

```bash
# 1. Instalar dependências
npm install

# 2. Copiar variáveis de exemplo e configurar seu .env local
cp .env.example .env

# 3. Sincronizar schema no PostgreSQL
npx drizzle-kit push --config=src/db/drizzle.config.ts

# 4. Rodar em modo desenvolvimento (Express + Vite na porta 3000)
npm run dev

# 5. Validar TypeScript e build de produção
npm run lint
npm run build
```

---

## Deploy & Atualização na VPS (Ubuntu 24.04 / Oracle Cloud)

Instalação inicial ou atualização de código (zero perguntas, retoma de onde parou em caso de falha):

```bash
curl -fsSL "https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh?t=$(date +%s)" | sudo bash
```

### Adicionar um novo blog ou site em subdomínio (sem derrubar o portal principal)

```bash
sudo bash /opt/portal-walter-heck/add-subdomain.sh blog.walterheck.duckdns.org 127.0.0.1:4001
```

### Backup manual (o cron já executa automaticamente às 03:00)

```bash
sudo bash /opt/portal-walter-heck/backup.sh
```
