import { CheckCircle2, ClipboardCheck, MailCheck, Search, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LECTURE_STAGE_PHOTO_URL } from '../data/seedData';
import {
  submitCitizenRequest,
  submitSatisfactionRating,
  subscribeNewsletter,
  subscribeProtocolTracker,
} from '../services/portalService';
import type {
  CitizenRequest,
  NewsletterEdition,
  RequestCategory,
  RequestStatus,
  SatisfactionArea,
  SatisfactionRating,
} from '../types/portal';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface CitizenEngagementSectionProps {
  municipalities: string[];
  ratings: SatisfactionRating[];
  newsletterEditions: NewsletterEdition[];
}

const REQUEST_CATEGORIES: RequestCategory[] = [
  'Pavimentação e Vias',
  'Saúde e UBS',
  'Iluminação Pública',
  'Saneamento e Drenagem',
  'Educação e Escolas',
  'Segurança e Mobilidade',
];

const SATISFACTION_AREAS: SatisfactionArea[] = [
  'Saúde',
  'Infraestrutura',
  'Educação',
  'Transparência',
  'Atendimento do Gabinete',
];

const AREA_DISPLAY_LABELS: Record<SatisfactionArea, string> = {
  Saúde: 'Saúde',
  Infraestrutura: 'Infraestrutura',
  Educação: 'Educação',
  Transparência: 'Transparência',
  'Atendimento do Gabinete': 'Escuta Local',
};

const STATUS_STEPS: Array<{ key: RequestStatus; label: string }> = [
  { key: 'recebido', label: 'Recebido' },
  { key: 'em_analise', label: 'Em Análise' },
  { key: 'encaminhado', label: 'Encaminhado' },
  { key: 'em_execucao', label: 'Em Execução' },
  { key: 'concluido', label: 'Concluído' },
];

