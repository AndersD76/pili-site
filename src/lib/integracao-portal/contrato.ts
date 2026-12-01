import { z } from "zod";
import type { DocumentType, MaintenanceStatus } from "@prisma/client";

/**
 * Contrato da integração com o Portal Pili — a parte que não depende de rede
 * nem de banco, para poder ser testada isoladamente.
 *
 * O equipamento só entra no site depois que a entrega técnica do ticket de
 * montagem é aceita no Portal. O Portal então avisa
 * (`POST /api/integracoes/portal-pili/equipamento`) e o site busca o snapshot
 * completo em `GET {PORTAL}/api/integracao/site/equipamentos/{codigo}`. O
 * mesmo aviso chega de novo a cada mudança e numa rodada diária: aplicar o
 * snapshot é idempotente.
 */

/** Código permanente do equipamento no Portal. */
export const CODIGO_EQUIPAMENTO = /^EQ-\d{4,10}$/;

export const EVENTOS = ["ENTREGA_TECNICA", "ATUALIZACAO"] as const;
export type EventoPortal = (typeof EVENTOS)[number];

export const avisoPortalSchema = z.object({
  evento: z.enum(EVENTOS),
  codigo: z.string().trim().regex(CODIGO_EQUIPAMENTO, "Código inválido"),
});

/** Teto por arquivo baixado do Portal. */
export const MAX_DOCUMENTO_BYTES = 25 * 1024 * 1024;

/** Texto opcional: o Portal manda `null` e às vezes string vazia. */
const texto = z
  .string()
  .nullish()
  .transform((v) => (v && v.trim() ? v.trim() : null));

/** Data (`YYYY-MM-DD`) ou instante ISO, ainda como texto. */
const dataTexto = z.string().nullish().transform((v) => v ?? null);

const documentoSchema = z.object({
  arquivo_id: z.coerce.string().min(1),
  categoria: z.string(),
  titulo: texto,
  filename: z.string().min(1),
  mime_type: z
    .string()
    .nullish()
    .transform((v) => v?.trim() || "application/octet-stream"),
  tamanho: z.number().int().nonnegative().nullish().transform((v) => v ?? null),
});

const manutencaoSchema = z.object({
  ticket_id: z.number().int(),
  ticket_number: z.coerce.string(),
  tipo: z.string(),
  tipo_legivel: texto,
  status: z.string(),
  status_legivel: texto,
  descricao: texto,
  aberto_em: z.string(),
  agendado_para: dataTexto,
  concluido_em: dataTexto,
  tecnico: texto,
  servico_realizado: texto,
  pecas_substituidas: texto,
  chamado_site_id: texto,
});

const avisoSchema = z.object({
  chave: z.string().min(1).max(200),
  tipo: z.string(),
  nivel: z.string(),
  titulo: z.string().min(1),
  mensagem: z.string().default(""),
  data: z.string(),
  link: texto,
});

export const snapshotSchema = z.object({
  codigo: z.string().regex(CODIGO_EQUIPAMENTO),
  numero_serie: texto,
  numero_opd: texto,
  produto: z.object({
    tipo: texto,
    tamanho: texto,
    modelo: texto,
    descricao: texto,
  }),
  local_instalacao: texto,
  municipio: texto,
  estado: texto,
  situacao: z.string(),
  instalado_em: dataTexto,
  garantia_inicio: dataTexto,
  garantia_ate: dataTexto,
  entrega_tecnica: z
    .object({
      ticket_number: z.coerce.string(),
      aceite_em: dataTexto,
      representante_nome: texto,
      condicionada: z.boolean().default(false),
      condicao: texto,
    })
    .nullish()
    .transform((v) => v ?? null),
  cliente: z.object({
    crm_id: z.number(),
    razao_social: z.string(),
    nome_fantasia: texto,
    cpf_cnpj: texto,
    email: texto,
    telefone: texto,
    municipio: texto,
    estado: texto,
  }),
  documentos: z.array(documentoSchema).default([]),
  manutencoes: z.array(manutencaoSchema).default([]),
  preventiva: z
    .object({
      periodicidade_meses: z.number().int().positive(),
      proximo_vencimento: dataTexto,
      ultima_execucao: dataTexto,
    })
    .nullish()
    .transform((v) => v ?? null),
  avisos: z.array(avisoSchema).default([]),
  atualizado_em: z.string(),
});

export type Snapshot = z.infer<typeof snapshotSchema>;
export type DocumentoPortal = Snapshot["documentos"][number];
export type ManutencaoPortal = Snapshot["manutencoes"][number];
export type AvisoPortal = Snapshot["avisos"][number];
export type ClientePortal = Snapshot["cliente"];

/** Resposta do Portal: `{ success, data }`. */
export const respostaSnapshotSchema = z.object({
  success: z.literal(true),
  data: snapshotSchema,
});

export const respostaListaSchema = z.object({
  success: z.literal(true),
  data: z.array(
    z.object({ codigo: z.string(), atualizado_em: z.string().nullish() }),
  ),
});

