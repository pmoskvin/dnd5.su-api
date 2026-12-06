const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {splitLabelled} = require('./statblock');

/**
 * Вёрстки этих книг нет — источник текста: OCR страниц PDF с координатами строк
 * (ocr-json.ps1). Страница читается по колонкам: левая целиком, затем правая —
 * так текст идёт по книге, а блоки параметров (плавающие врезки) оказываются
 * в своём месте потока.
 *
 *   node scripts/book/ocr-parse.js <книга>
 *
 * Результат — out/<книга>-ru.json с двумя главами: предметы и существа.
 */

// латиница внутри кириллического слова — артефакт OCR: «СреДний» → «Средний»
const LAT2CYR = {
	A: 'А',
	B: 'В',
	C: 'С',
	D: 'Д',
	E: 'Е',
	H: 'Н',
	K: 'К',
	M: 'М',
	O: 'О',
	P: 'Р',
	T: 'Т',
	X: 'Х',
	a: 'а',
	c: 'с',
	e: 'е',
	o: 'о',
	p: 'р',
	x: 'х',
	y: 'у',
};

const WHITESPACE = /[\s ]+/g;

function cleanWord(word) {
	if (!/[А-Яа-яёЁ]/.test(word)) return word; // целиком латинские (d8, Dungeon) не трогаем
	return word.replace(/[A-Za-z]/g, (ch) => LAT2CYR[ch] || ch);
}

function clean(text) {
	return String(text)
		.replace(/ /g, ' ')
		.split(/(\s+)/)
		.map((part) => (/^\s+$/.test(part) ? part : cleanWord(part)))
		.join('')
		.replace(WHITESPACE, ' ')
		.trim();
}

