-- Campanhas com link por pessoa (Daniel, 16/12/2026: "quem abrir a msg deve
-- gravar no site; vamos passar a fazer mais campanhas").
--
-- So cria tabelas e um enum novos; nada muda no que ja existe.

-- CreateEnum
CREATE TYPE "TipoEventoCampanha" AS ENUM ('ABRIU', 'INICIOU', 'ASSISTIU_FIM', 'CLICOU_CONHECER');

-- CreateTable
CREATE TABLE "Campanha" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "paginaDestino" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "textoWhatsapp" TEXT NOT NULL,
    "emailAssunto" TEXT NOT NULL,
    "emailCorpo" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Campanha_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Destinatario" (
    "id" TEXT NOT NULL,
    "campanhaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "empresa" TEXT,
    "cidade" TEXT,
    "uf" TEXT,
    "telefone" TEXT,
    "email" TEXT,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Destinatario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoCampanha" (
    "id" TEXT NOT NULL,
    "campanhaId" TEXT NOT NULL,
    "destinatarioId" TEXT,
    "tipo" "TipoEventoCampanha" NOT NULL,
    "aparelho" TEXT,
    "navegador" TEXT,
    "cidade" TEXT,
    "uf" TEXT,
    "referer" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoCampanha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Campanha_slug_key" ON "Campanha"("slug");

-- CreateIndex
CREATE INDEX "Campanha_paginaDestino_ativa_idx" ON "Campanha"("paginaDestino", "ativa");

-- CreateIndex
CREATE UNIQUE INDEX "Destinatario_token_key" ON "Destinatario"("token");

-- CreateIndex
CREATE INDEX "Destinatario_campanhaId_idx" ON "Destinatario"("campanhaId");

-- CreateIndex
CREATE INDEX "EventoCampanha_campanhaId_tipo_idx" ON "EventoCampanha"("campanhaId", "tipo");

-- CreateIndex
CREATE INDEX "EventoCampanha_destinatarioId_tipo_idx" ON "EventoCampanha"("destinatarioId", "tipo");

-- AddForeignKey
ALTER TABLE "Destinatario" ADD CONSTRAINT "Destinatario_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "Campanha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoCampanha" ADD CONSTRAINT "EventoCampanha_campanhaId_fkey" FOREIGN KEY ("campanhaId") REFERENCES "Campanha"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoCampanha" ADD CONSTRAINT "EventoCampanha_destinatarioId_fkey" FOREIGN KEY ("destinatarioId") REFERENCES "Destinatario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

