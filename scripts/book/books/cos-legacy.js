/**
 * Древесник 2014 года: блок книги уходит в legacy_monster как старая редакция `tree-blight` (XMM),
 * глава показывает `{@statblock legacy-tree-blight}`. Запись `tree-blight-cos` создаётся обычным импортом
 * и здесь удаляется, поэтому SQL один для дева и прода и выполняется после миграции книги.
 *
 *   node scripts/book/books/cos-legacy.js <файл.sql> --apply
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const OLD = 'tree-blight-cos';
const BASE = 'tree-blight';
const LEGACY = 'legacy-tree-blight';

(async () => {
	const db = await mysql.createConnection({host: process.env.DB_HOST, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, charset: 'utf8mb4', multipleStatements: true});
	const columns = async (table) =>
		(await db.query('SELECT column_name c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position', [table]))[0].map((row) => row.c);
	const legacy = (await columns('legacy_monster')).filter((column) => column !== 'updatedAt');
	const traits = (await columns('legacy_monster_trait')).filter((column) => !['updatedAt', 'id', 'monsterId', 'order'].includes(column));
	const col = (list) => list.map((column) => `\`${column}\``).join(', ');

	const sql = `-- Древесник CoS → старая редакция legacy-tree-blight у tree-blight (XMM)
START TRANSACTION;
INSERT INTO legacy_monster (${col(legacy)})
	SELECT ${legacy.map((column) => (column === 'id' ? `'${LEGACY}'` : `\`${column}\``)).join(', ')} FROM monster
	WHERE id = '${OLD}' AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM legacy_monster WHERE id = '${LEGACY}') y);
INSERT INTO legacy_monster_trait (id, monsterId, \`order\`, ${col(traits)})
	SELECT UUID(), '${LEGACY}', 10 * ROW_NUMBER() OVER (PARTITION BY type ORDER BY title), ${col(traits)} FROM monster_trait
	WHERE monsterId = '${OLD}' AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM legacy_monster_trait WHERE monsterId = '${LEGACY}') z);
INSERT IGNORE INTO monster_legacy_monster (monsterId, legacyMonsterId) SELECT '${BASE}', id FROM legacy_monster WHERE id = '${LEGACY}';
UPDATE IGNORE monster_image SET monsterId = '${BASE}', sortOrder = sortOrder + 100 WHERE monsterId = '${OLD}';
DELETE FROM monster_image WHERE monsterId = '${OLD}';
DELETE FROM monster_trait WHERE monsterId = '${OLD}';
DELETE FROM monster WHERE id = '${OLD}';
COMMIT;
`;
	const out = process.argv[2];
	fs.writeFileSync(out, sql, 'utf8');
	if (process.argv.includes('--apply')) {
		await db.query(sql);
		// ссылки в главах: у старой редакции свой адрес
		const [chapters] = await db.query("SELECT id FROM book_chapter WHERE bookId = 'CoS'");
		for (const {id} of chapters) {
			const [[{content}]] = await db.query('SELECT content FROM book_chapter WHERE id = ?', [id]);
			const text = typeof content === 'string' ? content : JSON.stringify(content);
			const next = text
				.replaceAll(`{@statblock ${OLD}}`, `{@statblock ${LEGACY}}`)
				.replace(new RegExp(`{@monster ${OLD}, ([^}]*)}`, 'g'), `{@monster ${BASE}, $1, ${LEGACY}}`);
			if (next !== text) await db.query('UPDATE book_chapter SET content = ? WHERE id = ?', [next, id]);
		}
		console.log('готово');
	}
	await db.end();
})();
