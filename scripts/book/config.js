const fs = require('fs');
const path = require('path');

const WORK_ROOT = process.env.BOOK_WORK || 'D:/OneDrive/Папка 1 прогон/книги';

function bookName() {
	const arg = process.argv.slice(2).find((a) => !a.startsWith('-'));
	return (arg || process.env.BOOK || 'pabtso').toLowerCase();
}

/** `english` — либо один адрес json, либо набор «имя приключения → адрес» */
function englishSources(book) {
	if (!book.english) return [];
	if (typeof book.english === 'string') return [['', book.english]];
	return Object.entries(book.english);
}

/**
 * Декорации вёрстки: рамки блоков параметров, кляксы, фоны, логотипы. На сайт они не едут,
 * иначе встают картинками в тексте и перехватывают подписи у настоящих иллюстраций.
 */
function skipImage(book, link) {
	const file = String(link).split('\\').join('/').toLowerCase();
	return (book.dropImages || []).some((pattern) => file.includes(String(pattern).toLowerCase()));
}

function loadBook(name = bookName()) {
	const file = path.join(__dirname, 'books', `${name}.js`);
	if (!fs.existsSync(file)) throw new Error(`Нет настроек книги: ${file}`);
	const book = require(file);
	// иллюстрации из текста приключения, привязанные к чудовищам и предметам вручную
	const artFile = path.join(__dirname, 'books', name + '-art.js');
	const artwork = fs.existsSync(artFile) ? require(artFile) : {monsters: {}, items: {}};
	// описания, которых в книге нет отдельным разделом: уникальные злодеи и союзники приключения
	const textFile = path.join(__dirname, 'books', name + '-text.js');
	const descriptions = fs.existsSync(textFile) ? require(textFile) : {monsters: {}, items: {}};
	const work = path.join(WORK_ROOT, name);
	return {
		...book,
		artwork,
		descriptions,
		name,
		work,
		out: path.join(work, 'out'),
		idmlPath: path.join(work, 'idml'),
		geometryFile: path.join(work, 'id-geom.json'),
		graphicsFile: path.join(work, 'id-graphics.json'),
		englishFile: path.join(work, 'english.json'),
		englishFiles: englishSources(book).map(([name, url]) => ({name, url, file: path.join(work, `english-${name}.json`)})),
		imagesFile: path.join(work, 'out', 'images.json'),
		ruFile: path.join(work, 'out', `${name}-ru.json`),
		ruLinkedFile: path.join(work, 'out', `${name}-ru-linked.json`),
		enFile: path.join(work, 'out', `${name}-en.json`),
	};
}

function ensureDirs(book) {
	fs.mkdirSync(book.out, {recursive: true});
	return book;
}

module.exports = {loadBook, ensureDirs, skipImage, WORK_ROOT};
