const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');
const {WORK} = require('./sections');

/** статьи, которые были на деве и могли попасть на прод, но разбиты или удалены */
const REMOVED = ['players-and-dm', 'trinkets', 'mounts-and-vehicles', 'combat-encounters', 'example-of-play', 'campaign-journal', 'campaign-premise', 'flavors-of-fantasy', 'campaign-start', 'campaign-planning', 'bastion-turns', 'bastion-map', 'basic-facilities', 'special-facilities', 'bastion-events', 'bastion-fall', 'vision-and-light'];

const COLUMNS = ['id', 'title', 'originalTitle', 'alternativeTitles', 'parentId', 'tags', 'summary', 'description', 'originalDescription', 'source', 'properties'];
const JSON_COLUMNS = ['source', 'properties'];

/**
 * SQL для прода из базы разработки, а не из файлов сборки: статьи правят и на сайте, и скриптами,
 * поэтому актуальна только база. Таблица создаётся, если её нет (синхронизация схемы на проде выключена),
 * строки вставляются или обновляются целиком; родители семейств идут раньше детей из-за внешнего ключа.
 */
async function main() {
	const db = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});
	const [[create]] = await db.query('SHOW CREATE TABLE rule');
	const [rows] = await db.query(`SELECT ${COLUMNS.map((c) => `\`${c}\``).join(', ')} FROM rule ORDER BY parentId IS NOT NULL, id`);
	const update = COLUMNS.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ');
	const value = (row, column) => (JSON_COLUMNS.includes(column) && row[column] != null ? JSON.stringify(row[column]) : row[column]);
	const sql = [
		'-- справочник правил: все статьи из базы разработки',
		create['Create Table'].replace(/^CREATE TABLE/, 'CREATE TABLE IF NOT EXISTS').replace(/ AUTO_INCREMENT=\d+/, '') + ';',
		"SET @add = IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rule' AND COLUMN_NAME = 'properties') = 0, 'ALTER TABLE rule ADD COLUMN properties json NULL', 'SELECT 1');",
		'PREPARE addProperties FROM @add;',
		'EXECUTE addProperties;',
		'DEALLOCATE PREPARE addProperties;',
		'',
		'START TRANSACTION;',
		...rows.map(
			(row) =>
				`INSERT INTO rule (${COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${COLUMNS.map((c) => db.escape(value(row, c))).join(', ')}) ON DUPLICATE KEY UPDATE ${update};`,
		),
		`DELETE FROM rule WHERE id IN (${REMOVED.map((id) => db.escape(id)).join(', ')});`,
		'COMMIT;',
		'',
	].join('\n');
	const target = path.join(WORK, 'out', 'rules-prod.sql');
	fs.writeFileSync(target, sql);
	console.log(`${rows.length} статей; SQL для прода — ${target}`);
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
