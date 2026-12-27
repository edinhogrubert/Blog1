import { ArrowRight, ArrowUpRight, BookOpen } from 'lucide-react';
import { LECTURE_SPEAKER_PHOTO_URL } from '../data/seedData';
import type { Proposal } from '../types/portal';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface TransparencyAndFederalSectionProps {
  proposals: Proposal[];
  onSelectProposalForComment: (proposal: Proposal) => void;
  onInviteClick?: () => void;
}

export function TransparencyAndFederalSection({
  proposals,
  onSelectProposalForComment,
  onInviteClick,
}: TransparencyAndFederalSectionProps) {
  return (
    <section id="propostas-emendas" className="py-6 sm:py-8 border-b border-[#CBE2DE] bg-[#F7FBF9]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 border-b border-[#CBE2DE]">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-2">
              Palestras, Livro &amp; Cooperativismo
            </p>
            <h2 className="text-3xl sm:text-4xl font-display font-semibold text-[#10241D]">
              Palestras &amp; Desenvolvimento Local
            </h2>
          </div>
          <p className="text-sm text-[#436157] max-w-lg">
            Mais de duas décadas levando estratégias práticas para pequenas e médias cidades,
            prefeituras, feiras e cooperativas em todo o Brasil.
          </p>
        </div>

        {/* Featured Lecture Photo & Keynote Summary */}
        <div className="bg-white border border-[#CBE2DE] grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 relative aspect-[3/4] sm:aspect-[4/5] lg:aspect-auto lg:min-h-[400px] overflow-hidden bg-[#F0F9FF] border-b lg:border-b-0 lg:border-r border-[#CBE2DE]">
            <EditableImage
              alias="foto_palestra_destaque"
              label="Foto Principal da Página Palestras"
              src={LECTURE_SPEAKER_PHOTO_URL}
              alt="Walter Luiz Heck ministrando palestra sobre desenvolvimento local e cooperativismo"
              className="w-full h-full object-cover object-top"
            />
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#15803D]">
                +1.000 Palestras Realizadas
              </p>
              <EditableText
                alias="titulo_palestra_destaque"
                defaultText="“O que realmente faz uma cidade prosperar?”"
                as="h3"
                className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D] leading-snug"
              />
              <EditableText
                alias="texto_palestra_destaque"
                defaultText="Com mais de duas décadas como palestrante, consultor e técnico em agropecuária, Walter Luiz Heck leva a prefeituras, câmaras, feiras agropecuárias e cooperativas (como o sistema Sicredi) um diagnóstico direto sobre como organizar pequenos produtores, fortalecer a agroindústria familiar e reter renda no município."
                as="p"
                multiline
                className="text-sm sm:text-base text-[#436157] leading-relaxed"
              />

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#CBE2DE] text-xs">
                <div>
                  <dt className="text-[#436157]">Experiência Executiva</dt>
                  <dd className="font-semibold text-[#10241D] mt-0.5">
                    3x Prefeito de Crissiumal/RS
                  </dd>
                </div>
                <div>
                  <dt className="text-[#436157]">Público-Alvo</dt>
                  <dd className="font-semibold text-[#0284C7] mt-0.5">
                    Prefeituras, Cooperativas e Entidades
                  </dd>
                </div>
                <div>
                  <dt className="text-[#436157]">Contato Direto</dt>
                  <dd className="font-mono-tabular font-semibold text-[#15803D] mt-0.5">
                    (55) 9 9157-2132
                  </dd>
                </div>
              </dl>
            </div>

            <div className="pt-4 border-t border-[#CBE2DE] flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#436157]">
                E-mail:{' '}
                <strong className="font-mono-tabular text-[#0284C7]">
                  heckmotivacional@gmail.com
                </strong>
              </span>
              {onInviteClick && (
                <button
                  type="button"
                  onClick={onInviteClick}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Convidar para uma palestra
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Book Highlight */}
        <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-[#0284C7] font-semibold">
              <BookOpen className="w-4 h-4" />
              Livro em Finalização
            </p>
            <h3 className="text-2xl font-display font-semibold text-[#10241D]">
              “Por que minha cidade encolheu”
            </h3>
            <p className="text-sm text-[#436157] leading-relaxed">
              A obra reúne os principais aprendizados de gestão municipal, associativismo rural e
              casos reais vividos ao longo de décadas em Crissiumal e em centenas de municípios
              visitados.
            </p>
          </div>
          {onInviteClick && (
            <button
              type="button"
              onClick={onInviteClick}
              className="self-start md:self-auto px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              Solicitar informações do livro
            </button>
          )}
        </div>

        {/* Lecture Themes Grid */}
        {proposals.length > 0 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl font-display font-semibold text-[#10241D]">
                Principais Temas &amp; Abordagens
              </h3>
              <p className="text-sm text-[#436157] mt-1">
                Cada encontro é adaptado à realidade do município, cooperativa ou evento.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {proposals.map((prop, index) => (
                <article
                  key={prop.id}
                  className="bg-white border border-[#CBE2DE] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 text-xs text-[#436157] mb-3">
                      <span className="font-mono-tabular font-semibold text-[#0284C7]">
                        {String(index + 1).padStart(2, '0')} · {prop.axis}
                      </span>
                    </div>
                    <h4 className="text-xl font-display font-semibold text-[#10241D] mb-2">
                      {prop.title}
                    </h4>
                    <p className="text-sm text-[#436157] leading-relaxed mb-4">{prop.summary}</p>
                  </div>

                  <div className="pt-4 border-t border-[#CBE2DE] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-[#436157] block">Foco prático</span>
                      <span className="font-semibold text-[#15803D]">{prop.impactMetric}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectProposalForComment(prop)}
                      className="inline-flex items-center gap-1 text-[#0284C7] font-semibold hover:underline cursor-pointer"
                    >
                      Enviar sugestão ou caso
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
