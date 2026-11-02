const fs = require('fs');
const path = require('path');

const {readStories, readTocPages, paragraphText} = require('./idml');
const {loadLayout, pageOrigin, PAGE_WIDTH} = require('./layout');
const {headingLevel, roleOf} = require('./styles');
const {runsToText, plainText, splitRunIn} = require('./text');
const {parseStatblock, splitLabelled, isAbilitiesTable} = require('./statblock');
const {createSlugs} = require('./slug');
const {loadBook, ensureDirs, skipImage} = require('./config');
const {tableMarkdown} = require('./table');
const {applyEdits} = require('./edits');
const {chapterHeadings} = require('./headings');
const {placeByEnglish} = require('./place-by-english');
const {flattenTags} = require('./tags');

const book = ensureDirs(loadBook());
const CHAPTERS = book.chapters;
const IMAGE_BASE = book.imageBase;
const PAGE_MIDDLE = 137;
const EXTENSION = new RegExp('[.][^.]+' + String.fromCharCode(36));
const BOOK_FILES = new RegExp('/(art|monsters|items|handout)/', 'i');
const ORNAMENT = new RegExp('^[A-Za-z]' + String.fromCharCode(36));
const CREDIT_MARKER = new RegExp('[(]([^)]*)[)] *' + String.fromCharCode(36));
const WORD = new RegExp('[a-zA-Zа-яёА-ЯЁ][a-zA-Zа-яёА-ЯЁ]*', 'g');
/** буквица: одна заглавная буква отдельным абзацем */
const DROP_CAP = /^[A-ZА-ЯЁ]$/;

const layout = loadLayout(book.geometryFile, book.graphicsFile);
const stories = readStories(book.idmlPath);
const tocPages = readTocPages(book.idmlPath);
/** английский json нужен только при сборке: по нему встают картинки и берутся их размеры */
const englishSources = new Map(
	book.englishFiles
		.map((source) => [source.name, source.name ? source.file : book.englishFile])
		.filter(([, file]) => fs.existsSync(file))
		.map(([name, file]) => [name, JSON.parse(fs.readFileSync(file, 'utf8'))]),
);

/** раздел английской книги: у альманаха в главе указано «приключение:номер», у обычной книги — порядок */
function englishSection(chapter) {
	if (chapter.english) {
		const [name, index] = String(chapter.english).split(':');
		return englishSources.get(name)?.data?.[Number(index)];
	}
	return englishSources.get('')?.data?.[chapter.order - 1];
}
const imagesManifest = fs.existsSync(book.imagesFile) ? JSON.parse(fs.readFileSync(book.imagesFile, 'utf8')) : {};
const sidesFile = path.join(book.out, 'image-sides.json');
const imageSides = fs.existsSync(sidesFile) ? JSON.parse(fs.readFileSync(sidesFile, 'utf8')) : {};

const englishImages = new Map();
(function collectImages(node) {
	if (Array.isArray(node)) return node.forEach(collectImages);
	if (!node || typeof node !== 'object') return;
	if (node.type === 'image' && node.href && node.href.path) {
		englishImages.set(node.href.path.split('/').pop(), node);
	}
	for (const key of Object.keys(node)) collectImages(node[key]);
})([...englishSources.values()].map((source) => source.data));

function chapterOf(page) {
	return CHAPTERS.find((c) => page >= c.from && page <= c.to);
}

function storyRoles(story) {
	const roles = new Map();
	let tables = 0;
	for (const paragraph of story.paragraphs) {
		if (paragraph.objects.some((o) => o.kind === 'table')) tables += 1;
		if (!paragraphText(paragraph).trim()) continue;
		const role = headingLevel(paragraph.style) !== undefined ? 'heading' : roleOf(paragraph.style);
		roles.set(role, (roles.get(role) || 0) + 1);
	}
	return {roles, tables};
}

function classify(story) {
	const {roles, tables} = storyRoles(story);
	const has = (name) => roles.has(name);
	const only = (...names) => roles.size > 0 && [...roles.keys()].every((r) => names.includes(r));
	if (!roles.size && !tables) return 'skip';
	if (has('toc')) return 'skip';
	if (only('chapterLabel')) return 'skip';
	const total = [...roles.values()].reduce((a, b) => a + b, 0) || 1;
	const share = (names) => names.reduce((a, r) => a + (roles.get(r) || 0), 0) / total;
	if (share(['sbName', 'sbType', 'sbMain', 'sbEntry', 'sbSection']) > 0.5) return 'statblock';
	if (share(['readaloud']) > 0.5) return 'readaloud';
	if (share(['insetHeading', 'insetBody', 'insetList', 'insetOrderedList', 'noteHeading', 'noteBody']) > 0.5) return 'inset';
	if (only('caption')) return 'caption';
	if (only('credit')) return 'credit';
	return 'flow';
}

