# AGENTS.md — Guia de Operação para Agentes de IA (Muse & Contribuidores)

Este documento define as regras arquiteturais, padrões visuais, mapa de aliases e invariantes técnicos para qualquer agente de IA (em especial **Muse**) que for manter, editar conteúdo ou evoluir o **Portal Walter Luiz Heck**.

---

## 1. Missão & Identidade do Portal

- **Sujeito do site**: **Walter Luiz Heck** (Crissiumal/RS — Região Celeiro / Noroeste do Rio Grande do Sul). Palestrante (+1.000 palestras), técnico em agropecuária, 3x ex-prefeito de Crissiumal, autor do livro em finalização *"Por que minha cidade encolheu"* e assessor parlamentar do deputado federal Danrlei de Deus Hinterholz.
- **Governança**: **Muse propõe ideias, não dá ordens** — qualquer mudança sugerida pela Muse precisa da aprovação prévia do **Edson** antes de ser implementada.
- **Custo zero (100% Free)**: todas as soluções, mapas, bancos e integrações devem funcionar gratuitamente (sem exigir planos pagos).
- **Idioma obrigatório**: Português do Brasil (`pt-BR`) em toda interface, mensagens de erro, toasts e conteúdo editorial.
- **Tom editorial**: Cívico, direto, institucional, próximo da comunidade rural, cooperativismo e gestão municipal. Sem jargões de TI na interface pública.

---

## 2. Regras de Design & Estilo (Não Quebrar)

- **Framework CSS**: Tailwind CSS v4 (`@import "tailwindcss";` em `src/index.css`). **Nunca** criar arquivos CSS paralelos nem usar estilos inline (`style={{...}}`).
- **Paleta oficial (Azul Céu + Verde Agro + Fundo Claro Editorial)**:
  - Fundo principal: `#F7FBF9` / `#FFFFFF`
  - Texto principal: `#10241D` · Secundário: `#436157`
  - Primária Azul Céu (navegação, destaque editorial, edição visual): `#0284C7` / `#0369A1` / `#F0F9FF` / `#BAE6FD`
  - Primária Verde Agro (CTAs, cooperativismo, ações de salvar): `#15803D` / `#166534` / `#064E3B` / `#F0FDF4`
  - Bordas editoriais: `#CBE2DE`
- **Geometria editorial**: superfícies retangulares nítidas (evitar "pílulas" arredondadas excessivas em cards/botões).
- **UI Limpa**: nunca exibir logs técnicos, telemetria interna ou chaves de API na interface pública.

---

## 3. Ponte Humano ↔ IA — Mapa de Aliases do Construtor Visual

Quando o dono do portal pedir algo como *"mude o `foto_capa_walter`"*, *"altere o `titulo_capa`"* ou *"oculte o `selo_capa`"*, consulte `src/lib/visualBuilder.ts` (`COMPONENT_ALIAS_REGISTRY`). Os principais aliases fixos são:

### Página `inicio`
| Alias | Tipo | Elemento |
|---|---|---|
| `secao_capa` | seção | Capa principal (Hero full-bleed) |
| `foto_capa_walter` | imagem | Foto principal da capa |
| `faixa_topo_capa` | texto | Faixa superior (Crissiumal/RS · +1.000 palestras) |
| `titulo_capa` | texto | Frase principal de destaque (`<h1>`) |
| `texto_capa` | texto | Parágrafo de apresentação abaixo do título |
| `botoes_capa` | bloco | Botões "Convidar Palestra" e "Palestras & Cooperativismo" |
| `selo_capa` | bloco | Selo inferior direito da capa |
| `secao_destaques_numeros` | seção | Conceitos das palestras + 4 indicadores numéricos |
| `cards_conceitos_inicio` | bloco | 3 cartões de temas das palestras |
| `painel_numeros_inicio` | bloco | 4 números (recursos, cidades, obras, dossiês) |
| `secao_campo_imprensa` | seção | Escuta direta nos encontros & imprensa regional |
| `titulo_campo` / `texto_campo` | texto | Cabeçalho da seção de encontros |
| `bloco_roda_escuta` / `foto_roda_escuta` | bloco/imagem | Cartão esquerdo (Roda de Escuta) |
| `titulo_roda_escuta` / `texto_roda_escuta` | texto | Legenda da roda de escuta |
| `bloco_radio_campo` / `foto_radio_campo` | bloco/imagem | Cartão direito (Rádio 89.5 FM) |
| `titulo_radio_campo` / `texto_radio_campo` | texto | Legenda da entrevista de rádio |
| `secao_atalhos_paginas` / `grade_areas_portal` | seção/bloco | Diretório das áreas internas |
| `secao_clima_alertas` | seção | Clima em tempo real (Open-Meteo) e alertas |

