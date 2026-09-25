const {runsToText, plainText, splitRunIn} = require('./text');
const {roleOf} = require('./styles');

const LABEL = /(?:^|(?<=[.;]\s))([А-ЯЁ][А-Яа-яёЁ ]{2,28}):\s*/g;
const ABILITY = /^[А-ЯЁ]{3}$/;

function splitLabelled(text) {
	const matches = [...text.matchAll(LABEL)];
	if (!matches.length) return [{label: null, value: text.trim()}];
	return matches.map((m, i) => {
		const start = m.index + m[0].length;
		const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
		return {label: m[1].trim(), value: text.slice(start, end).replace(/\s*[.;]\s*$/, '').trim()};
	});
}

function rowsOf(table) {
	const byRow = new Map();
	for (const cell of table.cells) {
		if (!byRow.has(cell.row)) byRow.set(cell.row, []);
		byRow.get(cell.row).push(cell);
	}
	return [...byRow.entries()].sort((a, b) => a[0] - b[0]).map(([, cells]) => cells.sort((a, b) => a.col - b.col));
}

function cellLines(cell) {
	return cell.paragraphs
		.map((p) => ({role: roleOf(p.style), paragraph: p, text: runsToText(p.runs), plain: plainText(p.runs)}))
		.filter((line) => line.plain.trim());
}

function parseStatblock(table) {
	const block = {name: null, subtitle: null, defense: [], abilities: [], details: [], sections: []};
	let section = null;
	let labelled = 0;

	for (const cells of rowsOf(table)) {
		const narrow = cells.filter((c) => c.colSpan === 1);
		if (narrow.length >= 3) {
			const values = narrow.flatMap((c) => cellLines(c).map((l) => l.plain.replace(/\s+/g, ' ').trim()));
			if (values.every((v) => ABILITY.test(v))) {
				block.abilities = values.map((name) => ({name, value: null}));
			} else if (block.abilities.length === values.length) {
				values.forEach((value, i) => (block.abilities[i].value = value));
			}
			continue;
		}
		for (const cell of cells) {
			for (const line of cellLines(cell)) {
				if (line.role === 'sbName') {
					if (!block.name) block.name = line.plain;
				} else if (line.role === 'sbType') {
					block.subtitle = line.text;
				} else if (line.role === 'sbSection') {
					section = {name: line.plain, entries: []};
					block.sections.push(section);
				} else if (line.role === 'sbEntry') {
					if (!section) {
						section = {name: null, entries: []};
						block.sections.push(section);
					}
					const runIn = splitRunIn(line.paragraph);
					section.entries.push(runIn && runIn.entry ? {name: runIn.name, entry: runIn.entry} : line.text);
				} else if (line.role === 'sbMain') {
					const target = labelled === 0 ? block.defense : block.details;
					for (const pair of splitLabelled(line.plain)) {
						if (pair.value) target.push(pair);
					}
				} else if (line.role !== 'body') {
					const target = labelled === 0 ? block.defense : block.details;
					for (const pair of splitLabelled(line.plain)) {
						if (pair.value) target.push(pair);
					}
				}
			}
		}
		if (block.defense.length && !labelled && block.abilities.length) labelled = 1;
	}

	block.sections = block.sections.filter((s) => s.entries.length);
	block.abilities = block.abilities.filter((a) => a.value);
	return block;
}

/** таблица характеристик без statblock-стилей: строка «СИЛ ЛВК ВЫН ИНТ МДР ХАР» над значениями (lrdt) */
function isAbilitiesTable(table) {
	return rowsOf(table).some((row) => {
		const texts = row
			.map((cell) => cell.paragraphs.map((p) => plainText(p.runs)).join('').trim())
			.filter(Boolean);
		return texts.length >= 6 && texts.every((text) => ABILITY.test(text));
	});
}

module.exports = {parseStatblock, splitLabelled, isAbilitiesTable};
