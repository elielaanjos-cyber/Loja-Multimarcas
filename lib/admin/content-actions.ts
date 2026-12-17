"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/auth/action-state";
import { ADMIN_DENIAL_MESSAGES, requireAdmin } from "@/lib/auth/admin";
import { recordAdminAction } from "@/lib/admin/audit";
import { expireCatalogNow } from "@/lib/catalog-cache";
import { expireSiteNow } from "@/lib/site/cache";
import { parseBanner, validateHref } from "@/lib/admin/content-schemas";
import { validateImageRef } from "@/lib/admin/images";
import { parseMoney } from "@/lib/admin/schemas";
import { BENEFIT_ICONS, EDITABLE_PAGES, type SiteSettings } from "@/lib/site/settings-schema";
import * as content from "@/lib/admin/content-service";

/**
 * Server Actions do conteúdo do site (banners, aparência, textos, imagens) e das exclusões definitivas.
 * Mesma ordem fixa de lib/admin/actions.ts: 1) requireAdmin() 2) validação 3) gravação 4) expira o cache da loja.
 */
const GENERIC = "Não foi possível salvar agora. Tente novamente em instantes.";
const REVIEW = "Revise os campos destacados.";

function afterWrite() {
  expireSiteNow();
  expireCatalogNow();
  revalidatePath("/admin", "layout");
}

const str = (fd: FormData, key: string): string => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};
const flag = (fd: FormData, key: string): boolean => fd.get(key) === "on";
const lines = (v: string) => v.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());
const logFailure = (action: string, error: unknown) => console.error(`[admin] falha em ${action}: ${(error as Error).name}`);

async function deny(): Promise<FormState | null> {
  const auth = await requireAdmin();
  return auth.ok ? null : { message: ADMIN_DENIAL_MESSAGES[auth.reason] };
}

function allValues(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = fd.get(k) === "on" ? "on" : v;
  return out;
}

/**
 * Executa a gravação; `null` = falha de infraestrutura (já registrada no log).
 * Deu certo: grava no registro de ações do painel (`audit` = o que aparece lá; `target` = em qual item).
 */
async function run(label: string, work: () => Promise<content.Outcome>, audit: string, target?: string | null): Promise<content.Outcome | null> {
  let result: content.Outcome;
  try {
    result = await work();
  } catch (error) {
    logFailure(label, error);
    return null;
  }
  if (result.ok) await recordAdminAction(audit, target);
  return result;
}

/** Converte o resultado do serviço no estado do formulário (e expira o cache da loja quando deu certo). */
function toState(r: content.Outcome | null, success: string, values?: Record<string, string>): FormState {
  if (!r) return { message: GENERIC, values };
  if (!r.ok) return { message: r.message, fieldErrors: r.fieldErrors, values };
  afterWrite();
  return { ok: true, message: success, values };
}

// ---------- banners ----------
export async function saveBannerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const id = str(formData, "id");
  const values = allValues(formData);
  const parsed = parseBanner({
    placement: str(formData, "placement"),
    eyebrow: str(formData, "eyebrow"),
    title: str(formData, "title"),
    subtitle: str(formData, "subtitle"),
    ctaLabel: str(formData, "ctaLabel"),
    ctaHref: str(formData, "ctaHref"),
    imageUrl: str(formData, "imageUrl"),
    mobileImageUrl: str(formData, "mobileImageUrl"),
    style: str(formData, "style"),
    isActive: flag(formData, "isActive"),
    sortOrder: str(formData, "sortOrder"),
  });
  if (!parsed.ok) return { message: REVIEW, fieldErrors: parsed.fieldErrors, values };
  const result = await run("banner", () => (id ? content.updateBanner(id, parsed.data) : content.createBanner(parsed.data)), id ? "Editou banner" : "Criou banner", parsed.data.title ?? id);
  const state = toState(result, id ? "Banner salvo. A home já mostra a alteração." : "Banner criado.", values);
  if (!id && state.ok) redirect("/admin/banners?criado=1");
  return state;
}

export async function setBannerActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const active = str(formData, "active") === "1";
  const result = await run("ativação de banner", () => content.setBannerActive(str(formData, "id"), active), active ? "Ativou banner" : "Escondeu banner", str(formData, "id"));
  return toState(result, active ? "Banner ativado." : "Banner escondido da loja.");
}

export async function moveBannerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const direction = str(formData, "direction") === "up" ? "up" : "down";
  const result = await run("ordem de banner", () => content.moveBanner(str(formData, "id"), direction), "Mudou a ordem dos banners", str(formData, "id"));
  return toState(result, "Ordem atualizada.");
}

export async function deleteBannerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const result = await run("exclusão de banner", () => content.deleteBanner(str(formData, "id")), "Excluiu banner", str(formData, "id"));
  const state = toState(result, "Banner excluído.");
  if (state.ok && str(formData, "back") === "1") redirect("/admin/banners?excluido=1");
  return state;
}

// ---------- configurações do site ----------
function imageProblem(ref: string | null): string | null {
  if (!ref) return null;
  const p = validateImageRef(ref);
  return p ? `Imagem inválida: ${p}` : null;
}

function linkProblem(ref: string | null): string | null {
  return ref ? validateHref(ref) : null;
}

type Section = "identidade" | "topo" | "contato" | "home" | "paginas";

