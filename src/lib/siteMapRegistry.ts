import type { PortalPage } from '../types/portal';

export interface ComponentAliasInfo {
  code: string;
  alias: string;
  page: PortalPage;
  kind: 'secao' | 'imagem' | 'texto' | 'bloco';
  friendlyName: string;
  description: string;
}

/**
 * Single Source of Truth for the Numbered Visual Site Map (01..N) & AI Aliases.
 * Shared between the frontend Visual Editor and GET /api/site-map for Muse/assistants.
 */
export const COMPONENT_ALIAS_REGISTRY: ComponentAliasInfo[] = [
  // Início (01–21)
  {
    code: '01',
    alias: 'foto_capa_walter',
    page: 'inicio',
    kind: 'imagem',
    friendlyName: 'Foto principal da capa',
    description: 'Foto principal em tela cheia da capa inicial',
  },
  {
    code: '02',
    alias: 'titulo_capa',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Título da capa',
    description: 'Frase principal em destaque na capa inicial',
  },
  {
    code: '03',
    alias: 'texto_capa',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Texto abaixo do título da capa',
    description: 'Parágrafo de apresentação abaixo do título da capa',
  },
  {
    code: '04',
    alias: 'faixa_topo_capa',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Faixa superior da capa',
    description: 'Faixa superior com cidade, cargo e +1.000 palestras',
  },
  {
    code: '05',
    alias: 'botoes_capa',
    page: 'inicio',
    kind: 'bloco',
    friendlyName: 'Botões principais da capa',
    description: 'Botões "Convidar Palestra" e "Palestras & Cooperativismo"',
  },
  {
    code: '06',
    alias: 'selo_capa',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Selo no canto da capa',
    description: 'Selo de identificação no canto inferior direito da capa',
  },
  {
    code: '07',
    alias: 'secao_capa',
    page: 'inicio',
    kind: 'secao',
    friendlyName: 'Seção inteira da capa',
    description: 'Seção 1 — Capa Principal de abertura com foto de Walter',
  },
  {
    code: '08',
    alias: 'cards_conceitos_inicio',
    page: 'inicio',
    kind: 'bloco',
    friendlyName: '3 cartões de temas das palestras',
    description: 'Grade com os 3 cartões de temas das palestras',
  },
  {
    code: '09',
    alias: 'painel_numeros_inicio',
    page: 'inicio',
    kind: 'bloco',
    friendlyName: 'Faixa dos 4 números',
    description: 'Faixa com recursos, cidades, obras e dossiês',
  },
  {
    code: '10',
    alias: 'secao_destaques_numeros',
    page: 'inicio',
    kind: 'secao',
    friendlyName: 'Seção de destaques e números',
    description: 'Seção 2 — Conceitos das Palestras e Indicadores Numéricos',
  },
  {
    code: '11',
    alias: 'titulo_campo',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Título dos encontros em campo',
    description: 'Título da seção de encontros em campo e imprensa',
  },
  {
    code: '12',
    alias: 'texto_campo',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Resumo dos encontros em campo',
    description: 'Resumo lateral da seção de encontros em campo',
  },
  {
    code: '13',
    alias: 'foto_roda_escuta',
    page: 'inicio',
    kind: 'imagem',
    friendlyName: 'Foto da roda de escuta',
    description: 'Foto da roda de conversa com produtores e jovens rurais',
  },
  {
    code: '14',
    alias: 'titulo_roda_escuta',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Título da roda de escuta',
    description: 'Título abaixo da foto da roda de escuta',
  },
  {
    code: '15',
    alias: 'texto_roda_escuta',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Legenda da roda de escuta',
    description: 'Legenda abaixo da foto da roda de escuta',
  },
  {
    code: '16',
    alias: 'foto_radio_campo',
    page: 'inicio',
    kind: 'imagem',
    friendlyName: 'Foto da entrevista na Rádio 89.5 FM',
    description: 'Foto da entrevista à Rádio 89.5 FM em campo',
  },
  {
    code: '17',
    alias: 'titulo_radio_campo',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Título da entrevista de rádio',
    description: 'Título abaixo da foto da entrevista de rádio',
  },
  {
    code: '18',
    alias: 'texto_radio_campo',
    page: 'inicio',
    kind: 'texto',
    friendlyName: 'Legenda da entrevista de rádio',
    description: 'Legenda abaixo da foto da entrevista de rádio',
  },
  {
    code: '19',
    alias: 'secao_campo_imprensa',
    page: 'inicio',
    kind: 'secao',
    friendlyName: 'Seção de encontros e imprensa',
    description: 'Seção 3 — Escuta Direta nos Encontros & Imprensa Regional',
  },
  {
    code: '20',
    alias: 'grade_areas_portal',
    page: 'inicio',
    kind: 'bloco',
    friendlyName: 'Grade de atalhos das áreas',
    description: 'Grade de cartões que abrem cada página interna',
  },
  {
    code: '21',
    alias: 'secao_clima_alertas',
    page: 'inicio',
    kind: 'secao',
    friendlyName: 'Faixa de clima e alertas',
    description: 'Seção 5 — Clima em Tempo Real e Alertas Regionais',
  },

  // Jornal (22–26)
  {
    code: '22',
    alias: 'titulo_jornal',
    page: 'jornal',
    kind: 'texto',
    friendlyName: 'Título da página Jornal',
    description: 'Título principal no cabeçalho do Jornal',
  },
  {
    code: '23',
    alias: 'foto_jornal_manchete',
    page: 'jornal',
    kind: 'imagem',
    friendlyName: 'Foto principal da notícia de capa',
    description: 'Foto principal da reportagem de manchete no Jornal',
  },
  {
    code: '24',
    alias: 'foto_galeria_1',
    page: 'jornal',
    kind: 'imagem',
    friendlyName: 'Fotos da galeria de eventos',
    description: 'Fotos da Galeria de Eventos (foto_galeria_1, foto_galeria_2...)',
  },
  {
    code: '25',
    alias: 'foto_video_1',
    page: 'jornal',
    kind: 'imagem',
    friendlyName: 'Capas dos vídeos',
    description: 'Capas dos Vídeos de Depoimentos (foto_video_1, foto_video_2...)',
  },
  {
    code: '26',
    alias: 'secao_jornal_noticias',
    page: 'jornal',
    kind: 'secao',
    friendlyName: 'Página Jornal & Mídia',
    description: 'Jornal Agro & Cidades, Galeria de Fotos e Vídeos',
  },

  // Palestras (27–30)
  {
    code: '27',
    alias: 'foto_palestra_destaque',
    page: 'palestras',
    kind: 'imagem',
    friendlyName: 'Foto destaque das palestras',
    description: 'Foto principal de Walter ministrando palestra',
  },
  {
    code: '28',
    alias: 'titulo_palestra_destaque',
    page: 'palestras',
    kind: 'texto',
    friendlyName: 'Título das palestras e livro',
    description: 'Título da palestra principal e do livro',
  },
  {
    code: '29',
    alias: 'texto_palestra_destaque',
    page: 'palestras',
    kind: 'texto',
    friendlyName: 'Texto das palestras e consultorias',
    description: 'Descrição principal das palestras e consultorias',
  },
  {
    code: '30',
    alias: 'secao_palestras_principal',
    page: 'palestras',
    kind: 'secao',
    friendlyName: 'Página Palestras & Cooperativismo',
    description: 'Palestras, Livro, Transparência de Emendas e Dados Federais',
  },

  // Obras (31)
  {
    code: '31',
    alias: 'secao_mapa_obras',
    page: 'obras',
    kind: 'secao',
    friendlyName: 'Mapa interativo de obras',
    description: 'Mapa Interativo de Obras e Infraestrutura Regional',
  },

  // Sobre (32–35)
  {
    code: '32',
    alias: 'titulo_sobre',
    page: 'sobre',
    kind: 'texto',
    friendlyName: 'Título da biografia (Sobre)',
    description: 'Título principal da biografia em Sobre',
  },
  {
    code: '33',
    alias: 'foto_sobre_radio',
    page: 'sobre',
    kind: 'imagem',
    friendlyName: 'Foto no estúdio de rádio (Sobre)',
    description: 'Foto de Walter ao microfone em emissora de rádio',
  },
  {
    code: '34',
    alias: 'foto_sobre_assinatura',
    page: 'sobre',
    kind: 'imagem',
    friendlyName: 'Foto histórica de assinatura (Sobre)',
    description: 'Foto histórica de assinatura em Crissiumal/RS',
  },
  {
    code: '35',
    alias: 'secao_sobre_biografia',
    page: 'sobre',
    kind: 'secao',
    friendlyName: 'Página Sobre & Acervo',
    description: 'Biografia, Fotos Históricas, Acervo e Contato',
  },

  // Participar (36–39)
  {
    code: '36',
    alias: 'foto_convite_palco',
    page: 'participar',
    kind: 'imagem',
    friendlyName: 'Foto no palco (Convite)',
    description: 'Foto no palco no bloco de convite de palestras',
  },
  {
    code: '37',
    alias: 'titulo_convite_palco',
    page: 'participar',
    kind: 'texto',
    friendlyName: 'Título do convite de palestras',
    description: 'Título do bloco de convite para municípios e cooperativas',
  },
  {
    code: '38',
    alias: 'texto_convite_palco',
    page: 'participar',
    kind: 'texto',
    friendlyName: 'Texto do convite de palestras',
    description: 'Texto explicativo do bloco de convite de palestras',
  },
  {
    code: '39',
    alias: 'secao_participacao_cidada',
    page: 'participar',
    kind: 'secao',
    friendlyName: 'Página Participação & Protocolo',
    description: 'Solicitações, Protocolo, Avaliações, Newsletter e Convite',
  },
];

const ALIAS_LOOKUP = new Map<string, ComponentAliasInfo>(
  COMPONENT_ALIAS_REGISTRY.map((item) => [item.alias, item])
);

export function getAliasInfo(alias: string): ComponentAliasInfo | undefined {
  return ALIAS_LOOKUP.get(alias);
}

export function getAliasCode(alias: string): string | undefined {
  return ALIAS_LOOKUP.get(alias)?.code;
}
