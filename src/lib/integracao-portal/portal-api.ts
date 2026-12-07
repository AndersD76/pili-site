import "server-only";
import {
  MAX_DOCUMENTO_BYTES,
  respostaListaSchema,
  respostaSnapshotSchema,
  type Snapshot,
} from "./contrato";
import { CABECALHO_SEGREDO, segredoIntegracao, urlPortal } from "./segredo";

/**
 * Chamadas do site ao Portal Pili. Todas levam o segredo da integração.
 */

/** Falha de comunicação ou de formato: vale tentar de novo mais tarde. */
export class PortalIndisponivel extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "PortalIndisponivel";
  }
}

/** O arquivo não existe mais no Portal — repetir não resolve. */
export class ArquivoAusente extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ArquivoAusente";
  }
}

const TIMEOUT_JSON_MS = 20_000;
const TIMEOUT_ARQUIVO_MS = 90_000;

async function chamar(caminho: string, timeoutMs: number): Promise<Response> {
  const segredo = segredoIntegracao();
  if (!segredo) {
    throw new PortalIndisponivel(
      "Integração com o Portal Pili não configurada (falta PORTAL_PILI_INTEGRACAO_SEGREDO).",
    );
  }
  try {
    return await fetch(`${urlPortal()}${caminho}`, {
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

async function json(resposta: Response, oQue: string): Promise<unknown> {
  try {
    return await resposta.json();
  } catch {
    throw new PortalIndisponivel(`Resposta do Portal para ${oQue} não é JSON.`);
  }
}

function caminhoEquipamento(codigo: string) {
  return `/api/integracao/site/equipamentos/${encodeURIComponent(codigo)}`;
}

/**
 * O equipamento como o Portal o vê agora, ou `null` quando o Portal diz que
 * ele não existe ou não foi entregue (404).
 */
export async function buscarSnapshot(codigo: string): Promise<Snapshot | null> {
  const resposta = await chamar(caminhoEquipamento(codigo), TIMEOUT_JSON_MS);
  if (resposta.status === 404) return null;
  if (!resposta.ok) return falha(resposta, `o equipamento ${codigo}`);

  const parsed = respostaSnapshotSchema.safeParse(
    await json(resposta, `o equipamento ${codigo}`),
  );
  if (!parsed.success) {
    // Contrato quebrado: o Portal mudou o formato. A mensagem precisa chegar
    // ao painel para alguém corrigir.
    throw new PortalIndisponivel(
      `Resposta do Portal fora do formato esperado: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")} ${i.message}`)
        .join("; ")}`,
    );
  }
  if (parsed.data.data.codigo !== codigo) {
    throw new PortalIndisponivel(
      `Portal devolveu o equipamento ${parsed.data.data.codigo} ao pedir ${codigo}.`,
    );
  }
  return parsed.data.data;
}

/** Bytes de um documento do equipamento. */
export async function baixarArquivo(
  codigo: string,
  arquivoId: string,
): Promise<{ dados: Buffer; mimeType: string | null }> {
  const resposta = await chamar(
    `${caminhoEquipamento(codigo)}/arquivos/${encodeURIComponent(arquivoId)}`,
    TIMEOUT_ARQUIVO_MS,
  );
  if (resposta.status === 404) {
    throw new ArquivoAusente(`Arquivo ${arquivoId} não encontrado no Portal.`);
  }
  if (!resposta.ok) return falha(resposta, `o arquivo ${arquivoId}`);

  const declarado = Number(resposta.headers.get("content-length") ?? 0);
  if (declarado > MAX_DOCUMENTO_BYTES) {
    throw new ArquivoAusente(`Arquivo ${arquivoId} maior que o limite.`);
  }

  let dados: Buffer;
  try {
    dados = Buffer.from(await resposta.arrayBuffer());
  } catch (err) {
    const motivo = err instanceof Error ? err.message : String(err);
    throw new PortalIndisponivel(`Download do arquivo ${arquivoId} falhou: ${motivo}`);
  }
  if (dados.length > MAX_DOCUMENTO_BYTES) {
    throw new ArquivoAusente(`Arquivo ${arquivoId} maior que o limite.`);
  }

  const mimeType =
    (resposta.headers.get("content-type") ?? "").split(";")[0]!.trim() || null;
  return { dados, mimeType };
}

/** Códigos de todos os equipamentos entregues (alterados desde `desde`). */
export async function listarEquipamentos(desde?: Date): Promise<string[]> {
  const query = desde ? `?desde=${encodeURIComponent(desde.toISOString())}` : "";
  const resposta = await chamar(
    `/api/integracao/site/equipamentos${query}`,
    TIMEOUT_JSON_MS,
  );
  if (!resposta.ok) return falha(resposta, "a lista de equipamentos");

  const parsed = respostaListaSchema.safeParse(
    await json(resposta, "a lista de equipamentos"),
  );
  if (!parsed.success) {
    throw new PortalIndisponivel("Lista de equipamentos fora do formato esperado.");
  }
  return parsed.data.data.map((e) => e.codigo);
}
