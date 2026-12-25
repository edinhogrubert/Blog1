import { ArrowUpRight, Building, CheckCircle2, ExternalLink, Landmark, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LECTURE_SPEAKER_PHOTO_URL } from '../data/seedData';
import type { Amendment, FederalTransparencyData, Proposal } from '../types/portal';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface TransparencyAndFederalSectionProps {
  proposals: Proposal[];
  amendments: Amendment[];
  onSelectProposalForComment: (proposal: Proposal) => void;
}

export function TransparencyAndFederalSection({
  proposals,
  amendments,
  onSelectProposalForComment,
}: TransparencyAndFederalSectionProps) {
  const [federalData, setFederalData] = useState<FederalTransparencyData | null>(null);
  const [loadingFederal, setLoadingFederal] = useState(true);
  const [federalError, setFederalError] = useState(false);
  const [amendmentMunFilter, setAmendmentMunFilter] = useState('Todas');
  const [activeFederalTab, setActiveFederalTab] = useState<'senado' | 'camara' | 'ibge'>('senado');

  const loadFederalData = () => {
    setLoadingFederal(true);
    setFederalError(false);
    fetch('/api/transparency/federal')
      .then((res) => {
        if (!res.ok) throw new Error('Falha na API');
        return res.json();
      })
      .then((data: FederalTransparencyData) => {
        setFederalData(data);
        setLoadingFederal(false);
      })
      .catch(() => {
        setFederalError(true);
        setLoadingFederal(false);
      });
  };

  useEffect(() => {
    loadFederalData();
  }, []);

  const totalAllocated = amendments.reduce((acc, a) => acc + a.allocatedValue, 0);
  const totalPaid = amendments.reduce((acc, a) => acc + a.paidValue, 0);
  const amendmentMunicipalities = ['Todas', ...Array.from(new Set(amendments.map((a) => a.municipality)))];

  const visibleAmendments =
    amendmentMunFilter === 'Todas'
      ? amendments
      : amendments.filter((a) => a.municipality === amendmentMunFilter);

  return (
    <section id="propostas-emendas" className="py-16 border-b border-[#DFD9CE] bg-[#FBF9F5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Part 1: Condensed Lecture Concepts & Cooperativism Stories */}
        <div>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-5 border-b border-[#CBE2DE]">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-2">
                Palestras sobre Gestão Municipal &amp; Histórias do Cooperativismo
              </p>
              <h2 className="text-3xl sm:text-4xl font-display font-semibold text-[#10241D]">
                Conceitos de Desenvolvimento Local &amp; Casos Reais
              </h2>
            </div>
            <p className="text-sm text-[#436157] max-w-lg">
              Síntese dos principais temas apresentados nas palestras municipais e relatos práticos
              de cooperativas agroindustriais com impacto comprovado nas cidades atendidas.
            </p>
          </div>

          {/* Featured Lecture Photo & Keynote Summary */}
          <div className="bg-white border border-[#CBE2DE] mb-8 grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 relative aspect-[3/4] sm:aspect-[4/5] lg:aspect-auto lg:min-h-[380px] overflow-hidden bg-[#F0F9FF] border-b lg:border-b-0 lg:border-r border-[#CBE2DE]">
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
                  Em Campo · +1.000 Palestras em Municípios Brasileiros
                </p>
                <EditableText
                  alias="titulo_palestra_destaque"
                  defaultText="“O que realmente faz uma cidade prosperar?” e o Livro “Por que minha cidade encolheu”"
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
                    <dt className="text-[#436157]">Agendamento Direto</dt>
                    <dd className="font-mono-tabular font-semibold text-[#15803D] mt-0.5">
                      (55) 9 9157-2132
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-4 border-t border-[#CBE2DE] flex flex-wrap items-center justify-between gap-3 text-xs text-[#436157]">
                <span>
                  E-mail profissional:{' '}
                  <strong className="font-mono-tabular text-[#0284C7]">
                    heckmotivacional@gmail.com
                  </strong>
                </span>
                <span>Registro de palestra em evento agrocooperativo</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {proposals.map((prop, index) => (
              <article
                key={prop.id}
                className="bg-white border border-[#CBE2DE] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-[#436157] mb-3">
                    <span className="font-mono-tabular font-semibold text-[#0284C7]">
                      {String(index + 1).padStart(2, '0')}. {prop.code} · {prop.axis}
                    </span>
                    <span className="font-semibold text-[#15803D]">{prop.status}</span>
                  </div>
                  <h3 className="text-xl font-display font-semibold text-[#10241D] mb-2.5">
                    {prop.title}
                  </h3>
                  <p className="text-sm text-[#436157] leading-relaxed mb-4">{prop.summary}</p>
                </div>

                <div className="pt-4 border-t border-[#CBE2DE] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-[#436157] block">Abrangência · Resultado</span>
                    <span className="font-semibold text-[#15803D]">{prop.impactMetric}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectProposalForComment(prop)}
                    className="inline-flex items-center gap-1 text-[#0284C7] font-semibold hover:underline cursor-pointer"
                  >
                    Compartilhar sugestão ou caso
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>

        {/* Part 2: Municipal Amendments & Investments */}
        <div id="transparencia">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6 pb-5 border-b border-[#CBE2DE]">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#15803D] font-semibold mb-2">
                Transparência Orçamentária &amp; Investimentos Locais
              </p>
              <h2 className="text-3xl font-display font-semibold text-[#10241D]">
                Recursos e Emendas Destinadas aos Municípios
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <div>
                <span className="block text-xs text-[#57534E]">Total Empenhado</span>
                <span className="font-mono-tabular text-xl font-semibold text-[#1C1917]">
                  {totalAllocated.toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                    maximumFractionDigits: 0,
                  })}
                </span>
              </div>
              <div className="h-8 w-px bg-[#DFD9CE]" aria-hidden="true" />
              <div>
                <span className="block text-xs text-[#57534E]">Total Pago / Liquidado</span>
                <span className="font-mono-tabular text-xl font-semibold text-[#14532D]">
                  {totalPaid.toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                    maximumFractionDigits: 0,
                  })}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            {amendmentMunicipalities.map((mun) => (
              <button
                key={mun}
                type="button"
                onClick={() => setAmendmentMunFilter(mun)}
                className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  amendmentMunFilter === mun
                    ? 'bg-[#14532D] text-white border-[#14532D]'
                    : 'bg-white text-[#1C1917] border-[#DFD9CE] hover:border-[#14532D]'
                }`}
              >
                {mun === 'Todas' ? 'Todos os municípios' : mun}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#DFD9CE] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#DFD9CE] bg-[#F3EFE8] text-xs uppercase tracking-wider text-[#57534E]">
                  <th className="py-3 px-4 font-semibold">Emenda / Código</th>
                  <th className="py-3 px-4 font-semibold">Objeto e Município</th>
                  <th className="py-3 px-4 font-semibold">Área</th>
                  <th className="py-3 px-4 font-semibold text-right">Valor Destinado</th>
                  <th className="py-3 px-4 font-semibold text-right">Valor Pago</th>
                  <th className="py-3 px-4 font-semibold">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD9CE]">
                {visibleAmendments.map((am) => (
                  <tr key={am.id} className="hover:bg-[#FBF9F5] transition-colors">
                    <td className="py-3.5 px-4 font-mono-tabular text-xs">
                      <span className="font-semibold text-[#1C1917] block">{am.number}</span>
                      <span className="text-[#57534E]">{am.federalSourceCode || `ANO ${am.year}`}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-medium text-[#1C1917] block">{am.title}</span>
                      <span className="text-xs text-[#57534E]">{am.municipality}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#57534E]">{am.area}</td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-medium text-[#1C1917]">
                      {am.allocatedValue.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                        maximumFractionDigits: 0,
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-tabular font-medium text-[#14532D]">
                      {am.paidValue.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                        maximumFractionDigits: 0,
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#14532D]">
                      {am.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Part 3: Live Federal Government Open Data Integration */}
        <div className="bg-white border border-[#DFD9CE] p-6 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-6 border-b border-[#DFD9CE]">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D] uppercase tracking-widest mb-1">
                <Landmark className="w-4 h-4" />
                Integração Oficial — Dados Abertos do Governo Federal
              </div>
              <h3 className="text-2xl font-display font-semibold text-[#1C1917]">
                Consulta em Tempo Real ao Congresso e IBGE
              </h3>
              <p className="text-xs text-[#57534E] mt-1">
                Dados consultados diretamente nas APIs oficiais do Senado Federal, Câmara dos
                Deputados e IBGE Localidades.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex border border-[#DFD9CE] bg-[#F3EFE8] p-1">
                <button
                  type="button"
                  onClick={() => setActiveFederalTab('senado')}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeFederalTab === 'senado'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Senado Federal
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFederalTab('camara')}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeFederalTab === 'camara'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Câmara dos Deputados
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFederalTab('ibge')}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeFederalTab === 'ibge'
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Municípios IBGE
                </button>
              </div>
              <button
                type="button"
                onClick={loadFederalData}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#DFD9CE] text-xs font-medium text-[#1C1917] hover:border-[#14532D] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingFederal ? 'animate-spin' : ''}`} />
                Atualizar
              </button>
            </div>
          </div>

          {loadingFederal ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-[#F3EFE8] border border-[#DFD9CE] animate-pulse" />
              ))}
            </div>
          ) : federalError || !federalData ? (
            <div className="p-6 border border-[#DFD9CE] bg-[#FBF9F5] text-sm text-[#57534E]">
              As bases federais externas estão temporariamente indisponíveis para consulta ao vivo.
              Você pode consultar diretamente os portais oficiais em{' '}
              <a
                href="https://www12.senado.leg.br/dados-abertos"
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-[#14532D]"
              >
                Dados Abertos do Senado
              </a>
              .
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#57534E] mb-4 font-mono-tabular">
                <span>
                  Senado: <strong className="text-[#1C1917]">{federalData.sources.senadoFederal.status}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Câmara: <strong className="text-[#1C1917]">{federalData.sources.camaraDeputados.status}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  IBGE: <strong className="text-[#1C1917]">{federalData.sources.ibgeLocalidades.status}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Última sincronização:{' '}
                  {new Date(federalData.fetchedAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              {activeFederalTab === 'senado' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {federalData.senadoMaterias.length > 0 ? (
                    federalData.senadoMaterias.map((mat) => (
                      <div key={mat.codigo || mat.identificacao} className="border border-[#DFD9CE] p-4 bg-[#FBF9F5]">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-mono-tabular font-semibold text-[#14532D]">
                            {mat.identificacao}
                          </span>
                          <span className="font-mono-tabular text-[#57534E]">{mat.data || '2025'}</span>
                        </div>
                        <p className="text-sm text-[#1C1917] line-clamp-3 leading-relaxed">
                          {mat.ementa}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-[#57534E] col-span-2">
                      Nenhum registro retornado pela API do Senado neste instante. Tente alternar
                      para a aba Câmara dos Deputados ou IBGE.
                    </p>
                  )}
                </div>
              )}

              {activeFederalTab === 'camara' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {federalData.camaraBills.length > 0 ? (
                    federalData.camaraBills.map((bill) => (
                      <div key={bill.id} className="border border-[#DFD9CE] p-4 bg-[#FBF9F5]">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-mono-tabular font-semibold text-[#1B3B5A]">
                            {bill.siglaTipo} {bill.numero}/{bill.ano}
                          </span>
                          <a
                            href={`https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${bill.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#1B3B5A] hover:underline"
                          >
                            Ver tramitação
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <p className="text-sm text-[#1C1917] line-clamp-3 leading-relaxed">
                          {bill.ementa}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-[#57534E] col-span-2">
                      Nenhuma proposição retornada pela API da Câmara neste instante.
                    </p>
                  )}
                </div>
              )}

              {activeFederalTab === 'ibge' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {federalData.ibgeMunicipalities.map((mun) => (
                    <div key={mun.id} className="border border-[#DFD9CE] p-4 bg-[#FBF9F5]">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#14532D]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          IBGE Verificado
                        </span>
                        <span className="font-mono-tabular text-[#57534E]">#{mun.id}</span>
                      </div>
                      <p className="text-base font-display font-semibold text-[#1C1917]">
                        {mun.nome} ({mun.uf})
                      </p>
                      <p className="text-xs text-[#57534E] mt-1 inline-flex items-center gap-1">
                        <Building className="w-3 h-3" />
                        Microrregião: {mun.microrregiao}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
