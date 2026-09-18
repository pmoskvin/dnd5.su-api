const TAG = new RegExp('[{]@([a-zA-Z]+) ([^}]*)[}]', 'g');

/** метки 5e.tools → наши плагины */
const KINDS = {
	creature: 'monster',
	item: 'item',
	spell: 'spell',
	condition: 'condition',
	skill: 'skill',
	action: 'action',
	sense: 'term',
	status: 'condition',
	hazard: 'term',
	feat: 'feat',
	background: 'origin',
};

const SKILL_IDS = {
	acrobatics: 'acrobatics',
	'animal handling': 'animal-handling',
	arcana: 'arcana',
	athletics: 'athletics',
	deception: 'deception',
	history: 'history',
	insight: 'insight',
	intimidation: 'intimidation',
	investigation: 'investigation',
	medicine: 'medicine',
	nature: 'nature',
	perception: 'perception',
	performance: 'performance',
	persuasion: 'persuasion',
	religion: 'religion',
	'sleight of hand': 'sleight-of-hand',
	stealth: 'stealth',
	survival: 'survival',
};

function englishName(raw) {
	return String(raw || '')
		.split('|')[0]
		.trim();
}

/** какие сущности размечены в этом куске английского текста */
function tagsOf(text) {
	const found = [];
	for (const match of String(text).matchAll(TAG)) {
		const kind = KINDS[match[1]];
		if (!kind) continue;
		const name = englishName(match[2]);
		if (name) found.push({kind, name});
	}
	return found;
}

/** строки раздела: сам текст и текст вложенных врезок, но не вложенных разделов */
function sectionStrings(node, out = []) {
	if (Array.isArray(node)) {
		node.forEach((item) => sectionStrings(item, out));
		return out;
	}
	if (typeof node === 'string') {
		out.push(node);
		return out;
	}
	if (!node || typeof node !== 'object') return out;
	if (node.name && (node.type === 'section' || node.type === 'entries')) return out;
	for (const key of Object.keys(node)) sectionStrings(node[key], out);
	return out;
}

function namedNodes(node, out = []) {
	if (Array.isArray(node)) {
		node.forEach((item) => namedNodes(item, out));
		return out;
	}
	if (!node || typeof node !== 'object') return out;
	if (node.name && (node.type === 'section' || node.type === 'entries')) out.push(node);
	if (node.entries) namedNodes(node.entries, out);
	return out;
}

function align(ruNodes, enNodes) {
	const map = new Map();
	if (!ruNodes.length) return map;
	if (ruNodes.length === enNodes.length) {
		ruNodes.forEach((node, index) => map.set(node, enNodes[index]));
		return map;
	}
	let index = 0;
	for (const node of ruNodes) {
		while (index < enNodes.length - 1 && (enNodes[index].page || 0) < (node.page || 0)) index += 1;
		map.set(node, enNodes[index]);
	}
	return map;
}

module.exports = {tagsOf, sectionStrings, namedNodes, align, englishName, SKILL_IDS, KINDS};