function frameItem(story, layoutStory) {
	const frame = layoutStory.frames[0];
	const [top, left, bottom, right] = frame.bounds && frame.bounds.length === 4 ? frame.bounds : [0, 0, 0, 0];
	const width = right - left;
	return {
		page: frame.page,
		top,
		left,
		bottom,
		right,
		width,
		wide: width > 105,
		column: layoutStory.paragraphs[0] ? layoutStory.paragraphs[0].column : 0,
	};
}

function sortKey(item) {
	const band = item.wide ? (item.top < PAGE_MIDDLE ? -1 : 2) : item.column;
	return [item.page, band, item.top];
}

function compare(a, b) {
	const ka = sortKey(a);
	const kb = sortKey(b);
	return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2];
}

/**
 * Буквица набрана отдельным фреймом, и в порядке чтения она встаёт где придётся — до своего абзаца
 * или после. Если рядом абзац начинается со строчной («ульт получил…») — буквица его первая буква;
 * если с той же заглавной («Городок…») — это повтор, и она просто лишняя.
 */
function mergeDropCaps(root, chapter) {
	const strings = [];
	(function walk(node) {
		if (!node || typeof node !== 'object' || !Array.isArray(node.entries)) return;
		node.entries.forEach((entry, index) => {
			if (typeof entry === 'string') strings.push({owner: node.entries, index, text: entry});
			else walk(entry);
		});
	})(root);

	const removed = new Set();
	strings.forEach((drop, position) => {
		const letter = drop.text.trim();
		if (!DROP_CAP.test(letter)) return;
		const near = [1, -1, 2, -2, 3, -3].map((shift) => strings[position + shift]).filter(Boolean);
		const lower = near.find((item) => /^[a-zа-яё]/.test(item.text));
		if (lower) {
			lower.text = letter + lower.text;
			lower.owner[lower.index] = lower.text;
		} else if (!near.some((item) => item.text.trimStart().startsWith(letter))) {
			console.log(`${chapter.title}: буквица «${letter}» ни к чему не приклеилась`);
		}
		removed.add(drop);
	});

	for (const drop of [...removed].sort((a, b) => b.index - a.index)) drop.owner.splice(drop.index, 1);
	return root;
}

/**
 * Заголовок на первой странице главы повторяет её название — «Глава 1. Гринест в огне» или просто
 * «Гринест в огне». В оглавлении он был бы вторым таким же пунктом, поэтому раздел разворачивается
 * в главу. Сравнение нестрогое: в вёрстке между словами стоит неразрывный пробел.
 */
function repeatsChapter(name, chapter) {
	const plain = (text) =>
		String(text || '')
			.replace(/[\s ]+/g, ' ')
			.replace(/ё/gi, 'е')
			.replace(/[.\s]+$/, '')
			.trim()
			.toLowerCase();
	const title = plain(chapter.title);
	const label = plain(chapter.label);
	const variants = [title, label, label && `${label} ${title}`, label && `${label}. ${title}`, label && `${label}: ${title}`];
	return variants.filter(Boolean).includes(plain(name));
}

function buildInset(paragraphs) {
	const inset = {type: 'inset', entries: []};
	let list = null;
	for (const paragraph of paragraphs) {
		const text = runsToText(paragraph.runs);
		const role = roleOf(paragraph.style);
		if (!text.trim() && !paragraph.objects.length) continue;
		if (role === 'insetHeading' || role === 'noteHeading') {
			if (!inset.name) inset.name = plainText(paragraph.runs);
			else inset.entries.push({type: 'entries', name: plainText(paragraph.runs), entries: []});
			list = null;
			continue;
		}
		if (role === 'insetList' || role === 'list' || role === 'insetOrderedList' || role === 'orderedList') {
			const ordered = role.toLowerCase().includes('ordered');
			if (!list || list.ordered !== ordered) {
				list = {type: 'list', ordered, items: []};
				inset.entries.push({type: 'list', style: ordered ? 'list-decimal' : undefined, items: list.items});
			}
			list.items.push(text);
			continue;
		}
		list = null;
		const runIn = splitRunIn(paragraph);
		const target = inset.entries[inset.entries.length - 1];
		const bucket = target && target.type === 'entries' && !target.entries.length ? target.entries : inset.entries;
		if (runIn && runIn.entry) bucket.push({type: 'entries', name: runIn.printed, punctuated: true, inline: true, entries: [runIn.entry]});
		else bucket.push(text);
	}
	if (!inset.entries.length) return null;
	return inset;
}

