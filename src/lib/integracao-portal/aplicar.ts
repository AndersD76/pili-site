import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isUniqueConstraintError } from "@/lib/prisma-errors";
import { chavesDoCliente, decidirConta } from "./conta";
import {
  categoriaDocumento,
  condicaoNr12,
  dataDoPortal,
  enderecoInstalado,
  nomeDoCliente,
  nomeDoEquipamento,
  statusDoChamado,
  tituloDoDocumento,
  type DocumentoPortal,
  type Snapshot,
} from "./contrato";
import { normalizarAviso, planejarAvisos, planejarDocumentos } from "./diff";
import { ArquivoAusente, baixarArquivo } from "./portal-api";

/**
 * Grava no site o snapshot de um equipamento do Portal Pili.
 *
 * Idempotente: o código `EQ-` é a chave do equipamento, o id do ticket a de
 * cada atendimento, `(equipamento, chave)` a de cada aviso e o id do arquivo
 * a de cada documento. Receber o mesmo snapshot duas vezes não muda nada.
 *
 * O Portal é a fonte: dono, local, datas, plano de preventiva, atendimentos e
 * avisos daqui seguem o que ele disser. A conta do cliente é a exceção — o
 * e-mail e a senha de uma conta existente nunca são tocados.
 */

/** Falta dado no Portal: repetir não resolve, alguém precisa corrigir lá. */
export class Pendencia extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "Pendencia";
  }
}

export interface ResultadoAplicacao {
  equipmentId: string;
  userId: string;
  contaCriada: boolean;
  /** Avisos para o log (documento ignorado, arquivo sumido). */
  observacoes: string[];
}

type Tx = Prisma.TransactionClient;

/** A transação só mexe em linhas; os arquivos são baixados depois dela. */
const TIMEOUT_TRANSACAO_MS = 30_000;

/* ---------- conta ---------- */

async function contaDoCliente(
  tx: Tx,
  s: Snapshot,
): Promise<{ userId: string; criada: boolean }> {
  const chaves = chavesDoCliente(s.cliente);

  const porDocumento = chaves.documento
    ? await tx.user.findFirst({
        where: { role: "CLIENTE", cpfCnpj: { in: chaves.documentoFormas } },
        select: { id: true, role: true },
        orderBy: { createdAt: "asc" },
      })
    : null;
  const porEmail =
    !porDocumento && chaves.email
      ? await tx.user.findUnique({
          where: { email: chaves.email },
          select: { id: true, role: true },
        })
      : null;

  const decisao = decidirConta(chaves, porDocumento, porEmail);

  if (decisao.tipo === "PENDENTE") throw new Pendencia(decisao.motivo);

  if (decisao.tipo === "CRIAR") {
    const user = await tx.user.create({
      data: {
        email: decisao.email,
        name: nomeDoCliente(s.cliente),
        company: s.cliente.razao_social.trim() || nomeDoCliente(s.cliente),
        cpfCnpj: chaves.documento,
        phone: s.cliente.telefone,
        role: "CLIENTE",
        // Sem senha: o login recusa até a equipe mandar o acesso pelo painel.
        passwordHash: null,
        mustChangePassword: true,
      },
      select: { id: true },
    });
    return { userId: user.id, criada: true };
  }

  // Conta existente: só completa o que está em branco. E-mail e senha são do
  // cliente — trocar aqui o tiraria da própria conta.
  const atual = await tx.user.findUniqueOrThrow({
    where: { id: decisao.userId },
    select: { company: true, cpfCnpj: true, phone: true },
  });
  const completar: Prisma.UserUpdateInput = {};
  if (!atual.company && s.cliente.razao_social.trim()) {
    completar.company = s.cliente.razao_social.trim();
  }
  if (!atual.cpfCnpj && chaves.documento) completar.cpfCnpj = chaves.documento;
  if (!atual.phone && s.cliente.telefone) completar.phone = s.cliente.telefone;
  if (Object.keys(completar).length > 0) {
    await tx.user.update({ where: { id: decisao.userId }, data: completar });
  }
  return { userId: decisao.userId, criada: false };
}

/* ---------- equipamento ---------- */

/**
 * Registro do site para este código: pelo `portalCodigo` ou, na primeira vez,
 * um cadastrado à mão com o código como número de série.
 */
async function equipamentoExistente(codigo: string) {
  const select = {
    id: true,
    documents: {
      where: { origemArquivoId: { not: null } },
      select: { id: true, origemArquivoId: true, size: true },
    },
  } as const;

  return (
    (await db.clientEquipment.findUnique({
      where: { portalCodigo: codigo },
      select,
    })) ??
    (await db.clientEquipment.findFirst({
      where: { serialNumber: codigo, portalCodigo: null },
      select,
    }))
  );
}

/**
 * Número de série exibido: o do Portal quando existe e está livre; senão o
 * próprio código, que é único por construção.
 */
