import { z } from "zod";
import { apenasDigitos } from "@/lib/documento";

/**
 * Contrato da integração com o Portal Pili — o lado que não depende de rede
 * nem de banco, para poder ser testado isoladamente.
 *
 * O Portal avisa quando uma OPD finaliza; o site então busca a OPD completa
 * (`GET /api/integracao/site/opds/{numero}`) e grava cliente, equipamento e
 * desenhos. O formato abaixo é o que o Portal devolve nessa busca.
 */

/** Eventos que o Portal envia para `/api/integracoes/portal-pili/opd`. */
export const EVENTOS = ["OPD_FINALIZADA", "EQUIPAMENTO_INSTALADO"] as const;
export type EventoPortal = (typeof EVENTOS)[number];

export const avisoSchema = z.object({
  evento: z.enum(EVENTOS),
  numero_opd: z
    .string()
    .trim()
    .regex(/^\d{1,20}$/, "Número de OPD inválido"),
});

/** Só os tipos que o cliente abre no navegador. O Portal já filtra; aqui confere. */
export const MIME_DOCUMENTO = [
  "application/pdf",
  "image/png",
  "image/jpeg",
] as const;

/** Teto por arquivo. O Portal aceita até 10 MB em PDF e imagem. */
export const MAX_DOCUMENTO_BYTES = 15 * 1024 * 1024;

/** Data `YYYY-MM-DD` do Portal, ou nulo. */
const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}/)
  .nullable();

/** Texto opcional: o Portal manda `null`, e às vezes string vazia. */
const texto = z
  .string()
  .nullable()
  .transform((v) => (v && v.trim() ? v.trim() : null));

export const opdSchema = z.object({
  numero_opd: z.string(),
  tipo_produto: z.string().nullable().catch(null),
  finalizada: z.boolean(),
  finalizada_em: z.string().nullable(),
  modelo: texto,
  cliente: z
    .object({
      crm_id: z.number(),
      razao_social: texto,
      nome_fantasia: texto,
      cpf_cnpj: texto,
      email: texto,
      telefone: texto,
    })
    .nullable(),
  equipamento: z
    .object({
      codigo: z.string().min(1),
      numero_serie: texto,
      tipo: texto,
      modelo: texto,
      local_instalacao: texto,
      municipio: texto,
      estado: texto,
      situacao: z.string(),
      instalado_em: dataIso,
      garantia_ate: dataIso,
    })
    .nullable(),
  documentos: z.array(
    z.object({
      arquivo_id: z.number().int().positive(),
      categoria: z.enum(["CIVIL", "ELETRICO", "HIDRAULICO"]),
      filename: z.string().min(1),
      mime_type: z.string(),
      tamanho: z.number().int().nonnegative(),
    }),
  ),
});

export type OpdPortal = z.infer<typeof opdSchema>;
export type DocumentoPortal = OpdPortal["documentos"][number];

/**
 * Por que a OPD não pode virar equipamento do cliente — ou `null` se pode.
 *
 * Cada motivo diz o que falta *no Portal*, porque é lá que se resolve: o
 * painel mostra o texto ao comercial, que completa o cadastro e sincroniza de
 * novo.
 */
export function motivoPendencia(opd: OpdPortal): string | null {
  const instalado = opd.equipamento?.situacao === "INSTALADO";

  if (!opd.finalizada && !instalado) {
    return "A OPD ainda não foi finalizada no Portal.";
  }
  if (!opd.equipamento) {
    return "A OPD não tem equipamento cadastrado no módulo de Serviços do Portal.";
  }
  if (!opd.cliente) {
    return "O equipamento não está vinculado a um cliente do CRM no Portal.";
  }

  const cnpj = apenasDigitos(opd.cliente.cpf_cnpj ?? "");
  if (!opd.cliente.email && !cnpj) {
    return "O cliente no CRM do Portal não tem e-mail nem CPF/CNPJ.";
  }

  return null;
}

/** Nome que o cliente vê na lista de equipamentos. */
export function nomeDoEquipamento(opd: OpdPortal): string {
  const modelo = opd.modelo ?? opd.equipamento?.modelo;
  if (modelo) return modelo;

  const tipo = (opd.tipo_produto ?? opd.equipamento?.tipo ?? "").trim();
  if (!tipo) return "Equipamento PILI";
  return tipo.charAt(0).toUpperCase() + tipo.slice(1).toLowerCase();
}

/** "Local de instalação — Cidade/UF", com o que houver. */
export function enderecoInstalado(
  eq: NonNullable<OpdPortal["equipamento"]>,
): string | null {
  const cidade = [eq.municipio, eq.estado?.toUpperCase()]
    .filter(Boolean)
    .join("/");
  const partes = [eq.local_instalacao, cidade].filter(Boolean);
  return partes.length ? partes.join(" — ") : null;
}

/**
 * Data do Portal como instante. Meio-dia em Brasília: o dia exibido é o mesmo
 * em qualquer fuso em que o servidor rode.
 */
export function dataDoPortal(valor: string | null): Date | null {
  if (!valor) return null;
  const dia = valor.slice(0, 10);
  const data = new Date(`${dia}T12:00:00-03:00`);
  return Number.isNaN(data.getTime()) ? null : data;
}

/** Nome do cliente como a conta do site guarda. */
export function nomeDoCliente(
  cliente: NonNullable<OpdPortal["cliente"]>,
): string {
  return cliente.nome_fantasia ?? cliente.razao_social ?? "Cliente PILI";
}

/** Título do documento: o nome do arquivo sem a extensão. */
export function tituloDoDocumento(filename: string): string {
  const semExtensao = filename.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
  return semExtensao || filename;
}

/** O documento pode ser gravado? Confere o que o Portal declarou. */
export function documentoAceito(doc: DocumentoPortal): boolean {
  return (
    (MIME_DOCUMENTO as readonly string[]).includes(doc.mime_type) &&
    doc.tamanho <= MAX_DOCUMENTO_BYTES
  );
}
