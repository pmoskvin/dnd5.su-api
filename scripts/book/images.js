const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {execFileSync} = require('child_process');

const SHARP_PATH = process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp';
const sharp = require(SHARP_PATH);

/** форматы вёрстки, которые sharp не читает: их разворачивает ImageMagick */
const MAGICK = process.env.MAGICK_PATH || 'C:/Program Files/ImageMagick-7.1.2-Q16-HDRI/magick.exe';
const LAYERED = new RegExp('[.](psd|psb|tif|tiff|ai|eps)' + String.fromCharCode(36), 'i');

const {loadBook, ensureDirs, skipImage} = require('./config');
const {folderHashes, findTwin, remember} = require('./dedupe');

const book = ensureDirs(loadBook());
const TARGET = book.images;
const SIZES = [200, 400, 900];
const BOOK_FOLDERS = new RegExp('/(art|monsters|items|handout)/', 'i');
const ROOT_PREFIX = book.root.toLowerCase();

function kebab(name) {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

function englishNames() {
	const files = book.englishFiles
		.map((source) => (source.name ? source.file : book.englishFile))
		.filter((file) => fs.existsSync(file));
	if (!files.length) return [];
	const sources = files.map((file) => JSON.parse(fs.readFileSync(file, 'utf8')));
	const names = new Set();
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (typeof node.path === 'string') names.add(node.path.split('/').pop());
		for (const key of Object.keys(node)) walk(node[key]);
	})(sources.map((source) => source.data));
	return [...names];
}

function withoutPlayer(name, base, english) {
	if (base.includes('-player') || !name.includes('-player')) return name;
	const slug = name.replace(/^[0-9]+-/, '').replace('-player', '');
	return english.find((other) => other.replace(/^[0-9]+-/, '') === slug) || name.replace('-player', '');
}

function publishedName(file, english) {
	const base = file.replace(/\.[^.]+$/, '');
	const exact = english.find((name) => name === file);
	if (exact) return exact;
	const sameBase = english.find((name) => name.replace(/\.[^.]+$/, '') === base);
	if (sameBase) return sameBase;
	const prefixed = english.find((name) => name.startsWith(base + '.'));
	if (prefixed) return withoutPlayer(prefixed, base, english);
	// номер в имени вёрстки бывает чужим («212-f5-ru»), поэтому сначала сверяем само название
	const title = base.replace(/^\d{3}-/, '').replace(/-ru$/, '');
	const sameTitle = english.find((name) => name.replace(/^\d{3}-/, '').replace(/\.[^.]+$/, '') === title);
	if (sameTitle) return withoutPlayer(sameTitle, base, english);
	const number = base.match(/^(\d{3})-/);
	if (number) {
		const byNumber = english.filter((name) => name.startsWith(number[1] + '-'));
		if (byNumber.length === 1) return withoutPlayer(byNumber[0], base, english);
	}
	return kebab(base) + '.webp';
}

/** страницы, которые на сайте заменены картинками из PDF: графика вёрстки с них не нужна */
function replacedPages() {
	const pages = new Set();
	for (const chapter of book.chapters || []) {
		for (const range of chapter.replacePages || []) {
			for (let page = range.from; page <= range.to; page += 1) pages.add(page);
		}
	}
	return pages;
}

function sources(english) {
	const graphics = JSON.parse(fs.readFileSync(book.graphicsFile, 'utf8').replace(/[\u0000-\u001f]/g, ' '));
	const links = new Map();
	const folders = new Set();
	const replaced = replacedPages();
	for (const graphic of graphics) {
		if (!graphic.link) continue;
		if (replaced.has(Number(graphic.page))) continue;
		const inBook = BOOK_FOLDERS.test(graphic.link) || graphic.link.toLowerCase().startsWith(ROOT_PREFIX);
		if (!inBook || skipImage(book, graphic.link)) continue;
		links.set(graphic.link, graphic.link.split('/').pop());
		folders.add(path.dirname(graphic.link));
	}
	folders.add(book.root);
	const wanted = new Set(english);
	for (const folder of folders) {
		if (!fs.existsSync(folder)) continue;
		for (const file of fs.readdirSync(folder)) {
			if (!wanted.has(file)) continue;
			const link = path.join(folder, file).split(path.sep).join('/');
			if (skipImage(book, link)) continue;
			if (!links.has(link)) links.set(link, file);
		}
	}
	return links;
}

/**
 * Картинка берётся ровно та, что стоит в вёрстке. Слоёные форматы (psd и подобные) sharp не читает,
 * поэтому их сводит ImageMagick: первый кадр, слои сведены, дальше — обычный webp.
 */
async function readSource(link) {
	if (LAYERED.test(link)) {
		const temp = path.join(os.tmpdir(), `book-${crypto.randomUUID()}.png`);
		try {
			// без -flatten: сведение заливает прозрачность белым, а кадр [0] и так сводный
			execFileSync(MAGICK, [`${link}[0]`, temp], {stdio: ['ignore', 'ignore', 'pipe']});
			return await sharp(temp).webp({lossless: true}).toBuffer();
		} finally {
			fs.rmSync(temp, {force: true});
		}
	}
	if (/\.webp$/i.test(link)) return fs.readFileSync(link);
	return sharp(link).webp({lossless: true}).toBuffer();
}

async function run() {
	const english = englishNames();
	const links = sources(english);
	fs.mkdirSync(TARGET, {recursive: true});
	for (const size of SIZES) fs.mkdirSync(path.join(TARGET, String(size)), {recursive: true});

	const manifest = {};
	const collisions = new Map();
	// одна и та же картинка приходит под разными именами: сверяем содержимое с уже опубликованным
	const published = folderHashes(TARGET);
	const twins = [];
	for (const [link, file] of links) {
		if (!fs.existsSync(link)) {
			console.log(`нет файла: ${link}`);
			continue;
		}
		const name = publishedName(file, english);
		if (collisions.has(name)) {
			console.log(`пропущен ${file}: имя ${name} уже занято файлом ${collisions.get(name)}`);
			manifest[file] = manifest[collisions.get(name)];
			continue;
		}
		collisions.set(name, file);

		const source = await readSource(link);
		const twin = findTwin(published, source);
		if (twin && twin !== name) {
			twins.push(`${name} = ${twin}`);
			const known = await sharp(path.join(TARGET, twin)).metadata();
			manifest[file] = {name: twin, width: known.width, height: known.height, source: link};
			continue;
		}

		const target = path.join(TARGET, name);
		fs.writeFileSync(target, source);
		remember(published, source, name);

		const meta = await sharp(target).metadata();
		for (const size of SIZES) {
			await sharp(target)
				.resize(size, size, {fit: 'inside', withoutEnlargement: true})
				.webp({quality: 90})
				.toFile(path.join(TARGET, String(size), name));
		}
		manifest[file] = {name, width: meta.width, height: meta.height, source: link};
	}

	fs.writeFileSync(book.imagesFile, JSON.stringify(manifest, null, '	'), 'utf8');
	console.log(`картинок: ${Object.keys(manifest).length}`);
	if (twins.length) console.log(`повторы содержимого (файл не создан): ${twins.join(', ')}`);
}

if (require.main === module) {
	run().catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});
}

module.exports = {publishedName, kebab};