/** Lê os campos de uma seção. Erros de formato que o schema não cobre (links, imagens, valores) voltam já com o nome do campo. */
function readSection(section: Section, fd: FormData): { patch: Partial<SiteSettings>; errors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {};
  const check = (field: string, problem: string | null) => { if (problem) errors[field] = [problem]; };

  if (section === "identidade") {
    const logoUrl = orNull(str(fd, "logoUrl"));
    check("logoUrl", imageProblem(logoUrl));
    return {
      errors,
      patch: {
        name: str(fd, "name").trim(),
        tagline: str(fd, "tagline").trim(),
        description: str(fd, "description").trim(),
        logoUrl,
        colors: { brand: str(fd, "colors.brand"), buy: str(fd, "colors.buy"), sale: str(fd, "colors.sale"), price: str(fd, "colors.price") },
      },
    };
  }

  if (section === "topo") {
    const thresholdRaw = str(fd, "freeShippingThreshold").trim();
    const money = thresholdRaw === "" ? null : parseMoney(thresholdRaw);
    if (thresholdRaw !== "" && (money === null || Number(money) <= 0)) errors.freeShippingThreshold = ["Informe um valor válido (ex.: 299,90) ou deixe vazio."];
    let campaign: SiteSettings["campaign"] = null;
    if (flag(fd, "campaignEnabled")) {
      const endsAtLocal = str(fd, "campaignEndsAt").trim();
      const href = str(fd, "campaignHref").trim();
      check("campaign.href", linkProblem(orNull(href)));
      if (!str(fd, "campaignTitle").trim()) errors["campaign.title"] = ["Informe o título da campanha."];
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(endsAtLocal)) errors["campaign.endsAt"] = ["Informe a data e a hora de término."];
      // O campo datetime-local não tem fuso: interpretamos no horário de Brasília.
      campaign = { title: str(fd, "campaignTitle").trim(), subtitle: str(fd, "campaignSubtitle").trim(), href, endsAt: `${endsAtLocal}:00-03:00` };
    }
    return {
      errors,
      patch: { announcements: lines(str(fd, "announcements")), freeShippingThreshold: money === null ? null : Number(money), campaign },
    };
  }

  if (section === "contato") {
    const social = {
      instagram: orNull(str(fd, "social.instagram")),
      facebook: orNull(str(fd, "social.facebook")),
      youtube: orNull(str(fd, "social.youtube")),
      tiktok: orNull(str(fd, "social.tiktok")),
    };
    for (const [k, v] of Object.entries(social)) if (v && !/^https?:\/\//i.test(v)) errors[`social.${k}`] = ["Cole o endereço completo, começando com https://"];
    const email = orNull(str(fd, "contact.email"));
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors["contact.email"] = ["E-mail inválido."];
    return {
      errors,
      patch: {
        contact: { phone: orNull(str(fd, "contact.phone")), whatsapp: orNull(str(fd, "contact.whatsapp")), email, hours: orNull(str(fd, "contact.hours")) },
        social,
        paymentMethods: lines(str(fd, "paymentMethods")),
        legal: { companyName: str(fd, "legal.companyName").trim(), cnpj: str(fd, "legal.cnpj").trim(), address: str(fd, "legal.address").trim() },
      },
    };
  }

  if (section === "home") {
    const benefits: SiteSettings["benefits"] = [];
    for (let i = 0; i < 4; i++) {
      const title = str(fd, `benefit${i}.title`).trim();
      if (!title) continue;
      const icon = str(fd, `benefit${i}.icon`);
      benefits.push({ icon: (icon in BENEFIT_ICONS ? icon : "shield") as keyof typeof BENEFIT_ICONS, title, text: str(fd, `benefit${i}.text`).trim() });
    }
    const highlights: SiteSettings["about"]["highlights"] = [];
    for (let i = 0; i < 3; i++) {
      const title = str(fd, `highlight${i}.title`).trim();
      if (title) highlights.push({ title, text: str(fd, `highlight${i}.text`).trim() });
    }
    return { errors, patch: { benefits, about: { title: str(fd, "aboutTitle").trim(), text: str(fd, "aboutText").trim(), highlights } } };
  }

  const pages: Record<string, string> = {};
  for (const p of EDITABLE_PAGES) {
    const body = str(fd, `page.${p.slug}`).trim();
    if (body) pages[p.slug] = body;
  }
  return { errors, patch: { pages } };
}

const SECTIONS: Section[] = ["identidade", "topo", "contato", "home", "paginas"];

export async function saveSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const values = allValues(formData);
  const section = str(formData, "section") as Section;
  if (!SECTIONS.includes(section)) return { message: "Formulário inválido.", values };
  const { patch, errors } = readSection(section, formData);
  if (Object.keys(errors).length) return { message: REVIEW, fieldErrors: errors, values };
  const result = await run("configurações", () => content.saveSettings(patch), "Alterou configurações do site", section);
  return toState(result, "Alterações salvas. A loja já mostra a nova versão.", values);
}

// ---------- exclusões definitivas ----------
export async function deleteProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const result = await run("exclusão de produto", () => content.deleteProduct(str(formData, "id")), "Excluiu produto", str(formData, "id"));
  const state = toState(result, "Produto excluído.");
  if (state.ok) redirect("/admin/produtos?excluido=1");
  return state;
}

export async function deleteVariantAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const result = await run("exclusão de variante", () => content.deleteVariant(str(formData, "id")), "Excluiu variante", str(formData, "id"));
  return toState(result, "Variante excluída.");
}

export async function deleteBrandAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const result = await run("exclusão de marca", () => content.deleteBrand(str(formData, "id")), "Excluiu marca", str(formData, "id"));
  return toState(result, "Marca excluída.");
}

export async function deleteCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const result = await run("exclusão de categoria", () => content.deleteCategory(str(formData, "id")), "Excluiu categoria", str(formData, "id"));
  return toState(result, "Categoria excluída.");
}

export async function deleteMediaAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const denied = await deny();
  if (denied) return denied;
  const result = await run("exclusão de imagem", () => content.deleteMedia(str(formData, "id")), "Apagou imagem", str(formData, "id"));
  return toState(result, "Imagem apagada.");
}
