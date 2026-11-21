CREATE TYPE "public"."base_unit" AS ENUM('g', 'ml', 'pc');--> statement-breakpoint
CREATE TYPE "public"."movement_type" AS ENUM('restock', 'production_use', 'wastage', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash', 'momo', 'credit');--> statement-breakpoint
CREATE TYPE "public"."purchase_unit_type" AS ENUM('kg', 'g', 'sack', 'packet', 'litre', 'ml', 'piece', 'tray');--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"base_unit" "base_unit" NOT NULL,
	"purchase_unit_type" "purchase_unit_type" NOT NULL,
	"base_qty_per_purchase_unit" numeric(14, 4) NOT NULL,
	"purchase_price_rwf" numeric(14, 2),
	"unit_cost_rwf" numeric(14, 6),
	"current_stock" numeric(14, 4) DEFAULT '0' NOT NULL,
	"low_stock_threshold" numeric(14, 4),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredients_name_unique" UNIQUE("name"),
	CONSTRAINT "stock_non_negative" CHECK ("ingredients"."current_stock" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product_tiers" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"label" varchar(60) NOT NULL,
	"price_rwf" numeric(12, 2) NOT NULL,
	CONSTRAINT "product_tiers_product_id_label_unique" UNIQUE("product_id","label")
);
--> statement-breakpoint
CREATE TABLE "production_batch_outputs" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"tier_id" integer NOT NULL,
	"units" integer NOT NULL,
	CONSTRAINT "production_batch_outputs_batch_id_tier_id_unique" UNIQUE("batch_id","tier_id")
);
--> statement-breakpoint
CREATE TABLE "production_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_date" date NOT NULL,
	"recipe_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"ingredient_cost_rwf" numeric(14, 2) NOT NULL,
	"overhead_cost_rwf" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_production_cost_rwf" numeric(14, 2) NOT NULL,
	"cost_complete" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "products_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "recipe_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipe_id" integer NOT NULL,
	"ingredient_id" integer NOT NULL,
	"qty_base" numeric(14, 4) NOT NULL,
	"override_unit_cost_rwf" numeric(14, 6),
	"note" varchar(200),
	CONSTRAINT "recipe_items_recipe_id_ingredient_id_unique" UNIQUE("recipe_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_yields" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipe_id" integer NOT NULL,
	"tier_id" integer NOT NULL,
	"units" integer NOT NULL,
	CONSTRAINT "recipe_yields_recipe_id_tier_id_unique" UNIQUE("recipe_id","tier_id")
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"name" varchar(120) NOT NULL,
	"overhead_label" varchar(30),
	"overhead_cost_rwf" numeric(12, 2) DEFAULT '0' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" serial PRIMARY KEY NOT NULL,
	"sale_date" date NOT NULL,
	"tier_id" integer NOT NULL,
	"units_sold" integer NOT NULL,
	"unit_price_rwf" numeric(12, 2) NOT NULL,
	"total_revenue_rwf" numeric(14, 2) NOT NULL,
	"payment_method" "payment_method" DEFAULT 'cash' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "units_non_negative" CHECK ("sales"."units_sold" >= 0),
	CONSTRAINT "revenue_matches" CHECK ("sales"."total_revenue_rwf" = "sales"."units_sold" * "sales"."unit_price_rwf")
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" serial PRIMARY KEY NOT NULL,
	"ingredient_id" integer NOT NULL,
	"movement_type" "movement_type" NOT NULL,
	"qty_delta" numeric(14, 4) NOT NULL,
	"unit_cost_at_move_rwf" numeric(14, 6),
	"total_cost_rwf" numeric(14, 2),
	"reference_type" varchar(30),
	"reference_id" integer,
	"note" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "product_tiers" ADD CONSTRAINT "product_tiers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD CONSTRAINT "production_batch_outputs_batch_id_production_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."production_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD CONSTRAINT "production_batch_outputs_tier_id_product_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."product_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batches" ADD CONSTRAINT "production_batches_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batches" ADD CONSTRAINT "production_batches_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_items" ADD CONSTRAINT "recipe_items_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_items" ADD CONSTRAINT "recipe_items_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_yields" ADD CONSTRAINT "recipe_yields_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_yields" ADD CONSTRAINT "recipe_yields_tier_id_product_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."product_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_tier_id_product_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."product_tiers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pb_date_idx" ON "production_batches" USING btree ("batch_date");--> statement-breakpoint
CREATE INDEX "sales_date_idx" ON "sales" USING btree ("sale_date");--> statement-breakpoint
CREATE INDEX "sm_ing_date_idx" ON "stock_movements" USING btree ("ingredient_id","created_at");--> statement-breakpoint
CREATE FUNCTION reject_stock_movement_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements is append-only';
END;
$$;--> statement-breakpoint
CREATE TRIGGER stock_movements_append_only
BEFORE UPDATE OR DELETE ON "stock_movements"
FOR EACH ROW EXECUTE FUNCTION reject_stock_movement_mutation();