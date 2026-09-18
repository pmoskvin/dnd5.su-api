const fs = require('fs');
const path = require('path');

const SHARP_PATH = process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp';
const sharp = require(SHARP_PATH);

const {loadBook, ensureDirs} = require('./config');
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
	if (!fs.existsSync(book.englishFile)) return [];
	const source = JSON.parse(fs.readFileSync(book.englishFile, 'utf8'));
	const names = new Set();
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (typeof node.path === 'string') names.add(node.path.split('/').pop());
		for (const key of Object.keys(node)) walk(node[key]);
	})(source.data);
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
	const number = base.match(/^(\d{3})-/);
	if (number) {
		const byNumber = english.filter((name) => name.startsWith(number[1] + '-'));
		if (byNumber.length === 1) return withoutPlayer(byNumber[0], base, english);
	}
	return kebab(base) + '.webp';
}

function sources(english) {
	const graphics = JSON.parse(fs.readFileSync(book.graphicsFile, 'utf8').replace(/[\u0000-\u001f]/g, ' '));
	const links = new Map();
	const folders = new Set();
	for (const graphic of graphics) {
		if (!graphic.link) continue;
		const inBook = BOOK_FOLDERS.test(graphic.link) || graphic.link.toLowerCase().startsWith(ROOT_PREFIX);
		if (!inBook) continue;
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
			if (!links.has(link)) links.set(link, file);
		}
	}
	return links;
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

		const source = /\.webp$/i.test(link) ? fs.readFileSync(link) : await sharp(link).webp({lossless: true}).toBuffer();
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
