ALTER TYPE "purchase_unit_type" ADD VALUE IF NOT EXISTS 'carton';--> statement-breakpoint
ALTER TABLE "production_batches" ALTER COLUMN "recipe_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "sale_tier_id" integer;--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "sale_price_rwf" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "sale_units" integer;--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "profit_rwf" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "production_batches" ADD CONSTRAINT "production_batches_sale_tier_id_product_tiers_id_fk" FOREIGN KEY ("sale_tier_id") REFERENCES "product_tiers"("id") ON DELETE restrict ON UPDATE no action;
