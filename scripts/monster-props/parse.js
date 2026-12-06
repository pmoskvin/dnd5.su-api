const fs = require('fs');
const path = require('path');
const {loadData} = require('./db');

const OUT = path.join(__dirname, 'out');

const NUMBERS = {
	одну: 1,
	одной: 1,
	один: 1,
	одним: 1,
	одна: 1,
	одно: 1,
	две: 2,
	два: 2,
	двумя: 2,
	дважды: 2,
	три: 3,
	тремя: 3,
	трижды: 3,
	четыре: 4,
	четырьмя: 4,
	четырежды: 4,
	пять: 5,
	пятью: 5,
	шесть: 6,
	шестью: 6,
	семь: 7,
	восемь: 8,
};
const NUMBER_RE = Object.keys(NUMBERS).join('|');

const ABILITY_GENITIVE = {
	силы: 'Strength',
	ловкости: 'Dexterity',
	выносливости: 'Constitution',
	интеллекта: 'Intelligence',
	мудрости: 'Wisdom',
	харизмы: 'Charisma',
};
const ABILITY_ACCUSATIVE = {
	силу: 'Strength',
	ловкость: 'Dexterity',
	выносливость: 'Constitution',
	интеллект: 'Intelligence',
	мудрость: 'Wisdom',
	харизму: 'Charisma',
};

const DAMAGE_WORDS = [
	[/кислот/i, 'acid'],
	[/огн[её]/i, 'fire'],
	[/холод/i, 'cold'],
	[/молни/i, 'lightning'],
	[/звук/i, 'thunder'],
	[/лучист/i, 'radiant'],
	[/некрот/i, 'necrotic'],
	[/психич/i, 'psychic'],
	[/ядом|урона яд|ядовит/i, 'poison'],
	[/силовым|урона сил/i, 'force'],
	[/колющ/i, 'piercing'],
	[/режущ|рубящ/i, 'slashing'],
	[/дробящ/i, 'bludgeoning'],
];

const CONDITIONS = {
	blinded: 'Blinded',
	charmed: 'Charmed',
	deafened: 'Deafened',
	exhaustion: 'Exhaustion',
	frightened: 'Frightened',
	grapple: 'Grappled',
	grappled: 'Grappled',
	incapacitated: 'Incapacitated',
	invisible: 'Invisible',
	paralyzed: 'Paralyzed',
	petrified: 'Petrified',
	poisoned: 'Poisoned',
	prone: 'Prone',
	restrained: 'Restrained',
	stunned: 'Stunned',
	unconscious: 'Unconscious',
};

const SIZES = [
	[/крошечн/i, 'Tiny'],
	[/маленьк/i, 'Small'],
	[/средн/i, 'Medium'],
	[/крупн/i, 'Large'],
	[/огромн/i, 'Huge'],
	[/громадн|исполинск/i, 'Gargantuan'],
];

const SHAPES = [
	[/конус/i, 'cone'],
	[/лини/i, 'line'],
	[/куб/i, 'cube'],
	[/сфер/i, 'sphere'],
	[/эманаци/i, 'emanation'],
	[/цилиндр/i, 'cylinder'],
];

const plain = (text) =>
	text
		.replace(/\{@(\w+)\s+([^}]*)\}/g, (all, kind, body) => {
			const parts = body.split(',');
			return parts[parts.length - 1].trim();
		})
		.replace(/\[\/?indent\]/g, '')
		.replace(/\*_?|_\*/g, '');

const lower = (text) => text.toLowerCase().replace(/ё/g, 'е');

function sentences(text) {
	const out = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (ch === '{' || ch === '(') depth++;
		else if (ch === '}' || ch === ')') depth = Math.max(0, depth - 1);
		else if (ch === '\n' && depth === 0) {
			out.push(text.slice(start, i).trim());
			start = i + 1;
		} else if (ch === '.' && depth === 0 && /\s/.test(text[i + 1] || ' ')) {
			out.push(text.slice(start, i + 1).trim());
			start = i + 1;
		}
	}
	out.push(text.slice(start).trim());
	return out.filter(Boolean);
}

const DICE_RE = /^\s*\d*d\d+(\s*[+−-]\s*\d+)?(\s*[+−-]\s*\d*d\d+)*\s*$|^\s*\d+\s*$/;

function average(formula) {
	let sum = 0;
	for (const term of formula
		.replace(/[−–]/g, '-')
		.replace(/\s+/g, '')
		.match(/[+-]?[^+-]+/g) || []) {
		const die = term.match(/^([+-]?)(\d*)d(\d+)$/);
		if (die) sum += ((die[1] === '-' ? -1 : 1) * Number(die[2] || 1) * (Number(die[3]) + 1)) / 2;
		else sum += Number(term);
	}
	return Math.floor(sum);
}

function conditionOf(text, subjectIsSelf) {
	const t = lower(plain(text));
	if (/преимуществ/.test(t)) return 'advantage';
	if (/двумя руками/.test(t)) return 'twoHanded';
	if (/окровавлен/.test(t)) return /цел/.test(t) && !subjectIsSelf ? 'targetBloodied' : 'selfBloodied';
	if (/(схвачен|захвачен)\S* (этим|им|ею)/.test(t)) return 'targetGrappledBySelf';
	if (/(схвачен|захвачен)/.test(t) && /цел/.test(t)) return 'targetGrappled';
	if (/пз ниже (своего )?максимума|не все пз/.test(t)) return 'targetBelowMaxHp';
	if (/первом раунде/.test(t)) return 'firstRound';
	if (/в пределах 5 футов/.test(t)) return 'targetWithin5ft';
	if (/распласт|лежит ничком/.test(t)) return 'targetProne';
	const types = [...text.matchAll(/\{@creatureType\s+([\w-]+)/g)].map((m) => m[1]);
	if (types.length) return {creatureTypes: types};
	return {text: plain(text).trim()};
}

function parseDamage(sentence, ctx) {
	const parts = [];
	const re = /\{@damage\s+([a-z]+)\s*,\s*([^,}]+)(?:,\s*([^,}]+))?(?:,[^}]*)?\}/g;
	for (const m of sentence.matchAll(re)) {
		const formula = m[2].trim();
		if (!DICE_RE.test(formula)) continue;
		const shown = (m[3] || '').match(/^(\d+)\s*\(/);
		if (shown && Number(shown[1]) !== average(formula)) {
			ctx.issues.push({
				kind: 'average',
				text: `${m[3].trim()} при формуле ${formula} (должно быть ${average(formula)})`,
			});
		}
		const before = sentence.slice(0, m.index);
		const after = sentence.slice(m.index + m[0].length);
		const part = {type: m[1], formula: formula.replace(/\s+/g, '').replace(/−/g, '-')};
		const lastLink = before.match(/(плюс|и дополнительно|дополнительно|или|и)\s*$/);
		if (lastLink && parts.length) {
			const ifClause = after.match(/^[^.]*?,?\s*если\s+([^.;]+)/);
			if (lastLink[1] === 'или') {
				const previous = parts[parts.length - 1];
				if (ifClause) {
					part.replaces = true;
					part.if = conditionOf(ifClause[1], ctx.selfSubject(ifClause[1]));
				} else if (previous.formula === part.formula) {
					previous.type = [].concat(previous.type, part.type);
					continue;
				} else {
					part.replaces = true;
					part.if = {text: 'на выбор'};
				}
			} else if (/дополнительно/.test(lastLink[1]) && ifClause) {
				part.if = conditionOf(ifClause[1], ctx.selfSubject(ifClause[1]));
			}
		}
		parts.push(part);
	}
	return parts;
}

function parseEnds(after, next, sourceName) {
	const text = lower(plain(`${after} ${next || ''}`)).replace(/\s+/g, ' ');
	const first = lower(plain(after));
	const ends = {};
	const turn = first.match(/до (конца|начала) (своего |его |ее |их )?следующего хода( [^.,;]+)?/);
	if (turn) {
		const edge = turn[1] === 'конца' ? 'End' : 'Start';
		const isSource = !turn[2] && turn[3] && !/цел/.test(turn[3]);
		ends.at = `${isSource ? 'source' : 'target'}Turn${edge}`;
		ends.turns = 1;
	} else if (/до (конца|начала) (своего |вашего )?текущего хода/.test(first)) {
		ends.at = 'targetTurnEnd';
		ends.turns = 0;
	}
	const duration = text.match(/(?:на|в течение|спустя) (\d+|одну|один) (минут|час)/);
	if (duration && !ends.at) {
		ends.duration = {
			amount: NUMBERS[duration[1]] || Number(duration[1]),
			unit: duration[2] === 'час' ? 'hour' : 'minute',
		};
	}
	const repeat = text.match(/повтор\S* (это )?испытани\S* в (конце|начале) каждого (своего|ее|его) хода/);
	if (repeat) ends.repeatSave = {at: repeat[2] === 'конце' ? 'targetTurnEnd' : 'targetTurnStart'};
	if (/((прекращается|заканчивается|оканчивается)[^.]*|пока не )получ\S* (какой-либо )?урон/.test(text)) {
		ends.onDamage = true;
	}
	if (/пока (длится|не закончится) (этот )?захват|пока схвачен|пока цель схвачена/.test(text))
		ends.whileGrappled = true;
	return Object.keys(ends).length ? ends : undefined;
}