function normName(text) {
	return clean(text)
		.toLowerCase()
		.replace(/ё/g, 'е')
		.replace(/\([^)]*\)/g, ' ') // уточнения в скобках не входят в имя («Воло»)
		.replace(/[^а-яa-z0-9]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function isCaps(text) {
	const letters = text.replace(/[^А-Яа-яёЁA-Za-z]/g, '');
	if (letters.length < 2) return false;
	const upper = text.replace(/[^А-ЯЁA-Z]/g, '').length;
	return upper / letters.length >= 0.55;
}

const COLUMN_X = 550;
const FOOTER_Y = 1440;
const HEADER_GAP = 26;

const SECTION_TITLES = new Set(
	[
		'действия',
		'бонусные действия',
		'ответные действия',
		'реакции',
		'легендарные действия',
		'действия в логове',
		'региональные эффекты',
	].map(normName),
);

const SUBTITLE_START = /^(крошечн|маленьк|небольш|средн|больш|крупн|огромн|исполинск|испоинск|гигантск)/i;
// тип существа в подзаголовке — страховка от OCR-искажения слова размера («Испоиинская бестия»)
const CREATURE_TYPE =
	/(аберрац|бести|великан|гуманоид|дракон|демон|дьявол|зверь|конструкт|монстро|небожит|нежит|растени|слиз|элементал|фея|фей|нечисть|исчадие)\w*/i;
const isSubtitle = (text) => SUBTITLE_START.test(text) || CREATURE_TYPE.test(text);
const DATA_LABEL =
	/^(класс брони|кб|пз|хиты|очки здоровья|скорост|испытания|навыки|устойчивость к урону|невосприимчивость к урону|невосприимчивость к состояниям|уязвимость к урону|восприятие|чувства|языки|опасност|бонус умения)/i;
/** OCR читает двоеточие метки как «;», «•», «•.» или пропускает его: «Класс брони; 14», «ПЗ•. 22» */
function labelize(text) {
	let t = String(text).replace(/^([А-ЯЁA-Z][А-Яа-яёЁA-Za-z ]{1,30}?)[;•,]+[.]?(?=\s|$)/, (m, label) =>
		DATA_LABEL.test(label) ? label + ':' : m,
	);
	if (!/[:;]/.test(t)) {
		const m = t.match(/^([А-ЯЁA-Z][А-Яа-яёЁA-Za-z ]{1,30}?)(?=\s)/);
		if (m && DATA_LABEL.test(m[1])) t = m[1] + ':' + t.slice(m[1].length);
	}
	return t;
}
// строки данных блока пишутся капс-меткой: «ПЗ: 45 (10d8)», «КБ: 13» — это не заголовки
const CAPS_DATA = /^(пз|хиты|очки здоровья|класс брони|кб|скорость|опасность|навыки|испытания)(?=[\s:•.]|$)/i;
const AC_LINE = /класс брони|кб[.:]/i;
const ABILITY_NAME = /^(сил|лвк|вын|инт|мдр|хар)$/i;
const ABILITY_VALUE = /^-?\d+\s*[(][+-]?\d+[)]/;
const SPELL_LIST_LINE = /^(фокусы|неограниченно|по желанию|\d+\s?в день|\d+\s?\/\s?день|\d+-й\s?круг)/i;
const FEATURE_RUN_IN = /^[А-ЯЁA-Z][^.]{1,64}[.]\s+\S/;
// строка «Имя Фичи (детали). Текст» — имя короткое и с большой буквы, а не
// оборванный переносом кусок предложения («…живущая в огромном аквариуме. Занатар…»)
const isRunInFeature = (text) => {
	const m = String(text).match(FEATURE_RUN_IN);
	if (!m || !/^[А-ЯЁA-Z]/.test(text)) return false;
	const words = m[0]
		.replace(/[.]\s+\S.*$/, '')
		.split(/\s+/)
		.filter((w) => /[А-Яа-яёЁA-Za-z]/.test(w));
	return words.length <= 5;
};

function printedPage(page) {
	// в обеих книгах печатный номер страницы на единицу меньше номера в PDF
	return page.page - 1;
}

/** поток строк: страница → левая колонка → правая колонка */
function stream(pages, from, to) {
	const out = [];
	for (const p of pages) {
		if (p.page < from || p.page > to) continue;
		const printed = printedPage(p);
		const body = p.lines.filter((l) => l.y < FOOTER_Y && clean(l.t));
		for (const col of [0, 1]) {
			const lines = body.filter((l) => (l.x < COLUMN_X) === (col === 0)).sort((a, b) => a.y - b.y);
			const base = lines.length ? Math.min(...lines.map((l) => l.x)) : 0;
			for (const l of lines)
				out.push({
					t: clean(l.t),
					words: (l.words || []).map((w) => ({x: w.x, t: clean(w.t)})),
					y: l.y,
					x: l.x,
					h: l.h,
					base,
					page: p.page,
					printed,
					col,
				});
		}
	}
	return out;
}

/**
 * Заголовок блока параметров: строка-имя (капс либо известное имя существа —
 * у части заголовков регистр не капс: «Амницу», «ночной клинок»), за которой
 * идут подзаголовок и «Класс брони».
 */
function isBlockStart(lines, i, isName) {
	const l = lines[i];
	if (!isCaps(l.t) && !(isName && isName(l))) return false;
	const till = Math.min(lines.length, i + 12);
	let subtitle = false;
	for (let j = i + 1; j < till; j++) {
		const text = lines[j].t;
		if (AC_LINE.test(text)) return subtitle;
		if (isSubtitle(text)) subtitle = true;
		else if (isCaps(text) && j - i > 1) return false;
	}
	return false;
}

const NUM_WORD = /^\d{1,2}$|^[(][+-]?\d+[)]$/;
const MISREAD_NUM = /^[a-zа-яё]$/i; // одиночная буква вместо цифры: «п (+3)»

/** строка таблицы характеристик: ячейки разнесены по строкам, в каждой — 1–3 слова одного вида */
function isAbilityLine(line) {
	const words = (line.words || []).map((w) => clean(w.t));
	if (!words.length) return null;
	if (words.every((w) => ABILITY_NAME.test(w))) return 'names';
	if (words.every((w) => NUM_WORD.test(w) || MISREAD_NUM.test(w))) return 'values';
	return null;
}

/**
 * Разбиение потока на абзацы: новый абзац — при отступе первой строки, большом
 * интервале или переходе колонки/страницы. Пункты списка («• …») собираются в list.
 */
function paragraphs(lines) {
	const out = [];
	const top = () => out[out.length - 1];
	let inList = false;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const prev = lines[i - 1];
		const bullet = /^[•●▪–-]\s/.test(line.t);
		const indent = line.x - line.base >= 12;
		const broken = !prev || line.col !== prev.col || line.page !== prev.page || line.y - prev.y > HEADER_GAP;
		const fresh = broken || indent || SPELL_LIST_LINE.test(line.t);
		if (bullet) {
			const text = line.t.replace(/^[•●▪–-]\s*/, '');
			if (inList && !broken && top() && top().type === 'list') top().items.push(text);
			else out.push({type: 'list', items: [text]});
			inList = true;
			continue;
		}
		// продолжение пункта списка — сдвинутая вправо строка после «• …»
		if (inList && !broken && indent && top() && top().type === 'list') {
			top().items[top().items.length - 1] += ' ' + line.t;
			continue;
		}
		inList = false;
		if (!fresh && typeof top() === 'string') {
			out[out.length - 1] = /-$/.test(top()) ? top().slice(0, -1) + line.t : top() + ' ' + line.t;
			continue;
		}
		out.push(line.t);
	}
	return out;
}

