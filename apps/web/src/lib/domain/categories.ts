import type { CategoryId, CategoryMeta } from "./types";

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  mercado: { id: "mercado", label: "Mercado", essential: true, highFrequency: false, color: "#002941" },
  restaurantes: { id: "restaurantes", label: "Restaurantes", essential: false, highFrequency: false, color: "#2d7faa" },
  delivery: { id: "delivery", label: "Delivery", essential: false, highFrequency: true, color: "#5aa9cf" },
  lanches: { id: "lanches", label: "Lanches & Café", essential: false, highFrequency: true, color: "#b9e2f5" },
  transporte_app: { id: "transporte_app", label: "Transporte por app", essential: false, highFrequency: true, color: "#0b0b0b" },
  combustivel: { id: "combustivel", label: "Combustível", essential: true, highFrequency: false, color: "#145c84" },
  carro: { id: "carro", label: "Carro", essential: true, highFrequency: false, color: "#4d4944" },
  estacionamento: { id: "estacionamento", label: "Estacionamento", essential: false, highFrequency: true, color: "#8fcbe6" },
  seguros: { id: "seguros", label: "Seguros", essential: true, highFrequency: false, color: "#0a4566" },
  moradia: { id: "moradia", label: "Moradia", essential: true, highFrequency: false, color: "#003453" },
  saude: { id: "saude", label: "Saúde", essential: true, highFrequency: false, color: "#3d93bd" },
  farmacia: { id: "farmacia", label: "Farmácia", essential: true, highFrequency: false, color: "#b6dfed" },
  educacao: { id: "educacao", label: "Educação", essential: true, highFrequency: false, color: "#1d1c1b" },
  assinaturas: { id: "assinaturas", label: "Assinaturas", essential: false, highFrequency: false, color: "#71717a" },
  lazer: { id: "lazer", label: "Lazer", essential: false, highFrequency: false, color: "#c9a46b" },
  compras: { id: "compras", label: "Compras", essential: false, highFrequency: false, color: "#a6bfcd" },
  viagem: { id: "viagem", label: "Viagem", essential: false, highFrequency: false, color: "#e2c38f" },
  pets: { id: "pets", label: "Pets", essential: true, highFrequency: false, color: "#8a6a3d" },
  servicos: { id: "servicos", label: "Serviços", essential: true, highFrequency: false, color: "#9d9383" },
  outros: { id: "outros", label: "Outros", essential: false, highFrequency: false, color: "#cdbd9f" },
};

export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];

export function isCategoryId(v: unknown): v is CategoryId {
  return typeof v === "string" && v in CATEGORIES;
}
