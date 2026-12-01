/**
 * Zera o cadastro de equipamentos do portal do cliente.
 *
 * Uso:
 *   railway run node scripts/limpar-portal-cliente.mjs                   (simulação)
 *   railway run node scripts/limpar-portal-cliente.mjs --gravar          (apaga)
 *   railway run node scripts/limpar-portal-cliente.mjs --gravar --com-clientes
 *
 * O que sai:
 *   - sempre: `ClientEquipment` e o que pende dele — `EquipmentDocument` e
 *     `MaintenanceRequest` (o schema apaga em cascata; aqui é explícito).
 *   - com `--com-clientes`: também os usuários `CLIENTE` (sessões e contas
 *     OAuth vão junto por cascata). Admins e editores nunca são tocados.
 *
 * Antes de apagar, grava tudo em `scripts/backup-portal-cliente-<data>.json`,
 * inclusive o conteúdo dos documentos em base64. O arquivo tem dado pessoal
 * de cliente: está no .gitignore e deve sair da máquina assim que não for
 * mais necessário.
 *
 * Por que existe: o cadastro atual veio do sync do CRM
 * (`sync-clientes-portal.mjs`), que montou equipamentos a partir de
 * `produto_principal` e `crm_equipamentos` com números de série inventados
 * (`PILI-EQ-<id>`, `PILI-<cliente>-<n>`). A fonte passa a ser a OPD
 * finalizada no Portal Pili, que tem o equipamento real, os dados técnicos e
 * os desenhos.
 */
import { PrismaClient } from "@prisma/client";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const SCRIPT_DIR = path.resolve(import.meta.dirname);
const GRAVAR = process.argv.includes("--gravar");
const COM_CLIENTES = process.argv.includes("--com-clientes");

/**
 * Clientes que podem sair. Quem é autor de anotação em lead fica: a relação
 * `Note.author` não tem cascata, e apagar o usuário quebraria a transação.
 */
const FILTRO_CLIENTES = { role: "CLIENTE", notes: { none: {} } };

async function contar() {
  const [equipamentos, documentos, chamados, clientes, clientesAtivos] =
    await Promise.all([
      db.clientEquipment.count(),
      db.equipmentDocument.count(),
      db.maintenanceRequest.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      db.user.count({ where: FILTRO_CLIENTES }),
      db.user.count({
        where: { ...FILTRO_CLIENTES, mustChangePassword: false },
      }),
    ]);

  const naoEntregues = await db.maintenanceRequest.count({
    where: { notifiedAt: null },
  });

  return {
    equipamentos,
    documentos,
    chamados,
    naoEntregues,
    clientes,
    clientesAtivos,
  };
}

async function backup() {
  const equipamentos = await db.clientEquipment.findMany({
    include: { documents: true, maintenance: true },
  });
  const clientes = COM_CLIENTES
    ? await db.user.findMany({
        where: FILTRO_CLIENTES,
        // Sem o hash da senha: o backup serve para conferência e para
        // remontar o vínculo cliente-equipamento, não para restaurar login.
        select: {
          id: true,
          name: true,
          email: true,
          company: true,
          phone: true,
          cpfCnpj: true,
          mustChangePassword: true,
          createdAt: true,
        },
      })
    : [];

  const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
  const arquivo = path.join(SCRIPT_DIR, `backup-portal-cliente-${carimbo}.json`);
  await writeFile(
    arquivo,
    JSON.stringify(
      { geradoEm: new Date().toISOString(), equipamentos, clientes },
      // `Bytes` chega como Buffer no Prisma 5 (que o JSON vê já convertido por
      // `toJSON`) e como Uint8Array no 6; em base64 o arquivo continua legível.
      (_k, v) => {
        if (v instanceof Uint8Array) return Buffer.from(v).toString("base64");
        if (v && v.type === "Buffer" && Array.isArray(v.data)) {
          return Buffer.from(v.data).toString("base64");
        }
        return v;
      },
      2,
    ),
    "utf-8",
  );
  return arquivo;
}

async function main() {
  const antes = await contar();

  console.log(
    "Portal do cliente — limpeza" +
      (GRAVAR ? "" : "  (SIMULAÇÃO — nada será apagado)"),
  );
  console.log();
  console.log(`  equipamentos:  ${antes.equipamentos}`);
  console.log(`  documentos:    ${antes.documentos}`);
  console.log(
    `  chamados:      ${antes.chamados.reduce((s, c) => s + c._count._all, 0)}` +
      (antes.chamados.length
        ? `  (${antes.chamados.map((c) => `${c.status} ${c._count._all}`).join(", ")})`
        : ""),
  );
  if (antes.naoEntregues > 0) {
    console.log(
      `    atenção: ${antes.naoEntregues} chamado(s) nunca chegaram ao Portal Pili — só existem aqui.`,
    );
  }
  console.log(
    `  clientes:      ${antes.clientes}  (${antes.clientesAtivos} já trocaram a senha provisória)` +
      (COM_CLIENTES ? "  → serão apagados" : "  → ficam"),
  );
  console.log();

  if (!GRAVAR) {
    console.log("  simulação. rode com --gravar para apagar.");
    return;
  }

  const arquivo = await backup();
  console.log(`  backup em: ${arquivo}`);

  const resultado = await db.$transaction(async (tx) => {
    const chamados = await tx.maintenanceRequest.deleteMany({});
    const documentos = await tx.equipmentDocument.deleteMany({});
    const equipamentos = await tx.clientEquipment.deleteMany({});
    const clientes = COM_CLIENTES
      ? await tx.user.deleteMany({ where: FILTRO_CLIENTES })
      : { count: 0 };
    return { chamados, documentos, equipamentos, clientes };
  });

  console.log();
  console.log("  apagados:");
  console.log(`    equipamentos: ${resultado.equipamentos.count}`);
  console.log(`    documentos:   ${resultado.documentos.count}`);
  console.log(`    chamados:     ${resultado.chamados.count}`);
  console.log(`    clientes:     ${resultado.clientes.count}`);
}

main()
  .catch((err) => {
    console.error("Erro:", err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
