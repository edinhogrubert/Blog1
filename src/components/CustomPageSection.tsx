import { ArrowRight, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useVisualEditor } from '../contexts/VisualEditorContext';
import { LECTURE_SPEAKER_PHOTO_URL, SENATOR_PORTRAIT_URL } from '../data/seedData';
import type { CarouselSlide, PageSectionItem, PortalPage } from '../types/portal';
import { EditableImage, EditableSubBlock, EditableText } from './VisualEditorPrimitives';

interface CustomPageSectionProps {
  page: PortalPage;
  section: PageSectionItem;
  onNavigatePage: (page: PortalPage) => void;
}

export function CustomPageSection({
  page,
  section,
  onNavigatePage,
}: CustomPageSectionProps) {
  const { isEditMode, updateCustomSection } = useVisualEditor();
  const [slideIndex, setSlideIndex] = useState(0);

  const data = section.data || {};
  const toneBg =
    data.tone === 'sky'
      ? 'bg-[#F0F9FF]'
      : data.tone === 'agro'
      ? 'bg-[#0F3D21] text-white'
      : 'bg-white';

  const patchData = (patch: Partial<NonNullable<PageSectionItem['data']>>) => {
    updateCustomSection(page, section.id, (prev) => ({
      ...prev,
      data: { ...(prev.data || {}), ...patch },
    }));
  };

  // Template 1: 1 Image + 2 Texts (Editorial Spotlight)
  if (section.customType === 'image_two_texts') {
    const imgAlias = `foto_${section.alias}`;
    const titleAlias = `titulo_${section.alias}`;
    const text1Alias = `texto1_${section.alias}`;
    const text2Alias = `texto2_${section.alias}`;

    return (
      <section className={`py-12 border-b border-[#CBE2DE] ${toneBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-[#CBE2DE] grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 relative aspect-[4/3] lg:aspect-auto lg:min-h-[340px] overflow-hidden bg-[#F0F9FF] border-b lg:border-b-0 lg:border-r border-[#CBE2DE]">
              <EditableImage
                alias={imgAlias}
                label={`Imagem de ${section.alias}`}
                src={data.imageUrl || SENATOR_PORTRAIT_URL}
                alt={data.imageAlt || data.title || 'Imagem editorial'}
                className="w-full h-full object-cover object-center"
                onCustomChange={(newUrl) => patchData({ imageUrl: newUrl })}
              />
            </div>

            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5 text-[#10241D]">
              <div className="space-y-3.5">
                <EditableText
                  alias={`chapeu_${section.alias}`}
                  defaultText="Destaque Regional"
                  value={data.eyebrow || 'Destaque Regional'}
                  as="p"
                  className="text-xs uppercase tracking-widest font-semibold text-[#0284C7]"
                  onCustomChange={(val) => patchData({ eyebrow: val })}
                />
                <EditableText
                  alias={titleAlias}
                  defaultText="Título da Seção"
                  value={data.title || 'Título da Seção'}
                  as="h2"
                  className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D] leading-snug"
                  onCustomChange={(val) => patchData({ title: val })}
                />
                <EditableText
                  alias={text1Alias}
                  defaultText="Primeiro bloco de texto."
                  value={data.textPrimary || 'Primeiro bloco de texto.'}
                  as="p"
                  multiline
                  className="text-sm sm:text-base text-[#436157] leading-relaxed"
                  onCustomChange={(val) => patchData({ textPrimary: val })}
                />
                <EditableText
                  alias={text2Alias}
                  defaultText="Segundo bloco de texto."
                  value={data.textSecondary || 'Segundo bloco de texto.'}
                  as="p"
                  multiline
                  className="text-sm text-[#436157] leading-relaxed pt-2 border-t border-[#CBE2DE]"
                  onCustomChange={(val) => patchData({ textSecondary: val })}
                />
              </div>

              {data.ctaLabel && (
                <EditableSubBlock alias={`botao_${section.alias}`} label="Botão de ação">
                  <button
                    type="button"
                    onClick={() => onNavigatePage(data.ctaPage || 'palestras')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {data.ctaLabel}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </EditableSubBlock>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Template 2: Interactive Photo Carousel
  if (section.customType === 'carousel') {
    const slides = data.slides && data.slides.length > 0 ? data.slides : [];
    const safeIdx = slides.length > 0 ? Math.min(slideIndex, slides.length - 1) : 0;
    const currentSlide: CarouselSlide | undefined = slides[safeIdx];

    const updateSlide = (idx: number, patch: Partial<CarouselSlide>) => {
      const nextSlides = slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      patchData({ slides: nextSlides });
    };

    const addSlide = () => {
      const nextNum = slides.length + 1;
      const newSlide: CarouselSlide = {
        id: `slide-${Date.now().toString(36)}`,
        alias: `${section.alias}_foto_${nextNum}`,
        imageUrl: LECTURE_SPEAKER_PHOTO_URL,
        title: `Novo Slide ${nextNum}`,
        caption: 'Clique em editar para alterar o título, legenda ou trocar esta foto.',
      };
      patchData({ slides: [...slides, newSlide] });
      setSlideIndex(slides.length);
    };

    const removeSlide = (idx: number) => {
      if (slides.length <= 1) return;
      const nextSlides = slides.filter((_, i) => i !== idx);
      patchData({ slides: nextSlides });
      setSlideIndex(Math.max(0, idx - 1));
    };

    return (
      <section className={`py-12 border-b border-[#CBE2DE] ${toneBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#CBE2DE]">
            <div className="space-y-1">
              <EditableText
                alias={`chapeu_${section.alias}`}
                defaultText="Galeria Interativa"
                value={data.eyebrow || 'Galeria Interativa'}
                as="p"
                className="text-xs uppercase tracking-widest font-semibold text-[#0284C7]"
                onCustomChange={(val) => patchData({ eyebrow: val })}
              />
              <EditableText
                alias={`titulo_${section.alias}`}
                defaultText="Carrossel de Registros"
                value={data.title || 'Carrossel de Registros'}
                as="h2"
                className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]"
                onCustomChange={(val) => patchData({ title: val })}
              />
            </div>

            {isEditMode && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={addSlide}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Slide
                </button>
                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeSlide(safeIdx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#9A3412] hover:bg-[#7C2D12] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover Slide Atual
                  </button>
                )}
              </div>
            )}
          </div>

          {currentSlide && (
            <div className="bg-white border border-[#CBE2DE]">
              <div className="relative aspect-[16/9] max-h-[520px] w-full overflow-hidden bg-[#0F172A]">
                <EditableImage
                  alias={currentSlide.alias}
                  label={`Foto do slide ${safeIdx + 1} (${section.alias})`}
                  src={currentSlide.imageUrl}
                  alt={currentSlide.title}
                  className="w-full h-full object-cover object-center"
                  onCustomChange={(newUrl) => updateSlide(safeIdx, { imageUrl: newUrl })}
                />

                {slides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSlideIndex((i) => (i - 1 + slides.length) % slides.length)}
                      aria-label="Slide anterior"
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-[#0C4A6E]/80 hover:bg-[#0284C7] text-white flex items-center justify-center border border-white/30 cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIndex((i) => (i + 1) % slides.length)}
                      aria-label="Próximo slide"
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-[#0C4A6E]/80 hover:bg-[#0284C7] text-white flex items-center justify-center border border-white/30 cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#CBE2DE]">
                <div className="space-y-1.5 flex-1">
                  <EditableText
                    alias={`${currentSlide.alias}_titulo`}
                    defaultText={currentSlide.title}
                    value={currentSlide.title}
                    as="h3"
                    className="text-lg sm:text-xl font-display font-semibold text-[#10241D]"
                    onCustomChange={(val) => updateSlide(safeIdx, { title: val })}
                  />
                  <EditableText
                    alias={`${currentSlide.alias}_legenda`}
                    defaultText={currentSlide.caption}
                    value={currentSlide.caption}
                    as="p"
                    multiline
                    className="text-xs sm:text-sm text-[#436157]"
                    onCustomChange={(val) => updateSlide(safeIdx, { caption: val })}
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      aria-label={`Ir para slide ${idx + 1}`}
                      className={`h-2.5 transition-all cursor-pointer ${
                        idx === safeIdx
                          ? 'w-7 bg-[#0284C7]'
                          : 'w-2.5 bg-[#CBE2DE] hover:bg-[#0284C7]/60'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // Template 3: 2 Columns (Dual Photo + Text Cards)
  if (section.customType === 'two_columns') {
    return (
      <section className={`py-12 border-b border-[#CBE2DE] ${toneBg}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="pb-4 border-b border-[#CBE2DE]">
            <EditableText
              alias={`chapeu_${section.alias}`}
              defaultText="Painel em Duas Colunas"
              value={data.eyebrow || 'Painel em Duas Colunas'}
              as="p"
              className="text-xs uppercase tracking-widest font-semibold text-[#15803D] mb-1"
              onCustomChange={(val) => patchData({ eyebrow: val })}
            />
            <EditableText
              alias={`titulo_${section.alias}`}
              defaultText="Destaques Lado a Lado"
              value={data.title || 'Destaques Lado a Lado'}
              as="h2"
              className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]"
              onCustomChange={(val) => patchData({ title: val })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <EditableSubBlock alias={`coluna1_${section.alias}`} label="Coluna Esquerda">
              <div className="bg-white border border-[#CBE2DE] h-full flex flex-col">
                <div className="relative aspect-[16/10] overflow-hidden bg-[#F0F9FF] border-b border-[#CBE2DE]">
                  <EditableImage
                    alias={`foto1_${section.alias}`}
                    label="Foto da Coluna 1"
                    src={data.imageUrl || SENATOR_PORTRAIT_URL}
                    alt={data.imageAlt || 'Destaque 1'}
                    className="w-full h-full object-cover object-top"
                    onCustomChange={(newUrl) => patchData({ imageUrl: newUrl })}
                  />
                </div>
                <div className="p-5 space-y-2">
                  <EditableText
                    alias={`texto1_${section.alias}`}
                    defaultText="Descrição do primeiro destaque."
                    value={data.textPrimary || 'Descrição do primeiro destaque.'}
                    as="p"
                    multiline
                    className="text-sm text-[#436157] leading-relaxed"
                    onCustomChange={(val) => patchData({ textPrimary: val })}
                  />
                </div>
              </div>
            </EditableSubBlock>

            <EditableSubBlock alias={`coluna2_${section.alias}`} label="Coluna Direita">
              <div className="bg-white border border-[#CBE2DE] h-full flex flex-col">
                <div className="relative aspect-[16/10] overflow-hidden bg-[#F0F9FF] border-b border-[#CBE2DE]">
                  <EditableImage
                    alias={`foto2_${section.alias}`}
                    label="Foto da Coluna 2"
                    src={data.secondaryImageUrl || LECTURE_SPEAKER_PHOTO_URL}
                    alt={data.secondaryTitle || 'Destaque 2'}
                    className="w-full h-full object-cover object-top"
                    onCustomChange={(newUrl) => patchData({ secondaryImageUrl: newUrl })}
                  />
                </div>
                <div className="p-5 space-y-2">
                  <EditableText
                    alias={`titulo2_${section.alias}`}
                    defaultText="Segundo Destaque"
                    value={data.secondaryTitle || 'Segundo Destaque'}
                    as="h3"
                    className="text-lg font-display font-semibold text-[#10241D]"
                    onCustomChange={(val) => patchData({ secondaryTitle: val })}
                  />
                  <EditableText
                    alias={`texto2_${section.alias}`}
                    defaultText="Descrição do segundo destaque."
                    value={data.secondaryText || 'Descrição do segundo destaque.'}
                    as="p"
                    multiline
                    className="text-sm text-[#436157] leading-relaxed"
                    onCustomChange={(val) => patchData({ secondaryText: val })}
                  />
                </div>
              </div>
            </EditableSubBlock>
          </div>
        </div>
      </section>
    );
  }

  // Template 4: Callout / Banner
  return (
    <section className="py-10 bg-[#0F3D21] text-white border-b border-[#0284C7]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <EditableText
            alias={`chapeu_${section.alias}`}
            defaultText="Comunicado Especial"
            value={data.eyebrow || 'Comunicado Especial'}
            as="p"
            className="text-xs uppercase tracking-widest font-semibold text-[#7DD3FC]"
            onCustomChange={(val) => patchData({ eyebrow: val })}
          />
          <EditableText
            alias={`titulo_${section.alias}`}
            defaultText="Chamada Principal"
            value={data.title || 'Chamada Principal'}
            as="h2"
            className="text-2xl sm:text-3xl font-display font-semibold text-white"
            onCustomChange={(val) => patchData({ title: val })}
          />
          <EditableText
            alias={`texto1_${section.alias}`}
            defaultText="Texto explicativo do comunicado."
            value={data.textPrimary || 'Texto explicativo do comunicado.'}
            as="p"
            multiline
            className="text-sm text-[#D1FAE5] leading-relaxed"
            onCustomChange={(val) => patchData({ textPrimary: val })}
          />
          {data.textSecondary && (
            <EditableText
              alias={`texto2_${section.alias}`}
              defaultText={data.textSecondary}
              value={data.textSecondary}
              as="p"
              className="text-xs font-mono-tabular text-[#BAE6FD]"
              onCustomChange={(val) => patchData({ textSecondary: val })}
            />
          )}
        </div>

        {data.ctaLabel && (
          <EditableSubBlock alias={`botao_${section.alias}`} label="Botão do comunicado">
            <button
              type="button"
              onClick={() => onNavigatePage(data.ctaPage || 'participar')}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              {data.ctaLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          </EditableSubBlock>
        )}
      </div>
    </section>
  );
}
