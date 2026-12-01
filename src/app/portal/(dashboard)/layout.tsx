import { requirePortalAuth, STAFF_ROLES } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { logError } from "@/lib/prisma-errors";
import { avisoVisivel } from "@/lib/portal-cliente";
import { redirect } from "next/navigation";
import { PortalSidebar } from "@/components/portal/sidebar";
import { PortalTopBar } from "@/components/portal/top-bar";
import { Toaster } from "sonner";

export default async function PortalDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requirePortalAuth();

  // Equipe interna não usa o portal do cliente.
  if ((STAFF_ROLES as string[]).includes(session.user.role)) {
    redirect("/admin");
  }

  // Senha provisória da importação: nada do portal abre antes da troca. A
  // página de troca fica fora deste grupo justamente para não cair aqui.
  if (session.user.mustChangePassword) {
    redirect("/portal/trocar-senha");
  }

  // Número ao lado de "Avisos" no menu. Falha aqui não pode derrubar o portal.
  const avisosNaoLidos = await db.customerNotice
    .count({
      where: { ...avisoVisivel(session.user.id), resolvidoEm: null, lidoEm: null },
    })
    .catch((err: unknown) => {
      logError("PORTAL_CONTADOR_AVISOS", err);
      return 0;
    });

  return (
    <div className="min-h-screen bg-pili-paper">
      <PortalSidebar avisosNaoLidos={avisosNaoLidos} />
      <div className="lg:pl-64">
        <PortalTopBar
          avisosNaoLidos={avisosNaoLidos}
          user={{
            name: session.user.name,
            email: session.user.email,
            image: session.user.image,
            role: session.user.role,
          }}
        />
        <main className="p-4 lg:p-6">{children}</main>
      </div>
      <Toaster position="top-right" richColors closeButton />
    </div>
  );
}
