import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Image as ImageIcon,
  MessageSquare,
  Search,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { logEngagementEvent, submitComment } from '../services/portalService';
import type { Article, CommentItem, MuralAd } from '../types/portal';
import { SocialShareButtons } from './SocialShareButtons';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface NewspaperAndMediaSectionProps {
  articles: Article[];
  muralAds?: MuralAd[];
  comments: CommentItem[];
  municipalities: string[];
  selectedArticle?: Article | null;
  onSelectArticle?: (article: Article | null) => void;
  portalBrandName?: string;
}

const INITIAL_VISIBLE_COUNT = 12;
const LOAD_MORE_STEP = 8;

function formatShortDate(isoOrDate: string | undefined): string {
  if (!isoOrDate) return '';
  const m = isoOrDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return isoOrDate;
}

function getSafeHref(url: string | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return null;
}

function EmptyAdInvite({ compact = false }: { compact?: boolean }) {
  return (
    <aside
      aria-label="Espaço publicitário disponível"
      className={`bg-white/80 border border-dashed border-[#CBE2DE] text-center ${
        compact ? 'px-4 py-3' : 'p-4'
      }`}
    >
      <p className="text-[11px] font-medium text-[#64748B] tracking-wide mb-1">
        Publicidade
      </p>
      <p className="text-xs text-[#436157] leading-relaxed">
        Sua marca pode aparecer aqui — anuncie neste portal.
      </p>
    </aside>
  );
}

