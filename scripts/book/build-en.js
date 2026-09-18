const fs = require('fs');

const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {flattenTags} = require('./tags');
const {convertTables} = require('./table');

const EXTENSION = new RegExp('[.]webp' + String.fromCharCode(36));
const NUMBER_PREFIX = new RegExp('^[0-9]{3}-');
const LABELLED = new RegExp('^((?:Chapter|Appendix|Part)[^:]*): (.+)');

let imagesDir = null;

function resolveName(name) {
	if (!imagesDir) return name;
	if (fs.existsSync(path.join(imagesDir, name))) return name;
	const player = name.replace(EXTENSION, '-player.webp');
	const shifted = name.replace(NUMBER_PREFIX, (n) => String(Number(n.slice(0, 3)) + 1).padStart(3, '0') + '-');
	for (const candidate of [player, shifted, shifted.replace(EXTENSION, '-player.webp')]) {
		if (fs.existsSync(path.join(imagesDir, candidate))) return candidate;
	}
	return name;
}

function rewritePaths(node, prefix, base) {
	if (Array.isArray(node)) return node.forEach((n) => rewritePaths(n, prefix, base));
	if (!node || typeof node !== 'object') return;
	for (const key of ['path', 'hrefThumbnail']) {
		if (typeof node[key] === 'string' && node[key].includes(prefix)) {
			node[key] = `${base}/${resolveName(node[key].split('/').pop())}`;
		}
	}
	for (const key of Object.keys(node)) rewritePaths(node[key], prefix, base);
}

const TEXT_FIELDS = ['name', 'title', 'caption', 'entry', 'credit'];

/** строки приводим к нашей разметке, списки 5e.tools — к строкам «*Название.* текст» */
function flattenEntries(node) {
	if (typeof node === 'string') return flattenTags(node);
	if (Array.isArray(node)) return node.map(flattenEntries);
	if (!node || typeof node !== 'object') return node;

	const copy = {...node};
	for (const field of TEXT_FIELDS) {
		if (typeof copy[field] === 'string') copy[field] = flattenTags(copy[field]);
	}
	if (Array.isArray(copy.entries)) copy.entries = copy.entries.map(flattenEntries);
	if (Array.isArray(copy.items)) {
		copy.items = copy.items.map((item) => {
			if (typeof item === 'string') return flattenTags(item);
			const flat = flattenEntries(item);
			if (flat && flat.type === 'item') {
				const text = flat.entry || (flat.entries || []).filter((e) => typeof e === 'string').join(' ');
				return flat.name ? `*${flat.name}.* ${text}` : text;
			}
			return flat;
		});
	}
	if (Array.isArray(copy.rows)) {
		copy.rows = copy.rows.map((row) =>
			(Array.isArray(row) ? row : [row]).map((cell) => (typeof cell === 'string' ? flattenTags(cell) : flattenEntries(cell))),
		);
	}
	if (Array.isArray(copy.colLabels)) copy.colLabels = copy.colLabels.map((label) => flattenTags(String(label)));
	if (Array.isArray(copy.images)) copy.images = copy.images.map(flattenEntries);
	return copy;
}

/** «Chapter 1: A Dangerous Journey» → надпись «Chapter 1» и заголовок «A Dangerous Journey» */
function splitName(name) {
	const match = String(name || '').match(LABELLED);
	if (!match) return {label: null, title: name};
	return {label: match[1].trim(), title: match[2].trim()};
}

function collectHeadings(node, out = [], level = 0) {
	if (Array.isArray(node)) {
		node.forEach((n) => collectHeadings(n, out, level));
		return out;
	}
	if (!node || typeof node !== 'object') return out;
	if (node.name && (node.type === 'section' || node.type === 'entries')) {
		out.push({id: node.id || null, name: node.name, page: node.page || null, level});
	}
	if (node.entries) collectHeadings(node.entries, out, node.name ? level + 1 : level);
	return out;
}

function build(book = ensureDirs(loadBook())) {
	if (!fs.existsSync(book.englishFile)) return [];
	const source = JSON.parse(fs.readFileSync(book.englishFile, 'utf8'));
	imagesDir = book.images;
	rewritePaths(source.data, book.englishPrefix, book.imageBase);
	const sections = source.data.map(flattenEntries);
	return book.chapters.map((chapter, index) => {
		const section = sections[index];
		if (!section) return null;
		const {label, title} = splitName(section.name);
		return {
			id: `${book.id}-${String(chapter.order).padStart(2, '0')}`,
			order: chapter.order,
			label,
			title,
			page: section.page || chapter.from,
			// таблицы 5e.tools тоже переводим в разметку: формат хранения один на оба языка
			content: convertTables(section),
			headings: collectHeadings(section.entries),
		};
	}).filter(Boolean);
}

if (require.main === module) {
	const book = ensureDirs(loadBook());
	const chapters = build(book);
	fs.writeFileSync(book.enFile, JSON.stringify(chapters, null, '\t'), 'utf8');
	for (const chapter of chapters) {
		const size = (JSON.stringify(chapter.content).length / 1024).toFixed(0);
		console.log(`${chapter.id} ${String(size).padStart(4)} KB  заголовков ${String(chapter.headings.length).padStart(3)}  ${chapter.title}`);
	}
}

module.exports = {build};