function sentenceIf(sentence) {
	const p = plain(sentence);
	const charge = p.match(/переместил\S* (?:как минимум |не менее чем )?на (\d+) фут\S* по прямой/i);
	if (charge) return {movedStraight: Number(charge[1])};
	if (/выпало 20|критическ/i.test(p)) return 'critical';
	return undefined;
}

function maxSizeOf(sentence) {
	const p = plain(sentence);
	const size = p.match(/(\S+) размера или меньше|размером не (?:больше|крупнее) (\S+)/i);
	if (!size) return undefined;
	const word = size[1] || size[2];
	return SIZES.find(([re]) => re.test(word))?.[1];
}

function parseConditions(list, ctx) {
	const found = [];
	for (const [index, sentence] of list.entries()) {
		if (/^Втор\S* провал/i.test(sentence)) continue;
		const lowered = lower(plain(sentence));
		if (/^пока (цель|она|он|существо)\s/.test(lowered) && !/захват/.test(lowered)) {
			const noHealing = /не может восстанавливать пз/.test(lowered);
			for (const m of sentence.matchAll(/\{@condition\s+([a-z-]+)[^}]*\}/g)) {
				const prior = found.find((c) => c.condition === CONDITIONS[m[1]]);
				if (prior && noHealing) prior.noHealing = true;
			}
			continue;
		}
		for (const m of sentence.matchAll(/\{@condition\s+([a-z-]+)[^}]*\}/g)) {
			const condition = CONDITIONS[m[1]];
			if (!condition) continue;
			if (found.some((c) => c.condition === condition)) continue;
			const after = sentence.slice(m.index);
			const item = {condition};
			if (condition === 'Exhaustion') {
				const levels = sentence.match(new RegExp(`(\\d+|${NUMBER_RE}) степен`, 'i'));
				item.levels = levels ? NUMBERS[levels[1]] || Number(levels[1]) : 1;
			}
			const escape = after.match(/СЛ (?:побега|освобождения|высвобождения) (\d+)/);
			if (condition === 'Grappled') {
				if (escape) item.grapple = {escapeDc: Number(escape[1])};
			} else if (condition !== 'Prone') {
				const ends = parseEnds(after, list[index + 1]);
				if (ends) item.ends = ends;
			}
			const maxSize = maxSizeOf(sentence);
			if (maxSize) item.maxSize = maxSize;
			const extra = sentenceIf(sentence);
			if (extra) item.if = extra;
			if (/^пока (длится|не закончится) (этот )?захват|пока схвачен/.test(lowered)) {
				item.ends = {...item.ends, whileGrappled: true};
			}
			found.push(item);
		}
	}
	return found;
}

const WORD = (list) => new RegExp(`(?<=^|[\\s,.;:])(${list})(?=$|[\\s,.;:])`, 'g');

const ROLL_WORDS = [
	[/концентрац/, 'concentration'],
	[/брос\S* атаки|атак/, 'attack'],
	[/испытани/, 'save'],
	[/проверк/, 'check'],
	[/инициатив/, 'initiative'],
];

function rollsIn(text) {
	if (/тест\S* d20/.test(text)) return ['attack', 'save', 'check'];
	const rolls = [];
	for (const [re, roll] of ROLL_WORDS) {
		if (!re.test(text)) continue;
		if (roll === 'save' && rolls.includes('concentration')) continue;
		if (!rolls.includes(roll)) rolls.push(roll);
	}
	return rolls;
}

const SUBJECT = '(?:скорост\\S* (?:цели|существа|ее|его|этого существа)|(?:ее|его) скорост\\S*|скорост\\S*)';

const EFFECT_PATTERNS = [
	{
		re: new RegExp(`${SUBJECT} (?:уменьшается|снижается|становится равной) (?:вдвое|до 0|на \\d+ фут\\S*|0)`, 'g'),
		build: (m) => {
			if (/вдвое/.test(m)) return {kind: 'speed', multiply: 0.5};
			const feet = m.match(/на (\d+) фут/);
			if (feet) return {kind: 'speed', add: -Number(feet[1])};
			return {kind: 'speed', set: 0};
		},
	},
	{re: /не может (?:совершать|выполнять|использовать) ответн\S* действи\S*/g, build: () => ({kind: 'noReactions'})},
	{re: /не может восстанавливать пз/g, build: () => ({kind: 'noHealing'})},
	{
		re: /(?:штраф\S* |получает )?[−-](\d+) к (?:своему )?кб/g,
		build: (m) => ({kind: 'ac', add: -Number(m.match(/(\d+)/)[1])}),
	},
	{
		re: /(?:у (?:цели|нее|него|существа) |получает )?(помех\S*|преимуществ\S*) (?:к|на) (?:следующ\S* )?(?:брос\S* атаки|испытани\S*(?: для сохранения концентрации| концентрации)?|проверк\S*(?: характеристик\S*)?|тест\S* d20)(?:(?:,| и| или) (?:брос\S* атаки|испытани\S*|проверк\S*(?: характеристик\S*)?))*(?:,? связанн\S* с (\S+))?/g,
		build: (m) => {
			const effect = {
				kind: 'rollMode',
				mode: /помех/.test(m) ? 'disadvantage' : 'advantage',
				rolls: rollsIn(m),
			};
			const ability = m.match(/связанн\S* с (\S+)/);
			if (ability) {
				const found = ABILITY_STEMS.find(([re]) => re.test(ability[1]));
				if (found) effect.ability = found[1];
			}
			if (/следующ/.test(m)) effect.once = true;
			return effect;
		},
	},
	{
		re: /бросает (\d*d\d+),? когда (?:совершает|проходит) [^.]*?вычитает (?:результат|выпавшее число) из [^.,]*/g,
		build: (m) => ({kind: 'rollPenalty', die: m.match(/(\d*d\d+)/)[1], rolls: rollsIn(m.split('когда')[1])}),
	},
	{
		re: /(?:может (?:в свой ход )?(?:выполнить|совершить) )?либо (?:действие|действием), либо бонусн\S* действи\S*,? но не (?:оба|то и другое)/g,
		build: () => ({kind: 'actionLimit'}),
	},
];

function parseEffects(list) {
	const effects = [];
	for (const [index, sentence] of list.entries()) {
		const p = lower(plain(sentence));
		if (/^пока (цель|она|он|существо) [^.]*(отравлен|захвачен|схвачен)/.test(p)) continue;
		for (const {re, build} of EFFECT_PATTERNS) {
			re.lastIndex = 0;
			for (const m of p.matchAll(re)) {
				const effect = build(m[0]);
				const ends = parseEnds(p.slice(m.index), list[index + 1] && lower(plain(list[index + 1])));
				const before = parseEnds(p.slice(0, m.index).replace(/^.*?(до (конца|начала) [^,]*хода)/, '$1'));
				const timing = ends || (/^до (конца|начала)/.test(p) ? before : undefined);
				if (timing) effect.ends = timing;
				effects.push(effect);
			}
		}
	}
	return effects;
}

