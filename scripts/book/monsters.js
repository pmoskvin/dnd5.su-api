const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');

const QUOTES = new RegExp('["' + String.fromCharCode(0x2018, 0x2019, 0x201c, 0x201d, 0x60, 0xab, 0xbb) + ']', 'g');
const NON_WORD = new RegExp('[^a-z0-9а-яё]+', 'g');

const FEET = ['фут', 'фута', 'футов'];
const MILES = ['миля', 'мили', 'миль'];

function wordByCount(count, variants, showCount) {
	const cases = [2, 0, 1, 1, 1, 2];
	const pre = showCount ? count + ' ' : '';
	const number = parseInt(count, 10) || 0;
	return pre + variants[number % 100 > 4 && number % 100 < 20 ? 2 : cases[Math.min(number % 10, 5)]];
}

function toId(str) {
	return String(str)
		.toLowerCase()
		.replace(QUOTES, '')
		.replace(NON_WORD, '-')
		.replace(/-+/g, '-')
		.replace(/^-+|-+$/g, '');
}

function upperFirst(str) {
	return str.charAt(0).toUpperCase() + str.slice(1);
}

function distance(count, units) {
	if (units === 'ft.') return wordByCount(count, FEET, true);
	if (units === 'mile' || units === 'miles') return wordByCount(count, MILES, true);
	return `${count} ${units}`;
}

const SUBTYPES = {
	human: 'человек',
	elf: 'эльф',
	dwarf: 'дварф',
	halfling: 'полурослик',
	gnome: 'гном',
	orc: 'орк',
	goblinoid: 'гоблиноид',
	wizard: 'волшебник',
	warlock: 'колдун',
	cleric: 'жрец',
	druid: 'друид',
	'mind flayer': 'свежеватель разума',
	shapechanger: 'оборотень',
	demon: 'демон',
	devil: 'дьявол',
	titan: 'титан',
	angel: 'ангел',
	dinosaur: 'динозавр',
	chromatic: 'цветной',
	metallic: 'металлический',
	gem: 'самоцветный',
	'young gem': 'молодой самоцветный',
	lycanthrope: 'ликантроп',
	beholder: 'бехолдер',
	gith: 'гит',
	genie: 'гений',
	yugoloth: 'юголот',
};

function toSubType(tags) {
	const list = (tags || []).map((tag) => (typeof tag === 'string' ? tag : tag.tag)).filter(Boolean);
	return list.map((tag) => SUBTYPES[tag.toLowerCase()] || tag);
}

function toSpeed(source) {
	const speed = [];
	let canHover = false;
	for (const type in source) {
		if (type === 'canHover') {
			canHover = true;
			continue;
		}
		const value = source[type];
		if (typeof value === 'number') {
			speed.push({type, value});
			continue;
		}
		const note = value.condition ? value.condition.replace(/[()]/g, '') : undefined;
		speed.push({type, value: value.number, hover: value.canHover || undefined, note});
		if (value.alternate) speed.push(...toSpeed(value.alternate));
	}
	for (const item of speed) if (item.type === 'fly' && canHover) item.hover = true;
	return speed;
}

function toSkills(source) {
	const skills = {};
	for (const skill in source) {
		const name =
			skill === 'sleight of hand' ? 'SleightOfHand' : skill === 'animal handling' ? 'AnimalHandling' : upperFirst(skill);
		skills[name] = source[skill];
	}
	return skills;
}

function toSaves(source) {
	const saves = {};
	for (const save in source) saves[upperFirst(save)] = source[save];
	return saves;
}

function toLanguage(raw) {
	const comment = raw.match(/(.*?) \((.*?)\)/);
	if (raw.startsWith('Primordial')) {
		return {name: 'Primordial', parts: raw.replace(/Primordial \((.*?)\)/, '$1').split(', ')};
	}
	const plus = raw.match(/(.*?) plus (.*?) other language/);
	if (plus) {
		const words = ['z', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
		return {name: plus[1], plus: words.indexOf(plus[2])};
	}
	if (comment) return {name: comment[1], note: comment[2]};
	return {name: raw};
}

function toLanguages(source) {
	const languages = [];
	let understand;
	let telepathy;
	for (const raw of source || []) {
		for (const part of raw.split('; ')) {
			if (/^telepathy/i.test(part)) {
				const match = part.match(/[tT]elepathy (\d+) (ft\.|miles?)( \((.*?)\))?/);
				if (match) telepathy = {distance: distance(match[1], match[2]), note: match[4]};
				continue;
			}
			if (/^understands/i.test(part)) {
				const cantSpeak = part.match(/[Uu]nderstands (.*?) but can't speak( them)?/);
				if (part === "understands commands given in any language but can't speak") understand = {commands: true};
				else if (part.toLowerCase() === 'understands the languages you know') understand = {your: true};
				else if (cantSpeak) {
					const langs = cantSpeak[1]
						.split(/,| and /)
						.map((s) => s.trim())
						.filter(Boolean)
						.map(toLanguage);
					understand = {langs, speechless: !!cantSpeak[2]};
				}
				continue;
			}
			languages.push(toLanguage(part));
		}
	}
	return {languages: languages.length ? languages : undefined, understand, telepathy};
}

function toSenses(source) {
	return source?.map((sense) => {
		const match = sense.match(/(.*?) (\d+) (ft\.|miles?)( \((.*?)\))?/);
		if (!match) return {type: sense};
		return {type: match[1], value: distance(match[2], match[3]), note: match[5]};
	});
}

/**
 * Устойчивости и невосприимчивости: на 5e.tools группа с оговоркой вложена в список типов
 * («…, poison, {resist: [дробящий…], note}»), а у нас это отдельные группы одного уровня.
 */
function toImmune(source) {
	if (!source) return source;
	const result = [];
	const push = (entry, inherited) => {
		if (!entry) return;
		if (typeof entry !== 'object') return result.push(inherited ? {type: entry, note: inherited} : {type: entry});
		if (entry.special) return result.push({special: entry.special});
		const type = entry.immune || entry.conditionImmune || entry.resist || entry.vulnerable;
		const note = [entry.preNote, entry.note].filter(Boolean).join(' ').replace(/[()]/g, '').replace(/:\s*$/, '') || inherited;
		if (Array.isArray(type)) {
			const plain = type.filter((item) => !item || typeof item !== 'object');
			const nested = type.filter((item) => item && typeof item === 'object');
			if (plain.length) result.push({types: plain, note});
			nested.forEach((item) => push(item, note));
			return;
		}
		result.push({type, note});
	};
	source.forEach((entry) => push(entry));
	return result;
}

function toAc(source) {
	const first = source?.[0];
	if (first && typeof first === 'object') {
		if (first.special) {
			const ac = parseInt(first.special, 10);
			return {ac, acNote: first.special.slice(String(ac).length).trim() || undefined};
		}
		const from = (first.from || []).map((s) => s.replace(/\{@\w+ ([^|}]+)[^}]*\}/g, '$1')).join(', ');
		return {ac: first.ac, acNote: from || undefined};
	}
	return {ac: first};
}

