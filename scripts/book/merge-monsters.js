const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {englishFeatureName} = require('./terms');

const ORDER = ['Feature', 'Action', 'BonusAction', 'Reaction', 'LegendaryAction'];
const SECTIONS = {
	действия: 'Action',
	'бонусные действия': 'BonusAction',
	'ответные действия': 'Reaction',
	реакции: 'Reaction',
	'легендарные действия': 'LegendaryAction',
	'действия в логове': 'Lair',
};
const SPELL_LINE = new RegExp('^(неограниченно|по желанию|[0-9]+ *(в день|/день)( каждое| каждый)?)$', 'i');
const NBSP = new RegExp(String.fromCharCode(160), 'g');
const NUMBERS = new RegExp('[0-9]+(?:d[0-9]+)?', 'g');
const EMPHASIS_BOLD = new RegExp('[*]([^*]+)[*]', 'g');
const EMPHASIS_ITALIC = new RegExp('_([^_]+)_', 'g');
const EXTENSION = new RegExp('[.][^.]+' + String.fromCharCode(36));
const SENSES_LABEL = new RegExp('Восприятие|Чувства', 'i');
const SPEED_LABEL = new RegExp('Скорость', 'i');
const NOTE_BY_NUMBER = new RegExp('([0-9]+)[^,;(]*[(]([^)]+)[)]', 'g');
const AC_LABEL = new RegExp('Класс брони|КБ', 'i');
const BRACKETS_TEXT = new RegExp('[(]([^)]+)[)]');
const BRACKETS = new RegExp(' [(][^)]*[)]');
const LABEL_PREFIX = /^[^:]*:\s*/;
const FOOTNOTE = /^\s*\*\s*/;
const STAR = /\*/;
const TRAILING_DOT = /[.\s]+$/;
const STAR_BY_NUMBER = /([0-9]+)[^,;]*?\*/g;
const TYPE_SEPARATOR = /,| и /;
const SPACES = /\s+/;
const RESIST_LABELS = {
	immune: new RegExp('Невосприимчивость к урону', 'i'),
	resist: new RegExp('Устойчивость к урону', 'i'),
	conditionImmune: new RegExp('Невосприимчивость к состояниям', 'i'),
	vulnerable: new RegExp('Уязвимость к урону', 'i'),
};
const WHITESPACE = /[\s ]+/g;

function collectStatblocks(chapters) {
	const blocks = [];
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (node.type === 'statblock' && node.name) blocks.push(node);
		for (const key of Object.keys(node)) walk(node[key]);
	})(chapters.map((c) => c.content));
	return blocks;
}

/** разделы описаний (у них может быть _mid — id чудовища без своего блока в вёрстке) */
function collectSections(chapters) {
	const sections = [];
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (node.type === 'section' && node.name) sections.push(node);
		for (const key of Object.keys(node)) walk(node[key]);
	})(chapters.map((c) => c.content));
	return sections;
}

function abilityValues(block) {
	return block.abilities.map((a) => parseInt(String(a.value).trim(), 10));
}

/** «Класс брони: 11 (кожаный доспех)» — примечание к КБ по-русски, из вёрстки */
function acNoteOf(block) {
	const ac = block.defense.find((d) => AC_LABEL.test(d.label || ''));
	if (!ac) return null;
	const note = String(ac.value).match(BRACKETS_TEXT);
	return note ? note[1].trim() : null;
}

function hpOf(block) {
	const hp = block.defense.find((d) => /ПЗ|Хиты|Очки здоровья/i.test(d.label || ''));
	return hp ? parseInt(hp.value, 10) : null;
}

function russianFeatures(block, englishFeatures) {
	const traitCount = englishFeatures.filter((f) => f.type === 'Feature').length;
	const features = [];
	let unnamed = 0;
	for (const section of block.sections) {
		const sectionType = section.name ? SECTIONS[section.name.trim().toLowerCase()] : null;
		for (const entry of section.entries) {
			if (typeof entry === 'string') {
				const previous = features[features.length - 1];
				if (previous) previous.description += ' ' + entry;
				continue;
			}
			if (SPELL_LINE.test(String(entry.name).replace(NBSP, ' ').trim())) {
				const previous = features[features.length - 1];
				if (previous) {
					previous.description += ` *${entry.name}* ${entry.entry}`;
					continue;
				}
			}
			let type = sectionType;
			if (!type) {
				const name = englishFeatureName(entry.name);
				const known = name && englishFeatures.find((f) => f.originalTitle.replace(BRACKETS, '') === name);
				type = known ? known.type : unnamed < traitCount ? 'Feature' : 'Action';
				if (!known) unnamed += 1;
			}
			features.push({type, title: entry.name, description: entry.entry});
		}
	}
	return features;
}

