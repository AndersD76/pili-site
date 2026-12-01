import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * `aplicarSnapshot` contra um Postgres de verdade, com as migrations
 * aplicadas. Só roda com `TEST_DATABASE_URL` apontando para um banco
 * descartável — nunca o de produção: o teste cria e apaga linhas.
 *
 *   TEST_DATABASE_URL=postgresql://... pnpm vitest run aplicar.integracao
 */
const URL_TESTE = process.env.TEST_DATABASE_URL;

// Banco de verdade, com transação e vários comandos: 5 s não bastam.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

vi.mock("server-only", () => ({}));
vi.mock("./portal-api", () => {
  class PortalIndisponivel extends Error {}
  class ArquivoAusente extends Error {}
  return {
    PortalIndisponivel,
    ArquivoAusente,
    baixarArquivo: vi.fn(async (_codigo: string, arquivoId: string) => {
      if (arquivoId === "sumiu") throw new ArquivoAusente("não encontrado");
      return { dados: Buffer.from(`conteudo-${arquivoId}`), mimeType: "application/pdf" };
    }),
  };
});

describe.skipIf(!URL_TESTE)("aplicarSnapshot (banco de teste)", () => {
  let mod: typeof import("./aplicar");
  let contrato: typeof import("./contrato");
  let db: typeof import("@/lib/db").db;

  const CODIGO = "EQ-990001";
  const EMAIL = "integracao.teste@exemplo.com.br";
  const CNPJ = "11222333000181";

  function snapshot(parcial: Record<string, unknown> = {}) {
    return contrato.snapshotSchema.parse({
      codigo: CODIGO,
      numero_serie: "TB-TESTE-1",
      numero_opd: "9992026",
      produto: { tipo: "TOMBADOR", tamanho: "21 m", modelo: null, descricao: "Tombador 21 m" },
      local_instalacao: "Unidade teste",
      municipio: "Erechim",
      estado: "RS",
      situacao: "INSTALADO",
      instalado_em: "2026-11-10",
      garantia_inicio: "2026-11-10",
      garantia_ate: "2027-11-10",
      entrega_tecnica: {
        ticket_number: "MT-1",
        aceite_em: "2026-11-12T12:00:00Z",
        representante_nome: "Representante",
        condicionada: true,
        condicao: "Proteção pendente",
      },
      cliente: {
        crm_id: 1,
        razao_social: "Cliente Teste Ltda",
        nome_fantasia: "Cliente Teste",
        cpf_cnpj: CNPJ,
        email: EMAIL,
        telefone: null,
        municipio: null,
        estado: null,
      },
      documentos: [
        { arquivo_id: "a1", categoria: "CIVIL", titulo: "Base", filename: "base.pdf", mime_type: "application/pdf", tamanho: 12 },
        { arquivo_id: "sumiu", categoria: "MANUAL", titulo: null, filename: "manual.pdf", mime_type: "application/pdf", tamanho: 10 },
      ],
      manutencoes: [
        {
          ticket_id: 990001,
          ticket_number: "AS-1",
          tipo: "MANUTENCAO",
          tipo_legivel: "Manutenção",
          status: "AGENDADO",
          status_legivel: "Agendado",
          descricao: null,
          aberto_em: "2026-11-20T10:00:00Z",
          agendado_para: "2026-11-25",
          concluido_em: null,
          tecnico: null,
          servico_realizado: null,
          pecas_substituidas: null,
          chamado_site_id: null,
        },
      ],
      preventiva: { periodicidade_meses: 6, proximo_vencimento: "2027-05-10", ultima_execucao: null },
      avisos: [
        { chave: "p1", tipo: "PREVENTIVA", nivel: "ATENCAO", titulo: "Preventiva", mensagem: "m", data: "2026-11-20", link: null },
        { chave: "g1", tipo: "GARANTIA", nivel: "INFO", titulo: "Garantia", mensagem: "m", data: "2026-11-20", link: null },
      ],
      atualizado_em: "2026-11-20T10:00:00Z",
      ...parcial,
    });
  }

  async function limpar() {
    await db.clientEquipment.deleteMany({ where: { portalCodigo: CODIGO } });
    await db.user.deleteMany({ where: { email: EMAIL } });
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_TESTE;
    db = (await import("@/lib/db")).db;
    mod = await import("./aplicar");
    contrato = await import("./contrato");
    await limpar();
  });

  afterAll(async () => {
    await limpar();
    await db.$disconnect();
  });

  it("cria conta sem senha, equipamento, documento, atendimento e avisos", async () => {
    const r = await mod.aplicarSnapshot(snapshot());
    expect(r.contaCriada).toBe(true);
    expect(r.observacoes.join(" ")).toMatch(/manual\.pdf/);

    const user = await db.user.findUniqueOrThrow({ where: { id: r.userId } });
    expect(user).toMatchObject({ role: "CLIENTE", passwordHash: null, mustChangePassword: true, cpfCnpj: CNPJ });

    const eq = await db.clientEquipment.findUniqueOrThrow({
      where: { portalCodigo: CODIGO },
      include: { documents: true, portalManutencoes: true, avisos: true },
    });
    expect(eq).toMatchObject({
      serialNumber: "TB-TESTE-1",
      productName: "Tombador 21 m",
      nr12Condicao: "Proteção pendente",
      preventivaMeses: 6,
      removidoNoPortalEm: null,
    });
    expect(eq.documents.map((d) => d.origemArquivoId)).toEqual(["a1"]);
    expect(eq.portalManutencoes).toHaveLength(1);
    expect(eq.avisos).toHaveLength(2);
  });

  it("é idempotente e segue o Portal: aviso que sumiu vira resolvido, chamado do site anda", async () => {
    const eq = await db.clientEquipment.findUniqueOrThrow({ where: { portalCodigo: CODIGO } });
    const chamado = await db.maintenanceRequest.create({
      data: {
        equipmentId: eq.id,
        userId: eq.userId,
        type: "CORRETIVA",
        urgency: "ALTA",
        description: "Teste de integração",
        contactName: "Contato",
        contactPhone: "54999990000",
      },
    });

    await mod.aplicarSnapshot(snapshot());
    const s = snapshot({
      avisos: [
        { chave: "p1", tipo: "PREVENTIVA", nivel: "URGENTE", titulo: "Preventiva vencida", mensagem: "m", data: "2026-11-20", link: null },
      ],
      manutencoes: [
        {
          ticket_id: 990002,
          ticket_number: "AS-2",
          tipo: "MANUTENCAO",
          tipo_legivel: "Manutenção",
          status: "CONCLUIDO",
          status_legivel: "Concluído",
          descricao: "Do site",
          aberto_em: "2026-11-21T10:00:00Z",
          agendado_para: null,
          concluido_em: "2026-11-22T10:00:00Z",
          tecnico: "Técnico",
          servico_realizado: "Troca",
          pecas_substituidas: null,
          chamado_site_id: chamado.id,
        },
      ],
    });
    const r = await mod.aplicarSnapshot(s);
    expect(r.contaCriada).toBe(false);

    const depois = await db.clientEquipment.findUniqueOrThrow({
      where: { portalCodigo: CODIGO },
      include: { documents: true, portalManutencoes: true, avisos: true },
    });
    expect(depois.documents).toHaveLength(1);
    expect(depois.portalManutencoes.map((m) => m.portalTicketId)).toEqual([990002]);
    const avisos = Object.fromEntries(depois.avisos.map((a) => [a.chave, a]));
    expect(avisos.p1).toMatchObject({ nivel: "URGENTE", resolvidoEm: null });
    expect(avisos.g1!.resolvidoEm).not.toBeNull();

    const atualizado = await db.maintenanceRequest.findUniqueOrThrow({ where: { id: chamado.id } });
    expect(atualizado).toMatchObject({
      status: "CONCLUIDA",
      portalTicketId: 990002,
      portalTicketNumber: "AS-2",
    });
  });

  it("conta existente pelo CNPJ não tem e-mail nem senha trocados", async () => {
    await db.user.update({
      where: { email: EMAIL },
      data: { passwordHash: "hash-do-cliente", mustChangePassword: false },
    });
    const r = await mod.aplicarSnapshot(
      snapshot({
        cliente: {
          crm_id: 1,
          razao_social: "Cliente Teste Ltda",
          nome_fantasia: null,
          cpf_cnpj: CNPJ,
          email: "outro.email@exemplo.com.br",
          telefone: null,
          municipio: null,
          estado: null,
        },
      }),
    );
    const user = await db.user.findUniqueOrThrow({ where: { id: r.userId } });
    expect(user).toMatchObject({ email: EMAIL, passwordHash: "hash-do-cliente", mustChangePassword: false });
  });

  it("404 do Portal esconde o equipamento sem apagar", async () => {
    expect(await mod.marcarRemovido(CODIGO)).toBe(1);
    expect(await mod.marcarRemovido(CODIGO)).toBe(0);
    const eq = await db.clientEquipment.findUniqueOrThrow({ where: { portalCodigo: CODIGO } });
    expect(eq.removidoNoPortalEm).not.toBeNull();

    await mod.aplicarSnapshot(snapshot());
    const volta = await db.clientEquipment.findUniqueOrThrow({ where: { portalCodigo: CODIGO } });
    expect(volta.removidoNoPortalEm).toBeNull();
  });
});
