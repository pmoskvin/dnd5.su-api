const OBJECT_MARK = new RegExp(String.fromCharCode(0xfffc) + '|' + String.fromCharCode(7), 'g');
const LINE_SEPARATOR = new RegExp(String.fromCharCode(0x2028), 'g');
const TAB = new RegExp(String.fromCharCode(9), 'g');
const SPACES = new RegExp('[ ' + String.fromCharCode(0xa0) + ']{2,}', 'g');
const BEFORE_PUNCTUATION = new RegExp(' +([.,;:!?])', 'g');
const GLUED = new RegExp('([)])([А-Яа-яЁё])', 'g');
const PUNCTUATION_TAIL = new RegExp('[.:!?]+ *' + String.fromCharCode(36));
const PUNCTUATION_ONLY = new RegExp('^[.,:;!? ]*' + String.fromCharCode(36));
const LEADING_PUNCTUATION = /^\s*([.:!?]+)\s*/;
const LEADING_SPACE = new RegExp('^[ ]*');
const TRAILING_SPACE = new RegExp('[ ]*' + String.fromCharCode(36));

const ITALIC = new Set(['Italic', 'Light Italic']);
const BOLD = new Set(['Bold']);
const BOLD_ITALIC = new Set(['Bold Italic']);

function cleanRunText(text) {
	return String(text).replace(OBJECT_MARK, '').replace(LINE_SEPARATOR, ' ').replace(TAB, ' ');
}

/**
 * Начертание руна: явный FontStyle сильнее символьного стиля — во врезках книги стиль Heading
 * растянут на весь абзац, а настоящее начертание задано поверх него.
 */
function runStyle(run) {
	const cs = run.cs || '';
	const fontStyle = run.fontStyle || '';
	if (fontStyle) {
		return {
			italic: ITALIC.has(fontStyle),
			bold: BOLD.has(fontStyle),
			boldItalic: BOLD_ITALIC.has(fontStyle),
		};
	}
	return {italic: cs === 'italic', bold: cs === 'bold', boldItalic: cs === 'Heading'};
}

function wrap(text, {italic, bold, boldItalic}) {
	if (!text.trim()) return text;
	const lead = text.match(LEADING_SPACE)[0];
	const tail = text.match(TRAILING_SPACE)[0];
	const body = text.slice(lead.length, text.length - tail.length);
	if (boldItalic || bold) return `${lead}*${body}*${tail}`;
	if (italic) return `${lead}_${body}_${tail}`;
	return text;
}

function normalize(text) {
	return text.replace(SPACES, ' ').replace(BEFORE_PUNCTUATION, '$1').replace(GLUED, '$1 $2').trim();
}

function runsToText(runs, {markup = true} = {}) {
	const merged = [];
	for (const run of runs) {
		const text = cleanRunText(run.text);
		if (!text) continue;
		const style = runStyle(run);
		const last = merged[merged.length - 1];
		if (last && !text.trim()) {
			last.text += text;
		} else if (last && last.italic === style.italic && last.bold === style.bold && last.boldItalic === style.boldItalic) {
			last.text += text;
		} else {
			merged.push({text, ...style});
		}
	}
	return normalize(merged.map((m) => (markup ? wrap(m.text, m) : m.text)).join(''));
}

function plainText(runs) {
	return runsToText(runs, {markup: false});
}

function splitRunIn(paragraph) {
	const runs = paragraph.runs.filter((r) => cleanRunText(r.text).length);
	if (!runs.length) return null;
	const first = runs[0];
	if (!runStyle(first).boldItalic) return null;
	const head = cleanRunText(first.text).trim();
	if (!head || head.length > 120) return null;
	const name = head.replace(PUNCTUATION_TAIL, '').trim();
	if (!name) return null;

	let rest = runs.slice(1);
	// заголовок как напечатан: знак после него бывает набран уже обычным шрифтом — «Заклинания» + «.»
	let printed = head;
	while (rest.length && PUNCTUATION_ONLY.test(cleanRunText(rest[0].text).trim())) {
		printed += cleanRunText(rest[0].text).trim();
		rest = rest.slice(1);
	}
	const allBoldItalic = rest.length > 0 && rest.every((run) => runStyle(run).boldItalic);
	let entry = runsToText(rest, {markup: !allBoldItalic});
	// бывает и «Пожары» + « . Культисты…»: точка отбита пробелом и набрана вместе с текстом
	const stray = entry.match(LEADING_PUNCTUATION);
	if (stray) {
		printed = printed.trim() + stray[1];
		entry = entry.slice(stray[0].length);
	}
	return {name, printed: printed.trim(), entry};
}

module.exports = {runsToText, plainText, splitRunIn, cleanRunText, normalize, runStyle};
