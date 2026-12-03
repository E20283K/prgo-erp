DROP INDEX "warehouses_type_idx";--> statement-breakpoint
ALTER TABLE "warehouses" DROP COLUMN "type";--> statement-breakpoint
DROP TYPE "public"."warehouse_type";