/** в блоке параметров разметку не ставим: «Попадание», «Атака оружием…» сайт выделяет сам */
function stripEmphasis(text) {
	return String(text || '').replace(EMPHASIS_BOLD, '$1').replace(EMPHASIS_ITALIC, '$1');
}

/** примечания к чувствам и скорости берём из книги: в бестиарии 5e.tools они по-английски */
function notesByNumber(block, label) {
	const line = [...block.details, ...block.defense].find((pair) => label.test(pair.label || '') || label.test(pair.value || ''));
	const notes = new Map();
	if (!line) return notes;
	for (const match of String(line.value).matchAll(NOTE_BY_NUMBER)) notes.set(match[1], match[2].trim());
	return notes;
}

function withRussianNotes(values, notes) {
	if (!values || !notes.size) return values;
	return values.map((value) => {
		const number = String(value.value || '').match(/[0-9]+/);
		const note = number && notes.get(number[0]);
		return note ? {...value, note} : value;
	});
}

/** в вёрстке внутри названий стоит неразрывный пробел: «Устойчивость к урону» */
function spaced(text) {
	return String(text || '').replace(WHITESPACE, ' ');
}

/** строка блока параметров по названию: «Устойчивость к урону: некротический; дробящий…» */
function lineOf(block, label) {
	const lines = [...block.defense, ...block.details].map((pair) => ({label: spaced(pair.label), value: spaced(pair.value)}));
	const found = lines.find((pair) => label.test(pair.label) || label.test(pair.value));
	if (!found) return null;
	const text = found.label && label.test(found.label) ? found.value : found.value.replace(LABEL_PREFIX, '');
	// звёздочка у названия строки отсылает к сноске блока: «Устойчивость к урону*: …»
	return {text: text.trim(), star: STAR.test(found.label) || STAR.test(found.value)};
}

/** сноска блока: «* У Северина есть эти особенности, пока он носит Маску Королевы Драконов» */
function footnoteOf(block) {
	const found = [...block.defense, ...block.details].map((pair) => spaced(pair.value)).find((value) => FOOTNOTE.test(value));
	return found ? found.replace(FOOTNOTE, '').replace(TRAILING_DOT, '').trim() : null;
}

/**
 * Примечание из книги: типы урона перечислены через запятую и «и», а дальше идёт сам текст —
 * «дробящий, колющий и режущий урон немагических атак» → «урон немагических атак».
 */
function noteTail(part, count) {
	const rest = [];
	let left = count;
	for (const token of String(part).split(TYPE_SEPARATOR)) {
		const words = token.trim().split(SPACES);
		if (left > 0) {
			left -= 1;
			const tail = words.slice(1).join(' ');
			if (tail) rest.push(tail);
			continue;
		}
		if (token.trim()) rest.push(token.trim());
	}
	return rest.join(', ').replace(TRAILING_DOT, '').trim();
}

/**
 * Английские примечания к устойчивостям и невосприимчивостям меняем на книжные: в книге они
 * написаны в той же строке, последней группой, а вся строка со звёздочкой уточняется сноской.
 */
function russianGroupNotes(block, label, groups) {
	if (!groups || !groups.length) return groups;
	const line = lineOf(block, label);
	if (!line) return groups;
	const footnote = line.star ? footnoteOf(block) : null;
	const parts = line.text.split(';');
	const noted = groups.filter((group) => group.note);
	return groups.map((group) => {
		if (!group.note) return footnote ? {...group, note: footnote} : group;
		const index = parts.length - noted.length + noted.indexOf(group);
		const part = parts[index] || parts[parts.length - 1];
		const count = group.types ? group.types.length : 1;
		const note = noteTail(part, count);
		return {...group, note: [note, footnote].filter(Boolean).join('; ') || group.note};
	});
}

