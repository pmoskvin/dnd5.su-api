/** страницы приложения: нарезает pdf-pages.js из character-sheet.pdf и notes.pdf */
const PAGE = {w: 1701, h: 2197};
const APPENDIX_PAGES = [
	'character-sheet-1',
	'character-sheet-2',
	'character-sheet-3',
	'character-sheet-4',
	'notes-1',
	'notes-2',
].map((id) => ({
	type: 'image',
	id,
	href: {type: 'internal', path: `books/lrdt/${id}.webp`},
	width: PAGE.w,
	height: PAGE.h,
}));

module.exports = {
	id: 'LRDT',
	document: 'lego.indd',
	root: 'D:/OneDrive/Документы/Книги D&D/lego',
	idml: 'lego.idml',
	english: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/adventure/adventure-lrdt.json',
	englishPrefix: 'adventure/LRDT/',
	englishBooks: ['LRDT'],
	imageBase: 'books/lrdt',
	images: 'D:/IdeaProjects/dnd2-images/books/lrdt',

	/** блоки параметров персонажей мастера — глава 2 (стр. 11) */
	bestiary: 2,

	/** листы персонажей (стр. 14-17) и страницы для заметок (стр. 18-19) — целиком из PDF */
	pagePdfs: [
		{file: 'character-sheet.pdf', prefix: 'character-sheet'},
		{file: 'notes.pdf', prefix: 'notes'},
	],

	/**
	 * Обложка (стр. 1), логотип издателя и логотипы юридической страницы на сайт не идут.
	 * inset-header — орнаментальная шапка врезок, bricks-* — бордюры из кубиков,
	 * pin — маркер-булавка. Портреты героев (dwarf, knight, mage, rogue) стоят только
	 * на страницах листов персонажей — те заменены целыми картинками из PDF.
	 */
	dropImages: [
		'Lego_-_Red_Dragons_Tale-1',
		'adventureguys',
		'woc',
		'lego.jpg',
		'i/bg.',
		'i/logo',
		'inset-header',
		'bricks-',
		'brick-yellow',
		'art/pin',
		'art/dwarf',
		'art/knight',
		'art/mage',
		'art/rogue',
	],

	/**
	 * опечатки вёрстки (сверено с оригиналом и 5e.tools):
	 * 9d10 — опечатка: среднее 58 сходится только с 9d8 (в JSON метка и значение разделены,
	 * поэтому паттерн без «ПЗ: »). «Эльф- волшебник» — лишний пробел в ячейке таблицы.
	 */
	fixes: [
		['Русское издание Adventure Guys', 'Русское издание'],
		['58 (9d10 + 18)', '58 (9d8 + 18)'],
		['Эльф- волшебник', 'Эльф-волшебник'],
		['russkoe-izdanie-adventure-guys', 'russkoe-izdanie'],
	],

	/** ссылка издателя в выходных данных не нужна */
	dropText: ['https://vk.com/adventure_guys'],

	/**
	 * Заголовок «Персонажи мастера» набран на стр. 10, а его блоки параметров — на стр. 11,
	 * в своей главе: переносим раздел туда. Раздел «Листы персонажей» начинается на стр. 13,
	 * а страницы-картинки листов идут в главе приложения (стр. 14-19) — переносим и его,
	 * иначе он повис бы хвостом главы «Без правил D&D».
	 */
	transform(content) {
		const stash = this._stash || (this._stash = {});
		const detach = (list, name) => {
			if (!Array.isArray(list)) return null;
			const at = list.findIndex((node) => node && node.name === name && Array.isArray(node.entries));
			if (at >= 0) return list.splice(at, 1)[0];
			for (const node of list) {
				const found = node && typeof node === 'object' ? detach(node.entries, name) : null;
				if (found) return found;
			}
			return null;
		};
		const take = (name) => {
			const found = detach(content.entries, name);
			if (found) {
				stash[name] = found;
				return content;
			}
			if (stash[name]) {
				const section = stash[name];
				delete stash[name];
				return {...content, entries: [{...section, entries: [...section.entries, ...content.entries]}]};
			}
			return content;
		};
		content = take('Персонажи мастера');
		content = take('Листы персонажей');
		// «В ходе приключения я буду спрашивать…» — подсказка ведущему, а не текст для чтения
		// вслух: в вёрстке набрана стилем реплик, как у pip «Совет мастеру» — на сайте это врезка
		const walk = (node) => {
			if (Array.isArray(node)) return node.map(walk);
			if (!node || typeof node !== 'object') return node;
			const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walk(value)]));
			if (
				copy.type === 'insetReadaloud' &&
				typeof copy.entries?.[0] === 'string' &&
				/^В\s+ходе\s+приключения/.test(copy.entries[0])
			) {
				copy.type = 'inset';
				copy.id = 'v-hode-prikliucheniya';
			}
			return copy;
		};
		return walk(content);
	},

	chapters: [
		{order: 1, from: 3, to: 10, label: null, title: 'Сказание о красном драконе'},
		{order: 2, from: 11, to: 11, label: null, title: 'Персонажи мастера'},
		{order: 3, from: 12, to: 13, label: null, title: 'Без правил D&D'},
		{
			order: 4,
			from: 14,
			to: 19,
			label: null,
			title: 'Листы персонажей',
			replacePages: [{from: 14, to: 19, entries: APPENDIX_PAGES}],
		},
		{order: 5, from: 2, to: 2, label: null, title: 'Создатели', toc: false},
	],
};
