import Image from "next/image";
import { CategoryIcon } from "@/components/ui/CategoryIcon";

const tones = [
  "from-zinc-100 to-zinc-200",
  "from-stone-100 to-stone-200",
  "from-slate-100 to-slate-200",
  "from-teal-50 to-teal-100",
];

/** Usa a imagem real quando existir; caso contrário, um placeholder ilustrativo. */
export function ProductImage({
  src,
  alt,
  icon,
  seed = 0,
  large = false,
}: {
  src?: string;
  alt: string;
  icon: string;
  seed?: number;
  large?: boolean;
}) {
  if (src) {
    return (
      <div className="relative aspect-square w-full overflow-hidden bg-surface-muted">
        {/* URLs http(s) cadastradas pelo painel podem apontar para qualquer domínio (que não está em images.remotePatterns):
            `unoptimized` evita que o next/image rejeite o domínio e derrube a página. Arquivos locais de public/ continuam otimizados. */}
        <Image src={src} alt={alt} fill referrerPolicy="no-referrer" sizes="(min-width: 1024px) 25vw, 50vw" unoptimized={/^https?:\/\//i.test(src)} className="object-contain" />
      </div>
    );
  }
  return (
    <div
      role="img"
      aria-label={`${alt} (imagem ilustrativa)`}
      className={`relative flex aspect-square w-full items-center justify-center bg-gradient-to-br ${tones[seed % tones.length]}`}
    >
      <CategoryIcon name={icon} className={`${large ? "h-24 w-24" : "h-12 w-12"} text-zinc-400`} />
      <span className="absolute bottom-2 left-2 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
        Imagem ilustrativa
      </span>
    </div>
  );
}
