const fs = require('fs');
const path = require('path');
const {newStemmer} = require('snowball-stemmers');

const {loadBook, ensureDirs} = require('./config');
const {loadDictionary} = require('./markup-dictionary');
const {tagsOf, sectionStrings, namedNodes, align} = require('./markup-english');

const stemmer = newStemmer('russian');

const VOWELS = new Set([...String.fromCharCode(1072,1077,1105,1080,1086,1091,1099,1101,1102,1103)]);

/** снежный ком коротких слов не склоняется: «тьма» и «тьмы» стеммер оставляет разными */
function normal(word) {
	const stem = stemmer.stem(word);
	return stem.length <= 4 && VOWELS.has(stem.slice(-1)) ? stem.slice(0, -1) : stem;
}

/**
 * Основа у стеммера зависит от формы слова: «ветеран» → «ветера», а «ветеранов» → «ветеран»,
 * поэтому название из словаря и слово из текста не сходятся. Повторный прогон сводит их к общему
 * виду («ветер»), но такая основа короче и цепляет чужие слова, поэтому она идёт запасным ключом
 * и только для слов подлиннее: «ветер» до неё не укорачивается и с «ветераном» не путается.
 */
function settled(word) {
	let stem = normal(word);
	for (let step = 0; step < 3; step += 1) {
		const next = stemmer.stem(stem);
		if (next === stem) break;
		stem = next;
	}
	return stem;
}

/** короче этого слово в тексте по запасному ключу не ищется */
const SETTLED_LENGTH = 6;

const WORD = new RegExp('[A-Za-zА-Яа-яЁё0-9]+(?:-[A-Za-zА-Яа-яЁё0-9]+)*', 'g');
const BRACKETS = new RegExp(' *[(][^)]*[)]', 'g');
const AREA_CODE = new RegExp('(?:(зон[аеуыах]{0,3}|зонами) +)?([А-ЯЁ]{1,2} ?[0-9]+)(?![0-9])', 'gi');
const QUOTED = new RegExp('[«"]([^»"]{3,60})[»"]', 'g');
/** пунктуация, которую не может содержать связное название: ссылка не должна её перешагивать */
const INTERRUPTION = new RegExp('[.!?…:;,«»—-]');

/** обычные слова, которые совпадают с названиями сущностей: по одному слову их не размечаем */
const STOP_WORDS = [
	'он',
	'она',
	'оно',
	'они',
	'атака',
	'бой',
	'влияние',
	'засада',
	'захват',
	'изучение',
	'использование',
	'отступление',
	'поиск',
	'помощь',
	'вода',
	'время',
	'герой',
	'группа',
	'действие',
	'дом',
	'дорога',
	'история',
	'карта',
	'ключ',
	'книга',
	'кровь',
	'круг',
	'лестница',
	'магия',
	'масло',
	'мешок',
	'нож',
	'огонь',
	'палка',
	'перо',
	'путь',
	'свет',
	'свеча',
	'сила',
	'скорость',
	'смерть',
	'соль',
	'стол',
	'сумка',
	'тень',
	'уголь',
	'холод',
	'цель',
	'цепь',
	'шар',
	'щит',
	'яд',
	'язык',
].map((word) => normal(word));

/** предлоги и союзы: в названии и в тексте они расходятся («Ботинки бега и прыжков» — «ботинки для бега и прыжков») */
const FILLERS = new Set(['для', 'из', 'из-за', 'от', 'с', 'со', 'в', 'во', 'на', 'и', 'или', 'о', 'об', 'по', 'к', 'у', 'за', 'при', 'над', 'под'].map((word) => normal(word)));

function meaningful(key) {
	return key.filter((word) => !FILLERS.has(word));
}

const PRIORITY = ['spell', 'magic-item', 'monster', 'feat', 'item', 'condition', 'action', 'skill', 'size', 'creatureType', 'rule'];

/** виды, которые безопасно размечать по одному слову: это всегда игровые термины */
const SAFE_SINGLE = new Set(['condition', 'action', 'skill', 'size', 'creatureType', 'monster', 'spell', 'magic-item']);

/** названия, которые в тексте книги всегда оказываются обычными словами */
const BANNED_IDS = new Set(['per-day']);