const RUN_IN = /^([А-ЯЁA-Z][^.:]{0,80}?)[.]\s+(.+)$/s;

function featureOf(text) {
	const match = String(text).match(RUN_IN);
	if (!match) return text;
	const name = match[1].trim();
	if (name.split(WHITESPACE).length > 8) return text;
	return {name, entry: match[2].trim()};
}

function pairsOf(text, target) {
	for (const pair of splitLabelled(text)) {
		if (pair.value) target.push(pair);
	}
}

function titleCase(text) {
	return clean(text)
		.toLowerCase()
		.replace(/(^|[\s(«"'])([а-яёa-z])/g, (m, p, ch) => p + ch.toUpperCase());
}

function parseBlock(lines, i, end, book) {
	const block = {
		type: 'statblock',
		name: null,
		subtitle: null,
		defense: [],
		abilities: [],
		details: [],
		sections: [],
		page: lines[i].printed,
	};
	const tailOverride = ((book.blockTail || {})[normName(lines[i].t)] || '').toLowerCase();
	let j = i;
	// имя блока — одна-две капс-строки заголовка
	const nameParts = [lines[j].t];
	while (
		j + 1 < end &&
		isCaps(lines[j + 1].t) &&
		!SUBTITLE_START.test(lines[j + 1].t) &&
		lines[j + 1].y - lines[j].y < 45 &&
		nameParts.length < 3
	) {
		j++;
		nameParts.push(lines[j].t);
	}
	block.name = nameParts.join(' ').replace(/\s+/g, ' ');
	// подзаголовок: размер/тип/мировоззрение, может переноситься на вторую строку
	j++;
	const subtitle = [];
	while (j < end && !AC_LINE.test(lines[j].t)) {
		subtitle.push(lines[j].t);
		j++;
	}
	block.subtitle = subtitle.join(' ').replace(/-\s+/g, '');
	// строки защиты до таблицы характеристик
	while (j < end) {
		if (isAbilityLine(lines[j])) break;
		const text = labelize(lines[j].t);
		const looks = FEATURE_RUN_IN.test(text);
		if (/:/.test(text)) pairsOf(text, block.defense);
		else if (looks || !block.defense.length) break;
		else block.defense[block.defense.length - 1].value += ' ' + text;
		j++;
	}
	// таблица характеристик: имена и значения сопоставляются по x слова
	const nameCells = [];
	const valueCells = [];
	while (j < end) {
		const kind = isAbilityLine(lines[j]);
		if (!kind) break;
		for (const w of lines[j].words || []) {
			const cell = {x: w.x, t: clean(w.t)};
			if (kind === 'names' && ABILITY_NAME.test(cell.t)) nameCells.push(cell);
			// значение — первое число ячейки; «( +5 )» идёт отдельным словом справа и не считается
			if (kind === 'values' && (/^\d{1,2}$/.test(cell.t) || MISREAD_NUM.test(cell.t))) valueCells.push(cell);
		}
		j++;
	}
	const abilityOrder = ['сил', 'лвк', 'вын', 'инт', 'мдр', 'хар'];
	const nameMap = new Map(nameCells.map((c) => [normName(c.t).slice(0, 3), c.x]));
	block.abilities = abilityOrder.map((name) => {
		const ax = nameMap.get(name);
		let value = null;
		if (ax !== undefined) {
			const best = valueCells.reduce((acc, c) => {
				const score = Math.abs(c.x - ax);
				return !acc || score < acc.score ? {score, t: c.t} : acc;
			}, null);
			if (best && best.score < 60) value = (best.t.match(/\d+/) || [])[0] || null;
		}
		return {name: name.toUpperCase(), value};
	});
	// детали (навыки, устойчивости, чувства, опасность) до первого свойства
	while (j < end) {
		const text = labelize(lines[j].t);
		if ((isCaps(text) && !CAPS_DATA.test(text)) || isAbilityLine(lines[j])) break;
		if (/^[*]/.test(text)) {
			pairsOf(text, block.details);
			j++;
			continue;
		}
		if (/:/.test(text)) {
			pairsOf(text, block.details);
			j++;
			continue;
		}
		// «Опасность» и «Бонус умения» — последние строки деталей, за ними идут свойства
		if (block.details.some((d) => /опасност|бонус/i.test(d.label))) break;
		// перенос длинной строки деталей без метки — не начало нового свойства;
		// у вёрстки без висячего отступа (BGDIA) переносы стоят на тех же x
		if (block.details.length && !isRunInFeature(text)) {
			block.details[block.details.length - 1].value += ' ' + text;
			j++;
			continue;
		}
		break;
	}
	// свойства и разделы действий до конца блока
	let section = null;
	outer: while (j < end) {
		const line = lines[j];
		if (tailOverride && line.t.toLowerCase().startsWith(tailOverride)) break;
		// двухколоночный блок: имя повторяется над продолжением во второй колонке
		if (isCaps(line.t) && normName(line.t) === normName(block.name)) {
			j++;
			continue;
		}
		if (isCaps(line.t) && !CAPS_DATA.test(line.t)) {
			if (SECTION_TITLES.has(normName(line.t))) {
				section = {name: line.t.toLowerCase(), entries: []};
				block.sections.push(section);
				j++;
				continue;
			}
			break;
		}
		// первая строка новой страницы — обычная проза: рамка блока кончилась
		// на прошлой (у Оллифанта после фрейма течёт описание Осы преисподней);
		// продолжение блока открывается свойством, данными или заголовком раздела
		if (
			j > 0 &&
			line.page !== lines[j - 1].page &&
			!isRunInFeature(line.t) &&
			!SPELL_LIST_LINE.test(line.t) &&
			!/^[•●▪–-]\s/.test(line.t) &&
			!/^\d{1,3}$/.test(line.t) &&
			!/^[А-ЯЁA-Z]/.test(line.t)
		)
			break;
		// собираем абзац
		let text = line.t;
		let prev = line;
		j++;
		while (j < end) {
			const next = lines[j];
			if (isCaps(next.t)) break;
			if (tailOverride && next.t.toLowerCase().startsWith(tailOverride)) break outer;
			// в BGDIA у свойств нет висячего отступа — новое свойство отличаем
			// по форме «Имя. текст» (run-in) при завершённом предыдущем тексте;
			// без точки в конце это обрывок переноса («…одну Рассекателем / Сердец.»)
			const newFeature = isRunInFeature(next.t) && /[.!?)]\s*$/.test(text);
			const cont =
				next.x - next.base < 12 &&
				next.y - prev.y <= HEADER_GAP &&
				next.col === prev.col &&
				next.page === prev.page &&
				!newFeature &&
				!SPELL_LIST_LINE.test(next.t) &&
				!/^[•●▪–-]\s/.test(next.t);
			if (!cont) break;
			text = /-$/.test(text) ? text.slice(0, -1) + next.t : text + ' ' + next.t;
			prev = next;
			j++;
		}
		if (!section) {
			section = {name: null, entries: []};
			block.sections.push(section);
		}
		if (/^[*]/.test(text)) block.details.push({label: '', value: text});
		else if (SPELL_LIST_LINE.test(text)) section.entries.push(text);
		else section.entries.push(featureOf(text));
	}
	block.sections = block.sections.filter((s) => s.entries.length);
	return {block, end: j};
}

/** существа: секции с абзацами описания и блоком параметров */
function buildCreatures(pages, range, book) {
	const lines = stream(pages, range.from, range.to);
	const byName = new Map();
	for (const [heading, id] of Object.entries(book.monsterIds || {}))
		byName.set(normName(heading), typeof id === 'object' ? id : {id});
	const nonMonster = new Set((book.nonMonsterHeadings || []).map(normName));
	const captions = new Set([...byName.keys(), ...(book.captions || []).map(normName)]);
	// не-капс заголовок блока по имени существа («Амницу», «ночной клинок»)
	const isName = (l) => byName.has(normName(l.t));
	const blockStart = (k) => isBlockStart(lines, k, isName);

	const sections = [];
	const intro = [];
	const warnings = [];

	let pending = []; // накопленные строки описания
	const strayNotes = []; // примечания «Параметры.», вырезанные из чужих блоков
	let hadBoundary = false;

	const junk = (t) => /^\d{1,3}$/.test(t) || /^[dдбoо]{1,2}$/i.test(t);
	const descLines = (list) =>
		list.filter((l) => {
			if (isCaps(l.t) && l.h >= 18) return false;
			if (!isCaps(l.t) && captions.has(normName(l.t))) return false;
			if (/^(слева направо|справа налево|на иллюстрации)/i.test(l.t)) return false;
			return !junk(l.t);
		});
	const flushTo = (target) => {
		const kept = descLines(pending);
		pending = [];
		const paras = paragraphs(kept);
		if (target) target.push(...paras);
		return paras;
	};

	// «ПАРАМЕТРЫ» и «СОКРОВИЩА» — врезки внутри текста описания, не заголовки существа
	const TEXT_HEADERS = new Set(['параметры', 'сокровища']);
	const isBoundary = (l) =>
		((isCaps(l.t) && l.h >= 16) || (isName(l) && l.h >= 20)) &&
		!SECTION_TITLES.has(normName(l.t)) &&
		!CAPS_DATA.test(l.t);
	// однозначное продолжение блока: заголовок его раздела либо таблица характеристик
	const isStrongResume = (l) =>
		(isCaps(l.t) && SECTION_TITLES.has(normName(l.t))) || isAbilityLine(l);

	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		if (/^\d{1,3}$/.test(line.t)) {
			i++;
			continue;
		}
		const caps = isCaps(line.t);
		const block = (caps || isName(line)) && blockStart(i);
		if (block) {
			// граница блока: крупный капс-заголовок, не раздел действий и не заголовок другого блока
			// (ячейки таблицы характеристик вроде «ХАР» капс, но мелкие — не граница).
			// Блок-рамка может обтекать врезку описания другого существа (Джарлаксл ↔ Креббиг):
			// тогда описание вырезается в «дырку», а блок продолжается за ней.
			const self = normName(line.t);
			let end = i + 1;
			// имя блока может занимать несколько капс-строк («ЗАРИЭЛЬ, / ЭРЦГЕРЦОГИНЯ АВЕРНУСА») —
			// продолжения не граница; правило повторяет сбор имени в parseBlock
			while (
				end < i + 3 &&
				end < lines.length &&
				isCaps(lines[end].t) &&
				!SUBTITLE_START.test(lines[end].t) &&
				!SECTION_TITLES.has(normName(lines[end].t)) &&
				!CAPS_DATA.test(lines[end].t) &&
				lines[end].y - lines[end - 1].y < 45
			)
				end++;
			const holes = [];
			while (end < lines.length) {
				if (!isBoundary(lines[end])) {
					end++;
					continue;
				}
				if (normName(lines[end].t) === self && blockStart(end)) {
					// повторный заголовок блока при переносе на новую колонку/страницу
					end++;
					continue;
				}
					if (blockStart(end)) break;
				// заголовок описания (чужой — врезка в рамке блока, как у Джарлаксла,
				// или свой же — как у Лейраль): ищем продолжение блока после текста.
				// Настоящее продолжение — «сильный» маркер (заголовок раздела блока,
				// таблица характеристик) или строка-фича, за которой идёт плотная
				// серия таких же run-in строк: фичи блока идут пачкой, а «Слово.
				// Предложение» в прозе описания — одиночное.
				let resume = -1;
				for (let k = end + 1; k < Math.min(end + 60, lines.length); k++) {
					const t = lines[k];
					if (isBoundary(t) && blockStart(k)) break; // следующий блок — конец врезки
					if (isStrongResume(t)) {
						resume = k;
						break;
					}
					if (!isRunInFeature(t.t)) continue;
					let run = 1;
					let extra = 0;
					let strong = -1;
					for (let m = k + 1; m < Math.min(k + 13, lines.length); m++) {
						const s = lines[m];
						if (isBoundary(s)) break;
						if (isStrongResume(s)) {
							strong = m;
							break;
						}
						run++;
						if (isRunInFeature(s.t)) extra++;
					}
					// «сильный» маркер рядом: если между кандидатом и ним есть ещё
					// run-in — кандидат сам фича (у Оллифанта «Врождённые заклинания»
					// перед «ДЕЙСТВИЯ»), иначе строка — хвост описания (Лейраль)
					if (strong >= 0) {
						resume = extra >= 1 ? k : strong;
						break;
					}
					// фичи блока идут плотной пачкой (run-in каждые 2–4 строки); у прозы
					// run-in подзаголовки разнесены длинными абзацами — их меньше на окне
					if (run >= 8 && extra >= 3) {
						resume = k;
						break;
					}
				}
				if (resume < 0) break;
				holes.push([end, resume]);
				end = resume;
			}
			if (process.env.OCR_DEBUG)
				console.error(`блок «${line.t}»: end=${end} (${end < lines.length ? lines[end].t : 'EOF'}), дырки=${JSON.stringify(holes)}`);
			const holeIdx = new Set();
			for (const [a, b] of holes) for (let x = a; x < b; x++) holeIdx.add(x);
			const view = lines
				.slice(i, end)
				.filter((_, ix) => !holeIdx.has(i + ix))
				.filter((l) => !junk(l.t));
			const {block: parsed} = parseBlock(view, 0, view.length, book);
			// «Параметры. Имя — …» внутри рамки — примечание о другом существе, а не фича:
			// его текст переносим в раздел названного существа после разбора всех секций.
			// Обрывки строк данных («Ловкость рук +11», «Внимание 18») — тоже не фичи.
			const noteTarget = (text) => {
				const words = String(text).split(/\s+/).slice(0, 6);
				for (let n = Math.min(5, words.length); n >= 1; n--) {
					const mid = byName.get(normName(words.slice(0, n).join(' ')));
					if (mid) return mid.id;
				}
				return null;
			};
			for (const sec of parsed.sections) {
				const kept = [];
				for (let e = 0; e < sec.entries.length; e++) {
					const f = sec.entries[e];
					// подпись иллюстрации внутри рамки блока — не свойство
					if (
						typeof f === 'string' &&
						(captions.has(normName(f)) || /\bв виде\b/i.test(f))
					)
						continue;
					if (f && typeof f === 'object' && f.name && TEXT_HEADERS.has(normName(f.name))) {
						// примечание «Параметры.» забирает и строки-хвосты: переносы фразы и буллеты
						let text = `${f.name}. ${f.entry}`;
						while (e + 1 < sec.entries.length && typeof sec.entries[e + 1] === 'string') {
							e++;
							const tail = sec.entries[e];
							text = /-$/.test(text) ? text.slice(0, -1) + tail : `${text} ${tail}`;
						}
						strayNotes.push({target: noteTarget(f.entry), owner: byName.get(normName(parsed.name)), text});
						continue;
					}
					if (
						f &&
						typeof f === 'object' &&
						f.name &&
						(captions.has(normName(f.name)) ||
							/\bв виде\b/i.test(f.name) ||
							/[+-]\s*\d+\s*$/.test(f.name) ||
							/^(внимание|восприятие|чувства)\s*\d*$/i.test(f.name) ||
							/^(невосприимчивость|устойчивость|уязвимость|навыки|испытания|языки|класс брони|скорость|опасность)\b/i.test(f.name))
					)
						continue;
					kept.push(f);
				}
				sec.entries = kept;
			}
			parsed.sections = parsed.sections.filter((s) => s.entries.length);
			i = end;
			const heading = normName(parsed.name);
			const mapped = byName.get(heading);
			if (mapped) {
				parsed.matchId = mapped.id;
				if (mapped.title) parsed.name = mapped.title;
			} else warnings.push(`нет id для блока «${parsed.name}» (стр. ${parsed.page})`);
			// имя блока — OCR-капс («ДЖАРЛАКСЛ Бэнр»), а из него merge берёт title записи
			parsed.name = mapped && mapped.title ? parsed.name : titleCase(parsed.name);
			// текст перед блоком — хвост описания предыдущего раздела (в книге описание
			// идёт перед блоком, а заголовок следующего описания часто опережает чужой блок)
			const last = sections[sections.length - 1];
			flushTo(last ? last.entries : intro);
			const same = last && mapped && last._mid === mapped.id;
			if (same) last.entries.push(parsed);
			else if (!hadBoundary && !sections.length) intro.push(parsed);
			else
				sections.push({
					type: 'section',
					name: titleCase(parsed.name),
					entries: [parsed],
					page: parsed.page,
					_mid: mapped ? mapped.id : null,
				});
			// «дырки» — разделы описаний, вырезанные из рамки блока; врезка может
			// содержать несколько заголовков подряд, каждый — своя секция
			for (const [a, b] of holes) {
				let cur = null;
				let buf = [];
				const commit = () => {
					if (cur && buf.length) cur.entries.push(...paragraphs(descLines(buf)));
					buf = [];
				};
				for (let x = a; x < b; x++) {
					const l = lines[x];
					if (isBoundary(l) && !TEXT_HEADERS.has(normName(l.t))) {
						commit();
						const key = normName(l.t);
						const mid = byName.get(key);
						if (!mid && !nonMonster.has(key))
							warnings.push(`заголовок внутри блока: «${l.t}» (стр. ${l.printed})`);
						cur = {type: 'section', name: (mid && mid.title) || titleCase(l.t), entries: [], page: l.printed, _mid: mid ? mid.id : null};
						sections.push(cur);
						continue;
					}
					buf.push(l);
				}
				commit();
			}
			hadBoundary = true;
			continue;
		}
		// заголовок описания: крупный капс либо капс-строка с именем известного
		// существа — в книге такие заголовки бывают мельче («ЗИРАЖ-ОХОТНИК», h17)
		const key = normName(line.t);
		if (
			((caps && (line.h >= 18 || byName.has(key))) || (byName.has(key) && line.h >= 15)) &&
			!TEXT_HEADERS.has(key) &&
			!SECTION_TITLES.has(key)
		) {
			flushTo(sections.length ? sections[sections.length - 1].entries : intro);
			hadBoundary = true;
			const mid = byName.get(key);
			if (!mid && !nonMonster.has(key))
				warnings.push(`капс-заголовок без блока: «${line.t}» (стр. ${line.printed})`);
			sections.push({
				type: 'section',
				name: (mid && mid.title) || titleCase(line.t),
				entries: [],
				page: line.printed,
				_mid: mid ? mid.id : null,
			});
			i++;
			continue;
		}
		pending.push(line);
		i++;
	}
	if (pending.length) flushTo(sections.length ? sections[sections.length - 1].entries : intro);
	// примечания «Параметры.» из чужих рамок — к названному в них существу, иначе к хозяину блока
	for (const note of strayNotes) {
		const host = sections.find((s) => s._mid && s._mid === (note.target || (note.owner && note.owner.id)));
		if (host) host.entries.push(note.text);
		else if (sections.length) sections[sections.length - 1].entries.push(note.text);
	}
	// описание и блок одного существа идут независимыми потоками и могут не стоять
	// рядом: сливаем все разделы с одним matchId в раздел с блоком параметров
	const byMid = new Map();
	for (const sec of sections) {
		if (!sec._mid) continue;
		if (!byMid.has(sec._mid)) byMid.set(sec._mid, []);
		byMid.get(sec._mid).push(sec);
	}
	const merged = [];
	for (const sec of sections) {
		const group = sec._mid && byMid.get(sec._mid);
		if (!group || group.length === 1) {
			merged.push(sec);
			continue;
		}
		const target = group.find((x) => x.entries.some((e) => e && e.type === 'statblock')) || group[0];
		if (sec !== target) {
			const paras = sec.entries.filter((e) => typeof e === 'string' || (e && e.type === 'list'));
			const at = target.entries.findIndex((e) => e && e.type === 'statblock');
			target.entries.splice(at < 0 ? target.entries.length : at, 0, ...paras);
			continue;
		}
		merged.push(sec);
	}
	for (const warn of warnings) console.log('  ' + warn);
	return {sections: merged, intro};
}

/** предметы: секции со строкой свойств и абзацами/списками/подзаголовками */
const ITEM_PROPS = /редк|обычн|легендарн|артефакт|различн|настроенност/i;
const ITEM_TYPE = /^(оружие|доспех|чудес|чугес|посох|жезл|скипетр|кольцо|зелье|свиток|монета|снаряжение|инструмент|средство)/i;

function buildItems(pages, range, book) {
	const lines = stream(pages, range.from, range.to);
	const captions = new Set((book.captions || []).map(normName));
	const sections = [];
	const intro = [];
	let current = null;
	let pending = [];
	let subhead = null; // врезной заголовок внутри статьи («Свойства личности»)
	const junk = (t) => /^\d{1,3}$/.test(t) || /^[dдбoо0-9]{1,3}$/i.test(t);
	const flush = () => {
		const kept = pending.filter((l) => !junk(l.t) && !(isCaps(l.t) && l.h >= 30));
		pending = [];
		return paragraphs(kept);
	};
	const sink = () => (subhead ? subhead.entries : current ? current.entries : intro);
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (junk(line.t)) continue;
		if (!isCaps(line.t) && captions.has(normName(line.t))) continue; // подпись под иллюстрацией
		// строка свойств сразу за строкой — признак заголовка предмета; часть заголовков
		// в OCR не капс («Кольцо РАСПОЗНАНИЯ истины»), поэтому достаточно и «титульной» строки
		const next = lines
			.slice(i + 1, i + 5)
			.map((l) => l.t)
			.join(' ');
		const propsAfter = ITEM_PROPS.test(next) && (ITEM_TYPE.test(next) || /[(]/.test(next));
		const direct = lines[i + 1] && ITEM_PROPS.test(lines[i + 1].t) && ITEM_TYPE.test(lines[i + 1].t);
		const titleLine = /^[^.!?]{2,60}$/.test(line.t) && direct;
		if ((isCaps(line.t) && line.h >= 15) || titleLine) {
			if (propsAfter) {
				// заголовок предмета: за ним сразу строка свойств
				sink().push(...flush());
				subhead = null;
				current = {type: 'section', name: titleCase(line.t), entries: [], page: line.printed};
				sections.push(current);
				captions.add(normName(line.t)); // подпись с именем предмета под картинкой
				continue;
			}
			if (current && line.h < 26) {
				// врезной заголовок внутри статьи — его абзацы уходят в name-entries
				sink().push(...flush());
				subhead = {name: titleCase(line.t), entries: []};
				sink().push(subhead);
				continue;
			}
		}
		pending.push(line);
	}
	sink().push(...flush());

	// строка свойств — первый абзац с редкостью/типом; склеиваем перенесённые части
	for (const section of sections) {
		const at = section.entries.findIndex((e) => typeof e === 'string' && ITEM_TYPE.test(e) && ITEM_PROPS.test(e));
		if (at < 0) {
			const alt = section.entries.findIndex((e, ix) => typeof e === 'string' && ITEM_PROPS.test(e) && ix < 3);
			if (alt >= 0) section.entries[alt] = {type: 'properties', entry: section.entries[alt]};
			continue;
		}
		let entry = section.entries[at];
		let k = at + 1;
		while (
			k < section.entries.length &&
			typeof section.entries[k] === 'string' &&
			ITEM_PROPS.test(section.entries[k]) &&
			!ITEM_TYPE.test(section.entries[k])
		) {
			entry += ' ' + section.entries.splice(k, 1)[0];
		}
		section.entries[at] = {type: 'properties', entry};
	}
	return {sections, intro};
}

function main() {
	const book = ensureDirs(loadBook());
	const ocr = book.ocr;
	if (!ocr) throw new Error('в настройках книги нет ocr');
	const file = path.isAbsolute(ocr.file) ? ocr.file : path.join(book.work, ocr.file);
	const alt = path.join(book.work, '..', ocr.file);
	const pages = JSON.parse(fs.readFileSync(fs.existsSync(file) ? file : alt, 'utf8'));

	console.log('— предметы —');
	const items = buildItems(pages, ocr.items, book);
	console.log('— существа —');
	const creatures = buildCreatures(pages, ocr.creatures, book);
	const metaItems = book.chapters.find((c) => c.order === book.itemsChapter) || {};
	const metaCreatures = book.chapters.find((c) => c.order === book.bestiary) || {};
	const startPage = (from) => {
		const page = pages.find((p) => p.page === from);
		return page ? printedPage(page) : from - 1;
	};

	const chapterId = (order) => `${book.id}-${String(order).padStart(2, '0')}`;
	const chapters = [
		{
			id: chapterId(book.itemsChapter),
			order: book.itemsChapter,
			title: metaItems.title,
			label: metaItems.label,
			page: startPage(ocr.items.from),
			endPage: startPage(ocr.creatures.from) - 1,
			content: {
				type: 'section',
				name: metaItems.title,
				entries: [...items.intro.filter((x) => typeof x === 'string'), ...items.sections],
			},
		},
		{
			id: chapterId(book.bestiary),
			order: book.bestiary,
			title: metaCreatures.title,
			label: metaCreatures.label,
			page: startPage(ocr.creatures.from),
			endPage: startPage(ocr.creatures.to),
			content: {
				type: 'section',
				name: metaCreatures.title,
				entries: [...creatures.intro.filter((x) => typeof x === 'string'), ...creatures.sections],
			},
		},
	];

	fs.writeFileSync(book.ruFile, JSON.stringify(chapters, null, '\t'), 'utf8');
	const blocks = creatures.sections.filter((s) => s.entries.some((e) => e && e.type === 'statblock'));
	console.log(
		`разделов предметов: ${items.sections.length}, существ: ${creatures.sections.length} (блоков ${blocks.length}) → ${book.ruFile}`,
	);
	const unmatched = blocks.filter((s) => {
		const block = s.entries.find((e) => e && e.type === 'statblock');
		return !block.matchId;
	});
	if (unmatched.length) console.log('блоки без matchId: ' + unmatched.map((s) => s.name).join(', '));
}

if (require.main === module) main();

module.exports = {stream, parseBlock, isBlockStart, paragraphs, normName, isCaps, clean};