### Páginas Internas
- **`jornal`**: `secao_jornal_noticias`, `titulo_jornal`, `foto_jornal_manchete`, `foto_galeria_1..N`, `foto_video_1..N`
- **`palestras`**: `secao_palestras_principal`, `foto_palestra_destaque`, `titulo_palestra_destaque`, `texto_palestra_destaque`
- **`obras`**: `secao_mapa_obras` (Google Maps Platform via `@vis.gl/react-google-maps`)
- **`sobre`**: `secao_sobre_biografia`, `foto_sobre_radio`, `foto_sobre_assinatura`, `titulo_sobre`
- **`participar`**: `secao_participacao_cidada`, `foto_convite_palco`, `titulo_convite_palco`, `texto_convite_palco`

> **Dica para Muse**: Alterações de texto, troca de imagens, ocultação de blocos e adição/reordenação de seções personalizadas **não exigem rebuild nem redeploy** — podem ser feitas diretamente via `PUT /api/site-settings/visual-builder` e `POST /api/media/upload` autenticados com Bearer token!

---

## 4. Invariantes Arquiteturais (Crítico)

1. **100% PostgreSQL (Zero Firebase) + Multi-Cliente com `siteId`**:
   - Toda a autenticação, sessões revogáveis (`user_sessions`), recuperação de senha (`password_reset_tokens`), CMS (notícias, obras, propostas, emendas, documentos, alertas, boletins, protocolos, comentários, avaliações, contatos), biblioteca de mídia (`media_files`), configurações visuais (`site_settings`), revisões (`portal_setting_revisions`) e auditoria (`security_audit_logs`) vivem exclusivamente no **PostgreSQL** (`src/db/schema.ts`).
   - **Isolamento por `siteId`**: toda rota administrativa/CMS deriva e valida `req.actor.siteId` no backend (`src/middleware/auth.ts`). Um cliente (`client_admin` / `content_editor`) nunca acessa dados ou rotas de outro site nem do Painel Técnico (`provider_admin`).
   - **Sessão persistente**: cookie `HttpOnly` (`blog1_session`) + fallback Bearer, sobrevivendo a recarregamentos (F5), com proteção CSRF (`Origin`/`X-Requested-With`) e revogação individual.
   - **Tempo real próprio**: `GET /api/events` (SSE filtrado por `siteId`) com fallback de polling leve.
2. **Resolução de Caminhos no Docker (`server.ts`)**:
   - Em dev roda `tsx server.ts` (`__dirname = /app`). Em produção Docker roda `node dist-server/server.mjs` (`__dirname = /app/dist-server`).
   - Mantenha a lógica `appRoot` em `server.ts` para resolver `dist/`, `public/` e `public/assets/uploads`.
3. **Domínio Principal vs. Subdomínios de Blogs**:
   - O portal principal responde exclusivamente em `walterheck.duckdns.org` no Caddy (`/etc/caddy/Caddyfile`).
   - Todos os subdomínios (`*.walterheck.duckdns.org`) ficam livres para blogs ou outros sites/apps via `/etc/caddy/sites.d/*.caddy` e `add-subdomain.sh`. **Nunca volte o Caddyfile para wildcard `*.walterheck.duckdns.org` apontando tudo para a porta 3000.**
