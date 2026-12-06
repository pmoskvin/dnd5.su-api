const fs = require('fs');
const path = require('path');

const TYPES = path.join(__dirname, '../../../dnd2/pages/sheets/character/model/combat-props.ts');
const source = fs.readFileSync(TYPES, 'utf8');
const KEYS = new Set([
	...[...source.matchAll(/^\s+(\w+)\??:/gm)].map((m) => m[1]),
	...[...source.matchAll(/[{;(]\s*(\w+)\??:/g)].map((m) => m[1]),
	'amount',
	'unit',
	'upTo',
	'combat',
	'actions',
	'equipped',
	'attuned',
	'use',
	'action',
	'bonusAction',
	'magicAction',
	'free',
	'companionInitiative',
	'propsMissing',
]);
const FREE_KEYS = new Set(['byCharacterLevel', 'rounds']);
const ON = new Set([...source.match(/export type ReactionOn =([^;]+);/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
const TIMING = new Set(['beforeRoll', 'afterRoll', 'beforeDamage', 'afterDamage']);
const AT = new Set(['sourceTurnStart', 'sourceTurnEnd', 'targetTurnStart', 'targetTurnEnd']);
const ABILITIES = new Set(['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma']);
const CONDITIONS = new Set([
	'Blinded',
	'Charmed',
	'Deafened',
	'Exhaustion',
	'Frightened',
	'Grappled',
	'Incapacitated',
	'Invisible',
	'Paralyzed',
	'Petrified',
	'Poisoned',
	'Prone',
	'Restrained',
	'Stunned',
	'Unconscious',
]);

function validate(value, where, errors, parentKey) {
	if (Array.isArray(value)) {
		value.forEach((v, i) => validate(v, `${where}[${i}]`, errors, parentKey));
		return;
	}
	if (!value || typeof value !== 'object') return;
	if (parentKey === 'rounds') {
		for (const [round, v] of Object.entries(value)) validate(v, `${where}.${round}`, errors, 'round');
		return;
	}
	if (FREE_KEYS.has(parentKey)) return;
	for (const [key, v] of Object.entries(value)) {
		if (!KEYS.has(key)) errors.push(`${where}: неизвестное поле ${key}`);
		if (key === 'on' && [].concat(v).some((x) => typeof x === 'string' && !ON.has(x)))
			errors.push(`${where}: on ${JSON.stringify(v)}`);
		if (key === 'timing' && !TIMING.has(v)) errors.push(`${where}: timing ${v}`);
		if (
			key === 'at' &&
			typeof v === 'string' &&
			!AT.has(v) &&
			!['turnStart', 'turnEnd', 'onDamage', 'action'].includes(v)
		) {
			errors.push(`${where}: at ${v}`);
		}
		if (key === 'ability' && typeof v === 'string' && !ABILITIES.has(v)) errors.push(`${where}: ability ${v}`);
		if (key === 'condition' && !CONDITIONS.has(v) && !value.title) {
			errors.push(`${where}: своё состояние ${v} без title`);
		}
		validate(v, `${where}.${key}`, errors, key);
	}
}

function validateAll(map) {
	const errors = [];
	for (const [id, props] of Object.entries(map)) if (props) validate(props, id, errors);
	return errors;
}

module.exports = {validateAll};

if (require.main === module) {
	const file = process.argv[2];
	const errors = validateAll(JSON.parse(fs.readFileSync(file, 'utf8')));
	console.log(errors.length ? errors.join('\n') : 'ошибок нет');
	process.exit(errors.length ? 1 : 0);
}