function isExplained(sentence) {
	if (/повтор\S* (это )?испытани/i.test(sentence) && !/\{@damage/.test(sentence)) return true;
	if (/^(Попадание или промах:\s*)?[^.]*возвращается в руку/i.test(plain(sentence))) return true;
	if (
		/^\S+(\s\S+)? не может (выполнить|использовать) это действие снова до начала своего следующего хода\.?$/i.test(
			plain(sentence).trim(),
		)
	) {
		return true;
	}
	if (/\{@(spell|monster|item)|\{@action (?!reaction|bonus-action|action\b)/.test(sentence)) return false;
	if (/^(этот эффект длится|эффект длится)/i.test(plain(sentence)) && parseEnds(plain(sentence))) return true;
	if (/^Спустя \d+ минут\S* (она|он|цель|существо) автоматически проходит испытание/i.test(plain(sentence)))
		return true;
	const rest = plain(
		sentence
			.replace(/\{@damage[^}]*\}/g, ' ')
			.replace(/\{@condition[^}]*\}(\s*\((СЛ|сл)[^)]*\))?/g, ' ')
			.replace(/\{@rule (advantage|bloodied|hp)[^}]*\}/g, ' ')
			.replace(/\{@(creatureType|size)[^}]*\}/g, ' крупного '),
	);
	let base = lower(rest).replace(/\s+/g, ' ');
	for (const {re} of EFFECT_PATTERNS) base = base.replace(re, ' ');
	const cleaned = base
		.replace(/^\s*\d+\s+(\S+\s+)?урона(\s+\S+)?/, ' ')
		.replace(/если (эта атака|этот урон|урон) (снижает|уменьшает|опускает) пз (цели|существа) до 0/g, ' ')
		.replace(/\(\d+\s*\(?\d*d?\d*[^)]*\)?\)/g, ' ')
		.replace(/до (конца|начала) (своего |его |ее |их )?(следующего|текущего) хода( [^.,;]+)?/g, ' ')
		.replace(/(на|в течение) (\d+|одну|один) (минут\S*|час\S*)/g, ' ')
		.replace(/(прекращается|заканчивается|оканчивается)[^.]*урон\S*/g, ' ')
		.replace(/если (есть|у \S+ есть|у \S+ было) преимуществ\S* (к|на) (этому |этот )?брос\S*( атаки)?/g, ' ')
		.replace(/если [^.,]*окровавлен\S*/g, ' ')
		.replace(/если (оно |он )?используется двумя руками/g, ' ')
		.replace(/если у \S+ (есть )?преимуществ\S* (к|на) брос\S*( атаки)?/g, ' ')
		.replace(
			/если (цель|она|он|существо)?\s*(—|-)?\s*(существо\s*)?(\S+ размера или меньше|размером не (больше|крупнее) \S+)/g,
			' ',
		)
		.replace(/если (цель|она|он)\s*(—|-)?\s*(существо)?/g, ' ')
		.replace(
			/(и )?\S+ переместил\S* (как минимум |не менее чем )?на \d+ фут\S* по прямой к (ней|нему|цели) (сразу )?(перед|до) (попаданием|атакой)/g,
			' ',
		)
		.replace(/(одн\S+|дв\S+) из (двух|трех|четырех|пяти|шести|\d+) \S+|обеими \S+|одной из \S+/g, ' ')
		.replace(/пока длится( захват)?/g, ' ')
		.replace(
			/\S+ (отталкивает|толкает|отбрасывает|притягивает|подтягивает) (ее|его|цель)( от себя| к себе)? на расстояние (до|вплоть до) \d+ фут\S*( по прямой)?( от себя| к себе)?/g,
			' ',
		)
		.replace(
			/(оттолкнута|отброшена|притянута) на (расстояние )?(до )?\d+ фут\S*( по прямой)?( от \S+| к \S+)?/g,
			' ',
		)
		.replace(
			/(отталкива|отбрасыва|притягива)\S* (от \S+ |к \S+ )?на (расстояние )?(до |вплоть до )?\d+ фут\S*( по прямой)?( от \S+| к \S+)?/g,
			' ',
		)
		.replace(
			WORD(
				'попадание|провал|и|у|плюс|дополнительно|или|цель|она|он|оно|они|существо|становится|получает|также|а|при этом|в состоянии|в|сбита с ног|сбит с ног|ковром|урона|ей|ее|его|ему|затем|тоже',
			),
			' ',
		)
		.replace(/[.,:;—–()-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return cleaned === '';
}

const OLD_RIDER =
	/(?:Если цель[^,]*,\s*)?(?:она|оно|он|цель|существо) должн\S* (?:пройти|преуспеть в) испытани\S* (\S+) со СЛ (\d+)(?: против [^,]+)?,\s*(?:иначе|при провале|в случае провала)\s*([^]*)$/i;
const NEW_RIDER =
	/(?:Если цель[^.]*,\s*)?(?:она|оно|он|цель|существо|каждое существо)[^.]*подвергается воздействию следующего эффекта\.\s*/i;

const DROPS_TO_ZERO =
	/^(?:Если|Когда) (?:эта атака|этот урон|урон|атака) (?:снижает|уменьшает|опускает) ПЗ (?:цели|существа) до 0,?\s*/i;

function parseOutcome(text, ctx) {
	let list = sentences(text);
	const outcome = {};
	const dropIndex = list.findIndex((s) => DROPS_TO_ZERO.test(plain(s)));
	if (dropIndex >= 0) {
		const head = list[dropIndex].match(/до 0,?\s*/);
		const rest = [list[dropIndex].slice(head.index + head[0].length), ...list.slice(dropIndex + 1)].join(' ');
		const then = parseOutcome(rest, ctx);
		outcome.then = [{if: 'targetDropsTo0', ...then}];
		list = list.slice(0, dropIndex);
	}
	const riderIndex = list.findIndex((s) => NEW_RIDER.test(s));
	if (riderIndex >= 0) {
		const riderText = list.slice(riderIndex + 1).join(' ');
		const save = parseSave(riderText, ctx);
		if (save) {
			const lowered = lower(plain(list[riderIndex]));
			if (!/^если цель\s*(—|-)?\s*существо,|^(она|оно|он|цель)\s/.test(lowered))
				save.ifText = plain(list[riderIndex]).trim();
			outcome.save = save;
			list = list.slice(0, riderIndex);
		}
	}
	const oldIndex = list.findIndex((s) => OLD_RIDER.test(plain(s)));
	if (oldIndex >= 0) {
		const m = plain(list[oldIndex]).match(OLD_RIDER);
		const ability = ABILITY_GENITIVE[lower(m[1])];
		if (ability) {
			const failText = list[oldIndex]
				.slice(list[oldIndex].search(/(иначе|при провале|в случае провала)/i))
				.replace(/^(иначе|при провале|в случае провала)\s*/i, '');
			const tail = [failText, ...list.slice(oldIndex + 1)].join(' ');
			const [failPart, successPart] = tail.split(/[,.]\s*(?:а\s+)?(?:при успехе|в случае успеха)\s*/i);
			outcome.save = {ability, dc: Number(m[2]), targets: 1, fail: parseOutcome(failPart, ctx)};
			if (successPart) {
				const half = /половин/i.test(successPart);
				outcome.save.success = half ? {half: true} : parseOutcome(successPart, ctx);
			}
			list = list.slice(0, oldIndex);
		}
	}
	const damage = list.length ? parseDamage(list[0], ctx) : [];
	const fixed = !damage.length && list.length && plain(list[0]).match(/^\s*(\d+)\s+(\S+\s+)?урона(\s+\S+)?/i);
	if (fixed) {
		const types = damageTypesIn(plain(list[0]).split(/[.,]/)[0]);
		damage.push({type: types[0] || 'bludgeoning', formula: Number(fixed[1])});
	}
	if (damage.length) outcome.damage = damage;
	const conditions = parseConditions(list, ctx);
	if (conditions.length) outcome.conditions = conditions;
	const effects = parseEffects(list);
	const lasting = list.find((s) => /^(Этот эффект|Эффект) длится/i.test(plain(s)));
	const lastingEnds = lasting && parseEnds(plain(lasting));
	if (lastingEnds) for (const effect of effects) if (!effect.ends) effect.ends = lastingEnds;
	const automatic = list.find((s) =>
		/^Спустя \d+ минут\S* (она|он|цель|существо) автоматически проходит испытание/i.test(plain(s)),
	);
	if (automatic) {
		const duration = parseEnds(plain(automatic));
		for (const item of [...effects, ...conditions]) item.ends = {...item.ends, ...duration};
	}
	if (effects.length) outcome.effects = effects;
	const joined = plain(list.join(' '));
	const push = joined.match(/(?:толкает|отталкива\S*|отбрасыва\S*|оттолкнута?|толкнута?|отброшена?)[^.]*?(\d+) фут/i);
	if (push) outcome.push = Number(push[1]);
	const pull = joined.match(/(?:подтягивает|притягивает|притянута?)[^.]*?(\d+) фут/i);
	if (pull) outcome.pull = Number(pull[1]);
	if (
		/восстанавливает (количество )?ПЗ,? (равное|в размере)[^.]*(нанесенн|нанесённ)|восстанавливает такое же количество ПЗ/i.test(
			joined,
		)
	) {
		outcome.drain = {heal: true};
	}
	if (
		/максимум\S* ПЗ[^.]*(уменьша|снижа)\S*[^.]*(на величину|на количество|на число|равн)[^.]*(урон)/i.test(joined)
	) {
		outcome.drain = {...outcome.drain, maxHpReduce: true};
	}
	const leftover = list.filter((sentence) => {
		if (isExplained(sentence)) return false;
		const lowered = lower(plain(sentence));
		if (/^пока (цель|она|он|существо)\s[^.]*не может восстанавливать пз/.test(lowered)) return false;
		const drainOnly =
			/^(если цель — существо, )?(ее )?максимум пз( цели)? (снижается|уменьшается) на (число|величину|количество), равн\S+ (полученному|нанесенному)[^.,]*урону(, а \S+ восстанавливает такое же количество пз)?\.?$/;
		if (drainOnly.test(lowered)) return false;
		if (/^(успех|провал):\s*(только\s+)?половина урона\.?$/.test(lowered)) return false;
		return true;
	});
	if (leftover.length) outcome.manual = plain(leftover.join(' ')).trim();
	return outcome;
}

function parseTargets(text) {
	const result = {};
	const t = plain(text);
	const lowerText = lower(t);
	for (const [re, shape] of SHAPES) {
		if (!re.test(t)) continue;
		const area = {shape};
		const sized = t.match(/(\d+)-футов\S*\s+(Конус|Лини|Куб|Сфер|Эманаци|Цилиндр)/i);
		const radius = t.match(/радиусом (\d+) фут/i);
		const width = t.match(/шириной (\d+) фут/i);
		area.size = Number((sized && sized[1]) || (radius && radius[1]) || 0) || undefined;
		if (width) area.width = Number(width[1]);
		result.area = area;
		break;
	}
	if (/(каждое|любое|каждый|все) (существ|враг|цел|существа)/.test(lowerText)) result.targets = 'each';
	else {
		const count = lowerText.match(new RegExp(`(?:до )?(${NUMBER_RE}|\\d+) (?:цел|существ|враг)`));
		if (count) result.targets = NUMBERS[count[1]] || Number(count[1]);
		else if (/(одна цель|одно существо|вызвавшее ответ существо|цель)/.test(lowerText)) result.targets = 1;
	}
	const types = [...text.matchAll(/кроме[^.]*?\{@creatureType\s+([\w-]+)/g)].map((m) => m[1]);
	if (types.length) result.exclude = {creatureTypes: types};
	if (/кроме (самого )?себя|кроме (него|нее|неё) самого/.test(lowerText))
		result.exclude = {...result.exclude, self: true};
	if (/враг/.test(lowerText)) result.exclude = {...result.exclude, allies: true};
	const maxSize = maxSizeOf(text);
	if (maxSize) result.maxSize = maxSize;
	const range = lowerText.match(/в пределах (\d+) фут/);
	if (range && !result.area) result.range = Number(range[1]);
	if (/(которое|которого|кого) \S+ видит/.test(lowerText)) result.sight = true;
	if (/(захваченн|схваченн)\S* \S+ существ|существо, (захваченное|схваченное)/.test(lowerText))
		result.requires = 'targetGrappledBySelf';
	else if (/обворож\S* \S+ существ/.test(lowerText)) result.requires = {text: plain(text).trim()};
	return result;
}

const SAVE_HEAD = /(?:^|Ответ\s*[—–-]\s*|[.:]\s+)[Ии]спытание\s+(\S+?):\s*СЛ\s*(\d+)(?:\s*\([^)]*\))?\s*[,.]\s*/;

function parseSave(text, ctx) {
	const head = text.match(SAVE_HEAD);
	if (!head) return undefined;
	const ability = ABILITY_GENITIVE[lower(head[1])];
	if (!ability) return undefined;
	const rest = text.slice(head.index + head[0].length);
	const labels = /(Провал или успех|Первый провал|Второй провал|Последующие провалы|Провал|Успех):\s*/g;
	const marks = [...rest.matchAll(labels)];
	const targetsText = marks.length ? rest.slice(0, marks[0].index) : rest;
	const save = {ability, dc: Number(head[2]), ...parseTargets(targetsText), fail: {}};
	for (const [i, m] of marks.entries()) {
		const body = rest.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined).trim();
		if (m[1] === 'Провал' || m[1] === 'Первый провал') save.fail = parseOutcome(body, ctx);
		else if (m[1] === 'Второй провал' || m[1] === 'Последующие провалы') save.secondFail = parseOutcome(body, ctx);
		else if (m[1] === 'Провал или успех') save.always = parseOutcome(body, ctx);
		else {
			const half = /^(только\s+)?половина (этого )?урона/i.test(body);
			const outcome = half
				? parseOutcome(body.replace(/^(только\s+)?половина (этого )?урона[^.]*\.?\s*/i, ''), ctx)
				: parseOutcome(body, ctx);
			save.success = {...outcome, ...(half ? {half: true} : null)};
			if (/^(урона нет|никакого эффекта|эффекта нет)/i.test(body)) delete save.success.manual;
		}
	}
	const leftTargets = lower(plain(targetsText))
		.replace(/(каждое|любое|каждый|все|одно|одна|вызвавшее ответ)\s+(существо|существа|враг|цель)\S*/g, ' ')
		.replace(/(в|на|внутри)\s+(пределах\s+)?\d+-футов\S*\s+\S+(\s+шириной\s+\d+\s+фут\S*)?/g, ' ')
		.replace(/\S+\s+радиусом\s+\d+\s+фут\S*(\s+и\s+высотой\s+\d+\s+фут\S*)?/g, ' ')
		.replace(/(исходящ\S*|с центром)\s+(от|на|в)\s+\S+(\s+\S+)?/g, ' ')
		.replace(/(кроме|которое|который|которая|которых)[^,.]*/g, ' ')
		.replace(/размером не (больше|крупнее) \S+|\S+ размера или меньше/g, ' ')
		.replace(/(захваченн|схваченн)\S*( \S+)?/g, ' ')
		.replace(/в пределах \d+ фут\S*( от \S+)?/g, ' ')
		.replace(/[.,:;—–()-]/g, ' ')
		.trim();
	if (leftTargets && leftTargets.split(/\s+/).length > 3) ctx.targetNotes.push(plain(targetsText).trim());
	return save;
}