/* ---------- datas ---------- */

/**
 * Data do Portal como instante.
 *
 * Só o dia (`2026-03-01`) vira meio-dia em Brasília: o dia exibido é o mesmo
 * em qualquer fuso em que o servidor rode. Instante completo é usado como
 * veio. Inválida vira nulo — melhor não mostrar do que mostrar errado.
 */
export function dataDoPortal(valor: string | null | undefined): Date | null {
  if (!valor) return null;
  const v = valor.trim();
  const data = /^\d{4}-\d{2}-\d{2}$/.test(v)
    ? new Date(`${v}T12:00:00-03:00`)
    : new Date(v);
  if (Number.isNaN(data.getTime())) return null;
  // `new Date("2026-13-45T12:00")` é inválida, mas "2026-02-31" rola para
  // março; confere o dia para não aceitar data que não existe.
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [ano, mes, dia] = v.split("-").map(Number);
    const local = new Date(Date.UTC(ano!, mes! - 1, dia!));
    if (local.getUTCMonth() !== mes! - 1) return null;
  }
  return data;
}

/* ---------- status dos chamados ---------- */

/**
 * Status do chamado aberto no site, a partir do status do ticket no Portal.
 *
 * O ticket vive no Portal; aqui o cliente só precisa saber se está aberto,
 * andando, concluído ou cancelado.
 */
export function statusDoChamado(statusPortal: string): MaintenanceStatus {
  switch (statusPortal.trim().toUpperCase()) {
    case "CONCLUIDO":
    case "FECHADO":
      return "CONCLUIDA";
    case "CANCELADO":
      return "CANCELADA";
    case "AGENDADO":
    case "EM_ANDAMENTO":
    case "EM_ESPERA":
    case "AGUARDANDO_PECAS":
      return "EM_ANDAMENTO";
    default:
      return "ABERTA";
  }
}

/* ---------- equipamento ---------- */

const CATEGORIAS: readonly DocumentType[] = [
  "CIVIL",
  "ELETRICO",
  "HIDRAULICO",
  "MANUAL",
  "CERTIFICADO",
  "LAUDO",
];

/** Categoria do documento, ou nulo quando o site não conhece. */
export function categoriaDocumento(categoria: string): DocumentType | null {
  const c = categoria.trim().toUpperCase();
  return (CATEGORIAS as readonly string[]).includes(c)
    ? (c as DocumentType)
    : null;
}

/** Título do documento: o do Portal, ou o nome do arquivo sem a extensão. */
export function tituloDoDocumento(doc: {
  titulo: string | null;
  filename: string;
}): string {
  if (doc.titulo) return doc.titulo;
  const semExtensao = doc.filename.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
  return semExtensao || doc.filename;
}

/** Nome que o cliente vê na lista de equipamentos. */
export function nomeDoEquipamento(s: Snapshot): string {
  if (s.produto.descricao) return s.produto.descricao;
  if (s.produto.modelo) return s.produto.modelo;
  const tipo = s.produto.tipo ?? "";
  if (!tipo) return "Equipamento PILI";
  return tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase();
}

/** "Local de instalação — Cidade/UF", com o que houver. */
export function enderecoInstalado(s: {
  local_instalacao: string | null;
  municipio: string | null;
  estado: string | null;
}): string | null {
  const cidade = [s.municipio, s.estado?.toUpperCase()]
    .filter(Boolean)
    .join("/");
  const partes = [s.local_instalacao, cidade].filter(Boolean);
  return partes.length ? partes.join(" — ") : null;
}

/** Nome do cliente como a conta do site guarda. */
export function nomeDoCliente(c: ClientePortal): string {
  return c.nome_fantasia ?? (c.razao_social.trim() || "Cliente PILI");
}

/**
 * Condição de NR-12 que o cliente vê na entrega técnica, ou nulo quando a
 * entrega não foi condicionada.
 */
export function condicaoNr12(s: Snapshot): string | null {
  const e = s.entrega_tecnica;
  if (!e?.condicionada) return null;
  return e.condicao ?? "Entrega técnica aceita com condição.";
}

/* ---------- avisos ---------- */

export const NIVEIS = ["URGENTE", "ATENCAO", "INFO"] as const;
export type NivelAviso = (typeof NIVEIS)[number];

/** Nível conhecido; o que vier diferente é tratado como informativo. */
export function nivelDoAviso(nivel: string): NivelAviso {
  const n = nivel.trim().toUpperCase();
  return (NIVEIS as readonly string[]).includes(n) ? (n as NivelAviso) : "INFO";
}

/**
 * Link do aviso só quando é seguro de abrir: http(s) absoluto ou caminho do
 * próprio site. Qualquer outra coisa (`javascript:`, `//outro`) é descartada.
 */
export function linkSeguro(link: string | null | undefined): string | null {
  if (!link) return null;
  const l = link.trim();
  if (/^\/(?!\/)/.test(l)) return l;
  try {
    const url = new URL(l);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
