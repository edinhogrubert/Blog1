import {
  ARCHIVE_DESK_URL,
  CLINIC_PHOTO_URL,
  HOME_COMMUNITY_LISTEN_URL,
  HOME_RADIO_FIELD_URL,
  LEAD_AVENUE_URL,
  LECTURE_SPEAKER_PHOTO_URL,
  LECTURE_STAGE_PHOTO_URL,
  SCHOOL_PHOTO_URL,
  SENATOR_PORTRAIT_URL,
  SPEAKER_RADIO_PHOTO_URL,
  SPEAKER_SIGNING_PHOTO_URL,
  TOWNHALL_PHOTO_URL,
} from '../data/seedData';
import type {
  CustomSectionType,
  PageSectionItem,
  PortalPage,
  VisualBuilderConfig,
} from '../types/portal';

export interface PortalGalleryImage {
  id: string;
  label: string;
  category: string;
  url: string;
}

export const PORTAL_IMAGE_LIBRARY: PortalGalleryImage[] = [
  {
    id: 'lib-capa-walter',
    label: 'Capa Principal — Walter com Bandeiras',
    category: 'Capa & Palestras',
    url: SENATOR_PORTRAIT_URL,
  },
  {
    id: 'lib-palestra-agrocom',
    label: 'Palestra no Palco — Evento Agrocooperativo',
    category: 'Capa & Palestras',
    url: LECTURE_SPEAKER_PHOTO_URL,
  },
  {
    id: 'lib-palestra-microfone',
    label: 'Palestra ao Microfone — Painel Azul/Verde',
    category: 'Capa & Palestras',
    url: LECTURE_STAGE_PHOTO_URL,
  },
  {
    id: 'lib-roda-escuta',
    label: 'Roda de Escuta com Produtores Rurais',
    category: 'Encontros em Campo',
    url: HOME_COMMUNITY_LISTEN_URL,
  },
  {
    id: 'lib-radio-campo',
    label: 'Entrevista Rádio 89.5 FM em Campo',
    category: 'Imprensa & Rádio',
    url: HOME_RADIO_FIELD_URL,
  },
  {
    id: 'lib-radio-estudio',
    label: 'Entrevista em Estúdio de Rádio',
    category: 'Imprensa & Rádio',
    url: SPEAKER_RADIO_PHOTO_URL,
  },
  {
    id: 'lib-assinatura-mandato',
    label: 'Registro Histórico — Assinatura em Crissiumal',
    category: 'Trajetória',
    url: SPEAKER_SIGNING_PHOTO_URL,
  },
  {
    id: 'lib-estrada-regional',
    label: 'Rodovia e Escoamento Regional (ERS-305)',
    category: 'Infraestrutura',
    url: LEAD_AVENUE_URL,
  },
  {
    id: 'lib-encontro-comunitario',
    label: 'Auditório e Encontro Regional',
    category: 'Encontros em Campo',
    url: TOWNHALL_PHOTO_URL,
  },
  {
    id: 'lib-unidade-saude',
    label: 'Estrutura Municipal de Saúde',
    category: 'Infraestrutura',
    url: CLINIC_PHOTO_URL,
  },
  {
    id: 'lib-escola-comunidade',
    label: 'Escola e Comunidade Rural',
    category: 'Comunidade',
    url: SCHOOL_PHOTO_URL,
  },
  {
    id: 'lib-acervo-mesa',
    label: 'Acervo e Documentação Municipal',
    category: 'Trajetória',
    url: ARCHIVE_DESK_URL,
  },
];

export interface ComponentAliasInfo {
  alias: string;
  page: PortalPage;
  kind: 'secao' | 'imagem' | 'texto' | 'bloco';
  description: string;
}

/**
 * Human & AI Friendly Alias Registry.
 * Every visible component in Edit Mode exposes its intuitive alias so a manager can
 * directly tell an AI assistant: "mude o foto_capa_walter" or "oculte o selo_capa".
 */