/** основы названий размеров и типов существ: по ним размер и тип узнают друг друга в паре «Огромный дракон» */
const GAME_WORDS = {size: new Set(), creatureType: new Set()};

function stems(title) {
	const words = String(title).replace(BRACKETS, '').toLowerCase().match(WORD);
	return words ? words.map((word) => normal(word)) : [];
}

/** слова-соседи, по которым видно игровой смысл: «размер Большой», «действие Рывок» */
const NEAR = {
	size: ['размер', 'существо'],
	creatureType: ['тип', 'существо'],
	action: ['действие', 'совершать', 'совершает', 'использовать', 'использует', 'предпринимать', 'предпринять'],
	skill: ['навык', 'владение', 'проверка'],
};

function near(before, kind) {
	const tail = stems(before).slice(-2);
	return NEAR[kind].some((word) => tail.includes(normal(word)));
}

/**
 * Обычные слова легко совпадают с названиями правил: «место засады», «привлечь внимание»,
 * «захватить пещеру». Поэтому у видов из обычного текста своё условие: либо игровой контекст
 * (скобки после характеристики, соседнее слово «действие», пара «размер + тип»), либо прописная буква.
 */
function accepts(entry, text, start, end) {
	const before = text.slice(Math.max(0, start - 40), start);
	const after = text.slice(end, end + 40);
	const surface = text.slice(start, end);
	const capital = surface[0] === surface[0].toUpperCase() && surface[0] !== surface[0].toLowerCase();
	// внутри кавычек обычно стоит название: «Орхидеи Невидимой», слово «окаменение»
	const opened = text.slice(0, start).split(String.fromCharCode(171)).length;
	const closed = text.slice(0, start).split(String.fromCharCode(187)).length;
	const quoted = opened > closed || before.endsWith('"');

	switch (entry.kind) {
		// навык пишут в скобках после характеристики: «проверка Мудрости (Внимание)»
		case 'skill':
			return (before.endsWith('(') && after.startsWith(')')) || capital || near(before, 'skill');
		case 'action':
			return entry.loose ? !quoted : capital || near(before, 'action');
		case 'condition':
		case 'rule':
			return !quoted;
		// размер и тип существа узнают друг друга: «Огромный дракон», «существо Крошечного размера»
		case 'size':
			return GAME_WORDS.creatureType.has(stems(after)[0]) || near(before, 'size');
		case 'creatureType':
			return GAME_WORDS.size.has(stems(before).slice(-1)[0]) || near(before, 'creatureType');
		default:
			return true;
	}
}

function rememberGameWords(entries) {
	for (const entry of entries) {
		if (!GAME_WORDS[entry.kind]) continue;
		const key = stems(entry.title);
		if (key.length) GAME_WORDS[entry.kind].add(key[0]);
	}
}

const QUALIFIER = new RegExp('[(]([^)]*)[)]');

/**
 * У названий с уточнением в скобках («Кристалл разума (мощный)») уточнение в тексте стоит
 * перед основой: «мощный кристалл разума». Поэтому такие названия попадают в словарь дважды,
 * а общая основа снимается: без уточнения непонятно, о каком из вариантов речь.
 */
function buildIndex(entries, {plain = false} = {}) {
	const index = new Map();
	const ambiguous = new Map();
	let longest = 1;
	for (const entry of entries) {
		const base = meaningful(stems(entry.title));
		if (!base.length) continue;
		if (base.length === 1 && !SAFE_SINGLE.has(entry.kind)) continue;
		if (plain && base.length === 1 && STOP_WORDS.includes(base[0])) continue;
		if (plain && BANNED_IDS.has(entry.id)) continue;
		const found = String(entry.title).match(QUALIFIER);
		const qualifier = found ? meaningful(stems(found[1])) : [];
		const keys = qualifier.length ? [base, [...qualifier, ...base]] : [base];
		for (const key of keys) {
			const id = key.join(' ');
			longest = Math.max(longest, key.length);
			const list = index.get(id) || [];
			list.push(entry);
			index.set(id, list);
			if (qualifier.length && key === base) {
				const seen = ambiguous.get(id) || new Set();
				seen.add(entry.id);
				ambiguous.set(id, seen);
			}
		}
	}
	for (const [id, seen] of ambiguous) {
		if (seen.size < 2) continue;
		const exact = index.get(id).filter((entry) => !seen.has(entry.id));
		if (exact.length) index.set(id, exact);
		else index.delete(id);
	}
	for (const list of index.values()) list.sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind));

	// запасной указатель по осевшим основам: по нему находятся формы, у которых основа разошлась со словарём
	const settledIndex = new Map();
	for (const [id, list] of index) {
		const key = id.split(' ').map(settled).join(' ');
		const found = settledIndex.get(key) || [];
		found.push(...list);
		settledIndex.set(key, found);
	}
	return {index, settled: settledIndex, longest};
}

