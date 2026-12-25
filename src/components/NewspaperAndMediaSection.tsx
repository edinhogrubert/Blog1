import { Camera, MessageSquare, Play, X } from 'lucide-react';
import { useState } from 'react';
import { getOpacityClass } from '../lib/appearance';
import { logEngagementEvent, submitComment } from '../services/portalService';
import type { Article, CommentItem, MediaItem } from '../types/portal';
import { SocialShareButtons } from './SocialShareButtons';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface NewspaperAndMediaSectionProps {
  articles: Article[];
  comments: CommentItem[];
  mediaItems: MediaItem[];
  municipalities: string[];
  selectedArticle: Article | null;
  onSelectArticle: (article: Article | null) => void;
  mediaOverlayOpacity?: number;
}

export function NewspaperAndMediaSection({
  articles,
  comments,
  mediaItems,
  municipalities,
  selectedArticle,
  onSelectArticle,
  mediaOverlayOpacity = 75,
}: NewspaperAndMediaSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [munFilter, setMunFilter] = useState<string>('Todas');
  const [lightboxMedia, setLightboxMedia] = useState<MediaItem | null>(null);

  // Comment form state
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentMun, setCommentMun] = useState(municipalities[0] || 'Crissiumal');
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentDone, setCommentDone] = useState(false);

  const categories = ['Todas', ...Array.from(new Set(articles.map((a) => a.category)))];

  const filteredArticles = articles.filter((a) => {
    if (categoryFilter !== 'Todas' && a.category !== categoryFilter) return false;
    if (munFilter !== 'Todas' && a.municipality !== munFilter) return false;
    return true;
  });

  const leadArticle = filteredArticles.find((a) => a.featured) || filteredArticles[0] || null;
  const secondaryArticles = filteredArticles.filter((a) => a.id !== leadArticle?.id).slice(0, 2);
  const briefArticles = filteredArticles.filter(
    (a) => a.id !== leadArticle?.id && !secondaryArticles.some((s) => s.id === a.id)
  );

  const photos = mediaItems.filter((m) => m.kind === 'photo');
  const videos = mediaItems.filter((m) => m.kind === 'video');

  const openArticleReader = (art: Article) => {
    onSelectArticle(art);
    setCommentDone(false);
    void logEngagementEvent({
      eventType: 'article_view',
      targetId: art.id,
      municipality: art.municipality,
    });
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArticle || commentAuthor.trim().length < 2 || commentText.trim().length < 5) return;
    setCommentBusy(true);
    try {
      await submitComment({
        targetId: selectedArticle.id,
        targetType: 'article',
        authorName: commentAuthor,
        municipality: commentMun,
        content: commentText,
      });
      setCommentAuthor('');
      setCommentText('');
      setCommentDone(true);
    } finally {
      setCommentBusy(false);
    }
  };

  const activeComments = selectedArticle
    ? comments.filter((c) => c.targetId === selectedArticle.id)
    : [];

  return (
    <section id="jornal" className="py-16 border-b border-[#DFD9CE] bg-[#FBF9F5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Newspaper Masthead & Filters */}
        <div className="border-b-2 border-[#15803D] pb-5 mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-1">
              Edição Regional · Jornal das Cidades &amp; Cooperativas
            </p>
            <EditableText
              alias="titulo_jornal"
              defaultText="Diário de Gestão Local & Agrocooperativismo"
              as="h2"
              className="text-3xl sm:text-4xl font-display font-bold text-[#10241D]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar notícias por município"
              value={munFilter}
              onChange={(e) => setMunFilter(e.target.value)}
              className="bg-white border border-[#DFD9CE] px-3 py-1.5 text-xs font-medium text-[#1C1917]"
            >
              <option value="Todas">Todos os municípios</option>
              {municipalities.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1 bg-[#F3EFE8] border border-[#DFD9CE] p-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3-Tier Broadsheet Grid */}
        {leadArticle ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-12 border-b border-[#DFD9CE]">
            {/* Tier 1: Lead Story (7 cols) */}
            <article className="lg:col-span-7 flex flex-col justify-between bg-white border border-[#DFD9CE]">
              {leadArticle.imageUrl && (
                <div className="relative aspect-[16/9] overflow-hidden bg-[#F3EFE8] border-b border-[#DFD9CE]">
                  <EditableImage
                    alias="foto_jornal_manchete"
                    label="Foto da Manchete Principal do Jornal"
                    src={leadArticle.imageUrl}
                    alt={leadArticle.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] mb-3">
                    <span className="font-semibold text-[#14532D]">{leadArticle.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {leadArticle.municipality} ({leadArticle.neighborhood})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{leadArticle.publishedAt}</span>
                    <span aria-hidden="true">·</span>
                    <span>{leadArticle.readTimeMinutes} min de leitura</span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-display font-semibold text-[#1C1917] leading-tight mb-3">
                    <button
                      type="button"
                      onClick={() => openArticleReader(leadArticle)}
                      className="text-left hover:text-[#14532D] transition-colors cursor-pointer"
                    >
                      {leadArticle.title}
                    </button>
                  </h3>
                  <p className="text-base text-[#57534E] leading-relaxed mb-6">
                    {leadArticle.subtitle}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#DFD9CE] flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => openArticleReader(leadArticle)}
                    className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Ler Reportagem &amp; Comentar
                  </button>
                  <SocialShareButtons
                    title={leadArticle.title}
                    targetId={leadArticle.id}
                    municipality={leadArticle.municipality}
                    compact
                  />
                </div>
              </div>
            </article>

            {/* Tier 2 & 3: Secondary Features + Community Briefs (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              {secondaryArticles.map((art) => (
                <article key={art.id} className="bg-white border border-[#DFD9CE] p-4 sm:p-5 flex flex-col sm:flex-row gap-4">
                  {art.imageUrl && (
                    <div className="relative w-full sm:w-28 h-44 sm:h-24 shrink-0 bg-[#F3EFE8] overflow-hidden border border-[#DFD9CE]">
                      <EditableImage
                        alias={`foto_noticia_${art.id}`}
                        label={`Foto da notícia: ${art.title}`}
                        src={art.imageUrl}
                        alt={art.title}
                        overlayPosition="bottom-right"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-[#57534E] mb-1">
                      <span className="font-semibold text-[#14532D]">{art.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{art.municipality}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{art.publishedAt}</span>
                    </div>
                    <h4 className="text-lg font-display font-semibold text-[#1C1917] leading-snug mb-1.5">
                      <button
                        type="button"
                        onClick={() => openArticleReader(art)}
                        className="text-left hover:text-[#14532D] transition-colors cursor-pointer"
                      >
                        {art.title}
                      </button>
                    </h4>
                    <p className="text-xs text-[#57534E] line-clamp-2 mb-2">{art.subtitle}</p>
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => openArticleReader(art)}
                        className="text-[#14532D] font-semibold hover:underline cursor-pointer"
                      >
                        Ler íntegra
                      </button>
                      <span className="text-[#57534E]">
                        {comments.filter((c) => c.targetId === art.id).length} sugestões
                      </span>
                    </div>
                  </div>
                </article>
              ))}

              {briefArticles.length > 0 && (
                <div className="bg-white border border-[#DFD9CE] divide-y divide-[#DFD9CE]">
                  <div className="px-5 py-3 bg-[#F3EFE8] text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                    Notas dos Bairros
                  </div>
                  {briefArticles.map((art) => (
                    <div key={art.id} className="px-5 py-3.5">
                      <div className="text-xs text-[#57534E] mb-1">
                        {art.category} · {art.municipality} · {art.readTimeMinutes} min
                      </div>
                      <button
                        type="button"
                        onClick={() => openArticleReader(art)}
                        className="text-left text-sm font-display font-semibold text-[#1C1917] hover:text-[#14532D] transition-colors cursor-pointer"
                      >
                        {art.title}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-8 bg-white border border-[#DFD9CE] text-center text-sm text-[#57534E] mb-12">
            Nenhuma reportagem encontrada para os filtros selecionados.
          </div>
        )}

        {/* Photo Gallery of Events & Video Testimonials */}
        <div id="galeria-midia" className="pt-14 space-y-12">
          {/* Event Photo Gallery */}
          <div>
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#14532D] font-semibold mb-1">
                  Cobertura Fotográfica Comunitária
                </p>
                <h3 className="text-2xl sm:text-3xl font-display font-semibold text-[#1C1917]">
                  Galeria de Eventos nos Bairros
                </h3>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#57534E]">
                <Camera className="w-4 h-4" />
                {photos.length} registros em campo
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {photos.map((photo, idx) => (
                <div
                  key={photo.id}
                  onClick={() => setLightboxMedia(photo)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setLightboxMedia(photo);
                    }
                  }}
                  className="group text-left bg-white border border-[#DFD9CE] hover:border-[#14532D] transition-colors cursor-pointer"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#F3EFE8]">
                    <EditableImage
                      alias={`foto_galeria_${idx + 1}`}
                      label={`Foto da Galeria #${idx + 1}: ${photo.title}`}
                      src={photo.mediaUrl}
                      alt={photo.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-[#57534E] mb-1">
                      {photo.municipality} · {photo.dateLabel}
                    </p>
                    <h4 className="text-sm font-display font-semibold text-[#1C1917] mb-1">
                      {photo.title}
                    </h4>
                    <p className="text-xs text-[#57534E] line-clamp-2">{photo.caption}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Resident Video Testimonials */}
          <div>
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#14532D] font-semibold mb-1">
                  Vozes da Comunidade
                </p>
                <h3 className="text-2xl sm:text-3xl font-display font-semibold text-[#1C1917]">
                  Vídeos de Depoimentos de Moradores
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {videos.map((video, idx) => (
                <div
                  key={video.id}
                  className="bg-white border border-[#DFD9CE] flex flex-col justify-between"
                >
                  <div>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setLightboxMedia(video)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setLightboxMedia(video);
                        }
                      }}
                      className="relative w-full aspect-[16/10] overflow-hidden bg-[#1C1917] block group cursor-pointer"
                    >
                      <EditableImage
                        alias={`foto_video_${idx + 1}`}
                        label={`Capa do Vídeo #${idx + 1}: ${video.title}`}
                        src={video.mediaUrl}
                        alt={video.title}
                        className="w-full h-full object-cover opacity-85 group-hover:opacity-75 transition-opacity"
                      />
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent transition-opacity duration-200 ${getOpacityClass(
                          mediaOverlayOpacity
                        )}`}
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="w-12 h-12 bg-white/95 text-[#14532D] flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                      <span className="pointer-events-none absolute bottom-2.5 right-2.5 px-2 py-0.5 bg-black/75 text-white font-mono-tabular text-[11px]">
                        {video.duration || '02:00'}
                      </span>
                    </div>

                    <div className="p-5">
                      <p className="text-xs text-[#57534E] mb-1">
                        {video.municipality} · {video.neighborhood || 'Região'} · {video.dateLabel}
                      </p>
                      <h4 className="text-lg font-display font-semibold text-[#1C1917] mb-2">
                        {video.title}
                      </h4>
                      {video.quote && (
                        <blockquote className="text-sm text-[#57534E] italic leading-relaxed mb-3">
                          “{video.quote}”
                        </blockquote>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 border-t border-[#DFD9CE] bg-[#FBF9F5] flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#1C1917] block">
                        {video.speakerName || 'Morador da Região'}
                      </span>
                      <span className="text-[#57534E]">{video.speakerRole}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxMedia(video)}
                      className="text-[#14532D] font-semibold hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Assistir relato
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Article Reader + Citizen Comments Drawer/Modal */}
      {selectedArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="article-modal-title"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#FBF9F5] border border-[#DFD9CE] max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 z-10 bg-white border-b border-[#DFD9CE] px-6 py-4 flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-[#14532D] uppercase tracking-wider">
                {selectedArticle.category} · {selectedArticle.municipality}
              </span>
              <button
                type="button"
                onClick={() => onSelectArticle(null)}
                aria-label="Fechar reportagem"
                className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 sm:p-8 bg-white">
              <div className="text-xs text-[#57534E] mb-2">
                Por {selectedArticle.author} · {selectedArticle.neighborhood} ·{' '}
                {selectedArticle.publishedAt} · {selectedArticle.readTimeMinutes} min de leitura
              </div>
              <h2
                id="article-modal-title"
                className="text-2xl sm:text-3xl font-display font-semibold text-[#1C1917] mb-3"
              >
                {selectedArticle.title}
              </h2>
              <p className="text-base text-[#57534E] leading-relaxed mb-6">
                {selectedArticle.subtitle}
              </p>

              {selectedArticle.imageUrl && (
                <div className="aspect-[16/9] mb-6 overflow-hidden border border-[#DFD9CE] bg-[#F3EFE8]">
                  <img
                    src={selectedArticle.imageUrl}
                    alt={selectedArticle.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="max-w-prose space-y-4 text-[15px] leading-relaxed text-[#1C1917] drop-cap">
                {selectedArticle.body.split('\n\n').map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              <div className="mt-8 pt-6 border-t border-[#DFD9CE]">
                <SocialShareButtons
                  title={selectedArticle.title}
                  targetId={selectedArticle.id}
                  municipality={selectedArticle.municipality}
                />
              </div>

              {/* Citizen Comments & Suggestions Area */}
              <div className="mt-10 pt-8 border-t border-[#DFD9CE]">
                <div className="flex items-center gap-2 mb-4">
                  <MessageSquare className="w-4 h-4 text-[#14532D]" />
                  <h3 className="text-xl font-display font-semibold text-[#1C1917]">
                    Comentários e Sugestões dos Cidadãos ({activeComments.length})
                  </h3>
                </div>

                <form onSubmit={handleCommentSubmit} className="bg-[#FBF9F5] border border-[#DFD9CE] p-4 mb-6 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="c-author" className="block text-xs font-medium text-[#57534E] mb-1">
                        Seu Nome
                      </label>
                      <input
                        id="c-author"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={commentAuthor}
                        onChange={(e) => setCommentAuthor(e.target.value)}
                        placeholder="Ex.: Maria das Graças"
                        className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="c-mun" className="block text-xs font-medium text-[#57534E] mb-1">
                        Município
                      </label>
                      <select
                        id="c-mun"
                        value={commentMun}
                        onChange={(e) => setCommentMun(e.target.value)}
                        className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm"
                      >
                        {municipalities.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="c-body" className="block text-xs font-medium text-[#57534E] mb-1">
                      Sua sugestão ou comentário sobre esta pauta
                    </label>
                    <textarea
                      id="c-body"
                      required
                      minLength={5}
                      maxLength={800}
                      rows={3}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Compartilhe sugestões para seu bairro ou dúvidas sobre o projeto..."
                      className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="submit"
                      disabled={commentBusy}
                      className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer"
                    >
                      {commentBusy ? 'Publicando...' : 'Publicar Sugestão'}
                    </button>
                    {commentDone && (
                      <span className="text-xs font-medium text-[#15803D]">
                        Sugestão registrada e visível para a coordenação local.
                      </span>
                    )}
                  </div>
                </form>

                <div className="space-y-3">
                  {activeComments.length === 0 ? (
                    <p className="text-sm text-[#57534E]">
                      Seja o primeiro morador a deixar uma sugestão nesta reportagem.
                    </p>
                  ) : (
                    activeComments.map((c) => (
                      <div key={c.id} className="border border-[#DFD9CE] bg-white p-4">
                        <div className="text-xs text-[#57534E] mb-1">
                          <strong className="text-[#1C1917]">{c.authorName}</strong> · {c.municipality}
                        </div>
                        <p className="text-sm text-[#1C1917] leading-relaxed">{c.content}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Photo / Video Testimonial Lightbox */}
      {lightboxMedia && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-lightbox-title"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#DFD9CE] max-w-2xl w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DFD9CE] flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#14532D]">
                {lightboxMedia.kind === 'video' ? 'Depoimento em Vídeo' : 'Registro Fotográfico'} ·{' '}
                {lightboxMedia.municipality}
              </span>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                aria-label="Fechar mídia"
                className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-[16/9] bg-[#1C1917] relative overflow-hidden">
              <img
                src={lightboxMedia.mediaUrl}
                alt={lightboxMedia.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {lightboxMedia.kind === 'video' && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex flex-col justify-end p-6 text-white">
                  <p className="text-xs uppercase tracking-widest text-white/80 mb-1">
                    Transcrição Verificada · Duração {lightboxMedia.duration || '02:00'}
                  </p>
                  {lightboxMedia.quote && (
                    <p className="text-base sm:text-lg font-display italic leading-snug">
                      “{lightboxMedia.quote}”
                    </p>
                  )}
                  <p className="text-xs text-white/90 mt-2 font-medium">
                    — {lightboxMedia.speakerName} ({lightboxMedia.speakerRole})
                  </p>
                </div>
              )}
            </div>
            <div className="p-5">
              <h4 id="media-lightbox-title" className="text-xl font-display font-semibold text-[#1C1917] mb-1">
                {lightboxMedia.title}
              </h4>
              <p className="text-sm text-[#57534E]">{lightboxMedia.caption}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
