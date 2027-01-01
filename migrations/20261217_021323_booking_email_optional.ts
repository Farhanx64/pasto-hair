import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`__bak_bookings_addons\` AS SELECT * FROM \`bookings_addons\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_bookings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`submission_id\` text NOT NULL,
  	\`cancel_token\` text,
  	\`status\` text DEFAULT 'pending',
  	\`customer_name\` text NOT NULL,
  	\`customer_email\` text,
  	\`customer_phone\` text NOT NULL,
  	\`service\` text NOT NULL,
  	\`notes\` text,
  	\`local_date\` text NOT NULL,
  	\`local_start_time\` text NOT NULL,
  	\`local_end_time\` text NOT NULL,
  	\`time_zone\` text DEFAULT 'America/New_York',
  	\`total_price\` numeric NOT NULL,
  	\`discount_percent\` numeric,
  	\`discount_amount\` numeric,
  	\`promo_code\` text,
  	\`promo_discount_amount\` numeric,
  	\`evening_surcharge\` integer,
  	\`calendar_event_id\` text,
  	\`payment_status\` text DEFAULT 'unpaid',
  	\`payment_method\` text,
  	\`amount_paid\` numeric,
  	\`paid_at\` text,
  	\`terms_accepted_at\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`INSERT INTO \`__new_bookings\`("id", "submission_id", "cancel_token", "status", "customer_name", "customer_email", "customer_phone", "service", "notes", "local_date", "local_start_time", "local_end_time", "time_zone", "total_price", "discount_percent", "discount_amount", "promo_code", "promo_discount_amount", "evening_surcharge", "calendar_event_id", "payment_status", "payment_method", "amount_paid", "paid_at", "terms_accepted_at", "updated_at", "created_at") SELECT "id", "submission_id", "cancel_token", "status", "customer_name", "customer_email", "customer_phone", "service", "notes", "local_date", "local_start_time", "local_end_time", "time_zone", "total_price", "discount_percent", "discount_amount", "promo_code", "promo_discount_amount", "evening_surcharge", "calendar_event_id", "payment_status", "payment_method", "amount_paid", "paid_at", "terms_accepted_at", "updated_at", "created_at" FROM \`bookings\`;`)
  await db.run(sql`DROP TABLE \`bookings\`;`)
  await db.run(sql`ALTER TABLE \`__new_bookings\` RENAME TO \`bookings\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`INSERT OR IGNORE INTO \`bookings_addons\` SELECT * FROM \`__bak_bookings_addons\`;`)
  await db.run(sql`DROP TABLE \`__bak_bookings_addons\`;`)
  await db.run(sql`CREATE UNIQUE INDEX \`bookings_submission_id_idx\` ON \`bookings\` (\`submission_id\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`bookings_cancel_token_idx\` ON \`bookings\` (\`cancel_token\`);`)
  await db.run(sql`CREATE INDEX \`bookings_updated_at_idx\` ON \`bookings\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`bookings_created_at_idx\` ON \`bookings\` (\`created_at\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`__bak_bookings_addons\` AS SELECT * FROM \`bookings_addons\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_bookings\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`submission_id\` text NOT NULL,
  	\`cancel_token\` text,
  	\`status\` text DEFAULT 'pending',
  	\`customer_name\` text NOT NULL,
  	\`customer_email\` text NOT NULL,
  	\`customer_phone\` text NOT NULL,
  	\`service\` text NOT NULL,
  	\`notes\` text,
  	\`local_date\` text NOT NULL,
  	\`local_start_time\` text NOT NULL,
  	\`local_end_time\` text NOT NULL,
  	\`time_zone\` text DEFAULT 'America/New_York',
  	\`total_price\` numeric NOT NULL,
  	\`discount_percent\` numeric,
  	\`discount_amount\` numeric,
  	\`promo_code\` text,
  	\`promo_discount_amount\` numeric,
  	\`evening_surcharge\` integer,
  	\`calendar_event_id\` text,
  	\`payment_status\` text DEFAULT 'unpaid',
  	\`payment_method\` text,
  	\`amount_paid\` numeric,
  	\`paid_at\` text,
  	\`terms_accepted_at\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`INSERT INTO \`__new_bookings\`("id", "submission_id", "cancel_token", "status", "customer_name", "customer_email", "customer_phone", "service", "notes", "local_date", "local_start_time", "local_end_time", "time_zone", "total_price", "discount_percent", "discount_amount", "promo_code", "promo_discount_amount", "evening_surcharge", "calendar_event_id", "payment_status", "payment_method", "amount_paid", "paid_at", "terms_accepted_at", "updated_at", "created_at") SELECT "id", "submission_id", "cancel_token", "status", "customer_name", "customer_email", "customer_phone", "service", "notes", "local_date", "local_start_time", "local_end_time", "time_zone", "total_price", "discount_percent", "discount_amount", "promo_code", "promo_discount_amount", "evening_surcharge", "calendar_event_id", "payment_status", "payment_method", "amount_paid", "paid_at", "terms_accepted_at", "updated_at", "created_at" FROM \`bookings\`;`)
  await db.run(sql`DROP TABLE \`bookings\`;`)
  await db.run(sql`ALTER TABLE \`__new_bookings\` RENAME TO \`bookings\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`INSERT OR IGNORE INTO \`bookings_addons\` SELECT * FROM \`__bak_bookings_addons\`;`)
  await db.run(sql`DROP TABLE \`__bak_bookings_addons\`;`)
  await db.run(sql`CREATE UNIQUE INDEX \`bookings_submission_id_idx\` ON \`bookings\` (\`submission_id\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`bookings_cancel_token_idx\` ON \`bookings\` (\`cancel_token\`);`)
  await db.run(sql`CREATE INDEX \`bookings_updated_at_idx\` ON \`bookings\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`bookings_created_at_idx\` ON \`bookings\` (\`created_at\`);`)
}
