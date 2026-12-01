import { AlertTriangle, Inbox } from "lucide-react";
import type { SincronizacaoStatus } from "@prisma/client";
import { requireRole } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/datetime";
import { mascaraDocumento } from "@/lib/documento";
import { integracaoConfigurada } from "@/lib/integracao-portal/segredo";
import { Badge } from "@/components/ui/badge";
import {
  GerarSenhaBotao,
  ImportarFinalizadasBotao,
  ResincronizarBotao,
  SincronizarOpdForm,
} from "@/components/admin/portal-pili-acoes";

export const metadata = { title: "Portal Pili" };

/** Teto da listagem; as mais recentes primeiro. */
const MAX_LIST = 300;

const STATUS: Record<SincronizacaoStatus, { rotulo: string; cor: string }> = {
  SINCRONIZADA: { rotulo: "Sincronizada", cor: "bg-emerald-50 text-emerald-700" },
  PENDENTE: { rotulo: "Pendente", cor: "bg-amber-50 text-amber-700" },
  ERRO: { rotulo: "Erro", cor: "bg-red-50 text-red-700" },
};

export default async function PortalPiliPage() {
  await requireRole("ADMIN", "COMERCIAL");

  const configurada = integracaoConfigurada();

  const [sincronizacoes, aguardandoSenha] = await Promise.all([
    db.sincronizacaoOpd.findMany({
      // O enum é declarado SINCRONIZADA, PENDENTE, ERRO: em ordem decrescente
      // os problemas vêm primeiro. Dentro de cada grupo, o mais recente.
      orderBy: [{ status: "desc" }, { updatedAt: "desc" }],
      take: MAX_LIST,
    }),
    // Cliente sem senha (conta criada pela integração) ou com a provisória
    // ainda não trocada: em ambos o comercial pode precisar repassar.
    db.user.findMany({
      where: {
        role: "CLIENTE",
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

  // Contas sem senha que já têm equipamento: é quem o cliente está esperando.
  const urgentes = aguardandoSenha.filter(
    (u) => !u.passwordHash && u._count.equipment > 0,
  ).length;
  const comProblema = sincronizacoes.filter(
    (s) => s.status !== "SINCRONIZADA",
  ).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-pili-black">
            Portal Pili
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-pili-concrete">
            Quando uma OPD finaliza no Portal Pili, o equipamento, o cliente e
            os desenhos da preparação (civil, elétrico e hidráulico) entram
            sozinhos no portal do cliente. O projeto executivo não vai para o
            cliente.
          </p>
        </div>
        <ImportarFinalizadasBotao habilitado={configurada} />
      </div>

      {!configurada && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <p>
            A integração ainda não está configurada: faltam as variáveis{" "}
            <code className="font-mono">PORTAL_PILI_URL</code> e{" "}
            <code className="font-mono">PORTAL_PILI_INTEGRACAO_SEGREDO</code>{" "}
            no servidor do site. O segredo precisa ser o mesmo configurado no
            Portal.
          </p>
        </div>
      )}

      {/* ---- Senhas a repassar ---- */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-bold text-pili-black">
            Acesso dos clientes
          </h2>
          <p className="mt-1 text-sm text-pili-concrete">
            Contas sem senha ou com a senha provisória ainda não trocada. Gere
            a senha e repasse ao cliente; ela aparece uma vez só.
            {urgentes > 0 &&
              ` ${urgentes} ${urgentes === 1 ? "cliente já tem" : "clientes já têm"} equipamento no portal e ainda não ${urgentes === 1 ? "tem" : "têm"} senha.`}
          </p>
        </div>

        {aguardandoSenha.length === 0 ? (
          <p className="rounded-lg border border-dashed border-pili-mist p-8 text-center text-sm text-pili-concrete">
            Nenhum cliente esperando senha.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-pili-mist">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-pili-fog text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold text-pili-black">Cliente</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">E-mail de acesso</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Equipamentos</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Situação</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {aguardandoSenha.map((u) => (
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
                        <Badge variant="secondary">Provisória não trocada</Badge>
                      ) : (
                        <Badge className="bg-amber-50 text-amber-700">Sem senha</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <GerarSenhaBotao
                        userId={u.id}
                        nome={u.company ?? u.name ?? u.email}
                        email={u.email}
                        jaTemSenha={!!u.passwordHash}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ---- OPDs recebidas ---- */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-pili-black">
              OPDs recebidas
            </h2>
            <p className="mt-1 text-sm text-pili-concrete">
              {sincronizacoes.length} no total
              {comProblema > 0 && `, ${comProblema} pendente(s) ou com erro`}.
              Pendente quer dizer que falta dado no Portal: complete lá e
              sincronize de novo.
            </p>
          </div>
          <SincronizarOpdForm habilitado={configurada} />
        </div>

        {sincronizacoes.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-pili-mist p-12 text-center">
            <Inbox className="size-10 text-pili-mist" />
            <p className="text-sm text-pili-concrete">
              Nenhuma OPD recebida ainda. Use &quot;Importar OPDs
              finalizadas&quot; para trazer as que já fecharam no Portal.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-pili-mist">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-pili-fog text-left">
                <tr>
                  <th className="px-4 py-3 font-semibold text-pili-black">OPD</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Cliente</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Situação</th>
                  <th className="px-4 py-3 font-semibold text-pili-black">Atualizada</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {sincronizacoes.map((s) => (
                  <tr key={s.id} className="border-t border-pili-mist align-top">
                    <td className="px-4 py-3 font-mono text-pili-black">
                      {s.numeroOpd}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-pili-black">{s.clienteNome ?? "—"}</span>
                      {s.contaCriada && (
                        <span className="block text-xs text-pili-concrete">
                          Conta criada pela integração
                        </span>
                      )}
                    </td>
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
                      <ResincronizarBotao
                        numero={s.numeroOpd}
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
