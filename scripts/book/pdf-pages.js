const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const SHARP_PATH = process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp';
const sharp = require(SHARP_PATH);

const {loadBook, ensureDirs} = require('./config');

function resolveMupdfDir() {
	if (process.env.MUPDF_PATH) return process.env.MUPDF_PATH;
	try {
		const { execSync } = require('child_process');
		return path.join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'mupdf');
	} catch {
		return null;
	}
}

async function importMupdf() {
	const dir = resolveMupdfDir();
	if (dir && fs.existsSync(dir)) {
		const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
		const exp = pkg.exports?.['.'];
		const entry = (typeof exp === 'string' ? exp : exp?.import ?? exp?.default ?? exp?.node) ?? pkg.main ?? 'index.js';
		return await import(pathToFileURL(path.resolve(dir, entry)).href);
	}
	throw new Error('mupdf не найден. Установите глобально: npm install -g mupdf  или укажите MUPDF_PATH=/path/to/mupdf');
}

/**
 * Страницы PDF как картинки книги: так на сайт попадают развороты, которые в вёрстке
 * разобрать нечем — рукописные заметки, бланки, таблицы-картинки.
 * Файлы называются `<префикс>-<номер>.webp` и кладутся туда же, куда `images.js`.
 *
 *   node scripts/book/pdf-pages.js tod
 *
 * Печатает готовый кусок настроек: его остаётся положить в `replacePages` нужной главы.
 */
const SIZES = [200, 400, 900];

async function publish(book, source) {
	const mupdf = await importMupdf();
	const file = path.isAbsolute(source.file) ? source.file : path.join(book.root, source.file);
	const dpi = source.dpi || 200;
	const document = mupdf.Document.openDocument(fs.readFileSync(file), 'application/pdf');
	const scale = mupdf.Matrix.scale(dpi / 72, dpi / 72);
	const entries = [];

	fs.mkdirSync(book.images, {recursive: true});
	for (const size of SIZES) fs.mkdirSync(path.join(book.images, String(size)), {recursive: true});

	for (let index = 0; index < document.countPages(); index++) {
		const name = `${source.prefix}-${index + 1}.webp`;
		const pixmap = document.loadPage(index).toPixmap(scale, mupdf.ColorSpace.DeviceRGB, false, true);
		const target = path.join(book.images, name);
		await sharp(Buffer.from(pixmap.asPNG())).webp({quality: 92}).toFile(target);
		const meta = await sharp(target).metadata();
		for (const size of SIZES) {
			await sharp(target)
				.resize(size, size, {fit: 'inside', withoutEnlargement: true})
				.webp({quality: 90})
				.toFile(path.join(book.images, String(size), name));
		}
		entries.push({
			type: 'image',
			id: `${source.prefix}-${index + 1}`,
			href: {type: 'internal', path: `${book.imageBase}/${name}`},
			width: meta.width,
			height: meta.height,
			...(source.credit ? {credit: source.credit} : {}),
		});
		console.log(`${name} ${meta.width}x${meta.height}`);
	}
	return entries;
}

async function main() {
	const book = ensureDirs(loadBook());
	const sources = book.pagePdfs || [];
	if (!sources.length) {
		console.log('в настройках книги нет pagePdfs — нечего резать');
		return;
	}
	for (const source of sources) {
		const entries = await publish(book, source);
		console.log(`\nentries для replacePages (${source.prefix}):`);
		console.log(JSON.stringify(entries, null, '\t'));
	}
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
