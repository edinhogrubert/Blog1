import { Mail, MailCheck, MapPin, Phone } from 'lucide-react';
import { useState } from 'react';
import { LECTURE_STAGE_PHOTO_URL } from '../data/seedData';
import { sendContactMessage, subscribeNewsletter } from '../services/portalService';
import type { NewsletterEdition } from '../types/portal';
import { EditableImage, EditableText } from './VisualEditorPrimitives';

interface CitizenEngagementSectionProps {
  municipalities: string[];
  newsletterEditions: NewsletterEdition[];
}

export function CitizenEngagementSection({
  municipalities,
  newsletterEditions,
}: CitizenEngagementSectionProps) {
  // Direct Contact / Lecture Invitation Form
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [municipality, setMunicipality] = useState(municipalities[0] || 'Crissiumal');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [sentError, setSentError] = useState('');

  // Newsletter subscription
  const [newsName, setNewsName] = useState('');
  const [newsEmail, setNewsEmail] = useState('');
  const [newsMun, setNewsMun] = useState(municipalities[0] || 'Crissiumal');
  const [newsBusy, setNewsBusy] = useState(false);
  const [newsDone, setNewsDone] = useState(false);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSentError('');
    setSentSuccess(false);
    if (senderName.trim().length < 2 || message.trim().length < 10) {
      setSentError('Preencha seu nome e uma mensagem com pelo menos 10 caracteres.');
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
      setSentError('Não foi possível enviar sua mensagem agora. Tente novamente.');
    } finally {
      setSending(false);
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

  return (
    <div id="participacao-cidada">
      {/* Seção 1: Convite & Dados de Contato */}
      <section className="py-6 sm:py-8 bg-white border-b border-[#CBE2DE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="pb-3 border-b border-[#CBE2DE]">
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold mb-1">
              Agenda, Convites &amp; Mensagens
            </p>
            <h2 className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D]">
              Contato
            </h2>
            <p className="text-sm text-[#436157] mt-0.5">
              Fale diretamente com Walter Luiz Heck para convites de palestras, informações sobre o
              livro ou pautas da região.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
            <div className="lg:col-span-5 relative aspect-[4/3] w-full overflow-hidden bg-[#F0F9FF] border border-[#CBE2DE]">
              <EditableImage
                alias="foto_convite_palco"
                label="Foto no Palco (Página Contato)"
                src={LECTURE_STAGE_PHOTO_URL}
                alt="Walter Luiz Heck no palco durante palestra sobre gestão municipal e agrocooperativismo"
                className="w-full h-full object-cover object-top"
              />
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center gap-4">
              <div className="space-y-2.5">
                <p className="text-xs uppercase tracking-widest text-[#15803D] font-semibold">
                  Agenda de Palestras &amp; Encontros
                </p>
                <EditableText
                  alias="titulo_convite_palco"
                  defaultText="Convide Walter Luiz Heck para seu Município, Cooperativa ou Entidade"
                  as="h3"
                  className="text-2xl sm:text-3xl font-display font-semibold text-[#10241D] leading-tight"
                />
                <EditableText
                  alias="texto_convite_palco"
                  defaultText="Prefeituras, câmaras municipais, sindicatos rurais, feiras agropecuárias e cooperativas podem solicitar datas para a palestra “O que realmente faz uma cidade prosperar?” ou encaminhar mensagens diretamente."
                  as="p"
                  multiline
                  className="text-[15px] text-[#10241D] leading-relaxed"
                />
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-[#CBE2DE] text-xs">
                <div className="flex items-start gap-2">
                  <Phone className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-[#436157]">WhatsApp / Telefone</dt>
                    <dd className="font-mono-tabular font-semibold text-[#10241D] mt-0.5">
                      (55) 9 9157-2132
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-[#436157]">E-mail</dt>
                    <dd className="font-mono-tabular font-semibold text-[#0284C7] mt-0.5 break-all">
                      heckmotivacional@gmail.com
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <div>
                    <dt className="text-[#436157]">Base Regional</dt>
                    <dd className="font-semibold text-[#10241D] mt-0.5">
                      Crissiumal / Região Celeiro (RS)
                    </dd>
                  </div>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Seção 2: Enviar Mensagem ou Convite */}
      <section className="py-6 sm:py-8 bg-[#F0F9FF] border-b border-[#CBE2DE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold">
              Fale Diretamente
            </p>
            <h3 className="text-2xl font-display font-semibold text-[#10241D]">
              Enviar Mensagem ou Convite
            </h3>
            <p className="text-sm text-[#436157]">
              Preencha os campos abaixo e retornaremos pelo e-mail informado.
            </p>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="bg-white border border-[#CBE2DE] p-4 sm:p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-[#436157] mb-1">
                  Seu nome ou entidade
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-[#436157] mb-1">
                  E-mail para retorno
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  maxLength={120}
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="nome@exemplo.com.br"
                  className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label htmlFor="contact-mun" className="block text-xs font-semibold text-[#436157] mb-1">
                  Cidade
                </label>
                <select
                  id="contact-mun"
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                >
                  {municipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-semibold text-[#436157] mb-1">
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
                  placeholder="Ex.: Convite para palestra"
                  className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-msg" className="block text-xs font-semibold text-[#436157] mb-1">
                Mensagem
              </label>
              <textarea
                id="contact-msg"
                required
                minLength={10}
                maxLength={1500}
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Conte sobre o evento, data desejada ou dúvida..."
                className="w-full bg-[#F7FBF9] border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={sending}
                className="px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold disabled:opacity-50 transition-colors cursor-pointer"
              >
                {sending ? 'Enviando...' : 'Enviar Mensagem'}
              </button>
              {sentError && <p className="text-xs font-medium text-[#9A3412]">{sentError}</p>}
              {sentSuccess && (
                <p className="text-xs font-medium text-[#15803D]">
                  Mensagem enviada com sucesso. Obrigado pelo contato!
                </p>
              )}
            </div>
          </form>
        </div>
      </section>

      {/* Seção 3: Receber Atualizações */}
      <section id="newsletter" className="py-6 sm:py-8 bg-white border-b border-[#CBE2DE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#0284C7] font-semibold">
              Novidades por E-mail
            </p>
            <h3 className="text-2xl font-display font-semibold text-[#10241D]">
              Receber atualizações
            </h3>
            <p className="text-sm text-[#436157]">
              Cadastre seu e-mail para acompanhar novidades do livro, agenda de palestras e novas
              publicações.
            </p>
          </div>

          <form
            onSubmit={handleNewsletterSubmit}
            className="bg-[#F0F9FF] border border-[#BAE6FD] p-4 sm:p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-3">
                <label htmlFor="nl-name" className="block text-xs font-semibold text-[#436157] mb-1">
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
                  className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div className="lg:col-span-4">
                <label htmlFor="nl-email" className="block text-xs font-semibold text-[#436157] mb-1">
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
                  className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="nl-mun" className="block text-xs font-semibold text-[#436157] mb-1">
                  Cidade
                </label>
                <select
                  id="nl-mun"
                  value={newsMun}
                  onChange={(e) => setNewsMun(e.target.value)}
                  className="w-full bg-white border border-[#CBE2DE] px-3 py-2 text-sm focus:outline-none focus:border-[#0284C7]"
                >
                  {municipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-3">
                <button
                  type="submit"
                  disabled={newsBusy}
                  className="w-full px-5 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {newsBusy ? 'Inscrevendo...' : 'Quero receber novidades'}
                </button>
              </div>
            </div>

            {newsDone && (
              <p className="text-xs font-medium text-[#15803D] inline-flex items-center gap-1.5">
                <MailCheck className="w-4 h-4" />
                Cadastro confirmado!
              </p>
            )}

            {newsletterEditions[0] && (
              <div className="pt-3 border-t border-[#BAE6FD] text-xs">
                <span className="uppercase tracking-wider text-[#436157] font-semibold block mb-0.5">
                  Último envio (#{newsletterEditions[0].editionNumber})
                </span>
                <p className="font-semibold text-[#10241D]">{newsletterEditions[0].subject}</p>
                <p className="text-[#436157] mt-0.5 line-clamp-2">
                  {newsletterEditions[0].highlights}
                </p>
              </div>
            )}
          </form>
        </div>
      </section>
    </div>
  );
}
