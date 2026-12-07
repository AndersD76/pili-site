import { z } from "zod";
import { tipoDocumento } from "@/lib/documento";
import { telefoneBRValido, telefoneEstrangeiro } from "@/lib/telefone";
import { UFS_BR } from "@/lib/constants";
import { sugestaoDeEmail } from "@/lib/email-sugestao";

/* ---------- blocos reutilizáveis ---------- */

const name = z.string().trim().min(2, "Informe seu nome").max(120);
/** Com a sugestão de correção do provedor ("gmial.com" → "gmail.com"). */
const email = z
  .string()
  .trim()
  .email("E-mail inválido")
  .max(200)
  .superRefine((v, ctx) => {
    const sugestao = sugestaoDeEmail(v);
    if (sugestao) {
      ctx.addIssue({
        code: "custom",
        message: `Confira o e-mail — você quis dizer ${sugestao}?`,
      });
    }
  });
/**
 * Empresa precisa ter ao menos uma letra. Um lead de 04/11/2026 trouxe um
 * telefone ("34998963866") no lugar do nome da empresa e passou.
 */
const company = z
  .string()
  .trim()
  .min(2, "Informe a empresa")
  .max(120)
  .regex(/\p{L}/u, "Informe o nome da empresa");

/**
 * Telefone é opcional: os gates de catálogo e calculadora convertem apenas com
 * e-mail. O formulário completo exige o campo pela própria interface.
 */
const phone = z
  .string()
  .trim()
  .min(8, "Telefone inválido")
  .max(20, "Telefone inválido")
  .optional();

/** Aceite explícito da política de privacidade (LGPD, Art. 8). */
// `errorMap`, e não `message`: no zod 3 o `message` do literal é ignorado e a
// tela mostrava "Invalid literal value, expected true".
const consent = z.literal(true, {
  errorMap: () => ({ message: "Aceite a política de privacidade" }),
});

/**
 * ISO 3166-1 alpha-2. `ZZ` é o código reservado pela norma para "desconhecido"
 * e é o que usamos na opção "Outro".
 */
const country = z
  .string()
  .trim()
  .length(2, "Selecione o país")
  .regex(/^[A-Z]{2}$/, "Selecione o país");

/* ---------- formulário completo de contato/orçamento ---------- */

export const leadSchema = z.object({
  name,
  email,
  phone,
  company,
  // CPF ou CNPJ, opcional. A coluna se chama `cnpj` por histórico, mas aceita
  // os dois: muito produtor rural compra como pessoa física.
  cnpj: z
    .string()
    .trim()
    .max(20)
    .optional()
    .refine((v) => !v || tipoDocumento(v) !== null, "CPF ou CNPJ inválido"),
  country,
  state: z.string().trim().max(60).optional(),
  city: z.string().trim().max(120).optional(),
  role: z.string().trim().max(120).optional(),
  application: z
    .enum([
      "porto",
      "cooperativa",
      "industria",
      "fertilizante",
      "cimento",
      "outro",
    ])
    .optional(),
  productInterest: z.string().trim().max(200).optional(),
  grainType: z.string().trim().max(120).optional(),
  truckVolume: z.coerce.number().int().min(0).optional(),
  message: z.string().trim().max(2000).optional(),
  consent,
});

export type LeadInput = z.infer<typeof leadSchema>;

/* ---------- origens ---------- */

/**
 * Espelha o enum `LeadSource` do Prisma. Declarado como literais para não
 * arrastar `@prisma/client` para o bundle do cliente; o acoplamento nas duas
 * direções é verificado em tempo de compilação em `api/leads/route.ts`.
 */
export const LEAD_SOURCES = [
  "ORGANICO",
  "PAGO",
  "REFERRAL",
  "WHATSAPP",
  "CATALOGO",
  "CALCULADORA",
  "COMPARATIVO",
  "FORMULARIO",
  "TRABALHE_CONOSCO",
] as const;

export type LeadSourceLiteral = (typeof LEAD_SOURCES)[number];

/* ---------- telefone brasileiro ---------- */

const TELEFONE_INVALIDO = "Telefone inválido — confira o DDD e o número";

/**
 * O telefone deve seguir o formato brasileiro?
 *
 * Não quando vem do site em espanhol, nem quando tem DDI de outro país. O país
 * do lead não serve para decidir: o formulário não tem seletor e manda "BR"
 * sempre, inclusive do site em espanhol — um telefone boliviano chegou assim.
 */
function precisaTelefoneBR(phone: string | undefined, pageUrl?: string): boolean {
  if (!phone) return false;
  if (telefoneEstrangeiro(phone)) return false;
  if (doSiteEmEspanhol(pageUrl)) return false;
  return true;
}

function doSiteEmEspanhol(pageUrl?: string): boolean {
  return !!pageUrl && /\/es(\/|$|\?)/.test(pageUrl);
}

/* ---------- formulário completo ---------- */

const MENSAGEM_MINIMA = 20;

/**
 * O formulário completo (orçamento, contato, produto, soluções e obras) pede
 * o que a pessoa precisa e de onde ela é. Um lead de 05/11/2026 chegou com
 * telefone e CPF válidos, empresa "Automotivo" e mensagem "Amor": cada campo
 * passava sozinho. O atrito é proposital — quem quer um orçamento consegue
 * dizer em uma frase o que precisa.
 *
 * O estado só é cobrado no site em português; em espanhol o lead é de outro
 * país e a cidade basta.
 */
