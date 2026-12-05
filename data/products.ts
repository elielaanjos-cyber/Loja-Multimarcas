import type { ProductRecord } from "@/types/product";
import { slugify } from "@/lib/format";

/**
 * DADOS DE DEMONSTRAÇÃO.
 * Nomes, preços e descrições são fictícios, apenas para validar layout e fluxo.
 * Avaliações, estoque, tabela nutricional, ingredientes, modo de uso e parcelamento
 * ficam como `null` de propósito: só devem ser preenchidos com dados reais do fabricante.
 */
type Seed = {
  id: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  salePrice?: number;
  weight?: string;
  flavors?: string[];
  sizes?: { label: string; price: number; salePrice?: number }[];
  bestSeller?: boolean;
};

const goalsByCategory: Record<string, string[]> = {
  proteinas: ["ganho-de-massa", "recuperacao"],
  creatina: ["ganho-de-massa", "desempenho"],
  "pre-treino": ["desempenho"],
  "vitaminas-e-minerais": ["bem-estar"],
  aminoacidos: ["recuperacao"],
  acessorios: [],
  "outros-produtos": [],
};

const brandNames: Record<string, string> = {
  "growth-supplements": "Growth Supplements",
  "max-titanium": "Max Titanium",
  integralmedica: "Integralmedica",
  "dux-nutrition": "DUX Nutrition",
  "dark-lab": "Dark Lab",
  probiotica: "Probiótica",
};

const seeds: Seed[] = [
  { id: "p01", name: "Whey Protein Concentrado", brand: "growth-supplements", category: "proteinas", price: 119.9, salePrice: 99.9, weight: "900 g", flavors: ["Chocolate", "Baunilha", "Morango"], sizes: [{ label: "900 g", price: 119.9, salePrice: 99.9 }, { label: "1,8 kg", price: 219.9 }], bestSeller: true },
  { id: "p02", name: "Whey Protein Isolado", brand: "max-titanium", category: "proteinas", price: 189.9, weight: "900 g", flavors: ["Baunilha", "Cookies"], bestSeller: true },
  { id: "p03", name: "Whey Protein Blend", brand: "integralmedica", category: "proteinas", price: 139.9, salePrice: 119.9, weight: "900 g", flavors: ["Chocolate", "Morango"] },
  { id: "p04", name: "Proteína Vegetal", brand: "dux-nutrition", category: "proteinas", price: 129.9, weight: "600 g", flavors: ["Cacau", "Baunilha"] },
  { id: "p05", name: "Albumina", brand: "probiotica", category: "proteinas", price: 74.9, weight: "500 g", flavors: ["Natural", "Chocolate"] },
  { id: "p06", name: "Creatina Monohidratada", brand: "growth-supplements", category: "creatina", price: 89.9, salePrice: 74.9, weight: "300 g", sizes: [{ label: "150 g", price: 54.9 }, { label: "300 g", price: 89.9, salePrice: 74.9 }], bestSeller: true },
  { id: "p07", name: "Creatina Monohidratada", brand: "max-titanium", category: "creatina", price: 99.9, weight: "300 g", bestSeller: true },
  { id: "p08", name: "Creatina Monohidratada", brand: "dux-nutrition", category: "creatina", price: 109.9, weight: "300 g" },
  { id: "p09", name: "Creatina Monohidratada", brand: "probiotica", category: "creatina", price: 79.9, weight: "150 g" },
  { id: "p10", name: "Pré-treino em Pó", brand: "dark-lab", category: "pre-treino", price: 129.9, salePrice: 109.9, weight: "300 g", flavors: ["Frutas vermelhas", "Limão", "Maçã verde"], bestSeller: true },
  { id: "p11", name: "Pré-treino em Pó", brand: "growth-supplements", category: "pre-treino", price: 119.9, weight: "300 g", flavors: ["Uva", "Tangerina"] },
  { id: "p12", name: "Pré-treino em Pó", brand: "integralmedica", category: "pre-treino", price: 124.9, weight: "300 g", flavors: ["Frutas tropicais"] },
  { id: "p13", name: "Multivitamínico", brand: "dux-nutrition", category: "vitaminas-e-minerais", price: 59.9, weight: "90 cápsulas" },
  { id: "p14", name: "Vitamina D", brand: "probiotica", category: "vitaminas-e-minerais", price: 39.9, weight: "60 cápsulas" },
  { id: "p15", name: "Ômega 3", brand: "max-titanium", category: "vitaminas-e-minerais", price: 79.9, salePrice: 64.9, weight: "120 cápsulas", bestSeller: true },
  { id: "p16", name: "Magnésio", brand: "growth-supplements", category: "vitaminas-e-minerais", price: 49.9, weight: "60 cápsulas" },
  { id: "p17", name: "BCAA", brand: "growth-supplements", category: "aminoacidos", price: 69.9, weight: "120 cápsulas" },
  { id: "p18", name: "Glutamina", brand: "max-titanium", category: "aminoacidos", price: 89.9, weight: "300 g" },
  { id: "p19", name: "EAA em Pó", brand: "dark-lab", category: "aminoacidos", price: 99.9, salePrice: 84.9, weight: "300 g", flavors: ["Limão", "Frutas vermelhas"] },
  { id: "p20", name: "Coqueteleira 600 ml", brand: "integralmedica", category: "acessorios", price: 29.9, salePrice: 24.9 },
  { id: "p21", name: "Squeeze 2,2 litros", brand: "dark-lab", category: "acessorios", price: 39.9 },
  { id: "p22", name: "Garrafa Térmica 750 ml", brand: "dux-nutrition", category: "acessorios", price: 79.9 },
  { id: "p23", name: "Hipercalórico", brand: "integralmedica", category: "outros-produtos", price: 99.9, weight: "3 kg", flavors: ["Chocolate", "Baunilha"] },
  { id: "p24", name: "Barra de Proteína (caixa)", brand: "probiotica", category: "outros-produtos", price: 89.9, weight: "12 unidades", flavors: ["Chocolate", "Coco"] },
  { id: "p25", name: "Pasta de Amendoim", brand: "growth-supplements", category: "outros-produtos", price: 39.9, salePrice: 34.9, weight: "1 kg", bestSeller: true },
  { id: "p26", name: "Colágeno em Pó", brand: "dux-nutrition", category: "outros-produtos", price: 84.9, weight: "300 g", flavors: ["Limão", "Neutro"] },
];

export const productRecords: ProductRecord[] = seeds.map((s) => ({
  id: s.id,
  slug: slugify(`${s.name} ${brandNames[s.brand]}`),
  name: s.name,
  brandSlug: s.brand,
  categorySlug: s.category,
  description: `${s.name} da ${brandNames[s.brand]}. Descrição completa a ser cadastrada a partir dos dados oficiais do fabricante.`,
  images: [],
  price: s.price,
  salePrice: s.salePrice,
  stock: null,
  rating: null,
  weight: s.weight,
  flavors: s.flavors ?? [],
  sizes: s.sizes ?? [],
  goals: goalsByCategory[s.category] ?? [],
  tags: [],
  nutrition: null,
  ingredients: null,
  usage: null,
  installments: null,
  bestSeller: s.bestSeller ?? false,
}));
