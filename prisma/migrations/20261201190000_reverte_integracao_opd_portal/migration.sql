-- Desfaz 20261201120000_integracao_opd_portal: a integracao pela OPD saiu.
-- Nenhum equipamento chegou a ser gravado por ela (as 13 OPDs ficaram pendentes).

-- DropIndex
DROP INDEX "ClientEquipment_opdNumero_key";

-- DropIndex
DROP INDEX "EquipmentDocument_equipmentId_origemArquivoId_key";

-- AlterTable
ALTER TABLE "ClientEquipment" DROP COLUMN "opdNumero",
DROP COLUMN "sincronizadoEm",
DROP COLUMN "tipoProduto";

-- AlterTable
ALTER TABLE "EquipmentDocument" DROP COLUMN "origemArquivoId";

-- DropTable
DROP TABLE "SincronizacaoOpd";

-- DropEnum
DROP TYPE "SincronizacaoStatus";