function buildReadaloud(story) {
	const entries = [];
	for (const paragraph of story.paragraphs) {
		const text = runsToText(paragraph.runs);
		if (!text.trim()) continue;
		entries.push(text);
	}
	if (!entries.length) return null;
	return {type: 'insetReadaloud', entries};
}

function mergeStatblock(target, block) {
	if (!target.name && block.name) target.name = block.name;
	if (!target.subtitle && block.subtitle) target.subtitle = block.subtitle;
	if (!target.defense.length) target.defense = block.defense;
	if (!target.abilities.length) target.abilities = block.abilities;
	if (!target.details.length) target.details = block.details;
	for (const section of block.sections) {
		const last = target.sections[target.sections.length - 1];
		if (!section.name && last && !last.name) last.entries.push(...section.entries);
		else target.sections.push(section);
	}
}

/**
 * Врезка свёрстана таблицей: по углам декоративные буквы шрифта-орнамента (w и подобные),
 * а сам текст лежит в широкой строке между ними.
 */
function isInsetTable(table) {
	const corners = table.cells.filter((cell) => cell.row === 0 && cell.colSpan === 1);
	const decorated = corners.some((cell) => ORNAMENT.test(cell.paragraphs.map((p) => plainText(p.runs)).join('').trim()));
	if (!decorated) return false;
	return table.cells.some((cell) => cell.colSpan > 1 && cell.paragraphs.some((p) => plainText(p.runs).trim()));
}

function insetTableParagraphs(table) {
	return table.cells
		.filter((cell) => cell.colSpan > 1)
		.sort((a, b) => a.row - b.row || a.col - b.col)
		.flatMap((cell) => cell.paragraphs);
}

function isStatblockTable(table) {
	return table.cells.some((cell) => cell.paragraphs.some((p) => p.style.startsWith('statblock')));
}

function buildTable(table) {
	const rows = [];
	const byRow = new Map();
	for (const cell of table.cells) {
		if (!byRow.has(cell.row)) byRow.set(cell.row, []);
		byRow.get(cell.row).push(cell);
	}
	for (const [, cells] of [...byRow.entries()].sort((a, b) => a[0] - b[0])) {
		const row = cells
			.sort((a, b) => a.col - b.col)
			.map((cell) => cell.paragraphs.map((p) => runsToText(p.runs)).filter(Boolean).join(' '));
		if (row.some((c) => c.trim())) rows.push(row);
	}
	if (!rows.length) return null;
	const labels = table.headerRowCount > 0 ? rows.shift() : [];
	// таблица хранится разметкой: markdown сам умеет выравнивание и ширины колонок
	return {type: 'table', entry: tableMarkdown(labels, rows)};
}

function collectItems(chapter) {
	const items = [];
	for (const [self, story] of stories) {
		const layoutStory = layout.stories.get(self);
		if (!layoutStory || !layoutStory.frames.length) continue;
		const page = layoutStory.frames[0].page;
		if (page < chapter.from || page > chapter.to) continue;
		const kind = classify(story);
		if (kind === 'skip') continue;
		if (kind === 'flow') {
			story.paragraphs.forEach((paragraph, index) => {
				const geometry = layoutStory.paragraphs[index];
				if (!geometry || !geometry.page) return;
				if (geometry.page < chapter.from || geometry.page > chapter.to) return;
				const text = paragraphText(paragraph).trim();
				const tables = paragraph.objects.filter((o) => o.kind === 'table');
				if (!text && !tables.length) return;
				items.push({
					kind: 'paragraph',
					page: geometry.page,
					top: geometry.y,
					column: geometry.column,
					wide: false,
					story: self,
					index,
					paragraph,
				});
			});
			continue;
		}
		const geometry = frameItem(story, layoutStory);
		items.push({kind, ...geometry, story: self, storyRef: story});
	}

	for (const graphic of layout.graphics) {
		if (graphic.page < chapter.from || graphic.page > chapter.to) continue;
		if (!BOOK_FILES.test(graphic.link) && !graphic.link.toLowerCase().startsWith(book.root.toLowerCase())) continue;
		if (skipImage(book, graphic.link)) continue;
		items.push({
			kind: 'image',
			page: graphic.page,
			top: graphic.top,
			column: graphic.column,
			wide: graphic.wide,
			graphic,
		});
	}

	items.sort(compare);
	return replacePages(items, chapter);
}

/**
 * Страницы, которые на сайте показываются готовыми картинками вместо разобранной вёрстки:
 * так сделаны рукописные заметки про драконов — в вёрстке это десятки подписей поверх рисунка.
 */