const ATTACK_HEAD =
	/^((?:Бросок\s+(?:дистанционной\s+)?атаки(?:\s+в\s+ближнем\s+бою)?(?:\s+или\s+дистанционной(?:\s+атаки)?)?)|(?:(?:Дистанционная\s+)?[Аа]така\s+(?:оружием|заклинанием),?(?:\s+в\s+ближнем\s+бою)?(?:\s+или\s+дистанционная)?)):\s*\{@dice\s*1d20\s*([+−-])\s*(\d+)[^}]*\}/;

function parseAttack(raw, ctx) {
	const text = raw.replace(/\{@rule [^,}]+,\s*([^}]+)\}/g, '$1');
	const head = text.match(ATTACK_HEAD);
	if (!head) return undefined;
	const kindText = lower(head[1]);
	const melee = /ближн/.test(kindText);
	const ranged = /дистанц/.test(kindText);
	const attack = {
		kind: melee && ranged ? 'meleeOrRanged' : ranged ? 'ranged' : 'melee',
		bonus: (head[2] === '+' ? 1 : -1) * Number(head[3]),
	};
	const [beforeHit, ...hitParts] = text.split(/Попадание:\s*/);
	const reach = beforeHit.match(/(?:зона досягаемости|досягаемость)\s+(\d+)\s*фут/);
	if (reach) attack.reach = Number(reach[1]);
	const range = beforeHit.match(/дистанция\s+(\d+)(?:\/(\d+))?\s*фут/);
	if (range) attack.range = {normal: Number(range[1]), ...(range[2] ? {long: Number(range[2])} : null)};
	const headerText = beforeHit.slice(head[0].length);
	const advantage = headerText.match(/\(с\s+(преимуществом|помехой)\S*,?\s*(?:если\s+)?([^)]*)\)/i);
	if (advantage) {
		const key = /преим/i.test(advantage[1]) ? 'advantageIf' : 'disadvantageIf';
		attack[key] = conditionOf(advantage[2] || '', false);
	}
	const requires = plain(headerText).match(/,\s*(одн\S+ (?!цель|существо)[^.]+|одно согласное[^.]+)\.?$/i);
	if (requires) attack.targetRequires = requires[1].trim();
	const header = lower(plain(headerText.replace(/\([^)]*\)/, ' ')))
		.replace(/к броску/g, ' ')
		.replace(/(зона досягаемости|досягаемость)\s+\d+\s*фут\S*/g, ' ')
		.replace(/дистанция\s+\d+(\/\d+)?\s*фут\S*/g, ' ')
		.replace(/одна (цель|существо)|одно существо|или/g, ' ')
		.replace(/[.,:;—–()-]/g, ' ')
		.trim();
	if (header && !attack.targetRequires) ctx.attackNotes.push(plain(headerText).trim());
	const hitText = hitParts.join('Попадание: ');
	const [hit, miss] = hitText.split(/\s*Промах:\s*/);
	attack.hit = parseOutcome(hit || '', ctx);
	if (miss) attack.miss = /^половина урона/i.test(miss) ? {manual: 'половина урона'} : parseOutcome(miss, ctx);
	return attack;
}

const stem = (word) => {
	const w = lower(word).replace(/[^а-яa-z]/g, '');
	if (w.length <= 4) return w.slice(0, 2);
	return w.slice(0, Math.max(3, w.length - 3));
};

const shortTitle = (title) => title.replace(/\s*\([^)]*\)\s*$/, '').trim();

const STOP_WORDS = /^(и|в|во|на|с|со|из|от|для|по|к|атак\S*|атаку|удар\S*)$/;

const titleWords = (text) =>
	lower(plain(text))
		.split(/[^а-яa-z]+/)
		.filter((w) => w && !STOP_WORDS.test(w));

function findTraits(fragment, siblings) {
	const words = titleWords(fragment);
	const found = [];
	const candidates = siblings
		.map((t) => ({t, stems: titleWords(shortTitle(t.title)).map(stem)}))
		.filter((c) => c.stems.length)
		.sort((a, b) => b.stems.length - a.stems.length);
	for (let i = 0; i < words.length; i++) {
		for (const {t, stems} of candidates) {
			if (stems.every((s, k) => words[i + k] && words[i + k].startsWith(s))) {
				if (!found.includes(t.id)) found.push(t.id);
				i += stems.length - 1;
				break;
			}
		}
	}
	if (found.length) return found;
	const partial = candidates.filter(({stems}) =>
		stems.some((s) => s.length >= 3 && words.some((w) => w.startsWith(s))),
	);
	return partial.length === 1 ? [partial[0].t.id] : [];
}

function genericAttacks(fragment, siblings, ctx) {
	const f = lower(plain(fragment));
	if (!/^(атак\S*\s+)?(оружием|ближнего боя|в ближнем бою|дальнего боя|дистанционн\S*)/.test(f.trim()) && f.trim())
		return [];
	const melee = /ближн/.test(f);
	const ranged = /дальн|дистанц/.test(f);
	return siblings
		.filter((t) => ctx.attackKinds.has(t.id))
		.filter((t) => {
			const kind = ctx.attackKinds.get(t.id);
			if (melee) return kind !== 'ranged';
			if (ranged) return kind !== 'melee';
			return true;
		})
		.map((t) => t.id);
}

