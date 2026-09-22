/**
 * Ссылки на зоны и главы в уже собранных главах: «в зоне 14» ведёт к разделу «14. …» той же главы,
 * «см. главу 9» — к главе с подписью «Глава 9». Текст внутри готовых ссылок не трогается.
 *
 *   node scripts/book/markup-zones.js ToD            # что изменится
 *   node scripts/book/markup-zones.js ToD --apply    # записать
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const ZONE_WORD = '[Зз]он(?:а|е|у|ы|и|ой|ах|ам|ами)';
const CODE = '\\d+[А-ЯЁ]?';
/** «зоне 14», «зоны 3 и 4», «зонах 5–7»: слово и один или несколько кодов */
const ZONE_REFERENCE = new RegExp(
	`(?<![А-Яа-яЁё])(${ZONE_WORD})\\s+(${CODE})((?:(?:,\\s*|\\s+и\\s+|\\s+или\\s+|\\s*[–-]\\s*)${CODE})*)(?![\\dА-Яа-яЁё])(?!\\s*фут)`,
	'g',
);
const CHAPTER_REFERENCE = /(?<![А-Яа-яЁё])([Гг]лав(?:а|е|у|ы|ой|ах|ам))\s+(\d+)(?![\d])/g;
const TAG = /\{@[^{}]*\}/g;

const sectionLink = (bookId, chapterId, sectionId, text) => `{@bookSection ${bookId}, ${chapterId}, ${sectionId}, ${text}}`;

/** буквы, которыми нумеруют зоны: без Ё, Й и знаков, как в книгах */
const ZONE_LETTERS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ';
const TITLE_CODES = new RegExp(`^(${CODE}(?:(?:,\\s*|\\s*[–-]\\s*|\\s+и\\s+)${CODE})*)\\.\\s`);

/** коды из заголовка: «14. Кладовая», «16, 17, 18. Загоны», «2И–2Л. Комнаты» — диапазон букв раскрывается */
function titleCodes(title) {
	const found = String(title || '').match(TITLE_CODES);
	if (!found) return [];
	const codes = [];
	for (const piece of found[1].split(/,\s*|\s+и\s+/)) {
		const range = piece.match(/^(\d+)([А-ЯЁ])\s*[–-]\s*(\d+)([А-ЯЁ])$/);
		if (range && range[1] === range[3]) {
			const from = ZONE_LETTERS.indexOf(range[2]);
			const to = ZONE_LETTERS.indexOf(range[4]);
			for (let index = from; index >= 0 && index <= to; index += 1) codes.push(range[1] + ZONE_LETTERS[index]);
			continue;
		}
		codes.push(...piece.split(/\s*[–-]\s*/));
	}
	return codes;
}

/** зоны главы по кодам из заголовков; одинаковые коды бывают в разных частях главы */
function zoneIndex(paragraphs) {
	const zones = new Map();
	let part = -1;
	paragraphs.forEach((paragraph, index) => {
		if (paragraph.title && paragraph.level === 1) part = index;
		for (const code of titleCodes(paragraph.title)) {
			const list = zones.get(code) || [];
			list.push({id: paragraph.id, part});
			zones.set(code, list);
		}
	});
	return zones;
}

/** зона для упоминания: единственная с таким кодом или та, что в той же части главы */
function findZone(zones, code, part, self) {
	const list = zones.get(code.toUpperCase());
	if (!list) return null;
	const same = list.length === 1 ? list : list.filter((zone) => zone.part === part);
	// «Зона 8 представляет собой…» в самом разделе 8 — ссылка на себя ничего не даёт
	return same.length === 1 && same[0].id !== self ? same[0].id : null;
}

/** обрабатывает только текст между готовыми ссылками */
function outsideTags(text, transform) {
	let result = '';
	let cursor = 0;
	for (const tag of text.matchAll(TAG)) {
		result += transform(text.slice(cursor, tag.index)) + tag[0];
		cursor = tag.index + tag[0].length;
	}
	return result + transform(text.slice(cursor));
}

async function main() {
	const [bookId] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
	if (!bookId) throw new Error('укажите книгу: node scripts/book/markup-zones.js ToD');
	const apply = process.argv.includes('--apply');

	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});
	const [rows] = await connection.query('SELECT id, label, content FROM book_chapter WHERE bookId = ? ORDER BY `order`', [bookId]);

	// «Главы 11 и 12» — одна глава на сайте, в неё ведут обе ссылки
	const chapters = new Map();
	for (const row of rows) {
		for (const number of String(row.label || '').match(/^Глав[аы]\s+(.+)$/)?.[1].match(/\d+/g) || []) chapters.set(number, row.id);
	}

	const counters = {zone: 0, chapter: 0, skipped: 0};
	for (const row of rows) {
		const content = typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
		if (!Array.isArray(content.paragraphs)) continue;
		const zones = zoneIndex(content.paragraphs);
		let part = -1;
		let touched = false;

		for (const paragraph of content.paragraphs) {
			if (paragraph.title && paragraph.level === 1) part = content.paragraphs.indexOf(paragraph);
			const marked = outsideTags(paragraph.text, (text) =>
				text
					.replace(ZONE_REFERENCE, (match, word, first, rest) => {
						const link = (code, text) => {
							const id = findZone(zones, code, part, paragraph.id);
							if (!id) {
								counters.skipped++;
								if (process.argv.includes('--missed')) console.log(`  не нашлась: ${paragraph.id}: «${code}» в «${match}»`);
								return text;
							}
							counters.zone++;
							return sectionLink(bookId, row.id, id, text);
						};
						// каждый код списка — своей ссылкой, разделители остаются как были
						const tail = rest.replace(new RegExp(CODE, 'g'), (code) => link(code, code));
						return link(first, `${word} ${first}`) + tail;
					})
					.replace(CHAPTER_REFERENCE, (match, word, number) => {
						const chapterId = chapters.get(number);
						// ссылка на свою же главу ничего не даёт
						if (!chapterId || chapterId === row.id) return match;
						counters.chapter++;
						return `{@bookChapter ${bookId}, ${chapterId}, ${word} ${number}}`;
					}),
			);
			if (marked === paragraph.text) continue;
			if (!touched) console.log(`— ${row.id}`);
			touched = true;
			const before = paragraph.text.split('\n');
			marked.split('\n').forEach((line, index) => {
				if (line !== before[index]) console.log(`  ${paragraph.id}: ${line.slice(0, 180)}`);
			});
			paragraph.text = marked;
		}

		if (touched && apply) await connection.query('UPDATE book_chapter SET content = ? WHERE id = ?', [JSON.stringify(content), row.id]);
	}

	console.log(`ссылок на зоны: ${counters.zone}, на главы: ${counters.chapter}, зона не нашлась: ${counters.skipped}`);
	if (!apply) console.log('это прогон без записи, для записи нужен --apply');
	await connection.end();
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
