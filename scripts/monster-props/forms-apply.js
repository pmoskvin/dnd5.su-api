const fs = require('fs');
const path = require('path');
const {connect} = require('./db');

/**
 * формы перевоплощения: props.shape у черты «Перевоплощение» и props.forms у черт «(только в форме …)».
 * Запуск: node forms-apply.js [--dry] [--sql путь]; пишет в базу из .env и готовит SQL для прода
 */
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const sqlIndex = args.indexOf('--sql');
const sqlPath = sqlIndex >= 0 ? args[sqlIndex + 1] : path.join(__dirname, 'out', 'monster-forms-prod.sql');

const SHAPE_TITLES = ['Перевоплощение', 'Перевёртыш', 'Живительное перевоплощение', 'Текучая форма'];

const form = (key, title, extra) => ({key, title, ...extra});
const HUMANOID = form('humanoid', 'Гуманоид');
const HYBRID = form('hybrid', 'Гибрид');
const BEAST = form('beast', 'Животное');
const BAT = form('bat', 'Летучая мышь');
const MIST = form('mist', 'Облако тумана');

const were = (key, title) => ({forms: [HUMANOID, form(key, title), HYBRID]});
const humanoidOnly = (title) => ({forms: [form('true', title), HUMANOID]});
const yuanTi = {forms: [form('yuanti', 'Юань-ти'), form('snake', 'Змея')]};
const ooze = {forms: [form('true', 'Жижа'), HUMANOID, BEAST]};
const deepDragon = {forms: [form('true', 'Дракон'), HUMANOID, BEAST]};

/** формы по чудовищам: первая — истинная */
const SHAPES = {
	'adult-deep-dragon': deepDragon,
	'ancient-deep-dragon': deepDragon,
	'animal-lord': {forms: [form('true', 'Истинная форма'), form('beast', 'Зверь'), form('human', 'Человек')]},
	aranea: {forms: [form('spider', 'Паук'), HUMANOID, HYBRID]},
	'beast-of-malar': {
		forms: [form('land', 'Земная форма'), form('sea', 'Морская форма'), form('sky', 'Небесная форма')],
		heal: '2d8',
	},
	'biha-babir': {forms: [form('marid', 'Марид'), BEAST, HUMANOID]},
	'death-slaad': humanoidOnly('Слаад'),
	'gray-slaad': humanoidOnly('Слаад'),
	'green-slaad': humanoidOnly('Слаад'),
	doppelganger: humanoidOnly('Истинная форма'),
	firre: {forms: [form('eladrin', 'Эладрин'), form('fire', 'Огненная форма')]},
	imp: {forms: [form('true', 'Бес'), form('rat', 'Крыса'), form('raven', 'Ворон'), form('spider', 'Паук')]},
	jackalwere: {forms: [form('jackal', 'Шакал'), form('human', 'Человек'), HYBRID]},
	mimic: {forms: [form('true', 'Аморфная форма'), form('object', 'Объект')]},
	'night-hag': humanoidOnly('Карга'),
	oni: {forms: [form('true', 'Они'), HUMANOID, form('giant', 'Великан')]},
	quasit: {
		forms: [form('true', 'Квазит'), BAT, form('centipede', 'Многоножка'), form('toad', 'Жаба')],
	},
	'sovereign-ooze-lord': ooze,
	'sovereign-ooze-monarch': ooze,
	'strahd-von-zarovich': {forms: [form('vampire', 'Вампир'), BAT, form('wolf', 'Волк'), MIST]},
	succubus: humanoidOnly('Исчадие'),
	swanmay: {forms: [HUMANOID, form('swan', 'Лебедь')]},
	vampire: {forms: [form('vampire', 'Вампир'), BAT, MIST]},
	werebear: were('bear', 'Медведь'),
	wereboar: were('boar', 'Кабан'),
	wererat: were('rat', 'Крыса'),
	wereraven: were('raven', 'Ворон'),
	weretiger: were('tiger', 'Тигр'),
	werewolf: were('wolf', 'Волк'),
	werewyvern: were('wyvern', 'Виверна'),
	yochlol: {forms: [form('true', 'Йоклол'), HUMANOID, form('spider', 'Паук')]},
	'yuan-ti-abomination': yuanTi,
	'yuan-ti-malison-type-1': yuanTi,
	'yuan-ti-malison-type-2': yuanTi,
	'yuan-ti-malison-type-3': yuanTi,
};

