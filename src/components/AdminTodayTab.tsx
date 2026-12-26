import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  FileEdit,
  HelpCircle,
  ImagePlus,
  Inbox,
  MessageSquare,
  Newspaper,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { prepareImageForUpload } from '../lib/imageCompressor';
import {
  createArticle,
  markContactMessageReplied,
  updateArticleStatus,
  updateCitizenRequestStatus,
  updatePublicWorkProgress,
  uploadMediaFileApi,
  type StaffCmsBundle,
} from '../services/portalService';
import type {
  ArticleCategory,
  PublicWork,
  RequestStatus,
  WorkStatus,
} from '../types/portal';

interface AdminTodayTabProps {
  bundle: StaffCmsBundle | null;
  municipalityNames: string[];
  defaultAuthor: string;
  hasVisualDraft: boolean;
  onRefresh: () => Promise<void>;
  onStartVisualEditor: () => void;
  onOpenDraftPreview: () => void;
  onNavigateTab: (tab: string) => void;
  onFeedback: (msg: string) => void;
}

const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  recebido: 'Recebido',
  em_analise: 'Em análise',
  encaminhado: 'Encaminhado',
  em_execucao: 'Em execução',
  concluido: 'Concluído',
};

export function AdminTodayTab({
  bundle,
  municipalityNames,
  defaultAuthor,
  hasVisualDraft,
  onRefresh,
  onStartVisualEditor,
  onOpenDraftPreview,
  onNavigateTab,
  onFeedback,
}: AdminTodayTabProps) {
  const [activeTask, setActiveTask] = useState<'none' | 'news' | 'work' | 'inbox'>('none');
  const [showHelp, setShowHelp] = useState(false);

  // Quick News Form
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSubtitle, setNewsSubtitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<ArticleCategory>('Comunidade');
  const [newsMunicipality, setNewsMunicipality] = useState(municipalityNames[0] || 'Crissiumal');
  const [newsBody, setNewsBody] = useState('');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [newsUploading, setNewsUploading] = useState(false);
  const [newsBusy, setNewsBusy] = useState(false);

  // Quick Work Update Form
  const works = bundle?.works || [];
  const [selectedWorkId, setSelectedWorkId] = useState(works[0]?.id || '');
  const currentWork: PublicWork | undefined =
    works.find((w) => w.id === selectedWorkId) || works[0];
  const [workStatus, setWorkStatus] = useState<WorkStatus>(currentWork?.status || 'Em Execução');
  const [workProgress, setWorkProgress] = useState<number>(currentWork?.progressPercent ?? 50);
  const [workNote, setWorkNote] = useState(currentWork?.description || '');
  const [workImageUrl, setWorkImageUrl] = useState(currentWork?.imageUrl || '');
  const [workUploading, setWorkUploading] = useState(false);
  const [workBusy, setWorkBusy] = useState(false);

  // Quick Citizen Reply State
  const [replyNotes, setReplyNotes] = useState<Record<string, string>>({});
  const [replyStatus, setReplyStatus] = useState<Record<string, RequestStatus>>({});
  const [busyProtocol, setBusyProtocol] = useState<string | null>(null);
  const [busyContactId, setBusyContactId] = useState<string | null>(null);
  const [busyArticleId, setBusyArticleId] = useState<string | null>(null);

  const openRequests = (bundle?.citizenRequests || []).filter((r) => r.status !== 'concluido');
  const unreadContacts = (bundle?.contactMessages || []).filter((m) => m.status === 'novo');
  const draftArticles = (bundle?.articles || []).filter((a) => a.status === 'draft');
  const totalPendencies =
    openRequests.length +
    unreadContacts.length +
    draftArticles.length +
    (hasVisualDraft ? 1 : 0);

  const staleWorks = bundle?.staleWarnings.staleWorks || [];
  const noRecentNews = bundle?.staleWarnings.noRecentNews || false;

  const selectWorkForUpdate = (workId: string) => {
    setSelectedWorkId(workId);
    const found = works.find((w) => w.id === workId);
    if (found) {
      setWorkStatus(found.status);
      setWorkProgress(found.progressPercent);
      setWorkNote(found.description);
      setWorkImageUrl(found.imageUrl || '');
    }
  };

  const handlePhotoUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'news' | 'work'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (target === 'news') setNewsUploading(true);
    else setWorkUploading(true);

    try {
      const prepared = await prepareImageForUpload(file);
      const uploaded = await uploadMediaFileApi({
        dataUrl: prepared.dataUrl,
        filename: prepared.filename,
      });
      if (target === 'news') {
        setNewsImageUrl(uploaded.url);
      } else {
        setWorkImageUrl(uploaded.url);
      }
      onFeedback(
        prepared.wasCompressed
          ? 'Foto otimizada automaticamente e anexada!'
          : 'Foto anexada com sucesso!'
      );
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Não foi possível enviar a foto.');
    } finally {
      if (target === 'news') setNewsUploading(false);
      else setWorkUploading(false);
      e.target.value = '';
    }
  };

  const handleQuickNewsSubmit = async (e: FormEvent, status: 'published' | 'draft') => {
    e.preventDefault();
    if (newsTitle.trim().length < 3 || newsBody.trim().length < 10) {
      onFeedback('Preencha o título e o texto da notícia.');
      return;
    }
    setNewsBusy(true);
    try {
      await createArticle({
        title: newsTitle.trim(),
        subtitle: newsSubtitle.trim() || newsBody.trim().slice(0, 120),
        category: newsCategory,
        municipality: newsMunicipality,
        neighborhood: 'Geral',
        author: defaultAuthor || 'Equipe do Portal',
        readTimeMinutes: Math.max(2, Math.round(newsBody.trim().split(/\s+/).length / 180)),
        imageUrl: newsImageUrl || undefined,
        featured: false,
        status,
        body: newsBody.trim(),
        publishedAt: new Date().toISOString().slice(0, 10),
      });
      setNewsTitle('');
      setNewsSubtitle('');
      setNewsBody('');
      setNewsImageUrl('');
      setActiveTask('none');
      await onRefresh();
      onFeedback(
        status === 'published'
          ? 'Notícia publicada no site com sucesso!'
          : 'Notícia salva como rascunho para revisão.'
      );
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao salvar notícia.');
    } finally {
      setNewsBusy(false);
    }
  };

  const handleQuickWorkSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentWork) return;
    setWorkBusy(true);
    try {
      await updatePublicWorkProgress(currentWork.id, {
        status: workStatus,
        progressPercent: workProgress,
        description: workNote.trim() || currentWork.description,
        imageUrl: workImageUrl || undefined,
      });
      setActiveTask('none');
      await onRefresh();
      onFeedback(`Obra "${currentWork.title}" atualizada (${workProgress}%).`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao atualizar a obra.');
    } finally {
      setWorkBusy(false);
    }
  };

  const handleQuickReplyRequest = async (protocolCode: string, currentStatus: RequestStatus) => {
    setBusyProtocol(protocolCode);
    try {
      const nextStatus = replyStatus[protocolCode] || (currentStatus === 'recebido' ? 'em_analise' : 'concluido');
      const note = replyNotes[protocolCode] || 'Atendimento atualizado pela equipe.';
      await updateCitizenRequestStatus(protocolCode, {
        status: nextStatus,
        assignedDepartment: 'Equipe do Portal',
        managerNotes: note,
      });
      await onRefresh();
      onFeedback(`Protocolo ${protocolCode} atualizado para "${REQUEST_STATUS_LABELS[nextStatus]}".`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao responder protocolo.');
    } finally {
      setBusyProtocol(null);
    }
  };

  const handleReplyContact = async (id: string) => {
    setBusyContactId(id);
    try {
      await markContactMessageReplied(id);
      await onRefresh();
      onFeedback('Mensagem marcada como respondida.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao atualizar mensagem.');
    } finally {
      setBusyContactId(null);
    }
  };

  const handlePublishDraftArticle = async (id: string) => {
    setBusyArticleId(id);
    try {
      await updateArticleStatus(id, 'published');
      await onRefresh();
      onFeedback('Rascunho publicado no jornal do site!');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao publicar rascunho.');
    } finally {
      setBusyArticleId(null);
    }
  };

  return (
    <div className="space-y-6 text-sm">
      {/* Friendly Welcome & 1-Min Help Toggle */}
      <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0284C7]">
            Início rápido do dia
          </p>
          <h3 className="text-xl font-display font-semibold text-[#10241D] mt-0.5">
            O que você quer atualizar hoje?
          </h3>
          <p className="text-sm text-[#436157] mt-1">
            Escolha uma das tarefas abaixo ou clique para editar fotos e textos direto na página.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onStartVisualEditor}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Editar textos e fotos no site</span>
          </button>
          <button
            type="button"
            onClick={() => setShowHelp((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#CBE2DE] hover:border-[#0284C7] text-[#10241D] text-sm font-medium cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-[#0284C7]" />
            <span>Ajuda (1 min)</span>
          </button>
        </div>
      </div>

      {/* 1-Minute Plain-Language Guide */}
      {showHelp && (
        <div className="bg-white border border-[#CBE2DE] p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#0284C7] font-semibold">
            <BookOpen className="w-4 h-4" />
            <span>Como atualizar seu site sem complicação</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-[#436157]">
            <div className="bg-[#F7FBF9] border border-[#CBE2DE] p-3.5">
              <p className="font-semibold text-[#10241D] mb-1">1. Mudar foto ou texto da página</p>
              <p>
                Clique em <strong>Editar textos e fotos no site</strong>, clique em cima do que quer
                trocar, veja a <strong>Prévia</strong> e aperte <strong>Publicar</strong>.
              </p>
            </div>
            <div className="bg-[#F7FBF9] border border-[#CBE2DE] p-3.5">
              <p className="font-semibold text-[#10241D] mb-1">2. Publicar notícia ou obra</p>
              <p>
                Use os botões grandes abaixo. Fotos grandes tiradas no celular (inclusive iPhone)
                são ajustadas automaticamente.
              </p>
            </div>
            <div className="bg-[#F7FBF9] border border-[#CBE2DE] p-3.5">
              <p className="font-semibold text-[#10241D] mb-1">3. Errou? Pode voltar atrás</p>
              <p>
                Use o botão <strong>Desfazer</strong> no editor ou abra{' '}
                <strong>Histórico & Versões</strong> para restaurar qualquer versão anterior.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 3 Main Self-Service Task Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveTask(activeTask === 'news' ? 'none' : 'news')}
          className={`text-left p-5 border transition-colors cursor-pointer ${
            activeTask === 'news'
              ? 'border-2 border-[#15803D] bg-[#F0FDF4]'
              : 'border-[#CBE2DE] bg-white hover:border-[#15803D]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
              <Newspaper className="w-5 h-5" />
            </div>
            <span className="text-xs font-semibold text-[#15803D]">
              {(bundle?.articles || []).length} no jornal
            </span>
          </div>
          <h4 className="text-base font-semibold text-[#10241D] mt-3">Publicar notícia</h4>
          <p className="text-xs text-[#436157] mt-1 leading-relaxed">
            Escreva uma novidade com foto do celular. Pode publicar na hora ou guardar como rascunho.
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            if (activeTask !== 'work' && works[0]) {
              selectWorkForUpdate(selectedWorkId || works[0].id);
            }
            setActiveTask(activeTask === 'work' ? 'none' : 'work');
          }}
          className={`text-left p-5 border transition-colors cursor-pointer ${
            activeTask === 'work'
              ? 'border-2 border-[#0284C7] bg-[#F0F9FF]'
              : 'border-[#CBE2DE] bg-white hover:border-[#0284C7]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD]">
              <Building2 className="w-5 h-5" />
            </div>
            <span className="text-xs font-semibold text-[#0284C7]">{works.length} obras</span>
          </div>
          <h4 className="text-base font-semibold text-[#10241D] mt-3">Atualizar obra</h4>
          <p className="text-xs text-[#436157] mt-1 leading-relaxed">
            Atualize o andamento (%), situação e foto recente de uma obra no mapa.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTask(activeTask === 'inbox' ? 'none' : 'inbox')}
          className={`text-left p-5 border transition-colors cursor-pointer ${
            activeTask === 'inbox'
              ? 'border-2 border-[#D97706] bg-[#FFFBEB]'
              : 'border-[#CBE2DE] bg-white hover:border-[#D97706]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
              <Inbox className="w-5 h-5" />
            </div>
            <span
              className={`px-2 py-0.5 text-xs font-bold ${
                totalPendencies > 0
                  ? 'bg-[#D97706] text-white'
                  : 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
              }`}
            >
              {totalPendencies} pendente(s)
            </span>
          </div>
          <h4 className="text-base font-semibold text-[#10241D] mt-3">Responder participação</h4>
          <p className="text-xs text-[#436157] mt-1 leading-relaxed">
            Veja pedidos da comunidade, mensagens de contato e rascunhos em uma só fila.
          </p>
        </button>
      </div>

      {/* Short Inline Form: Publish News */}
      {activeTask === 'news' && (
        <form
          onSubmit={(e) => void handleQuickNewsSubmit(e, 'published')}
          className="bg-white border-2 border-[#15803D] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#CBE2DE] pb-3">
            <h4 className="text-base font-semibold text-[#10241D]">Nova notícia rápida</h4>
            <button
              type="button"
              onClick={() => setActiveTask('none')}
              className="text-xs text-[#436157] hover:text-[#10241D] cursor-pointer"
            >
              Fechar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[#10241D] mb-1">
                Título da notícia *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Encontro com produtores rurais define novas ações em Crissiumal"
                value={newsTitle}
                onChange={(e) => setNewsTitle(e.target.value)}
                className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#10241D] mb-1">Tema</label>
              <select
                value={newsCategory}
                onChange={(e) => setNewsCategory(e.target.value as ArticleCategory)}
                className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
              >
                {[
                  'Comunidade',
                  'Infraestrutura',
                  'Economia Local',
                  'Saúde',
                  'Educação',
                  'Meio Ambiente',
                  'Segurança',
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#10241D] mb-1">Município</label>
              <select
                value={newsMunicipality}
                onChange={(e) => setNewsMunicipality(e.target.value)}
                className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
              >
                {(municipalityNames.length ? municipalityNames : ['Crissiumal', 'Região Celeiro']).map(
                  (m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[#10241D] mb-1">
                Resumo curto (opcional)
              </label>
              <input
                type="text"
                placeholder="Uma frase resumindo a notícia"
                value={newsSubtitle}
                onChange={(e) => setNewsSubtitle(e.target.value)}
                className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-[#10241D] mb-1">
                Texto completo *
              </label>
              <textarea
                rows={4}
                required
                placeholder="Escreva a notícia com os detalhes principais..."
                value={newsBody}
                onChange={(e) => setNewsBody(e.target.value)}
                className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="md:col-span-2 flex flex-wrap items-center gap-3 bg-[#F7FBF9] border border-[#CBE2DE] p-3.5">
              <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                <span>{newsUploading ? 'Otimizando foto...' : 'Anexar foto do celular'}</span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  disabled={newsUploading}
                  onChange={(e) => void handlePhotoUpload(e, 'news')}
                  className="hidden"
                />
              </label>
              {newsImageUrl ? (
                <div className="flex items-center gap-2">
                  <img
                    src={newsImageUrl}
                    alt="Prévia da foto"
                    className="w-12 h-12 object-cover border border-[#CBE2DE]"
                  />
                  <span className="text-xs text-[#15803D] font-medium">Foto pronta</span>
                  <button
                    type="button"
                    onClick={() => setNewsImageUrl('')}
                    className="text-xs text-[#9A3412] underline cursor-pointer"
                  >
                    Remover
                  </button>
                </div>
              ) : (
                <span className="text-xs text-[#436157]">
                  Opcional. Fotos grandes são ajustadas automaticamente.
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={newsBusy}
              onClick={(e) => void handleQuickNewsSubmit(e as unknown as FormEvent, 'draft')}
              className="px-4 py-2.5 border border-[#CBE2DE] bg-white hover:bg-[#F7FBF9] text-sm font-semibold text-[#10241D] cursor-pointer"
            >
              Salvar como rascunho
            </button>
            <button
              type="submit"
              disabled={newsBusy}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{newsBusy ? 'Publicando...' : 'Publicar agora'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Short Inline Form: Update Public Work */}
      {activeTask === 'work' && (
        <form
          onSubmit={handleQuickWorkSubmit}
          className="bg-white border-2 border-[#0284C7] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#CBE2DE] pb-3">
            <h4 className="text-base font-semibold text-[#10241D]">Atualizar andamento de obra</h4>
            <button
              type="button"
              onClick={() => setActiveTask('none')}
              className="text-xs text-[#436157] hover:text-[#10241D] cursor-pointer"
            >
              Fechar
            </button>
          </div>

          {works.length === 0 ? (
            <p className="text-sm text-[#436157]">
              Nenhuma obra cadastrada ainda. Use a aba <strong>Obras</strong> para cadastrar a
              primeira.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-[#10241D] mb-1">
                  Escolha a obra
                </label>
                <select
                  value={currentWork?.id || ''}
                  onChange={(e) => selectWorkForUpdate(e.target.value)}
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                >
                  {works.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} — {w.municipality} ({w.progressPercent}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#10241D] mb-1">Situação</label>
                <select
                  value={workStatus}
                  onChange={(e) => setWorkStatus(e.target.value as WorkStatus)}
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                >
                  <option value="Planejada">Planejada</option>
                  <option value="Licitação">Licitação</option>
                  <option value="Em Execução">Em Execução</option>
                  <option value="Concluída">Concluída</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#10241D] mb-1">
                  Andamento: <strong>{workProgress}%</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={workProgress}
                  onChange={(e) => setWorkProgress(Number(e.target.value))}
                  className="w-full accent-[#15803D] mt-2"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-[#10241D] mb-1">
                  Descrição / última novidade
                </label>
                <textarea
                  rows={3}
                  value={workNote}
                  onChange={(e) => setWorkNote(e.target.value)}
                  className="w-full border border-[#CBE2DE] bg-[#F7FBF9] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="md:col-span-2 flex flex-wrap items-center gap-3 bg-[#F7FBF9] border border-[#CBE2DE] p-3.5">
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{workUploading ? 'Otimizando foto...' : 'Trocar foto da obra'}</span>
                  <input
                    type="file"
                    accept="image/*,.heic,.heif"
                    disabled={workUploading}
                    onChange={(e) => void handlePhotoUpload(e, 'work')}
                    className="hidden"
                  />
                </label>
                {workImageUrl && (
                  <img
                    src={workImageUrl}
                    alt="Foto da obra"
                    className="w-12 h-12 object-cover border border-[#CBE2DE]"
                  />
                )}
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={workBusy}
                  className="px-5 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {workBusy ? 'Salvando...' : 'Salvar atualização da obra'}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Unified Pending Inbox */}
      <div className="bg-white border border-[#CBE2DE] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBE2DE] pb-3">
          <div className="flex items-center gap-2">
            <Inbox className="w-5 h-5 text-[#0284C7]" />
            <h4 className="text-base font-semibold text-[#10241D]">
              Caixa única de pendências ({totalPendencies})
            </h4>
          </div>
          <span className="text-xs text-[#436157]">
            Tudo o que precisa da sua atenção em um só lugar
          </span>
        </div>

        {totalPendencies === 0 ? (
          <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] flex items-center gap-2.5 text-sm">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Tudo em dia! Não há pedidos, mensagens ou rascunhos pendentes agora.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Pending Visual Draft */}
            {hasVisualDraft && (
              <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <FileEdit className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#10241D]">
                      Rascunho visual aguardando aprovação
                    </p>
                    <p className="text-xs text-[#78350F]">
                      Você salvou alterações visuais que ainda não foram publicadas para os
                      visitantes.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenDraftPreview}
                  className="px-4 py-2 bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Revisar e publicar
                </button>
              </div>
            )}

            {/* Draft Articles */}
            {draftArticles.map((art) => (
              <div
                key={art.id}
                className="p-4 bg-[#F0F9FF] border border-[#BAE6FD] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <span className="text-xs font-semibold text-[#0284C7] uppercase">
                    Rascunho de notícia
                  </span>
                  <p className="font-semibold text-[#10241D]">{art.title}</p>
                  <p className="text-xs text-[#436157]">
                    {art.municipality} · {art.category}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyArticleId === art.id}
                  onClick={() => void handlePublishDraftArticle(art.id)}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  {busyArticleId === art.id ? 'Publicando...' : 'Publicar notícia'}
                </button>
              </div>
            ))}

            {/* Open Citizen Requests */}
            {openRequests.slice(0, activeTask === 'inbox' ? 12 : 4).map((req) => (
              <div
                key={req.protocolCode}
                className="p-4 bg-[#F7FBF9] border border-[#CBE2DE] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 bg-[#0C4A6E] text-white mr-2">
                      {req.protocolCode}
                    </span>
                    <span className="font-semibold text-[#10241D]">
                      {req.citizenName || 'Cidadão'} — {req.municipality}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[#0284C7]">
                    {REQUEST_STATUS_LABELS[req.status]} · {req.category}
                  </span>
                </div>
                {req.description && <p className="text-sm text-[#436157]">{req.description}</p>}
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={replyStatus[req.protocolCode] || req.status}
                    onChange={(e) =>
                      setReplyStatus((prev) => ({
                        ...prev,
                        [req.protocolCode]: e.target.value as RequestStatus,
                      }))
                    }
                    className="border border-[#CBE2DE] bg-white px-3 py-2 text-xs"
                  >
                    <option value="recebido">Recebido</option>
                    <option value="em_analise">Em análise</option>
                    <option value="encaminhado">Encaminhado</option>
                    <option value="em_execucao">Em execução</option>
                    <option value="concluido">Concluído</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Escreva uma resposta curta para o acompanhamento..."
                    value={replyNotes[req.protocolCode] ?? req.managerNotes ?? ''}
                    onChange={(e) =>
                      setReplyNotes((prev) => ({ ...prev, [req.protocolCode]: e.target.value }))
                    }
                    className="flex-1 border border-[#CBE2DE] bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busyProtocol === req.protocolCode}
                    onClick={() => void handleQuickReplyRequest(req.protocolCode, req.status)}
                    className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                  >
                    {busyProtocol === req.protocolCode ? 'Salvando...' : 'Atualizar'}
                  </button>
                </div>
              </div>
            ))}

            {/* Unread Contact Messages */}
            {unreadContacts.slice(0, activeTask === 'inbox' ? 12 : 4).map((msg) => (
              <div
                key={msg.id}
                className="p-4 bg-white border border-[#CBE2DE] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#0284C7] font-semibold">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Mensagem de contato · {msg.municipality}</span>
                  </div>
                  <p className="font-semibold text-[#10241D]">
                    {msg.senderName} ({msg.senderEmail}) — {msg.subject}
                  </p>
                  <p className="text-sm text-[#436157]">{msg.message}</p>
                </div>
                <button
                  type="button"
                  disabled={busyContactId === msg.id}
                  onClick={() => void handleReplyContact(msg.id)}
                  className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  {busyContactId === msg.id ? 'Salvando...' : 'Marcar respondida'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Informative 30+ Day Stale Content Warnings (NEVER alters anything automatically) */}
      {(staleWorks.length > 0 || noRecentNews) && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#92400E] font-semibold">
            <Clock className="w-5 h-5" />
            <span>Avisos de conteúdo sem atualização recente (informativo)</span>
          </div>
          <p className="text-xs text-[#78350F]">
            Estes avisos servem apenas para lembrar o que pode estar desatualizado. Nada no seu site
            é alterado ou removido automaticamente.
          </p>
          <ul className="space-y-1.5 text-sm text-[#78350F]">
            {noRecentNews && (
              <li className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Faz mais de 30 dias desde a última notícia publicada.{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTask('news')}
                    className="underline font-semibold text-[#92400E] cursor-pointer"
                  >
                    Publicar novidade
                  </button>
                </span>
              </li>
            )}
            {staleWorks.slice(0, 5).map((sw) => (
              <li key={sw.id} className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Obra <strong>{sw.title}</strong> está há mais de 30 dias sem atualização de
                  andamento.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      selectWorkForUpdate(sw.id);
                      setActiveTask('work');
                    }}
                    className="underline font-semibold text-[#92400E] cursor-pointer"
                  >
                    Atualizar agora
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Quick Shortcuts to Other Areas */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={() => onNavigateTab('media')}
          className="px-3.5 py-2 bg-white border border-[#CBE2DE] hover:border-[#0284C7] text-xs font-semibold text-[#10241D] cursor-pointer"
        >
          Abrir Biblioteca de Fotos e PDFs
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('history')}
          className="px-3.5 py-2 bg-white border border-[#CBE2DE] hover:border-[#0284C7] text-xs font-semibold text-[#10241D] cursor-pointer"
        >
          Ver Histórico de Versões e Suporte
        </button>
      </div>
    </div>
  );
}