const COUNT_FORMULAS = [
	[/количество атак[^,]*,? равное половине круга (этого )?заклинания \(округл\S* в меньшую/i, 'floor({slotLevel}/2)'],
	[/количество атак[^,]*,? равное половине Бонуса умения[^(]*\(округл\S* в большую/i, 'ceil({proficiency}/2)'],
	[/столько атак[^,]*,? сколько у не\S* голов/i, '{heads}'],
];

function parseMultiattack(trait, siblings, ctx) {
	const text = trait.description;
	const candidates = siblings.filter((t) => t.id !== trait.id && !/^Мультиатака/.test(t.title));
	const spellTrait = candidates.find((t) => t.actionType === 'Spellcasting' || /^Заклинания/.test(t.title));
	const multi = {attacks: []};
	const notes = [];
	const addUses = (fragment) => {
		const cleaned = fragment.replace(/,?\s*если [^.]*$/, '');
		const traits = findTraits(cleaned, candidates);
		if (traits.length) (multi.uses = multi.uses || []).push({traits});
		else notes.push(`не найдено: «${fragment}»`);
	};
	const resolve = (fragment, kindWord) => {
		let traits = findTraits(fragment, candidates);
		if (!traits.length && kindWord) traits = findTraits(`${fragment} ${kindWord}`, candidates);
		if (!traits.length) traits = genericAttacks(fragment, candidates, ctx);
		return traits;
	};
	for (const sentence of sentences(text)) {
		const p = plain(sentence);
		const pl = lower(p);
		const formula = COUNT_FORMULAS.find(([re]) => re.test(p));
		if (formula) {
			const after = pl.split(/количество атак|столько атак/)[1] || '';
			const named = after.split(/,/)[0];
			let traits = findTraits(named, candidates);
			if (!traits.length) traits = genericAttacks('', candidates, ctx);
			multi.attacks.push({traits, count: formula[1]});
			const uses = pl.match(/\s+и\s+использует\s+(.*)$/);
			if (uses) addUses(uses[1]);
			continue;
		}
		const replaceInstead =
			pl.match(/(?:может )?(использовать|сотворить)\s+(.*?)\s+вместо\s+(одной|любой)\s+(?:из этих\s+)?атак/) ||
			pl.match(
				/вместо\s+(одной|любой)\s+(?:из этих\s+)?атак\S*\s+\S+\s+может\s+(сотворить|использовать)\s+(.*)$/,
			);
		if (/замен/.test(pl) || replaceInstead) {
			const count = pl.match(
				new RegExp(`(?:замен\\S*|вместо)\\s+(?:до\\s+)?(${NUMBER_RE}|любую|любые|каждую|любой)`),
			);
			const replace = {count: count && NUMBERS[count[1]] ? NUMBERS[count[1]] : count ? 'any' : 1, with: []};
			const tail = /замен/.test(pl) ? sentence.split(/замен\S*/)[1] || '' : sentence;
			for (const m of tail.matchAll(/\{@spell\s+([\w-]+)[^}]*\}(\s*\((\d+)-[йг]о?\s*круг)?/g)) {
				replace.with.push({spell: m[1], ...(m[3] ? {level: Number(m[3])} : null)});
			}
			const tailPlain = tail.replace(/\{@spell[^}]*\}/g, ' ').replace(/вместо[^.,]*/i, ' ');
			for (const part of lower(plain(tailPlain)).split(/\s+или\s+|\(\S\)/)) {
				for (const id of findTraits(part, candidates)) {
					if (replace.with.some((w) => w.spell) && id === spellTrait?.id) continue;
					if (!replace.with.some((w) => w.trait === id)) replace.with.push({trait: id});
				}
			}
			if (!replace.with.length && /заклинани|фокус/.test(pl) && spellTrait)
				replace.with.push({trait: spellTrait.id});
			if (!replace.with.length) notes.push(`замена не найдена: «${p}»`);
			multi.replace = replace;
			continue;
		}
		if (/совершае?т|совершают|атакует/.test(pl)) {
			const usesBefore = pl.match(/использует\s+(.*?)\s+и\s+(совершает|атакует)/);
			if (usesBefore) addUses(usesBefore[1]);
			let body = pl.replace(new RegExp(`(${NUMBER_RE})\\s+атакует`), 'атакует $1');
			body = (body.match(/(?:совершает|совершают|атакует)\s*(.*)$/) || [])[1] || '';
			const totalOnly = body.match(new RegExp(`^(${NUMBER_RE})(?:\\s+атак\\S*)?\\s*:\\s*(.*)$`));
			let total;
			if (totalOnly) {
				total = NUMBERS[totalOnly[1]];
				body = totalOnly[2];
			}
			const alt = body.match(new RegExp(`\\s+или\\s+(${NUMBER_RE})\\s+атак\\S*[^,]*,\\s*если\\s+([^.]+)`));
			if (alt) {
				multi.alternative = {count: NUMBERS[alt[1]], if: {text: alt[2].replace(/\.$/, '').trim()}};
				body = body.slice(0, alt.index);
			}
			const usesPart = body.match(/[,\s]+(?:и|а также)\s+(?:затем\s+)?(?:может\s+)?использует\s+(.*)$/);
			if (usesPart) {
				addUses(usesPart[1]);
				body = body.slice(0, usesPart.index);
			}
			if (total && !new RegExp(`^(${NUMBER_RE})\\s`).test(body)) {
				const traits = [];
				for (const part of body.split(/,|\s+или\s+/))
					for (const id of resolve(part)) if (!traits.includes(id)) traits.push(id);
				multi.attacks.push({traits, count: total});
				if (!traits.length) notes.push(`атаки не найдены: «${p}»`);
				continue;
			}
			const chunks = [
				...body.matchAll(
					new RegExp(
						`(${NUMBER_RE})\\s+((?:атак|удар)\\S*)?\\s*(.*?)(?=(?:,|\\s+и|\\s+а также)\\s+(?:${NUMBER_RE})\\s|$)`,
						'g',
					),
				),
			];
			for (const chunk of chunks) {
				const fragment = chunk[3].replace(/[.,]\s*$/, '').replace(/в любой комбинации/, '');
				const traits = resolve(fragment, chunk[2]);
				if (!traits.length) notes.push(`атаки не найдены: «${chunk[0]}»`);
				multi.attacks.push({traits, count: NUMBERS[chunk[1]]});
			}
			if (!chunks.length) notes.push(`не разобрано: «${p}»`);
		} else if (/использует|может использовать/.test(pl)) {
			addUses(pl.split(/использует|может использовать/)[1]);
		} else {
			notes.push(`не разобрано: «${p}»`);
		}
	}
	return {multi, notes};
}

const ABILITY_STEMS = [
	[/^харизм/, 'Charisma'],
	[/^мудрост/, 'Wisdom'],
	[/^интеллект/, 'Intelligence'],
	[/^сил(а|ы|у|ой)?$/, 'Strength'],
	[/^ловкост/, 'Dexterity'],
	[/^выносливост/, 'Constitution'],
];

function parseSpellcasting(text) {
	const p = plain(text);
	const near =
		p.match(/(?:использует|используя|использующих|характеристика\s*[—–-])\s+(\S+?)[\s,(]/i) ||
		p.match(/характеристика[^.]*?[—–-]\s+(\S+?)[\s,(]/i);
	const word = near && lower(near[1]);
	const ability = word && ABILITY_STEMS.find(([re]) => re.test(word))?.[1];
	if (!ability) return undefined;
	const result = {ability};
	const dc = p.match(/СЛ испытани\S* против (?:этих )?заклинани\S*\s*(\d+)/i);
	if (dc) result.dc = Number(dc[1]);
	const bonus = p.match(/([+−-]\d+) к брос\S* атаки заклинани/i);
	if (bonus) result.attackBonus = Number(bonus[1].replace('−', '-'));
	const level = p.match(/заклинатель (\d+)-го уровня/i);
	if (level) result.casterLevel = Number(level[1]);
	if (/не требу\S* (никаких )?компонент/i.test(p))
		Object.assign(result, {noMaterial: true, noSomatic: true, noVerbal: true});
	if (/Материальные компоненты|реагент/i.test(p)) result.noMaterial = true;
	if (/Соматические/i.test(p)) result.noSomatic = true;
	return result;
}

function parseCast(text) {
	if (!/сотворя|сотворить|сотворение/i.test(text)) return undefined;
	const list = [];
	for (const m of text.matchAll(/\{@spell\s+([\w-]+)[^}]*\}(\s*\((\d+)-[йг]о?\s*круг)?/g)) {
		list.push({spell: m[1], ...(m[3] ? {level: Number(m[3])} : null)});
	}
	return list.length ? list : undefined;
}

function damageTypesIn(text) {
	const result = [];
	for (const [re, type] of DAMAGE_WORDS) if (re.test(text) && !result.includes(type)) result.push(type);
	return result;
}

function parseMove(text) {
	const p = plain(text);
	const move = {};
	if (/телепортир/i.test(p)) {
		const d = p.match(/телепортир\S*[^.]*?(\d+) фут/i);
		move.teleport = true;
		move.distance = d ? Number(d[1]) : 'speed';
	} else if (/перемещ\S*[^.]*вплоть до (половины )?(своей )?Скорост/i.test(p)) {
		move.distance = /половины/.test(p.match(/вплоть до (половины )?(своей )?Скорост/i)[0]) ? 'halfSpeed' : 'speed';
	} else {
		const d = p.match(/перемещ\S*[^.]*?(?:вплоть )?до (\d+) фут/i);
		if (!d) return undefined;
		move.distance = Number(d[1]);
	}
	if (/по прямой/i.test(p)) move.towardTarget = true;
	if (/не провоцир/i.test(p)) move.noOpportunity = true;
	return move;
}

function parseTrigger(condition) {
	const t = lower(plain(condition));
	const trigger = {};
	if (/попада\S* (по \S+ )?брос\S* атаки|попадает по/.test(t)) {
		Object.assign(trigger, {on: 'hit', timing: 'beforeDamage'});
	} else if (/совершает брос\S* атаки по|атакует (его|ее|её|\S+)|делает целью атаки/.test(t)) {
		Object.assign(trigger, {on: 'attacked', timing: 'beforeRoll'});
	} else if (/получает урон|наносит (ему|ей|\S+) урон|получает \S+ урон/.test(t)) {
		Object.assign(trigger, {on: 'damaged', timing: 'afterDamage'});
		const types = damageTypesIn(t);
		if (types.length) trigger.damageTypes = types;
	} else if (/провалива\S* испытани/.test(t)) {
		Object.assign(trigger, {on: 'saveFailed', timing: 'afterRoll'});
	} else if (/сотворяет заклинани|делает целью заклинани|целью заклинания/.test(t)) {
		Object.assign(trigger, {on: 'spellCast', timing: 'beforeRoll'});
	} else if (/начинает свой ход/.test(t)) {
		Object.assign(trigger, {on: 'turnStart', timing: 'beforeRoll'});
	} else if (/заканчивает свой ход|завершает свой ход/.test(t)) {
		Object.assign(trigger, {on: 'turnEnd', timing: 'afterRoll'});
	} else if (/окровавлен/.test(t)) {
		Object.assign(trigger, {on: 'bloodied', timing: 'afterDamage'});
	} else if (/перемеща|покидает|входит|приближается/.test(t)) {
		Object.assign(trigger, {on: 'moved', timing: 'beforeRoll'});
	} else {
		Object.assign(trigger, {on: 'other', timing: 'afterRoll'});
	}
	if (/ближнем бою/.test(t)) trigger.attackKind = 'melee';
	else if (/дистанц/.test(t)) trigger.attackKind = 'ranged';
	if (/(которое|которого|кого)\s+\S+\s+видит|если видит/.test(t)) trigger.sight = true;
	const range = t.match(/в пределах (\d+) фут/);
	if (range) trigger.range = Number(range[1]);
	if (trigger.on === 'other' || /\b(если|когда|пока)\b/.test(t)) trigger.text = plain(condition).trim();
	return trigger;
}

function parseResponse(text, trigger) {
	const p = plain(text);
	const ac = p.match(/добавляет (\d+) к (своему )?КБ/i);
	if (ac) trigger.acBonus = Number(ac[1]);
	if (
		/(вдвое уменьшает|половину) (нанесенн|нанесённ)?\S*\s*(ей |ему )?урон|получает только половину урона/i.test(p)
	) {
		trigger.halveDamage = true;
	}
	if (/Помех\S* на (этот )?бросок/i.test(p)) trigger.imposeDisadvantage = true;
	if (/вызвавш\S* (ответ|это)/i.test(p) || /этому существу|по этому существу|по этому врагу/i.test(p))
		trigger.target = 'trigger';
}

function spellTrigger(spellId, spells) {
	const rt = spells.get(spellId)?.reactionTrigger;
	if (spellId === 'counterspell') return {on: 'spellCast', timing: 'beforeRoll', target: 'trigger'};
	if (spellId === 'shield') return {on: 'hit', timing: 'beforeDamage', acBonus: 5};
	if (!rt) return {on: 'other', timing: 'afterRoll'};
	if (rt.on === 'damaged') return {on: 'damaged', timing: 'afterDamage', target: 'firstDamagerSinceTurn'};
	if (rt.on === 'hit') return {on: 'hit', timing: 'beforeDamage', ...(rt.acBonus ? {acBonus: rt.acBonus} : null)};
	return {on: 'other', timing: 'afterRoll'};
}

const AGAINST = [
	[/заклинани\S* и других магических эффект|магии/, 'magic'],
	[/обворож/, 'Charmed'],
	[/испуг|страх/, 'Frightened'],
	[/отравлен|яд/, 'Poisoned'],
	[/паралич/, 'Paralyzed'],
	[/оглуш|глух/, 'Deafened'],
	[/ослеплен/, 'Blinded'],
	[/ошеломл|шок/, 'Stunned'],
	[/сбит\S* с ног|распласт/, 'Prone'],
];

const FEATURE_RULES = [
	{
		re: /преимуществ\S* (?:к|на) испытани\S* против ([^.]+?)(?=, и |\.|$)/,
		build: (m) => {
			const against = AGAINST.find(([re]) => re.test(m[1]))?.[1];
			return against ? {rollMode: [{kind: 'save', mode: 'advantage', against}]} : undefined;
		},
	},
	{
		re: /преимуществ\S* (?:к|на) брос\S* атаки( ближнего боя| в ближнем бою)? по (?:существу|цели), если (?:хоть|хотя бы) один (?:из )?союзник\S* [^.]*в пределах 5 футов от (?:существа|цели|нее|него)[^.]*/,
		build: (m) => ({
			rollMode: [{kind: 'attack', mode: 'advantage', ...(m[1] ? {melee: true} : null), if: 'allyWithin5ft'}],
		}),
	},
	{
		re: /преимуществ\S* (?:к|на) брос\S* атаки( ближнего боя| в ближнем бою)? по (?:существам|существу|цели), (?:у которых|у которого|у которой) (?:пз ниже (?:их |своего )?максимума|не все пз)/,
		build: (m) => ({
			rollMode: [{kind: 'attack', mode: 'advantage', ...(m[1] ? {melee: true} : null), if: 'targetBelowMaxHp'}],
		}),
	},
	{
		re: /(?:если|пока) \S+(?: \S+)? окровавлен\S*, у (?:него|нее) преимуществ\S* (?:к|на) брос\S* атаки( в ближнем бою| ближнего боя)?/,
		build: (m) => ({
			rollMode: [{kind: 'attack', mode: 'advantage', ...(m[1] ? {melee: true} : null), if: 'selfBloodied'}],
		}),
	},
	{
		re: /(?:пока|если) \S+(?: \S+)? (?:находится )?на (солнечном|ярком) свету,? (?:он |она |оно )?(?:получает |у (?:него|нее) )?помех\S* (?:к|на) брос\S* атаки((?:,| и) проверк\S*[^.]*)?/,
		build: (m) => {
			const light = m[1] === 'солнечном' ? 'sunlight' : 'brightLight';
			const list = [{kind: 'attack', mode: 'disadvantage', if: light}];
			if (m[2]) {
				const check = {kind: 'check', mode: 'disadvantage', if: light};
				if (/внимани/.test(m[2])) Object.assign(check, {ability: 'Wisdom', skill: 'perception'});
				list.push(check);
			}
			return {rollMode: list};
		},
	},
	{
		re: /если урон (?:уменьшает|опускает|снижает) пз \S+ до 0, (?:он|она|оно) (?:проходит|совершает) испытани\S* (\S+) \(сл (\d+) плюс полученный урон\)(?:, если только (?:это не|урон не) ([^.]+))?\. при успехе пз \S+ (?:опускаются|становятся равны(?:ми)?|снижаются) до (\d+)/,
		build: (m) => {
			const except = m[3] || '';
			return {
				onZeroHp: {
					save: {ability: ABILITY_GENITIVE[m[1]], dc: `${m[2]}+{damage}`},
					hp: Number(m[4]),
					...(damageTypesIn(except).length ? {exceptDamageTypes: damageTypesIn(except)} : null),
					...(/критическ/.test(except) ? {exceptCritical: true} : null),
				},
			};
		},
	},
	{
		re: /(?:если|когда) на \S+ (?:воздействует|действует) эффект, (?:требующий|который требует|позволяющий) (?:пройти )?испытани\S* ловкости[^.]*половину урона[^.]*при провале[^.]*при успехе[^.]*(?:не получает урона|урона не получает)[^.]*/,
		build: () => ({evasion: true}),
	},
	{
		re: /не может использовать эту особенность,? (?:пока|если) (?:он |она )?(?:выведен|недееспособ)\S*(?: из строя)?/,
		build: () => ({notWhileIncapacitated: true}),
	},
	{
		re: /не провоцирует внеочередн\S* атак\S*,? когда (?:улетает|вылетает|покидает)[^.]*/,
		build: () => ({noOpportunity: true}),
	},
	{
		re: /может перебросить проваленн\S* испытани\S*[^.]*(\.\s*в таком случае [^.]*должн\S* применить результат нового броска)?/,
		build: () => ({rerollFailedSave: true}),
	},
	{
		re: /магия не может (?:его|ее) усыпить|(?:его|ее) невозможно усыпить (?:с помощью )?маги\S*/,
		build: () => ({immuneMagicSleep: true}),
	},
];

function parseFeatureRules(text) {
	const list = [];
	for (const sentence of sentences(plain(text))) {
		if (list.length && /^(При успехе|В таком случае)/.test(sentence)) list[list.length - 1] += ` ${sentence}`;
		else list.push(sentence);
	}
	const props = {};
	let matched = 0;
	for (const sentence of list) {
		let rest = lower(sentence);
		let hit = false;
		for (const {re, build} of FEATURE_RULES) {
			const m = rest.match(re);
			if (!m) continue;
			const part = build(m);
			if (!part) continue;
			hit = true;
			for (const [key, value] of Object.entries(part)) {
				props[key] = Array.isArray(value) ? [...(props[key] || []), ...value] : value;
			}
			rest = rest.replace(m[0], ' ');
		}
		if (!hit) continue;
		const left = rest
			.replace(WORD('у|и|а|он|она|оно|его|ее|при этом|также|в таком случае|если'), ' ')
			.replace(/[.,:;—–()-]/g, ' ')
			.trim();
		if (left.split(/\s+/).filter(Boolean).length <= 2) matched++;
	}
	if (!Object.keys(props).length) return undefined;
	return {props, covered: matched === list.length};
}

function parseTitle(title, props) {
	const recharge = title.match(/перезарядка\s+(\d)(?:\s*[–-]\s*6)?\)/i) || title.match(/перезарядка\s+(\d)/i);
	if (recharge) props.recharge = Number(recharge[1]);
	if (/перезарядка после короткого (или|либо) долгого отдыха/i.test(title)) props.rechargeRest = 'shortOrLongRest';
	else if (/перезарядка после долгого отдыха/i.test(title)) props.rechargeRest = 'longRest';
	const perDay = title.match(/(\d+)\s+в\s+день(?!\s+кажд)/i);
	if (perDay && !/кажд/.test(title)) props.perDay = Number(perDay[1]);
	const lair = title.match(/или\s+(\d+)\s+в\s+день\s+в\s+логове/i);
	if (lair) props.perDayInLair = Number(lair[1]);
	const cost = title.match(/стоит\s+(\d+)\s+действ/i);
	if (cost) props.legendaryCost = Number(cost[1]);
	const variant = title.match(/\(только\s+([^)]+)\)/i);
	if (variant) props.variant = variant[1].trim();
	if (/^Легендарная устойчивость/i.test(title)) props.legendaryResistance = true;
}

function parseTurn(trait, ctx) {
	const text = trait.description;
	const p = plain(text);
	const turn = [];
	const heal =
		p.match(/восстанавливает (\d+|\d*d\d+(?:\s*[+−-]\s*\d+)?) ПЗ[^.]*в начале (каждого )?(своего|его) хода/i) ||
		p.match(/В начале (каждого )?своего хода \S+(?: \S+)? восстанавливает (\d+) ПЗ/i);
	if (heal) {
		const amount = heal[1] && /\d/.test(heal[1]) ? heal[1] : heal[2];
		const rule = {
			at: 'turnStart',
			whose: 'self',
			heal: /^\d+$/.test(amount) ? Number(amount) : amount.replace(/\s+/g, ''),
		};
		if (/если (у \S+ )?есть (хотя бы|по крайней мере) 1 ПЗ/i.test(p)) rule.minHp = 1;
		const blocked = p.match(
			/(Если [^.]*получает [^.]*урон[^.]*)(эта особенность|регенерация|черта) не (действует|работает)/i,
		);
		if (blocked) rule.blockedByDamage = damageTypesIn(blocked[1]);
		if (/умирает,? только если начинает свой ход с 0/i.test(p)) rule.preventsDeath = true;
		turn.push(rule);
		return turn;
	}
	const aura = text.match(/^[Ии]спытание\s+\S+:\s*СЛ\s*\d+[^.]*(начинает|заканчивает|завершает) свой ход/);
	if (aura) {
		const save = parseSave(text, ctx);
		if (save) {
			const {area} = save;
			turn.push({
				at: aura[1] === 'начинает' ? 'turnStart' : 'turnEnd',
				whose: 'otherInArea',
				...(area ? {area} : null),
				save,
			});
			return turn;
		}
	}
	const own = p.match(/^В (начале|конце) (каждого )?своего хода/i);
	if (own) {
		const damage = parseDamage(text, ctx);
		const rule = {at: own[1] === 'начале' ? 'turnStart' : 'turnEnd', whose: 'self'};
		if (damage.length) rule.damage = damage;
		if (/в захвате|держит в захвате|которое он держит|схвачен/i.test(p)) rule.damageTargets = 'grappled';
		else if (/в пределах \d+ фут/i.test(p)) {
			rule.damageTargets = 'area';
			rule.area = {shape: 'emanation', size: Number(p.match(/в пределах (\d+) фут/i)[1])};
		}
		if (!damage.length || sentences(text).length > 1) rule.manual = p.trim();
		turn.push(rule);
	}
	return turn.length ? turn : undefined;
}

function parseStandardActions(text) {
	if (!/действи/.test(text)) return undefined;
	const ids = [...text.matchAll(/\{@action\s+([\w-]+)\s*,\s*([^}]+)\}/g)].filter(
		(m) => !/^(reaction|bonus-action|opportunity-attacks?|action|magic)$/.test(m[1]),
	);
	return ids.length ? ids.map((m) => ({id: m[1], title: m[2].trim()})) : undefined;
}

function compact(value) {
	if (Array.isArray(value)) return value.map(compact);
	if (value && typeof value === 'object') {
		const out = {};
		for (const [k, v] of Object.entries(value)) {
			if (v === undefined) continue;
			if (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length && k !== 'fail') continue;
			out[k] = compact(v);
		}
		return out;
	}
	return value;
}

const MECHANIC_HINT = /\{@(damage|condition|dice|spell|action)|испытани|урон|ПЗ|преимуществ|помех|КБ/i;

function parseTrait(trait, siblings, ctx) {
	const props = {};
	const notes = [];
	parseTitle(trait.title, props);
	const text = trait.description || '';
	const local = {
		issues: ctx.issues,
		attackNotes: [],
		targetNotes: [],
		selfSubject: (clause) => !/цел/.test(lower(clause)),
	};
	if (trait.type === 'Lair') return {props: {}, notes: [{kind: 'regional', text: plain(text).trim()}], covered: true};
	const isMulti = trait.actionType === 'Multiattack' || /^Мультиатака/.test(trait.title);
	if (isMulti) {
		const {multi, notes: multiNotes} = parseMultiattack(trait, siblings, ctx);
		props.multiattack = multi;
		notes.push(...multiNotes.map((n) => ({kind: 'multiattack', text: n})));
		return {props: compact(props), notes, covered: !multiNotes.length};
	}
	if (
		trait.actionType === 'Spellcasting' ||
		/^(Заклинания|Использование заклинаний|Колдовство|Врожд\S+ (колдовство|заклинания|использование заклинаний))/i.test(
			trait.title,
		)
	) {
		const sc = parseSpellcasting(text);
		if (sc) props.spellcasting = sc;
		else notes.push({kind: 'spellcasting', text: plain(text).slice(0, 200)});
		return {props: compact(props), notes, covered: !!sc};
	}
	if (/не может (выполнить|использовать) это действие снова до начала своего следующего хода/i.test(text))
		props.untilTurnStart = true;

	let covered = false;
	const conditionMatch = text.match(/^Условие:\s*([\s\S]*?)\s*Ответ\s*(?::|[—–-])\s*([\s\S]*)$/);
	const body = conditionMatch ? conditionMatch[2].replace(/^испытание/, 'Испытание') : text;
	if (conditionMatch) {
		props.reaction = parseTrigger(conditionMatch[1]);
		parseResponse(conditionMatch[2], props.reaction);
	}

	const attack = parseAttack(body, local);
	if (attack) {
		props.attack = attack;
		covered = true;
		if (attack.hit.manual) {
			notes.push({kind: 'attack-rest', text: attack.hit.manual});
			covered = false;
		}
	}
	const save = !attack && (conditionMatch ? parseSave(`: ${body}`, local) : parseSave(body, local));
	if (save) {
		props.save = save;
		covered = true;
		for (const key of ['fail', 'success', 'always', 'secondFail']) {
			if (save[key]?.manual) {
				notes.push({kind: 'save-rest', text: `${key}: ${save[key].manual}`});
				covered = false;
			}
		}
	}
	for (const n of local.attackNotes) notes.push({kind: 'attack-head', text: n});
	for (const n of local.targetNotes) notes.push({kind: 'save-targets', text: n});

	if (trait.type === 'Feature') {
		const turn = parseTurn(trait, local);
		if (turn) {
			props.turn = turn;
			if (turn.some((t) => t.save)) delete props.save;
			covered = !turn.some((t) => t.manual);
			if (!covered) notes.push({kind: 'turn', text: turn.find((t) => t.manual).manual});
		}
		if (props.legendaryResistance) covered = true;
		if (props.save && /^Когда \S+(?: \S+)? умирает/i.test(plain(sentences(text)[0]))) {
			props.onDeath = {save: props.save};
			delete props.save;
			covered = true;
		}
		const rules = parseFeatureRules(text);
		if (rules) {
			Object.assign(props, rules.props);
			covered = rules.covered;
		}
		if ((props.save || props.attack) && !props.turn) {
			covered = false;
			notes.push({kind: 'feature-trigger', text: plain(sentences(text)[0])});
		}
	}

	const spellSiblings = siblings.filter((t) => t.actionType === 'Spellcasting' || /^Заклинания/.test(t.title));
	if (!attack && !save) {
		const cast = parseCast(text);
		if (cast) {
			props.cast = cast;
			if (/(действия|действием) Заклинания|из действия Заклинания/i.test(plain(text)) && spellSiblings.length) {
				props.castVia = spellSiblings[0].id;
			}
			if (trait.type === 'Reaction' && !props.reaction) {
				if (cast.length > 1) {
					props.options = cast.map((c) => ({
						key: c.spell,
						title: ctx.spells.get(c.spell)?.title || c.spell,
						props: {cast: [c], reaction: spellTrigger(c.spell, ctx.spells)},
					}));
					delete props.cast;
				} else props.reaction = spellTrigger(cast[0].spell, ctx.spells);
			}
			covered =
				sentences(plain(text)).every((s) =>
					/сотвор|не может выполнить это действие|Если цель проваливает испытание|заклинательн\S* характеристик|не требуются/i.test(
						s,
					),
				) || covered;
		}
		const standard = parseStandardActions(text);
		if (standard) {
			if (standard.length > 1 && / или /.test(plain(text))) {
				props.options = standard.map((s) => ({key: s.id, title: s.title, props: {standardAction: s.id}}));
			} else props.standardAction = standard[0].id;
			covered = sentences(plain(text)).length === 1 || covered;
		}
		const move = parseMove(text);
		if (move) {
			props.move = move;
			const others = siblings.filter((t) => t.id !== trait.id && t.type === 'Action');
			const attackMention = plain(text).match(
				new RegExp(`совершает\\s+(${NUMBER_RE})\\s+атак\\S*\\s+([^.,]+)`, 'i'),
			);
			if (attackMention) {
				const traits = findTraits(attackMention[2], others);
				if (traits.length) props.uses = [{traits, count: NUMBERS[lower(attackMention[1])]}];
			}
			covered = sentences(plain(text)).length === 1 || covered;
		}
		if (!props.uses && !props.move && trait.type !== 'Feature') {
			const others = siblings.filter(
				(t) => t.id !== trait.id && t.type === 'Action' && !/^Мультиатака|^Заклинания/.test(t.title),
			);
			const m = plain(text).match(
				new RegExp(`(?:совершает\\s+(${NUMBER_RE})\\s+атак\\S*|использует)\\s+([^.]+)`, 'i'),
			);
			if (m) {
				const traits = findTraits(m[2], others);
				if (traits.length) {
					props.uses = [{traits, ...(m[1] ? {count: NUMBERS[lower(m[1])]} : null)}];
					covered =
						sentences(plain(text)).filter((s) => !/не может выполнить это действие/.test(s)).length === 1 ||
						covered;
				}
			}
		}
	}

	if (props.reaction && !covered) {
		const r = props.reaction;
		if (r.acBonus || r.halveDamage || r.imposeDisadvantage)
			covered = !/(^|\s)(и|затем)(\s|$)/.test(
				lower(plain(conditionMatch[2])).replace(
					/(что может привести к ее промаху|что может привести к её промаху)/,
					'',
				),
			);
	}
	if (props.reaction?.text) notes.push({kind: 'reaction-text', text: props.reaction.text});
	if (trait.type === 'Reaction' && !props.reaction && !props.options) {
		const legacy = parseLegacyReaction(text);
		if (legacy) {
			props.reaction = legacy;
			covered = covered || !!(legacy.halveDamage || legacy.acBonus);
		}
	}

	const nested = [];
	const walk = (value, top) => {
		if (!value || typeof value !== 'object') return;
		if (!top && typeof value.manual === 'string') nested.push(value.manual);
		for (const v of Object.values(value)) walk(v, false);
	};
	walk(props, true);
	if (nested.length) covered = false;
	if (!covered && !nested.length) {
		const p = plain(text).trim();
		props.manual = p;
		notes.push({kind: MECHANIC_HINT.test(text) ? 'manual-mechanic' : 'manual-text', text: p});
	}
	return {props: compact(props), notes, covered};
}

function parseLegacyReaction(text) {
	const p = plain(text);
	const trigger = {};
	if (/вдвое уменьшает[^.]*урон[^.]*атак/i.test(p))
		Object.assign(trigger, {on: 'hit', timing: 'beforeDamage', halveDamage: true});
	else if (/добавляет (\d+) к (своему )?КБ/i.test(p)) {
		Object.assign(trigger, {on: 'hit', timing: 'beforeDamage', acBonus: Number(p.match(/добавляет (\d+) к/i)[1])});
		if (/ближн/i.test(p)) trigger.attackKind = 'melee';
	} else if (/Когда [^.]*наносит [^.]*урон/i.test(p)) Object.assign(trigger, {on: 'damaged', timing: 'afterDamage'});
	else if (/Если [^.]*атакует/i.test(p)) Object.assign(trigger, {on: 'allyAttacked', timing: 'beforeRoll'});
	else return undefined;
	if (/если видит/i.test(p)) trigger.sight = true;
	trigger.text = p.split(/[.,]/)[0];
	return trigger;
}

function main() {
	return loadData().then(({traits, spells}) => {
		const byOwner = new Map();
		for (const t of traits) {
			const owner = t.monsterId || `lair:${t.monsterLairId}`;
			if (!byOwner.has(owner)) byOwner.set(owner, []);
			byOwner.get(owner).push(t);
		}
		const overridesPath = path.join(__dirname, 'overrides.json');
		const overrides = fs.existsSync(overridesPath) ? JSON.parse(fs.readFileSync(overridesPath, 'utf8')) : {};
		const ctx = {issues: [], spells, attackIds: new Set(), attackKinds: new Map()};
		for (const t of traits) {
			const attack = parseAttack(t.description || '', {
				issues: [],
				attackNotes: [],
				targetNotes: [],
				selfSubject: () => false,
			});
			if (attack) {
				ctx.attackIds.add(t.id);
				ctx.attackKinds.set(t.id, attack.kind);
			}
		}
		const result = {};
		const report = [];
		for (const [owner, list] of byOwner) {
			for (const trait of list) {
				const before = ctx.issues.length;
				const parsed = parseTrait(trait, list, ctx);
				const override = overrides[trait.id];
				const props = override || parsed.props;
				const notes = override ? [] : parsed.notes;
				const covered = override ? !JSON.stringify(override).includes('"manual"') : parsed.covered;
				const issues = ctx.issues.slice(before);
				const stored = {...props};
				if (stored.manual === plain(trait.description || '').trim()) delete stored.manual;
				result[trait.id] = Object.keys(stored).length ? stored : null;
				report.push({
					id: trait.id,
					owner,
					type: trait.type,
					actionType: trait.actionType,
					title: trait.title,
					covered,
					notes,
					issues,
				});
			}
		}
		fs.mkdirSync(OUT, {recursive: true});
		fs.writeFileSync(path.join(OUT, 'props.json'), JSON.stringify(result, null, '\t'));
		fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, '\t'));
		fs.writeFileSync(path.join(OUT, 'report.md'), renderReport(report, traits));
		const total = report.length;
		const full = report.filter((r) => r.covered).length;
		console.log(`черт ${total}, разобрано целиком ${full}, частично или текстом ${total - full}`);
	});
}