/** значение со звёздочкой уточняется сноской блока: «ночное зрение 60 футов*» */
function withFootnote(values, block, label) {
	if (!values) return values;
	const line = lineOf(block, label);
	const footnote = line && line.star ? footnoteOf(block) : null;
	if (!footnote) return values;
	const starred = new Set();
	for (const match of line.text.matchAll(STAR_BY_NUMBER)) starred.add(match[1]);
	return values.map((value) => {
		const number = String(value.value || '').match(/[0-9]+/);
		if (!number || !starred.has(number[0])) return value;
		return {...value, note: [value.note, footnote].filter(Boolean).join('; ')};
	});
}

/** у чувства должен остаться код, а не английская оговорка: «While wearing…: darkvision» */
function senseType(value) {
	const type = String(value.type || '');
	return type.includes(': ') ? {...value, type: type.split(': ').pop()} : value;
}

/** «Средний гуманоид (полуэльф), принципиальная злая» — вид записан по-русски только в книге */
function subTypeOf(block) {
	const found = String(block.subtitle || '').match(BRACKETS_TEXT);
	return found ? found[1].trim() : null;
}

function tokens(text) {
	return new Set(String(text || '').match(NUMBERS) || []);
}

function similarity(a, b) {
	const left = tokens(a);
	const right = tokens(b);
	if (!left.size || !right.size) return 0;
	let common = 0;
	for (const token of left) if (right.has(token)) common += 1;
	return common / Math.max(left.size, right.size);
}

function attachEnglish(features, englishFeatures) {
	const byType = new Map();
	for (const feature of englishFeatures) {
		if (!byType.has(feature.type)) byType.set(feature.type, []);
		byType.get(feature.type).push(feature);
	}

	const result = features.map((feature) => ({...feature, english: null}));
	for (const [type, list] of byType) {
		const mine = result.filter((f) => f.type === type);
		const free = new Set(list);
		for (const feature of mine) {
			const name = englishFeatureName(feature.title);
			if (!name) continue;
			const english = list.find((e) => free.has(e) && e.originalTitle.replace(BRACKETS, '') === name);
			if (!english) continue;
			feature.english = english;
			free.delete(english);
		}
		const scored = [];
		for (const feature of mine) {
			if (feature.english) continue;
			for (const english of list) scored.push({feature, english, score: similarity(feature.description, english.originalDescription)});
		}
		scored.sort((a, b) => b.score - a.score);
		for (const pair of scored) {
			if (pair.score <= 0 || pair.feature.english || !free.has(pair.english)) continue;
			pair.feature.english = pair.english;
			free.delete(pair.english);
		}
		if (mine.length === 1 && free.size === 1) {
			mine[0].english = [...free][0];
			free.clear();
		}
	}

	return result.map((feature) => ({
		type: feature.type,
		title: feature.title,
		description: stripEmphasis(feature.description),
		originalTitle: feature.english ? feature.english.originalTitle : null,
		originalDescription: feature.english ? feature.english.originalDescription : null,
		actionType: feature.english ? feature.english.actionType : feature.type === 'Action' ? 'Other' : null,
	}));
}

function matchMonsters(blocks, monsters) {
	const pairs = [];
	const used = new Set();
	// блоки из OCR-вёрстки несут matchId из конфига книги — имя надёжнее параметров
	for (const block of blocks) {
		if (!block.matchId) continue;
		const monster = monsters.find((m) => m.id === block.matchId);
		if (monster) used.add(monster.id);
		pairs.push({block, monster});
	}
	for (const block of blocks) {
		if (block.matchId) continue;
		const abilities = abilityValues(block);
		const hp = hpOf(block);
		const monster =
			monsters.find((m) => {
				if (used.has(m.id)) return false;
				const stats = [m.str, m.dex, m.con, m.int, m.wis, m.cha];
				return abilities.length === 6 && stats.every((v, i) => v === abilities[i]);
			}) ||
			monsters.find((m) => !used.has(m.id) && hp !== null && parseInt(m.hp, 10) === hp);
		if (monster) used.add(monster.id);
		pairs.push({block, monster});
	}
	const leftBlocks = pairs.filter((p) => !p.monster);
	const leftMonsters = monsters.filter((m) => !used.has(m.id));
	if (leftBlocks.length === 1 && leftMonsters.length === 1) {
		leftBlocks[0].monster = leftMonsters[0];
		used.add(leftMonsters[0].id);
	}
	return pairs;
}

