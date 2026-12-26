import { History, RotateCcw, ShieldCheck, Wrench } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { buildApiHeaders } from '../services/portalService';
import type { AuditLogRecord } from '../types/portal';

interface SettingRevisionItem {
  id: number;
  settingKey: string;
  summary: string;
  actorEmail: string;
  createdAt: string;
}

interface AdminSupportHistoryTabProps {
  canViewAudit: boolean;
  onRestoredSetting: () => Promise<void>;
  onFeedback: (msg: string) => void;
}

const ACTION_LABELS: Record<string, string> = {
  provider_support_access: 'Acesso técnico de suporte',
  save_visual_builder: 'Alteração visual publicada',
  save_visual_draft: 'Rascunho visual salvo',
  publish_visual_draft: 'Rascunho visual publicado',
  discard_visual_draft: 'Rascunho visual descartado',
  save_site_appearance: 'Aparência e contrastes ajustados',
  rollback_setting: 'Versão anterior restaurada',
  publish_article: 'Notícia publicada',
  create_article_draft: 'Rascunho de notícia salvo',
  delete_article: 'Notícia removida',
  create_work: 'Obra cadastrada',
  update_work: 'Obra atualizada',
  update_citizen_request: 'Protocolo atendido',
  reply_contact_message: 'Contato respondido',
  media_upload: 'Arquivo enviado',
  media_soft_delete: 'Arquivo enviado à lixeira',
  media_restore: 'Arquivo restaurado',
  local_login: 'Acesso ao painel',
  change_password: 'Senha alterada',
};

export function AdminSupportHistoryTab({
  canViewAudit,
  onRestoredSetting,
  onFeedback,
}: AdminSupportHistoryTabProps) {
  const [revisions, setRevisions] = useState<SettingRevisionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [onlyTechnical, setOnlyTechnical] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmRestoreId, setConfirmRestoreId] = useState<number | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [revRes, auditRes] = await Promise.all([
        fetch('/api/site-settings/history', {
          credentials: 'include',
          headers: buildApiHeaders(),
        }),
        canViewAudit
          ? fetch(`/api/client/audit?onlyTechnical=${onlyTechnical ? 'true' : 'false'}`, {
              credentials: 'include',
              headers: buildApiHeaders(),
            })
          : Promise.resolve(null),
      ]);

      if (revRes.ok) {
        const revData = (await revRes.json()) as { revisions?: SettingRevisionItem[] };
        setRevisions(revData.revisions || []);
      }

      if (auditRes && auditRes.ok) {
        const auditData = (await auditRes.json()) as { logs?: AuditLogRecord[] };
        setAuditLogs(auditData.logs || []);
      }
    } catch {
      onFeedback('Não foi possível carregar o histórico agora.');
    } finally {
      setLoading(false);
    }
  }, [canViewAudit, onlyTechnical, onFeedback]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleRestore = async (id: number) => {
    setRestoringId(id);
    try {
      const res = await fetch(`/api/site-settings/rollback/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers: buildApiHeaders(),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível restaurar esta versão.');
      }
      setConfirmRestoreId(null);
      await onRestoredSetting();
      await loadHistory();
      onFeedback('Versão anterior restaurada no site com sucesso!');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Erro ao restaurar versão.');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-6 text-sm">
      {/* Saved Site Versions (One-Click Rollback) */}
      <div className="bg-white border border-[#CBE2DE] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBE2DE] pb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#0284C7]" />
            <div>
              <h3 className="text-base font-semibold text-[#10241D]">
                Versões salvas do site (Voltar atrás)
              </h3>
              <p className="text-xs text-[#436157]">
                Cada publicação cria um ponto de restauração automático. Se algo não ficou bom,
                volte com 1 clique.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-[#436157]">Carregando versões...</p>
        ) : revisions.length === 0 ? (
          <p className="text-sm text-[#436157]">
            Nenhuma versão publicada registrada ainda neste site.
          </p>
        ) : (
          <div className="divide-y divide-[#CBE2DE]">
            {revisions.map((rev) => (
              <div
                key={rev.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD]">
                      {rev.settingKey === 'site_appearance' ? 'Aparência' : 'Visual da página'}
                    </span>
                    <span className="font-semibold text-[#10241D]">
                      {rev.summary || `Versão #${rev.id}`}
                    </span>
                  </div>
                  <p className="text-xs text-[#436157] mt-1">
                    Por {rev.actorEmail} ·{' '}
                    {new Date(rev.createdAt).toLocaleString('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>

                {confirmRestoreId === rev.id ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={restoringId === rev.id}
                      onClick={() => void handleRestore(rev.id)}
                      className="px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold cursor-pointer"
                    >
                      {restoringId === rev.id ? 'Restaurando...' : 'Confirmar restauração'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreId(null)}
                      className="px-3 py-1.5 border border-[#CBE2DE] text-xs text-[#436157] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRestoreId(rev.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#CBE2DE] hover:border-[#0284C7] text-[#10241D] text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Voltar para esta versão</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Transparent Support & Activity Audit Log (Read-Only for Clients) */}
      {canViewAudit && (
        <div className="bg-white border border-[#CBE2DE] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#CBE2DE] pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#15803D]" />
              <div>
                <h3 className="text-base font-semibold text-[#10241D]">
                  Histórico transparente do suporte e alterações
                </h3>
                <p className="text-xs text-[#436157]">
                  Registro somente leitura de quem acessou ou alterou este site, quando e por qual
                  motivo.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setOnlyTechnical(false)}
                className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  !onlyTechnical
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-white text-[#436157] border-[#CBE2DE]'
                }`}
              >
                Tudo neste site
              </button>
              <button
                type="button"
                onClick={() => setOnlyTechnical(true)}
                className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                  onlyTechnical
                    ? 'bg-[#0C4A6E] text-white border-[#0C4A6E]'
                    : 'bg-white text-[#436157] border-[#CBE2DE]'
                }`}
              >
                Somente suporte técnico
              </button>
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-sm text-[#436157]">
              {onlyTechnical
                ? 'Nenhum acesso ou alteração do suporte técnico registrado neste site.'
                : 'Nenhuma atividade registrada ainda.'}
            </p>
          ) : (
            <div className="divide-y divide-[#CBE2DE]">
              {auditLogs.map((log) => {
                const isSupport = log.actorType === 'provider_technical';
                return (
                  <div key={log.id} className="py-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isSupport && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0C4A6E] text-[#7DD3FC] text-[11px] font-semibold">
                            <Wrench className="w-3 h-3" />
                            Suporte técnico
                          </span>
                        )}
                        <span className="font-semibold text-[#10241D]">
                          {ACTION_LABELS[log.action] || log.action}
                        </span>
                      </div>
                      <span className="text-xs text-[#436157]">
                        {new Date(log.createdAt).toLocaleString('pt-BR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-[#436157]">
                      <strong>Responsável:</strong> {log.actorEmail}
                      {log.details ? ` · ${log.details}` : ''}
                    </p>
                    {log.reason && (
                      <p className="text-xs text-[#0369A1] bg-[#F0F9FF] border border-[#BAE6FD] px-2.5 py-1 inline-block">
                        <strong>Motivo informado:</strong> {log.reason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
