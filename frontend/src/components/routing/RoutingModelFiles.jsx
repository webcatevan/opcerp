/**
 * RoutingModelFiles — upload / download CAD modeling files for a routing.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  File,
  Download,
  Trash2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import api from "../../api/axios";
import { API_URL } from "../../config/api";
import { useI18n } from "../../hooks/useI18n";

const ACCEPT =
  ".stl,.3mf,.obj,.step,.stp,.iges,.igs,.fbx,.dae,.glb,.gltf,.f3d,.zip,.7z,.rar,.pdf";

const formatFileSize = (bytes) => {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (dateString) => {
  if (!dateString) return "";
  return new Date(dateString).toLocaleString("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatErrorDetail = (detail, fallback) => {
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (typeof d === "string" ? d : d?.msg || JSON.stringify(d)))
      .join("; ");
  }
  if (typeof detail === "object" && detail.msg) return detail.msg;
  try {
    return JSON.stringify(detail);
  } catch {
    return fallback;
  }
};

export default function RoutingModelFiles({ routingId }) {
  const { t, locale } = useI18n();
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);

  const formatDateLocalized = (dateString) => {
    if (!dateString) return "";
    try {
      return new Date(dateString).toLocaleString(locale || undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return formatDate(dateString);
    }
  };

  const loadFiles = useCallback(async () => {
    if (!routingId) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get(`/routings/${routingId}/model-files`);
      setFiles(response.data || []);
    } catch (err) {
      console.error("Failed to load model files:", err);
      setError(
        formatErrorDetail(
          err.response?.data?.detail,
          t("manufacturing.routing.modelFiles.loadFailed"),
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [routingId, t]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleUpload = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    if (!routingId) {
      setError(t("manufacturing.routing.modelFiles.saveFirst"));
      return;
    }

    setIsUploading(true);
    setError(null);

    const failures = [];
    for (const file of Array.from(fileList)) {
      const formData = new FormData();
      formData.append("file", file);
      try {
        // Do NOT set Content-Type manually — browser must add the multipart boundary.
        await api.post(`/routings/${routingId}/model-files`, formData);
      } catch (err) {
        console.error(`Failed to upload ${file.name}:`, err);
        failures.push(
          `${file.name}: ${formatErrorDetail(
            err.response?.data?.detail,
            err.message || t("manufacturing.routing.modelFiles.uploadFailedOne")
          )}`
        );
      }
    }

    if (failures.length > 0) {
      setError(
        t("manufacturing.routing.modelFiles.uploadFailed", {
          detail: failures.join("; "),
        }),
      );
    }
    await loadFiles();
    setIsUploading(false);
  };

  const handleDelete = async (fileId) => {
    if (!confirm(t("manufacturing.routing.modelFiles.confirmDelete"))) return;
    try {
      await api.delete(`/routings/${routingId}/model-files/${fileId}`);
      await loadFiles();
    } catch (err) {
      console.error("Failed to delete model file:", err);
      setError(
        formatErrorDetail(
          err.response?.data?.detail,
          t("manufacturing.routing.modelFiles.deleteFailed"),
        )
      );
    }
  };

  const handleDownload = async (doc) => {
    try {
      const res = await fetch(
        `${API_URL}/api/v1/routings/${routingId}/model-files/${doc.id}/download`,
        { credentials: "include" }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.original_file_name || doc.file_name || "model";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to download model file:", err);
      setError(t("manufacturing.routing.modelFiles.downloadFailed"));
    }
  };

  if (!routingId) {
    return (
      <div className="mb-6 p-4 border border-dashed border-gray-600 rounded-md text-sm text-gray-400">
        {t("manufacturing.routing.modelFiles.saveFirst")}
      </div>
    );
  }

  return (
    <div className="mb-6 bg-gray-800/60 rounded-lg border border-gray-700">
      <div className="px-4 py-3 border-b border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-semibold text-white">
            {t("manufacturing.routing.modelFiles.title")}
          </h3>
          {files.length > 0 && (
            <span className="text-xs bg-gray-700 px-2 py-0.5 rounded-full text-gray-300">
              {files.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded text-sm font-medium text-white"
        >
          {isUploading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          {t("manufacturing.routing.modelFiles.upload")}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            handleUpload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <div
        role="button"
        tabIndex={0}
        className={`m-4 border-2 border-dashed rounded-md p-6 text-center transition-colors cursor-pointer ${
          isDragging
            ? "border-blue-500 bg-blue-500/10"
            : "border-gray-600 hover:border-gray-500"
        }`}
        onClick={() => {
          if (!isUploading) fileInputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!isUploading) fileInputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
          handleUpload(e.dataTransfer?.files);
        }}
      >
        <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
        <p className="text-sm text-gray-300">
          {t("manufacturing.routing.modelFiles.dropHint")}
        </p>
        <p className="text-xs text-gray-500 mt-1">
          {t("manufacturing.routing.modelFiles.formatHint")}
        </p>
      </div>

      {error && (
        <div className="mx-4 mb-3 flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="px-4 pb-4">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-gray-400 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t("manufacturing.routing.modelFiles.loading")}
          </div>
        ) : files.length === 0 ? (
          <p className="text-sm text-gray-500 py-2">
            {t("manufacturing.routing.modelFiles.empty")}
          </p>
        ) : (
          <ul className="space-y-2">
            {files.map((doc) => (
              <li
                key={doc.id}
                className="flex items-center gap-3 p-3 bg-gray-900/50 border border-gray-700 rounded-md"
              >
                <File className="w-5 h-5 text-gray-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-white truncate">
                    {doc.original_file_name || doc.file_name}
                  </div>
                  <div className="text-xs text-gray-500">
                    {doc.file_format?.toUpperCase() || "FILE"} ·{" "}
                    {formatFileSize(doc.file_size)}
                    {doc.uploaded_at
                      ? ` · ${formatDateLocalized(doc.uploaded_at)}`
                      : ""}
                    {doc.uploaded_by ? ` · ${doc.uploaded_by}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownload(doc)}
                  className="p-2 text-gray-300 hover:text-white hover:bg-gray-700 rounded"
                  title={t("manufacturing.routing.modelFiles.download")}
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(doc.id)}
                  className="p-2 text-gray-300 hover:text-red-400 hover:bg-gray-700 rounded"
                  title={t("manufacturing.routing.modelFiles.delete")}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
