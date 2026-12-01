import "server-only";
import type { DocumentType, SincronizacaoStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { apenasDigitos, mascaraDocumento } from "@/lib/documento";
import { isUniqueConstraintError, logError } from "@/lib/prisma-errors";
import {
  dataDoPortal,
  documentoAceito,
  enderecoInstalado,
  motivoPendencia,
  nomeDoCliente,
  nomeDoEquipamento,
  tituloDoDocumento,
  type OpdPortal,
} from "./contrato";
import { baixarArquivo, buscarOpd, PortalIndisponivel } from "./portal-api";

/**
 * Traz uma OPD do Portal Pili para o portal do cliente.
 *
 * Idempotente: a OPD é a chave (`ClientEquipment.opdNumero`), e cada desenho
 * é reconhecido pelo id do arquivo no Portal. Receber o mesmo aviso duas vezes
 * — o Portal reenvia quando não tem confirmação — só atualiza o que mudou.
 *
 * O Portal é a fonte: o que ele diz sobre o equipamento (dono, local, datas de
 * instalação e garantia) sobrescreve o que está aqui, e um desenho retirado da
 * OPD sai também do portal do cliente.
 */

export type ResultadoSincronizacao = {
  status: SincronizacaoStatus;
  motivo: string | null;
  contaCriada: boolean;
};

type Evento = "OPD_FINALIZADA" | "EQUIPAMENTO_INSTALADO" | "MANUAL";

/** Erro de dado, não de rede: repetir não resolve. */
class Pendencia extends Error {}

async function registrar(
  numeroOpd: string,
  evento: Evento,
  dados: {
    status: SincronizacaoStatus;
    motivo: string | null;
    clienteNome?: string | null;
    userId?: string | null;
    equipmentId?: string | null;
    contaCriada?: boolean;
  },
) {
  await db.sincronizacaoOpd.upsert({
    where: { numeroOpd },
    create: { numeroOpd, ultimoEvento: evento, tentativas: 1, ...dados },
    update: {
      ultimoEvento: evento,
      tentativas: { increment: 1 },
      status: dados.status,
      motivo: dados.motivo,
      ...(dados.clienteNome !== undefined && { clienteNome: dados.clienteNome }),
      ...(dados.userId !== undefined && { userId: dados.userId }),
      ...(dados.equipmentId !== undefined && { equipmentId: dados.equipmentId }),
      // Uma vez criada aqui, a conta continua marcada: o comercial ainda pode
      // não ter repassado a senha quando a OPD for sincronizada de novo.
      ...(dados.contaCriada && { contaCriada: true }),
    },
  });
}

/**
 * Encontra a conta do cliente pelo CPF/CNPJ e, se não houver, pelo e-mail. Cria
 * uma conta sem senha quando nenhuma existe — o comercial gera a senha
 * provisória no painel e repassa.
 */
async function contaDoCliente(
  cliente: NonNullable<OpdPortal["cliente"]>,
): Promise<{ userId: string; criada: boolean }> {
  const digitos = apenasDigitos(cliente.cpf_cnpj ?? "");
  const email = cliente.email?.toLowerCase().trim() || null;

  // CPF/CNPJ primeiro: é o que identifica a empresa. Contas antigas podem ter
  // o número gravado com máscara, então procura nas duas formas.
  const porDocumento = digitos
    ? await db.user.findFirst({
        where: { cpfCnpj: { in: [digitos, mascaraDocumento(digitos)] } },
        select: { id: true, role: true },
        orderBy: { createdAt: "asc" },
      })
    : null;
  const existente =
    porDocumento ??
    (email
      ? await db.user.findUnique({
          where: { email },
          select: { id: true, role: true },
        })
      : null);

  if (existente) {
    if (existente.role !== "CLIENTE") {
      throw new Pendencia(
        "O e-mail ou CNPJ do cliente pertence a uma conta da equipe PILI no site. Corrija o cadastro do cliente no CRM do Portal.",
      );
    }
    return { userId: existente.id, criada: false };
  }

  if (!email) {
    throw new Pendencia(
      "O cliente não tem conta no site e o CRM do Portal não tem e-mail dele para criar uma.",
    );
  }

  try {
    const user = await db.user.create({
      data: {
        email,
        name: nomeDoCliente(cliente),
        company: cliente.razao_social ?? nomeDoCliente(cliente),
        cpfCnpj: digitos || null,
        phone: cliente.telefone,
        role: "CLIENTE",
        // Sem senha: o login recusa até o comercial gerar a provisória.
        passwordHash: null,
        mustChangePassword: true,
      },
      select: { id: true },
    });
    return { userId: user.id, criada: true };
  } catch (err) {
    // Duas sincronizações do mesmo cliente ao mesmo tempo: a outra criou.
    if (isUniqueConstraintError(err)) {
      const user = await db.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (user) return { userId: user.id, criada: false };
    }
    throw err;
  }
}

/** Baixa os desenhos novos e retira os que saíram da OPD. */
async function sincronizarDocumentos(
  numeroOpd: string,
  equipmentId: string,
  documentos: OpdPortal["documentos"],
) {
  const aceitos = documentos.filter(documentoAceito);
  const idsNoPortal = new Set(aceitos.map((d) => String(d.arquivo_id)));

  const existentes = await db.equipmentDocument.findMany({
    where: { equipmentId, origemArquivoId: { not: null } },
    select: { id: true, origemArquivoId: true, type: true },
  });
  const jaTem = new Map(existentes.map((d) => [d.origemArquivoId!, d]));

  // Downloads fora de transação: rede lenta não pode segurar o banco. Se um
  // falhar, nada desta OPD é apagado e o reenvio do Portal completa depois.
  const novos: {
    doc: (typeof aceitos)[number];
    dados: Buffer;
    mimeType: string;
  }[] = [];
  for (const doc of aceitos) {
    if (jaTem.has(String(doc.arquivo_id))) continue;
    const { dados, mimeType } = await baixarArquivo(numeroOpd, doc.arquivo_id);
    novos.push({ doc, dados, mimeType: mimeType || doc.mime_type });
  }

  const remover = existentes
    .filter((d) => !idsNoPortal.has(d.origemArquivoId!))
    .map((d) => d.id);

  await db.$transaction([
    ...aceitos
      .filter((doc) => {
        const atual = jaTem.get(String(doc.arquivo_id));
        return atual && atual.type !== doc.categoria;
      })
      .map((doc) =>
        db.equipmentDocument.update({
          where: {
            equipmentId_origemArquivoId: {
              equipmentId,
              origemArquivoId: String(doc.arquivo_id),
            },
          },
          data: { type: doc.categoria as DocumentType },
        }),
      ),
    ...novos.map(({ doc, dados, mimeType }) =>
      db.equipmentDocument.create({
        data: {
          equipmentId,
          origemArquivoId: String(doc.arquivo_id),
          type: doc.categoria as DocumentType,
          title: tituloDoDocumento(doc.filename),
          filename: doc.filename,
          data: dados,
          mimeType,
          size: dados.length,
        },
      }),
    ),
    db.equipmentDocument.deleteMany({ where: { id: { in: remover } } }),
  ]);
}

/**
 * Sincroniza uma OPD. Nunca deixa de registrar o resultado no painel.
 *
 * @throws PortalIndisponivel quando a falha é de comunicação — quem chamou
 *   (o aviso do Portal) responde erro para o Portal tentar de novo.
 */
export async function sincronizarOpd(
  numeroOpd: string,
  evento: Evento,
): Promise<ResultadoSincronizacao> {
  let opd: OpdPortal | null;
  try {
    opd = await buscarOpd(numeroOpd);
  } catch (err) {
    await registrar(numeroOpd, evento, {
      status: "ERRO",
      motivo: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }

  if (!opd) {
    const motivo = "A OPD não existe no Portal.";
    await registrar(numeroOpd, evento, { status: "PENDENTE", motivo });
    return { status: "PENDENTE", motivo, contaCriada: false };
  }

  const clienteNome = opd.cliente ? nomeDoCliente(opd.cliente) : null;
  const pendente = motivoPendencia(opd);
  if (pendente) {
    await registrar(numeroOpd, evento, {
      status: "PENDENTE",
      motivo: pendente,
      clienteNome,
    });
    return { status: "PENDENTE", motivo: pendente, contaCriada: false };
  }

  // `motivoPendencia` garantiu os dois.
  const cliente = opd.cliente!;
  const eq = opd.equipamento!;

  let contaCriada = false;
  let userId: string | undefined;
  let equipmentId: string | undefined;

  try {
    const conta = await contaDoCliente(cliente);
    userId = conta.userId;
    contaCriada = conta.criada;

    const dados = {
      userId,
      serialNumber: eq.codigo,
      productName: nomeDoEquipamento(opd),
      tipoProduto: opd.tipo_produto,
      installedAt: dataDoPortal(eq.instalado_em),
      installedAddress: enderecoInstalado(eq),
      warrantyEndsAt: dataDoPortal(eq.garantia_ate),
      sincronizadoEm: new Date(),
    };

    const equipamento = await db.clientEquipment
      .upsert({
        where: { opdNumero: numeroOpd },
        create: { opdNumero: numeroOpd, ...dados },
        update: dados,
        select: { id: true },
      })
      .catch((err: unknown) => {
        if (isUniqueConstraintError(err)) {
          throw new Pendencia(
            `O código ${eq.codigo} já está em outro equipamento do site, de outra OPD. Confira o cadastro no Portal.`,
          );
        }
        throw err;
      });
    equipmentId = equipamento.id;

    await sincronizarDocumentos(numeroOpd, equipamento.id, opd.documentos);
  } catch (err) {
    if (err instanceof Pendencia) {
      await registrar(numeroOpd, evento, {
        status: "PENDENTE",
        motivo: err.message,
        clienteNome,
        userId: userId ?? null,
        equipmentId: equipmentId ?? null,
        contaCriada,
      });
      return { status: "PENDENTE", motivo: err.message, contaCriada };
    }

    if (!(err instanceof PortalIndisponivel)) logError("INTEGRACAO_OPD", err);
    await registrar(numeroOpd, evento, {
      status: "ERRO",
      motivo:
        err instanceof PortalIndisponivel
          ? err.message
          : "Erro inesperado ao gravar. Veja os logs do site.",
      clienteNome,
      userId: userId ?? null,
      equipmentId: equipmentId ?? null,
      contaCriada,
    });
    throw err;
  }

  await registrar(numeroOpd, evento, {
    status: "SINCRONIZADA",
    motivo: null,
    clienteNome,
    userId,
    equipmentId,
    contaCriada,
  });
  return { status: "SINCRONIZADA", motivo: null, contaCriada };
}
