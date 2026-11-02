const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const SHARP_PATH = process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp';
const sharp = require(SHARP_PATH);

const {loadBook, ensureDirs} = require('./config');
const {folderHashes, findTwin, remember} = require('./dedupe');

const TOKENS = process.env.TOKENS_DIR || 'D:/IdeaProjects/dnd2-images/monster-tokens';
const TOKEN_BASE = 'monster-tokens';
const MIRROR = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/bestiary/tokens';
const SIZES = [200, 400, 900];
const IMAGE_COLUMNS = ['id', 'path', 'description', 'credits', 'width', 'height'];

function uuidFrom(...parts) {
	const hash = crypto.createHash('sha1').update(parts.join('|')).digest('hex');
	return [hash.slice(0, 8), hash.slice(8, 12), '5' + hash.slice(13, 16), '8' + hash.slice(17, 20), hash.slice(20, 32)].join('-');
}

/** адрес токена на 5e.tools: папка — код книги, имя файла — английское название чудовища */
function tokenUrls(sources, name) {
	// в именах файлов 5e.tools нет кавычек: «Iarno "Glasstaff" Albrek» лежит как «Iarno Glasstaff Albrek»
	const names = [name, name.split(String.fromCharCode(34)).join(String.fromCharCode()).split("  ").join(" ")];
	return sources.flatMap((source) => [...new Set(names)].map((item) => `${MIRROR}/${encodeURIComponent(source)}/${encodeURIComponent(item)}.webp`));
}

async function download(url) {
	const response = await fetch(url);
	if (!response.ok) return null;
	return Buffer.from(await response.arrayBuffer());
}

async function saveToken(id, buffer) {
	const target = path.join(TOKENS, `${id}.webp`);
	await sharp(buffer).webp({lossless: true}).toFile(target);
	const meta = await sharp(target).metadata();
	for (const size of SIZES) {
		await sharp(target)
			.resize(size, size, {fit: 'inside', withoutEnlargement: true})
			.webp({quality: 90})
			.toFile(path.join(TOKENS, String(size), `${id}.webp`));
	}
	return meta;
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

/** запись в базу: тем же, чем и SQL, — картинки токенов и ссылка на них у чудовища */
async function apply(images, tokens) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});
	for (const image of images) {
		await connection.query(
			`INSERT INTO \`image\` (${IMAGE_COLUMNS.map((c) => `\`${c}\``).join(', ')}) VALUES (${IMAGE_COLUMNS.map(() => '?').join(', ')})
			 ON DUPLICATE KEY UPDATE \`path\` = VALUES(\`path\`), \`width\` = VALUES(\`width\`), \`height\` = VALUES(\`height\`)`,
			image,
		);
	}
	for (const [id, imageId] of tokens) {
		await connection.query('UPDATE `monster` SET `tokenId` = ? WHERE `id` = ?', [imageId, id]);
	}
	await connection.end();
	console.log('записано в базу');
}

async function main() {
	const book = ensureDirs(loadBook());
	const source = path.join(book.out, 'monsters.json');
	if (!fs.existsSync(source)) throw new Error(`Сначала merge-monsters.js: нет ${source}`);
	const monsters = JSON.parse(fs.readFileSync(source, 'utf8'));
	for (const size of SIZES) fs.mkdirSync(path.join(TOKENS, String(size)), {recursive: true});


	// тот же токен часто повторяется у роя и одиночки: одинаковые файлы не плодим
	const published = folderHashes(TOKENS);
	const twins = [];
	const images = [];
	const tokens = [];
	const saved = [];
	const missing = [];

	for (const monster of monsters) {
		const target = path.join(TOKENS, `${monster.id}.webp`);
		if (!fs.existsSync(target)) {
			const name = monster.originalTitle || monster.title;
			let buffer = null;
			for (const url of tokenUrls(book.artSources || book.englishBooks || [book.id], name)) {
				buffer = await download(url);
				if (buffer) break;
			}
			if (!buffer) {
				missing.push(`${monster.title} (${name})`);
				continue;
			}
			const twin = findTwin(published, buffer);
			if (twin) twins.push(`${monster.id} = ${twin.replace(/[.]webp$/, '')}`);
			await saveToken(monster.id, buffer);
			remember(published, buffer, `${monster.id}.webp`);
		}

		const meta = await sharp(target).metadata();
		const imagePath = `${TOKEN_BASE}/${monster.id}.webp`;
		const imageId = uuidFrom('image', imagePath);
		images.push([imageId, imagePath, null, null, meta.width || null, meta.height || null]);
		tokens.push([monster.id, imageId]);
		saved.push(monster.id);
	}

	const sql = [
		`-- Токены чудовищ ${book.id}, сгенерировано scripts/book/tokens.js`,
		insertSql('image', IMAGE_COLUMNS, images),
		...tokens.map(([id, imageId]) => `UPDATE \`monster\` SET \`tokenId\` = ${quote(imageId)} WHERE \`id\` = ${quote(id)};`),
	].join('\n');
	const file = path.join(book.out, 'tokens.sql');
	fs.writeFileSync(file, sql, 'utf8');

	console.log(`токенов у чудовищ книги: ${saved.length} из ${monsters.length}`);
	console.log(`SQL: ${file}`);
	if (missing.length) console.log(`нет токена на 5e.tools: ${missing.join(', ')}`);
	if (twins.length) console.log(`такой же токен уже есть: ${twins.join(', ')}`);

	if (process.argv.includes('--apply')) await apply(images, tokens);
}

if (require.main === module) {
	main().catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
}