function replacePages(items, chapter) {
	const ranges = chapter.replacePages || [];
	if (!ranges.length) return items;
	const inRange = (page, range) => page >= range.from && page <= range.to;
	const kept = items.filter((item) => !ranges.some((range) => inRange(item.page, range)));
	for (const range of ranges) {
		const at = kept.findIndex((item) => item.page > range.to);
		const block = {kind: 'blocks', page: range.from, top: 0, column: 0, wide: true, entries: range.entries};
		if (at < 0) kept.push(block);
		else kept.splice(at, 0, block);
	}
	return kept;
}

function storyText(item) {
	return item.storyRef.paragraphs.map((p) => plainText(p.runs)).filter(Boolean).join(' ');
}

function capitalize(name) {
	return name.replace(WORD, (word) => word.charAt(0).toUpperCase() + word.slice(1));
}

/** «Майк шлей (л), Сара далингер (п)» — имена авторов с пометкой, в каком углу страницы их работа */
function splitCredits(text) {
	return text
		.split(',')
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			const marker = part.match(CREDIT_MARKER);
			const name = capitalize(part.replace(CREDIT_MARKER, '').trim());
			return {name, marker: marker ? marker[1].toLowerCase().replace(/\s/g, '') : null};
		})
		.filter((part) => part.name);
}

/** пометки автора относятся к развороту: «л» — левая страница, «п» — правая, «в»/«н» — верх и низ */
function byMarker(images, marker) {
	if (!marker || marker === 'лип' || marker === 'ли п') return images;
	const matched = images.filter((image) => {
		const centerY = (image.graphic.top + image.graphic.bottom) / 2;
		if (marker === 'л') return image.page % 2 === 0;
		if (marker === 'п') return image.page % 2 === 1;
		if (marker === 'в') return centerY < PAGE_MIDDLE;
		if (marker === 'н') return centerY >= PAGE_MIDDLE;
		return true;
	});
	return matched.length ? matched : images;
}

function spreadOf(page) {
	return page % 2 === 0 ? page : page - 1;
}

function attachCaptions(items) {
	const images = items.filter((i) => i.kind === 'image');
	const used = new Set();

	for (const item of items) {
		if (item.kind !== 'caption') continue;
		const candidates = images.filter((img) => img.page === item.page);
		if (!candidates.length) continue;
		let best = null;
		let bestDistance = Infinity;
		for (const img of candidates) {
			const dx = Math.max(img.graphic.left - item.right, item.left - img.graphic.right, 0);
			const dy = Math.max(img.graphic.top - item.bottom, item.top - img.graphic.bottom, 0);
			const distance = Math.hypot(dx, dy);
			if (distance < bestDistance) {
				bestDistance = distance;
				best = img;
			}
		}
		if (!best || bestDistance > 60) continue;
		const text = storyText(item);
		if (!text) continue;
		// подписей у картинки бывает несколько: групповой портрет подписан у каждой фигуры
		best.caption = best.caption ? `${best.caption}, ${text}` : text;
		used.add(item);
	}

	const spreadParts = new Map();
	for (const item of items) {
		if (item.kind !== 'credit') continue;
		used.add(item);
		const parts = splitCredits(storyText(item));
		if (!parts.length) continue;
		const spread = spreadOf(item.page);
		spreadParts.set(spread, [...(spreadParts.get(spread) || []), ...parts]);
	}

	for (const [spread, parts] of spreadParts) {
		const onSpread = images.filter((img) => spreadOf(img.page) === spread);
		if (!onSpread.length) continue;
		const free = new Set(onSpread);
		for (const part of parts.filter((p) => p.marker)) {
			for (const image of byMarker(onSpread, part.marker)) {
				image.credit = image.credit ? `${image.credit}, ${part.name}` : part.name;
				free.delete(image);
			}
		}
		const plain = parts.filter((p) => !p.marker);
		if (!plain.length) continue;
		const rest = free.size ? [...free] : onSpread;
		if (plain.length === 1) {
			for (const image of rest) image.credit = image.credit || plain[0].name;
		} else {
			rest.forEach((image, index) => {
				const part = plain[Math.min(index, plain.length - 1)];
				image.credit = image.credit || part.name;
			});
		}
	}

	return items.filter((i) => !used.has(i));
}