function exigirQualificacao(
  d: { message?: string; city?: string; state?: string },
  ctx: z.RefinementCtx,
  exigeEstado: boolean,
) {
  const mensagem = d.message ?? "";
  const palavras = mensagem.match(/\p{L}{2,}/gu) ?? [];
  if (mensagem.length < MENSAGEM_MINIMA || palavras.length < 3) {
    ctx.addIssue({
      code: "custom",
      path: ["message"],
      message: "Conte em uma frase o que você precisa (mínimo de 20 caracteres)",
    });
  }
  if (!d.city || !/\p{L}{2}/u.test(d.city)) {
    ctx.addIssue({ code: "custom", path: ["city"], message: "Informe a cidade" });
  }
  if (exigeEstado && !(UFS_BR as readonly string[]).includes(d.state ?? "")) {
    ctx.addIssue({ code: "custom", path: ["state"], message: "Selecione o estado" });
  }
}

/**
 * Validação no navegador. As mesmas regras rodam de novo no servidor, em
 * `leadRequestSchema`; aqui elas só avisam antes do envio.
 */
export function schemaDoFormulario(opcoes: {
  portugues: boolean;
  completo: boolean;
}) {
  return leadSchema.superRefine((d, ctx) => {
    if (opcoes.portugues && precisaTelefoneBR(d.phone) && !telefoneBRValido(d.phone!)) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: TELEFONE_INVALIDO });
    }
    if (opcoes.completo) exigirQualificacao(d, ctx, opcoes.portugues);
  });
}

/* ---------- corpo aceito por POST /api/leads ---------- */

/**
 * Os campos abaixo são enviados pelo cliente e não fazem parte do formulário
 * visível — precisam ser validados no servidor em vez de gravados como vieram.
 *
 * `formulario` diz qual variante do `LeadForm` enviou: a compacta, da home,
 * não tem mensagem nem cidade e não pode ser cobrada por elas.
 */
export const leadRequestSchema = leadSchema
  .extend({
    source: z.enum(LEAD_SOURCES).default("FORMULARIO"),
    pageUrl: z.string().url().max(2000).optional(),
    utm: z.record(z.string().max(300)).optional(),
    formulario: z.enum(["completo", "compacto"]).optional(),
  })
  .superRefine((d, ctx) => {
    if (precisaTelefoneBR(d.phone, d.pageUrl) && !telefoneBRValido(d.phone!)) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: TELEFONE_INVALIDO });
    }
    if (d.formulario === "completo") {
      exigirQualificacao(d, ctx, !doSiteEmEspanhol(d.pageUrl));
    }
  });

export type LeadRequestInput = z.infer<typeof leadRequestSchema>;

/* ---------- formulários específicos ---------- */

/**
 * Gate do catálogo.
 *
 * Pedia só nome, e-mail, empresa e país: os 26 leads do catálogo até
 * 03/12/2026 chegaram sem telefone e sem documento, vários com empresa "Casa"
 * ou "Vi vo" — o comercial não tinha como esquentar nenhum. Agora pede o
 * WhatsApp e, no Brasil, o CPF ou o CNPJ; e o catálogo só abre depois que o
 * visitante confirma o número mandando um código pelo WhatsApp (ver
 * `api/catalogo/liberacao`).
 */
const catalogoBase = z.object({
  name,
  email,
  phone: z.string().trim().min(1, "Informe o WhatsApp").max(20, "Telefone inválido"),
  company,
  cnpj: z
    .string()
    .trim()
    .max(20)
    .optional()
    .refine((v) => !v || tipoDocumento(v) !== null, "CPF ou CNPJ inválido"),
  country,
  consent,
});

/**
 * O país vem de um seletor (ao contrário do formulário de orçamento): no
 * Brasil o telefone segue o formato brasileiro e o CPF/CNPJ é obrigatório; fora
 * dele, o número só precisa ter tamanho de telefone.
 */
function regrasDoCatalogo(
  d: { phone: string; cnpj?: string; country: string },
  ctx: z.RefinementCtx,
) {
  const digitos = d.phone.replace(/\D/g, "");
  if (d.country === "BR") {
    if (!telefoneEstrangeiro(d.phone) && !telefoneBRValido(d.phone)) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: TELEFONE_INVALIDO });
    }
    if (!d.cnpj) {
      ctx.addIssue({ code: "custom", path: ["cnpj"], message: "Informe o CPF ou o CNPJ" });
    }
  } else if (digitos.length < 8 || digitos.length > 15) {
    ctx.addIssue({ code: "custom", path: ["phone"], message: "Telefone inválido" });
  }
}

export const catalogFormSchema = catalogoBase.superRefine(regrasDoCatalogo);

export type CatalogFormInput = z.infer<typeof catalogFormSchema>;

/** Corpo aceito por `POST /api/catalogo/liberacao`: as mesmas regras de novo. */
export const catalogoRequestSchema = catalogoBase
  .extend({ pageUrl: z.string().url().max(2000).optional() })
  .superRefine(regrasDoCatalogo);

export type CatalogoRequestInput = z.infer<typeof catalogoRequestSchema>;

/** Gate do resultado da calculadora — só e-mail. */
export const calculatorGateSchema = z.object({
  email,
  consent,
});

export type CalculatorGateInput = z.infer<typeof calculatorGateSchema>;

/** Candidatura de "Trabalhe conosco". */
export const jobApplicationFormSchema = z.object({
  name,
  email,
  phone: z.string().trim().min(8, "Telefone inválido").max(20),
  area: z.string().trim().min(1, "Selecione uma área").max(120),
  message: z.string().trim().max(2000).optional(),
  consent,
});

export type JobApplicationFormInput = z.infer<typeof jobApplicationFormSchema>;
