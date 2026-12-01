import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarClock,
  ClipboardCheck,
  Download,
  FileText,
  HardDrive,
  MapPin,
  ShieldCheck,
  ShieldX,
  Wrench,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/datetime";
import { ordenarAvisos } from "@/lib/integracao-portal/diff";
import {
  corStatusPortal,
  equipamentoVisivel,
  NIVEL_AVISO,
  SITUACAO_EQUIPAMENTO,
  STATUS_CHAMADO,
} from "@/lib/portal-cliente";
import { SolicitarManutencao } from "@/components/portal/solicitar-manutencao";

/* ---------- helpers ---------- */

const TIPOS = {
  CORRETIVA: "Corretiva",
  PREVENTIVA: "Preventiva",
  INSTALACAO: "Instalação",
  DUVIDA_TECNICA: "Dúvida técnica",
  OUTRO: "Outro",
} as const;

const TIPO_DOCUMENTO: Record<string, string> = {
  CIVIL: "Projeto civil",
  ELETRICO: "Projeto elétrico",
  HIDRAULICO: "Projeto hidráulico",
  MANUAL: "Manual",
  CERTIFICADO: "Certificado",
  LAUDO: "Laudo",
};

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Info({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-pili-concrete">
        {rotulo}
      </dt>
      <dd className="mt-0.5 text-sm text-pili-graphite">{children}</dd>
    </div>
  );
}

function Cartao({
  titulo,
  icone: Icone,
  children,
}: {
  titulo: string;
  icone: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-pili-mist bg-pili-white p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold text-pili-graphite">
        <Icone className="h-5 w-5 shrink-0 text-pili-concrete" />
        {titulo}
      </h2>
      {children}
    </section>
  );
}

/* ---------- metadata ---------- */

