import { useCallback, useRef, useState } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../Toast";

const SAMPLE_HINT = `支持两种方式：
1）粘贴或上传订单截图 → 调用公司配置的视觉大模型识别
2）粘贴订单详情文字 → 本地规则解析
识别后可新建供应商/物料、创建采购单；可勾选「货已到，立即入库」。
识图需在「公司设置 → AI」配置支持视觉的模型（如百炼 qwen-vl-plus）。`;

export default function TaobaoImportPanel({ onSuccess }) {
  const api = useApi();
  const toast = useToast();
  const fileRef = useRef(null);
  const [text, setText] = useState("");
  const [imagePreview, setImagePreview] = useState(null); // data URL
  const [imagePayload, setImagePayload] = useState(null); // { base64, mime }
  const [preview, setPreview] = useState(null);
  const [form, setForm] = useState(null);
  const [receiveNow, setReceiveNow] = useState(false);
  const [createVendor, setCreateVendor] = useState(true);
  const [createProduct, setCreateProduct] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const applyPreview = (data) => {
    setPreview(data);
    setForm({
      shop_name: data.parsed?.shop_name || "",
      product_title: data.parsed?.product_title || "",
      spec: data.parsed?.spec || "",
      quantity: data.parsed?.quantity ?? 1,
      unit_price: data.parsed?.unit_price ?? "",
      shipping_cost: data.parsed?.shipping_cost ?? 0,
      order_number: data.parsed?.order_number || "",
      channel: data.parsed?.channel || "taobao",
      order_date: toDateInputValue(data.parsed?.order_date),
      expected_date: toDateInputValue(data.parsed?.expected_date),
    });
    setCreateVendor(data.will_create_vendor !== false);
    setCreateProduct(data.will_create_product !== false);
    if (data.synthetic_text) {
      setText(data.synthetic_text);
    }
    if (data.warnings?.length) {
      toast.info(data.warnings[0]);
    }
  };

  const loadImageFile = useCallback(
    (file) => {
      if (!file || !file.type.startsWith("image/")) {
        toast.error("请粘贴或选择图片文件");
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        toast.error("图片过大（上限 8MB）");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!m) {
          toast.error("无法读取图片");
          return;
        }
        setImagePreview(dataUrl);
        setImagePayload({ mime: m[1], base64: m[2] });
        setPreview(null);
        setForm(null);
        setResult(null);
      };
      reader.readAsDataURL(file);
    },
    [toast],
  );

  const onPaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) loadImageFile(file);
        return;
      }
    }
  };

  const runVision = async () => {
    if (!imagePayload?.base64) {
      toast.error("请先粘贴或上传订单截图");
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const data = await api.post("/api/v1/purchase-orders/marketplace-import/vision-preview", {
        image_base64: imagePayload.base64,
        mime_type: imagePayload.mime || "image/png",
      });
      applyPreview(data);
      toast.success("截图识别完成，请核对字段");
    } catch (e) {
      toast.error(e?.message || "识图失败");
      setPreview(null);
      setForm(null);
    } finally {
      setBusy(false);
    }
  };

  const runPreview = async () => {
    if (!text.trim() || text.trim().length < 10) {
      toast.error("请粘贴完整的淘宝订单详情，或先用截图识别");
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const data = await api.post("/api/v1/purchase-orders/marketplace-import/preview", {
        text,
      });
      applyPreview(data);
    } catch (e) {
      toast.error(e?.message || "识别失败");
      setPreview(null);
      setForm(null);
    } finally {
      setBusy(false);
    }
  };

  const runCommit = async () => {
    if (!form?.product_title) {
      toast.error("商品标题不能为空");
      return;
    }
    if (form.unit_price === "" || form.unit_price == null) {
      toast.error("请填写单价");
      return;
    }
    if (preview?.will_create_vendor && createVendor && !form.shop_name.trim()) {
      toast.error("新建供应商需要店铺名称");
      return;
    }
    const commitText =
      text.trim().length >= 10
        ? text
        : [
            form.shop_name,
            form.product_title,
            form.spec ? `颜色分类:${form.spec}` : "",
            `¥${form.unit_price}`,
            `×${form.quantity}`,
            `订单编号：${form.order_number || "unknown"}`,
          ]
            .filter(Boolean)
            .join("\n");

    setBusy(true);
    try {
      const data = await api.post("/api/v1/purchase-orders/marketplace-import/commit", {
        text: commitText,
        overrides: {
          ...form,
          quantity: Number(form.quantity),
          unit_price: Number(form.unit_price),
          shipping_cost: Number(form.shipping_cost || 0),
        },
        vendor_id: preview?.vendor?.id || null,
        product_id: preview?.product?.id || null,
        create_vendor: createVendor,
        create_product: createProduct,
        receive_now: receiveNow,
      });
      setResult(data);
      toast.success(
        data.received
          ? `已入库：${data.po_number}`
          : `已建采购单：${data.po_number}（已下单）`,
      );
      onSuccess?.(data);
    } catch (e) {
      toast.error(e?.message || "提交失败");
    } finally {
      setBusy(false);
    }
  };

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const clearAll = () => {
    setText("");
    setImagePreview(null);
    setImagePayload(null);
    setPreview(null);
    setForm(null);
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="space-y-6">
      <div
        className="bg-gray-900 border border-gray-800 rounded-xl p-6"
        onPaste={onPaste}
      >
        <h3 className="text-lg font-semibold text-white mb-1">淘宝 / 天猫订单一键录入</h3>
        <p className="text-gray-400 text-sm mb-4 whitespace-pre-line">{SAMPLE_HINT}</p>

        {/* Image drop / paste zone */}
        <div
          className="mb-4 border border-dashed border-gray-600 rounded-lg p-4 bg-gray-800/40"
          onDragOver={(e) => {
            e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) loadImageFile(f);
          }}
        >
          <div className="flex flex-col md:flex-row gap-4 items-start">
            <div className="flex-1">
              <p className="text-sm text-gray-300 mb-2">
                在此区域 <kbd className="px-1 bg-gray-700 rounded">Ctrl+V</kbd> 粘贴截图，或选择文件
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="block w-full text-sm text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) loadImageFile(f);
                }}
              />
              <button
                type="button"
                disabled={busy || !imagePayload}
                onClick={runVision}
                className="mt-3 px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-lg text-white text-sm font-medium"
              >
                {busy ? "大模型识别中…" : "用大模型识别截图"}
              </button>
            </div>
            {imagePreview && (
              <div className="w-full md:w-56 shrink-0">
                <img
                  src={imagePreview}
                  alt="订单截图预览"
                  className="w-full rounded-lg border border-gray-700 object-contain max-h-48 bg-black"
                />
              </div>
            )}
          </div>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={onPaste}
          rows={8}
          placeholder="也可粘贴订单详情文字…（粘贴图片时优先走识图）"
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white text-sm placeholder-gray-500 font-mono"
        />
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={runPreview}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg text-white text-sm font-medium"
          >
            {busy ? "识别中…" : "识别文字订单"}
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg text-gray-300 text-sm"
          >
            清空
          </button>
        </div>
      </div>

      {preview && form && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-4">
          <h4 className="text-white font-medium">
            核对并确认
            {preview.source === "vision" && (
              <span className="ml-2 text-xs font-normal text-violet-300">来源：大模型识图</span>
            )}
          </h4>

          {preview.warnings?.length > 0 && (
            <ul className="text-amber-400/90 text-sm list-disc pl-5 space-y-1">
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="店铺 / 供应商" value={form.shop_name} onChange={(v) => setField("shop_name", v)} />
            <Field label="淘宝订单号" value={form.order_number} onChange={(v) => setField("order_number", v)} />
            <Field
              label="商品标题"
              value={form.product_title}
              onChange={(v) => setField("product_title", v)}
              className="md:col-span-2"
            />
            <Field label="规格" value={form.spec} onChange={(v) => setField("spec", v)} className="md:col-span-2" />
            <Field label="数量" value={form.quantity} onChange={(v) => setField("quantity", v)} type="number" />
            <Field label="单价 (¥)" value={form.unit_price} onChange={(v) => setField("unit_price", v)} type="number" />
            <Field label="运费 (¥)" value={form.shipping_cost} onChange={(v) => setField("shipping_cost", v)} type="number" />
            <Field
              label="下单日期"
              value={form.order_date}
              onChange={(v) => setField("order_date", v)}
              type="date"
            />
            <Field
              label="预计到货"
              value={form.expected_date || ""}
              onChange={(v) => setField("expected_date", v)}
              type="date"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <MatchBox
              title="供应商"
              match={preview.vendor}
              willCreate={preview.will_create_vendor && createVendor}
              createChecked={createVendor}
              onCreateChange={setCreateVendor}
              createLabel="无匹配则新建供应商"
            />
            <MatchBox
              title="物料"
              match={preview.product}
              willCreate={preview.will_create_product && createProduct}
              createChecked={createProduct}
              onCreateChange={setCreateProduct}
              createLabel="无匹配则新建物料"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={receiveNow}
              onChange={(e) => setReceiveNow(e.target.checked)}
              className="rounded border-gray-600"
            />
            货已到，立即入库（收货并增加库存）
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={runCommit}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg text-white text-sm font-medium"
          >
            {busy ? "提交中…" : receiveNow ? "确认并入库" : "确认创建采购单"}
          </button>
        </div>
      )}

      {result && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-sm text-emerald-200 space-y-1">
          <div>
            采购单 <span className="font-semibold text-white">{result.po_number}</span>（{result.status}）
          </div>
          <div>
            供应商：{result.vendor_name}
            {result.created_vendor ? "（新建）" : ""}
          </div>
          <div>
            物料：{result.product_sku} {result.product_name}
            {result.created_product ? "（新建）" : ""}
          </div>
          {result.received && <div>库存已更新（已收货）</div>}
        </div>
      )}
    </div>
  );
}

