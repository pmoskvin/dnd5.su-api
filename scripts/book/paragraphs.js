/**
 * Глава как плоский список параграфов — формат, в котором она хранится и показывается на сайте.
 *
 * Параграф — заголовок (необязательный) с текстом. Уровень заголовка хранится явно, а не выводится
 * из вложенности: в книге «1. Деревня Парнаст» и «7. Нижний двор» — заголовки одного вида.
 * Внутри текста абзацы разделяются переводом строки, а врезки, картинки и таблицы — тегами:
 *
 *   [ih]Заклинания.[/ih] Текст      — врезной заголовок в начале абзаца
 *   [inset id="…"] # Заголовок … [/inset]
 *   [read id="…"] … [/read]           — для чтения вслух
 *   [img id="…" src="…" width="…" height="…" author="…" caption="…" side="…" /]
 *   [table id="…" caption="…" headless] …markdown… [/table]
 *
 * Сборка книги по-прежнему строит дерево (так удобнее разбирать вёрстку), а в плоский вид
 * его переводит `toParagraphs` — перед записью в базу.
 */

const {toSlug} = require('./slug');

const HEADING_TYPES = new Set(['section', 'entries']);
/** знак, которым кончается врезной заголовок: его в книге печатают вместе с заголовком */
const TERMINAL = /[.!?…:]$/;

function isNode(entry) {
	return Boolean(entry) && typeof entry === 'object';
}

