# ALTERAR.md — Plano de evolução e independência do Blog1

**Projeto:** Portal Walter Luiz Heck / plataforma Blog1  
**Repositório:** edinhogrubert/Blog1  
**Data:** 2026-12-26  
**Status:** proposta consolidada para aprovação. Este documento não representa implementação concluída.

Este documento reúne melhorias e decisões para orientar as próximas alterações. Complementa AGENTS.md e HANDOFF.md; não substitui as instruções operacionais existentes nem autoriza mudanças de código sem aprovação do responsável.

---

## 1. Objetivo

Evoluir o Blog1 para uma plataforma de sites administrada pelo próprio provedor, com:

- dados e autenticação sob controle da infraestrutura Blog1;
- PostgreSQL como fonte oficial e única dos dados persistentes;
- arquivos em armazenamento próprio;
- dois níveis administrativos claramente separados;
- isolamento por cliente e site;
- histórico transparente de acessos e alterações técnicas;
- operação cotidiana simples para pessoas sem conhecimento de desenvolvimento;
- integrações externas opcionais, sem Firebase como requisito.

**Diretriz central:** site público, painel do cliente, painel técnico, autenticação, CMS, arquivos e auditoria devem funcionar sem Firebase.

Independência do Firebase não significa necessariamente funcionamento sem internet. Mapas, fontes públicas, clima e envio de e-mail podem consultar provedores externos, desde que sejam integrações substituíveis e sua indisponibilidade não impeça a operação principal.

## 2. O que o HANDOFF já oferece e deve ser preservado

A leitura de HANDOFF.md, AGENTS.md e README.md identificou uma base útil. A evolução deve reaproveitá-la, sem reescrever o projeto desnecessariamente.

### 2.1 Infraestrutura

Preservar:
- aplicação Node/Express em Docker;
- PostgreSQL 16 com Drizzle ORM;
- Caddy para proxy reverso e HTTPS;
- deploy automatizado, não interativo e retomável;
- persistência dos uploads em volume/diretório próprio;
- rotina de backup do banco e dos uploads;
- healthcheck e comandos de diagnóstico;
- separação do domínio principal e dos subdomínios destinados a outros sites.

**Aprimoramento:** verificar se os backups também são copiados para destino independente da VM. Backup guardado apenas no mesmo servidor não protege contra perda da VM, falha de disco ou comprometimento do host.

### 2.2 Editor e publicação

Preservar:
- edição direta de textos e imagens;
- aliases e mapa visual numerado 01–39;
- upload de mídia sem redeploy;
- rascunhos;
- prévia Antes/Depois em computador e celular;
- publicação e descarte explícitos;
- histórico de versões e restauração;
- configuração visual e aparência persistidas no PostgreSQL.

Melhorar segurança e experiência, em vez de criar outro editor.

### 2.3 Comunicação simples

Preservar e evoluir:
- pedidos em português simples;
- modelos de pedidos para texto, imagem, notícia, evento e correção;
- possibilidade de usar prints, fotos e áudio no fluxo assistido;
- mensagens públicas amigáveis, sem detalhes técnicos;
- mapa de áreas editáveis para reduzir ambiguidades.

### 2.4 Melhorias que o HANDOFF registra como concluídas

O HANDOFF registra como implementados no código, entre outros:
- alternativa de mapa com Leaflet/OpenStreetMap quando não houver chave Google Maps;
- correção da aba inicial do perfil gestor;
- métricas no PostgreSQL;
- tabela de revisões e histórico/desfazer;
- mapa visual numerado;
- rascunho e prévia Antes/Depois.

**Atenção:** essas anotações são histórico/documentação, não prova suficiente de que tudo está presente na branch atual ou implantado na VM. Antes de depender desses recursos, conferir arquivos, schema, rotas, testes e ambiente real. Não duplicar funcionalidades que já existam e estejam validadas.

---

## 3. Modelo administrativo definitivo

A plataforma deverá suportar dois níveis principais de administração.

### 3.1 Administrador técnico / provedor

Representa a empresa que vende, hospeda, mantém e presta suporte aos sites, bem como desenvolvedores autorizados.

