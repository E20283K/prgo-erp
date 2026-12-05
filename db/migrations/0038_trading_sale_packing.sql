ALTER TYPE "public"."trading_doc_status" ADD VALUE 'Packed' BEFORE 'Posted';--> statement-breakpoint
ALTER TABLE "trading_sales" ADD COLUMN "packages_count" integer;--> statement-breakpoint
ALTER TABLE "trading_sales" ADD COLUMN "gross_weight_kg" numeric(12, 3);--> statement-breakpoint
ALTER TABLE "trading_sales" ADD COLUMN "packed_at" timestamp with time zone;