"use client";
import { useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Loader2, X } from "lucide-react";
import { validateImageRef } from "@/lib/admin/images";

/**
 * Campo de imagens do painel: enviar fotos do computador/celular, colar um link, reordenar e remover.
 * O valor vai num <input type="hidden"> (uma imagem por linha), no mesmo formato que as Server Actions já aceitam.
 * Antes de enviar, a foto é reduzida no navegador (lado maior até `maxSize` px, WEBP): fotos de celular de 5–10 MB viram ~200–500 KB.
 */
async function shrink(file: File, maxSize: number): Promise<{ blob: Blob; name: string; width?: number; height?: number }> {
  if (file.type === "image/gif" || !file.type.startsWith("image/")) return { blob: file, name: file.name };
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    // Navegadores sem WEBP no canvas devolvem PNG; se ficar maior que o original, manda o original.
    if (!blob || (blob.size >= file.size && scale === 1)) return { blob: file, name: file.name, width, height };
    return { blob, name: file.name.replace(/\.[^.]+$/, "") + ".webp", width, height };
  } catch {
    return { blob: file, name: file.name };
  }
}

export async function upload(file: File, maxSize: number): Promise<string> {
  const { blob, name, width, height } = await shrink(file, maxSize);
  const body = new FormData();
  body.append("file", blob, name);
  if (width) body.append("width", String(width));
  if (height) body.append("height", String(height));
  const res = await fetch("/api/admin/upload", { method: "POST", body });
  const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
  if (!res.ok || !data.url) throw new Error(data.message ?? "Não foi possível enviar a imagem.");
  return data.url;
}

export function ImageUploader({
  name,
  label,
  defaultValue = [],
  multiple = false,
  max = 10,
  maxSize = 1600,
  hint,
  error,
  previewClass = "h-24 w-24 object-contain",
}: {
  name: string;
  label: string;
  defaultValue?: string[];
  multiple?: boolean;
  max?: number;
  /** Lado maior, em pixels, após a redução no navegador (banners: maior). */
  maxSize?: number;
  hint?: string;
  error?: string;
  previewClass?: string;
}) {
  const [images, setImages] = useState<string[]>(defaultValue.filter(Boolean));
  const [busy, setBusy] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const limit = multiple ? max : 1;
  const full = images.length >= limit;

  const add = (urls: string[]) => setImages((prev) => (multiple ? [...prev, ...urls.filter((u) => !prev.includes(u))].slice(0, limit) : urls.slice(-1)));

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setProblem(null);
    const files = Array.from(list).slice(0, multiple ? Math.max(1, limit - images.length) : 1);
    setBusy(files.length);
    const done: string[] = [];
    const failures: string[] = [];
    for (const file of files) {
      try {
        done.push(await upload(file, maxSize));
      } catch (e) {
        failures.push(`${file.name}: ${(e as Error).message}`);
      }
      setBusy((n) => n - 1);
    }
    if (done.length) add(done);
    if (failures.length) setProblem(failures.join(" "));
    if (fileRef.current) fileRef.current.value = "";
  }

  function addLink() {
    const v = link.trim();
    if (!v) return;
    const p = validateImageRef(v);
    if (p) { setProblem(`Link inválido: ${p}`); return; }
    setProblem(null);
    add([v]);
    setLink("");
    setShowLink(false);
  }

  const move = (i: number, d: -1 | 1) =>
    setImages((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const btn = "inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-2 text-sm font-semibold hover:bg-surface-muted disabled:opacity-50";

  return (
    <div>
      <p id={`${id}-label`} className="mb-1 block text-sm font-semibold">{label}</p>
      <input type="hidden" name={name} value={images.join("\n")} />

      {images.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-3" aria-labelledby={`${id}-label`}>
          {images.map((src, i) => (
            <li key={src} className="relative rounded-md border border-line bg-surface-muted p-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- pré-visualização (link pode ser de qualquer domínio) */}
              <img src={src} alt={`Imagem ${i + 1}`} referrerPolicy="no-referrer" className={`rounded ${previewClass}`} />
              {multiple && i === 0 && <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 text-[10px] font-semibold text-white">Principal</span>}
              <div className="mt-1 flex justify-center gap-1">
                {multiple && (
                  <>
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded p-1 hover:bg-white disabled:opacity-30" aria-label={`Mover imagem ${i + 1} para a esquerda`}>
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} className="rounded p-1 hover:bg-white disabled:opacity-30" aria-label={`Mover imagem ${i + 1} para a direita`}>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setImages((prev) => prev.filter((x) => x !== src))} className="rounded p-1 text-sale hover:bg-white" aria-label={`Remover imagem ${i + 1}`}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} id={`${id}-file`} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple={multiple} className="sr-only" onChange={(e) => onFiles(e.target.files)} disabled={busy > 0} />
        <label htmlFor={`${id}-file`} className={`${btn} cursor-pointer ${busy > 0 || full ? "pointer-events-none opacity-50" : ""}`}>
          {busy > 0 ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
          {busy > 0 ? `Enviando… (${busy})` : images.length && !multiple ? "Trocar imagem" : multiple ? "Enviar fotos" : "Enviar imagem"}
        </label>
        <button type="button" className={btn} onClick={() => setShowLink((s) => !s)} disabled={full && multiple}>
          <Link2 className="h-4 w-4" aria-hidden="true" />Usar um link
        </button>
        {multiple && <span className="text-xs text-ink-muted">{images.length} de {limit}</span>}
      </div>

      {showLink && (
        <div className="mt-2 flex gap-2">
          <input
            type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://site.com/foto.jpg" aria-label="Link da imagem"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }}
            className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm focus:border-brand"
          />
          <button type="button" onClick={addLink} className={btn}>Adicionar</button>
        </div>
      )}

      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {(problem || error) && <p role="alert" className="mt-1 text-sm text-sale">{problem ?? error}</p>}
    </div>
  );
}
