const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

const EXTENSION = new RegExp('[.][^.]+' + String.fromCharCode(36));
const IMAGE_COLUMNS = ['id', 'path', 'description', 'credits', 'width', 'height'];
/** иллюстрации книги встают после картинок 5e.tools: у тех порядок с нуля */
const BOOK_ART_ORDER = 10;

function uuidFrom(...parts) {
	const hash = crypto.createHash('sha1').update(parts.join('|')).digest('hex');
	return [hash.slice(0, 8), hash.slice(8, 12), '5' + hash.slice(13, 16), '8' + hash.slice(17, 20), hash.slice(20, 32)].join('-');
}

function quote(value) {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return String(value);
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** все картинки книги по имени файла: из них берутся подпись, автор и размеры */
function bookImages(chapters) {
	const images = new Map();
	const walk = (node) => {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (node.type === 'image' && node.href && node.href.path) {
			const name = node.href.path.split('/').pop().replace(EXTENSION, '');
			if (!images.has(name)) {
				images.set(name, {
					path: node.href.path,
					title: node.title || null,
					credit: node.credit || null,
					width: node.width || null,
					height: node.height || null,
				});
			}
		}
		for (const key of Object.keys(node)) walk(node[key]);
	};
	chapters.forEach((chapter) => walk(chapter.content));
	return images;
}

/** строки для image и связок: id картинки считается от пути, поэтому повторный прогон ничего не плодит */
function rows(artwork, images) {
	const imageRows = new Map();
	const links = {monster_image: [], item_image: []};
	const unknown = [];

	for (const [table, column, map] of [
		['monster_image', 'monsterId', artwork.monsters || {}],
		['item_image', 'itemId', artwork.items || {}],
	]) {
		for (const [id, names] of Object.entries(map)) {
			names.forEach((name, index) => {
				const image = images.get(name) || (artwork.files || {})[name];
				if (!image) {
					unknown.push(name);
					return;
				}
				const imageId = uuidFrom('image', image.path);
				if (!imageRows.has(imageId)) {
					imageRows.set(imageId, [imageId, image.path, image.title, image.credit, image.width, image.height]);
				}
				links[table].push({column, row: [id, imageId, BOOK_ART_ORDER + index]});
			});
		}
	}

	return {images: [...imageRows.values()], links, unknown: [...new Set(unknown)]};
}

function insertSql(table, columns, values) {
	if (!values.length) return '';
	const names = columns.map((c) => `\`${c}\``).join(', ');
	const rowsSql = values.map((row) => `(${row.map(quote).join(', ')})`).join(',\n');
	const updates = columns
		.filter((c) => c !== 'id')
		.map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
		.join(', ');
	return `INSERT INTO \`${table}\` (${names}) VALUES\n${rowsSql}\nON DUPLICATE KEY UPDATE ${updates};\n`;
}

async function apply(data) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});

	for (const image of data.images) {
		await connection.query(
			`INSERT INTO \`image\` (${IMAGE_COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${IMAGE_COLUMNS.map(() => '?').join(', ')})
			 ON DUPLICATE KEY UPDATE \`path\` = VALUES(\`path\`), \`description\` = VALUES(\`description\`), \`credits\` = VALUES(\`credits\`)`,
			image,
		);
	}

	const missing = {monster_image: [], item_image: []};
	for (const [table, links] of Object.entries(data.links)) {
		const entity = table.replace('_image', '');
		const ids = [...new Set(links.map((link) => link.row[0]))];
		if (!ids.length) continue;
		const [known] = await connection.query(`SELECT id FROM \`${entity}\` WHERE id IN (?)`, [ids]);
		const present = new Set(known.map((row) => row.id));
		missing[table] = ids.filter((id) => !present.has(id));

		for (const link of links) {
			if (!present.has(link.row[0])) continue;
			await connection.query(
				`INSERT INTO \`${table}\` (${link.column}, imageId, sortOrder) VALUES (?, ?, ?)
				 ON DUPLICATE KEY UPDATE sortOrder = VALUES(sortOrder)`,
				link.row,
			);
		}
	}

	await connection.end();
	return missing;
}

async function main() {
	const book = ensureDirs(loadBook());
	// картинки берём из несвязанной сборки: в связанной статьи предметов заменены на {@item-block},
	// а вместе с ними исчезают их иллюстрации
	const chapters = JSON.parse(fs.readFileSync(book.ruFile, 'utf8'));
	const images = bookImages(chapters);
	const artwork = book.artwork || {monsters: {}, items: {}};
	const data = rows(artwork, images);

	const sql = [
		`-- Иллюстрации книги ${book.id}, сгенерировано scripts/book/import-art.js`,
		insertSql('image', IMAGE_COLUMNS, data.images),
		insertSql('monster_image', ['monsterId', 'imageId', 'sortOrder'], data.links.monster_image.map((link) => link.row)),
		insertSql('item_image', ['itemId', 'imageId', 'sortOrder'], data.links.item_image.map((link) => link.row)),
	].join('\n');
	const file = path.join(book.out, 'art.sql');
	fs.writeFileSync(file, sql, 'utf8');
	console.log(
		`SQL: ${file} (картинок ${data.images.length}, связок ${data.links.monster_image.length + data.links.item_image.length})`,
	);
	if (data.unknown.length) console.log(`нет таких картинок в книге: ${data.unknown.join(', ')}`);

	if (!process.argv.includes('--apply')) return;
	const missing = await apply(data);
	console.log('записано в базу');
	if (missing.monster_image.length) console.log(`нет таких чудовищ: ${missing.monster_image.join(', ')}`);
	if (missing.item_image.length) console.log(`нет таких предметов: ${missing.item_image.join(', ')}`);
}

if (require.main === module) {
	main().catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
}
