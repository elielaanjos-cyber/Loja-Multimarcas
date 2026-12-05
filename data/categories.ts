import type { Category, Goal } from "@/types/product";

export const categories: Category[] = [
  { slug: "proteinas", name: "Proteínas", description: "Whey, proteínas vegetais, albumina e outras fontes de proteína.", icon: "dumbbell" },
  { slug: "creatina", name: "Creatina", description: "Creatinas de diferentes marcas e apresentações.", icon: "atom" },
  { slug: "pre-treino", name: "Pré-treino", description: "Fórmulas para consumir antes do treino.", icon: "zap" },
  { slug: "vitaminas-e-minerais", name: "Vitaminas e minerais", description: "Multivitamínicos, minerais e ácidos graxos.", icon: "pill" },
  { slug: "aminoacidos", name: "Aminoácidos", description: "BCAA, glutamina, EAA e similares.", icon: "flask" },
  { slug: "acessorios", name: "Acessórios", description: "Coqueteleiras, garrafas e itens para o treino.", icon: "bottle" },
  { slug: "outros-produtos", name: "Outros produtos", description: "Hipercalóricos, barras, pastas e mais.", icon: "package" },
];

export const goals: Goal[] = [
  { slug: "ganho-de-massa", name: "Ganho de massa" },
  { slug: "desempenho", name: "Desempenho" },
  { slug: "recuperacao", name: "Recuperação" },
  { slug: "bem-estar", name: "Bem-estar" },
];
