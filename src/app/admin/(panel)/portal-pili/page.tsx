import { AlertTriangle, Inbox } from "lucide-react";
import type { SincronizacaoStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/datetime";
import { mascaraDocumento } from "@/lib/documento";
import { emailConfigurado } from "@/lib/email/send-acesso-portal";
import { integracaoConfigurada } from "@/lib/integracao-portal/segredo";
import { Badge } from "@/components/ui/badge";
import {
  EnviarAcessoBotao,
  SincronizarBotao,
  SincronizarTudoBotao,
} from "@/components/admin/portal-pili-acoes";

export const metadata = { title: "Portal Pili" };

/** Teto das listagens; as mais recentes primeiro. */
const MAX_LIST = 500;

const STATUS: Record<SincronizacaoStatus, { rotulo: string; cor: string }> = {
  SINCRONIZADA: { rotulo: "Sincronizado", cor: "bg-emerald-50 text-emerald-700" },
  PENDENTE: { rotulo: "Pendente", cor: "bg-amber-50 text-amber-700" },
  ERRO: { rotulo: "Erro", cor: "bg-red-50 text-red-700" },
  REMOVIDA: { rotulo: "Fora do Portal", cor: "bg-gray-100 text-gray-600" },
};

export default async function PortalPiliPage() {
  await requireRole("ADMIN", "COMERCIAL");

  const configurada = integracaoConfigurada();
  const comEmail = emailConfigurado();

  const [equipamentos, problemas, aguardandoAcesso] = await Promise.all([
    db.clientEquipment.findMany({
      where: { portalCodigo: { not: null } },
      select: {
        id: true,
        portalCodigo: true,
        productName: true,
        sincronizadoEm: true,
        removidoNoPortalEm: true,
        user: { select: { company: true, name: true, email: true } },
      },
      orderBy: { sincronizadoEm: "desc" },
      take: MAX_LIST,
    }),
    db.sincronizacaoPortal.findMany({
      where: { status: { in: ["PENDENTE", "ERRO"] } },
      orderBy: { updatedAt: "desc" },
      take: MAX_LIST,
    }),
    // Clientes com equipamento vindo do Portal que ainda não entraram: sem
    // senha, ou com a provisória ainda não trocada.
    db.user.findMany({
      where: {
        role: "CLIENTE",
        equipment: { some: { portalCodigo: { not: null } } },
        OR: [{ passwordHash: null }, { mustChangePassword: true }],
      },
      select: {
        id: true,
        name: true,
        email: true,
        company: true,
        cpfCnpj: true,
        passwordHash: true,
        _count: { select: { equipment: true } },
      },
      orderBy: { createdAt: "desc" },
      take: MAX_LIST,
    }),
  ]);

  const ocultos = equipamentos.filter((e) => e.removidoNoPortalEm).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-pili-black">
            Portal Pili
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-pili-concrete">
            O equipamento entra no portal do cliente quando a entrega técnica
            da montagem é aceita no Portal Pili. Daí em diante documentos,
            atendimentos, plano de preventiva e avisos chegam sozinhos. O
            acesso do cliente só sai quando alguém aqui clicar em
            &quot;Enviar acesso&quot;.
          </p>
        </div>
        <SincronizarTudoBotao habilitado={configurada} />
      </div>

      {!configurada && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <p>
            A integração ainda não está configurada: falta a variável{" "}
            <code className="font-mono">PORTAL_PILI_INTEGRACAO_SEGREDO</code>{" "}
            no servidor do site (e{" "}
            <code className="font-mono">PORTAL_PILI_URL</code>, se o Portal não
            estiver em www.portalpili.com.br). O segredo precisa ser o mesmo
            configurado no Portal.
          </p>
        </div>
      )}

      {/* ---- Acesso dos clientes ---- */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-bold text-pili-black">
            Acesso dos clientes
          </h2>
          <p className="mt-1 text-sm text-pili-concrete">
            Clientes com equipamento no portal que ainda não entraram.{" "}
            {comEmail
              ? "\"Enviar acesso\" gera uma senha provisória e manda por e-mail."
              : "O envio de e-mail não está configurado no site (RESEND_API_KEY): \"Enviar acesso\" gera a senha provisória e mostra aqui, uma vez, para você repassar."}
          </p>
        </div>

        {aguardandoAcesso.length === 0 ? (
          <p className="rounded-lg border border-dashed border-pili-mist p-8 text-center text-sm text-pili-concrete">
            Nenhum cliente esperando acesso.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-pili-mist">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-pili-paper text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold text-pili-black">Cliente</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">E-mail de acesso</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Equipamentos</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Situação</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {aguardandoAcesso.map((u) => (
                  <tr key={u.id} className="border-t border-pili-mist">
                    <td className="px-4 py-3">
                      <span className="font-medium text-pili-black">
                        {u.company ?? u.name ?? "—"}
                      </span>
                      {u.cpfCnpj && (
                        <span className="block font-mono text-xs text-pili-concrete">
                          {mascaraDocumento(u.cpfCnpj)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-pili-concrete">{u.email}</td>
                    <td className="px-4 py-3 text-pili-concrete">
                      {u._count.equipment}
                    </td>
                    <td className="px-4 py-3">
                      {u.passwordHash ? (
                        <Badge variant="secondary">Enviado, ainda não entrou</Badge>
                      ) : (
                        <Badge className="bg-amber-50 text-amber-700">Sem acesso</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <EnviarAcessoBotao
                        userId={u.id}
                        nome={u.company ?? u.name ?? u.email}
                        jaEnviado={!!u.passwordHash}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ---- Pendências ---- */}
      {problemas.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-lg font-bold text-pili-black">
              Não entraram
            </h2>
            <p className="mt-1 text-sm text-pili-concrete">
              Pendente quer dizer que falta dado no Portal: corrija lá e
              sincronize de novo. Erro é falha de comunicação; o Portal tenta
              de novo sozinho.
            </p>
          </div>
          <div className="overflow-x-auto rounded-lg border border-pili-mist">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-pili-paper text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold text-pili-black">Código</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Cliente</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Situação</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Última tentativa</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {problemas.map((s) => (
                  <tr key={s.id} className="border-t border-pili-mist align-top">
                    <td className="px-4 py-3 font-mono text-pili-black">{s.codigo}</td>
                    <td className="px-4 py-3 text-pili-black">{s.clienteNome ?? "—"}</td>
                    <td className="max-w-md px-4 py-3">
                      <Badge className={STATUS[s.status].cor}>
                        {STATUS[s.status].rotulo}
                      </Badge>
                      {s.motivo && (
                        <p className="mt-1 break-words text-xs text-pili-concrete">
                          {s.motivo}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-pili-concrete">
                      {formatDateTime(s.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <SincronizarBotao codigo={s.codigo} habilitado={configurada} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ---- Equipamentos sincronizados ---- */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-bold text-pili-black">
            Equipamentos no portal do cliente
          </h2>
          <p className="mt-1 text-sm text-pili-concrete">
            {equipamentos.length} vindos do Portal
            {ocultos > 0 &&
              `, ${ocultos} ${ocultos === 1 ? "oculto" : "ocultos"} porque o Portal não os entrega mais`}
            .
          </p>
        </div>

        {equipamentos.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-pili-mist p-12 text-center">
            <Inbox className="size-10 text-pili-mist" />
            <p className="text-sm text-pili-concrete">
              Nenhum equipamento recebido ainda. Use &quot;Sincronizar
              tudo&quot; para trazer os que já tiveram a entrega técnica
              aceita no Portal.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-pili-mist">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-pili-paper text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold text-pili-black">Código</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Equipamento</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Cliente</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Última sincronização</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {equipamentos.map((e) => (
                  <tr key={e.id} className="border-t border-pili-mist align-top">
                    <td className="px-4 py-3 font-mono text-pili-black">
                      {e.portalCodigo}
                      {e.removidoNoPortalEm && (
                        <Badge className="ml-2 bg-gray-100 text-gray-600">
                          Oculto
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-pili-black">{e.productName}</td>
                    <td className="px-4 py-3 text-pili-concrete">
                      {e.user.company ?? e.user.name ?? e.user.email}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-pili-concrete">
                      {e.sincronizadoEm ? formatDateTime(e.sincronizadoEm) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <SincronizarBotao
                        codigo={e.portalCodigo!}
                        habilitado={configurada}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
