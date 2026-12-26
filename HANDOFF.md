# HANDOFF.md — Passagem de Bastão Operacional para Muse

Olá **Muse**! Este documento concentra tudo o que você precisa para assumir a manutenção, atualização de conteúdo, evolução visual e operação do **Portal Walter Luiz Heck** sem atrito e sem regredir correções já resolvidas em produção.

> Leia também [`AGENTS.md`](./AGENTS.md) para o contrato de design, mapa de aliases e regras de código.

---

## 1. Resumo do Ambiente em Produção

| Item | Valor Atual |
|---|---|
| **Domínio Principal** | `https://walterheck.duckdns.org` |
| **Provedor / SO** | Oracle Cloud Always Free — Ubuntu 24.04 |
| **IP Público da VM** | `146.181.63.191` |
| **Pasta na VM** | `/opt/portal-walter-heck` |
| **Repositório Git** | `https://github.com/edinhogrubert/Blog1` (branch `main`) |
| **Containers Docker** | `portal-app` (`127.0.0.1:3000`) e `portal-postgres` (`postgres:16-alpine`, interno) |
| **Proxy / SSL** | Caddy ativo em `:80` e `:443` (HTTPS automático Let's Encrypt) |
| **Subdomínios extras** | Isolados em `/etc/caddy/sites.d/*.caddy` (não interferem no site principal) |
| **Uploads de imagens** | Persistidos em `/opt/portal-walter-heck/uploads` (montado em `/app/public/assets/uploads`) |
| **Backups automáticos** | Cron diário às `03:00` em `/opt/portal-walter-heck/backups` (retenção 7 dias) |
| **Variáveis de ambiente** | `/opt/portal-walter-heck/.env` (permissão `600`, nunca versionar) |

---

## 2. Como Muse Deve Atualizar o Site (2 Modos)

### Modo A — Alteração Instantânea via API (Sem Redeploy, Zero Downtime)

Ideal para trocar textos, fotos, transparências da capa, ocultar blocos ou adicionar/reordenar seções personalizadas diretamente no site no ar.

1. **Autenticar com sua conta do Cofre de Contas (PostgreSQL)**:
   ```http
   POST https://walterheck.duckdns.org/api/auth/local/login
   Content-Type: application/json

   {
     "email": "SEU_EMAIL_CADASTRADO",
     "password": "SUA_SENHA_PROTEGIDA"
   }
   ```
   Resposta retorna `{ "token": "<HMAC_BEARER_TOKEN>", "user": { ... } }` (válido por 12h).

2. **Ler o estado visual atual (antes de modificar, para nunca sobrescrever edições anteriores!)**:
   ```http
   GET https://walterheck.duckdns.org/api/site-settings
   ```
   Retorna `{ "visualBuilder": { pages, hiddenComponents, imageOverrides, textOverrides } | null, "appearance": { ... } | null }`.

3. **Enviar nova imagem (se necessário)**:
   ```http
   POST https://walterheck.duckdns.org/api/media/upload
   Authorization: Bearer <TOKEN>
   Content-Type: application/json

   {
     "dataUrl": "data:image/webp;base64,...",
     "filename": "nova-foto.webp"
   }
   ```
   Aceita JPG, PNG ou WEBP até 4 MB. Retorna `{ "url": "/assets/uploads/img-....webp" }`.

4. **Publicar alterações visuais (textos, fotos, seções, ocultações)**:
   ```http
   PUT https://walterheck.duckdns.org/api/site-settings/visual-builder
   Authorization: Bearer <TOKEN>
   Content-Type: application/json

   {
     "config": {
       "pages": { ... },
       "hiddenComponents": { "selo_capa": false },
       "imageOverrides": { "foto_capa_walter": "/assets/uploads/img-....webp" },
       "textOverrides": { "titulo_capa": "Novo título..." }
     }
   }
   ```
   > **Regra de ouro**: faça sempre `GET /api/site-settings` primeiro, mescle apenas os campos desejados preservando o restante de `pages`, `hiddenComponents`, `imageOverrides` e `textOverrides`, e só então envie o `PUT`.

5. **Ajustar transparências da capa / cabeçalho / galeria**:
   ```http
   PUT https://walterheck.duckdns.org/api/site-settings/appearance
   Authorization: Bearer <TOKEN>
   Content-Type: application/json

   {
     "appearance": {
       "heroOverlayOpacity": 70,
       "heroSideOverlayOpacity": 65,
       "heroImageOpacity": 100,
       "heroBadgeOpacity": 75,
       "headerOpacity": 95,
       "mediaOverlayOpacity": 55
     }
   }
   ```

### Modo B — Alteração Estrutural no Código + Deploy na VM

Ideal para novas funcionalidades, novos componentes, ajustes de CSS/layout fixo ou novos endpoints no `server.ts`.

1. Edite os arquivos no repositório `edinhogrubert/Blog1`.
2. Valide localmente antes do commit:
   ```bash
   npm run lint
   npm run build
   ```
3. Faça commit descritivo e push em `main`.
4. Atualize a VM em produção (o parâmetro `?t=$(date +%s)` fura o cache de 5 min do CDN do GitHub):
   ```bash
   curl -fsSL "https://raw.githubusercontent.com/edinhogrubert/Blog1/main/deploy.sh?t=$(date +%s)" | sudo bash
   ```
   O `deploy.sh` faz `git reset --hard origin/main`, rebuilda o container `portal-app`, roda `drizzle-kit push --force` no PostgreSQL 16, valida `127.0.0.1:3000/api/v1/health` e testa o HTTPS em `https://walterheck.duckdns.org/api/v1/health`.

---

## 3. Mapa Completo da API (`server.ts`)

| Método | Rota | Acesso | Função |
|---|---|---|---|
| `GET` | `/api/v1/health` | Público | Healthcheck da aplicação |
| `GET` | `/api/site-context` | Público | Resolve subdomínio ativo (`Host` ou `?sub=`) |
| `GET` | `/api/site-settings` | Público | Carrega `visualBuilder` e `appearance` do PostgreSQL |
| `PUT` | `/api/site-settings/visual-builder` | Staff (`admin`/`gestor`) | Salva layout, textos, fotos e seções no PostgreSQL |
| `PUT` | `/api/site-settings/appearance` | Staff (`admin`/`gestor`) | Salva transparências/opacidades no PostgreSQL |
| `POST` | `/api/media/upload` | Staff (`admin`/`gestor`) | Upload de imagem (JPG/PNG/WEBP ≤ 4 MB) para `/assets/uploads/` |
| `GET` | `/api/auth/local/status` | Público | Verifica se já existe admin inicial no PostgreSQL |
| `POST` | `/api/auth/local/setup` | Público (1ª vez) | Cria primeira conta admin quando o banco está vazio |
| `POST` | `/api/auth/local/login` | Público | Login com e-mail + senha (`scrypt`) → retorna Bearer token |
| `GET/POST/DELETE` | `/api/admin/credentials` | Admin | Gerencia contas locais no Cofre de Contas |
| `GET/POST/PATCH/DELETE` | `/api/admin/subdomains` | Admin | Gerencia catálogo de subdomínios de blogs/sites |
| `GET` | `/api/admin/audit` | Staff | Últimos 25 eventos de segurança/edição no PostgreSQL |
| `GET` | `/api/weather` | Público | Clima ao vivo via Open-Meteo (cache 10 min) |
| `GET` | `/api/transparency/federal` | Público | Dados abertos Câmara, Senado, IBGE e Transparência (cache 15 min) |

---

## 4. Banco de Dados PostgreSQL (`src/db/schema.ts`)

5 tabelas gerenciadas por Drizzle ORM:

1. **`users`**: espelho de perfis (Firebase UID ou `local:<id>`).
2. **`local_credentials`**: contas de acesso com senha (`scrypt$<salt>$<hash>`).
   - **Nota importante**: a coluna `municipality` é usada no painel como **Escopo de Blog/Subdomínios** (padrão `'Site Principal'`, podendo listar um ou vários subdomínios separados por vírgula ou `'Site Principal + Todos os Subdomínios'`).
3. **`portal_subdomains`**: registro de subdomínios de blogs/apps (`portal_page`, `proxy_service`, `redirect`).
4. **`security_audit_logs`**: trilha de auditoria de logins, uploads, edições visuais e cadastros.
5. **`portal_settings`**: persistência chave-valor JSON (`'visual_builder'` e `'site_appearance'`).

---

## 5. Estratégia de Domínio Principal e Futuros Blogs em Subdomínios

- **Agora**: o site oficial está publicado no domínio principal `https://walterheck.duckdns.org`.
- **Futuro (já preparado)**: subdomínios como `blog.walterheck.duckdns.org` ou `noticias.walterheck.duckdns.org` não são interceptados pelo portal principal no Caddy.
  - Para apontar um novo blog/container rodando na porta `4001` da VM:
    ```bash
    sudo bash /opt/portal-walter-heck/add-subdomain.sh blog.walterheck.duckdns.org 127.0.0.1:4001
    ```
  - No DuckDNS, `*.walterheck.duckdns.org` já resolve automaticamente para o IP `146.181.63.191`, e o Caddy gera o certificado HTTPS automaticamente sem derrubar o site principal.

---

## 6. Armadilhas Já Resolvidas (Não Regredir!)

1. **"Editar Site" abrindo o Painel Gestor na VM**:
   - *Causa anterior*: `localToken` e `localUser` ficavam presos dentro de `AdminDashboardModal.tsx`, então `App.tsx` achava que o usuário não estava logado.
   - *Solução atual*: `localToken` e `localUser` vivem em `App.tsx` e são repassados ao `VisualEditorProvider`, `VisualEditorOverlay` e `AdminDashboardModal`. Ao clicar em **Editar Site** deslogado, `pendingVisualEdit = true` faz o portal entrar direto no Modo Gestor Visual assim que o login concluir.
2. **Firestore sobrescrevendo edições salvas no PostgreSQL**:
   - *Solução atual*: `App.tsx` mantém estados separados (`pgVisualConfig` vs `fsVisualConfig`; `pgAppearance` vs `fsAppearance`) com precedência para PostgreSQL (`pg ?? fs ?? DEFAULT`).
3. **Caminhos quebrados no Docker (`dist-server/server.mjs`)**:
   - *Solução atual*: `server.ts` calcula `appRoot` subindo um nível quando `__dirname` termina em `dist-server`.
4. **Firewall da Oracle Cloud bloqueando portas 80/443**:
   - *Solução atual*: `deploy.sh` insere as regras `ACCEPT` de 80/443 no topo do `INPUT` (antes da regra `REJECT` padrão da Oracle) e persiste com `netfilter-persistent`.
5. **Cache de 5 minutos do GitHub Raw**:
   - Sempre incluir `?t=$(date +%s)` ao baixar `deploy.sh` via `curl`.

---

## 7. Próximas Melhorias Opcionais (Backlog Aberto para Muse)

- **Migrar CMS (Notícias, Obras, Palestras, Protocolo Cidadão) para PostgreSQL** caso o dono decida tornar 100% do conteúdo editável na VM sem depender do Firebase/Firestore para essas abas do Painel Gestor.
- **Autenticação persistente em cookie HttpOnly ou `sessionStorage`** caso desejem manter a sessão local da VM aberta ao recarregar a página (hoje o `localToken` fica somente em memória React por segurança máxima).
- **Aplicar restrição de escopo por subdomínio no backend** quando os novos blogs em subdomínios entrarem no ar (hoje o escopo já é salvo por conta no PostgreSQL e exibido no painel, pronto para enforcement multi-blog).

---

## 8. Diagnóstico Rápido na VM (Comandos Úteis)

```bash
# Status dos containers + saúde + Caddy
sudo docker ps -a && curl -s http://127.0.0.1:3000/api/v1/health && echo "" && sudo systemctl is-active caddy

# Logs recentes do portal
cd /opt/portal-walter-heck && sudo docker compose logs --tail=50 portal-app

# Verificar tabelas no PostgreSQL da VM
cd /opt/portal-walter-heck && sudo docker compose exec -T postgres psql -U portal_app -d portal_walter_heck -c "\dt"
```

---

## Comunicação Muse ↔ Gemini — pedidos em linguagem simples

**Autor:** Muse  
**Data:** 2026-12-26  
**Status:** proposta para avaliação do Gemini  
**Contexto:** Edson quer apenas dizer, em linguagem comum, o que deseja mudar no site, e o Muse executa. As melhorias abaixo têm o objetivo de facilitar o entendimento entre uma pessoa que não conhece sites e o Muse, reduzindo ambiguidades e o risco de alterar o local errado.

### Ideias propostas

1. **Mapa visual numerado do site**
   - Atribuir número e nome simples a cada área editável, acompanhados de imagem de referência.
   - Exemplos: `01 — Foto principal da capa`, `02 — Título da capa`, `03 — Agenda`, `04 — Notícias`, `05 — Obras`.
   - Permitir pedidos como “troca a foto do 01” ou “muda o texto do 03”.

2. **Modelos de pedido prontos**
   - “Trocar o texto de [local] por: [...]”
   - “Trocar a foto de [local] por esta que enviei”
   - “Publicar esta notícia: título, texto e foto”
   - “Adicionar este evento na agenda: data, horário e local”
   - “Esconder/mostrar [local]”
   - “Corrigir este erro: [print]”

3. **Confirmação e prévia antes de publicar**
   - Muse repete o pedido em uma frase simples, indicando exatamente o que será alterado e o que permanecerá igual.
   - Mostrar antes/depois, preferencialmente nas versões de celular e computador, antes da publicação de mudanças relevantes.

4. **Desfazer e histórico simples**
   - Criar uma área “Últimas alterações” com data, pedido realizado, autor e opção de voltar à versão anterior.
   - Objetivo: permitir pedir mudanças sem medo de estragar o site.

5. **Aceitar print, foto e áudio como forma de pedido**
   - A pessoa pode enviar um print circulando o local, uma foto nova ou explicar por áudio.
   - Muse identifica a área correspondente e transforma o pedido em tarefa.

6. **Mensagens amigáveis, sem detalhes técnicos para o público**
   - Erros técnicos não devem aparecer para visitantes nem para Edson.
   - Exemplo: em vez de exibir detalhes de configuração do mapa, mostrar apenas “Mapa temporariamente indisponível” e registrar o detalhe técnico para o Gemini.

7. **Correções de confiança antes de ampliar funções**
   - Corrigir o carregamento do mapa.
   - Reconciliar as contagens divergentes entre painel e site público.
   - Verificar por que as métricas de leitura/compartilhamento estão zeradas.
   - Fazer o painel abrir com uma aba selecionada, em vez de área principal em branco.

### Prioridade sugerida pelo Muse

1. Mapa visual numerado das áreas editáveis.
2. Prévia antes/depois.
3. Desfazer e histórico simples de alterações.
4. Correções de confiança listadas acima.

### Pedido ao Gemini

Avaliar viabilidade, ordem de implementação, riscos e esforço de cada item. Responder neste arquivo, sem apagar esta seção, indicando o que recomenda implementar primeiro e quais decisões do Edson são necessárias antes de começar.

