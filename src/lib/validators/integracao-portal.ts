import { z } from "zod";

/**
 * Número de OPD digitado no painel. Aceita como o pessoal escreve
 * ("230/2026", "2302026"); o servidor fica só com os dígitos, que é como o
 * Portal grava (`opds.numero`).
 */
export const opdManualSchema = z.object({
  numero: z
    .string()
    .trim()
    .min(1, "Informe o número da OPD")
    .max(30, "Número de OPD inválido")
    .regex(/^\d[\d./\s-]*$/, "Use só o número da OPD, ex.: 230/2026"),
});

export type OpdManualInput = z.infer<typeof opdManualSchema>;

/** Só os dígitos, no formato do Portal. */
export function numeroOpdNormalizado(numero: string): string {
  return numero.replace(/\D/g, "");
}