const STATBLOCK_REF = new RegExp('^[{]@statblock ([^}]+)[}]' + String.fromCharCode(36));
const NL_MARKER = String.fromCharCode(10);

function imageOf(node) {
	return {
		path: node.href.path,
		name: node.href.path.split('/').pop().replace(EXTENSION, ''),
		title: node.title || null,
		credit: node.credit || null,
		width: node.width || null,
		height: node.height || null,
	};
}

function sameName(file, id) {
	// имя файла бестиария повторяет название на 5e.tools: «mutates-1» — картинка всех мутантов
	const tail = file.split(String.fromCharCode(46)).pop().replace(new RegExp(String.fromCharCode(45) + '[0-9]+' + String.fromCharCode(36)), '');
	const single = tail.endsWith(String.fromCharCode(115)) ? tail.slice(0, -1) : tail;
	return [tail, single].some((name) => id === name || id.endsWith(String.fromCharCode(45) + name));
}

function plainName(name) {
	// в вёрстке между словами встречается неразрывный пробел: «Приложение Г. Чудовища»
	return String(name || '')
		.toLowerCase()
		.split(String.fromCharCode(1105))
		.join(String.fromCharCode(1077))
		.replace(WHITESPACE, ' ')
		.trim();
}

/**
 * Описание и картинки чудовища берутся из раздела книги, где стоит его блок параметров:
 * абзацы раздела — описание, а картинка достаётся тому блоку, после которого она стоит.
 * Раздел бестиария часто назван именем чудовища, поэтому по имени ищется и запасной вариант.
 */
/** картинки самого раздела: без тех, что стоят после блока параметров вложенного чудовища */
function sectionImages(node) {
	const images = [];
	let afterRef = false;
	for (const entry of node.entries) {
		if (typeof entry === 'string') { if (STATBLOCK_REF.test(entry.trim())) afterRef = true; continue; }
		if (!afterRef && entry && entry.type === 'image' && entry.href && entry.href.path) images.push(imageOf(entry));
	}
	return images;
}

/** к найденным картинкам добавляются заданные вручную: из текста приключения, где чудовище нарисовано */
function withArtwork(images, wanted, byFile) {
	if (!wanted || !wanted.length) return images;
	const result = [...images];
	for (const name of wanted) {
		const image = byFile.find((item) => item.name === name);
		if (image && !result.some((item) => item.path === image.path)) result.push(image);
	}
	return result;
}