/** значение атрибута в кавычках: двойная кавычка внутри закрыла бы атрибут раньше времени */
function attribute(value) {
	return String(value).replace(/"/g, '″').replace(/\r?\n+/g, ' ').trim();
}

function tag(name, attributes, selfClosing = false) {
	const parts = Object.entries(attributes)
		.filter(([, value]) => value !== undefined && value !== null && value !== '' && value !== false)
		// у сносок таблицы каждая на своей строке: перевод строки в атрибуте сайт показывает как новый абзац
		.map(([key, value]) => {
			if (value === true) return key;
			const text = key === 'footer' ? String(value).replace(/"/g, '″').trim() : attribute(value);
			return `${key}="${text}"`;
		});
	return `[${[name, ...parts].join(' ')}${selfClosing ? ' /' : ''}]`;
}

/**
 * Врезной заголовок в дереве хранится без концевого знака, а отрисовка дописывала точку.
 * Если знак уже есть (так пишет новая сборка) — оставляем его, иначе ставим точку, как было на сайте.
 */
function inlineHeading(name, punctuated = false) {
	const text = String(name).trim();
	return `[ih]${punctuated || TERMINAL.test(text) ? text : `${text}.`}[/ih]`;
}

/** вытянутую иллюстрацию в книге ставят в поле справа, а карта и без стороны стоит по центру */
const TALL_RATIO = 1.4;

function defaultSide(node) {
	const tall = node.width && node.height && node.height / node.width >= TALL_RATIO;
	return tall && node.imageType !== 'map' && node.imageType !== 'mapPlayer' ? 'right' : undefined;
}

function imageTag(node) {
	return tag(
		'img',
		{
			id: node.id,
			src: node.href && node.href.path,
			width: node.width,
			height: node.height,
			author: node.credit,
			caption: node.title,
			side: node.side || defaultSide(node),
		},
		true,
	);
}

/** пустая шапка («| | |» над разделителем) — таблица без заголовков колонок */
function isHeadless(markdown) {
	const [first] = String(markdown).split('\n');
	return first !== undefined && first.replace(/[|\s]/g, '') === '';
}

/** звёздочка в разметке сайта — начало полужирного, поэтому знаки сносок экранируются */
const escapeStars = (stars) => stars.replace(/\*/g, '\\*');

/** знак сноски в конце ячейки («Два стула*»); ячейку, целиком набранную полужирным, не трогаем */
function escapeCellMarkers(markdown) {
	return markdown
		.split('\n')
		.map((line) =>
			line
				.split('|')
				.map((cell) => (cell.trim().startsWith('*') ? cell : cell.replace(/(\S)(\*+)(\s*)$/, (_, char, stars, tail) => char + escapeStars(stars) + tail)))
				.join('|'),
		)
		.join('\n');
}

function tableLines(node) {
	const markdown = escapeCellMarkers(String(node.entry || '').trim());
	const headless = isHeadless(markdown);
	// у таблицы без шапки ни пустой строки, ни разделителя не пишем: все строки — тело
	const body = headless ? markdown.split('\n').slice(2).join('\n') : markdown;
	// сноски начинаются со звёздочек, каждая на своей строке
	const footer = node.footer
		? String(node.footer)
				.split('\n')
				.map((line) => line.replace(/^\*+/, escapeStars))
				.join('\n')
		: undefined;
	return [tag('table', {id: node.id, caption: node.name, footer, headless}), body, '[/table]'];
}

function listLines(node) {
	const ordered = node.style === 'list-decimal' || node.ordered;
	return (node.items || []).map((item, index) => {
		const text = typeof item === 'string' ? item : item.entry || item.name || '';
		return ordered ? `${index + 1}. ${text}` : `* ${text}`;
	});
}

/**
 * Содержимое врезки или блока для чтения — строки. Вложенные разделы там не заводятся:
 * у врезки один заголовок, а подзаголовки внутри неё становятся врезными.
 */
function innerLines(entries) {
	const lines = [];
	for (const entry of entries || []) {
		if (typeof entry === 'string') lines.push(entry);
		else if (isNode(entry)) lines.push(...blockLines(entry, true));
	}
	return lines;
}

/** врезной заголовок встаёт в начало своего первого абзаца */
function runInLines(node) {
	const [first, ...rest] = node.entries || [];
	const head = inlineHeading(node.name, node.punctuated);
	if (typeof first === 'string') return [`${head} ${first}`, ...innerLines(rest)];
	return [head, ...innerLines(node.entries)];
}

/** блок, который живёт внутри текста параграфа: картинка, таблица, врезка, список… */
function blockLines(node, nested) {
	switch (node.type) {
		case 'image':
			return [imageTag(node)];
		case 'gallery':
			return (node.images || []).map(imageTag);
		case 'table':
			return tableLines(node);
		case 'list':
			return listLines(node);
		case 'inset':
		case 'insetReadaloud': {
			const name = node.type === 'inset' ? 'inset' : 'read';
			const head = node.name ? [`# ${node.name}`] : [];
			return [tag(name, {id: node.id}), ...head, ...innerLines(node.entries), `[/${name}]`];
		}
		case 'properties':
			return [`_${node.entry}_`];
		case 'caption':
			return [String(node.entry || '')];
		case 'quote':
			return [`${tag('quote', {source: node.credit})}${node.entry}[/quote]`];
		case 'statblockPiece':
			return ['[statblock-piece]', node.entry, '[/statblock-piece]'];
		case 'statblock':
			return node.name ? [`_Блок параметров: ${node.name}_`] : [];
		default:
			if (HEADING_TYPES.has(node.type) && node.name && (node.inline || nested)) return runInLines(node);
			// безымянный раздел — просто обёртка: его содержимое идёт как есть
			return innerLines(node.entries);
	}
}

/** адрес параграфа без заголовка: по названию его не придумать, поэтому номер */
function freeId(taken, base = 'paragraf') {
	let number = 1;
	while (taken.has(`${base}-${number}`)) number += 1;
	const id = `${base}-${number}`;
	taken.add(id);
	return id;
}

function collectIds(node, taken) {
	if (Array.isArray(node)) return node.forEach((item) => collectIds(item, taken));
	if (!isNode(node)) return;
	if (typeof node.id === 'string') taken.add(node.id);
	for (const key of ['entries', 'items', 'images']) if (node[key]) collectIds(node[key], taken);
}

/**
 * Дерево главы → список параграфов. Уровень берётся у заголовка, если сборка его записала
 * (`level` — из стиля абзаца вёрстки), иначе — из глубины, как раньше считалось оглавление.
 */
function toParagraphs(content) {
	const root = isNode(content) ? content : {entries: []};
	const taken = new Set();
	collectIds(root.entries, taken);

	const paragraphs = [];
	let current = null;

	const open = (fields) => {
		current = {...fields, lines: []};
		paragraphs.push(current);
	};
	const push = (...lines) => {
		if (!current) open({id: freeId(taken)});
		current.lines.push(...lines);
	};

	const walk = (entries, depth) => {
		for (const entry of entries || []) {
			if (typeof entry === 'string') {
				push(entry);
				continue;
			}
			if (!isNode(entry)) continue;
			if (HEADING_TYPES.has(entry.type) && entry.name && !entry.inline) {
				const id = typeof entry.id === 'string' ? entry.id : freeId(taken, toSlug(entry.name) || 'paragraf');
				open({id, level: entry.level || depth, title: entry.name, page: entry.page || null});
				walk(entry.entries, depth + 1);
				continue;
			}
			if (HEADING_TYPES.has(entry.type) && !entry.name) {
				walk(entry.entries, depth);
				continue;
			}
			push(...blockLines(entry, false));
		}
	};

	walk(root.entries, 1);

	return {
		paragraphs: paragraphs.map(({lines, ...paragraph}) => {
			const out = {id: paragraph.id};
			if (paragraph.title) {
				out.level = paragraph.level;
				out.title = paragraph.title;
				if (paragraph.page) out.page = paragraph.page;
			}
			out.text = lines.join('\n');
			return out;
		}),
	};
}

/** картинки, таблицы, врезки и заголовки главы: по ним сверяется, что при переводе ничего не пропало */
function treeCounts(content) {
	const counts = {headings: 0, images: 0, tables: 0, insets: 0, readalouds: 0, runIns: 0, lists: 0};
	(function walk(node, nested) {
		if (Array.isArray(node)) return node.forEach((item) => walk(item, nested));
		if (!isNode(node)) return;
		if (node.type === 'image') counts.images += 1;
		if (node.type === 'gallery') counts.images += (node.images || []).length;
		if (node.type === 'table') counts.tables += 1;
		if (node.type === 'list') counts.lists += 1;
		if (node.type === 'inset') counts.insets += 1;
		if (node.type === 'insetReadaloud') counts.readalouds += 1;
		if (HEADING_TYPES.has(node.type) && node.name) {
			if (node.inline || nested) counts.runIns += 1;
			else counts.headings += 1;
		}
		// внутри врезки и внутри врезного заголовка подзаголовки тоже врезные — так их пишет и перевод
		const inside = nested || node.type === 'inset' || node.type === 'insetReadaloud' || Boolean(node.inline);
		if (node.entries) walk(node.entries, inside);
	})(isNode(content) ? content.entries : [], false);
	return counts;
}

function paragraphCounts(result) {
	const text = result.paragraphs.map((paragraph) => paragraph.text).join('\n');
	const count = (pattern) => (text.match(pattern) || []).length;
	return {
		headings: result.paragraphs.filter((paragraph) => paragraph.title).length,
		images: count(/\[img /g),
		tables: count(/\[table[ \]]/g),
		insets: count(/\[inset[ \]]/g),
		readalouds: count(/\[read[ \]]/g),
		runIns: count(/\[ih\]/g),
		lists: null,
	};
}

/**
 * Весь видимый текст главы одной строкой — без разметки, пробелов и знаков.
 * Если у дерева и у параграфов он совпадает, значит перевод ничего не потерял и не задвоил.
 */
function treeText(content) {
	const parts = [];
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (typeof node === 'string') return parts.push(node);
		if (!isNode(node)) return;
		for (const key of ['name', 'title', 'entry', 'credit', 'footer']) if (typeof node[key] === 'string') parts.push(node[key]);
		for (const key of ['entries', 'items', 'images']) if (node[key]) walk(node[key]);
	})(isNode(content) ? content.entries : []);
	return normalizeText(parts.join(' '));
}

function paragraphText(result) {
	const parts = [];
	for (const paragraph of result.paragraphs) {
		if (paragraph.title) parts.push(paragraph.title);
		const withAttributes = paragraph.text.replace(/\[img ([^\]]*)\]/g, (_, attrs) => {
			const author = attrs.match(/author="([^"]*)"/);
			const caption = attrs.match(/caption="([^"]*)"/);
			return ` ${caption ? caption[1] : ''} ${author ? author[1] : ''} `;
		});
		// подпись стоит над строками таблицы, а сноска — под ними: в дереве тот же порядок
		const tables = withAttributes.replace(/\[table ([^\]]*)\]([\s\S]*?)\[\/table\]/g, (_, attrs, body) => {
			const caption = attrs.match(/caption="([^"]*)"/);
			const footer = attrs.match(/footer="([^"]*)"/);
			return ` ${caption ? caption[1] : ''} ${body} ${footer ? footer[1] : ''} `;
		});
		// подпись цитаты стоит в атрибуте, а в дереве идёт за текстом
		parts.push(tables.replace(/\[quote source="([^"]*)"\]([\s\S]*?)\[\/quote\]/g, ' $2 $1 '));
	}
	return normalizeText(parts.join(' '));
}

