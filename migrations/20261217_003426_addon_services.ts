import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`addons_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` text NOT NULL,
  	\`path\` text NOT NULL,
  	\`services_id\` text,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`addons\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`services_id\`) REFERENCES \`services\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`addons_rels_order_idx\` ON \`addons_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`addons_rels_parent_idx\` ON \`addons_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`addons_rels_path_idx\` ON \`addons_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`addons_rels_services_id_idx\` ON \`addons_rels\` (\`services_id\`);`)
  await db.run(sql`INSERT INTO \`addons\` (\`id\`, \`name\`, \`price\`, \`duration_minutes\`, \`active\`, \`description\`)
    SELECT 'addon-haircut', 'Haircut', \`price\`, \`duration_minutes\`, 1, ''
    FROM \`services\`
    WHERE \`id\` = 'haircut'
      AND EXISTS (SELECT 1 FROM \`services\` WHERE \`id\` = 'perm')
      AND NOT EXISTS (SELECT 1 FROM \`addons\` WHERE \`id\` = 'addon-haircut');`)
  await db.run(sql`INSERT INTO \`addons_rels\` (\`order\`, \`parent_id\`, \`path\`, \`services_id\`)
    SELECT 1, 'addon-haircut', 'services', 'perm'
    WHERE EXISTS (SELECT 1 FROM \`addons\` WHERE \`id\` = 'addon-haircut')
      AND EXISTS (SELECT 1 FROM \`services\` WHERE \`id\` = 'perm');`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`addons_rels\`;`)
  await db.run(sql`DELETE FROM \`addons\` WHERE \`id\` = 'addon-haircut';`)
}