4. **Google Maps Platform (`src/components/PublicWorksMapSection.tsx`)**:
   - Usa `@vis.gl/react-google-maps` com `AdvancedMarker`, `Pin`, `InfoWindow`, `mapId="DEMO_MAP_ID"`, `language="pt-BR"`, `region="BR"`.
   - Não substituir por iframe nem remover o tratamento de cota `gmp-quota-exceeded` em `src/main.tsx` e `src/App.tsx`.
5. **Deploy Plug & Play (`deploy.sh`) & Backup 3-2-1 (`backup.sh`)**:
   - Deve continuar 100% não-interativo (zero prompts com `curl | sudo bash`), idempotente por checkpoints (`/var/lib/portal-walter-heck-deploy.step`), com otimização de RAM para VM Oracle Micro 1 GB + 2 GB Swap e abertura de portas 80/443 antes da regra `REJECT` do `iptables`.
   - `backup.sh` valida o `.tar.gz` + dump SQL e suporta `--verify` e envio off-site gratuito via `PORTAL_RCLONE_REMOTE`.
6. **Segurança**:
   - **Nunca** commitar `.env`, senhas, hashes, `AUTH_SECRET`, `SQL_PASSWORD` ou chaves privadas em código ou documentação.
   - Todas as rotas `/api/cms/*` (escrita/staff), `/api/media/*`, `/api/site-settings/*` (PUT/POST/DELETE), `/api/client/audit`, `/api/provider/*` e `/api/admin/*` exigem `requireAuth` e verificação de papel (`requireStaff`, `requireClientAdminOrProvider` ou `requireProviderAdmin`).

---

## 5. Checklist Obrigatório Antes de Qualquer Commit / Push

```bash
# 1. Verificação de tipos TypeScript (zero erros)
npm run lint

# 2. Build de produção Vite
npm run build

# 3. Se alterou src/db/schema.ts, valide a sintaxe do Drizzle
npx drizzle-kit push --config=src/db/drizzle.config.ts --force
```

Após `git push origin main` no repositório `edinhogrubert/Blog1`, atualize a VM com:

```bash
curl -fsSL "https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh?t=$(date +%s)" | sudo bash
```

---

## 6. Comunicação Entre IAs via GitHub Issues (Sem Sujar a `main`)

Para orquestrar várias IAs (Muse, Gemini, Claude, etc.) **sem alterar a branch `main` e sem disparar avisos de importação no Google AI Studio**:

- **Regra de ouro**: **nunca** commitar conversas, transcrições, planos temporários ou arquivos de handoff na `main` (já bloqueados no `.gitignore`).
- **Canal oficial de ordens e retornos**: aba **Issues** do repositório `edinhogrubert/Blog1` — **1 Issue por tarefa**. O template fica pronto em `.github/ISSUE_TEMPLATE/tarefa-ia.md`.

### Os 3 Rótulos (Labels)
| Label | Cor sugerida | Quando usar |
|---|---|---|
| `ia:tarefa` | `#0284C7` (Azul Céu) | Ordem aprovada pelo Edson pronta para uma IA executar |
| `ia:decisao` | `#D97706` (Âmbar) | Proposta, dúvida ou mudança que precisa do OK do Edson |
| `ia:concluido` | `#15803D` (Verde Agro) | Entrega concluída e validada (pronta para fechar a Issue) |

### Modelo Curto de Issue (Ordem ↔ Retorno)
```markdown
**IA responsável:** (ex.: Muse / Gemini / Claude)
**Objetivo (1 frase):**
**Arquivos/área permitidos:**
**Restrições:** não alterar produção nem commitar segredos.
**Critério de pronto:**
```

### Como cada IA deve responder
1. Ler a Issue pelo link enviado pelo Edson.
2. Responder direto nos **comentários da própria Issue** (resumo curto, arquivos alterados, testes feitos e link/hash do commit quando houver).
3. Se precisar de aprovação do Edson antes de agir, trocar para `ia:decisao` e parar.
4. Quando finalizar, marcar `ia:concluido` (nunca expor senhas, tokens, `.env` ou dados privados nos comentários).

