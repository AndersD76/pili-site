import "server-only";
import { z } from "zod";
import {
  MAX_DOCUMENTO_BYTES,
  opdSchema,
  type OpdPortal,
} from "./contrato";
import { CABECALHO_SEGREDO, segredoIntegracao, urlPortal } from "./segredo";

/**
 * Chamadas do site ao Portal Pili. Todas levam o segredo da integração; o
 * Portal só entrega desenhos que pertencem à OPD pedida.
 */

/** Falha de comunicação: vale tentar de novo mais tarde. */
export class PortalIndisponivel extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "PortalIndisponivel";
  }
}

const TIMEOUT_JSON_MS = 15_000;
const TIMEOUT_ARQUIVO_MS = 60_000;

function configuracao() {
  const base = urlPortal();
  const segredo = segredoIntegracao();
  if (!base || !segredo) {
    throw new PortalIndisponivel(
      "Integração com o Portal Pili não configurada (PORTAL_PILI_URL e PORTAL_PILI_INTEGRACAO_SEGREDO).",
    );
  }
  return { base, segredo };
}

async function chamar(caminho: string, timeoutMs: number): Promise<Response> {
  const { base, segredo } = configuracao();
  try {
    return await fetch(`${base}${caminho}`, {
      headers: { [CABECALHO_SEGREDO]: segredo },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    const motivo = err instanceof Error ? err.message : String(err);
    throw new PortalIndisponivel(`Portal Pili não respondeu: ${motivo}`);
  }
}

async function falha(resposta: Response, oQue: string): Promise<never> {
  const detalhe = await resposta.text().catch(() => "");
  throw new PortalIndisponivel(
    `Portal Pili recusou ${oQue}: HTTP ${resposta.status}. ${detalhe.slice(0, 200)}`,
  );
}

/** A OPD como o Portal a vê agora, ou `null` se ela não existe lá. */
export async function buscarOpd(numero: string): Promise<OpdPortal | null> {
  const resposta = await chamar(
    `/api/integracao/site/opds/${encodeURIComponent(numero)}`,
    TIMEOUT_JSON_MS,
  );
  if (resposta.status === 404) return null;
  if (!resposta.ok) return falha(resposta, `a OPD ${numero}`);

  const parsed = opdSchema.safeParse(await resposta.json());
  if (!parsed.success) {
    // Contrato quebrado: o Portal mudou o formato. Repetir não resolve, mas a
    // mensagem precisa chegar ao painel para alguém corrigir.
    throw new PortalIndisponivel(
      `Resposta do Portal fora do formato esperado: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")} ${i.message}`)
        .join("; ")}`,
    );
  }
  return parsed.data;
}

/** Bytes de um desenho da OPD. */
export async function baixarArquivo(
  numero: string,
  arquivoId: number,
): Promise<{ dados: Buffer; mimeType: string }> {
  const resposta = await chamar(
    `/api/integracao/site/opds/${encodeURIComponent(numero)}/arquivos/${arquivoId}`,
    TIMEOUT_ARQUIVO_MS,
  );
  if (!resposta.ok) return falha(resposta, `o arquivo ${arquivoId}`);

  const declarado = Number(resposta.headers.get("content-length") ?? 0);
  if (declarado > MAX_DOCUMENTO_BYTES) {
    throw new PortalIndisponivel(`Arquivo ${arquivoId} grande demais.`);
  }

  const dados = Buffer.from(await resposta.arrayBuffer());
  if (dados.length > MAX_DOCUMENTO_BYTES) {
    throw new PortalIndisponivel(`Arquivo ${arquivoId} grande demais.`);
  }

  const mimeType = (resposta.headers.get("content-type") ?? "")
    .split(";")[0]!
    .trim();
  return { dados, mimeType };
}

const listaSchema = z.object({
  opds: z.array(
    z.object({ numero_opd: z.string(), finalizada_em: z.string().nullable() }),
  ),
});

/** Todas as OPDs já finalizadas no Portal — usado uma vez, na importação. */
export async function listarOpdsFinalizadas(): Promise<string[]> {
  const resposta = await chamar(
    "/api/integracao/site/opds?finalizadas=1",
    TIMEOUT_JSON_MS,
  );
  if (!resposta.ok) return falha(resposta, "a lista de OPDs");

  const parsed = listaSchema.safeParse(await resposta.json());
  if (!parsed.success) {
    throw new PortalIndisponivel("Lista de OPDs fora do formato esperado.");
  }
  return parsed.data.opds.map((o) => o.numero_opd);
}
