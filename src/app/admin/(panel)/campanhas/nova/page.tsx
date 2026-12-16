import { requireRole } from "@/lib/auth-guard";
import { CampanhaForm } from "@/components/admin/campanha-form";
import { EMAIL_ASSUNTO_PADRAO, EMAIL_CORPO_PADRAO, TEXTO_WHATSAPP_PADRAO } from "@/lib/campanhas";

export const metadata = { title: "Nova campanha" };

export default async function NovaCampanhaPage() {
  await requireRole("ADMIN", "COMERCIAL");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-pili-black">Nova campanha</h1>
        <p className="mt-1 text-sm text-pili-concrete">
          Depois de criar, cole a lista de pessoas para gerar o link de cada uma.
        </p>
      </div>
      <CampanhaForm
        initial={{
          nome: "",
          slug: "",
          paginaDestino: "",
          ativa: true,
          textoWhatsapp: TEXTO_WHATSAPP_PADRAO,
          emailAssunto: EMAIL_ASSUNTO_PADRAO,
          emailCorpo: EMAIL_CORPO_PADRAO,
        }}
      />
    </div>
  );
}