/**
 * `generateMetadata` roda independente do corpo da página, então precisa da
 * mesma checagem de dono — caso contrário o nome do equipamento de outro
 * cliente vazaria pelo título.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const session = await auth();
  if (!session?.user) return { title: "Equipamento" };

  const { id } = await params;
  const eq = await db.clientEquipment.findFirst({
    where: { id, ...equipamentoVisivel(session.user.id) },
    select: { productName: true },
  });

  return { title: eq?.productName ?? "Equipamento" };
}

/* ---------- page ---------- */

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EquipamentoDetailPage({ params }: PageProps) {
  const session = await auth();
  if (!session?.user) redirect("/portal/login");

  const { id } = await params;

  // Dono filtrado na consulta: um equipamento de outro cliente é indistinguível
  // de um inexistente.
  const equipment = await db.clientEquipment.findFirst({
    where: { id, ...equipamentoVisivel(session.user.id) },
    include: {
      maintenance: { orderBy: { createdAt: "desc" }, take: 50 },
      portalManutencoes: { orderBy: { abertoEm: "desc" }, take: 200 },
      // Sem `data`: os bytes só saem pela rota de download.
      documents: {
        select: { id: true, type: true, title: true, filename: true, size: true },
        orderBy: { createdAt: "desc" },
      },
      avisos: {
        where: { resolvidoEm: null },
        select: { id: true, nivel: true, titulo: true, mensagem: true, data: true },
      },
    },
  });

  if (!equipment) notFound();

  const agora = new Date();
  const warrantyValid =
    equipment.warrantyEndsAt && equipment.warrantyEndsAt > agora;
  const situacao = equipment.situacao
    ? SITUACAO_EQUIPAMENTO[equipment.situacao]
    : null;
  const avisos = ordenarAvisos(equipment.avisos);
  const preventivaVencida =
    equipment.preventivaProxima && equipment.preventivaProxima < agora;
  const produto = [equipment.tipo, equipment.tamanho, equipment.modelo]
    .filter(Boolean)
    .join(" · ");
  const cidade = [equipment.municipio, equipment.estado]
    .filter(Boolean)
    .join("/");
  const temEntrega = equipment.entregaTecnicaEm || equipment.entregaTicket;

  return (
    <div className="mx-auto max-w-7xl py-6 sm:px-6 sm:py-10 lg:px-8">
      {/* ---- Cabeçalho ---- */}
      <div className="mb-6">
        <Link
          href="/portal/equipamentos"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-pili-concrete hover:text-pili-graphite"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para equipamentos
        </Link>

        <h1 className="font-display text-2xl font-bold tracking-tight text-pili-graphite sm:text-3xl">
          {equipment.productName}
        </h1>
        <p className="mt-1 font-mono text-sm text-pili-concrete">
          {equipment.serialNumber}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {situacao && (
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${situacao.cor}`}
            >
              {situacao.rotulo}
            </span>
          )}
          {warrantyValid ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Garantia ativa
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-500">
              <ShieldX className="h-4 w-4" />
              {equipment.warrantyEndsAt ? "Garantia expirada" : "Sem garantia"}
            </span>
          )}
        </div>
      </div>

      {/* ---- Avisos abertos deste equipamento ---- */}
      {avisos.length > 0 && (
        <section className="mb-6 space-y-2">
          {avisos.map((a) => {
            const nivel = NIVEL_AVISO[a.nivel] ?? NIVEL_AVISO.INFO!;
            return (
              <div
                key={a.id}
                className="flex items-start gap-3 rounded-lg border border-pili-mist bg-pili-white p-4"
              >
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-pili-concrete" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${nivel.cor}`}
                    >
                      {nivel.rotulo}
                    </span>
                    <p className="font-medium text-pili-graphite">{a.titulo}</p>
                  </div>
                  {a.mensagem && (
                    <p className="mt-1 text-sm leading-relaxed text-pili-concrete">
                      {a.mensagem}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
          <Link
            href="/portal/avisos"
            className="inline-flex items-center gap-1 text-sm font-medium text-pili-safety hover:text-pili-safety-deep"
          >
            Ver todos os avisos
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* ---- Equipamento ---- */}
        <Cartao titulo="Equipamento" icone={HardDrive}>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {produto && <Info rotulo="Produto">{produto}</Info>}
            <Info rotulo="Número de série">
              <span className="font-mono">{equipment.serialNumber}</span>
            </Info>
            {equipment.portalCodigo &&
              equipment.portalCodigo !== equipment.serialNumber && (
                <Info rotulo="Código PILI">
                  <span className="font-mono">{equipment.portalCodigo}</span>
                </Info>
              )}
            {equipment.opdNumero && (
              <Info rotulo="Pedido (OPD)">
                <span className="font-mono">{equipment.opdNumero}</span>
              </Info>
            )}
          </dl>
        </Cartao>

        {/* ---- Instalação e garantia ---- */}
        <Cartao titulo="Instalação e garantia" icone={MapPin}>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {equipment.installedAddress && (
              <Info rotulo="Local">{equipment.installedAddress}</Info>
            )}
            {cidade && !equipment.installedAddress?.includes(cidade) && (
              <Info rotulo="Cidade">{cidade}</Info>
            )}
            <Info rotulo="Instalado em">
              {equipment.installedAt
                ? formatDate(equipment.installedAt)
                : "Não informado"}
            </Info>
            <Info rotulo="Garantia">
              {equipment.warrantyEndsAt ? (
                <span
                  className={
                    warrantyValid
                      ? "font-medium text-emerald-700"
                      : "font-medium text-red-700"
                  }
                >
                  {equipment.garantiaInicio
                    ? `${formatDate(equipment.garantiaInicio)} a ${formatDate(equipment.warrantyEndsAt)}`
                    : `${warrantyValid ? "Válida até" : "Expirou em"} ${formatDate(equipment.warrantyEndsAt)}`}
                </span>
              ) : (
                "Sem informação de garantia"
              )}
            </Info>
          </dl>
        </Cartao>

        {/* ---- Entrega técnica ---- */}
        {temEntrega && (
          <Cartao titulo="Entrega técnica" icone={ClipboardCheck}>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {equipment.entregaTecnicaEm && (
                <Info rotulo="Aceita em">
                  {formatDate(equipment.entregaTecnicaEm)}
                </Info>
              )}
              {equipment.entregaRepresentante && (
                <Info rotulo="Aceita por">{equipment.entregaRepresentante}</Info>
              )}
              {equipment.entregaTicket && (
                <Info rotulo="Ticket de montagem">
                  <span className="font-mono">{equipment.entregaTicket}</span>
                </Info>
              )}
            </dl>
            {equipment.nr12Condicao && (
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-medium">Entrega condicionada (NR-12)</p>
                  <p className="mt-1 whitespace-pre-line">
                    {equipment.nr12Condicao}
                  </p>
                </div>
              </div>
            )}
          </Cartao>
        )}

        {/* ---- Plano de preventiva ---- */}
        {equipment.preventivaMeses && (
          <Cartao titulo="Plano de preventiva" icone={CalendarClock}>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Info rotulo="Periodicidade">
                {equipment.preventivaMeses === 1
                  ? "Todo mês"
                  : `A cada ${equipment.preventivaMeses} meses`}
              </Info>
              <Info rotulo="Última">
                {equipment.preventivaUltima
                  ? formatDate(equipment.preventivaUltima)
                  : "Ainda não feita"}
              </Info>
              <Info rotulo="Próxima">
                {equipment.preventivaProxima ? (
                  <span
                    className={
                      preventivaVencida ? "font-medium text-red-700" : undefined
                    }
                  >
                    {formatDate(equipment.preventivaProxima)}
                    {preventivaVencida && " (vencida)"}
                  </span>
                ) : (
                  "A definir"
                )}
              </Info>
            </dl>
          </Cartao>
        )}
      </div>

      {/* ---- Documentos ---- */}
      <div className="mt-6">
        <Cartao titulo="Documentos" icone={FileText}>
          {equipment.documents.length === 0 ? (
            <p className="text-sm text-pili-concrete">
              Nenhum documento disponível para este equipamento.
            </p>
          ) : (
            <ul className="divide-y divide-pili-mist">
              {equipment.documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-pili-graphite">
                      {doc.title}
                    </p>
                    <p className="mt-0.5 text-xs text-pili-concrete">
                      {TIPO_DOCUMENTO[doc.type] ?? doc.type} ·{" "}
                      {formatSize(doc.size)}
                    </p>
                  </div>
                  <a
                    href={`/api/portal/documentos/${doc.id}`}
                    download={doc.filename}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-pili-mist px-3 py-2 text-sm font-medium text-pili-graphite transition-colors hover:bg-pili-paper"
                  >
                    <Download className="h-4 w-4" />
                    Baixar
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* ---- Histórico do Portal ---- */}
        <Cartao titulo="Histórico de atendimentos" icone={Wrench}>
          {equipment.portalManutencoes.length === 0 ? (
            <p className="text-sm text-pili-concrete">
              Nenhum atendimento registrado ainda.
            </p>
          ) : (
            <ol className="space-y-6 border-l border-pili-mist pl-5">
              {equipment.portalManutencoes.map((m) => (
                <li key={m.id} className="relative">
                  <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-pili-white bg-pili-concrete" />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-pili-graphite">
                      {m.tipoLegivel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${corStatusPortal(m.status)}`}
                    >
                      {m.statusLegivel}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-pili-concrete">
                    {m.number} · aberto em {formatDate(m.abertoEm)}
                    {m.agendadoPara &&
                      !m.concluidoEm &&
                      ` · agendado para ${formatDate(m.agendadoPara)}`}
                    {m.concluidoEm && ` · concluído em ${formatDate(m.concluidoEm)}`}
                  </p>
                  {m.descricao && (
                    <p className="mt-2 text-sm leading-relaxed text-pili-graphite">
                      {m.descricao}
                    </p>
                  )}
                  {(m.servicoRealizado || m.pecasSubstituidas || m.tecnico) && (
                    <dl className="mt-2 space-y-1 rounded-md bg-pili-paper p-3 text-sm">
                      {m.tecnico && (
                        <div>
                          <dt className="inline font-medium text-pili-graphite">
                            Técnico:{" "}
                          </dt>
                          <dd className="inline text-pili-concrete">{m.tecnico}</dd>
                        </div>
                      )}
                      {m.servicoRealizado && (
                        <div>
                          <dt className="inline font-medium text-pili-graphite">
                            Serviço realizado:{" "}
                          </dt>
                          <dd className="inline whitespace-pre-line text-pili-concrete">
                            {m.servicoRealizado}
                          </dd>
                        </div>
                      )}
                      {m.pecasSubstituidas && (
                        <div>
                          <dt className="inline font-medium text-pili-graphite">
                            Peças substituídas:{" "}
                          </dt>
                          <dd className="inline whitespace-pre-line text-pili-concrete">
                            {m.pecasSubstituidas}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Cartao>

        {/* ---- Chamados abertos no site ---- */}
        <Cartao titulo="Seus chamados" icone={Wrench}>
          {equipment.maintenance.length === 0 ? (
            <p className="mb-6 text-sm text-pili-concrete">
              Nenhum chamado aberto para este equipamento.
            </p>
          ) : (
            <ul className="mb-6 divide-y divide-pili-mist">
              {equipment.maintenance.map((c) => {
                const st = STATUS_CHAMADO[c.status];
                return (
                  <li key={c.id} className="py-4 first:pt-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono text-sm font-medium text-pili-graphite">
                        #{c.number}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${st.cor}`}
                      >
                        {st.rotulo}
                      </span>
                      <span className="text-xs uppercase tracking-wide text-pili-concrete">
                        {TIPOS[c.type]}
                      </span>
                      {c.urgency === "PARADA" && (
                        <span className="text-xs font-semibold text-red-700">
                          Equipamento parado
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-sm leading-relaxed text-pili-graphite">
                      {c.description}
                    </p>

                    <p className="mt-2 font-mono text-xs text-pili-concrete">
                      Aberto em {formatDate(c.createdAt)}
                      {c.portalTicketNumber
                        ? ` · ticket ${c.portalTicketNumber}`
                        : c.notifiedAt
                          ? " · recebido pela PILI"
                          : " · aguardando envio"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}

          <SolicitarManutencao
            equipmentId={equipment.id}
            nomePadrao={session.user.name ?? ""}
            telefonePadrao=""
          />
        </Cartao>
      </div>

      <div className="mt-8">
        <Link
          href="/portal/equipamentos"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-pili-mist bg-pili-white px-6 py-3 text-sm font-bold text-pili-graphite transition-colors hover:bg-pili-paper sm:w-auto"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para equipamentos
        </Link>
      </div>
    </div>
  );
}
