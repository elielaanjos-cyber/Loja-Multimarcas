"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ImagePlus, Loader2 } from "lucide-react";
import { upload } from "@/components/admin/ImageUploader";

/** Envia várias imagens para a galeria e recarrega a lista. */
export function MediaUploadButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list);
    setBusy(files.length);
    setMessage(null);
    const failures: string[] = [];
    for (const f of files) {
      try { await upload(f, 2400); } catch (e) { failures.push(`${f.name}: ${(e as Error).message}`); }
      setBusy((n) => n - 1);
    }
    setMessage(failures.length ? failures.join(" ") : `${files.length} imagem(ns) enviada(s).`);
    router.refresh();
  }
  return (
    <div>
      <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-strong ${busy ? "pointer-events-none opacity-60" : ""}`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
        {busy ? `Enviando… (${busy})` : "Enviar imagens"}
        <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" onChange={(e) => onFiles(e.target.files)} />
      </label>
      {message && <p role="status" className="mt-1 text-xs text-ink-muted">{message}</p>}
    </div>
  );
}

export function CopyLinkButton({ path }: { path: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
        setDone(true);
        window.setTimeout(() => setDone(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-semibold hover:bg-surface-muted"
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      {done ? "Copiado" : "Copiar link"}
    </button>
  );
}