function collectMedia(chapters, bestiaryOrder, book) {
	const media = new Map();
	const byName = new Map();
	const byFile = [];
	// сама глава-приложение: её вступление — не описание чудовища, а текст про всех сразу,
	// а у группового раздела («Пепельники») общий текст как раз описывает вложенных
	const chapter = (book.chapters || []).find((item) => item.order === bestiaryOrder) || {};
	const appendix = new Set(
		[chapter.title, chapter.label, chapter.label && chapter.title ? `${chapter.label}. ${chapter.title}` : null]
			.filter(Boolean)
			.map(plainName),
	);

	const walk = (node, inherited = [], fromBestiary = false) => {
		if (Array.isArray(node)) return node.forEach((item) => walk(item, inherited, fromBestiary));
		if (!node || typeof node !== 'object') return;

		if (Array.isArray(node.entries)) {
			const paragraphs = [];
			const refs = [];
			const loose = [];
			let current = null;

			for (const entry of node.entries) {
				if (typeof entry === 'string') {
					const found = entry.trim().match(STATBLOCK_REF);
					if (found) {
						current = {id: found[1].trim(), images: []};
						refs.push(current);
						continue;
					}
					paragraphs.push(entry);
					continue;
				}
				if (entry && entry.type === 'image' && entry.href && entry.href.path) {
					(current ? current.images : loose).push(imageOf(entry));
				}
			}

			const description = paragraphs.join(NL_MARKER);
			// раздел, названный именем чудовища, описывает его и в приключении: «Воплощение Илвааша»
			if (node.name) byName.set(plainName(node.name), {description, images: [...loose, ...refs.flatMap((ref) => ref.images)]});
			// у самого приложения текст и картинки общие: соседство там ничего не значит —
			// портрет стоит над блоком параметров и «ближайший» достаётся чужому чудовищу
			const own = !node.name || !appendix.has(plainName(node.name));
			for (const ref of refs) {
				// описание берём только из бестиария: в приключении рядом с блоком лежит текст комнаты
				const text = fromBestiary && own ? description : '';
				const images = !own ? [] : ref.images.length ? ref.images : refs.length === 1 && loose.length ? loose : inherited;
				const previous = media.get(ref.id);
				if (previous && !previous.description && text) previous.description = text;
				if (previous) previous.images = previous.images.length ? previous.images : images;
				else media.set(ref.id, {description: text, images});
			}
		}

		if (node.type === 'image' && node.href && node.href.path) byFile.push(imageOf(node));
		// картинка общего раздела достаётся и вложенным чудовищам: «Мутанты», «Пепельники»
		const nested = Array.isArray(node.entries) ? sectionImages(node) : inherited;
		for (const key of Object.keys(node)) walk(node[key], nested, fromBestiary);
	};

	// описание чудовища берётся из главы-бестиария: там у каждого свой заголовок и свой текст
	const bestiary = chapters.filter((chapter) => chapter.order === bestiaryOrder);
	const rest = chapters.filter((chapter) => chapter.order !== bestiaryOrder);
	bestiary.forEach((chapter) => walk(chapter.content, [], true));
	rest.forEach((chapter) => walk(chapter.content));
	return {media, byName, byFile};
}
function replaceStatblocks(chapters, links) {
	const walk = (node) => {
		if (Array.isArray(node)) return node.map(walk);
		if (!node || typeof node !== 'object') return node;
		if (node.type === 'statblock') {
			const id = links.get(node);
			if (id) return `{@statblock ${id}}`;
			if (node.name) return node;
			const entries = node.sections
				.flatMap((section) => section.entries)
				.map((entry) => (typeof entry === 'string' ? entry : {type: 'entries', name: entry.name, entries: [entry.entry]}));
			return {type: 'entries', page: node.page, entries};
		}
		const copy = {};
		for (const key of Object.keys(node)) copy[key] = walk(node[key]);
		return copy;
	};
	return walk(chapters);
}

