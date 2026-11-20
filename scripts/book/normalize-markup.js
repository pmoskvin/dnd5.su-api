const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {loadDictionary} = require('./markup-dictionary');
const {damageMarkup} = require('./damage-markup');

/**
 * Приводит разметку в out/monsters.json и out/items.json к конвенциям сайта:
 *
 *   - {@term id, текст} — старый плагин: без статьи «Правил» разворачивается в обычный текст,
 *     иначе переписывается плагином по семейству статьи — {@condition}, {@action} или {@rule};
 *   - броски урона/лечения оборачиваются в {@dice}: «7 (1d6 + 4)» → {@dice 1d6 + 4, 7 (1d6 + 4)},
 *     голая формула «2d6» → {@dice 2d6, 2d6} (голое «d10» без количества костей не размечается);
 *   - не-ASCII минусы/тире внутри формул приводятся к « - »;
 *   - урон с видом становится {@damage}: «{@dice …} Колющего урона» → {@damage piercing, …, Колющего урона}.
 *
 * Запускать после merge → copy-traits → markup-entities → proofread, до import-*.
 *
 *   node scripts/book/normalize-markup.js <книга>
 */

// id действий в глоссарии лежат без типа Action — но в разметке это {@action}
const ACTION_IDS = new Set([
	'attack', 'bonus-action', 'dash', 'disengage', 'dodge', 'grappling', 'help',
	'hide', 'influence', 'magic', 'opportunity-attacks', 'reaction', 'ready',
	'search', 'study', 'utilize',
]);

// формула кубов: количество костей обязательно, минус/тире любого вида считаем минусом
const DICE_FORMULA = '\\d+d\\d+(?:\\s*[+\\-−–—]\\s*\\d+)?';
// один проход: «среднее (формула)» жаднее голой формулы, поэтому стоит первой альтернативой
const DICE_ANY = new RegExp(`(\\d+)\\s*\\((${DICE_FORMULA})\\)|(${DICE_FORMULA})`, 'g');

function formula(text) {
	return text.trim().replace(/\s*[+−–—-]\s*/g, (m) => (m.includes('+') ? ' + ' : ' - '));
}

/** Обрабатывает только текст вне разметки {@…} */
function processText(text, known) {
	if (!text) return text;
	const parts = [];
	let rest = '';
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '{' && text[i + 1] === '@') {
			const end = text.indexOf('}', i);
			if (end === -1) break;
			if (rest) parts.push({text: rest});
			parts.push({markup: text.slice(i, end + 1)});
			rest = '';
			i = end;
			continue;
		}
		rest += text[i];
	}
	if (rest) parts.push({text: rest});

	for (const part of parts) {
		if (part.markup) {
			// {@term} без такой статьи разворачиваем; {@term} с id действия — это {@action}
			part.markup = part.markup.replace(/^\{@term ([a-z0-9-]+),\s*(.*)\}$/s, (m, id, display) => {
				if (ACTION_IDS.has(id)) return `{@action ${id}, ${display}}`;
				const kind = known.kinds.get(id);
				return kind ? `{@${kind} ${id}, ${display}}` : display;
			});
			continue;
		}
		part.text = part.text.replace(DICE_ANY, (m, avg, avgF, bareF) => {
			const f = formula(avgF || bareF);
			return avg ? `{@dice ${f}, ${avg} (${f})}` : `{@dice ${f}, ${f}}`;
		});
	}
	return damageMarkup(parts.map((p) => (p.markup ?? p.text)).join(''));
}

function processFile(file, pick, known) {
	if (!fs.existsSync(file)) return 0;
	const records = JSON.parse(fs.readFileSync(file, 'utf8'));
	let touched = 0;
	for (const record of records) {
		for (const [obj, key] of pick(record)) {
			const next = processText(obj[key], known);
			if (next !== obj[key]) {
				obj[key] = next;
				touched += 1;
			}
		}
	}
	fs.writeFileSync(file, JSON.stringify(records, null, '\t'), 'utf8');
	return touched;
}

async function main() {
	const book = ensureDirs(loadBook());
	const dictionary = await loadDictionary();
	const known = {
		kinds: new Map(
			dictionary.filter((e) => ['rule', 'condition', 'action'].includes(e.kind)).map((e) => [e.id, e.kind]),
		),
	};
	const monsters = processFile(path.join(book.out, 'monsters.json'), (r) => [
		[r, 'description'],
		...(r.features || []).map((f) => [f, 'description']),
	], known);
	const items = processFile(path.join(book.out, 'items.json'), (r) => [
		[r, 'description'],
		...Object.entries(r.properties || {}).map(([k]) => [r.properties, k]),
	], known);
	console.log(`нормализовано: ${monsters} полей у чудовищ, ${items} у предметов`);
}

if (require.main === module) {
	main().catch((e) => {
		console.error(e);
		process.exit(1);
	});
}
