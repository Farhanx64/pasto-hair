import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`UPDATE \`services\` SET \`price\` = 40 WHERE \`id\` = 'haircut' AND \`price\` = 30;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`UPDATE \`services\` SET \`price\` = 30 WHERE \`id\` = 'haircut' AND \`price\` = 40;`)
}