export const COMPONENT_ALIAS_REGISTRY: ComponentAliasInfo[] = [
  // Início
  { alias: 'secao_capa', page: 'inicio', kind: 'secao', description: 'Seção 1 — Capa Principal de abertura com foto de Walter' },
  { alias: 'foto_capa_walter', page: 'inicio', kind: 'imagem', description: 'Foto principal em tela cheia da capa inicial' },
  { alias: 'faixa_topo_capa', page: 'inicio', kind: 'texto', description: 'Faixa superior com cidade, cargo e +1.000 palestras' },
  { alias: 'titulo_capa', page: 'inicio', kind: 'texto', description: 'Frase principal em destaque na capa inicial' },
  { alias: 'texto_capa', page: 'inicio', kind: 'texto', description: 'Parágrafo de apresentação abaixo do título da capa' },
  { alias: 'botoes_capa', page: 'inicio', kind: 'bloco', description: 'Botões "Convidar Palestra" e "Palestras & Cooperativismo"' },
  { alias: 'selo_capa', page: 'inicio', kind: 'texto', description: 'Selo de identificação no canto inferior direito da capa' },

  { alias: 'secao_destaques_numeros', page: 'inicio', kind: 'secao', description: 'Seção 2 — Conceitos das Palestras e Indicadores Numéricos' },
  { alias: 'cards_conceitos_inicio', page: 'inicio', kind: 'bloco', description: 'Grade com os 3 cartões de temas das palestras' },
  { alias: 'painel_numeros_inicio', page: 'inicio', kind: 'bloco', description: 'Faixa com os 4 números (recursos, cidades, obras e dossiês)' },

  { alias: 'secao_campo_imprensa', page: 'inicio', kind: 'secao', description: 'Seção 3 — Escuta Direta nos Encontros & Imprensa Regional' },
  { alias: 'titulo_campo', page: 'inicio', kind: 'texto', description: 'Título da seção de encontros em campo e imprensa' },
  { alias: 'texto_campo', page: 'inicio', kind: 'texto', description: 'Resumo lateral da seção de encontros em campo' },
  { alias: 'bloco_roda_escuta', page: 'inicio', kind: 'bloco', description: 'Cartão esquerdo: Roda de Escuta com Produtores' },
  { alias: 'foto_roda_escuta', page: 'inicio', kind: 'imagem', description: 'Foto da roda de conversa com produtores e jovens rurais' },
  { alias: 'titulo_roda_escuta', page: 'inicio', kind: 'texto', description: 'Título abaixo da foto da roda de escuta' },
  { alias: 'texto_roda_escuta', page: 'inicio', kind: 'texto', description: 'Legenda abaixo da foto da roda de escuta' },
  { alias: 'bloco_radio_campo', page: 'inicio', kind: 'bloco', description: 'Cartão direito: Entrevista à Rádio 89.5 FM' },
  { alias: 'foto_radio_campo', page: 'inicio', kind: 'imagem', description: 'Foto da entrevista à Rádio 89.5 FM em campo' },
  { alias: 'titulo_radio_campo', page: 'inicio', kind: 'texto', description: 'Título abaixo da foto da entrevista de rádio' },
  { alias: 'texto_radio_campo', page: 'inicio', kind: 'texto', description: 'Legenda abaixo da foto da entrevista de rádio' },

  { alias: 'secao_atalhos_paginas', page: 'inicio', kind: 'secao', description: 'Seção 4 — Diretório de Áreas do Portal' },
  { alias: 'grade_areas_portal', page: 'inicio', kind: 'bloco', description: 'Grade de cartões que abrem cada página interna' },

  { alias: 'secao_clima_alertas', page: 'inicio', kind: 'secao', description: 'Seção 5 — Clima em Tempo Real e Alertas Regionais' },

  // Jornal
  { alias: 'secao_jornal_noticias', page: 'jornal', kind: 'secao', description: 'Jornal Agro & Cidades, Galeria de Fotos e Vídeos' },
  { alias: 'titulo_jornal', page: 'jornal', kind: 'texto', description: 'Título principal no cabeçalho do Jornal' },
  { alias: 'foto_jornal_manchete', page: 'jornal', kind: 'imagem', description: 'Foto principal da reportagem de manchete no Jornal' },
  { alias: 'foto_galeria_1', page: 'jornal', kind: 'imagem', description: 'Fotos da Galeria de Eventos (foto_galeria_1, foto_galeria_2...)' },
  { alias: 'foto_video_1', page: 'jornal', kind: 'imagem', description: 'Capas dos Vídeos de Depoimentos (foto_video_1, foto_video_2...)' },

  // Palestras
  { alias: 'secao_palestras_principal', page: 'palestras', kind: 'secao', description: 'Palestras, Livro, Transparência de Emendas e Dados Federais' },
  { alias: 'foto_palestra_destaque', page: 'palestras', kind: 'imagem', description: 'Foto principal de Walter ministrando palestra' },
  { alias: 'titulo_palestra_destaque', page: 'palestras', kind: 'texto', description: 'Título da palestra principal e do livro' },
  { alias: 'texto_palestra_destaque', page: 'palestras', kind: 'texto', description: 'Descrição principal das palestras e consultorias' },

  // Obras
  { alias: 'secao_mapa_obras', page: 'obras', kind: 'secao', description: 'Mapa Interativo de Obras e Infraestrutura Regional' },

  // Sobre
  { alias: 'secao_sobre_biografia', page: 'sobre', kind: 'secao', description: 'Biografia, Fotos Históricas, Acervo e Contato' },
  { alias: 'foto_sobre_radio', page: 'sobre', kind: 'imagem', description: 'Foto de Walter ao microfone em emissora de rádio' },
  { alias: 'foto_sobre_assinatura', page: 'sobre', kind: 'imagem', description: 'Foto histórica de assinatura em Crissiumal/RS' },
  { alias: 'titulo_sobre', page: 'sobre', kind: 'texto', description: 'Título principal da biografia em Sobre' },

  // Participar
  { alias: 'secao_participacao_cidada', page: 'participar', kind: 'secao', description: 'Solicitações, Protocolo, Avaliações, Newsletter e Convite' },
  { alias: 'foto_convite_palco', page: 'participar', kind: 'imagem', description: 'Foto no palco no bloco de convite de palestras' },
  { alias: 'titulo_convite_palco', page: 'participar', kind: 'texto', description: 'Título do bloco de convite para municípios e cooperativas' },
  { alias: 'texto_convite_palco', page: 'participar', kind: 'texto', description: 'Texto explicativo do bloco de convite de palestras' },
];