Permissões, conforme escopo concedido:
- administrar clientes e seus sites;
- configurar estrutura, páginas, componentes e aparência avançada;
- gerenciar domínios, subdomínios e integrações;
- prestar suporte e executar manutenção;
- gerenciar usuários e permissões dentro do escopo autorizado;
- consultar auditoria;
- executar manutenção, backup e restauração.

O acesso técnico deve ser identificado e auditado. Sempre que possível, o acesso de suporte deve ter escopo e prazo definidos, com concessão e revogação rastreáveis. Acesso permanente, se necessário ao contrato, também deve ser auditado.

### 3.2 Administrador do cliente

Representa o proprietário ou responsável pelo site. Deve ter interface simples, orientada por tarefas, para:
- publicar e editar notícias;
- atualizar textos, fotos, vídeos e documentos;
- atualizar eventos, obras e projetos;
- consultar e responder participações e mensagens;
- visualizar rascunhos, prévias e publicações;
- consultar o histórico de alterações;
- ver quando a equipe técnica acessou o site e o que alterou.

O administrador do cliente pode consultar o histórico técnico, mas não editar ou apagar os registros de auditoria.

### 3.3 Editor de conteúdo opcional

Perfil intermediário para publicar conteúdo, sem acesso a usuários, cobrança, domínios, infraestrutura ou configurações técnicas.

### 3.4 Isolamento obrigatório

Preparar o sistema para vários clientes e vários sites:
- cada registro de negócio deve estar associado ao cliente e, quando aplicável, ao site;
- toda consulta e mutação deve validar o escopo no backend;
- não confiar em filtros ou botões ocultos apenas no frontend;
- impedir acesso cruzado entre clientes, inclusive por IDs manipulados;
- definir permissões por função e por site;
- registrar concessão, alteração e revogação de acesso.

O campo municipality de local_credentials é descrito no HANDOFF como portador de escopo de blogs/subdomínios. Não ampliar essa convenção textual como solução definitiva: planejar modelagem relacional explícita de clientes, sites, usuários, vínculos e permissões, com migração compatível.

---

## 4. Independência total do Firebase

### 4.1 PostgreSQL como fonte oficial

O PostgreSQL da infraestrutura Blog1 deve se tornar a fonte oficial de todos os dados persistentes.

Migrar para tabelas e relacionamentos adequados:
- notícias e artigos;
- obras e atualizações de andamento;
- propostas e emendas;
- documentos públicos;
- itens de mídia e metadados;
- municípios e configurações de conteúdo;
- alertas e avisos;
- comentários;
- solicitações e protocolos cidadãos;
- avaliações e pesquisas de satisfação;
- contatos e mensagens;
- inscrições e edições de newsletter;
- perfis, usuários, funções e permissões;
- métricas e eventos de engajamento;
- configurações do site, rascunhos, revisões e auditoria.

Não usar uma tabela genérica única para substituir todas as coleções. Criar estruturas relacionais adequadas, índices, restrições, datas, estados e relacionamentos.

### 4.2 Autenticação própria

O projeto já possui autenticação local com senha protegida por scrypt, credenciais no PostgreSQL e tokens emitidos pelo servidor. Reaproveitar essa base e completar o ciclo de identidade:
- login e logout;
- criação e administração de usuários;
- recuperação de senha por token temporário;
- confirmação de e-mail, se exigida;
- alteração e redefinição de senha;
- expiração, renovação e revogação de sessões;
- proteção contra tentativas automatizadas;
- autorização por cliente, site e função;
- auditoria de logins, falhas relevantes, sessões e mudanças de permissão.

A recuperação por e-mail não exige Firebase. Pode usar SMTP configurável e tokens de uso único, com expiração e armazenamento seguro. O envio depende de um serviço de saída, mas não deve acoplar a autenticação a um fornecedor específico.

Não persistir tokens de sessão em armazenamento inseguro. Definir estratégia de cookie HttpOnly, Secure e SameSite, proteção CSRF e renovação/revogação compatível com a arquitetura.

### 4.3 Armazenamento próprio de arquivos

