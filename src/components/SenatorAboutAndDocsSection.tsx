import { ExternalLink, FileText, Mail, MapPin, Phone, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { SPEAKER_RADIO_PHOTO_URL, SPEAKER_SIGNING_PHOTO_URL } from '../data/seedData';
import { logEngagementEvent, sendContactMessage } from '../services/portalService';
import type { PublicDocument } from '../types/portal';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface SenatorAboutAndDocsSectionProps {
  documents: PublicDocument[];
  municipalities: string[];
}

export function SenatorAboutAndDocsSection({
  documents,
  municipalities,
}: SenatorAboutAndDocsSectionProps) {
  const [docFilter, setDocFilter] = useState<string>('Todos');
  const [selectedDoc, setSelectedDoc] = useState<PublicDocument | null>(null);

  // Integrated Contact Form state
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [municipality, setMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [sentError, setSentError] = useState('');

  const docCategories = ['Todos', ...Array.from(new Set(documents.map((d) => d.category)))];
  const visibleDocs =
    docFilter === 'Todos' ? documents : documents.filter((d) => d.category === docFilter);

  const openDocument = (docItem: PublicDocument) => {
    setSelectedDoc(docItem);
    void logEngagementEvent({
      eventType: 'document_view',
      targetId: docItem.id,
    });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSentError('');
    setSentSuccess(false);
    if (senderName.trim().length < 2 || message.trim().length < 10) {
      setSentError('Preencha seu nome completo e uma mensagem com ao menos 10 caracteres.');
      return;
    }
    setSending(true);
    try {
      await sendContactMessage({
        senderName,
        senderEmail,
        municipality,
        subject,
        message,
      });
      setSenderName('');
      setSenderEmail('');
      setSubject('');
      setMessage('');
      setSentSuccess(true);
    } catch {
      setSentError('Não foi possível enviar a mensagem no momento. Tente novamente.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="sobre-gabinete" className="py-16 border-b border-[#CBE2DE] bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Detailed Biography + Authentic Historical & Radio Photos */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
            <figure className="flex flex-col">
              <div className="relative border border-[#CBE2DE] bg-[#F0F9FF] overflow-hidden aspect-[16/10]">
                <EditableImage
                  alias="foto_sobre_radio"
                  label="Foto em Emissora de Rádio (Página Sobre)"
                  src={SPEAKER_RADIO_PHOTO_URL}
                  alt="Walter Luiz Heck ao microfone em entrevista de rádio sobre gestão municipal e desenvolvimento regional"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <figcaption className="text-xs font-display italic text-[#436157] mt-2">
                Participação em emissoras da Região Celeiro levando debates sobre associativismo e desenvolvimento local.
              </figcaption>
            </figure>

            <figure className="flex flex-col">
              <div className="relative border border-[#CBE2DE] bg-[#F0F9FF] overflow-hidden aspect-[4/3]">
                <EditableImage
                  alias="foto_sobre_assinatura"
                  label="Foto Histórica de Assinatura (Página Sobre)"
                  src={SPEAKER_SIGNING_PHOTO_URL}
                  alt="Walter Luiz Heck assinando termo oficial durante mandato municipal em Crissiumal/RS"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <figcaption className="text-xs font-display italic text-[#436157] mt-2">
                Registro histórico em Crissiumal (RS) — experiência de três mandatos na administração municipal.
              </figcaption>
            </figure>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-2">
                Sobre o Palestrante · Crissiumal – RS &amp; Assessoria Parlamentar
              </p>
              <EditableText
                alias="titulo_sobre"
                defaultText="Walter Luiz Heck: Trajetória em Crissiumal, Palestras e Agrocooperativismo"
                as="h2"
                className="text-3xl sm:text-4xl font-display font-semibold text-[#10241D] mb-5"
              />

              <div className="space-y-4 text-[15px] text-[#10241D] leading-relaxed max-w-prose">
                <p className="drop-cap">
                  Técnico em Agropecuária ligado a Crissiumal, no noroeste do Rio Grande do Sul,
                  Walter Luiz Heck construiu uma trajetória marcada pela gestão municipal e pelo
                  fortalecimento de pequenas cidades: foi vice-prefeito (1997–2000) e exerceu três
                  mandatos como prefeito de Crissiumal (2001–2004, 2005–2008 e 2013–2015).
                </p>
                <p>
                  Palestrante e consultor há mais de duas décadas — com mais de mil palestras em
                  diversos estados, inclusive em parceria com cooperativas de crédito como o Sicredi
                  —, condensa no livro em finalização <em>“Por que minha cidade encolheu”</em> os
                  conceitos de sua palestra <em>“O que realmente faz uma cidade prosperar?”</em>. Em
                  2026, atua como assessor parlamentar do deputado federal Danrlei de Deus Hinterholz,
                  articulando agendas como a ERS-305 e a atração da Polimaster para a antiga planta
                  da Dilly Sports em Crissiumal.
                </p>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-6 border-t border-[#CBE2DE]">
                <div>
                  <dt className="text-xs text-[#436157]">Experiência Municipal</dt>
                  <dd className="text-sm font-semibold text-[#10241D] mt-1">
                    Vice-prefeito (1997–2000) e 3x Prefeito de Crissiumal – RS
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#436157]">Atuação Atual (2026)</dt>
                  <dd className="text-sm font-semibold text-[#0284C7] mt-1">
                    Palestrante (+1.000 palestras) &amp; Assessor do Dep. Fed. Danrlei de Deus
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#436157]">Obra em Finalização</dt>
                  <dd className="text-sm font-semibold text-[#15803D] mt-1 inline-flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    “Por que minha cidade encolheu”
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Public Documents Repository */}
        <div id="documentos-publicos" className="pt-8 border-t border-[#CBE2DE]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-1">
                Biblioteca Aberta &amp; Cadernos de Conteúdo
              </p>
              <h3 className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]">
                Materiais de Palestras, Histórias Cooperativas &amp; Dossiês
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-[#F3EFE8] border border-[#DFD9CE] p-1">
              {docCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDocFilter(cat)}
                  className={`px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    docFilter === cat
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleDocs.map((docItem) => (
              <div
                key={docItem.id}
                className="border border-[#DFD9CE] bg-[#FBF9F5] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#57534E] mb-2">
                    <span className="font-mono-tabular font-semibold text-[#14532D]">
                      {docItem.code}
                    </span>
                    <span>
                      {docItem.category} · {docItem.year}
                    </span>
                  </div>
                  <h4 className="text-lg font-display font-semibold text-[#1C1917] mb-1.5">
                    {docItem.title}
                  </h4>
                  <p className="text-sm text-[#57534E] leading-relaxed">{docItem.summary}</p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#DFD9CE] text-xs">
                  <button
                    type="button"
                    onClick={() => openDocument(docItem)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] hover:underline cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Abrir Dossiê Completo
                  </button>
                  {docItem.fileUrl && (
                    <a
                      href={docItem.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#0284C7] hover:underline"
                    >
                      Fonte Pública
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Direct Contacts + Lecture Invitation Form */}
        <div id="contato-gabinete" className="pt-8 border-t border-[#CBE2DE] grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-1">
                Agenda de Palestras &amp; Escuta
              </p>
              <h3 className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D] mb-3">
                Contatos Diretos e Convites
              </h3>
              <p className="text-sm text-[#436157] leading-relaxed">
                Para contratar palestras, solicitar o roteiro do livro <em>“Por que minha cidade
                encolheu”</em> ou encaminhar pautas da Região Celeiro, fale diretamente com Walter Luiz
                Heck.
              </p>
            </div>

            <div className="border border-[#CBE2DE] bg-[#F0F9FF] divide-y divide-[#CBE2DE]">
              <div className="p-4 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#15803D] shrink-0 mt-1" />
                <div className="text-sm">
                  <p className="font-semibold text-[#10241D]">Base Regional — Crissiumal / RS</p>
                  <p className="text-[#436157]">
                    Noroeste do Rio Grande do Sul · Região Celeiro e Alto Uruguai
                  </p>
                  <p className="text-xs text-[#436157] mt-1">
                    Atendimento para municípios, cooperativas e entidades de todo o Brasil
                  </p>
                </div>
              </div>
              <div className="p-4 flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#0284C7] shrink-0 mt-1" />
                <div className="text-sm">
                  <p className="font-semibold text-[#10241D]">Assessoria Parlamentar Regional</p>
                  <p className="text-[#436157]">
                    Assessor parlamentar do deputado federal Danrlei de Deus Hinterholz em pautas
                    municipais e de infraestrutura (como a ERS-305)
                  </p>
                </div>
              </div>
              <div className="p-4 flex items-start gap-3">
                <Phone className="w-4 h-4 text-[#15803D] shrink-0 mt-1" />
                <div className="text-sm font-mono-tabular">
                  <p className="font-semibold font-sans text-[#10241D]">Telefone / WhatsApp para Palestras</p>
                  <p className="text-[#436157]">(55) 9 9157-2132</p>
                </div>
              </div>
              <div className="p-4 flex items-start gap-3">
                <Mail className="w-4 h-4 text-[#0284C7] shrink-0 mt-1" />
                <div className="text-sm">
                  <p className="font-semibold text-[#10241D]">E-mail Profissional</p>
                  <p className="font-mono-tabular text-xs text-[#0284C7]">
                    heckmotivacional@gmail.com
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#F0FDF4]/60 border border-[#BBF7D0] p-6 sm:p-8">
            <h4 className="text-xl font-display font-semibold text-[#10241D] mb-1">
              Convite para Palestras, Consultoria &amp; Contato Direto
            </h4>
            <p className="text-xs text-[#436157] mb-5">
              Informe o município, cooperativa ou evento para solicitar a palestra “O que realmente
              faz uma cidade prosperar?” ou encaminhar demandas regionais.
            </p>

            <form onSubmit={handleContactSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Nome Completo
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Seu nome ou entidade"
                    className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm focus:outline-none focus:border-[#14532D]"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-[#57534E] mb-1">
                    E-mail para Retorno
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    maxLength={120}
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="nome@exemplo.com.br"
                    className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm focus:outline-none focus:border-[#14532D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-mun" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Município
                  </label>
                  <select
                    id="contact-mun"
                    value={municipality}
                    onChange={(e) => setMunicipality(e.target.value)}
                    className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm focus:outline-none focus:border-[#14532D]"
                  >
                    {municipalities.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-semibold text-[#57534E] mb-1">
                    Assunto
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    required
                    minLength={3}
                    maxLength={140}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Ex.: Convite para reunião no bairro"
                    className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm focus:outline-none focus:border-[#14532D]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-msg" className="block text-xs font-semibold text-[#57534E] mb-1">
                  Mensagem
                </label>
                <textarea
                  id="contact-msg"
                  required
                  minLength={10}
                  maxLength={1500}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Descreva sua solicitação, sugestão legislativa ou agenda..."
                  className="w-full bg-white border border-[#DFD9CE] px-3 py-2 text-sm focus:outline-none focus:border-[#14532D]"
                />
              </div>

              {sentError && <p className="text-xs font-medium text-[#9A3412]">{sentError}</p>}
              {sentSuccess && (
                <p className="text-xs font-medium text-[#15803D]">
                  Mensagem recebida com sucesso. Nossa equipe de coordenação responderá pelo e-mail
                  informado.
                </p>
              )}

              <button
                type="submit"
                disabled={sending}
                className="px-5 py-2.5 bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {sending ? 'Enviando Mensagem...' : 'Enviar Mensagem / Convite'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Document Inspector Modal */}
      {selectedDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-modal-title"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#DFD9CE] max-w-xl w-full p-6 sm:p-8">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#DFD9CE]">
              <span className="font-mono-tabular text-xs font-semibold text-[#14532D]">
                {selectedDoc.code} · {selectedDoc.year}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                aria-label="Fechar documento"
                className="p-1 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#57534E] mb-1">{selectedDoc.category}</p>
            <h4 id="doc-modal-title" className="text-2xl font-display font-semibold text-[#1C1917] mb-3">
              {selectedDoc.title}
            </h4>
            <p className="text-sm text-[#1C1917] leading-relaxed mb-6">{selectedDoc.summary}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#DFD9CE]">
              {selectedDoc.fileUrl && (
                <a
                  href={selectedDoc.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3D21]"
                >
                  Consultar Registro Oficial
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="px-4 py-2 border border-[#DFD9CE] text-xs font-medium text-[#1C1917] cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