function renderReport(report, traits) {
	const lines = [];
	const byKind = new Map();
	for (const r of report) {
		for (const n of r.notes) {
			if (!byKind.has(n.kind)) byKind.set(n.kind, []);
			byKind.get(n.kind).push({...n, r});
		}
		for (const i of r.issues) {
			if (!byKind.has(i.kind)) byKind.set(i.kind, []);
			byKind.get(i.kind).push({...i, r});
		}
	}
	const KIND_TITLES = {
		'manual-mechanic': 'Остались текстом, есть механика (урон, испытания, состояния)',
		'manual-text': 'Остались текстом, механики для боя не видно',
		'attack-rest': 'Атака: остаток после урона и состояний',
		'save-rest': 'Испытание: остаток исхода',
		'save-targets': 'Испытание: цели не разобраны',
		'attack-head': 'Атака: лишнее в заголовке',
		multiattack: 'Мультиатака: не разобрано',
		'reaction-text': 'Ответные: повод с условием текстом',
		spellcasting: 'Заклинания: не разобрана характеристика',
		turn: 'Правила хода: текстом',
		average: 'Среднее урона не совпадает с формулой',
	};
	const types = {};
	for (const r of report) {
		const key = r.type;
		types[key] = types[key] || {all: 0, covered: 0};
		types[key].all++;
		if (r.covered) types[key].covered++;
	}
	lines.push('# Разбор monster_trait → props', '');
	lines.push('| Тип | Всего | Целиком | Остаток текстом |', '|---|---|---|---|');
	for (const [k, v] of Object.entries(types)) lines.push(`| ${k} | ${v.all} | ${v.covered} | ${v.all - v.covered} |`);
	lines.push('');
	for (const [kind, items] of byKind) {
		lines.push(`## ${KIND_TITLES[kind] || kind} — ${items.length}`, '');
		if (kind === 'manual-text' || kind === 'manual-mechanic') {
			const titles = new Map();
			for (const it of items) {
				const key = shortTitle(it.r.title);
				if (!titles.has(key)) titles.set(key, []);
				titles.get(key).push(it);
			}
			const sorted = [...titles.entries()].sort((a, b) => b[1].length - a[1].length);
			for (const [title, group] of sorted) {
				lines.push(
					`- **${title}** ×${group.length} (${group[0].r.type}, ${group[0].r.owner}): ${group[0].text.slice(0, 260)}`,
				);
			}
		} else {
			for (const it of items) lines.push(`- ${it.r.owner} / ${it.r.title}: ${it.text.slice(0, 300)}`);
		}
		lines.push('');
	}
	return lines.join('\n');
}

module.exports = {parseTrait, plain, sentences};

if (require.main === module) {
	main().catch((e) => {
		console.error(e);
		process.exit(1);
	});
}