Consolidar imagens, vídeos, documentos e anexos no armazenamento persistente controlado pelo provedor:
- volumes persistentes, fora do ciclo de vida do container;
- organização lógica por cliente/site;
- validação real do tipo e tamanho do arquivo;
- nomes internos seguros e metadados no PostgreSQL;
- limites e compressão de imagens;
- suporte ao formato HEIC por conversão no servidor ou navegador, quando viável;
- miniaturas e variantes otimizadas;
- autorização de leitura e escrita;
- política de retenção e exclusão;
- backup e restauração dos arquivos junto com referências do banco.

Não armazenar arquivos grandes como Base64 dentro de JSON ou documentos Firestore.

### 4.4 Atualizações em tempo real

Substituir listeners do Firestore por mecanismos próprios:
- WebSocket ou Server-Sent Events para fluxos que realmente exigem atualização imediata;
- consultas periódicas para informações que não precisam ser instantâneas;
- notificações internas persistidas no PostgreSQL.

A indisponibilidade do canal em tempo real não pode impedir leitura e gravação normal pela API.

### 4.5 Remoção completa e comprovada

Desativar Firebase somente depois de:
- migrar e conferir os dados existentes;
- migrar usuários e estabelecer fluxo seguro de credenciais/reset de senha;
- trocar todas as leituras e gravações do frontend e backend;
- substituir listeners e autenticação;
- identificar e migrar eventuais arquivos e regras;
- remover SDKs, imports, configuração Firebase, regras e variáveis obsoletas;
- comprovar que nenhuma funcionalidade operacional depende do Firebase.

Não desligar o projeto Firebase nem remover os dados antigos antes da validação e da existência de backups verificáveis.

---

## 5. Inventário inicial de dependências a auditar

A inspeção realizada encontrou dependências diretas em src/lib/firebase.ts, src/services/portalService.ts e src/App.tsx.

O serviço de portal contém operações Firestore para coleções como artigos, obras, propostas, emendas, documentos, alertas, newsletter, perfis, mensagens e eventos. O aplicativo também registra subscriptions/listeners do Firestore para carregar coleções e configurações.

Esta é uma lista de trabalho, não uma afirmação de que todos os fluxos estejam ativos em produção:

| Área | Dependência identificada ou a confirmar | Destino |
|---|---|---|
| SDK e inicialização | src/lib/firebase.ts e configuração JSON | Remover após migração |
| Login e identidade | Firebase Auth, Google provider, sincronização de perfil | Autenticação própria |
| CMS | artigos, obras, propostas, emendas e documentos | API + PostgreSQL |
| Participação cidadã | solicitações, protocolos, comentários e avaliações | API + PostgreSQL |
| Comunicação | contatos, newsletter e alertas | API + PostgreSQL |
| Mídia | metadados e eventuais arquivos remotos | PostgreSQL + disco próprio |
| Métricas | eventos de engajamento | PostgreSQL |
| Aparência e editor | Firestore em paralelo com portal_settings | PostgreSQL como fonte única |
| Tempo real | onSnapshot e subscriptions | WebSocket/SSE ou polling |
| Regras de segurança | firestore.rules | Autorização no backend |

**Regra de migração:** cada função deve ter uma única fonte oficial de leitura e escrita. Não manter fallback silencioso alternando entre Firestore e PostgreSQL, pois isso pode ocultar falhas e produzir contagens ou conteúdos divergentes.

O HANDOFF registra precedência PostgreSQL sobre Firestore para aparência e editor visual. Essa precedência foi uma proteção de transição; após a migração, eliminar a duplicidade e manter apenas PostgreSQL.

---

## 6. Experiência self-service: simplificar o painel

### 6.1 Tela inicial “Hoje” / “Meu Site”

Apresentar ações claras, conforme módulos habilitados:
- Publicar notícia;
- Atualizar obra ou projeto;
- Adicionar evento;
- Responder participação;
- Atualizar fotos e documentos;
- Ver o que está aguardando aprovação.

### 6.2 Proteção contra perda de trabalho