function imageEntry(item) {
	const graphic = item.graphic;
	const published = imagesManifest[graphic.file];
	const name = published ? published.name : graphic.file.replace(EXTENSION, '') + '.webp';
	const english = englishImages.get(name) || englishImages.get(graphic.file);
	const entry = {
		type: 'image',
		href: {type: 'internal', path: IMAGE_BASE + '/' + name},
		page: graphic.page,
	};
	if (published) {
		entry.width = published.width;
		entry.height = published.height;
	}
	if (imageSides[name]) entry.side = imageSides[name];
	if (item.caption) entry.title = item.caption;
	if (item.credit) entry.credit = item.credit;
	if (english) {
		if (english.title) entry.originalTitle = flattenTags(english.title);
		if (english.credit && !entry.credit) entry.credit = english.credit;
		if (!entry.width && english.width) entry.width = english.width;
		if (!entry.height && english.height) entry.height = english.height;
		if (english.imageType) entry.imageType = english.imageType;
	}
	return entry;
}

function assemble(items, chapter) {
	const root = {type: 'section', name: chapter.title, page: chapter.from, entries: []};
	if (chapter.label) root.label = chapter.label;
	const stack = [{level: 0, node: root}];
	let list = null;
	const slug = createSlugs();

	let open = null;
	let indent = null;
	let lastStatblock = null;
	const current = () => stack[stack.length - 1].node;
	const push = (node) => {
		list = null;
		open = null;
		indent = null;
		current().entries.push(node);
	};
	const pageStatblocks = [];
	const rememberStatblock = (node) => {
		if (pageStatblocks.length && pageStatblocks[0].page !== node.page) pageStatblocks.length = 0;
		pageStatblocks.push(node);
		lastStatblock = node;
		return node;
	};
	/** заголовок блока, который ещё ждёт своих характеристик: у него нет ни строчки чисел */
	const waitingStatblock = (page) => pageStatblocks.filter((node) => node.page === page && !node.abilities.length).pop();
	const newStatblock = (page) => {
		const node = {type: 'statblock', page, name: null, subtitle: null, defense: [], abilities: [], details: [], sections: []};
		list = null;
		open = null;
		current().entries.push(node);
		return rememberStatblock(node);
	};
	const pushStatblock = (block, page) => {
		if (process.env.SBDEBUG && page == process.env.SBDEBUG) console.error('PUSH', page, JSON.stringify(block.name), 'def' + block.defense.length, 'ab' + block.abilities.length, 'sec' + block.sections.length, 'last=' + (lastStatblock && lastStatblock.name));
		const near = lastStatblock && lastStatblock.page === page;
		const incomplete = near && !lastStatblock.abilities.length;
		const sameName = near && block.name && lastStatblock.name === block.name;
		// таблица без названия — это тело блока: на странице его ждёт заголовок без характеристик,
		// и он не обязательно последний — в вёрстке заголовок и таблица бывают в разных фреймах
		const target = block.name
			? near && incomplete && (!lastStatblock.name || sameName) && lastStatblock
			: waitingStatblock(page) || (near && lastStatblock);
		if (target) {
			mergeStatblock(target, block);
			// дальше читается тело именно этого блока: следующие абзацы — его особенности
			lastStatblock = target;
			return;
		}
		// пустой довесок отбрасываем, а таблицу с характеристиками держим: её название в другом фрейме
		if (!block.name && !block.sections.length && !block.defense.length && !block.abilities.length) return;
		const node = {type: 'statblock', page, ...block};
		list = null;
		open = null;
		current().entries.push(node);
		rememberStatblock(node);
	};
	/** строки параметров блока: «Класс брони: …», «Опасность: 5 (1 800 ПО). Бонус умения: +3» */
	const STAT_LABELS = [
		'Класс брони', 'КБ', 'ПЗ', 'Хиты', 'Очки здоровья', 'Скорость', 'Спасброски', 'Навыки', 'Умения',
		'Снаряжение', 'Уязвимость к урону', 'Уязвимость', 'Устойчивость к урону', 'Устойчивость', 'Сопротивление к урону', 'Сопротивление',
		'Невосприимчивость к состояниям', 'Невосприимчивость к урону', 'Невосприимчивость', 'Восприятие',
		'Чувства', 'Языки', 'Опасность', 'Бонус умения', 'Использование заклинаний', 'Исполнение заклинаний',
	];
	// в вёрстке внутри меток стоит неразрывный пробел («Устойчивость к урону»), поэтому \s+ между словами
	const STAT_LINE = new RegExp(
		'(?:^|(?<=[.;]\\s))(' + STAT_LABELS.map((label) => label.split(' ').join('\\s+')).join('|') + ')\\s*:',
		'g',
	);
	const DEFENSE_LABEL = /^(Класс брони|КБ|ПЗ|Хиты|Очки здоровья|Скорость)/;
	/**
	 * Метки вроде «ПЗ» короче минимума splitLabelled, поэтому строки параметров разбираются
	 * по известным названиям: «Опасность: 2 (450 ПО). Бонус умения: +2.» → две пары.
	 * Строка без метки в начале — не параметры, возвращаем null.
	 */
	const splitStatblockLine = (text) => {
		const matches = [...text.matchAll(STAT_LINE)];
		if (!matches.length || matches[0].index !== 0) return null;
		return matches.map((m, i) => {
			const start = m.index + m[0].length;
			const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
			return {label: m[1].trim(), value: text.slice(start, end).replace(/\s*[.;]\s*$/, '').trim()};
		});
	};
	const statblockEntry = (paragraph, role, page) => {
		const text = runsToText(paragraph.runs);
		if (!text.trim()) return;
		if (role === 'sbName') {
			const name = plainText(paragraph.runs);
			// название стоит отдельным фреймом: оно достаётся блоку на той же странице, который ещё без имени
			if (lastStatblock && lastStatblock.page === page && !lastStatblock.name) lastStatblock.name = name;
			else newStatblock(page).name = name;
			return;
		}
		const block = lastStatblock && lastStatblock.page === page ? lastStatblock : newStatblock(page);
		if (role === 'sbType') {
			block.subtitle = text;
			return;
		}
		if (role === 'sbMain') {
			const target = block.abilities.length || block.defense.length ? block.details : block.defense;
			for (const pair of splitLabelled(plainText(paragraph.runs))) {
				if (pair.value) target.push(pair);
			}
			return;
		}
		if (role === 'sbSection') {
			block.sections.push({name: plainText(paragraph.runs), entries: []});
			return;
		}
		if (!block.sections.length) {
			// у lrdt строки параметров набраны стилем особенностей: «Класс брони: …» до первой
			// секции — это защита и характеристики, а не текст секции
			const pairs = splitStatblockLine(plainText(paragraph.runs));
			if (pairs) {
				for (const pair of pairs) (DEFENSE_LABEL.test(pair.label) ? block.defense : block.details).push(pair);
				return;
			}
			block.sections.push({name: null, entries: []});
		}
		const section = block.sections[block.sections.length - 1];
		const runIn = splitRunIn(paragraph);
		section.entries.push(runIn && runIn.entry ? {name: runIn.name, entry: runIn.entry} : text);
	};
	const tableCaption = () => {
		const node = current();
		if (!node || node === root || node.entries.length || !node.name) return null;
		const parent = stack[stack.length - 2];
		if (!parent) return null;
		const position = parent.node.entries.indexOf(node);
		if (position < 0) return null;
		parent.node.entries.splice(position, 1);
		stack.pop();
		return node.name;
	};

	const openHeading = (level, name, page, inline) => {
		while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
		const node = {
			type: level === 1 ? 'section' : 'entries',
			name,
			page,
			id: slug(name),
			entries: [],
		};
		if (inline) {
			node.inline = true;
			node.punctuated = true;
		} else node.level = level;
		// заголовок закрывает начатые блоки: иначе абзацы нового раздела дописываются в блок предыдущего
		list = null;
		open = null;
		indent = null;
		current().entries.push(node);
		stack.push({level, node});
	};

	for (const item of items) {
		if (item.kind === 'blocks') {
			item.entries.forEach((entry) => push(JSON.parse(JSON.stringify(entry))));
			continue;
		}
		if (item.kind === 'image') {
			push(imageEntry(item));
			continue;
		}
		if (item.kind === 'paragraph' && !item.paragraph) continue;
		if (item.kind === 'statblock') {
			for (const paragraph of item.storyRef.paragraphs) {
				for (const object of paragraph.objects) {
					if (object.kind === 'table') pushStatblock(parseStatblock(object.table), item.page);
				}
				const role = roleOf(paragraph.style);
				if (role.startsWith('sb')) {
					statblockEntry(paragraph, role, item.page);
				} else if (role === 'heading' && plainText(paragraph.runs).trim()) {
					// название блока и заголовки его секций бывают набраны обычными заголовками (lrdt)
					statblockEntry(paragraph, headingLevel(paragraph.style) <= 2 ? 'sbName' : 'sbSection', item.page);
				}
			}
			continue;
		}
		if (item.kind === 'inset') {
			const tables = item.storyRef.paragraphs.flatMap((p) => p.objects).filter((o) => o.kind === 'table');
			const paragraphs = tables.length
				? [...item.storyRef.paragraphs, ...tables.flatMap((t) => insetTableParagraphs(t.table))]
				: item.storyRef.paragraphs;
			const inset = buildInset(paragraphs);
			if (inset) push({...inset, page: item.page});
			continue;
		}
		if (item.kind === 'readaloud') {
			const block = buildReadaloud(item.storyRef);
			if (block) push({...block, page: item.page});
			continue;
		}
		if (item.kind === 'credit') continue;
		if (item.kind === 'caption') {
			const text = item.storyRef.paragraphs.map((p) => plainText(p.runs)).filter(Boolean).join(' ');
			if (text) push({type: 'caption', page: item.page, entry: text});
			continue;
		}

		const paragraph = item.paragraph;
		const tables = paragraph.objects.filter((o) => o.kind === 'table');
		const text = runsToText(paragraph.runs);
		const level = headingLevel(paragraph.style);

		if (level !== undefined && text.trim()) {
			const anchor = paragraph.anchors.find((a) => tocPages.has(a));
			const page = anchor ? tocPages.get(anchor) : item.page;
			openHeading(Math.max(level, 1), plainText(paragraph.runs), page);
			continue;
		}

		const role = roleOf(paragraph.style);
		if (role.startsWith('sb')) {
			statblockEntry(paragraph, role, item.page);
			continue;
		}
		// сноска со звёздочкой сразу под таблицей набрана стилем врезки, но это подпись таблицы, а не врезка
		const previous = current().entries[current().entries.length - 1];
		// у таблицы бывает и вторая сноска («**»): она дописывается к первой с новой строки
		if (role === 'insetBody' && /^\\?\*/.test(text.trim()) && previous && previous.type === 'table') {
			const note = text.trim().replace(/^((?:\\?\*)+)\s*/, (stars) => stars.replace(/\\/g, '').trim() + ' ');
			previous.footer = previous.footer ? `${previous.footer}\n${note}` : note;
			continue;
		}
		// таблица бывает вложена в пустой абзац со стилем врезки: её собирают как обычную таблицу ниже
		const tableOnly = tables.length > 0 && !text.trim();
		if (!tableOnly && (role === 'readaloud' || role === 'insetBody' || role === 'insetHeading' || role === 'insetList' || role === 'noteHeading' || role === 'noteBody')) {
			const type = role === 'readaloud' ? 'insetReadaloud' : 'inset';
			// заголовок врезки над текстом для чтения: карты тарокка — один блок с названием
			if (open && open.type === 'inset' && type === 'insetReadaloud' && open.name && !open.entries.length) open.type = type;
			if (!open || open.type !== type) {
				open = {type, entries: [], page: item.page};
				list = null;
				current().entries.push(open);
			}
			if ((role === 'insetHeading' || role === 'noteHeading') && !open.name && !open.entries.length) open.name = plainText(paragraph.runs);
			else if (text.trim()) open.entries.push(text);
			continue;
		}
		open = null;
		if (role === 'indent') {
			if (indent) indent.lines.push(text);
			else {
				indent = {lines: [text], index: current().entries.length};
				current().entries.push('');
				indent.node = current();
			}
			indent.node.entries[indent.index] = `[indent]${indent.lines.join(String.fromCharCode(10))}[/indent]`;
			continue;
		}
		indent = null;
		if (role === 'list' || role === 'orderedList') {
			const ordered = role === 'orderedList';
			if (!list || list.ordered !== ordered) {
				list = {ordered, items: []};
				const node = {type: 'list', items: list.items};
				if (ordered) node.style = 'list-decimal';
				current().entries.push(node);
			}
			list.items.push(text);
			continue;
		}
		if (role === 'credit') continue;
		if (role === 'caption') {
			if (text.trim()) push({type: 'caption', page: item.page, entry: text});
			continue;
		}
		if (role === 'quote') {
			push({type: 'quote', page: item.page, entry: text});
			continue;
		}
		if (role === 'quoteAuthor') {
			const quote = current().entries[current().entries.length - 1];
			if (quote && quote.type === 'quote') quote.credit = plainText(paragraph.runs);
			else push({type: 'quote', page: item.page, entry: text});
			continue;
		}
		if (role === 'properties') {
			push({type: 'properties', entry: text});
			continue;
		}

		if (text.trim()) {
			const runIn = splitRunIn(paragraph);
			if (runIn && runIn.entry) {
				openHeading(5, runIn.printed, item.page, true);
				current().entries.push(runIn.entry);
			} else {
				push(text);
			}
		}

		for (const table of tables) {
			// таблица характеристик живёт своим фреймом без statblock-стилей — это часть блока параметров
			if (isStatblockTable(table.table) || isAbilitiesTable(table.table)) {
				pushStatblock(parseStatblock(table.table), item.page);
				continue;
			}
			if (isInsetTable(table.table)) {
				const inset = buildInset(insetTableParagraphs(table.table));
				if (inset) push({...inset, page: item.page});
				continue;
			}
			const built = buildTable(table.table);
			if (!built) continue;
			const caption = tableCaption();
			push({...built, name: caption || undefined, page: item.page});
		}
	}

	const [first] = root.entries.filter((e) => e.type === 'section');
	if (first && first.name && repeatsChapter(first.name, chapter)) {
		const at = root.entries.indexOf(first);
		root.entries.splice(at, 1, ...first.entries);
	}
	return root;
}

