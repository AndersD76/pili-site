import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  HardDrive,
  ArrowRight,
  Bell,
  CalendarClock,
  Package,
  Wrench,
} from "lucide-react";
import { formatDate } from "@/lib/datetime";
import { ordenarAvisos } from "@/lib/integracao-portal/diff";
import {
  avisoVisivel,
  equipamentoVisivel,
  NIVEL_AVISO,
} from "@/lib/portal-cliente";

/** Avisos em aberto mostrados no painel; o resto fica em /portal/avisos. */
const AVISOS_NO_PAINEL = 5;

export default async function PortalDashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/portal/login");

  const user = await db.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) redirect("/portal/login");

  const [equipment, avisosAbertos] = await Promise.all([
    db.clientEquipment.findMany({
      where: equipamentoVisivel(session.user.id),
      orderBy: { createdAt: "desc" },
    }),
    db.customerNotice.findMany({
      where: { ...avisoVisivel(session.user.id), resolvidoEm: null },
      select: {
        id: true,
        nivel: true,
        titulo: true,
        data: true,
        lidoEm: true,
        equipment: { select: { productName: true } },
      },
      take: 300,
    }),
  ]);

  // Urgentes e de atenção primeiro: é o que o cliente precisa ver ao entrar.
  const avisos = ordenarAvisos(avisosAbertos);

  // A preventiva mais próxima entre os equipamentos com plano.
  const proximaPreventiva = equipment
    .filter((eq) => eq.preventivaProxima)
    .sort(
      (a, b) => a.preventivaProxima!.getTime() - b.preventivaProxima!.getTime(),
    )[0];

  const warrantyActive = equipment.filter(
    (eq) => eq.warrantyEndsAt && eq.warrantyEndsAt > new Date()
  );

  // Chamados que a equipe ainda não fechou. A ordem de serviço em si é emitida
  // no ERP da PILI — aqui fica o pedido do cliente.
  const chamadosAbertos = await db.maintenanceRequest.count({
    where: {
      userId: session.user.id,
      status: { in: ["ABERTA", "EM_ANDAMENTO"] },
    },
  });

  return (
    <div className="min-h-screen bg-pili-paper">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Welcome header */}
        <div className="mb-10">
          <h1 className="font-display text-3xl font-bold tracking-tight text-pili-graphite">
            Bem-vindo, {user.name?.split(" ")[0] ?? "Cliente"}
          </h1>
          {user.company && (
            <p className="mt-1 text-base text-pili-concrete">
              {user.company}
            </p>
          )}
        </div>

        {/* Avisos e próxima preventiva */}
        {(avisos.length > 0 || proximaPreventiva) && (
          <div className="mb-10 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {avisos.length > 0 && (
              <div className="rounded-lg border border-pili-mist bg-pili-white p-5 sm:p-6 lg:col-span-2">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-pili-graphite">
                    <Bell className="h-5 w-5 text-pili-concrete" />
                    Avisos
                  </h2>
                  <Link
                    href="/portal/avisos"
                    className="flex items-center gap-1 text-sm font-medium text-pili-safety hover:text-pili-safety-deep"
                  >
                    Ver todos
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
                <ul className="divide-y divide-pili-mist">
                  {avisos.slice(0, AVISOS_NO_PAINEL).map((a) => {
                    const nivel = NIVEL_AVISO[a.nivel] ?? NIVEL_AVISO.INFO!;
                    return (
                      <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                        <Link href="/portal/avisos" className="block">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-medium ${nivel.cor}`}
                            >
                              {nivel.rotulo}
                            </span>
                            <span
                              className={`text-sm text-pili-graphite ${a.lidoEm ? "" : "font-semibold"}`}
                            >
                              {a.titulo}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-pili-concrete">
                            {formatDate(a.data)}
                            {a.equipment && ` · ${a.equipment.productName}`}
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {proximaPreventiva?.preventivaProxima && (
              <Link
                href={`/portal/equipamentos/${proximaPreventiva.id}`}
                className="flex flex-col justify-between rounded-lg border border-pili-mist bg-pili-white p-5 transition-colors hover:border-pili-safety sm:p-6"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-pili-concrete">
                  <CalendarClock className="h-5 w-5" />
                  Próxima preventiva
                </div>
                <p
                  className={`mt-3 font-display text-2xl font-bold ${
                    proximaPreventiva.preventivaProxima < new Date()
                      ? "text-red-700"
                      : "text-pili-graphite"
                  }`}
                >
                  {formatDate(proximaPreventiva.preventivaProxima)}
                </p>
                <p className="mt-1 text-sm text-pili-concrete">
                  {proximaPreventiva.productName}
                  {proximaPreventiva.preventivaProxima < new Date() &&
                    " · vencida"}
                </p>
              </Link>
            )}
          </div>
        )}

        {/* Stats cards row */}
        <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Equipamentos */}
          <div className="flex items-center gap-4 rounded-lg border border-pili-mist bg-pili-white p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-pili-paper">
              <HardDrive className="h-6 w-6 text-pili-concrete" />
            </div>
            <div>
              <p className="text-sm font-medium text-pili-concrete">
                Equipamentos
              </p>
              <p className="font-display text-2xl font-bold text-pili-graphite">
                {equipment.length}
              </p>
            </div>
          </div>

          {/* Garantias ativas */}
          <div className="flex items-center gap-4 rounded-lg border border-pili-mist bg-pili-white p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-pili-paper">
              <Package className="h-6 w-6 text-pili-concrete" />
            </div>
            <div>
              <p className="text-sm font-medium text-pili-concrete">
                Garantias ativas
              </p>
              <p className="font-display text-2xl font-bold text-pili-graphite">
                {warrantyActive.length}
              </p>
            </div>
          </div>

          {/* Chamados de manutenção em aberto */}
          <div className="flex items-center gap-4 rounded-lg border border-pili-mist bg-pili-white p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-pili-paper">
              <Wrench className="h-6 w-6 text-pili-concrete" />
            </div>
            <div>
              <p className="text-sm font-medium text-pili-concrete">
                Chamados em aberto
              </p>
              <p className="font-display text-2xl font-bold text-pili-graphite">
                {chamadosAbertos}
              </p>
            </div>
          </div>
        </div>

        {/* Equipment list */}
        <div className="mb-10 rounded-lg border border-pili-mist bg-pili-white p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-pili-graphite">
              Equipamentos
            </h2>
            <Link
              href="/portal/equipamentos"
              className="flex items-center gap-1 text-sm font-medium text-pili-safety hover:text-pili-safety-deep"
            >
              Ver todos
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {equipment.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-pili-paper">
                <HardDrive className="h-8 w-8 text-pili-concrete" />
              </div>
              <p className="mt-4 text-sm font-medium text-pili-concrete">
                Nenhum equipamento cadastrado
              </p>
              <p className="mt-1 text-sm text-pili-concrete">
                Seus equipamentos PILI aparecerão aqui quando forem registrados.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-pili-mist">
              {equipment.slice(0, 5).map((eq) => {
                const warrantyValid =
                  eq.warrantyEndsAt && eq.warrantyEndsAt > new Date();
                return (
                  <Link
                    key={eq.id}
                    href={`/portal/equipamentos/${eq.id}`}
                    className="flex items-center justify-between gap-4 py-4 transition-colors hover:bg-pili-paper first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-pili-graphite">
                        {eq.productName}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-pili-concrete">
                        {eq.serialNumber}
                      </p>
                    </div>
                    {warrantyValid ? (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        Garantia ativa
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-500">
                        Sem garantia
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick actions row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            href="/portal/documentos"
            className="group flex items-center justify-between rounded-lg border border-pili-mist bg-pili-white p-6 transition-colors hover:border-pili-safety"
          >
            <div>
              <h3 className="font-display font-bold text-pili-graphite">
                Ver documentos
              </h3>
              <p className="mt-1 text-sm text-pili-concrete">
                Manuais, certificados e laudos
              </p>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-pili-concrete transition-colors group-hover:text-pili-safety" />
          </Link>

        </div>
      </div>
    </div>
  );
}