Prioridade alta:
- confirmar antes de sair do editor com alterações não salvas;
- confirmar descarte e restauração de padrões;
- avisar antes de fechar/recarregar a página quando houver alterações pendentes;
- salvar rascunhos de forma confiável;
- oferecer recuperação de rascunho após falha ou fechamento inesperado;
- evitar que dois editores sobrescrevam silenciosamente o rascunho um do outro;
- indicar claramente o estado: rascunho, prévia ou publicado.

O rascunho deve ser identificado por usuário e site, com controle de concorrência/versionamento quando necessário. Não implementar autosave que publique diretamente.

### 6.3 Sessão e upload

- tornar a sessão local segura e previsível após recarregar a página;
- permitir renovação e revogação controladas;
- simplificar upload de fotos de celular;
- oferecer compressão automática e conversão de formatos quando possível;
- apresentar erros em linguagem comum, mantendo detalhes técnicos apenas nos logs.

### 6.4 Interface do cliente

- ocultar ferramentas de infraestrutura do administrador do cliente;
- deixar termos técnicos no painel do provedor;
- aumentar legibilidade e áreas de toque;
- reduzir botões e opções simultâneas;
- disponibilizar ajuda contextual curta;
- manter prévia em computador e celular;
- manter histórico e desfazer visíveis.

### 6.5 Pendências e rotina

Evoluir para uma caixa única de pendências, com notícias em rascunho, mensagens, solicitações e aprovações. Avisos como conteúdo parado há 30 dias devem ser informativos, não publicar nem alterar dados automaticamente.

A rotina deve ser leve e adequada ao volume real de conteúdo. Não assumir que o cliente precisa manter um jornal diário.

---

## 7. Auditoria e transparência entre provedor e cliente

Criar trilha de auditoria centralizada e protegida.

Para ações relevantes, registrar:
- cliente e site afetados;
- usuário/identidade responsável;
- tipo de administrador (provedor, cliente ou editor);
- data e hora;
- ação realizada;
- recurso afetado;
- resumo compreensível;
- estado anterior e posterior quando seguro e pertinente;
- origem/tipo de acesso e identificador de sessão, sem coletar dados excessivos.

O administrador do cliente deve ter uma tela simples “Histórico do suporte” que responda:
- quem da equipe técnica acessou;
- quando acessou;
- qual foi o motivo, quando informado;
- o que foi alterado;
- quais configurações ou conteúdos foram afetados;
- se houve publicação, restauração ou mudança de permissão.

Regras:
- logs não podem ser apagados ou alterados pelo painel comum;
- não registrar senhas, tokens, segredos, chaves privadas ou conteúdo sensível desnecessário;
- proteger logs contra adulteração e limitar acesso;
- definir retenção e política de exportação;
- registrar concessões e revogações de acesso técnico;
- apresentar ao cliente versão legível, sem expor detalhes internos de infraestrutura.

---

## 8. Integrações externas: opcionais e substituíveis

Não confundir independência do Firebase com a obrigação de hospedar todos os dados da internet.

- **Mapas:** manter alternativa gratuita baseada em OpenStreetMap/Leaflet, conforme descrito no HANDOFF. Google Maps pode ser opcional, nunca requisito para o portal abrir.
- **Clima:** Open-Meteo pode continuar como fonte externa, com cache e mensagem amigável se indisponível.
- **Dados públicos federais:** APIs públicas podem continuar externas, com cache, indicação de atualização e falha isolada.
- **E-mail:** usar SMTP configurável pelo provedor; não acoplar autenticação a Firebase.
- **IA:** recurso opcional; site e painel devem funcionar sem IA.
- **Mapas-base e fontes públicas:** sua dependência de internet deve ser explícita e não pode comprometer o restante do portal.

A aplicação deve degradar de forma controlada quando uma integração externa falhar.

---

## 9. Arquitetura de destino

Empresa provedora Blog1
- Painel técnico do provedor
  - Clientes e sites
  - Domínios e infraestrutura
  - Suporte e manutenção
  - Usuários e permissões
  - Auditoria global
