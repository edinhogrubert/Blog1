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

export {
  COMPONENT_ALIAS_REGISTRY,
  getAliasCode,
  getAliasInfo,
  type ComponentAliasInfo,
} from './siteMapRegistry';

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
        id: 'sec-home-perfil-1',
        alias: 'bloco_trajetoria',
        label: 'Trajetória em Crissiumal',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Quem é · Crissiumal – RS',
          title: 'Trajetória de gestão, campo e diálogo com as comunidades',
          textPrimary:
            'Técnico em Agropecuária ligado a Crissiumal, no noroeste do Rio Grande do Sul, Walter Luiz Heck foi vice-prefeito (1997–2000) e exerceu três mandatos como prefeito do município (2001–2004, 2005–2008 e 2013–2015).\n\nAo longo de toda a vida pública, manteve presença próxima às famílias rurais, lideranças comunitárias e emissoras locais da Região Celeiro.',
          imageUrl: SPEAKER_RADIO_PHOTO_URL,
          imageAlt: 'Walter Luiz Heck em entrevista de rádio sobre gestão municipal e desenvolvimento regional',
          tone: 'white',
        },
      },
      {
        id: 'sec-home-perfil-2',
        alias: 'bloco_palestras_livro',
        label: 'Palestras, Livro & Assessoria',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Atuação Atual',
          title: 'Mais de mil palestras, livro e desenvolvimento regional',
          textPrimary:
            'Palestrante há mais de duas décadas — inclusive em parceria com cooperativas como o Sicredi —, reúne no livro em finalização “Por que minha cidade encolheu” os aprendizados de sua palestra “O que realmente faz uma cidade prosperar?”.\n\nTambém atua como assessor parlamentar do deputado federal Danrlei de Deus Hinterholz em pautas da Região Celeiro.',
          imageUrl: SPEAKER_SIGNING_PHOTO_URL,
          imageAlt: 'Registro histórico de Walter Luiz Heck em mandato municipal em Crissiumal/RS',
          ctaLabel: 'Conhecer Palestras & Livro',
          ctaPage: 'palestras',
          tone: 'sky',
        },
      },
      {
        id: 'sec-home-campo-1',
        alias: 'bloco_roda_escuta',
        label: 'Roda de Escuta em Campo',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Encontros em Campo',
          title: 'Roda de Escuta com Produtores e Juventude Rural',
          textPrimary:
            'Diálogo próximo com moradores, jovens produtores rurais e cooperativas sobre agroindústria familiar, geração de renda e fortalecimento das pequenas cidades.\n\nDemandas locais ouvidas diretamente em cada comunidade e levadas às palestras e encontros regionais.',
          imageUrl: HOME_COMMUNITY_LISTEN_URL,
          imageAlt: 'Walter Luiz Heck ouvindo moradores e lideranças durante encontro comunitário',
          ctaLabel: 'Entrar em Contato',
          ctaPage: 'participar',
          tone: 'white',
        },
      },
      {
        id: 'sec-home-campo-2',
        alias: 'bloco_radio_campo',
        label: 'Entrevista à Rádio 89.5 FM',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Imprensa Regional',
          title: 'Entrevista à Rádio 89.5 FM em Campo',
          textPrimary:
            'Participação constante em emissoras locais para prestar contas, debater caminhos para o desenvolvimento municipal e valorizar o cooperativismo.\n\nComunicação direta e transparente com quem vive o dia a dia do interior.',
          imageUrl: HOME_RADIO_FIELD_URL,
          imageAlt: 'Walter Luiz Heck concedendo entrevista à Rádio 89.5 FM durante encontro comunitário',
          tone: 'sky',
        },
      },
    ],
    jornal: [
      {
        id: 'sec-jornal-main',
        alias: 'secao_jornal_noticias',
        label: 'Notícias',
        kind: 'builtin',
        builtinKey: 'jornal_main',
        hidden: false,
      },
    ],
    palestras: [
      {
        id: 'sec-palestra-1',
        alias: 'palestra_principal',
        label: 'Palestra Principal',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Palestra Principal · +1.000 Realizadas',
          title: 'O que realmente faz uma cidade prosperar?',
          textPrimary:
            'Palestra emblemática de Walter Luiz Heck que analisa por que municípios semelhantes seguem caminhos opostos, unindo liderança local, ambiente empreendedor e visão de longo prazo.\n\nMais de 1.000 palestras realizadas para prefeituras, câmaras, feiras e entidades em diversos estados.',
          imageUrl: LECTURE_SPEAKER_PHOTO_URL,
          imageAlt: 'Walter Luiz Heck ministrando palestra sobre desenvolvimento local',
          ctaLabel: 'Convidar para palestra',
          ctaPage: 'participar',
          tone: 'white',
        },
      },
      {
        id: 'sec-palestra-2',
        alias: 'palestra_cooperativismo',
        label: 'Cooperativismo & Agro',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Cooperativismo & Agro',
          title: 'Associativismo, Cooperativas de Crédito e Agroindústria Familiar',
          textPrimary:
            'Experiência prática como técnico em agropecuária e consultor parceiro do Sicredi para organizar pequenos produtores, viabilizar agroindústrias familiares e reter valor no município.\n\nVoltada a cooperativas, sindicatos rurais, associações comerciais e encontros de juventude rural.',
          imageUrl: HOME_COMMUNITY_LISTEN_URL,
          imageAlt: 'Encontro comunitário sobre associativismo e agroindústria familiar',
          tone: 'sky',
        },
      },
      {
        id: 'sec-palestra-3',
        alias: 'palestra_gestao',
        label: 'Gestão Municipal',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Gestão Municipal',
          title: 'Erros e Acertos na Administração Municipal & Cooperação entre Poderes',
          textPrimary:
            'Conceitos práticos extraídos de três mandatos como prefeito (2001–2008 e 2013–2015) e um como vice-prefeito em Crissiumal sobre equilíbrio fiscal, participação social e eficiência nos serviços.\n\nIndicada para prefeitos, vereadores, secretários e equipes de gestão pública.',
          imageUrl: TOWNHALL_PHOTO_URL,
          imageAlt: 'Auditório e encontro regional sobre administração municipal',
          tone: 'white',
        },
      },
      {
        id: 'sec-palestra-4',
        alias: 'palestra_livro',
        label: 'Livro em Finalização',
        kind: 'custom',
        customType: 'image_two_texts',
        hidden: false,
        data: {
          eyebrow: 'Livro em Finalização',
          title: '“Por que minha cidade encolheu” — Diagnóstico de Cidades Pequenas',
          textPrimary:
            'Obra que reúne os principais conceitos das palestras de Walter Luiz Heck sobre êxodo populacional, infraestrutura, atração de empregos e o futuro das pequenas cidades brasileiras.\n\nSíntese de mais de 25 anos de gestão pública, campo e consultoria.',
          imageUrl: ARCHIVE_DESK_URL,
          imageAlt: 'Acervo e documentação do livro Por que minha cidade encolheu',
          ctaLabel: 'Solicitar informações do livro',
          ctaPage: 'participar',
          tone: 'sky',
        },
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
        label: 'Contato, Convites & Novidades',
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
    const alias = sanitizeAlias(customAliasRaw || '', `bloco_foto_${indexHint}`);
    return {
      id,
      alias,
      label: 'Bloco com Foto (Chapéu, Título, Texto e Botão opcional)',
      kind: 'custom',
      customType: 'image_two_texts',
      hidden: false,
      data: {
        eyebrow: 'Destaque',
        title: 'Título do Novo Bloco',
        textPrimary:
          'Escreva aqui o texto deste bloco. Você pode separar parágrafos usando Enter.',
        imageUrl: HOME_COMMUNITY_LISTEN_URL,
        imageAlt: 'Imagem do bloco',
        ctaLabel: '',
        ctaPage: 'participar',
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