export function CitizenEngagementSection({
  municipalities,
  ratings,
  newsletterEditions,
}: CitizenEngagementSectionProps) {
  // Rapid Citizen Request Form
  const [citizenName, setCitizenName] = useState('');
  const [citizenContact, setCitizenContact] = useState('');
  const [reqMunicipality, setReqMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [neighborhood, setNeighborhood] = useState('');
  const [category, setCategory] = useState<RequestCategory>('Pavimentação e Vias');
  const [urgency, setUrgency] = useState<'Normal' | 'Prioritária' | 'Urgente'>('Normal');
  const [description, setDescription] = useState('');
  const [reqBusy, setReqBusy] = useState(false);
  const [generatedProtocol, setGeneratedProtocol] = useState<string | null>(null);
  const [reqError, setReqError] = useState('');

  // Real-time Protocol Tracker
  const [lookupCode, setLookupCode] = useState('GAB-2026-4102');
  const [trackedRequest, setTrackedRequest] = useState<CitizenRequest | null>(null);
  const [trackerNotFound, setTrackerNotFound] = useState(false);

  useEffect(() => {
    const clean = lookupCode.trim().toUpperCase();
    if (!/^GAB-2026-[0-9]{4,6}$/.test(clean)) {
      setTrackedRequest(null);
      return;
    }
    setTrackerNotFound(false);
    const unsub = subscribeProtocolTracker(
      clean,
      (data) => {
        setTrackedRequest(data);
        setTrackerNotFound(false);
      },
      () => {
        setTrackerNotFound(true);
      }
    );
    return () => unsub();
  }, [lookupCode]);

  // Citizen Satisfaction Evaluation
  const [ratingArea, setRatingArea] = useState<SatisfactionArea>('Infraestrutura');
  const [ratingMun, setRatingMun] = useState(municipalities[0] || 'Crissiumal');
  const [ratingScore, setRatingScore] = useState<number>(5);
  const [ratingFeedback, setRatingFeedback] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingDone, setRatingDone] = useState(false);

  // Weekly Newsletter
  const [newsName, setNewsName] = useState('');
  const [newsEmail, setNewsEmail] = useState('');
  const [newsMun, setNewsMun] = useState(municipalities[0] || 'Crissiumal');
  const [newsBusy, setNewsBusy] = useState(false);
  const [newsDone, setNewsDone] = useState(false);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqError('');
    if (description.trim().length < 10) {
      setReqError('Descreva a demanda com ao menos 10 caracteres e referência do local.');
      return;
    }
    setReqBusy(true);
    try {
      const code = await submitCitizenRequest({
        citizenName,
        citizenContact,
        municipality: reqMunicipality,
        neighborhood,
        category,
        urgency,
        description,
      });
      setGeneratedProtocol(code);
      setLookupCode(code);
      setCitizenName('');
      setCitizenContact('');
      setNeighborhood('');
      setDescription('');
    } catch {
      setReqError('Não foi possível registrar a solicitação agora. Verifique os dados informados.');
    } finally {
      setReqBusy(false);
    }
  };

  const handleRatingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRatingBusy(true);
    try {
      await submitSatisfactionRating({
        area: ratingArea,
        municipality: ratingMun,
        score: ratingScore,
        feedback: ratingFeedback,
      });
      setRatingFeedback('');
      setRatingDone(true);
    } finally {
      setRatingBusy(false);
    }
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newsName.trim().length < 2 || newsEmail.trim().length < 5) return;
    setNewsBusy(true);
    try {
      await subscribeNewsletter({
        name: newsName,
        email: newsEmail,
        municipality: newsMun,
      });
      setNewsName('');
      setNewsEmail('');
      setNewsDone(true);
    } finally {
      setNewsBusy(false);
    }
  };

  const areaAverages = useMemo(() => {
    return SATISFACTION_AREAS.map((area) => {
      const items = ratings.filter((r) => r.area === area);
      const avg =
        items.length > 0 ? items.reduce((acc, r) => acc + r.score, 0) / items.length : 0;
      return { area, count: items.length, avg };
    });
  }, [ratings]);

  const activeStepIndex = trackedRequest
    ? STATUS_STEPS.findIndex((s) => s.key === trackedRequest.status)
    : -1;

  return (
    <section id="participacao-cidada" className="py-16 bg-[#F7FBF9] border-b border-[#CBE2DE]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Part 1: Rapid Citizen Feedback & Real-Time Protocol Tracker */}
        <div>
          <div className="mb-8 pb-5 border-b border-[#CBE2DE]">
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-2">
              Atendimento Rápido sem Login · Protocolo em Tempo Real
            </p>
            <h2 className="text-3xl sm:text-4xl font-display font-semibold text-[#10241D]">
              Solicitações Comunitárias &amp; Acompanhamento Ao Vivo
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Submit Request Form */}
            <div className="lg:col-span-6 bg-white border border-[#CBE2DE] p-6 sm:p-7">
              <h3 className="text-xl font-display font-semibold text-[#10241D] mb-1">
                Registrar Nova Solicitação ou Pauta Local
              </h3>
              <p className="text-xs text-[#436157] mb-5">
                Encaminhamento direto à coordenação e ao gestor municipal da sua cidade, gerando
                código imediato de acompanhamento.
              </p>

              <form onSubmit={handleRequestSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="req-name" className="block text-xs font-semibold text-[#57534E] mb-1">
                      Nome do Cidadão
                    </label>
                    <input
                      id="req-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={citizenName}
                      onChange={(e) => setCitizenName(e.target.value)}
                      placeholder="Seu nome completo"
                      className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="req-contact" className="block text-xs font-semibold text-[#57534E] mb-1">
                      Telefone ou E-mail
                    </label>
                    <input
                      id="req-contact"
                      type="text"
                      required
                      minLength={5}
                      maxLength={120}
                      value={citizenContact}
                      onChange={(e) => setCitizenContact(e.target.value)}
                      placeholder="(55) 99999-0000 ou e-mail"
                      className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="req-mun" className="block text-xs font-semibold text-[#57534E] mb-1">
                      Município
                    </label>
                    <select
                      id="req-mun"
                      value={reqMunicipality}
                      onChange={(e) => setReqMunicipality(e.target.value)}
                      className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                    >
                      {municipalities.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="req-bairro" className="block text-xs font-semibold text-[#57534E] mb-1">
                      Bairro
                    </label>
                    <input
                      id="req-bairro"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Ex.: Centro, Vila Nova, Lajeado Bugre"
                      className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="req-cat" className="block text-xs font-semibold text-[#57534E] mb-1">
                      Área do Pedido
                    </label>
                    <select
                      id="req-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as RequestCategory)}
                      className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                    >
                      {REQUEST_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="req-urgency" className="block text-xs font-semibold text-[#57534E] mb-1">
                      Prioridade
                    </label>
                    <select
                      id="req-urgency"
                      value={urgency}
                      onChange={(e) =>
                        setUrgency(e.target.value as 'Normal' | 'Prioritária' | 'Urgente')
                      }
                      className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                    >
                      <option value="Normal">Normal</option>
                      <option value="Prioritária">Prioritária</option>
                      <option value="Urgente">Urgente (Risco / Defesa Civil)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="req-desc" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Descrição da Demanda e Endereço de Referência
                  </label>
                  <textarea
                    id="req-desc"
                    required
                    minLength={10}
                    maxLength={1500}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Informe rua, número aproximado e detalhamento da necessidade..."
                    className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                  />
                </div>

                {reqError && <p className="text-xs text-[#9A3412] font-medium">{reqError}</p>}

                {generatedProtocol && (
                  <div className="p-3.5 bg-[#F3EFE8] border border-[#14532D] text-xs">
                    <span className="font-semibold text-[#14532D] block">
                      Solicitação protocolada com sucesso!
                    </span>
                    <span className="text-[#1C1917] mt-1 block">
                      Anote seu código para acompanhamento em tempo real:{' '}
                      <strong className="font-mono-tabular text-sm">{generatedProtocol}</strong>
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={reqBusy}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  {reqBusy ? 'Registrando Protocolo...' : 'Gerar Protocolo de Atendimento'}
                </button>
              </form>
            </div>

            {/* Real-Time Protocol Tracker */}
            <div className="lg:col-span-6 bg-white border border-[#DFD9CE] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="text-xl font-display font-semibold text-[#1C1917]">
                  Consultar Status por Protocolo
                </h3>
                <ClipboardCheck className="w-5 h-5 text-[#14532D]" />
              </div>
              <p className="text-xs text-[#57534E] mb-5">
                Acompanhe em tempo real o andamento atualizado pelos gestores municipais. Exemplos:
                <button
                  type="button"
                  onClick={() => setLookupCode('GAB-2026-4102')}
                  className="ml-1.5 underline font-mono-tabular text-[#14532D] cursor-pointer"
                >
                  GAB-2026-4102
                </button>
                ,
                <button
                  type="button"
                  onClick={() => setLookupCode('GAB-2026-4189')}
                  className="ml-1.5 underline font-mono-tabular text-[#14532D] cursor-pointer"
                >
                  GAB-2026-4189
                </button>
              </p>

              <div className="flex gap-2 mb-6">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#57534E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    aria-label="Código de protocolo"
                    type="text"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                    placeholder="GAB-2026-0000"
                    className="w-full pl-9 pr-3 py-2 bg-[#FBF9F5] border border-[#DFD9CE] font-mono-tabular text-sm uppercase"
                  />
                </div>
              </div>

              {trackedRequest ? (
                <div className="border border-[#DFD9CE] bg-[#FBF9F5] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DFD9CE]">
                    <div>
                      <span className="font-mono-tabular text-sm font-semibold text-[#14532D]">
                        {trackedRequest.protocolCode}
                      </span>
                      <p className="text-xs text-[#57534E] mt-0.5">
                        {trackedRequest.municipality} · {trackedRequest.neighborhood} ·{' '}
                        {trackedRequest.category}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#14532D]">
                      Prioridade: {trackedRequest.urgency}
                    </span>
                  </div>

                  {/* Stepper */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-1.5">
                    {STATUS_STEPS.map((step, idx) => {
                      const reached = idx <= activeStepIndex;
                      return (
                        <div key={step.key} className="text-center">
                          <div
                            className={`h-2 mb-1.5 ${
                              reached ? 'bg-[#15803D]' : 'bg-[#DFD9CE]'
                            }`}
                          />
                          <span
                            className={`text-[11px] block leading-tight ${
                              reached ? 'font-semibold text-[#10241D]' : 'text-[#436157]'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-[#DFD9CE] text-xs space-y-1.5">
                    <p className="text-[#57534E]">
                      Órgão responsável:{' '}
                      <strong className="text-[#1C1917]">
                        {trackedRequest.assignedDepartment || 'Triagem Regional'}
                      </strong>
                    </p>
                    <p className="text-[#1C1917] leading-relaxed bg-white border border-[#DFD9CE] p-3">
                      <span className="block text-[11px] uppercase tracking-wider text-[#57534E] font-semibold mb-1">
                        Último Parecer do Gestor
                      </span>
                      {trackedRequest.managerNotes || 'Em processamento pela equipe técnica.'}
                    </p>
                  </div>
                </div>
              ) : trackerNotFound ? (
                <div className="p-5 border border-[#DFD9CE] bg-[#FBF9F5] text-sm text-[#57534E]">
                  Nenhum protocolo localizado com o código{' '}
                  <strong className="font-mono-tabular text-[#1C1917]">{lookupCode}</strong>.
                  Verifique os dígitos ou registre uma nova solicitação ao lado.
                </div>
              ) : (
                <div className="p-5 border border-[#DFD9CE] bg-[#FBF9F5] text-sm text-[#57534E]">
                  Digite um protocolo no formato <span className="font-mono-tabular">GAB-2026-0000</span>{' '}
                  para acompanhar o status em tempo real.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Part 2: Citizen Satisfaction Ratings & Weekly Newsletter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 border-t border-[#CBE2DE]">
          {/* Satisfaction Section */}
          <div className="lg:col-span-7 bg-white border border-[#CBE2DE] p-6 sm:p-7">
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-1">
              Índice de Satisfação Comunitária
            </p>
            <h3 className="text-2xl font-display font-semibold text-[#10241D] mb-4">
              Avaliação dos Serviços Locais e Encontros Regionais
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 mb-6 pb-6 border-b border-[#CBE2DE]">
              {areaAverages.map((item) => (
                <div key={item.area} className="bg-[#F0F9FF] border border-[#BAE6FD] p-3">
                  <span className="text-[11px] text-[#436157] block truncate">
                    {AREA_DISPLAY_LABELS[item.area]}
                  </span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="font-mono-tabular text-xl font-semibold text-[#1C1917]">
                      {item.avg > 0 ? item.avg.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs text-[#57534E]">/ 5</span>
                  </div>
                  <span className="text-[11px] text-[#57534E] font-mono-tabular">
                    {item.count} aval.
                  </span>
                </div>
              ))}
            </div>

            <form onSubmit={handleRatingSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rate-area" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Área Avaliada
                  </label>
                  <select
                    id="rate-area"
                    value={ratingArea}
                    onChange={(e) => setRatingArea(e.target.value as SatisfactionArea)}
                    className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                  >
                    {SATISFACTION_AREAS.map((a) => (
                      <option key={a} value={a}>
                        {AREA_DISPLAY_LABELS[a]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rate-mun" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Município
                  </label>
                  <select
                    id="rate-mun"
                    value={ratingMun}
                    onChange={(e) => setRatingMun(e.target.value)}
                    className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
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
                <span className="block text-xs font-semibold text-[#57534E] mb-1.5">
                  Sua Nota ({ratingScore} de 5 estrelas)
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingScore(star)}
                      aria-label={`Dar nota ${star}`}
                      className="p-1.5 border border-[#DFD9CE] bg-[#FBF9F5] hover:border-[#14532D] cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= ratingScore
                            ? 'text-[#9A3412] fill-[#9A3412]'
                            : 'text-[#DFD9CE]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="rate-fb" className="block text-xs font-semibold text-[#57534E] mb-1">
                  Observação Opcional
                </label>
                <input
                  id="rate-fb"
                  type="text"
                  maxLength={400}
                  value={ratingFeedback}
                  onChange={(e) => setRatingFeedback(e.target.value)}
                  placeholder="O que podemos melhorar neste serviço na sua cidade?"
                  className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="submit"
                  disabled={ratingBusy}
                  className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer"
                >
                  {ratingBusy ? 'Registrando...' : 'Enviar Avaliação'}
                </button>
                {ratingDone && (
                  <span className="text-xs font-medium text-[#15803D] inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Avaliação contabilizada em tempo real.
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Weekly Newsletter Subscription */}
          <div id="newsletter" className="lg:col-span-5 bg-[#F0F9FF] border border-[#BAE6FD] p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-1">
                Boletim Semanal Agro &amp; Cidades
              </p>
              <h3 className="text-2xl font-display font-semibold text-[#10241D] mb-2">
                Receba a Newsletter Semanal
              </h3>
              <p className="text-sm text-[#436157] leading-relaxed mb-5">
                Toda sexta-feira enviamos novos conceitos de gestão municipal, histórias do
                cooperativismo, andamento das obras e agenda das palestras nos municípios.
              </p>

              <form onSubmit={handleNewsletterSubmit} className="space-y-3 mb-6">
                <div>
                  <label htmlFor="nl-name" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Nome
                  </label>
                  <input
                    id="nl-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={newsName}
                    onChange={(e) => setNewsName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="nl-email" className="block text-xs font-semibold text-[#57534E] mb-1">
                    E-mail
                  </label>
                  <input
                    id="nl-email"
                    type="email"
                    required
                    maxLength={120}
                    value={newsEmail}
                    onChange={(e) => setNewsEmail(e.target.value)}
                    placeholder="voce@exemplo.com.br"
                    className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="nl-mun" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Cidade de Interesse
                  </label>
                  <select
                    id="nl-mun"
                    value={newsMun}
                    onChange={(e) => setNewsMun(e.target.value)}
                    className="w-full bg-[#FBF9F5] border border-[#DFD9CE] px-3 py-2 text-sm"
                  >
                    {municipalities.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={newsBusy}
                  className="w-full px-4 py-2.5 bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  {newsBusy ? 'Inscrevendo...' : 'Assinar Boletim Semanal'}
                </button>
                {newsDone && (
                  <p className="text-xs font-medium text-[#14532D] inline-flex items-center gap-1.5">
                    <MailCheck className="w-4 h-4" />
                    Inscrição confirmada! Você receberá a próxima edição semanal.
                  </p>
                )}
              </form>
            </div>

            {newsletterEditions[0] && (
              <div className="pt-4 border-t border-[#DFD9CE] text-xs">
                <span className="uppercase tracking-wider text-[#57534E] font-semibold block mb-1">
                  Última Edição Enviada (#{newsletterEditions[0].editionNumber})
                </span>
                <p className="font-semibold text-[#1C1917]">{newsletterEditions[0].subject}</p>
                <p className="text-[#57534E] mt-1 line-clamp-2">
                  {newsletterEditions[0].highlights}
                </p>
              </div>
            )}
          </div>
        </div>
        {/* Part 3: Standalone Lecture Invitation Showcase */}
        <div className="bg-white border border-[#CBE2DE] grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-4 relative aspect-[3/4] sm:aspect-[4/5] lg:aspect-auto lg:min-h-[340px] overflow-hidden bg-[#F0F9FF] border-b lg:border-b-0 lg:border-r border-[#CBE2DE]">
            <EditableImage
              alias="foto_convite_palco"
              label="Foto no Palco (Página Participar)"
              src={LECTURE_STAGE_PHOTO_URL}
              alt="Walter Luiz Heck no palco durante palestra sobre gestão municipal e agrocooperativismo"
              className="w-full h-full object-cover object-top"
            />
          </div>

          <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs uppercase tracking-widest text-[#15803D] font-semibold">
                Agenda de Palestras &amp; Encontros Regionais
              </p>
              <EditableText
                alias="titulo_convite_palco"
                defaultText="Convide Walter Luiz Heck para seu Município, Cooperativa ou Entidade"
                as="h3"
                className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]"
              />
              <EditableText
                alias="texto_convite_palco"
                defaultText="Prefeituras, câmaras municipais, sindicatos rurais, feiras agropecuárias e cooperativas podem solicitar datas para a palestra “O que realmente faz uma cidade prosperar?” ou encaminhar pautas comunitárias diretamente pela equipe de agenda."
                as="p"
                multiline
                className="text-sm sm:text-base text-[#436157] leading-relaxed max-w-2xl"
              />
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-[#CBE2DE] text-xs">
              <div>
                <dt className="text-[#436157]">WhatsApp / Telefone</dt>
                <dd className="font-mono-tabular font-semibold text-[#15803D] mt-0.5">
                  (55) 9 9157-2132
                </dd>
              </div>
              <div>
                <dt className="text-[#436157]">E-mail de Convites</dt>
                <dd className="font-mono-tabular font-semibold text-[#0284C7] mt-0.5 break-all">
                  heckmotivacional@gmail.com
                </dd>
              </div>
              <div>
                <dt className="text-[#436157]">Base Regional</dt>
                <dd className="font-semibold text-[#10241D] mt-0.5">
                  Crissiumal / Região Celeiro (RS)
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
