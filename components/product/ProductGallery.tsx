"use client";
import { useState } from "react";
import { ProductImage } from "@/components/ui/ProductImage";

export function ProductGallery({ name, images, icon }: { name: string; images: string[]; icon: string }) {
  const [active, setActive] = useState(0);
  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-line">
        <ProductImage src={images[active]} alt={name} icon={icon} large />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2" aria-label="Miniaturas">
          {images.map((src, i) => (
            <li key={src}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Ver imagem ${i + 1} de ${images.length}`}
                aria-current={i === active}
                className={`h-16 w-16 overflow-hidden rounded-md border-2 ${i === active ? "border-accent" : "border-line"}`}
              >
                <ProductImage src={src} alt="" icon={icon} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