/** кусок блока параметров без названия стоит прямо в тексте раздела: заклинания сэра Годфри, лук фантомного воина */
function statblockPieces(node) {
	if (Array.isArray(node)) {
		node.forEach((entry, index) => {
			if (entry && entry.type === 'statblock' && !entry.name) {
				const lines = entry.sections.flatMap((section) => section.entries).map((line) => (typeof line === 'string' ? line : `*${line.name}.* ${line.entry}`));
				node[index] = {type: 'statblockPiece', page: entry.page, entry: lines.join(String.fromCharCode(10))};
			} else statblockPieces(entry);
		});
	} else if (node && typeof node === 'object' && node.entries) statblockPieces(node.entries);
}

/** у врезки тоже свой адрес: на неё ссылаются из текста */
/** имя блока, из которого получается его адрес: у картинки — файл, у таблицы — название */
const BLOCK_NAMES = {
	image: 'kartinka',
	gallery: 'galereya',
	insetReadaloud: 'chtenie-vsluh',
	inset: 'vrezka',
	table: 'tablica',
	list: 'spisok',
	properties: 'svoystva',
};

function blockName(node) {
	if (node.type === 'image') return String((node.href && node.href.path) || '').split('/').pop().replace(EXTENSION, '');
	return node.name || node.caption || node.title || '';
}