- Plataforma própria
  - Frontend React
    - Site público de cada cliente
    - Painel simples do cliente
    - Painel técnico
  - API Node.js / Express
    - Autenticação e sessões
    - Autorização multi-cliente
    - CMS e participação
    - Editor, rascunhos e revisões
    - Auditoria e notificações
  - PostgreSQL
    - Clientes, sites e usuários
    - Conteúdo e configurações
    - Permissões e auditoria
  - Armazenamento persistente
    - Imagens, vídeos e documentos

Integrações externas opcionais: SMTP, mapas, clima, dados públicos e IA.

---

## 10. Ordem recomendada de implementação

Executar em etapas pequenas, com escopo fechado, evitando rodadas desnecessárias e sem reprogramar o que já estiver pronto.

### Fase 0 — Auditoria e segurança da transição

1. Inventariar todas as chamadas Firebase no frontend, backend, dependências, regras e variáveis.
2. Mapear coleções, documentos, usuários, arquivos, regras de acesso e volume de dados.
3. Conferir no código atual o que do HANDOFF está realmente implementado.
4. Mapear tabelas PostgreSQL existentes e endpoints já disponíveis.
5. Definir modelo de cliente/site/usuário/permissão.
6. Definir estratégia de backup, migração, reconciliação e rollback.

**Saída obrigatória:** inventário técnico e plano de migração aprovados antes de remover qualquer dependência.

### Fase 1 — Fundamento multi-cliente e auditoria

1. Modelar clientes e sites.
2. Modelar vínculos de usuários, funções e permissões.
3. Aplicar isolamento no backend.
4. Unificar auditoria de acesso, suporte, edição e publicação.
5. Criar visão de histórico legível para o cliente.

### Fase 2 — CMS e dados no PostgreSQL

1. Migrar módulos editoriais e administrativos.
2. Criar APIs próprias com validação e autorização.
3. Migrar dados existentes e conferir contagens/relacionamentos.
4. Substituir leituras e gravações Firestore no frontend.
5. Remover listeners de coleções já migradas.
6. Garantir que login local funcione em todas as tarefas do CMS.

### Fase 3 — Identidade e arquivos próprios

1. Completar autenticação, recuperação de senha e sessões.
2. Migrar perfis e vínculos.
3. Migrar arquivos/metadados para armazenamento próprio.
4. Testar permissões e recuperação de conta.
5. Preparar estratégia de migração de credenciais Firebase sem expor ou reutilizar hashes incompatíveis.

### Fase 4 — Self-service e confiabilidade

1. Proteger alterações não salvas.
2. Melhorar rascunho por usuário/site e concorrência.
3. Simplificar painel do cliente e criar tela “Hoje”.
4. Melhorar upload de celular.
5. Organizar pendências e ajuda contextual.

### Fase 5 — Tempo real e remoção final do Firebase

1. Substituir últimos listeners por WebSocket/SSE ou polling.
2. Rodar testes com chamadas Firebase bloqueadas.
3. Confirmar que nenhuma tela/endpoint tenta acessar Firebase.
4. Remover SDKs, arquivos de configuração, regras e variáveis obsoletas.
5. Atualizar README, AGENTS e HANDOFF.
6. Desativar Firebase somente após reconciliação final e aprovação.

---

## 11. Critérios obrigatórios de aceite

A migração não estará concluída apenas porque o build passou.

### Independência (Implementado localmente)
- [x] O frontend não importa Firebase Auth nem Firestore.
- [x] O backend não consulta nem grava Firebase.
- [x] Nenhuma operação principal exige conta Google/Firebase.
- [x] Não há listeners Firestore ativos (substituídos por SSE `/api/events` + polling leve).
- [x] Todas as funcionalidades CMS usam a API própria (`/api/cms/*`, `/api/public/*`).
- [x] Arquivos essenciais estão em armazenamento persistente próprio (`public/assets/uploads/site-<id>` + tabela `media_files`).
- [x] Configurações, rascunhos e revisões têm uma única fonte oficial (PostgreSQL).