function toDateInputValue(value) {
  if (!value) return "";
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function Field({ label, value, onChange, type = "text", className = "" }) {
  const isDate = type === "date";
  return (
    <label className={`block ${className}`}>
      <span className="text-xs text-gray-400 mb-1 block">{label}</span>
      <input
        type={type}
        value={isDate ? toDateInputValue(value) : value}
        onChange={(e) => onChange(e.target.value)}
        min={isDate ? "2000-01-01" : undefined}
        max={isDate ? "2099-12-31" : undefined}
        className={`w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm${
          isDate ? " [color-scheme:dark]" : ""
        }`}
      />
    </label>
  );
}

function MatchBox({ title, match, willCreate, createChecked, onCreateChange, createLabel }) {
  return (
    <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-3">
      <div className="text-gray-400 text-xs mb-1">{title}</div>
      {match ? (
        <div className="text-white">
          已匹配：{match.label}
          <span className="ml-2 text-xs text-gray-500">({match.score})</span>
        </div>
      ) : (
        <div className="text-amber-300">未匹配</div>
      )}
      {!match && (
        <label className="mt-2 flex items-center gap-2 text-gray-300 cursor-pointer">
          <input
            type="checkbox"
            checked={createChecked}
            onChange={(e) => onCreateChange(e.target.checked)}
          />
          {createLabel}
        </label>
      )}
      {willCreate && match == null && createChecked && (
        <div className="mt-1 text-xs text-emerald-400">提交时将新建</div>
      )}
    </div>
  );
}
