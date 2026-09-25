const {toSlug} = require('../slug');

/** страницы приложения А: нарезает pdf-pages.js из dictionary.pdf и character-sheet.pdf */
const APPENDIX_PAGES = [
	{
		type: 'image',
		id: 'dictionary-1',
		href: {type: 'internal', path: 'books/pip/dictionary-1.webp'},
		width: 1638,
		height: 2166,
	},
	{
		type: 'image',
		id: 'character-sheet-1',
		href: {type: 'internal', path: 'books/pip/character-sheet-1.webp'},
		width: 1638,
		height: 2166,
	},
	{
		type: 'image',
		id: 'character-sheet-2',
		href: {type: 'internal', path: 'books/pip/character-sheet-2.webp'},
		width: 1638,
		height: 2166,
	},
];

module.exports = {
	id: 'PiP',
	document: 'PiP.indd',
	root: 'D:/OneDrive/Документы/Книги D&D/Peril_in_Pinebrook',
	idml: 'PiP.idml',
	english: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/adventure/adventure-pip.json',
	englishPrefix: 'adventure/PiP/',
	englishBooks: ['PiP'],
	imageBase: 'books/pip',
	images: 'D:/IdeaProjects/dnd2-images/books/pip',

	/**
	 * приложение А — драконий словарь и четыре листа персонажей: в вёрстке они размечены
	 * кусками и psd-картинками, на сайт идут целыми страницами из готовых PDF
	 */
	pagePdfs: [
		{file: 'dictionary.pdf', prefix: 'dictionary'},
		{file: 'character-sheet.pdf', prefix: 'character-sheet'},
	],

	/** обложка, рекламная страница, фон-переплёт и логотип издателя — на сайт не идут */
	dropImages: ['001-0000', 'i/ad.', 'i/bg.', 'i/logo'],

	/**
	 * опечатки вёрстки (сверено с оригиналом Peril_in_Pinebrook_COMPLETE.pdf и 5e.tools):
	 * имена героев приводятся к написанию на листах персонажей: Шелфаер, Галлантайн.
	 */
	fixes: [
		['Dungeon & Dargons', 'Dungeons & Dragons'],
		// id заголовка транслитерируется до текстовых правок, поэтому чиним и slug
		['dargons', 'dragons'],
		['двадатигранную', 'двадцатигранную'],
		['Шелфайр', 'Шелфаер'],
		['Шейлфаер', 'Шелфаер'],
		['Шалфаера', 'Шелфаера'],
		['Галантин', 'Галлантайн'],
		['Галлантин', 'Галлантайн'],
		['и даст кому-либо причинить ему вред', 'и не даст кому-либо причинить ему вред'],
		['1d6 + 4 режущего урона', '1d6 режущего урона'],
		['не удается', 'не удаётся'],
		['пришелся', 'пришёлся'],
		['сокращенно', 'сокращённо'],
		['вы найдете', 'вы найдёте'],
		['Порежем их на куски! — после чего существа бросаются в атаку!»', 'Порежем их на куски!» — после чего существа бросаются в атаку!'],
		['«Вы это слышите? — спрашивает она».', '«Вы это слышите?» — спрашивает она.'],
	],

	/**
	 * страница 1 — обложка, страница C и 20 — реклама: в книгу не идут.
	 * Глава одна: в английском источнике всё приключение — один раздел «Introduction».
	 */
	/**
	 * блоки параметров книги упрощённые: КБ, ПЗ и одна атака, без характеристик и КО —
	 * записей чудовищ для них нет ни у нас, ни на 5e.tools (там они тоже врезки со списком).
	 * Сайт самостоятельный statblock-узел не показывает, поэтому сборка раскладывает его
	 * во врезку: список «Класс брони/Пункты здоровья» и врезные заголовки атак.
	 */
	transform(content) {
		const toInset = (node) => ({
			type: 'inset',
			id: toSlug(node.name),
			name: node.name,
			entries: [
				{
					type: 'list',
					items: [...(node.defense || []), ...(node.details || [])].map(
						(line) => `*${line.label}:* ${line.value}`,
					),
				},
				...(node.sections || []).map((section) => ({
					type: 'section',
					name: section.name,
					entries: (section.entries || []).map((entry) => ({
						type: 'entries',
						name: entry.name,
						entries: [entry.entry],
					})),
				})),
			],
		});
		const walk = (node) => {
			if (Array.isArray(node)) {
				const out = [];
				for (let index = 0; index < node.length; index += 1) {
					const entry = node[index];
					const next = node[index + 1];
					// «…капитан Коул снова заговорит:» — двоеточие вводит реплику. В вёрстке продолжение
					// абзаца («Позвольте игрокам ответить…») склеено с вводной фразой, а врезка для чтения
					// вслух стоит после него; в оригинале она идёт сразу после двоеточия
					if (
						typeof entry === 'string' &&
						entry.includes('заговорит: Позвольте игрокам') &&
						next &&
						next.type === 'insetReadaloud'
					) {
						const at = entry.indexOf('заговорит: ');
						out.push(`${entry.slice(0, at)}заговорит:`);
						out.push(next);
						out.push(entry.slice(at + 'заговорит: '.length));
						index += 1;
						continue;
					}
					out.push(walk(entry));
				}
				return out;
			}
			if (!node || typeof node !== 'object') return node;
			if (node.type === 'statblock') return toInset(node);
			const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walk(value)]));
			// «Совет мастеру» — подсказки ведущему, а не текст для чтения вслух: в вёрстке они
			// набраны стилем реплик, поэтому собираются insetReadaloud; на сайте это врезки
			if (
				copy.type === 'insetReadaloud' &&
				copy.entries?.[0] === '*Совет мастеру*'
			) {
				copy.type = 'inset';
				// адрес блока присвоен до transform, поэтому у бывших реплик он «chtenie-vsluh-*»
				copy.id = `sovet-masteru${(copy.id || '').replace(/^chtenie-vsluh/, '')}`;
			}
			// последний раздел — справочный лист: у него есть печатная версия, поэтому в конце — ссылка на pdf
			if (copy.type === 'section' && copy.name === 'Справочный лист игрока') {
				copy.entries = [
					...copy.entries,
					'[Скачать справочный лист игрока (PDF)](/images/files/reference.pdf)',
				];
			}
			return copy;
		};
		return walk(content);
	},

	chapters: [
		{order: 1, from: 2, to: 15, label: null, title: 'Угроза в Пайнбруке'},
		{
			order: 2,
			from: 16,
			to: 18,
			label: null,
			title: 'Приложение А',
			english: ':2',
			replacePages: [{from: 16, to: 18, entries: APPENDIX_PAGES}],
		},
		{order: 3, from: 19, to: 19, label: null, title: 'Создатели', toc: false, english: ':1'},
	],
};
