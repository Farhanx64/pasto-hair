import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`bookings\` ADD \`payment_status\` text DEFAULT 'unpaid';`)
  await db.run(sql`ALTER TABLE \`bookings\` ADD \`payment_method\` text;`)
  await db.run(sql`ALTER TABLE \`bookings\` ADD \`amount_paid\` numeric;`)
  await db.run(sql`ALTER TABLE \`bookings\` ADD \`paid_at\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`bookings\` DROP COLUMN \`payment_status\`;`)
  await db.run(sql`ALTER TABLE \`bookings\` DROP COLUMN \`payment_method\`;`)
  await db.run(sql`ALTER TABLE \`bookings\` DROP COLUMN \`amount_paid\`;`)
  await db.run(sql`ALTER TABLE \`bookings\` DROP COLUMN \`paid_at\`;`)
}
