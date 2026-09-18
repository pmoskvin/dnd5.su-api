const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

const MONSTER_COLUMNS = [
	'id',
	'title',
	'originalTitle',
	'types',
	'subType',
	'size',
	'swarmSize',
	'alignment',
	'ac',
	'acNote',
	'hp',
	'speed',
	'str',
	'dex',
	'con',
	'int',
	'wis',
	'cha',
	'saves',
	'skills',
	'senses',
	'passive',
	'languages',
	'understandLanguages',
	'telepathy',
	'cr',
	'xpLair',
	'immune',
	'conditionImmune',
	'resist',
	'vulnerable',
	'source',
	'description',
];

const TRAIT_COLUMNS = ['id', 'monsterId', 'title', 'originalTitle', 'description', 'originalDescription', 'type', 'actionType'];
const IMAGE_COLUMNS = ['id', 'path', 'description', 'credits', 'width', 'height'];
const LINK_COLUMNS = ['monsterId', 'imageId', 'sortOrder'];

function uuidFrom(...parts) {
	const hash = crypto.createHash('sha1').update(parts.join('|')).digest('hex');
	return [hash.slice(0, 8), hash.slice(8, 12), '5' + hash.slice(13, 16), '8' + hash.slice(17, 20), hash.slice(20, 32)].join('-');
}

function simpleArray(value) {
	if (!value) return null;
	return Array.isArray(value) ? value.join(',') : String(value);
}

function json(value) {
	if (value === undefined || value === null) return null;
	return JSON.stringify(value);
}

function monsterRow(monster) {
	return [
		monster.id,
		monster.title,
		monster.originalTitle,
		simpleArray(monster.types),
		simpleArray(monster.subType),
		json(monster.size),
		monster.swarmSize || null,
		simpleArray(monster.alignment),
		monster.ac ?? null,
		monster.acNote || null,
		monster.hp,
		json(monster.speed),
		monster.str,
		monster.dex,
		monster.con,
		monster.int,
		monster.wis,
		monster.cha,
		json(monster.saves),
		json(monster.skills),
		json(monster.senses),
		monster.passive ?? null,
		json(monster.languages),
		json(monster.understandLanguages),
		json(monster.telepathy),
		monster.cr ?? null,
		monster.xpLair ?? null,
		json(monster.immune),
		json(monster.conditionImmune),
		json(monster.resist),
		json(monster.vulnerable),
		json(monster.source),
		monster.description || null,
	];
}

/** картинки чудовищ: запись в image по пути файла и связка monster_image */
function imageRows(monsters) {
	const images = new Map();
	const links = [];
	for (const monster of monsters) {
		(monster.images || []).forEach((image, index) => {
			const id = uuidFrom('image', image.path);
			if (!images.has(id)) {
				images.set(id, [id, image.path, image.title || null, image.credit || null, image.width || null, image.height || null]);
			}
			links.push([monster.id, id, index]);
		});
	}
	return {images: [...images.values()], links};
}

function traitRows(monster) {
	return monster.features.map((feature, index) => [
		uuidFrom(monster.id, feature.type, String(index), feature.title || ''),
		monster.id,
		feature.title || feature.originalTitle || '',
		feature.originalTitle || null,
		feature.description || '',
		feature.originalDescription || null,
		feature.type,
		feature.actionType || null,
	]);
}

