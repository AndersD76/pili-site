-- Foto nos marcos da linha do tempo de /empresa.
--
-- A trajetoria era so ano, titulo e texto. A historia da PILI tem foto de cada
-- fase (a oficina de 1979, o macaco gigante de 1986, as sedes seguintes), e o
-- painel nao tinha onde anexar. A foto e uma Media como as de produto e obra:
-- a coluna e nula, entao nada muda para as midias que ja existem.

ALTER TABLE "Media" ADD COLUMN "marcoId" TEXT;

ALTER TABLE "Media" ADD CONSTRAINT "Media_marcoId_fkey"
  FOREIGN KEY ("marcoId") REFERENCES "MarcoHistoria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Media_marcoId_idx" ON "Media"("marcoId");
