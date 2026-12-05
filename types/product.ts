export interface Brand {
  slug: string;
  name: string;
}

export interface Category {
  slug: string;
  name: string;
  description: string;
  /** Chave de ícone resolvida na camada de UI (components/ui/CategoryIcon). */
  icon: string;
}

export interface Goal {
  slug: string;
  name: string;
}

export interface SizeOption {
  label: string;
  price: number;
  salePrice?: number;
}

export interface NutritionInfo {
  servingSize: string;
  servingsPerContainer?: string;
  rows: { name: string; amount: string; dailyValue?: string }[];
}

/** Registro como será persistido (futuro: tabela Product no Prisma). */
export interface ProductRecord {
  id: string;
  slug: string;
  name: string;
  brandSlug: string;
  categorySlug: string;
  description: string;
  images: string[];
  price: number;
  salePrice?: number;
  /** null = estoque não informado; nunca assumimos disponibilidade. */
  stock: number | null;
  /** null = sem avaliações cadastradas. */
  rating: { average: number; count: number } | null;
  weight?: string;
  flavors: string[];
  sizes: SizeOption[];
  goals: string[];
  tags: string[];
  nutrition: NutritionInfo | null;
  ingredients: string | null;
  usage: string | null;
  /** null = sem dados reais de parcelamento (não exibir). */
  installments: { count: number; interestFree: boolean } | null;
  bestSeller: boolean;
}

/** Produto com relações resolvidas (equivalente a um `include` do Prisma). */
export interface Product extends ProductRecord {
  brand: Brand;
  category: Category;
}