async function numeroDeSerie(
  tx: Tx,
  s: Snapshot,
  equipmentId: string | null,
): Promise<string> {
  for (const candidato of [s.numero_serie, s.codigo]) {
    if (!candidato) continue;
    const dono = await tx.clientEquipment.findUnique({
      where: { serialNumber: candidato },
      select: { id: true },
    });
    if (!dono || dono.id === equipmentId) return candidato;
  }
  throw new Pendencia(
    `O código ${s.codigo} já é número de série de outro equipamento do site. Confira o cadastro no Portal.`,
  );
}

function dadosDoEquipamento(s: Snapshot, userId: string, agora: Date) {
  return {
    userId,
    productName: nomeDoEquipamento(s),
    installedAt: dataDoPortal(s.instalado_em),
    installedAddress: enderecoInstalado(s),
    warrantyEndsAt: dataDoPortal(s.garantia_ate),
    portalCodigo: s.codigo,
    opdNumero: s.numero_opd,
    tipo: s.produto.tipo,
    tamanho: s.produto.tamanho,
    modelo: s.produto.modelo,
    situacao: s.situacao,
    municipio: s.municipio,
    estado: s.estado?.toUpperCase() ?? null,
    garantiaInicio: dataDoPortal(s.garantia_inicio),
    entregaTecnicaEm: dataDoPortal(s.entrega_tecnica?.aceite_em),
    entregaTicket: s.entrega_tecnica?.ticket_number ?? null,
    entregaRepresentante: s.entrega_tecnica?.representante_nome ?? null,
    nr12Condicao: condicaoNr12(s),
    preventivaMeses: s.preventiva?.periodicidade_meses ?? null,
    preventivaProxima: dataDoPortal(s.preventiva?.proximo_vencimento),
    preventivaUltima: dataDoPortal(s.preventiva?.ultima_execucao),
    removidoNoPortalEm: null,
    sincronizadoEm: agora,
  };
}

/* ---------- atendimentos ---------- */

async function gravarManutencoes(
  tx: Tx,
  s: Snapshot,
  equipmentId: string,
  userId: string,
  agora: Date,
) {
  const ids: number[] = [];

  for (const m of s.manutencoes) {
    ids.push(m.ticket_id);
    const dados = {
      equipmentId,
      number: m.ticket_number,
      tipo: m.tipo,
      tipoLegivel: m.tipo_legivel ?? m.tipo,
      status: m.status,
      statusLegivel: m.status_legivel ?? m.status,
      descricao: m.descricao,
      abertoEm: dataDoPortal(m.aberto_em) ?? agora,
      agendadoPara: dataDoPortal(m.agendado_para),
      concluidoEm: dataDoPortal(m.concluido_em),
      tecnico: m.tecnico,
      servicoRealizado: m.servico_realizado,
      pecasSubstituidas: m.pecas_substituidas,
      chamadoSiteId: m.chamado_site_id,
    };
    await tx.portalMaintenance.upsert({
      where: { portalTicketId: m.ticket_id },
      create: { portalTicketId: m.ticket_id, ...dados },
      update: dados,
    });

    // O chamado que o cliente abriu aqui passa a andar com o ticket do
    // Portal. Só chamados do próprio dono: o id vem de fora.
    if (m.chamado_site_id) {
      await tx.maintenanceRequest.updateMany({
        where: { id: m.chamado_site_id, userId },
        data: {
          status: statusDoChamado(m.status),
          portalTicketId: m.ticket_id,
          portalTicketNumber: m.ticket_number,
        },
      });
    }
  }

  // O snapshot traz o histórico completo: o que não veio saiu do Portal.
  await tx.portalMaintenance.deleteMany({
    where: { equipmentId, portalTicketId: { notIn: ids } },
  });
}

/* ---------- avisos ---------- */

async function gravarAvisos(
  tx: Tx,
  s: Snapshot,
  equipmentId: string,
  userId: string,
  agora: Date,
) {
  // Se o equipamento mudou de dono, os avisos vão junto.
  await tx.customerNotice.updateMany({
    where: { equipmentId, NOT: { userId } },
    data: { userId },
  });

  const existentes = await tx.customerNotice.findMany({
    where: { equipmentId },
    select: {
      id: true,
      chave: true,
      nivel: true,
      titulo: true,
      mensagem: true,
      resolvidoEm: true,
    },
  });
  const plano = planejarAvisos(
    existentes,
    s.avisos.map((a) => normalizarAviso(a, dataDoPortal, agora)),
  );

  if (plano.criar.length > 0) {
    await tx.customerNotice.createMany({
      data: plano.criar.map((a) => ({ ...a, userId, equipmentId })),
    });
  }
  for (const u of plano.atualizar) {
    await tx.customerNotice.update({
      where: { id: u.id },
      data: {
        ...u.aviso,
        ...(u.reabrir && { resolvidoEm: null }),
        ...(u.zerarLido && { lidoEm: null }),
      },
    });
  }
  if (plano.resolver.length > 0) {
    await tx.customerNotice.updateMany({
      where: { id: { in: plano.resolver } },
      data: { resolvidoEm: agora },
    });
  }
}