/**
 * Текст разбирается на куски: уже расставленная разметка, полужирный, курсив и остальное.
 * Вёрстка книги подсказывает вид ссылки: полужирным набраны чудовища, курсивом — заклинания
 * и магические предметы, поэтому куски размечаются разными словарями.
 */
function segments(text) {
	const parts = [];
	let plain = '';
	let position = 0;

	const flush = () => {
		if (plain) parts.push({kind: 'plain', text: plain});
		plain = '';
	};

	while (position < text.length) {
		const rest = text.slice(position);
		const tag = rest.match(/^[{]@[^{}]*[}]/);
		if (tag) {
			flush();
			parts.push({kind: 'tag', text: tag[0]});
			position += tag[0].length;
			continue;
		}
		const bold = rest.match(/^\*([^*]+)\*/);
		if (bold) {
			flush();
			parts.push({kind: 'bold', text: bold[1], marker: '*'});
			position += bold[0].length;
			continue;
		}
		const italic = rest.match(/^_([^_]+)_/);
		if (italic) {
			flush();
			parts.push({kind: 'italic', text: italic[1], marker: '_'});
			position += italic[0].length;
			continue;
		}
		plain += text[position];
		position += 1;
	}
	flush();
	return parts;
}

const TAG = new RegExp(String.fromCharCode(123) + String.fromCharCode(64) + "[^{}]*" + String.fromCharCode(125), "g");

const SCROLL = normal('свиток');

const BONUS = /^[1-3]$/;

function gearIndex(entries) {
	const index = new Map();
	let longest = 1;
	for (const entry of entries) {
		if (!entry.gear) continue;
		const key = meaningful(stems(entry.title));
		if (!key.length) continue;
		longest = Math.max(longest, key.length);
		const id = key.join(' ');
		if (!index.has(id)) index.set(id, entry.gear);
	}
	return {index, longest};
}

/** «+1 длинный меч» и «кожаный доспех +1» — это «Оружие +1» и «Броня +1» из базы */
function markBonusGear(text, gear, counters) {
	if (!text || !gear || !gear.index.size) return text;
	const words = [...text.matchAll(WORD)];
	const pieces = [];
	let cursor = 0;

	const gearOf = (slice) => {
		if (!slice.length) return null;
		const all = slice.map((word) => normal(word[0].toLowerCase()));
		if (FILLERS.has(all[0]) || FILLERS.has(all[all.length - 1])) return null;
		return gear.index.get(meaningful(all).join(' ')) || null;
	};

	for (let position = 0; position < words.length; position += 1) {
		const word = words[position];
		if (word.index < cursor) continue;
		if (!BONUS.test(word[0]) || text[word.index - 1] !== '+') continue;

		let start = word.index - 1;
		let end = word.index + word[0].length;
		let found = null;
		let last = position;

		for (let size = Math.min(gear.longest, words.length - position - 1); size >= 1 && !found; size -= 1) {
			const slice = words.slice(position + 1, position + 1 + size);
			found = gearOf(slice);
			if (!found) continue;
			end = slice[size - 1].index + slice[size - 1][0].length;
			last = position + size;
		}

		for (let size = Math.min(gear.longest, position); size >= 1 && !found; size -= 1) {
			const slice = words.slice(position - size, position);
			found = gearOf(slice);
			if (found) start = slice[0].index;
		}

		if (!found || start < cursor) continue;

		pieces.push(text.slice(cursor, start));
		pieces.push(`{@magic-item ${found}-${word[0]}, ${text.slice(start, end)}}`);
		cursor = end;
		position = last;
		if (counters) counters.set('magic-item', (counters.get('magic-item') || 0) + 1);
	}

	pieces.push(text.slice(cursor));
	return pieces.join('');
}

