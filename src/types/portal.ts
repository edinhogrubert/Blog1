export type ArticleCategory =
  | 'Infraestrutura'
  | 'Saúde'
  | 'Educação'
  | 'Comunidade'
  | 'Economia Local'
  | 'Segurança'
  | 'Meio Ambiente';

export type ArticleStatus = 'published' | 'draft';

export interface Article {
  id: string;
  postCode?: number;
  sortOrder?: number;
  siteId?: number;
  title: string;
  subtitle: string;
  category: ArticleCategory;
  municipality: string;
  neighborhood: string;
  author: string;
  readTimeMinutes: number;
  imageUrl?: string;
  featured: boolean;
  status?: ArticleStatus;
  body: string;
  publishedAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MuralAd {
  id: number;
  siteId?: number;
  title: string;
  description: string;
  imageUrl?: string;
  linkUrl?: string;
  afterPosition: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type ProposalAxis =
  | 'Infraestrutura e Mobilidade'
  | 'Saúde Pública'
  | 'Educação e Juventude'
  | 'Desenvolvimento Regional'
  | 'Transparência e Gestão';

export type ProposalStatus = 'Em Tramitação' | 'Aprovado' | 'Em Execução' | 'Entregue';

export interface Proposal {
  id: string;
  siteId?: number;
  code: string;
  title: string;
  axis: ProposalAxis;
  status: ProposalStatus;
  municipalityScope: string;
  summary: string;
  impactMetric: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AmendmentArea =
  | 'Saúde'
  | 'Educação'
  | 'Infraestrutura'
  | 'Assistência Social'
  | 'Segurança'
  | 'Cultura e Esporte';

export type AmendmentStatus = 'Empenhada' | 'Em Execução' | 'Liquidada' | 'Paga';

export interface Amendment {
  id: string;
  siteId?: number;
  number: string;
  title: string;
  municipality: string;
  area: AmendmentArea;
  year: number;
  allocatedValue: number;
  paidValue: number;
  status: AmendmentStatus;
  federalSourceCode?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type InterventionType =
  | 'Pavimentação'
  | 'Saúde'
  | 'Educação'
  | 'Saneamento'
  | 'Mobilidade'
  | 'Iluminação';

export type WorkStatus = 'Em Execução' | 'Licitação' | 'Concluída' | 'Planejada';

export interface PublicWork {
  id: string;
  siteId?: number;
  title: string;
  municipality: string;
  neighborhood: string;
  interventionType: InterventionType;
  status: WorkStatus;
  progressPercent: number;
  budget: number;
  amendmentRef?: string;
  contractor?: string;
  expectedCompletion?: string;
  description: string;
  imageUrl?: string;
  lat: number;
  lng: number;
  createdAt?: string;
  updatedAt?: string;
}

export type DocumentCategory =
  | 'Prestação de Contas'
  | 'Declaração Pública'
  | 'Ofício e Requerimento'
  | 'Relatório de Mandato'
  | 'Emenda Orçamentária';

export interface PublicDocument {
  id: string;
  siteId?: number;
  code: string;
  title: string;
  category: DocumentCategory;
  year: number;
  summary: string;
  fileUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MediaItem {
  id: string;
  siteId?: number;
  kind: 'photo' | 'video';
  title: string;
  municipality: string;
  neighborhood?: string;
  dateLabel: string;
  caption: string;
  speakerName?: string;
  speakerRole?: string;
  quote?: string;
  mediaUrl: string;
  duration?: string;
  createdAt?: string;
}

export interface MediaFileRecord {
  id: number;
  siteId: number;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'document';
  url: string;
  uploadedBy: string;
  deletedAt: string | null;
  createdAt: string;
}

export interface Municipality {
  id: string;
  siteId?: number;
  name: string;
  state: string;
  ibgeCode: string;
  lat: number;
  lng: number;
  populationLabel?: string;
}

export interface ServiceAlert {
  id: string;
  siteId?: number;
  title: string;
  municipality: string;
  severity: 'Informativo' | 'Atenção' | 'Urgente';
  category: 'Defesa Civil e Chuvas' | 'Trânsito e Obras' | 'Saúde Pública' | 'Audiência Pública';
  message: string;
  active: boolean;
  createdAt?: string;
}

export interface CommentItem {
  id: string;
  siteId?: number;
  targetId: string;
  targetType: 'article' | 'proposal';
  authorName: string;
  municipality: string;
  content: string;
  createdAt?: string;
}

export type SatisfactionArea =
  | 'Saúde'
  | 'Infraestrutura'
  | 'Educação'
  | 'Transparência'
  | 'Atendimento do Gabinete';

export interface SatisfactionRating {
  id: string;
  siteId?: number;
  area: SatisfactionArea;
  municipality: string;
  score: number;
  feedback?: string;
  createdAt?: string;
}

export type RequestCategory =
  | 'Pavimentação e Vias'
  | 'Saúde e UBS'
  | 'Iluminação Pública'
  | 'Saneamento e Drenagem'
  | 'Educação e Escolas'
  | 'Segurança e Mobilidade';

export type RequestStatus = 'recebido' | 'em_analise' | 'encaminhado' | 'em_execucao' | 'concluido';

export interface CitizenRequest {
  id: string;
  siteId?: number;
  protocolCode: string;
  citizenName?: string;
  citizenContact?: string;
  municipality: string;
  neighborhood: string;
  category: RequestCategory;
  urgency: 'Normal' | 'Prioritária' | 'Urgente';
  description?: string;
  status: RequestStatus;
  assignedDepartment?: string;
  managerNotes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface NewsletterEdition {
  id: string;
  siteId?: number;
  editionNumber: number;
  subject: string;
  highlights: string;
  recipientCount: number;
  sentByEmail: string;
  createdAt?: string;
}

export interface NewsletterSubscriber {
  id: string;
  siteId?: number;
  name: string;
  email: string;
  municipality: string;
  active: boolean;
  createdAt?: string;
}

export interface ContactMessage {
  id: string;
  siteId?: number;
  senderName: string;
  senderEmail: string;
  municipality: string;
  subject: string;
  message: string;
  status: 'novo' | 'respondido';
  createdAt?: string;
}

export interface EngagementEvent {
  id: string;
  eventType: 'article_view' | 'social_share' | 'document_view' | 'search_query' | 'proposal_view';
  targetId: string;
  channel?: string;
  municipality?: string;
  createdAt?: string;
}

export type AdminLevel = 'provider_admin' | 'client_admin' | 'content_editor';

export interface ClientRecord {
  id: number;
  slug: string;
  name: string;
  contactName: string;
  contactEmail: string;
  plan: string;
  active: boolean;
  createdAt: string;
}

export interface SiteRecord {
  id: number;
  clientId: number;
  slug: string;
  primaryDomain: string;
  title: string;
  description: string;
  active: boolean;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'gestor' | 'cidadao';
  adminLevel?: AdminLevel;
  siteId?: number;
  allowedSiteIds?: number[];
  municipality?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SessionRecord {
  id: number;
  email: string;
  displayName: string;
  adminLevel: string;
  siteId: number;
  userAgent: string;
  ipAddress: string;
  expiresAt: string;
  lastSeenAt: string;
  createdAt: string;
  isCurrent?: boolean;
}

export interface AuditLogRecord {
  id: number;
  siteId: number;
  clientId: number | null;
  actorEmail: string;
  actorRole: string;
  actorType: 'provider_technical' | 'client_admin' | 'content_editor' | 'system';
  action: string;
  resourceType: string;
  target: string;
  reason: string;
  details: string;
  beforeJson?: string;
  afterJson?: string;
  createdAt: string;
}

export interface SiteAppearanceSettings {
  heroOverlayOpacity: number;
  heroSideOverlayOpacity: number;
  heroImageOpacity: number;
  heroBadgeOpacity: number;
  headerOpacity: number;
  mediaOverlayOpacity: number;
  updatedAt?: string;
}

export type PortalPage = 'inicio' | 'jornal' | 'palestras' | 'obras' | 'sobre' | 'participar';

export type BuiltinSectionKey =
  | 'home_hero'
  | 'home_highlights_kpi'
  | 'home_field_press'
  | 'home_directory'
  | 'home_weather'
  | 'jornal_main'
  | 'palestras_main'
  | 'obras_main'
  | 'sobre_main'
  | 'participar_main';

export type CustomSectionType =
  | 'image_two_texts'
  | 'carousel'
  | 'two_columns'
  | 'callout_banner';

export interface CarouselSlide {
  id: string;
  alias: string;
  imageUrl: string;
  title: string;
  caption: string;
  hidden?: boolean;
}

export interface CustomSectionData {
  eyebrow?: string;
  title?: string;
  textPrimary?: string;
  textSecondary?: string;
  imageUrl?: string;
  imageAlt?: string;
  secondaryImageUrl?: string;
  secondaryTitle?: string;
  secondaryText?: string;
  ctaLabel?: string;
  ctaPage?: PortalPage;
  tone?: 'sky' | 'agro' | 'white';
  slides?: CarouselSlide[];
}

export interface PageSectionItem {
  id: string;
  alias: string;
  label: string;
  kind: 'builtin' | 'custom';
  builtinKey?: BuiltinSectionKey;
  customType?: CustomSectionType;
  hidden: boolean;
  data?: CustomSectionData;
}

export interface VisualBuilderConfig {
  pages: Record<PortalPage, PageSectionItem[]>;
  hiddenComponents: Record<string, boolean>;
  imageOverrides: Record<string, string>;
  textOverrides: Record<string, string>;
}

export interface WeatherForecast {
  municipality: string;
  source: string;
  fetchedAt: string;
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    precipitation: number;
    rain: number;
    weather_code: number;
    wind_speed_10m: number;
  } | null;
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: number[];
    precipitation: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    precipitation_probability_max: number[];
  } | null;
}

export interface FederalTransparencyData {
  fetchedAt: string;
  sources: {
    senadoFederal: { status: string; count: number };
    camaraDeputados: { status: string; count: number };
    ibgeLocalidades: { status: string; count: number };
    portalTransparencia: { status: string; count: number };
  };
  senadoMaterias: Array<{
    codigo: string;
    identificacao: string;
    ementa: string;
    data: string;
  }>;
  camaraBills: Array<{
    id: number;
    siglaTipo: string;
    numero: number;
    ano: number;
    ementa: string;
    uri: string;
  }>;
  ibgeMunicipalities: Array<{
    id: number;
    nome: string;
    microrregiao: string;
    mesorregiao: string;
    uf: string;
  }>;
  portalEmendas: Array<{
    codigoEmenda: string;
    ano: number;
    autor: string;
    funcao: string;
    valorEmpenhado: string;
    valorPago: string;
  }>;
}