export const DEFAULT_VISUAL_BUILDER_CONFIG: VisualBuilderConfig = {
  pages: {
    inicio: [
      {
        id: 'sec-home-hero',
        alias: 'secao_capa',
        label: 'Capa Principal (Foto + Frase de Abertura)',
        kind: 'builtin',
        builtinKey: 'home_hero',
        hidden: false,
      },
      {
        id: 'sec-home-kpi',
        alias: 'secao_destaques_numeros',
        label: 'Conceitos das Palestras & Indicadores',
        kind: 'builtin',
        builtinKey: 'home_highlights_kpi',
        hidden: false,
      },
      {
        id: 'sec-home-field',
        alias: 'secao_campo_imprensa',
        label: 'Encontros Comunitários & Imprensa Regional',
        kind: 'builtin',
        builtinKey: 'home_field_press',
        hidden: false,
      },
      {
        id: 'sec-home-dir',
        alias: 'secao_atalhos_paginas',
        label: 'Diretório de Áreas do Portal',
        kind: 'builtin',
        builtinKey: 'home_directory',
        hidden: false,
      },
      {
        id: 'sec-home-weather',
        alias: 'secao_clima_alertas',
        label: 'Clima Regional & Alertas em Tempo Real',
        kind: 'builtin',
        builtinKey: 'home_weather',
        hidden: false,
      },
    ],
    jornal: [
      {
        id: 'sec-jornal-main',
        alias: 'secao_jornal_noticias',
        label: 'Diário Agro & Cidades + Galeria de Mídia',
        kind: 'builtin',
        builtinKey: 'jornal_main',
        hidden: false,
      },
    ],
    palestras: [
      {
        id: 'sec-palestras-main',
        alias: 'secao_palestras_principal',
        label: 'Palestras, Livro & Transparência de Recursos',
        kind: 'builtin',
        builtinKey: 'palestras_main',
        hidden: false,
      },
    ],
    obras: [
      {
        id: 'sec-obras-main',
        alias: 'secao_mapa_obras',
        label: 'Mapa Interativo de Obras Regionais',
        kind: 'builtin',
        builtinKey: 'obras_main',
        hidden: false,
      },
    ],
    sobre: [
      {
        id: 'sec-sobre-main',
        alias: 'secao_sobre_biografia',
        label: 'Trajetória, Acervo Público & Contato',
        kind: 'builtin',
        builtinKey: 'sobre_main',
        hidden: false,
      },
    ],
    participar: [
      {
        id: 'sec-participar-main',
        alias: 'secao_participacao_cidada',
        label: 'Protocolo Cidadão, Newsletter & Convite de Palestra',
        kind: 'builtin',
        builtinKey: 'participar_main',
        hidden: false,
      },
    ],
  },
  hiddenComponents: {},
  imageOverrides: {},
  textOverrides: {},
};