function quote(value) {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return String(value);
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function insertSql(table, columns, rows) {
	if (!rows.length) return '';
	const names = columns.map((c) => `\`${c}\``).join(', ');
	const values = rows.map((row) => `(${row.map(quote).join(', ')})`).join(',\n');
	const updates = columns
		.filter((c) => c !== 'id')
		.map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
		.join(', ');
	return `INSERT INTO \`${table}\` (${names}) VALUES\n${values}\nON DUPLICATE KEY UPDATE ${updates};\n`;
}

async function apply(book, monsters) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
		multipleStatements: true,
	});
	const ids = monsters.map((m) => m.id);

	// записи книги, которых больше нет в выгрузке (например, после переименования id)
	const [stale] = await connection.query(
		"SELECT id FROM monster WHERE JSON_SEARCH(source, 'one', ?) IS NOT NULL AND id NOT IN (?)",
		[book.id, ids],
	);
	if (stale.length) {
		const staleIds = stale.map((row) => row.id);
		await connection.query('DELETE FROM monster_image WHERE monsterId IN (?)', [staleIds]);
		await connection.query('DELETE FROM monster_trait WHERE monsterId IN (?)', [staleIds]);
		await connection.query('DELETE FROM monster WHERE id IN (?)', [staleIds]);
		console.log(`удалены устаревшие записи: ${staleIds.join(', ')}`);
	}

	await connection.query('DELETE FROM monster_trait WHERE monsterId IN (?)', [ids]);
	await connection.query('DELETE FROM monster_image WHERE monsterId IN (?)', [ids]);
	for (const monster of monsters) {
		await connection.query(
			`INSERT INTO \`monster\` (${MONSTER_COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${MONSTER_COLUMNS.map(() => '?').join(', ')})
			ON DUPLICATE KEY UPDATE ${MONSTER_COLUMNS.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
			monsterRow(monster),
		);
		for (const row of traitRows(monster)) {
			await connection.query(
				`INSERT INTO \`monster_trait\` (${TRAIT_COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${TRAIT_COLUMNS.map(() => '?').join(', ')})
				ON DUPLICATE KEY UPDATE ${TRAIT_COLUMNS.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
				row,
			);
		}
	}
	const {images, links} = imageRows(monsters);
	for (const image of images) {
		await connection.query(
			`INSERT INTO \`image\` (${IMAGE_COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${IMAGE_COLUMNS.map(() => '?').join(', ')})
			ON DUPLICATE KEY UPDATE ${IMAGE_COLUMNS.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
			image,
		);
	}
	for (const link of links) {
		await connection.query(
			`INSERT INTO \`monster_image\` (${LINK_COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (?, ?, ?)
			ON DUPLICATE KEY UPDATE sortOrder = VALUES(sortOrder)`,
			link,
		);
	}

	const [rows] = await connection.query('SELECT count(*) n FROM monster WHERE id IN (?)', [ids]);
	const [imageCount] = await connection.query('SELECT count(*) n FROM monster_image WHERE monsterId IN (?)', [ids]);
	console.log(`чудовищ в базе: ${rows[0].n}, картинок привязано: ${imageCount[0].n}`);
	await connection.end();
}

async function main() {
	const book = ensureDirs(loadBook());
	const monsters = JSON.parse(fs.readFileSync(path.join(book.out, 'monsters.json'), 'utf8'));
	const sql = [
		`-- Чудовища ${book.id}: ${monsters.length} записей, сгенерировано scripts/book/import-monsters.js`,
		`DELETE FROM \`monster_trait\` WHERE monsterId IN (${monsters.map((m) => quote(m.id)).join(', ')});`,
		`DELETE FROM \`monster_image\` WHERE monsterId IN (${monsters.map((m) => quote(m.id)).join(', ')});`,
		insertSql('monster', MONSTER_COLUMNS, monsters.map(monsterRow)),
		insertSql('monster_trait', TRAIT_COLUMNS, monsters.flatMap(traitRows)),
		insertSql('image', IMAGE_COLUMNS, imageRows(monsters).images),
		insertSql('monster_image', LINK_COLUMNS, imageRows(monsters).links),
	].join('\n');
	const file = path.join(book.out, 'monsters.sql');
	fs.writeFileSync(file, sql, 'utf8');
	console.log(`SQL: ${file} (${monsters.length} чудовищ, ${monsters.reduce((n, m) => n + m.features.length, 0)} свойств)`);

	if (process.argv.includes('--apply')) await apply(book, monsters);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