/** у каждого блока свой адрес: по нему на блок ссылаются и им же он отмечен в тексте раздела */
function numberInsets(section) {
	const slug = createSlugs();
	const known = (node) => {
		if (Array.isArray(node)) return node.forEach(known);
		if (!node || typeof node !== 'object') return;
		if (typeof node.id === 'string') slug(node.id, node.id);
		if (node.entries) known(node.entries);
	};
	const assign = (node) => {
		if (Array.isArray(node)) return node.forEach(assign);
		if (!node || typeof node !== 'object') return;
		const fallback = BLOCK_NAMES[node.type];
		if (fallback && !node.id) node.id = slug(blockName(node), fallback);
		if (node.entries) assign(node.entries);
	};
	known(section.entries);
	assign(section.entries);
	return section;
}

/** пробел в правке совпадает с любым пробелом вёрстки: между словами часто стоит неразрывный */
const fixPatterns = (book.fixes || []).map(([from, to]) => [
	new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s\\u00A0]+'), 'g'),
	to,
]);

/** правки перевода из настроек книги: в вёрстке их не поправить, а сборка повторяется */
function applyFixes(node) {
	if (!fixPatterns.length) return node;
	if (typeof node === 'string') return fixPatterns.reduce((text, [from, to]) => text.replace(from, to), node);
	if (Array.isArray(node)) return node.map(applyFixes);
	if (!node || typeof node !== 'object') return node;
	return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, applyFixes(value)]));
}