export function sanitizeAlias(raw: string, fallback: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function createCustomSectionTemplate(
  type: CustomSectionType,
  customAliasRaw?: string,
  indexHint = 1
): PageSectionItem {
  const stamp = Date.now().toString(36);
  const id = `sec-custom-${stamp}`;

  if (type === 'image_two_texts') {
    const alias = sanitizeAlias(customAliasRaw || '', `destaque_editorial_${indexHint}`);
    return {
      id,
      alias,
      label: 'Destaque Editorial (1 Imagem + 2 Textos)',
      kind: 'custom',
      customType: 'image_two_texts',
      hidden: false,
      data: {
        eyebrow: 'Destaque Regional · Desenvolvimento Local',
        title: 'Título da Nova Seção Editorial',
        textPrimary:
          'Primeiro bloco de texto: explique a iniciativa, a agenda no município ou o conceito central da palestra de forma direta e acessível.',
        textSecondary:
          'Segundo bloco de texto: acrescente resultados práticos, depoimentos de cooperados ou informações de participação para a comunidade.',
        imageUrl: HOME_COMMUNITY_LISTEN_URL,
        imageAlt: 'Registro comunitário da Região Celeiro',
        ctaLabel: 'Saiba mais',
        ctaPage: 'palestras',
        tone: 'white',
      },
    };
  }

  if (type === 'carousel') {
    const alias = sanitizeAlias(customAliasRaw || '', `carrossel_fotos_${indexHint}`);
    return {
      id,
      alias,
      label: 'Carrossel de Fotos & Legendas',
      kind: 'custom',
      customType: 'carousel',
      hidden: false,
      data: {
        eyebrow: 'Galeria Interativa · Registros em Campo',
        title: 'Carrossel de Encontros, Palestras & Cooperativismo',
        textPrimary: 'Use as setas para navegar pelos registros ou troque cada foto diretamente no Modo Gestor.',
        tone: 'sky',
        slides: [
          {
            id: `slide-${stamp}-1`,
            alias: `${alias}_foto_1`,
            imageUrl: LECTURE_SPEAKER_PHOTO_URL,
            title: 'Palestra sobre Desenvolvimento Municipal',
            caption: 'Compartilhando estratégias práticas para pequenas e médias cidades prosperarem.',
          },
          {
            id: `slide-${stamp}-2`,
            alias: `${alias}_foto_2`,
            imageUrl: HOME_COMMUNITY_LISTEN_URL,
            title: 'Roda de Escuta com Produtores Rurais',
            caption: 'Diálogo direto sobre agroindústria familiar e sucessão rural.',
          },
          {
            id: `slide-${stamp}-3`,
            alias: `${alias}_foto_3`,
            imageUrl: LECTURE_STAGE_PHOTO_URL,
            title: 'Agenda Agrocooperativa no Palco',
            caption: 'Mais de mil palestras realizadas em parceria com prefeituras e cooperativas.',
          },
        ],
      },
    };
  }

  if (type === 'two_columns') {
    const alias = sanitizeAlias(customAliasRaw || '', `dupla_fotos_${indexHint}`);
    return {
      id,
      alias,
      label: 'Grade de 2 Colunas (2 Fotos + Textos)',
      kind: 'custom',
      customType: 'two_columns',
      hidden: false,
      data: {
        eyebrow: 'Painel Comparativo · Cidades & Agro',
        title: 'Destaques Lado a Lado',
        textPrimary: 'Descrição do primeiro cartão em destaque com foco em gestão pública ou cooperativismo.',
        imageUrl: SPEAKER_RADIO_PHOTO_URL,
        imageAlt: 'Primeiro destaque fotográfico',
        secondaryTitle: 'Segundo Destaque Regional',
        secondaryText: 'Descrição do segundo cartão com resultados práticos nos municípios atendidos.',
        secondaryImageUrl: SPEAKER_SIGNING_PHOTO_URL,
        tone: 'white',
      },
    };
  }

  // callout_banner
  const alias = sanitizeAlias(customAliasRaw || '', `faixa_chamada_${indexHint}`);
  return {
    id,
    alias,
    label: 'Faixa de Chamada / Comunicado',
    kind: 'custom',
    customType: 'callout_banner',
    hidden: false,
    data: {
      eyebrow: 'Comunicado Especial · Agenda 2026',
      title: 'Leve esta palestra ou encontro técnico para a sua cidade',
      textPrimary:
        'Atendimento direto para prefeituras, câmaras, sindicatos rurais, associações comerciais e cooperativas da região.',
      textSecondary: 'Contato rápido: (55) 9 9157-2132 · heckmotivacional@gmail.com',
      ctaLabel: 'Solicitar Agenda',
      ctaPage: 'participar',
      tone: 'agro',
    },
  };
}

export function normalizeVisualBuilderConfig(raw: unknown): VisualBuilderConfig {
  const base = structuredClone(DEFAULT_VISUAL_BUILDER_CONFIG);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Partial<VisualBuilderConfig>;

  const pages: Record<PortalPage, PageSectionItem[]> = { ...base.pages };
  const pageKeys: PortalPage[] = ['inicio', 'jornal', 'palestras', 'obras', 'sobre', 'participar'];

  for (const key of pageKeys) {
    const incomingList = obj.pages?.[key];
    if (Array.isArray(incomingList) && incomingList.length > 0) {
      pages[key] = incomingList.filter(
        (item): item is PageSectionItem =>
          Boolean(item && typeof item.id === 'string' && typeof item.alias === 'string')
      );
    }
  }

  return {
    pages,
    hiddenComponents:
      obj.hiddenComponents && typeof obj.hiddenComponents === 'object'
        ? { ...obj.hiddenComponents }
        : {},
    imageOverrides:
      obj.imageOverrides && typeof obj.imageOverrides === 'object'
        ? { ...obj.imageOverrides }
        : {},
    textOverrides:
      obj.textOverrides && typeof obj.textOverrides === 'object'
        ? { ...obj.textOverrides }
        : {},
  };
}
