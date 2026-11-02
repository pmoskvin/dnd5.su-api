const TAG = new RegExp('[{]@([a-zA-Z0-9]+)(?: ([^{}]*))?[}]');

const ATTACKS = {
	mw: 'Melee Weapon Attack:',
	rw: 'Ranged Weapon Attack:',
	ms: 'Melee Spell Attack:',
	rs: 'Ranged Spell Attack:',
	m: 'Melee Attack Roll:',
	r: 'Ranged Attack Roll:',
	'mw,rw': 'Melee or Ranged Weapon Attack:',
	'ms,rs': 'Melee or Ranged Spell Attack:',
};

function parts(raw) {
	return String(raw || '')
		.split('|')
		.map((part) => part.trim());
}

function replaceTag(tag, raw) {
	const args = parts(raw);
	switch (tag) {
		case 'b':
		case 'bold':
			return `*${args[0]}*`;
		case 'i':
		case 'italic':
			return `_${args[0]}_`;
		case 'note':
		case 's':
		case 'strike':
		case 'u':
		case 'underline':
		case 'style':
		case 'color':
			return args[0];
		case 'h':
			return 'Hit: ';
		case 'hit':
			return Number(args[0]) >= 0 ? `+${args[0]}` : args[0];
		case 'dc':
			return `DC ${args[0]}`;
		case 'chance':
			return `${args[0]} percent`;
		case 'recharge':
			return args[0] ? `(Recharge ${args[0]}–6)` : '(Recharge 6)';
		case 'atk':
		case 'atkr':
			return ATTACKS[args[0]] || args[0];
		case 'area':
		case 'book':
		case 'adventure':
			return args[0];
		case 'dice':
		case 'damage':
		case 'scaledice':
		case 'scaledamage':
		case 'd20':
		case 'hitYourSpellAttack':
			return args[1] || args[0];
		default:
			return args[2] || args[0];
	}
}

/** Разметку 5e.tools приводим к нашей: жирный и курсив остаются, у ссылок — только текст */
function flattenTags(text) {
	let result = String(text);
	for (let step = 0; step < 1000; step += 1) {
		const match = result.match(TAG);
		if (!match) break;
		result = result.slice(0, match.index) + replaceTag(match[1], match[2]) + result.slice(match.index + match[0].length);
	}
	return result;
}

module.exports = {flattenTags};
