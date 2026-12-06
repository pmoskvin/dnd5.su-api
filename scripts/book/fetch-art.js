const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});

const SHARP_PATH = process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp';
const sharp = require(SHARP_PATH);

const {loadBook, ensureDirs} = require('./config');
const {folderHashes, findTwin, remember} = require('./dedupe');

/**
 * Иллюстрации чудовищ с зеркала 5e.tools — для книг, распарсенных из OCR,
 * где картинок вёрстки нет. Файлы ложатся в dnd2-images/books/<книга>/<id>.webp,
 * а рядом со скриптом пишется books/<книга>-art.js для import-art.js.
 */
const BOOKS_DIR = process.env.BOOK_IMAGES_DIR || 'D:/IdeaProjects/dnd2-images/books';
const MIRROR = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/bestiary';

async function download(url) {
	const response = await fetch(url);
	if (response.ok) return Buffer.from(await response.arrayBuffer());
	// сырой URL GitHub не отдаёт файлы с апострофом («Nar'l Xibrindas.webp») — забираем через API
	const found = url.match(/5etools-img\/main\/(.+)$/);
	if (!found) return null;
	const api = await fetch(
		`https://api.github.com/repos/5etools-mirror-3/5etools-img/contents/${found[1].replace(/'/g, '%27')}`,
	);
	if (!api.ok) return null;
	const data = await api.json();
	return data.content ? Buffer.from(data.content, 'base64') : null;
}

/** адреса иллюстрации: папка — код книги, имя файла — английское название чудовища */
function artUrls(sources, name) {
	const names = [name, name.split(String.fromCharCode(34)).join('').split('  ').join(' ')];
	return sources.flatMap((source) => [...new Set(names)].map((item) => `${MIRROR}/${encodeURIComponent(source)}/${encodeURIComponent(item)}.webp`));
}

async function main() {
	const book = ensureDirs(loadBook());
	const source = path.join(book.out, 'monsters.json');
	if (!fs.existsSync(source)) throw new Error(`Сначала merge-monsters.js: нет ${source}`);
	const monsters = JSON.parse(fs.readFileSync(source, 'utf8'));

	const folder = path.join(BOOKS_DIR, book.name);
	fs.mkdirSync(folder, {recursive: true});
	const published = folderHashes(folder);
	// переизданные чудовища хранят арт под кодом исходной книги (MTF/VGM для BGDIA)
	const sources = book.artSources || book.englishBooks || [book.id];

	const files = {};
	const artwork = {};
	const missing = [];
	for (const monster of monsters) {
		const name = `${monster.id}.webp`;
		const target = path.join(folder, name);
		if (!fs.existsSync(target)) {
			const title = monster.originalTitle || monster.title;
			// имена файлов не всегда повторяют название: «Osvaldo.webp», «The Gralhunds.webp»
			const aliases = (book.artNames && book.artNames[monster.id]) || [];
			let buffer = null;
			for (const url of sources.flatMap((s) => artUrls([s], title).concat(aliases.flatMap((a) => artUrls([s], a))))) {
				buffer = await download(url);
				if (buffer) break;
			}
			if (!buffer) {
				missing.push(`${monster.title} (${title})`);
				continue;
			}
			const twin = findTwin(published, buffer);
			if (twin) console.log(`такая же картинка уже есть: ${monster.id} = ${twin.replace(/\.webp$/, '')}`);
			await sharp(buffer).webp({lossless: true}).toFile(target);
			remember(published, buffer, name);
		}
		const meta = await sharp(target).metadata();
		const base = monster.id;
		files[base] = {path: `books/${book.name}/${name}`, width: meta.width || null, height: meta.height || null};
		artwork[monster.id] = [base];
	}

	// books/<книга>-art.js — то, что читает import-art.js
	const artFile = path.join(__dirname, 'books', `${book.name}-art.js`);
	const js =
		`// Иллюстрации чудовищ ${book.id} с зеркала 5e.tools — сгенерировано fetch-art.js\n` +
		`module.exports = {\n\tmonsters: ${JSON.stringify(artwork, null, '\t').replace(/\n/g, '\n\t')},\n` +
		`\tfiles: ${JSON.stringify(files, null, '\t').replace(/\n/g, '\n\t')},\n};\n`;
	fs.writeFileSync(artFile, js, 'utf8');

	console.log(`иллюстраций: ${Object.keys(artwork).length} из ${monsters.length} → ${folder}`);
	console.log(`конфиг: ${artFile}`);
	if (missing.length) console.log(`нет иллюстрации на 5e.tools: ${missing.join(', ')}`);
}

if (require.main === module) {
	main().catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
}