function actionTypeOf(name, entries) {
	const base = name.replace(/ \(.*?\)/, '');
	if (base === 'Multiattack') return 'Multiattack';
	if (base === 'Spellcasting' || base.startsWith('Spellcasting')) return 'Spellcasting';
	const first = entries && typeof entries[0] === 'string' ? entries[0] : '';
	if (/^\{@atkr?\b/.test(first) || /^\{@atk\b/.test(first)) return 'Attack';
	if (/^\{@actSave\b/.test(first) || /Saving Throw:/.test(first)) return 'Save';
	return 'Other';
}

const TRAIT_TYPES = {
	trait: 'Feature',
	action: 'Action',
	bonus: 'BonusAction',
	reaction: 'Reaction',
	legendary: 'LegendaryAction',
};

function toFeatures(source) {
	const features = [];
	for (const [key, type] of Object.entries(TRAIT_TYPES)) {
		for (const entry of source[key] || []) {
			features.push({
				type,
				originalTitle: entry.name || '',
				originalDescription: entriesToText(entry.entries),
				actionType: type === 'Action' ? actionTypeOf(entry.name || '', entry.entries) : null,
			});
		}
	}
	for (const casting of source.spellcasting || []) {
		features.push({
			type: casting.displayAs === 'action' ? 'Action' : 'Feature',
			originalTitle: casting.name || 'Spellcasting',
			originalDescription: entriesToText(casting.headerEntries),
			actionType: casting.displayAs === 'action' ? 'Spellcasting' : null,
		});
	}
	return features;
}

function entriesToText(entries) {
	if (!entries) return '';
	return entries
		.map((entry) => {
			if (typeof entry === 'string') return entry;
			if (entry.type === 'list') return (entry.items || []).map((i) => (typeof i === 'string' ? i : i.entry || '')).join('\n');
			if (entry.entries) return entriesToText(entry.entries);
			return '';
		})
		.filter(Boolean)
		.join('\n');
}

function toMonster(source, book) {
	const {ac, acNote} = toAc(source.ac);
	const {languages, understand, telepathy} = toLanguages(source.languages);
	const type = typeof source.type === 'string' ? source.type : source.type.type;
	const subType = typeof source.type === 'string' ? undefined : [...(source.type.tags || []), source.type.note].filter(Boolean);

	return {
		id: (book.monsterIds && book.monsterIds[source.name]) || toId(source.name),
		originalTitle: source.name,
		source: [{book: book.id, page: source.page}],
		types: [type],
		subType: subType && subType.length ? toSubType(subType) : undefined,
		swarmSize: typeof source.type === 'object' ? source.type.swarmSize : undefined,
		size: source.size,
		alignment: source.alignment,
		ac,
		acNote,
		hp: source.hp.special ? source.hp.special : `${source.hp.average} (${source.hp.formula})`,
		speed: toSpeed(source.speed),
		str: source.str,
		dex: source.dex,
		con: source.con,
		int: source.int,
		wis: source.wis,
		cha: source.cha,
		saves: source.save ? toSaves(source.save) : undefined,
		skills: source.skill ? toSkills(source.skill) : undefined,
		senses: toSenses(source.senses),
		passive: source.passive,
		languages,
		understandLanguages: understand,
		telepathy,
		cr: typeof source.cr === 'object' ? source.cr.cr : source.cr,
		xpLair: typeof source.cr === 'object' ? source.cr.xpLair : undefined,
		immune: toImmune(source.immune),
		conditionImmune: toImmune(source.conditionImmune),
		resist: toImmune(source.resist),
		vulnerable: toImmune(source.vulnerable),
		features: toFeatures(source),
		// у записей-копий — id базового чудовища, чьи русские фичи можно унаследовать
		copiedFrom: source._copiedFrom ? toId(source._copiedFrom.name) : undefined,
	};
}

function convert(book, bestiary) {
	return bestiary.monster.filter((m) => !m._copy && m.hp).map((m) => toMonster(m, book));
}

if (require.main === module) {
	const book = ensureDirs(loadBook());
	const bestiary = JSON.parse(fs.readFileSync(path.join(book.work, 'bestiary.json'), 'utf8'));
	const monsters = convert(book, bestiary);
	fs.writeFileSync(path.join(book.out, 'monsters-en.json'), JSON.stringify(monsters, null, '\t'), 'utf8');
	console.log(`чудовищ: ${monsters.length}`);
}

module.exports = {convert, toMonster, toId, entriesToText};