function normalizeText(text) {
	return String(text)
		.replace(/\[\/?[a-z]+[^\]]*\]/g, ' ')
		.replace(/^\s*#\s/gm, ' ')
		.replace(/\{@[a-zA-Z-]+ /g, ' ')
		.replace(/[^а-яёa-z0-9]+/gi, '')
		.toLowerCase();
}

/** сверка перевода: числа блоков и весь текст главы */
function verifyParagraphs(content, result) {
	const before = treeCounts(content);
	const after = paragraphCounts(result);
	const problems = [];
	for (const key of Object.keys(before)) {
		if (after[key] === null) continue;
		if (before[key] !== after[key]) problems.push(`${key}: было ${before[key]}, стало ${after[key]}`);
	}
	const textBefore = treeText(content);
	const textAfter = paragraphText(result);
	if (textBefore !== textAfter) {
		let at = 0;
		while (at < textBefore.length && textBefore[at] === textAfter[at]) at += 1;
		problems.push(`текст расходится с символа ${at}: «…${textBefore.slice(at, at + 40)}» против «…${textAfter.slice(at, at + 40)}»`);
	}
	return {before, after, problems};
}

function isParagraphs(content) {
	return isNode(content) && Array.isArray(content.paragraphs);
}

const ANCHOR_OPEN = /^\[(inset|read|table)(\s[^\]]*)?\]\s*$/;
const HEADING_LINE = /^(#{1,6})\s+(.+)$/;

function attributesOf(text) {
	const result = {};
	for (const found of String(text).matchAll(/([a-zA-Z][\w-]*)\s*=\s*"([^"]*)"/g)) result[found[1]] = found[2];
	return result;
}

/**
 * Самый крупный заголовок главы. Уровни хранятся как в книге, а в оглавлении и на странице
 * считаются от него: глава из одних «Heading 2» не должна начинаться со ступеньки вниз.
 */
function topLevel(content) {
	const levels = content.paragraphs.filter((paragraph) => paragraph.title).map((paragraph) => paragraph.level || 1);
	return levels.length ? Math.min(...levels) : 1;
}

/**
 * Оглавление для чтения — то же, что считает API (`src/lib/book-paragraphs.ts`): заголовки
 * параграфов, а под ними врезки, блоки для чтения и таблицы со своим якорем. Уровень от нуля.
 */
function paragraphHeadings(content) {
	const out = [];
	let page = null;
	let level = 0;
	const base = topLevel(content);
	for (const paragraph of content.paragraphs) {
		if (paragraph.title) {
			level = Math.max((paragraph.level || 1) - base, 0);
			page = paragraph.page ?? page;
			out.push({id: paragraph.id, name: paragraph.title, page: paragraph.page ?? page, level});
		}
		const lines = paragraph.text.split('\n');
		lines.forEach((line, index) => {
			const open = line.match(ANCHOR_OPEN);
			if (!open) return;
			const attrs = attributesOf(open[2] || '');
			if (!attrs.id) return;
			const kind = open[1];
			const heading = kind === 'table' ? null : (lines[index + 1] || '').match(HEADING_LINE);
			const name = kind === 'table' ? attrs.caption : heading ? heading[2].trim() : null;
			if (name) out.push({id: attrs.id, name, page, level: paragraph.title ? level + 1 : level, kind});
		});
	}
	return out;
}

/**
 * Глава, какой она ляжет в базу: список параграфов и оглавление к нему. Перевод сверяется
 * с деревом, и если что-то потерялось — запись не делается вовсе.
 */
const OLD_PLUGINS = /{@itemParams /g;

function chapterForDatabase(chapter, settings) {
	const content = isParagraphs(chapter.content) ? chapter.content : toParagraphs(chapter.content);
	if (!isParagraphs(chapter.content)) {
		const {problems} = verifyParagraphs(chapter.content, content);
		if (problems.length) throw new Error(`${chapter.id}: перевод в параграфы расходится с деревом — ${problems.join('; ')}`);
	}
	for (const paragraph of content.paragraphs) paragraph.text = paragraph.text.replace(OLD_PLUGINS, '{@item-block ');
	const headings = settings && settings.toc === false ? [] : paragraphHeadings(content);
	return {content, headings};
}

module.exports = {toParagraphs, verifyParagraphs, isParagraphs, paragraphHeadings, chapterForDatabase, inlineHeading, tag};
