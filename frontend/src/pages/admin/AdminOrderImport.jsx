import { useState } from "react";
import { useI18n } from "../../hooks/useI18n";
import { API_URL } from "../../config/api";

export default function AdminOrderImport() {
  const { t } = useI18n();
  const [step, setStep] = useState("upload"); // upload, importing, complete
  const [file, setFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [createCustomers, setCreateCustomers] = useState(true);
  const [source, setSource] = useState("manual");

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleFile = (selectedFile) => {
    if (!selectedFile.name.endsWith(".csv")) {
      setError(t("orderImport.err.csvOnly"));
      return;
    }
    setFile(selectedFile);
    setError(null);
    setResult(null);
  };

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const downloadTemplate = async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/admin/orders/import/template`, {
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(t("orderImport.err.template"));
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "order_import_template.csv";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err.message || t("orderImport.err.template"));
    }
  };

  const handleImport = async () => {
    if (!file) {
      setError(t("orderImport.err.selectFile"));
      return;
    }

    setImporting(true);
    setError(null);
    setStep("importing");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const params = new URLSearchParams();
      params.set("create_customers", createCustomers.toString());
      params.set("source", source);

      const res = await fetch(
        `${API_URL}/api/v1/admin/orders/import?${params}`,
        {
          method: "POST",
          credentials: "include",
          body: formData,
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || t("orderImport.err.importFailed"));
      }

      setResult(data);
      setStep("complete");
    } catch (err) {
      setError(err.message || t("orderImport.err.importFailed"));
      setStep("upload");
    } finally {
      setImporting(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    setStep("upload");
    setCreateCustomers(true);
    setSource("manual");
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6" data-zh-skip>
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t("orderImport.title")}</h1>
          <p className="text-gray-400">
            {t("orderImport.subtitle")}
          </p>
        </div>

        {/* Template Download */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold mb-2">{t("orderImport.needTemplate")}</h2>
              <p className="text-gray-400 text-sm">
                {t("orderImport.templateHint")}
              </p>
            </div>
            <button
              onClick={downloadTemplate}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors"
            >
              {t("orderImport.downloadTemplate")}
            </button>
          </div>
        </div>

        {/* Upload Section */}
        {step === "upload" && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-xl font-semibold mb-4">{t("orderImport.uploadTitle")}</h2>

            {/* Order Source Selection */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                {t("orderImport.source")}
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
              >
                <option value="manual">{t("orderImport.source.manual")}</option>
                <option value="squarespace">{t("orderImport.source.squarespace")}</option>
                <option value="shopify">{t("orderImport.source.shopify")}</option>
                <option value="woocommerce">{t("orderImport.source.woocommerce")}</option>
                <option value="etsy">{t("orderImport.source.etsy")}</option>
                <option value="tiktok">{t("orderImport.source.tiktok")}</option>
              </select>
              <p className="text-xs text-gray-500 mt-2">
                {t("orderImport.sourceHint")}
              </p>
            </div>

            {/* Drag and Drop Area */}
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                dragActive
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-gray-700 hover:border-gray-600"
              }`}
            >
              {file ? (
                <div className="space-y-4">
                  <div className="text-green-400">
                    <svg
                      className="w-16 h-16 mx-auto mb-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <p className="text-lg font-medium">{file.name}</p>
                    <p className="text-sm text-gray-400 mt-2">
                      {(file.size / 1024).toFixed(2)} KB
                    </p>
                  </div>
                  <button
                    onClick={() => setFile(null)}
                    className="text-gray-400 hover:text-white text-sm"
                  >
                    {t("orderImport.removeFile")}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <svg
                    className="w-16 h-16 mx-auto text-gray-500"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                  <div>
                    <p className="text-lg font-medium mb-2">
                      {t("orderImport.dragDrop")}
                    </p>
                    <p className="text-gray-400 text-sm">{t("orderImport.or")}</p>
                  </div>
                  <label className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium cursor-pointer transition-colors">
                    {t("orderImport.browse")}
                    <input
                      type="file"
                      accept=".csv"
                      onChange={handleFileInput}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Options */}
            {file && (
              <div className="mt-6 space-y-4">
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createCustomers}
                    onChange={(e) => setCreateCustomers(e.target.checked)}
                    className="w-5 h-5 rounded border-gray-600 bg-gray-800 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-gray-300">
                    {t("orderImport.createCustomers")}
                  </span>
                </label>

                <button
                  onClick={handleImport}
                  disabled={!file || importing}
                  className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-medium transition-colors"
                >
                  {importing ? t("orderImport.importingBtn") : t("orderImport.importBtn")}
                </button>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="mt-4 bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400">
                {error}
              </div>
            )}
          </div>
        )}

        {/* Importing */}
        {step === "importing" && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-12 text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500 mx-auto mb-4"></div>
            <p className="text-xl font-medium">{t("orderImport.importing")}</p>
            <p className="text-gray-400 mt-2">{t("orderImport.pleaseWait")}</p>
          </div>
        )}

        {/* Results */}
        {step === "complete" && result && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold">{t("orderImport.complete")}</h2>
              <button
                onClick={handleReset}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm"
              >
                {t("orderImport.another")}
              </button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-gray-800 rounded-lg p-4">
                <p className="text-gray-400 text-sm mb-1">{t("orderImport.totalRows")}</p>
                <p className="text-2xl font-bold text-white">{result.total_rows}</p>
              </div>
              <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
                <p className="text-green-400 text-sm mb-1">{t("orderImport.created")}</p>
                <p className="text-2xl font-bold text-green-400">{result.created}</p>
              </div>
              <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4">
                <p className="text-yellow-400 text-sm mb-1">{t("orderImport.skipped")}</p>
                <p className="text-2xl font-bold text-yellow-400">{result.skipped}</p>
              </div>
            </div>

            {/* Errors */}
            {result.errors && result.errors.length > 0 && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                <h3 className="text-red-400 font-semibold mb-3">
                  {t("orderImport.errors", { count: result.errors.length })}
                </h3>
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {result.errors.map((err, idx) => (
                    <div
                      key={idx}
                      className="bg-gray-800 rounded p-3 text-sm text-gray-300"
                    >
                      <div className="font-medium text-red-400">
                        {err.order_id
                          ? t("orderImport.orderError", { id: err.order_id })
                          : t("orderImport.rowError", { row: err.row })}
                        {err.error}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Success Message */}
            {result.errors.length === 0 && (
              <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4 text-green-400">
                <p className="font-medium">{t("orderImport.success")}</p>
                <p className="text-sm mt-2 text-gray-300">
                  {t("orderImport.successHint")}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Instructions */}
        <div className="mt-6 bg-gray-900 border border-gray-800 rounded-xl p-6">
          <h2 className="text-xl font-semibold mb-4">{t("orderImport.formatTitle")}</h2>
          <div className="space-y-3 text-gray-300 text-sm">
            <div>
              <p className="font-medium text-white mb-1">{t("orderImport.requiredCols")}</p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li>{t("orderImport.col.orderId")}</li>
                <li>{t("orderImport.col.email")}</li>
                <li>{t("orderImport.col.sku")}</li>
                <li>{t("orderImport.col.qty")}</li>
              </ul>
            </div>
            <div>
              <p className="font-medium text-white mb-1">{t("orderImport.optionalCols")}</p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li>{t("orderImport.col.name")}</li>
                <li>{t("orderImport.col.unitPrice")}</li>
                <li>{t("orderImport.col.shipping")}</li>
                <li>{t("orderImport.col.tax")}</li>
                <li>{t("orderImport.col.address")}</li>
                <li>{t("orderImport.col.notes")}</li>
              </ul>
            </div>
            <div className="mt-4 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
              <p className="text-blue-400 text-xs">
                {t("orderImport.tip")}
              </p>
            </div>
            <div className="mt-2 p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
              <p className="text-green-400 text-xs">
                {t("orderImport.note")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