function main() {
	const book = ensureDirs(loadBook());
	const chapters = JSON.parse(fs.readFileSync(book.ruFile, 'utf8'));
	const monsters = JSON.parse(fs.readFileSync(path.join(book.out, 'monsters-en.json'), 'utf8'));
	const blocks = collectStatblocks(chapters);
	const pairs = matchMonsters(blocks, monsters);
	// у переизданных чудовищ («Занатар — бехолдер с кольцами») блока в вёрстке нет:
	// если у раздела описания стоит _mid, запись всё равно добавляем с описанием
	const sections = collectSections(chapters);
	const pairedIds = new Set(pairs.filter((p) => p.monster).map((p) => p.monster.id));
	for (const monster of monsters) {
		if (pairedIds.has(monster.id)) continue;
		const section = sections.find((s) => s._mid === monster.id);
		if (!section) continue;
		pairs.push({
			block: {name: section.name, page: section.page, subtitle: '', defense: [], abilities: [], details: [], sections: []},
			monster,
		});
	}

	const merged = [];
	const problems = [];
	for (const {block, monster} of pairs) {
		if (!monster) {
			problems.push(`нет пары в бестиарии: ${block.name} (стр. ${block.page})`);
			continue;
		}
		const features = attachEnglish(russianFeatures(block, monster.features), monster.features);
		const withoutEnglish = features.filter((f) => !f.originalTitle).length;
		const withoutRussian = monster.features.length - features.filter((f) => f.originalTitle).length;
		if (withoutEnglish || withoutRussian) {
			problems.push(
				`${block.name} / ${monster.originalTitle}: без английского ${withoutEnglish}, без русского ${withoutRussian}`,
			);
		}
		merged.push({
			...monster,
			title: block.name,
			// вид существа и примечания к защитам есть только в книге: на 5e.tools они по-английски
			subType: subTypeOf(block) || monster.subType,
			immune: russianGroupNotes(block, RESIST_LABELS.immune, monster.immune),
			resist: russianGroupNotes(block, RESIST_LABELS.resist, monster.resist),
			conditionImmune: russianGroupNotes(block, RESIST_LABELS.conditionImmune, monster.conditionImmune),
			vulnerable: russianGroupNotes(block, RESIST_LABELS.vulnerable, monster.vulnerable),
			acNote: acNoteOf(block) || monster.acNote,
			senses: withFootnote(withRussianNotes(monster.senses, notesByNumber(block, SENSES_LABEL))?.map(senseType), block, SENSES_LABEL),
			speed: withRussianNotes(monster.speed, notesByNumber(block, SPEED_LABEL)),
			page: block.page,
			source: [{book: book.id, page: block.page}],
			features,
		});
	}

	const links = new Map();
	const linkList = [];
	for (const {block, monster} of pairs) {
		if (!monster) continue;
		links.set(block, monster.id);
		linkList.push({page: block.page, name: block.name, id: monster.id});
	}
	fs.writeFileSync(path.join(book.out, 'statblock-links.json'), JSON.stringify(linkList, null, '	'), 'utf8');
	const linked = replaceStatblocks(chapters, links);
	fs.writeFileSync(book.ruLinkedFile, JSON.stringify(linked, null, '	'), 'utf8');

	const {media, byName, byFile} = collectMedia(linked, book.bestiary, book);
	const artwork = (book.artwork && book.artwork.monsters) || {};
	// описания уникальных злодеев и союзников: их блоки стоят в главах, а раздела с их именем нет
	const manual = (book.descriptions && book.descriptions.monsters) || {};
	for (const monster of merged) {
		const found = media.get(monster.id) || {};
		const named = byName.get(plainName(monster.title)) || {};
		// раздел бестиария — самый надёжный источник, дальше написанное руками, и только потом
		// раздел с тем же именем из приключения: там под именем злодея бывает текст встречи
		const description = found.description || manual[monster.id] || named.description;
		if (description) monster.description = description;
		const images = [...(found.images || []), ...(named.images || [])].filter((image) => image.path);
		// в бестиарии картинки съезжают на соседний раздел, поэтому чужую по имени отбрасываем
		const own = images.filter(
			(image) =>
				sameName(image.name, monster.id) ||
				!merged.some((other) => other.id !== monster.id && sameName(image.name, other.id)),
		);
		// подпись под картинкой называет чудовище по имени — это надёжнее соседства: в приложении
		// портрет стоит над блоком параметров, а не под ним, и по соседству достаётся чужому
		const captioned = byFile.filter((image) => image.title && plainName(image.title) === plainName(monster.title));
		// имя файла повторяет название чудовища на 5e.tools — по нему и ищем, если рядом ничего нет
		const automatic = captioned.length ? captioned : own.length ? own : byFile.filter((image) => sameName(image.name, monster.id));
		const unique = [];
		for (const image of withArtwork(automatic, artwork[monster.id], byFile)) {
			if (!unique.some((item) => item.path === image.path)) unique.push(image);
		}
		monster.images = unique;
	}
	const unknownArt = Object.entries(artwork)
		.filter(([id]) => !merged.some((monster) => monster.id === id))
		.map(([id]) => id);
	if (unknownArt.length) console.log(`картинки заданы для чудовищ не из этой книги: ${unknownArt.join(', ')}`);

	const missing = monsters.filter((m) => !merged.some((x) => x.id === m.id));
	fs.writeFileSync(path.join(book.out, 'monsters.json'), JSON.stringify(merged, null, '\t'), 'utf8');
	console.log(`сопоставлено: ${merged.length} из ${blocks.length} блоков вёрстки и ${monsters.length} записей бестиария`);
	if (missing.length) console.log(`нет блока в вёрстке: ${missing.map((m) => m.originalTitle).join(', ')}`);
	for (const problem of problems) console.log(problem);
}

if (require.main === module) main();

module.exports = {collectStatblocks, matchMonsters, russianFeatures, attachEnglish};