/** «свиток тьмы» — это свиток заклинания: ссылки получают и свиток, и само заклинание */
function markScrolls(text, dictionary, counters) {
	if (!text || !dictionary || !dictionary.index.size) return text;
	const words = [...text.matchAll(WORD)];
	const pieces = [];
	let cursor = 0;
	for (let position = 0; position < words.length; position += 1) {
		if (normal(words[position][0].toLowerCase()) !== SCROLL) continue;
		if (words[position].index < cursor) continue;
		for (let size = 3; size >= 1; size -= 1) {
			const slice = words.slice(position + 1, position + 1 + size);
			if (slice.length < size) continue;
			const all = slice.map((word) => normal(word[0].toLowerCase()));
			if (FILLERS.has(all[0]) || FILLERS.has(all[all.length - 1])) continue;
			const found = (dictionary.index.get(meaningful(all).join(' ')) || []).find((entry) => entry.kind === 'spell');
			if (!found) continue;
			const scrollStart = words[position].index;
			const scrollEnd = scrollStart + words[position][0].length;
			const spellStart = slice[0].index;
			const spellEnd = slice[size - 1].index + slice[size - 1][0].length;
			pieces.push(text.slice(cursor, scrollStart));
			pieces.push('{@magic-item spell-scroll, ' + text.slice(scrollStart, scrollEnd) + '}');
			pieces.push(text.slice(scrollEnd, spellStart));
			pieces.push('{@spell ' + found.id + ', ' + text.slice(spellStart, spellEnd) + '}');
			cursor = spellEnd;
			position += size;
			if (counters) for (const kind of ['magic-item', 'spell']) counters.set(kind, (counters.get(kind) || 0) + 1);
			break;
		}
	}
	pieces.push(text.slice(cursor));
	return pieces.join('');
}

function markSegment(text, dictionary, counters) {
	if (!text || !dictionary || !dictionary.index.size) return text;
	const pieces = [];
	let cursor = 0;
	for (const tag of text.matchAll(TAG)) {
		pieces.push(markWords(text.slice(cursor, tag.index), dictionary, counters));
		pieces.push(tag[0]);
		cursor = tag.index + tag[0].length;
	}
	pieces.push(markWords(text.slice(cursor), dictionary, counters));
	return pieces.join('');
}

function markWords(text, dictionary, counters) {
	const words = [...text.matchAll(WORD)];
	if (!words.length) return text;

	const pieces = [];
	let cursor = 0;
	let position = 0;

	while (position < words.length) {
		let matched = null;
		for (let size = Math.min(dictionary.longest + 3, words.length - position); size >= 1; size -= 1) {
			const slice = words.slice(position, position + size);
			// ссылка — непрерывная фраза: название не может перешагнуть знак конца предложения
			// или кавычку, иначе «персонажи. Игроки» разметится как «персонаж игрока»
			const span = text.slice(slice[0].index, slice[size - 1].index + slice[size - 1][0].length);
			if (INTERRUPTION.test(span)) continue;
			const all = slice.map((word) => normal(word[0].toLowerCase()));
			if (FILLERS.has(all[0]) || FILLERS.has(all[all.length - 1])) continue;
			const stemKey = meaningful(all);
			const key = stemKey.join(' ');
			// слова покороче по запасному ключу не ищутся: их осевшие основы слишком часто совпадают
			const found =
				dictionary.index.get(key) ||
				(stemKey.every((word) => word.length >= SETTLED_LENGTH) ? dictionary.settled?.get(stemKey.map(settled).join(' ')) : null);
			if (!found) continue;
			const start = slice[0].index;
			const end = slice[size - 1].index + slice[size - 1][0].length;
			const entry = found.find((candidate) => accepts(candidate, text, start, end));
			if (!entry) continue;
			matched = {entry, start, end, size};
			break;
		}
		if (!matched) {
			position += 1;
			continue;
		}
		pieces.push(text.slice(cursor, matched.start));
		pieces.push(`{@${matched.entry.kind} ${matched.entry.id}, ${text.slice(matched.start, matched.end)}}`);
		cursor = matched.end;
		position += matched.size;
		if (counters) counters.set(matched.entry.kind, (counters.get(matched.entry.kind) || 0) + 1);
	}

	pieces.push(text.slice(cursor));
	return pieces.join('');
}