/* ---------- documentos ---------- */

async function gravarDocumento(
  equipmentId: string,
  doc: DocumentoPortal,
  dados: Buffer,
  mimeType: string,
) {
  const meta = {
    type: categoriaDocumento(doc.categoria)!,
    title: tituloDoDocumento(doc),
    filename: doc.filename,
    data: dados,
    mimeType,
    size: dados.length,
  };
  await db.equipmentDocument.upsert({
    where: {
      equipmentId_origemArquivoId: {
        equipmentId,
        origemArquivoId: doc.arquivo_id,
      },
    },
    create: { equipmentId, origemArquivoId: doc.arquivo_id, ...meta },
    update: meta,
  });
}

/* ---------- aplicar ---------- */

async function aplicarUmaVez(s: Snapshot): Promise<ResultadoAplicacao> {
  const agora = new Date();
  const existente = await equipamentoExistente(s.codigo);
  const plano = planejarDocumentos(
    (existente?.documents ?? []).map((d) => ({
      id: d.id,
      origemArquivoId: d.origemArquivoId!,
      size: d.size,
    })),
    s.documentos,
  );
  const observacoes = plano.ignorados.map(
    (i) => `Documento "${i.doc.filename}" ignorado: ${i.motivo}.`,
  );

  const { equipmentId, userId, contaCriada } = await db.$transaction(
    async (tx) => {
      const conta = await contaDoCliente(tx, s);
      const dados = {
        ...dadosDoEquipamento(s, conta.userId, agora),
        serialNumber: await numeroDeSerie(tx, s, existente?.id ?? null),
      };

      const equipamento = existente
        ? await tx.clientEquipment.update({
            where: { id: existente.id },
            data: dados,
            select: { id: true },
          })
        : await tx.clientEquipment.create({ data: dados, select: { id: true } });

      // Documentos que saíram do Portal saem daqui; os que ficaram podem ter
      // mudado de título ou categoria sem mudar o arquivo.
      if (plano.remover.length > 0) {
        await tx.equipmentDocument.deleteMany({
          where: { id: { in: plano.remover }, equipmentId: equipamento.id },
        });
      }
      for (const doc of plano.manter) {
        await tx.equipmentDocument.updateMany({
          where: { equipmentId: equipamento.id, origemArquivoId: doc.arquivo_id },
          data: {
            type: categoriaDocumento(doc.categoria)!,
            title: tituloDoDocumento(doc),
            filename: doc.filename,
          },
        });
      }

      await gravarManutencoes(tx, s, equipamento.id, conta.userId, agora);
      await gravarAvisos(tx, s, equipamento.id, conta.userId, agora);

      return {
        equipmentId: equipamento.id,
        userId: conta.userId,
        contaCriada: conta.criada,
      };
    },
    { timeout: TIMEOUT_TRANSACAO_MS, maxWait: 10_000 },
  );

  // Arquivos fora da transação, um de cada vez: rede lenta não segura o banco
  // e só um arquivo ocupa memória por vez. Se um download cair, o erro sobe,
  // o Portal reenvia o aviso e a próxima rodada baixa só o que faltou.
  for (const doc of plano.baixar) {
    try {
      const { dados, mimeType } = await baixarArquivo(s.codigo, doc.arquivo_id);
      await gravarDocumento(equipmentId, doc, dados, mimeType ?? doc.mime_type);
    } catch (err) {
      if (!(err instanceof ArquivoAusente)) throw err;
      observacoes.push(`Documento "${doc.filename}": ${err.message}`);
    }
  }

  return { equipmentId, userId, contaCriada, observacoes };
}

/**
 * Aplica o snapshot. Uma segunda tentativa cobre a corrida entre dois avisos
 * do mesmo cliente ao mesmo tempo (os dois tentam criar a mesma conta).
 */
export async function aplicarSnapshot(s: Snapshot): Promise<ResultadoAplicacao> {
  try {
    return await aplicarUmaVez(s);
  } catch (err) {
    if (isUniqueConstraintError(err)) return aplicarUmaVez(s);
    throw err;
  }
}

/**
 * O Portal não entrega mais o equipamento (404): esconde a cópia do cliente,
 * sem apagar — chamados e histórico continuam aqui se ele voltar.
 *
 * @returns quantos registros foram escondidos agora (0 ou 1).
 */
export async function marcarRemovido(codigo: string): Promise<number> {
  const r = await db.clientEquipment.updateMany({
    where: { portalCodigo: codigo, removidoNoPortalEm: null },
    data: { removidoNoPortalEm: new Date(), sincronizadoEm: new Date() },
  });
  return r.count;
}
