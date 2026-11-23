CREATE TABLE "batch_template_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"template_id" integer NOT NULL,
	"ingredient_id" integer NOT NULL,
	"qty_base" numeric(14, 4) NOT NULL,
	"note" varchar(200),
	"actor_user_id" integer,
	CONSTRAINT "batch_template_items_template_id_ingredient_id_unique" UNIQUE("template_id","ingredient_id")
);
--> statement-breakpoint
CREATE TABLE "batch_template_outputs" (
	"id" serial PRIMARY KEY NOT NULL,
	"template_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"units" integer NOT NULL,
	"actor_user_id" integer,
	CONSTRAINT "batch_template_outputs_template_id_product_id_unique" UNIQUE("template_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "batch_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"overhead_cost_rwf" numeric(12, 2) DEFAULT '0' NOT NULL,
	"actor_user_id" integer,
	CONSTRAINT "batch_templates_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ALTER COLUMN "tier_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD COLUMN "product_id" integer;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD COLUMN "price_rwf_snapshot" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "production_batches" ADD COLUMN "expected_sale_rwf" numeric(14, 2);--> statement-breakpoint
ALTER TABLE "production_requests" ALTER COLUMN "tier_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_transfers" ALTER COLUMN "tier_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_stock" ALTER COLUMN "tier_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sales" ALTER COLUMN "tier_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "price_rwf" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "product_id" integer;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD COLUMN "product_id" integer;--> statement-breakpoint
ALTER TABLE "batch_template_items" ADD CONSTRAINT "batch_template_items_template_id_batch_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."batch_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_template_items" ADD CONSTRAINT "batch_template_items_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_template_items" ADD CONSTRAINT "batch_template_items_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_template_outputs" ADD CONSTRAINT "batch_template_outputs_template_id_batch_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."batch_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_template_outputs" ADD CONSTRAINT "batch_template_outputs_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_template_outputs" ADD CONSTRAINT "batch_template_outputs_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_templates" ADD CONSTRAINT "batch_templates_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD CONSTRAINT "production_batch_outputs_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_transfers" ADD CONSTRAINT "shop_transfers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_batch_outputs" ADD CONSTRAINT "production_batch_outputs_batch_id_product_id_unique" UNIQUE("batch_id","product_id");--> statement-breakpoint
INSERT INTO "products" ("name", "price_rwf") VALUES ('Cake big', '500'), ('Amandazi big', '500'), ('Amandazi ipaki', NULL) ON CONFLICT ("name") DO NOTHING;--> statement-breakpoint
CREATE TEMP TABLE "products_first_tier_map" ON COMMIT DROP AS
SELECT t.id AS tier_id,
       COALESCE((SELECT p2.id FROM "products" p2 WHERE p2.name = CASE
         WHEN p.name IN ('Cake', 'Cake small') AND t.label = 'Large' THEN 'Cake big'
         WHEN p.name IN ('Cake', 'Cake small') THEN 'Cake small'
         WHEN p.name IN ('Umundazi', 'Amandazi small') AND t.label = 'Large' THEN 'Amandazi big'
         WHEN p.name IN ('Umundazi', 'Amandazi small') THEN 'Amandazi small'
         WHEN p.name IN ('Pain Coupé', 'Paincoupe') THEN 'Paincoupe'
         WHEN p.name IN ('Chapati', 'Capati') THEN 'Capati'
         ELSE p.name END), p.id) AS product_id
FROM "product_tiers" t JOIN "products" p ON p.id = t.product_id;--> statement-breakpoint
UPDATE "production_batch_outputs" o SET product_id = m.product_id, price_rwf_snapshot = t.price_rwf
FROM "products_first_tier_map" m JOIN "product_tiers" t ON t.id = m.tier_id
WHERE o.tier_id = m.tier_id AND o.product_id IS NULL;--> statement-breakpoint
UPDATE "sales" s SET product_id = m.product_id
FROM "products_first_tier_map" m WHERE s.tier_id = m.tier_id AND s.product_id IS NULL;--> statement-breakpoint
UPDATE "shop_transfers" st SET product_id = m.product_id
FROM "products_first_tier_map" m WHERE st.tier_id = m.tier_id AND st.product_id IS NULL;--> statement-breakpoint
UPDATE "products" SET name = 'Capati' WHERE name = 'Chapati';--> statement-breakpoint
UPDATE "products" SET name = 'Paincoupe' WHERE name = 'Pain Coupé';--> statement-breakpoint
UPDATE "products" SET name = 'Amandazi small' WHERE name = 'Umundazi';--> statement-breakpoint
UPDATE "products" SET name = 'Cake small' WHERE name = 'Cake';--> statement-breakpoint
UPDATE "products" SET price_rwf = CASE name
  WHEN 'Sandwich' THEN '1500' WHEN 'Paincoupe' THEN '1500' WHEN 'Capati' THEN '200'
  WHEN 'Isambusa' THEN '700' WHEN 'Amandazi small' THEN '200' WHEN 'Amandazi big' THEN '500'
  WHEN 'Cake small' THEN '300' WHEN 'Cake big' THEN '500' END
WHERE name IN ('Sandwich', 'Paincoupe', 'Capati', 'Isambusa', 'Amandazi small', 'Amandazi big', 'Cake small', 'Cake big');