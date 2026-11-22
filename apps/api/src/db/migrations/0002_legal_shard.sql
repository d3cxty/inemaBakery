CREATE TYPE "public"."batch_mode" AS ENUM('default', 'override', 'custom', 'reverse');--> statement-breakpoint
CREATE TYPE "public"."production_request_status" AS ENUM('pending', 'in_progress', 'fulfilled', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('admin', 'worker', 'alimentation');--> statement-breakpoint
CREATE TYPE "public"."shop_transfer_status" AS ENUM('pending', 'confirmed');--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_user_id" integer,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" integer,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "production_batch_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"ingredient_id" integer NOT NULL,
	"qty_base" numeric(14, 4) NOT NULL,
	"unit_cost_rwf_snapshot" numeric(14, 6),
	"line_cost_rwf_snapshot" numeric(14, 2),
	"override_unit_cost_rwf_snapshot" numeric(14, 6),
	"note" varchar(200),
	"actor_user_id" integer,
	CONSTRAINT "production_batch_items_batch_id_ingredient_id_unique" UNIQUE("batch_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "production_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"tier_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"notes" varchar(500),
	"status" "production_request_status" DEFAULT 'pending' NOT NULL,
	"requested_by_user_id" integer NOT NULL,
	"fulfilled_by_batch_id" integer,
	"actor_user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_reconciliations" (
	"id" serial PRIMARY KEY NOT NULL,
	"reconciliation_date" date NOT NULL,
	"counted_cash_rwf" numeric(14, 2) NOT NULL,
	"counted_momo_rwf" numeric(14, 2) NOT NULL,
	"expected_rwf" numeric(14, 2) NOT NULL,
	"variance_rwf" numeric(14, 2) NOT NULL,
	"reason" varchar(500),
	"signed_off_by_user_id" integer NOT NULL,
	"actor_user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_reconciliations_reconciliation_date_unique" UNIQUE("reconciliation_date")
);
--> statement-breakpoint
CREATE TABLE "shop_stock" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"tier_id" integer NOT NULL,
	"units_available" integer DEFAULT 0 NOT NULL,
	"units_sold" integer DEFAULT 0 NOT NULL,
	"unsold_units" integer DEFAULT 0 NOT NULL,
	"wasted_units" integer DEFAULT 0 NOT NULL,
	"actor_user_id" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_stock_product_id_tier_id_unique" UNIQUE("product_id","tier_id")
);
--> statement-breakpoint
CREATE TABLE "shop_transfers" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"production_request_id" integer,
	"tier_id" integer NOT NULL,
	"units_sent" integer NOT NULL,
	"status" "shop_transfer_status" DEFAULT 'pending' NOT NULL,
	"sent_by_user_id" integer NOT NULL,
	"confirmed_by_user_id" integer,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"actor_user_id" integer
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"phone" varchar(20) NOT NULL,
	"pin_hash" varchar(255) NOT NULL,
	"role" "role" NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "product_tiers" DROP CONSTRAINT "product_tiers_product_id_label_unique";--> statement-breakpoint
ALTER TABLE "ingredients" DROP CONSTRAINT "stock_non_negative";--> statement-breakpoint
ALTER TABLE "ingredients" ALTER COLUMN "base_unit" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."base_unit";--> statement-breakpoint
CREATE TYPE "public"."base_unit" AS ENUM('gram', 'piece', 'fraction', 'flat');--> statement-breakpoint
ALTER TABLE "ingredients" ALTER COLUMN "base_unit" SET DATA TYPE "public"."base_unit" USING CASE "base_unit"::text WHEN 'g' THEN 'gram' WHEN 'pc' THEN 'piece' WHEN 'ml' THEN 'gram' ELSE 'flat' END::"public"."base_unit";--> statement-breakpoint
ALTER TABLE "product_tiers" ALTER COLUMN "price_rwf" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ingredients" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "product_tiers" ADD COLUMN "effective_date" date DEFAULT CURRENT_DATE NOT NULL;--> statement-breakpoint
ALTER TABLE "product_tiers" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "product_tiers" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "mode" "batch_mode" DEFAULT 'default' NOT NULL;--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "recipe_items" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "recipe_yields" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "base_recipe_units" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_items" ADD CONSTRAINT "production_batch_items_batch_id_production_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."production_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_items" ADD CONSTRAINT "production_batch_items_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_items" ADD CONSTRAINT "production_batch_items_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_requests" ADD CONSTRAINT "production_requests_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_requests" ADD CONSTRAINT "production_requests_tier_id_product_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."product_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_requests" ADD CONSTRAINT "production_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_requests" ADD CONSTRAINT "production_requests_fulfilled_by_batch_id_production_batches_id_fk" FOREIGN KEY ("fulfilled_by_batch_id") REFERENCES "public"."production_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_requests" ADD CONSTRAINT "production_requests_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_reconciliations" ADD CONSTRAINT "shop_reconciliations_signed_off_by_user_id_users_id_fk" FOREIGN KEY ("signed_off_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_reconciliations" ADD CONSTRAINT "shop_reconciliations_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_stock" ADD CONSTRAINT "shop_stock_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_stock" ADD CONSTRAINT "shop_stock_tier_id_product_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."product_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_stock" ADD CONSTRAINT "shop_stock_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_batch_id_production_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."production_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_production_request_id_production_requests_id_fk" FOREIGN KEY ("production_request_id") REFERENCES "public"."production_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_tier_id_product_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."product_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_sent_by_user_id_users_id_fk" FOREIGN KEY ("sent_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_confirmed_by_user_id_users_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_tiers" ADD CONSTRAINT "product_tiers_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD CONSTRAINT "production_batch_outputs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batches" ADD CONSTRAINT "production_batches_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_items" ADD CONSTRAINT "recipe_items_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_yields" ADD CONSTRAINT "recipe_yields_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_tiers" ADD CONSTRAINT "product_tiers_product_id_label_effective_date_unique" UNIQUE("product_id","label","effective_date");--> statement-breakpoint
CREATE FUNCTION reject_append_only_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only row cannot be updated or deleted';
END;
$$;--> statement-breakpoint
CREATE TRIGGER audit_log_append_only
BEFORE UPDATE OR DELETE ON "audit_log"
FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();--> statement-breakpoint
CREATE TRIGGER product_tiers_append_only
BEFORE UPDATE OR DELETE ON "product_tiers"
FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();