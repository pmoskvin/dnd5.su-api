const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

const COLUMNS = ['id', 'title', 'originalTitle', 'description', 'type', 'rarity', 'wondrous', 'reqAttune', 'reqAttuneText', 'weight', 'source'];

function row(item) {
	return [
		item.id,
		item.title,
		item.originalTitle,
		item.description || '',
		item.type || null,
		item.rarity || null,
		item.wondrous ? 1 : 0,
		item.reqAttune ? 1 : 0,
		item.reqAttuneText || null,
		item.weight ?? null,
		JSON.stringify(item.source),
	];
}

function quote(value) {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return String(value);
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function insertSql(rows) {
	const names = COLUMNS.map((c) => `\`${c}\``).join(', ');
	const values = rows.map((r) => `(${r.map(quote).join(', ')})`).join(',\n');
	const updates = COLUMNS.filter((c) => c !== 'id')
		.map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
		.join(', ');
	return `INSERT INTO \`item\` (${names}) VALUES\n${values}\nON DUPLICATE KEY UPDATE ${updates};\n`;
}

async function apply(items) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});
	for (const item of items) {
		await connection.query(
			`INSERT INTO \`item\` (${COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})
			ON DUPLICATE KEY UPDATE ${COLUMNS.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
			row(item),
		);
	}
	const [rows] = await connection.query('SELECT count(*) n FROM item WHERE id IN (?)', [items.map((i) => i.id)]);
	console.log(`предметов в базе: ${rows[0].n}`);
	await connection.end();
}

async function main() {
	const book = ensureDirs(loadBook());
	const items = JSON.parse(fs.readFileSync(path.join(book.out, 'items.json'), 'utf8'));
	const file = path.join(book.out, 'items.sql');
	fs.writeFileSync(file, `-- Предметы ${book.id}: ${items.length} записей\n${insertSql(items.map(row))}`, 'utf8');
	console.log(`SQL: ${file} (${items.length} предметов)`);
	if (process.argv.includes('--apply')) await apply(items);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