/** слова в «(только в форме …)» — ключ формы */
const VARIANT_WORDS = [
	[/гуманоидн/, 'humanoid'],
	[/гибридн/, 'hybrid'],
	[/юань-ти/, 'yuanti'],
	[/паука/, 'spider'],
	[/эладрина/, 'eladrin'],
	[/огненн/, 'fire'],
	[/объекта/, 'object'],
	[/лебедя/, 'swan'],
	[/вампира/, 'vampire'],
	[/летучей мыши/, 'bat'],
	[/волка/, 'wolf'],
	[/медведя/, 'bear'],
	[/кабана/, 'boar'],
	[/крысы/, 'rat'],
	[/ворона/, 'raven'],
	[/тигра/, 'tiger'],
	[/виверны/, 'wyvern'],
	[/морск/, 'sea'],
	[/земн/, 'land'],
	[/небесн/, 'sky'],
	[/марида/, 'marid'],
];

const costOf = (type) => (type === 'BonusAction' ? 'bonusAction' : 'action');

const quote = (value) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

async function main() {
	const db = await connect();
	const ids = Object.keys(SHAPES);
	const [rows] = await db.query(
		'SELECT id, monsterId, type, title, props FROM monster_trait WHERE monsterId IN (?)',
		[ids],
	);
	const updates = [];
	const problems = [];
	for (const monsterId of ids) {
		const shape = SHAPES[monsterId];
		const keys = new Set(shape.forms.map((one) => one.key));
		const traits = rows.filter((row) => row.monsterId === monsterId);
		const shapeTrait = traits.find((row) => SHAPE_TITLES.includes(row.title));
		if (!shapeTrait) {
			problems.push(`${monsterId}: нет черты перевоплощения`);
			continue;
		}
		const {heal, ...rest} = shape;
		updates.push({
			id: shapeTrait.id,
			props: {
				...(shapeTrait.props || {}),
				shape: {...rest, cost: costOf(shapeTrait.type), ...(heal ? {heal} : {})},
			},
		});
		for (const trait of traits) {
			const variant = trait.props?.variant;
			if (!variant) continue;
			const forms = VARIANT_WORDS.filter(([pattern]) => pattern.test(variant)).map(([, key]) => key);
			const unknown = forms.filter((key) => !keys.has(key));
			if (!forms.length || unknown.length) {
				problems.push(`${monsterId} / ${trait.title}: «${variant}» → ${forms.join(', ') || '—'}`);
				continue;
			}
			updates.push({id: trait.id, props: {...trait.props, forms}});
		}
	}
	if (problems.length) {
		console.log(problems.join('\n'));
		process.exit(1);
	}
	const sql = ['-- формы перевоплощения чудовищ (scripts/monster-props/forms-apply.js)', 'START TRANSACTION;'];
	for (const update of updates) {
		const {shape, forms} = update.props;
		const set = shape
			? `JSON_SET(COALESCE(props, JSON_OBJECT()), '$.shape', CAST(${quote(JSON.stringify(shape))} AS JSON))`
			: `JSON_SET(COALESCE(props, JSON_OBJECT()), '$.forms', CAST(${quote(JSON.stringify(forms))} AS JSON))`;
		sql.push(`UPDATE monster_trait SET props = ${set} WHERE id = ${quote(update.id)};`);
		if (!dry)
			await db.query('UPDATE monster_trait SET props = ? WHERE id = ?', [
				JSON.stringify(update.props),
				update.id,
			]);
	}
	sql.push('COMMIT;', '');
	fs.mkdirSync(path.dirname(sqlPath), {recursive: true});
	fs.writeFileSync(sqlPath, sql.join('\n'));
	await db.end();
	console.log(`${dry ? 'проверено' : 'записано'} ${updates.length} черт; SQL для прода: ${sqlPath}`);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
