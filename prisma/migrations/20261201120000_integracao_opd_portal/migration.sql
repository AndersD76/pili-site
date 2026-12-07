-- Integração com o Portal Pili: a OPD finalizada passa a ser a fonte do
-- cadastro de equipamentos do portal do cliente.
--
-- Só acrescenta: colunas novas são opcionais e a tabela é nova, então o código
-- atual continua funcionando antes e depois desta migration.

-- Equipamento ↔ OPD. Uma OPD é uma máquina, daí o índice único.
ALTER TABLE "ClientEquipment" ADD COLUMN "opdNumero" TEXT;
ALTER TABLE "ClientEquipment" ADD COLUMN "tipoProduto" TEXT;
ALTER TABLE "ClientEquipment" ADD COLUMN "sincronizadoEm" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "ClientEquipment_opdNumero_key" ON "ClientEquipment"("opdNumero");

-- Documento ↔ arquivo de origem no Portal, para não baixar o mesmo desenho
-- duas vezes. Nulos não colidem no Postgres: documentos sem origem convivem.
ALTER TABLE "EquipmentDocument" ADD COLUMN "origemArquivoId" TEXT;
CREATE UNIQUE INDEX "EquipmentDocument_equipmentId_origemArquivoId_key"
  ON "EquipmentDocument"("equipmentId", "origemArquivoId");

-- Registro de cada OPD recebida.
CREATE TYPE "SincronizacaoStatus" AS ENUM ('SINCRONIZADA', 'PENDENTE', 'ERRO');

CREATE TABLE "SincronizacaoOpd" (
    "id" TEXT NOT NULL,
    "numeroOpd" TEXT NOT NULL,
    "status" "SincronizacaoStatus" NOT NULL,
    "motivo" TEXT,
    "ultimoEvento" TEXT,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "clienteNome" TEXT,
    "userId" TEXT,
    "equipmentId" TEXT,
    "contaCriada" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SincronizacaoOpd_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SincronizacaoOpd_numeroOpd_key" ON "SincronizacaoOpd"("numeroOpd");
CREATE INDEX "SincronizacaoOpd_status_updatedAt_idx" ON "SincronizacaoOpd"("status", "updatedAt");
