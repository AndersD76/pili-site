-- Portal do cliente alimentado pelo Portal Pili: o equipamento entra quando a
-- entrega tecnica da montagem e aceita, com documentos, atendimentos, plano de
-- preventiva e avisos.
--
-- So acrescenta: toda coluna nova e opcional e as tabelas sao novas, entao o
-- codigo atual continua funcionando antes e depois desta migration.

-- CreateEnum
CREATE TYPE "SincronizacaoStatus" AS ENUM ('SINCRONIZADA', 'PENDENTE', 'ERRO', 'REMOVIDA');

-- AlterTable
ALTER TABLE "ClientEquipment" ADD COLUMN     "entregaRepresentante" TEXT,
ADD COLUMN     "entregaTecnicaEm" TIMESTAMPTZ(3),
ADD COLUMN     "entregaTicket" TEXT,
ADD COLUMN     "estado" TEXT,
ADD COLUMN     "garantiaInicio" TIMESTAMPTZ(3),
ADD COLUMN     "modelo" TEXT,
ADD COLUMN     "municipio" TEXT,
ADD COLUMN     "nr12Condicao" TEXT,
ADD COLUMN     "opdNumero" TEXT,
ADD COLUMN     "portalCodigo" TEXT,
ADD COLUMN     "preventivaMeses" INTEGER,
ADD COLUMN     "preventivaProxima" TIMESTAMPTZ(3),
ADD COLUMN     "preventivaUltima" TIMESTAMPTZ(3),
ADD COLUMN     "removidoNoPortalEm" TIMESTAMPTZ(3),
ADD COLUMN     "sincronizadoEm" TIMESTAMPTZ(3),
ADD COLUMN     "situacao" TEXT,
ADD COLUMN     "tamanho" TEXT,
ADD COLUMN     "tipo" TEXT;

-- AlterTable
ALTER TABLE "EquipmentDocument" ADD COLUMN     "origemArquivoId" TEXT;

-- AlterTable
ALTER TABLE "MaintenanceRequest" ADD COLUMN     "portalTicketId" INTEGER,
ADD COLUMN     "portalTicketNumber" TEXT;

-- CreateTable
CREATE TABLE "PortalMaintenance" (
    "id" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "portalTicketId" INTEGER NOT NULL,
    "number" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tipoLegivel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "statusLegivel" TEXT NOT NULL,
    "descricao" TEXT,
    "abertoEm" TIMESTAMPTZ(3) NOT NULL,
    "agendadoPara" TIMESTAMPTZ(3),
    "concluidoEm" TIMESTAMPTZ(3),
    "tecnico" TEXT,
    "servicoRealizado" TEXT,
    "pecasSubstituidas" TEXT,
    "chamadoSiteId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PortalMaintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerNotice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "equipmentId" TEXT,
    "chave" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "data" TIMESTAMPTZ(3) NOT NULL,
    "link" TEXT,
    "resolvidoEm" TIMESTAMPTZ(3),
    "lidoEm" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CustomerNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SincronizacaoPortal" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "status" "SincronizacaoStatus" NOT NULL,
    "motivo" TEXT,
    "ultimoEvento" TEXT,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "clienteNome" TEXT,
    "equipmentId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SincronizacaoPortal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PortalMaintenance_portalTicketId_key" ON "PortalMaintenance"("portalTicketId");

-- CreateIndex
CREATE INDEX "PortalMaintenance_equipmentId_abertoEm_idx" ON "PortalMaintenance"("equipmentId", "abertoEm");

-- CreateIndex
CREATE INDEX "CustomerNotice_userId_resolvidoEm_idx" ON "CustomerNotice"("userId", "resolvidoEm");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerNotice_equipmentId_chave_key" ON "CustomerNotice"("equipmentId", "chave");

-- CreateIndex
CREATE UNIQUE INDEX "SincronizacaoPortal_codigo_key" ON "SincronizacaoPortal"("codigo");

-- CreateIndex
CREATE INDEX "SincronizacaoPortal_status_updatedAt_idx" ON "SincronizacaoPortal"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClientEquipment_portalCodigo_key" ON "ClientEquipment"("portalCodigo");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentDocument_equipmentId_origemArquivoId_key" ON "EquipmentDocument"("equipmentId", "origemArquivoId");

-- AddForeignKey
ALTER TABLE "PortalMaintenance" ADD CONSTRAINT "PortalMaintenance_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "ClientEquipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerNotice" ADD CONSTRAINT "CustomerNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerNotice" ADD CONSTRAINT "CustomerNotice_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "ClientEquipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

