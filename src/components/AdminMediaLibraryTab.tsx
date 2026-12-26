import {
  Check,
  Copy,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { prepareMediaOrDocumentForUpload } from '../lib/imageCompressor';
import {
  listMediaFilesApi,
  restoreMediaFileApi,
  softDeleteMediaFileApi,
  uploadMediaFileApi,
} from '../services/portalService';
import type { MediaFileRecord } from '../types/portal';

interface AdminMediaLibraryTabProps {
  onFeedback: (msg: string) => void;
}

export function AdminMediaLibraryTab({ onFeedback }: AdminMediaLibraryTabProps) {
  const [files, setFiles] = useState<MediaFileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listMediaFilesApi(true);
      setFiles(list);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao carregar arquivos.');
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const prepared = await prepareMediaOrDocumentForUpload(file);
      await uploadMediaFileApi({
        dataUrl: prepared.dataUrl,
        filename: prepared.filename,
      });
      await loadFiles();
      onFeedback(
        prepared.kind === 'document'
          ? 'Documento PDF enviado para a biblioteca!'
          : prepared.wasCompressed
          ? 'Foto otimizada automaticamente e salva na biblioteca!'
          : 'Foto salva na biblioteca!'
      );
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Não foi possível enviar o arquivo.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCopyUrl = (item: MediaFileRecord) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(item.url);
    }
    setCopiedId(item.id);
    onFeedback('Endereço do arquivo copiado!');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSoftDelete = async (item: MediaFileRecord) => {
    try {
      await softDeleteMediaFileApi(item.id);
      await loadFiles();
      onFeedback(`"${item.originalName}" movido para a lixeira. Você pode restaurar quando quiser.`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao mover para a lixeira.');
    }
  };

  const handleRestore = async (item: MediaFileRecord) => {
    try {
      await restoreMediaFileApi(item.id);
      await loadFiles();
      onFeedback(`"${item.originalName}" restaurado com sucesso!`);
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao restaurar arquivo.');
    }
  };

  const activeFiles = files.filter((f) => !f.deletedAt);
  const trashedFiles = files.filter((f) => Boolean(f.deletedAt));
  const displayed = showTrash ? trashedFiles : activeFiles;

  return (
    <div className="space-y-5 text-sm">
      <div className="bg-[#F0F9FF] border border-[#BAE6FD] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-display font-semibold text-[#10241D]">
            Biblioteca de Fotos e Documentos (PDF)
          </h3>
          <p className="text-xs text-[#436157] mt-1">
            Todos os arquivos ficam guardados no seu próprio servidor. Fotos de celular (inclusive
            iPhone HEIC) são comprimidas automaticamente.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer shrink-0">
          <Upload className="w-4 h-4" />
          <span>{uploading ? 'Processando e enviando...' : 'Enviar Foto ou PDF'}</span>
          <input
            type="file"
            accept="image/*,.heic,.heif,application/pdf,.pdf"
            disabled={uploading}
            onChange={(e) => void handleUpload(e)}
            className="hidden"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTrash(false)}
            className={`px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
              !showTrash
                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                : 'bg-white text-[#436157] border-[#CBE2DE]'
            }`}
          >
            Arquivos ativos ({activeFiles.length})
          </button>
          <button
            type="button"
            onClick={() => setShowTrash(true)}
            className={`px-3.5 py-2 text-xs font-semibold border cursor-pointer ${
              showTrash
                ? 'bg-[#9A3412] text-white border-[#9A3412]'
                : 'bg-white text-[#436157] border-[#CBE2DE]'
            }`}
          >
            Lixeira ({trashedFiles.length})
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-[#436157] py-6">Carregando biblioteca...</p>
      ) : displayed.length === 0 ? (
        <div className="border border-[#CBE2DE] bg-[#F7FBF9] p-8 text-center space-y-2">
          <FolderOpen className="w-8 h-8 text-[#0284C7] mx-auto" />
          <p className="font-semibold text-[#10241D]">
            {showTrash ? 'A lixeira está vazia.' : 'Nenhum arquivo enviado ainda.'}
          </p>
          <p className="text-xs text-[#436157]">
            {showTrash
              ? 'Arquivos removidos ficam guardados aqui com segurança para restauração.'
              : 'Clique em "Enviar Foto ou PDF" acima para adicionar imagens ou documentos.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayed.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#CBE2DE] flex flex-col overflow-hidden"
            >
              <div className="aspect-[16/10] bg-[#F7FBF9] border-b border-[#CBE2DE] flex items-center justify-center overflow-hidden">
                {item.kind === 'image' ? (
                  <img
                    src={item.url}
                    alt={item.originalName}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-[#0284C7]">
                    <FileText className="w-10 h-10" />
                    <span className="text-xs font-semibold uppercase">Documento PDF</span>
                  </div>
                )}
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#0284C7] font-semibold">
                    {item.kind === 'image' ? (
                      <ImageIcon className="w-3.5 h-3.5" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>{Math.max(1, Math.round(item.sizeBytes / 1024))} KB</span>
                    <span className="text-[#436157] font-normal">
                      · {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                  <p
                    className="font-semibold text-[#10241D] text-sm mt-1 truncate"
                    title={item.originalName}
                  >
                    {item.originalName}
                  </p>
                  <p className="text-xs text-[#436157] truncate">Por {item.uploadedBy}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#CBE2DE]">
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F0F9FF] border border-[#BAE6FD] text-[#0284C7] text-xs font-semibold cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === item.id ? 'Copiado' : 'Copiar link'}</span>
                  </button>

                  {item.deletedAt ? (
                    <button
                      type="button"
                      onClick={() => void handleRestore(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restaurar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSoftDelete(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-[#FED7AA] text-[#9A3412] text-xs font-semibold cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Lixeira</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
