import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { prepareImageForUpload } from '../lib/imageCompressor';
import {
  createArticle,
  createMuralAd,
  deleteArticle,
  deleteMuralAd,
  moveArticlePosition,
  updateArticle,
  updateArticleStatus,
  updateMuralAd,
  uploadMediaFileApi,
} from '../services/portalService';
import type { Article, MuralAd } from '../types/portal';

interface AdminMuralPanelProps {
  articles: Article[];
  muralAds: MuralAd[];
  authorName: string;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string) => void;
}

export function AdminMuralPanel({
  articles,
  muralAds,
  authorName,
  onRefresh,
  onFeedback,
}: AdminMuralPanelProps) {
  // Simple publish form (only image, title, text)
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newPosition, setNewPosition] = useState('1');
  const [uploadingNew, setUploadingNew] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Search & quick command bar
  const [searchTerm, setSearchTerm] = useState('');
  const [quickCmd, setQuickCmd] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<{
    message: string;
    candidates?: Article[];
    actionLabel: string;
    onConfirm: (art: Article) => Promise<void>;
  } | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editDate, setEditDate] = useState('');
  const [uploadingEdit, setUploadingEdit] = useState(false);

  // Per-row position jump inputs
  const [posInputs, setPosInputs] = useState<Record<string, string>>({});

  // Advertising form
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adLink, setAdLink] = useState('');
  const [adImageUrl, setAdImageUrl] = useState('');
  const [adPosition, setAdPosition] = useState('1');
  const [uploadingAd, setUploadingAd] = useState(false);

  const filtered = articles.filter((a) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const codeStr = a.postCode ? String(a.postCode) : '';
    return a.title.toLowerCase().includes(q) || codeStr === q.replace(/^#/, '');
  });

  const handleUploadImage = async (
    file: File,
    setBusy: (b: boolean) => void,
    onUrl: (url: string) => void
  ) => {
    setBusy(true);
    try {
      const prep = await prepareImageForUpload(file);
      const up = await uploadMediaFileApi({ dataUrl: prep.dataUrl, filename: prep.filename });
      onUrl(up.url);
      onFeedback('Imagem enviada.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Não foi possível enviar a imagem.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 3 || newBody.trim().length < 10) {
      onFeedback('Informe título e texto (mínimo 10 caracteres).');
      return;
    }
    setPublishing(true);
    try {
      await createArticle({
        title: newTitle.trim(),
        subtitle: newBody.trim().slice(0, 140),
        category: 'Comunidade',
        municipality: 'Crissiumal',
        neighborhood: 'Geral',
        author: authorName || 'Walter Luiz Heck',
        readTimeMinutes: Math.max(1, Math.round(newBody.trim().split(/\s+/).length / 180)),
        imageUrl: newImageUrl || undefined,
        featured: false,
        status: 'published',
        body: newBody.trim(),
        publishedAt: new Date().toISOString().slice(0, 10),
        position: Number(newPosition) > 0 ? Number(newPosition) : 1,
      });
      setNewTitle('');
      setNewBody('');
      setNewImageUrl('');
      setNewPosition('1');
      await onRefresh();
      onFeedback('Notícia publicada.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao publicar.');
    } finally {
      setPublishing(false);
    }
  };

  const startEdit = (art: Article) => {
    setEditingId(art.id);
    setEditTitle(art.title);
    setEditBody(art.body);
    setEditImageUrl(art.imageUrl || '');
    setEditDate(art.publishedAt || new Date().toISOString().slice(0, 10));
  };

  const handleSaveEdit = async (art: Article) => {
    try {
      await updateArticle(art.postCode ?? art.id, {
        title: editTitle.trim(),
        subtitle: editBody.trim().slice(0, 140),
        body: editBody.trim(),
        imageUrl: editImageUrl.trim(),
        publishedAt: editDate,
      });
      setEditingId(null);
      await onRefresh();
      onFeedback(`Publicação Cód. ${art.postCode ?? art.id} atualizada.`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao salvar alterações.');
    }
  };

  const handleQuickCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickCmd.trim();
    if (!raw) return;
    const lower = raw.toLowerCase();

    // Parse numeric code if present
    const codeMatch = lower.match(/\b(\d+)\b/);
    let matches: Article[] = [];
    if (codeMatch) {
      const code = Number(codeMatch[1]);
      matches = articles.filter((a) => a.postCode === code);
    }
    if (matches.length === 0) {
      // Try matching by quoted text or search fragment
      const cleaned = raw
        .replace(
          /\b(coloque|mova|mover|suba|subir|des[cç]a|descer|remova|remover|exclua|excluir|arquive|arquivar|edite|editar|a|o|publica[cç][aã]o|not[ií]cia|de|c[oó]digo|cod|na|no|para|posi[cç][aã]o|primeira|segunda|terceira|quarta|quinta|\d+[ªaºo]?)\b/gi,
          ''
        )
        .trim()
        .toLowerCase();
      if (cleaned.length >= 2) {
        matches = articles.filter((a) => a.title.toLowerCase().includes(cleaned));
      }
    }

    if (matches.length === 0) {
      onFeedback('Nenhuma publicação encontrada para esse comando. Informe o código ou parte do título.');
      return;
    }

    const resolveTargetPos = (): number | null => {
      if (/primeira|1ª|1º|\b1\b/.test(lower) && /posi/.test(lower)) return 1;
      if (/segunda|2ª|2º/.test(lower)) return 2;
      if (/terceira|3ª|3º/.test(lower)) return 3;
      if (/quarta|4ª|4º/.test(lower)) return 4;
      if (/quinta|5ª|5º/.test(lower)) return 5;
      const posNum = lower.match(/(?:para|na|no|posi[cç][aã]o)\s*(?:a\s*)?(\d+)/);
      if (posNum) return Number(posNum[1]);
      return null;
    };

    const runAction = async (art: Article) => {
      const key = art.postCode ?? art.id;
      if (/(remova|remover|exclua|excluir|apague)/.test(lower)) {
        await deleteArticle(key);
        await onRefresh();
        onFeedback(`Publicação Cód. ${key} removida.`);
      } else if (/(arquive|arquivar)/.test(lower)) {
        await updateArticleStatus(key, 'draft');
        await onRefresh();
        onFeedback(`Publicação Cód. ${key} arquivada.`);
      } else if (/(suba|subir)/.test(lower)) {
        const res = await moveArticlePosition(key, { delta: -1 });
        await onRefresh();
        onFeedback(`Publicação Cód. ${key} movida para a ${res.position}ª posição.`);
      } else if (/(des[cç]a|descer)/.test(lower)) {
        const res = await moveArticlePosition(key, { delta: 1 });
        await onRefresh();
        onFeedback(`Publicação Cód. ${key} movida para a ${res.position}ª posição.`);
      } else if (/(edite|editar|troque)/.test(lower)) {
        startEdit(art);
        onFeedback(`Editando publicação Cód. ${key}.`);
      } else {
        const target = resolveTargetPos();
        if (target) {
          const res = await moveArticlePosition(key, { position: target });
          await onRefresh();
          onFeedback(`Publicação Cód. ${key} colocada na ${res.position}ª posição.`);
        } else {
          startEdit(art);
          onFeedback(`Publicação Cód. ${key} aberta para edição.`);
        }
      }
      setQuickCmd('');
    };

    const isDestructive = /(remova|remover|exclua|excluir|apague|arquive|arquivar)/.test(lower);
    if (matches.length > 1 || isDestructive) {
      setPendingConfirm({
        message:
          matches.length > 1
            ? `Encontramos ${matches.length} publicações com título semelhante. Confirme qual deseja alterar:`
            : `Confirma esta ação na publicação Cód. ${matches[0].postCode ?? matches[0].id} — "${matches[0].title}"?`,
        candidates: matches,
        actionLabel: /(remova|remover|exclua|excluir|apague)/.test(lower)
          ? 'Confirmar remoção'
          : 'Confirmar ação',
        onConfirm: async (art) => {
          await runAction(art);
          setPendingConfirm(null);
        },
      });
      return;
    }

    await runAction(matches[0]);
  };

  const handleAddAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adTitle.trim().length < 2) return;
    try {
      await createMuralAd({
        title: adTitle.trim(),
        description: adDesc.trim(),
        linkUrl: adLink.trim() || undefined,
        imageUrl: adImageUrl.trim() || undefined,
        afterPosition: Math.max(1, Number(adPosition) || 1),
        active: true,
      });
      setAdTitle('');
      setAdDesc('');
      setAdLink('');
      setAdImageUrl('');
      setAdPosition('1');
      await onRefresh();
      onFeedback('Anúncio adicionado à seção de Notícias.');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao salvar anúncio.');
    }
  };

  return (
    <div className="space-y-6 text-sm">
      {/* 1. Ultra-simple publish form */}
      <form
        onSubmit={(e) => void handlePublish(e)}
        className="bg-white border border-[#CBE2DE] p-4 sm:p-5 space-y-3"
      >
        <h4 className="font-semibold text-[#10241D] text-base">Publicar notícia</h4>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Título da notícia"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="border border-[#CBE2DE] px-3 py-2.5 text-sm md:col-span-3"
          />
          <input
            type="number"
            min={1}
            value={newPosition}
            onChange={(e) => setNewPosition(e.target.value)}
            title="Posição inicial nas notícias (1 = topo)"
            aria-label="Posição inicial nas notícias"
            placeholder="Posição (1)"
            className="border border-[#CBE2DE] px-3 py-2.5 text-sm tabular-nums"
          />
          <textarea
            rows={3}
            required
            placeholder="Escreva a informação, aviso ou comunicado..."
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            className="border border-[#CBE2DE] px-3 py-2.5 text-sm md:col-span-4"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5" />
            {uploadingNew ? 'Enviando foto...' : newImageUrl ? 'Trocar foto' : 'Escolher foto'}
            <input
              type="file"
              accept="image/*,.heic,.heif"
              disabled={uploadingNew}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadImage(file, setUploadingNew, setNewImageUrl);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
          {newImageUrl && (
            <div className="flex items-center gap-2">
              <img
                src={newImageUrl}
                alt="Prévia"
                className="w-10 h-8 object-cover border border-[#CBE2DE]"
              />
              <button
                type="button"
                onClick={() => setNewImageUrl('')}
                className="text-xs text-[#436157] hover:underline cursor-pointer"
              >
                Remover
              </button>
            </div>
          )}
          <button
            type="submit"
            disabled={publishing}
            className="ml-auto px-5 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {publishing ? 'Publicando...' : 'Publicar notícia'}
          </button>
        </div>
      </form>

      {/* 2. Quick search & plain-Portuguese command bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#436157] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Localizar por título ou código (ex.: 12)"
            className="w-full bg-white border border-[#CBE2DE] pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <form onSubmit={(e) => void handleQuickCommand(e)} className="flex gap-2">
          <input
            type="text"
            value={quickCmd}
            onChange={(e) => setQuickCmd(e.target.value)}
            placeholder="Ex.: mova 12 para a 4ª posição"
            className="flex-1 bg-white border border-[#CBE2DE] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="px-3.5 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Executar
          </button>
        </form>
      </div>

      {/* Confirmation prompt when multiple matches or destructive command */}
      {pendingConfirm && (
        <div className="bg-[#FFFBEB] border border-[#F59E0B] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-[#78350F]">{pendingConfirm.message}</p>
            <button
              type="button"
              onClick={() => setPendingConfirm(null)}
              aria-label="Cancelar"
              className="text-[#78350F] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(pendingConfirm.candidates || []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void pendingConfirm.onConfirm(c)}
                className="px-3 py-1.5 bg-white border border-[#F59E0B] text-xs font-semibold text-[#10241D] hover:bg-[#FEF3C7] cursor-pointer"
              >
                {pendingConfirm.actionLabel}: Cód. {c.postCode ?? c.id} — {c.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Ordered list with permanent code & position controls */}
      <div className="bg-white border border-[#CBE2DE] divide-y divide-[#CBE2DE]">
        {filtered.length === 0 ? (
          <p className="p-4 text-sm text-[#436157]">Nenhuma publicação encontrada.</p>
        ) : (
          filtered.map((a, idx) => {
            const code = a.postCode ?? a.id;
            const livePos = a.sortOrder || idx + 1;
            const isEditing = editingId === a.id;

            return (
              <div key={a.id} className="p-3.5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="text-center shrink-0 w-12">
                      <span className="block text-sm font-bold text-[#0284C7] tabular-nums">
                        {livePos}ª
                      </span>
                      <span className="block text-[11px] text-[#64748B] tabular-nums">
                        Cód. {a.postCode ?? '—'}
                      </span>
                    </div>
                    {a.imageUrl && (
                      <img
                        src={a.imageUrl}
                        alt={a.title}
                        className="w-14 h-11 object-cover border border-[#CBE2DE] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-[#10241D] leading-snug">{a.title}</p>
                      <p className="text-xs text-[#436157] mt-0.5 tabular-nums">
                        {a.status === 'draft' ? 'Arquivada' : 'Publicada'} · {a.publishedAt}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title="Subir uma posição"
                      aria-label={`Subir publicação ${code}`}
                      disabled={livePos <= 1}
                      onClick={async () => {
                        await moveArticlePosition(code, { delta: -1 });
                        await onRefresh();
                        onFeedback(`Publicação Cód. ${code} subiu uma posição.`);
                      }}
                      className="p-1.5 border border-[#CBE2DE] hover:border-[#0284C7] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Descer uma posição"
                      aria-label={`Descer publicação ${code}`}
                      onClick={async () => {
                        await moveArticlePosition(code, { delta: 1 });
                        await onRefresh();
                        onFeedback(`Publicação Cód. ${code} desceu uma posição.`);
                      }}
                      className="p-1.5 border border-[#CBE2DE] hover:border-[#0284C7] cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, articles.length)}
                      value={posInputs[a.id] ?? ''}
                      onChange={(e) =>
                        setPosInputs((prev) => ({ ...prev, [a.id]: e.target.value }))
                      }
                      placeholder="Pos."
                      aria-label={`Nova posição para publicação ${code}`}
                      className="w-14 border border-[#CBE2DE] px-2 py-1 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const target = Number(posInputs[a.id]);
                        if (!Number.isFinite(target) || target < 1) return;
                        await moveArticlePosition(code, { position: target });
                        setPosInputs((prev) => ({ ...prev, [a.id]: '' }));
                        await onRefresh();
                        onFeedback(`Publicação Cód. ${code} movida para a ${target}ª posição.`);
                      }}
                      className="px-2 py-1.5 border border-[#CBE2DE] hover:border-[#0284C7] text-xs font-semibold cursor-pointer"
                    >
                      Ir
                    </button>
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(a))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CBE2DE] hover:border-[#0284C7] text-xs font-semibold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateArticleStatus(
                          code,
                          a.status === 'draft' ? 'published' : 'draft'
                        );
                        await onRefresh();
                        onFeedback(
                          a.status === 'draft'
                            ? `Notícia Cód. ${code} publicada novamente.`
                            : `Notícia Cód. ${code} arquivada.`
                        );
                      }}
                      className="px-2.5 py-1.5 border border-[#CBE2DE] text-xs font-semibold cursor-pointer"
                    >
                      {a.status === 'draft' ? 'Publicar' : 'Arquivar'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remover publicação ${code}`}
                      onClick={() =>
                        setPendingConfirm({
                          message: `Confirma remover definitivamente a publicação Cód. ${code} — "${a.title}"?`,
                          candidates: [a],
                          actionLabel: 'Remover',
                          onConfirm: async (targetArt) => {
                            await deleteArticle(targetArt.postCode ?? targetArt.id);
                            setPendingConfirm(null);
                            await onRefresh();
                            onFeedback(`Publicação Cód. ${code} removida.`);
                          },
                        })
                      }
                      className="p-1.5 border border-[#FED7AA] text-[#9A3412] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="bg-[#F7FBF9] border border-[#CBE2DE] p-3.5 space-y-2.5">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="bg-white border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-3"
                      />
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="bg-white border border-[#CBE2DE] px-3 py-2 text-sm tabular-nums"
                      />
                      <textarea
                        rows={4}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="bg-white border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-4"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0284C7] text-white text-xs font-semibold cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5" />
                        {uploadingEdit ? 'Enviando...' : 'Trocar foto'}
                        <input
                          type="file"
                          accept="image/*,.heic,.heif"
                          disabled={uploadingEdit}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file)
                              void handleUploadImage(file, setUploadingEdit, setEditImageUrl);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(a)}
                        className="ml-auto px-4 py-1.5 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                      >
                        Salvar alterações
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 border border-[#CBE2DE] text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 4. Sidebar Advertising Slots Management */}
      <div className="bg-white border border-[#CBE2DE] p-4 sm:p-5 space-y-4">
        <div>
          <h4 className="font-semibold text-[#10241D] text-base">
            Publicidade da página de Notícias
          </h4>
          <p className="text-xs text-[#436157] mt-0.5">
            Você cria cada anúncio e escolhe a posição em que ele aparece na lista. Não há espaços
            fixos pré-definidos.
          </p>
        </div>

        <form onSubmit={(e) => void handleAddAd(e)} className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <input
            type="text"
            required
            placeholder="Nome / título do anúncio"
            value={adTitle}
            onChange={(e) => setAdTitle(e.target.value)}
            className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-2"
          />
          <input
            type="number"
            min={1}
            max={200}
            required
            placeholder="Posição na lista (ex.: 3)"
            value={adPosition}
            onChange={(e) => setAdPosition(e.target.value)}
            className="border border-[#CBE2DE] px-3 py-2 text-sm tabular-nums"
          />
          <input
            type="url"
            placeholder="Link (opcional, https://...)"
            value={adLink}
            onChange={(e) => setAdLink(e.target.value)}
            className="border border-[#CBE2DE] px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Frase curta do anúncio (opcional)"
            value={adDesc}
            onChange={(e) => setAdDesc(e.target.value)}
            className="border border-[#CBE2DE] px-3 py-2 text-sm md:col-span-3"
          />
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1 px-3 py-2 bg-[#0284C7] text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
              <ImageIcon className="w-3.5 h-3.5" />
              {uploadingAd ? '...' : adImageUrl ? 'Trocar' : 'Imagem'}
              <input
                type="file"
                accept="image/*,.heic,.heif"
                disabled={uploadingAd}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadImage(file, setUploadingAd, setAdImageUrl);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 bg-[#15803D] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Salvar
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#CBE2DE] border-t border-[#CBE2DE]">
          {muralAds.length === 0 ? (
            <p className="pt-3 text-xs text-[#436157]">
              Nenhum anúncio criado ainda. Adicione acima o título e a posição desejada para
              exibir na lateral de Notícias.
            </p>
          ) : (
            muralAds.map((ad) => (
              <div
                key={ad.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-bold text-[#0284C7] tabular-nums shrink-0">
                    Posição {ad.afterPosition}
                  </span>
                  {ad.imageUrl && (
                    <img
                      src={ad.imageUrl}
                      alt={ad.title}
                      className="w-12 h-9 object-cover border border-[#CBE2DE] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10241D] truncate">{ad.title}</p>
                    {ad.description && (
                      <p className="text-xs text-[#436157] truncate">{ad.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateMuralAd(ad.id, { active: !ad.active });
                      await onRefresh();
                      onFeedback(ad.active ? 'Anúncio pausado.' : 'Anúncio ativado.');
                    }}
                    className="px-2.5 py-1 border border-[#CBE2DE] text-xs font-semibold cursor-pointer"
                  >
                    {ad.active ? 'Pausar' : 'Ativar'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover anúncio ${ad.title}`}
                    onClick={async () => {
                      await deleteMuralAd(ad.id);
                      await onRefresh();
                      onFeedback('Anúncio removido.');
                    }}
                    className="p-1.5 border border-[#FED7AA] text-[#9A3412] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