### Funcionalidade (Implementado localmente)
- [x] Login, logout, recuperação e alteração de senha.
- [x] CRUD de notícias, obras, propostas, documentos e mídias.
- [x] Participação cidadã, protocolos, comentários e avaliações.
- [x] Contatos, newsletter e alertas.
- [x] Upload, leitura, exclusão autorizada (lixeira) e restauração de arquivos.
- [x] Métricas e histórico.
- [x] Editor visual, rascunho por usuário, prévia, publicação, desfazer e rollback.
- [x] Painel do cliente e painel técnico com permissões distintas.

### Segurança e multi-tenancy (Implementado localmente)
- [x] Um cliente não acessa dados de outro cliente manipulando IDs ou requisições.
- [x] O escopo `siteId` é validado no backend em todas as rotas.
- [x] Acesso técnico é auditado (`POST /api/provider/support-access` + `X-Support-Reason`).
- [x] Cliente consulta histórico técnico somente leitura (`GET /api/client/audit`) sem poder adulterá-lo.
- [x] Segredos e tokens não aparecem em logs ou respostas públicas.
- [x] Sessões podem ser revogadas (`user_sessions` + `/api/auth/sessions/:id/revoke`).
- [x] Recuperação de senha usa tokens de uso único e expiração de 30 minutos (`password_reset_tokens`).

### Resiliência e operação (Validação pendente na VM de produção após deploy)
- [x] Código 100% sem SDK/chamadas Firebase.
- [x] `backup.sh` atualizado com verificação de integridade e modo `--verify`.
- [ ] Executar `deploy.sh` na VM de produção e validar restauração real do PostgreSQL + uploads.
- [ ] Configurar e validar `PORTAL_RCLONE_REMOTE` na VM (`sudo bash backup.sh --verify`) para backup externo ativo.
- [x] Healthcheck (`/api/v1/health`) e logs operacionais não expõem segredos.
- [x] Falha de mapas, clima, e-mail (SMTP) ou IA não derruba o núcleo do site.

### Validação de código

Executar, no mínimo, os comandos definidos no AGENTS.md:

    npm run lint
    npm run build

Se houver alteração no schema, validar também a configuração Drizzle e as migrations em ambiente controlado. Não executar alterações destrutivas diretamente na produção sem backup e plano de rollback.

---

## 12. Regras de execução para agentes

- Ler AGENTS.md e HANDOFF.md antes de qualquer alteração.
- Preservar design, aliases, componentes e funcionalidades existentes fora do escopo.
- Não reescrever o portal do zero.
- Não remover Firebase antes da migração, reconciliação e testes.
- Não tratar recomendações ou anotações históricas do HANDOFF como prova de implementação atual.
- Não inventar dados de produção nem assumir que um recurso está implantado sem evidência.
- Não alterar produção, credenciais, DNS, firewall ou deploy sem autorização específica.
- Não incluir segredos, senhas, tokens, hashes ou chaves em commits/documentação.
- Separar claramente: planejado, implementado localmente, integrado na branch, implantado e validado em produção.
- Cada etapa deve entregar arquivos alterados, testes executados, resultado, riscos e pendências.
- Manter as decisões do responsável como autoridade final; agentes podem recomendar, não decidir mudanças de produto por conta própria.

---

## 13. Decisões consolidadas

1. O Blog1 deverá caminhar para independência total do Firebase.
2. PostgreSQL será a fonte oficial dos dados.
3. Autenticação e recuperação de senha serão próprias, sem Firebase.
4. Arquivos ficarão em armazenamento persistente controlado pelo provedor.
5. A plataforma terá administrador técnico/provedor e administrador do cliente.
6. O cliente terá transparência sobre acessos e alterações da equipe técnica.
7. A plataforma deverá suportar vários clientes e vários sites com isolamento rigoroso.
8. O painel do cliente será simples e orientado por tarefas.
9. Editor visual, mapa numerado, rascunho, prévia, histórico e rollback serão preservados e aprimorados.
10. Integrações externas poderão continuar existindo como serviços opcionais, substituíveis e isolados.
11. Nenhuma migração destrutiva ou desativação do Firebase ocorrerá antes da validação completa.

**Próxima ação proposta:** realizar a Fase 0 — auditoria e plano de migração. Este documento, por si só, não autoriza iniciar a implementação nem alterar a produção.