function build() {
	const chapters = [];
	for (const chapter of CHAPTERS) {
		const items = attachCaptions(collectItems(chapter));
		const section = mergeDropCaps(assemble(items, chapter), chapter);
		statblockPieces(section);
		const original = englishSection(chapter);
		if (original) placeByEnglish(section, original);
		const fixed = numberInsets(applyFixes(section));
		chapters.push({
			id: `${book.id}-${String(chapter.order).padStart(2, '0')}`,
			order: chapter.order,
			title: chapter.title,
			label: chapter.label,
			part: chapter.part || null,
			page: chapter.from,
			endPage: chapter.to,
			content: fixed,
			headings: chapterHeadings(chapter, fixed),
		});
	}
	return chapters;
}

if (require.main === module) {
	// ручные правки из настроек книги: они переживают пересборку
	const chapters = applyEdits(build(), book);
	fs.writeFileSync(book.ruFile, JSON.stringify(chapters, null, '\t'), 'utf8');
	for (const chapter of chapters) {
		const size = (JSON.stringify(chapter.content).length / 1024).toFixed(0);
		console.log(`${chapter.id} ${String(size).padStart(4)} KB  заголовков ${String(chapter.headings.length).padStart(3)}  ${chapter.title}`);
	}
}

module.exports = {build};
