const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');

/**
 * Записи-копии вида `_copy` (Занатар ← Beholder MM с правками) разворачиваются в полные
 * записи: копия базового чудовища + применённые `_templates` и `_mod`. Сырой бестиарий
 * сохраняется в bestiary-raw.json, результат пишется обратно в bestiary.json.
 *
 *   node scripts/book/resolve-copies.js <книга>
 */

function deepClone(value) {
	return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

function profBonus(cr) {
	const level = typeof cr === 'object' ? Number(cr.cr) : Number(cr);
	if (!Number.isFinite(level)) return 2;
	if (level >= 29) return 9;
	if (level >= 25) return 8;
	if (level >= 21) return 7;
	if (level >= 17) return 6;
	if (level >= 13) return 5;
	if (level >= 9) return 4;
	if (level >= 5) return 3;
	return 2;
}

function abilityMod(value) {
	return Math.floor(((value || 10) - 10) / 2);
}

const SKILL_ABILITY = {
	athletics: 'str',
	acrobatics: 'dex',
	'sleight of hand': 'dex',
	stealth: 'dex',
	arcana: 'int',
	history: 'int',
	investigation: 'int',
	nature: 'int',
	religion: 'int',
	'animal handling': 'wis',
	insight: 'wis',
	medicine: 'wis',
	perception: 'wis',
	survival: 'wis',
	deception: 'cha',
	intimidation: 'cha',
	performance: 'cha',
	persuasion: 'cha',
};

function visitStrings(node, fn) {
	if (typeof node === 'string') return fn(node);
	if (Array.isArray(node)) {
		node.forEach((item, i) => (node[i] = visitStrings(item, fn)));
		return node;
	}
	if (node && typeof node === 'object') for (const key of Object.keys(node)) node[key] = visitStrings(node[key], fn);
	return node;
}

function setPath(obj, dotted, value) {
	const parts = dotted.split('.');
	let node = obj;
	for (let i = 0; i < parts.length - 1; i++) {
		if (!node[parts[i]] || typeof node[parts[i]] !== 'object') node[parts[i]] = {};
		node = node[parts[i]];
	}
	node[parts[parts.length - 1]] = value;
}

function itemsArray(items) {
	if (items === undefined || items === null) return [];
	return Array.isArray(items) ? items : [items];
}

function asArray(value) {
	return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function sameEntry(a, b) {
	if (a === b) return true;
	if (a && b && typeof a === 'object' && typeof b === 'object') return a.name === b.name;
	return false;
}

function applyMod(target, key, op, monsterName) {
	const mods = asArray(op);
	for (const mod of mods) {
		switch (mod.mode) {
			case 'replaceTxt': {
				const re = new RegExp(mod.replace, mod.flags || 'g');
				visitStrings(target, (text) => text.replace(re, mod.with));
				break;
			}
			case 'replaceSpells': {
				for (const list of Object.values(mod.spells || {})) {
					for (const pair of list) {
						visitStrings(target, (text) => text.split(pair.replace).join(pair.with));
					}
				}
				break;
			}
			case 'prependArr':
			case 'appendArr': {
				const arr = (target[key] = asArray(target[key]));
				const items = itemsArray(mod.items);
				if (mod.mode === 'prependArr') arr.unshift(...items);
				else arr.push(...items);
				break;
			}
			case 'appendIfNotExistsArr': {
				const arr = (target[key] = asArray(target[key]));
				for (const item of itemsArray(mod.items)) if (!arr.some((entry) => sameEntry(entry, item))) arr.push(item);
				break;
			}
			case 'removeArr': {
				const names = new Set(asArray(mod.names || mod.items || mod.replace));
				target[key] = asArray(target[key]).filter((entry) => !names.has(typeof entry === 'object' ? entry.name : entry));
				break;
			}
			case 'replaceArr': {
				const arr = target[key];
				const items = itemsArray(mod.items);
				const names = asArray(mod.replace).map((r) => (typeof r === 'object' ? r.name : r));
				for (const name of names) {
					const index = arr.findIndex((entry) => (typeof entry === 'object' ? entry.name : entry) === name);
					if (index < 0) {
						console.log(`  replaceArr: в ${monsterName} нет «${name}» (${key})`);
						continue;
					}
					arr.splice(index, 1, ...items.map(deepClone));
				}
				break;
			}
			case 'addSenses': {
				const senses = (target.senses = asArray(target.senses));
				senses.push(`${mod.senses.type} ${mod.senses.range} ft.`);
				break;
			}
			case 'addSkills': {
				const skill = (target.skill = target.skill || {});
				const pb = profBonus(target.cr);
				for (const [name, mult] of Object.entries(mod.skills)) {
					const ability = SKILL_ABILITY[name];
					const bonus = ability ? abilityMod(target[ability]) + pb * mult : pb * mult;
					skill[name] = `+${bonus}`;
				}
				break;
			}
			case 'setProp': {
				setPath(target, mod.prop, deepClone(mod.value));
				break;
			}
			default:
				console.log(`  неизвестный мод ${mod.mode} у ${monsterName} (${key})`);
		}
	}
}

/** модификаторы применяются в книжном порядке: «*» первая, именные секции, «_» последняя */
function applyMods(target, mods, monsterName) {
	if (!mods) return;
	const run = (key, op) => {
		try {
			applyMod(target, key, op, monsterName);
		} catch (error) {
			throw new Error(`${monsterName} [${key}] ${error.message}`);
		}
	};
	// сначала структурные правки («Longsword» → «Dagger»), потом текстовая замена «*»,
	// иначе переименованные свойства не находятся для замены
	for (const key of Object.keys(mods)) if (key !== '*' && key !== '_') run(key, mods[key]);
	if (mods['*']) run('*', mods['*']);
	if (mods._) run('_', mods._);
}

function shortName(name) {
	return String(name).split(' ')[0];
}

function resolveTemplate(template, templates) {
	let apply = template.apply;
	if (template._copy) {
		const base = templates.find((t) => t.name === template._copy.name);
		if (!base) throw new Error(`нет шаблона ${template._copy.name} для ${template.name}`);
		apply = deepClone(resolveTemplate(base, templates).apply || base.apply);
		const copied = {apply};
		applyMods(copied, template._copy._mod, template.name);
		apply = copied.apply;
	}
	return {...template, apply};
}

function main() {
	const book = ensureDirs(loadBook());
	const bestiaryFile = path.join(book.work, 'bestiary.json');
	const rawFile = path.join(book.work, 'bestiary-raw.json');
	if (!fs.existsSync(rawFile)) fs.copyFileSync(bestiaryFile, rawFile);
	const bestiary = JSON.parse(fs.readFileSync(rawFile, 'utf8'));

	// базовые бестиарии: base-mm.json → источник MM
	const index = new Map();
	const addTo = (source, monster) => {
		const code = String(source).toUpperCase();
		if (!index.has(code)) index.set(code, new Map());
		index.get(code).set(monster.name, monster);
	};
	for (const file of fs.readdirSync(book.work)) {
		const match = file.match(/^base-([a-z0-9-]+)[.]json$/i);
		if (!match) continue;
		const source = match[1].toUpperCase();
		const data = JSON.parse(fs.readFileSync(path.join(book.work, file), 'utf8'));
		(data.monster || []).forEach((m) => addTo(source, m));
	}
	bestiary.monster.forEach((m) => !m._copy && addTo(book.id, m));

	const templatesFile = path.join(book.work, '..', 'templates.json');
	const templates = fs.existsSync(templatesFile)
		? JSON.parse(fs.readFileSync(templatesFile, 'utf8')).monsterTemplate || []
		: [];

	const resolvedAll = new Map();
	function resolve(monster) {
		if (resolvedAll.has(monster.name)) return resolvedAll.get(monster.name);
		const copy = monster._copy;
		if (!copy) {
			resolvedAll.set(monster.name, monster);
			return monster;
		}
		const source = String(copy.source).toUpperCase();
		const base = index.get(source) && index.get(source).get(copy.name);
		if (!base) {
			console.log(`нет базы для копии: ${monster.name} ← ${copy.name} (${copy.source})`);
			resolvedAll.set(monster.name, null);
			return null;
		}
		const resolved = deepClone(resolve(base));
		if (!resolved) {
			resolvedAll.set(monster.name, null);
			return null;
		}
		for (const wanted of asArray(copy._templates)) {
			const template = templates.find((t) => t.name === wanted.name);
			if (!template) {
				console.log(`нет шаблона ${wanted.name} для ${monster.name}`);
				continue;
			}
			const real = resolveTemplate(template, templates);
			const apply = real.apply || {};
			for (const key of Object.keys(apply._root || {})) resolved[key] = deepClone(apply._root[key]);
			const name = monster.name;
			for (const [key, op] of Object.entries(apply._mod || {})) {
				const mods = asArray(op).map((m) => {
					const clone = deepClone(m);
					visitStrings(clone, (text) =>
						text
							.split('<$title_short_name$>')
							.join(shortName(name))
							.split('<$short_name$>')
							.join(shortName(name).toLowerCase()),
					);
					return clone;
				});
				applyMod(resolved, key, mods, name);
			}
		}
		applyMods(resolved, copy._mod, monster.name);
		resolved.name = monster.name;
		resolved.source = monster.source;
		if (monster.page !== undefined) resolved.page = monster.page;
		for (const key of Object.keys(copy._preserve || {})) if (monster[key] !== undefined) resolved[key] = monster[key];
		delete resolved._copy;
		resolved._resolved = true;
		// базовая запись копии: «дроу-стрелок» у Солуна — merge подтянет её русские фичи
		resolved._copiedFrom = {name: copy.name, source};
		resolvedAll.set(monster.name, resolved);
		return resolved;
	}

	const out = [];
	for (const monster of bestiary.monster) {
		const resolved = resolve(monster);
		if (resolved) out.push(resolved);
	}
	// переизданные блоки из других книг, набранные в приложении этой (Бафомет и др. в BGDIA)
	for (const extra of book.extraMonsters || []) {
		const baseName = extra.base || extra.name;
		const base =
			index.get(String(extra.source).toUpperCase()) && index.get(String(extra.source).toUpperCase()).get(baseName);
		if (!base) {
			console.log(`нет базового чудовища для переиздания: ${extra.name} (${extra.source})`);
			continue;
		}
		const copy = deepClone(base);
		copy.name = extra.name;
		delete copy.source;
		delete copy.page;
		out.push(copy);
	}

	fs.writeFileSync(bestiaryFile, JSON.stringify({...bestiary, monster: out}, null, '\t'), 'utf8');
	const copies = bestiary.monster.filter((m) => m._copy).length;
	console.log(`разрешено копий: ${copies}, записей в бестиарии: ${out.length}`);
}

if (require.main === module) main();