/** полужирный кусок в начале абзаца — врезной заголовок: «Паук.», «Страж комплекса.» */
function isRunIn(parts, index) {
	if (parts[index].kind !== 'bold') return false;
	const joined = parts
		.slice(0, index)
		.map((part) => part.text)
		.join('');
	// строка может содержать несколько абзацев: заголовок стоит в начале своего
	const prefix = joined.slice(joined.lastIndexOf(String.fromCharCode(10)) + 1)
		.split('[indent]')
		.join('')
		.split('[inset]')
		.join('');
	return prefix.trim() === '';
}

function markupText(text, dictionaries, counters, headings) {
	if (!text) return text;
	const parts = segments(text);
	return parts
		.map((part, index) => {
			if (isRunIn(parts, index)) return part.marker + part.text + part.marker;
			if (part.kind === 'tag') return part.text;
			const dictionary = dictionaries[part.kind];
			const bonus = markBonusGear(part.text, dictionaries.gear, counters);
			const scrolls = markScrolls(bonus, dictionary, counters);
			const marked = markupReferences(markSegment(scrolls, dictionary, counters), headings, counters);
			if (part.kind === 'plain') return marked;
			// ссылка сама рисует начертание: у заклинаний и предметов курсив, у чудовищ — цвет
			if (marked.includes('{@')) return marked;
			return `${part.marker}${marked}${part.marker}`;
		})
		.join('');
}

/** ссылки на зоны и разделы: «в зоне Л5», «см. «Руины Тандертри»» */
/** ссылка на раздел книги несёт три адреса: книга, глава и сам раздел */
function sectionLink(heading, text, counters) {
	if (counters) counters.set('bookSection', (counters.get('bookSection') || 0) + 1);
	return `{@bookSection ${heading.bookId}, ${heading.chapterId}, ${heading.id}, ${text}}`;
}

function markupReferences(text, headings, counters) {
	if (!text || !headings) return text;
	let result = text;

	result = result.replace(AREA_CODE, (match, word, code) => {
		const heading = headings.byCode.get(String(code).split(String.fromCharCode(32)).join(String.fromCharCode()).toUpperCase());
		return heading ? sectionLink(heading, match, counters) : match;
	});

	result = result.replace(QUOTED, (match, name) => {
		const heading = headings.byName.get(name.trim().toLowerCase());
		return heading ? sectionLink(heading, match, counters) : match;
	});

	return result;
}

function headingIndex(chapters, bookId) {
	const byCode = new Map();
	const byName = new Map();
	for (const chapter of chapters) {
		for (const heading of chapter.headings || []) {
			const code = String(heading.name).match(/^([А-ЯЁ]{1,2}\s?[0-9]+)[.:]/);
			if (code && !byCode.has(code[1].replace(/\s+/g, '').toUpperCase())) {
				byCode.set(code[1].replace(/\s+/g, '').toUpperCase(), {id: heading.id, chapterId: chapter.id, bookId});
			}
			const name = String(heading.name).toLowerCase();
			if (!byName.has(name)) byName.set(name, {id: heading.id, chapterId: chapter.id, bookId});
		}
	}
	return {byCode, byName};
}

/** во врезках для чтения вслух ссылок не ставим: этот текст мастер читает игрокам */
function markupNode(node, dictionaries, headings, counters) {
	if (Array.isArray(node)) return node.map((item) => markupNode(item, dictionaries, headings, counters));
	if (typeof node === 'string') return markupText(node, dictionaries, counters, headings);
	if (!node || typeof node !== 'object') return node;
	if (node.type === 'insetReadaloud') return node;

	const copy = {};
	for (const key of Object.keys(node)) {
		copy[key] = ['name', 'title', 'label', 'caption', 'credit', 'id', 'href'].includes(key)
			? node[key]
			: markupNode(node[key], dictionaries, headings, counters);
	}
	return copy;
}