function AdSlotCard({ ad, compact = false }: { ad: MuralAd; compact?: boolean }) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeLink = getSafeHref(ad.linkUrl);

  const content = (
    <div
      className={`bg-white border border-[#CBE2DE] transition-colors ${
        safeLink ? 'hover:border-[#0284C7]' : ''
      } ${compact ? 'p-3.5 flex items-center gap-3.5' : 'p-4 space-y-2.5'}`}
    >
      {ad.imageUrl && !imgFailed && (
        <div
          className={`bg-[#ECF6F4] overflow-hidden shrink-0 ${
            compact
              ? 'w-20 h-16 border border-[#CBE2DE]'
              : 'w-full aspect-[16/10] border border-[#CBE2DE]'
          }`}
        >
          <img
            src={ad.imageUrl}
            alt={ad.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-[#64748B] mb-0.5">Publicidade</p>
        <h4 className="text-sm font-semibold text-[#10241D] leading-snug">{ad.title}</h4>
        {ad.description && (
          <p className="text-xs text-[#436157] leading-relaxed mt-1 line-clamp-3">
            {ad.description}
          </p>
        )}
        {safeLink && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] mt-2">
            Saiba mais
            <ExternalLink className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );

  if (safeLink) {
    const isExternal = safeLink.startsWith('http://') || safeLink.startsWith('https://');
    return (
      <a
        href={safeLink}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        className="block focus-visible:outline-2 focus-visible:outline-[#0284C7]"
      >
        {content}
      </a>
    );
  }
  return <aside aria-label={`Anúncio: ${ad.title}`}>{content}</aside>;
}

export function NewspaperAndMediaSection({
  articles,
  muralAds = [],
  comments,
  municipalities,
  selectedArticle,
  onSelectArticle,
  portalBrandName = 'Walter Luiz Heck',
}: NewspaperAndMediaSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [imageLightbox, setImageLightbox] = useState<{ url: string; title: string } | null>(null);
  const [brokenImages, setBrokenImages] = useState<Set<string>>(() => new Set());

  // Comment form state
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentMun, setCommentMun] = useState(municipalities[0] || 'Crissiumal');
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentDoneFor, setCommentDoneFor] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  // If external search selects an article, expand it in-place and scroll gently to it
  useEffect(() => {
    if (!selectedArticle) return;
    const targetIdx = articles.findIndex((a) => a.id === selectedArticle.id);
    if (targetIdx >= visibleCount) {
      setVisibleCount(targetIdx + 4);
    }
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(selectedArticle.id);
      return next;
    });
    const timer = window.setTimeout(() => {
      const el = cardRefs.current[selectedArticle.id];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      onSelectArticle?.(null);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [selectedArticle, articles, visibleCount, onSelectArticle]);

  // Close image lightbox with Escape without changing scroll position
  useEffect(() => {
    if (!imageLightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setImageLightbox(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [imageLightbox]);

  // Filter by title or permanent code
  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return articles;
    const numericQ = q.replace(/^#/, '');
    return articles.filter((a) => {
      const codeStr = a.postCode ? String(a.postCode) : '';
      return (
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.body.toLowerCase().includes(q) ||
        (codeStr && codeStr === numericQ)
      );
    });
  }, [articles, searchQuery]);

  const visibleArticles = filteredArticles.slice(0, visibleCount);
  const hasMore = visibleArticles.length < filteredArticles.length;

  // Lightweight infinite scroll via IntersectionObserver
  useEffect(() => {
    if (!hasMore || !sentinelRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(filteredArticles.length, prev + LOAD_MORE_STEP));
        }
      },
      { rootMargin: '260px' }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, filteredArticles.length]);

  // Dynamic ads defined solely by the user (no hardcoded positions)
  const activeAds = useMemo(() => {
    return muralAds
      .filter((ad) => ad.active !== false)
      .slice()
      .sort((a, b) => a.afterPosition - b.afterPosition || a.id - b.id);
  }, [muralAds]);

  const adsByPosition = useMemo(() => {
    const map = new Map<number, MuralAd[]>();
    for (const ad of activeAds) {
      const list = map.get(ad.afterPosition) || [];
      list.push(ad);
      map.set(ad.afterPosition, list);
    }
    return map;
  }, [activeAds]);

  const trailingMobileAds = useMemo(() => {
    return activeAds.filter((ad) => ad.afterPosition > visibleArticles.length);
  }, [activeAds, visibleArticles.length]);

  const toggleExpand = (art: Article) => {
    const isCurrentlyExpanded = expandedIds.has(art.id);
    if (isCurrentlyExpanded) {
      const cardEl = cardRefs.current[art.id];
      const topBefore = cardEl ? cardEl.getBoundingClientRect().top : 0;
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.delete(art.id);
        return next;
      });
      if (openCommentsId === art.id) setOpenCommentsId(null);
      if (topBefore < 72 && cardEl) {
        window.requestAnimationFrame(() => {
          cardEl.scrollIntoView({ behavior: 'auto', block: 'nearest' });
        });
      }
    } else {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(art.id);
        return next;
      });
      void logEngagementEvent({
        eventType: 'article_view',
        targetId: art.id,
        municipality: art.municipality,
      });
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent, artId: string) => {
    e.preventDefault();
    if (commentAuthor.trim().length < 2 || commentText.trim().length < 5) return;
    setCommentBusy(true);
    try {
      await submitComment({
        targetId: artId,
        targetType: 'article',
        authorName: commentAuthor,
        municipality: commentMun,
        content: commentText,
      });
      setCommentAuthor('');
      setCommentText('');
      setCommentDoneFor(artId);
    } finally {
      setCommentBusy(false);
    }
  };

  return (
    <section id="jornal" className="py-6 sm:py-8 border-b border-[#CBE2DE] bg-[#F7FBF9]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Clean Personal Notícias Header */}
        <div className="border-b border-[#CBE2DE] pb-3 mb-5 flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#0284C7] mb-1">{portalBrandName}</p>
            <EditableText
              alias="titulo_jornal"
              defaultText="Notícias"
              as="h2"
              className="text-2xl sm:text-4xl font-display font-bold text-[#10241D]"
            />
            <p className="text-sm text-[#436157] mt-1">
              Comunicados, acontecimentos, avisos e informações em sequência contínua.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-[#436157] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              placeholder="Buscar por título ou código..."
              aria-label="Buscar notícia por título ou código"
              className="w-full bg-white border border-[#CBE2DE] pl-9 pr-3 py-2 text-sm text-[#10241D] focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>

        {/* Continuous Vertical Feed + User-Defined Right Advertising Column */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Feed Column */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-4">
            {visibleArticles.length === 0 ? (
              <div className="p-8 bg-white border border-[#CBE2DE] text-center text-sm text-[#436157]">
                {searchQuery.trim()
                  ? 'Nenhuma notícia encontrada para essa busca.'
                  : 'Ainda não há notícias publicadas.'}
              </div>
            ) : (
              visibleArticles.map((art, index) => {
                const position = index + 1;
                const isExpanded = expandedIds.has(art.id);
                const artComments = comments.filter((c) => c.targetId === art.id);
                const hasImage = Boolean(art.imageUrl && !brokenImages.has(art.id));
                const paragraphs = art.body
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean);
                const snippet = art.subtitle?.trim() || art.body.trim();
                const inlineAds = adsByPosition.get(position);

                return (
                  <div key={art.id} className="space-y-4">
                    <article
                      ref={(el) => {
                        cardRefs.current[art.id] = el;
                      }}
                      className={`bg-white border transition-colors ${
                        isExpanded ? 'border-[#0284C7]' : 'border-[#CBE2DE] hover:border-[#0284C7]/60'
                      }`}
                    >
                      <div className="grid grid-cols-[108px_1fr] sm:grid-cols-10 gap-3.5 sm:gap-5 p-3.5 sm:p-5 items-start">
                        {/* Image Slot: stays lateral even when expanded */}
                        <div className="sm:col-span-3 sm:row-span-2">
                          <div
                            role={hasImage ? 'button' : undefined}
                            tabIndex={hasImage ? 0 : undefined}
                            aria-label={hasImage ? `Ampliar imagem: ${art.title}` : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (hasImage && art.imageUrl) {
                                setImageLightbox({ url: art.imageUrl, title: art.title });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (hasImage && art.imageUrl && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                e.stopPropagation();
                                setImageLightbox({ url: art.imageUrl, title: art.title });
                              }
                            }}
                            className={`relative aspect-[4/3] w-full overflow-hidden bg-[#ECF6F4] border border-[#CBE2DE] group ${
                              hasImage ? 'cursor-zoom-in' : ''
                            }`}
                          >
                            {hasImage && art.imageUrl ? (
                              <>
                                <EditableImage
                                  alias={
                                    index === 0 ? 'foto_jornal_manchete' : `foto_noticia_${art.id}`
                                  }
                                  label={`Foto da notícia #${art.postCode ?? position}: ${art.title}`}
                                  src={art.imageUrl}
                                  alt={art.title}
                                  overlayPosition="bottom-right"
                                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                />
                                <img
                                  src={art.imageUrl}
                                  alt=""
                                  aria-hidden="true"
                                  className="hidden"
                                  onError={() => {
                                    setBrokenImages((prev) => new Set(prev).add(art.id));
                                  }}
                                />
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute bottom-1.5 right-1.5 bg-black/60 text-white p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <ZoomIn className="w-3.5 h-3.5" />
                                </span>
                              </>
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-[#436157]/60 gap-1 p-2 text-center">
                                <ImageIcon className="w-5 h-5" />
                                <span className="text-[10px]">Sem imagem</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Top-Right Region: Discreet brand mark, date & permanent code + Headline */}
                        <div className="sm:col-span-7 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-[#436157] mb-1">
                            <span className="font-medium text-[#15803D]">{portalBrandName}</span>
                            {art.publishedAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{formatShortDate(art.publishedAt)}</span>
                              </>
                            )}
                            {art.postCode && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums text-[#64748B]">
                                  Cód. {art.postCode}
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="text-base sm:text-xl font-display font-semibold text-[#10241D] leading-snug">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => toggleExpand(art)}
                              className="text-left hover:text-[#0284C7] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0284C7]"
                            >
                              {art.title}
                            </button>
                          </h3>
                        </div>

                        {/* Bottom-Right Region: Compact excerpt OR Full in-place content */}
                        <div className="col-span-2 sm:col-span-7 min-w-0">
                          {!isExpanded ? (
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => toggleExpand(art)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  toggleExpand(art);
                                }
                              }}
                              className="cursor-pointer space-y-2"
                            >
                              <p className="text-sm text-[#436157] leading-relaxed line-clamp-2 sm:line-clamp-3">
                                {snippet}
                              </p>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:text-[#0369A1]">
                                Continuar lendo
                                <ChevronDown className="w-3.5 h-3.5" />
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-4 pt-1">
                              <div className="space-y-3 text-[15px] leading-relaxed text-[#10241D] max-w-prose">
                                {paragraphs.map((para, pIdx) => (
                                  <p key={pIdx}>{para}</p>
                                ))}
                              </div>

                              <div className="pt-3 border-t border-[#CBE2DE] flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    aria-expanded={true}
                                    onClick={() => toggleExpand(art)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#ECF6F4] hover:bg-[#CBE2DE]/60 text-[#10241D] text-xs font-semibold cursor-pointer"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    Recolher
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenCommentsId((prev) =>
                                        prev === art.id ? null : art.id
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#436157] hover:text-[#10241D] cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    Comentários ({artComments.length})
                                  </button>
                                </div>

                                <SocialShareButtons
                                  title={art.title}
                                  targetId={art.id}
                                  municipality={art.municipality}
                                  compact
                                />
                              </div>

                              {openCommentsId === art.id && (
                                <div className="pt-3 border-t border-[#CBE2DE] space-y-3">
                                  <form
                                    onSubmit={(e) => void handleCommentSubmit(e, art.id)}
                                    className="bg-[#F7FBF9] border border-[#CBE2DE] p-3.5 space-y-2.5"
                                  >
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      <input
                                        type="text"
                                        required
                                        minLength={2}
                                        maxLength={80}
                                        placeholder="Seu nome"
                                        value={commentAuthor}
                                        onChange={(e) => setCommentAuthor(e.target.value)}
                                        className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm"
                                      />
                                      <select
                                        aria-label="Cidade"
                                        value={commentMun}
                                        onChange={(e) => setCommentMun(e.target.value)}
                                        className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm"
                                      >
                                        {municipalities.map((m) => (
                                          <option key={m} value={m}>
                                            {m}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <textarea
                                      required
                                      minLength={5}
                                      maxLength={800}
                                      rows={2}
                                      placeholder="Deixe seu comentário..."
                                      value={commentText}
                                      onChange={(e) => setCommentText(e.target.value)}
                                      className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm"
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <button
                                        type="submit"
                                        disabled={commentBusy}
                                        className="px-3.5 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer"
                                      >
                                        {commentBusy ? 'Enviando...' : 'Publicar comentário'}
                                      </button>
                                      {commentDoneFor === art.id && (
                                        <span className="text-xs font-medium text-[#15803D]">
                                          Comentário enviado.
                                        </span>
                                      )}
                                    </div>
                                  </form>

                                  {artComments.length > 0 && (
                                    <div className="space-y-2">
                                      {artComments.map((c) => (
                                        <div
                                          key={c.id}
                                          className="bg-[#F7FBF9] border border-[#CBE2DE] px-3.5 py-2.5 text-sm"
                                        >
                                          <p className="text-xs text-[#436157] mb-0.5">
                                            <strong className="text-[#10241D]">
                                              {c.authorName}
                                            </strong>{' '}
                                            · {c.municipality}
                                          </p>
                                          <p className="text-[#10241D] leading-relaxed">
                                            {c.content}
                                          </p>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </article>

                    {/* User-defined inline ads for phones/tablets at exact configured positions */}
                    {inlineAds && inlineAds.length > 0 && (
                      <div className="lg:hidden space-y-3">
                        {inlineAds.map((ad) => (
                          <AdSlotCard key={`inline-ad-${ad.id}`} ad={ad} compact />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Infinite scroll sentinel + accessible fallback button */}
            {hasMore && (
              <div ref={sentinelRef} className="pt-4 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(filteredArticles.length, prev + LOAD_MORE_STEP))
                  }
                  className="px-5 py-2.5 bg-white border border-[#CBE2DE] hover:border-[#0284C7] text-sm font-medium text-[#10241D] cursor-pointer"
                >
                  Mostrar mais notícias ({filteredArticles.length - visibleArticles.length})
                </button>
              </div>
            )}

            {/* Mobile: user-defined ads placed beyond the currently loaded count, or single discreet invite when none exist */}
            <div className="lg:hidden space-y-3 pt-2">
              {activeAds.length === 0 ? (
                <EmptyAdInvite compact />
              ) : (
                trailingMobileAds.map((ad) => (
                  <AdSlotCard key={`trailing-ad-${ad.id}`} ad={ad} compact />
                ))
              )}
            </div>
          </div>

          {/* Right Sidebar Advertising Column (desktop lg+ — strictly user-defined ads) */}
          <div className="hidden lg:block lg:col-span-4 xl:col-span-3 space-y-4 sticky top-24">
            {activeAds.length === 0 ? (
              <EmptyAdInvite />
            ) : (
              activeAds.map((ad) => <AdSlotCard key={`sidebar-ad-${ad.id}`} ad={ad} />)
            )}
          </div>
        </div>
      </div>

      {/* Independent Fullscreen Image Lightbox */}
      {imageLightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Imagem ampliada: ${imageLightbox.title}`}
          onClick={() => setImageLightbox(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-[#10241D] border border-white/15 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-black/60 text-white">
              <p className="text-xs sm:text-sm font-medium truncate">{imageLightbox.title}</p>
              <button
                type="button"
                onClick={() => setImageLightbox(null)}
                aria-label="Fechar imagem ampliada"
                className="p-1.5 text-white/90 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[80vh]">
              <img
                src={imageLightbox.url}
                alt={imageLightbox.title}
                referrerPolicy="no-referrer"
                className="max-h-[80vh] w-auto max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
