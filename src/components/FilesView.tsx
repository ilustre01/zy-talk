import React, { useState } from 'react';
import {
  Download,
  Eye,
  FileArchive,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { formatBytes } from '../shared/logic';
import type { PublicUser, StoredFile } from '../shared/types';

interface FilesViewProps {
  files: StoredFile[];
  stats: { totalFiles: number; usedBytes: number; quotaBytes: number; usagePercent: number };
  maxUploadMb: number;
  currentUser: PublicUser;
  usersById: Record<string, PublicUser>;
  onRefreshFiles: () => Promise<void>;
}

export const FilesView: React.FC<FilesViewProps> = ({
  files,
  stats,
  maxUploadMb,
  currentUser,
  usersById,
  onRefreshFiles,
}) => {
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<StoredFile | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadProgress(0);
    try {
      await api.uploadFileWithProgress(file, undefined, (pct) => setUploadProgress(pct));
      await onRefreshFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al subir archivo.');
    } finally {
      setUploadProgress(null);
      e.target.value = '';
    }
  };

  const handleDelete = async (fileId: string) => {
    await api.deleteFile(fileId);
    await onRefreshFiles();
  };

  const renderIcon = (mime: string) => {
    if (mime.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-[#22C55E]" />;
    if (mime.startsWith('video/')) return <Film className="w-5 h-5 text-emerald-300" />;
    if (mime.startsWith('audio/')) return <FileAudio className="w-5 h-5 text-sky-300" />;
    if (mime.includes('zip') || mime.includes('compressed'))
      return <FileArchive className="w-5 h-5 text-amber-300" />;
    return <FileText className="w-5 h-5 text-[#94A39B]" />;
  };

  return (
    <div className="flex-1 flex flex-col bg-[#070A09] overflow-hidden">
      <div className="px-6 py-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-white">Archivos en Servidor Local</h2>
          <p className="text-xs text-[#8B9A92] mt-0.5 font-mono-tabular">
            {stats.totalFiles} archivos · {formatBytes(stats.usedBytes)} usados de{' '}
            {formatBytes(stats.quotaBytes)} ({stats.usagePercent}%) · Límite {maxUploadMb} MB
          </p>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] text-xs font-semibold cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>Subir archivo local</span>
          <input type="file" onChange={handleUpload} className="hidden" />
        </label>
      </div>

      {uploadProgress !== null && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-[#0F1412] border border-[#22C55E]/30 space-y-1.5">
          <div className="flex justify-between text-xs text-white font-mono-tabular">
            <span>Transfiriendo al PC servidor...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#22C55E] transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="mx-6 mt-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-6">
        {files.length === 0 ? (
          <div className="text-center py-16 text-sm text-[#8B9A92]">
            No hay archivos almacenados todavía. Sube fotos, vídeos, PDF, ZIP o audio desde aquí o
            dentro de cualquier chat.
          </div>
        ) : (
          <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] text-[#8B9A92]">
                  <th className="py-3 px-4 font-medium">Archivo</th>
                  <th className="py-3 px-4 font-medium">Subido por</th>
                  <th className="py-3 px-4 font-medium text-right">Tamaño</th>
                  <th className="py-3 px-4 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {files.map((f) => {
                  const canDelete = f.uploaderId === currentUser.id || currentUser.role === 'admin';
                  return (
                    <tr key={f.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {renderIcon(f.mimeType)}
                          <div className="min-w-0">
                            <p className="text-white font-medium truncate max-w-xs">{f.originalName}</p>
                            <p className="text-[11px] text-[#8B9A92] font-mono-tabular">
                              {f.mimeType} · {new Date(f.createdAt).toLocaleString('es-ES')}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#94A39B]">
                        {usersById[f.uploaderId]?.displayName || 'Usuario'}
                      </td>
                      <td className="py-3 px-4 text-xs text-white font-mono-tabular text-right">
                        {formatBytes(f.sizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewFile(f)}
                            aria-label={`Vista previa de ${f.originalName}`}
                            className="p-2 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] text-white cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <a
                            href={`/api/files/${f.id}/download`}
                            download={f.originalName}
                            aria-label={`Descargar ${f.originalName}`}
                            className="p-2 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] text-[#22C55E]"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(f.id)}
                              aria-label={`Eliminar ${f.originalName}`}
                              className="p-2 rounded-lg bg-[#161D1A] hover:bg-red-950/60 text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewFile && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0F1412] border border-white/15 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white truncate">{previewFile.originalName}</h3>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="px-3 py-1.5 rounded-lg bg-[#161D1A] text-xs text-white cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <div className="rounded-xl bg-[#070A09] border border-white/10 p-4 flex items-center justify-center min-h-[260px]">
              {previewFile.mimeType.startsWith('image/') ? (
                <img
                  src={`/api/files/${previewFile.id}/download?inline=1`}
                  alt={previewFile.originalName}
                  className="max-h-96 object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                />
              ) : previewFile.mimeType.startsWith('video/') ? (
                <video
                  src={`/api/files/${previewFile.id}/download?inline=1`}
                  controls
                  className="max-h-96 w-full rounded-lg"
                />
              ) : previewFile.mimeType.startsWith('audio/') ? (
                <audio src={`/api/files/${previewFile.id}/download?inline=1`} controls className="w-full" />
              ) : previewFile.mimeType === 'application/pdf' ? (
                <iframe
                  title={previewFile.originalName}
                  src={`/api/files/${previewFile.id}/download?inline=1`}
                  className="w-full h-96 rounded-lg bg-white"
                />
              ) : (
                <div className="text-center space-y-3">
                  <FileText className="w-10 h-10 text-[#8B9A92] mx-auto" />
                  <p className="text-xs text-[#94A39B]">
                    Vista previa directa no disponible para {previewFile.mimeType}.
                  </p>
                  <a
                    href={`/api/files/${previewFile.id}/download`}
                    download={previewFile.originalName}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#22C55E] text-[#041208] text-xs font-semibold"
                  >
                    <Download className="w-4 h-4" />
                    Descargar archivo
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