/** обычные предметы вёрстка никак не выделяет, поэтому их берём из меток английского json */
function plainItems(chapter, englishSection, byOriginalTitle) {
	const wanted = [];
	if (!englishSection) return wanted;
	const ruNodes = [chapter.content, ...namedNodes(chapter.content.entries)];
	const enNodes = [englishSection, ...namedNodes(englishSection.entries)];
	const pairs = align(ruNodes, enNodes);
	for (const [, source] of pairs) {
		for (const {kind, name} of tagsOf(sectionStrings(source.entries).join(' '))) {
			if (kind !== 'item') continue;
			for (const entry of byOriginalTitle.get(name.toLowerCase()) || []) wanted.push(entry);
		}
	}
	return wanted;
}

function byOriginal(entries) {
	const map = new Map();
	for (const entry of entries) {
		if (!entry.originalTitle) continue;
		const key = entry.originalTitle.toLowerCase();
		if (!map.has(key)) map.set(key, []);
		map.get(key).push(entry);
	}
	return map;
}

async function main() {
	const args = process.argv.slice(2);
	const entries = await loadDictionary();
	rememberGameWords(entries);
	const counters = new Map();

	const monsters = buildIndex(entries.filter((entry) => entry.kind === 'monster'));
	const magic = buildIndex(entries.filter((entry) => entry.kind === 'spell' || entry.kind === 'magic-item'));
	const gear = gearIndex(entries);
	const plainKinds = new Set(['rule', 'condition', 'action', 'skill', 'size', 'creatureType']);

	const textArg = args.find((arg) => arg.startsWith('--text='));
	const fileArg = args.find((arg) => arg.startsWith('--file='));
	if (textArg || fileArg) {
		const source = textArg ? textArg.slice('--text='.length) : fs.readFileSync(fileArg.slice('--file='.length), 'utf8');
		// у присланного текста вёрстки нет, поэтому обычные куски размечаются полным словарём
		const dictionaries = {
			bold: monsters,
			italic: magic,
			plain: buildIndex(entries, {plain: true}),
		gear,
		};
		process.stdout.write(markupText(source, dictionaries, counters) + '\n');
		console.error([...counters].map(([kind, count]) => `${kind}: ${count}`).join(', ') || 'ничего не размечено');
		return;
	}

	const book = ensureDirs(loadBook());
	const source = fs.existsSync(book.ruLinkedFile) ? book.ruLinkedFile : book.ruFile;
	const chapters = JSON.parse(fs.readFileSync(source, 'utf8'));
	const english = fs.existsSync(book.englishFile) ? JSON.parse(fs.readFileSync(book.englishFile, 'utf8')).data : [];
	const headings = headingIndex(chapters, book.id);
	const byOriginalTitle = byOriginal(entries);

	const marked = chapters.map((chapter, index) => {
		const items = plainItems(chapter, english[index], byOriginalTitle);
		const dictionaries = {
			bold: monsters,
			italic: magic,
			plain: buildIndex([...entries.filter((entry) => plainKinds.has(entry.kind)), ...items], {plain: true}),
			gear,
		};
		return {...chapter, content: markupNode(chapter.content, dictionaries, headings, counters)};
	});

	const out = path.join(book.out, `${book.name}-ru-marked.json`);
	fs.writeFileSync(out, JSON.stringify(marked, null, '\t'), 'utf8');
	console.log(`словарь: ${entries.length} названий`);
	console.log([...counters].sort((a, b) => b[1] - a[1]).map(([kind, count]) => `${kind}: ${count}`).join('\n') || 'ничего не размечено');
	console.log(`результат: ${out}`);

	if (args.includes('--apply')) {
		fs.writeFileSync(book.ruLinkedFile, JSON.stringify(marked, null, '\t'), 'utf8');
		console.log('разметка записана в главы книги');
	}
}

if (require.main === module) {
	main().catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
}

module.exports = {markupText, markupNode, buildIndex, segments, headingIndex, markupReferences};
