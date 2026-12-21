import {GraphQLError} from 'graphql';
import {damageReactionsOf, monsterReactionOffers, monsterReactions, ReactionEvent} from './monster-reactions';
import {applyEffects, cleanOnEnd, EffectInput, removeEffects, saveEffects} from './combat-effects';
import {groupByController, Responder, respondersFor} from './combat-reactions';
import {EncounterZone, removeZones, rollZoneDamage} from './combat-zones';
import {randomUUID} from 'crypto';
import {Campaign} from '../entity/campaign/Campaign';
import {CampaignCompanion} from '../entity/campaign/CampaignCompanion';
import {CampaignTransfer} from '../entity/campaign/CampaignTransfer';
import {CombatLog} from '../entity/campaign/CombatLog';
import {CombatRequest, CombatRequestKind} from '../entity/campaign/CombatRequest';
import {
	ConcentrationCheck,
	ConditionTimerInput,
	Encounter,
	EncounterCombatant,
	EncounterTimer,
	SaveResult,
	TimerEscape,
} from '../entity/campaign/Encounter';
import {CharacterSheet, CombatSnapshot, ReactionOption} from '../entity/character/CharacterSheet';
import {Monster} from '../entity/monster/Monster';
import {
	applyDefenses,
	AppliedDamage,
	concentrationDc,
	DamagePart,
	Defenses,
	describeDamage,
	monsterDefenses,
	NO_DEFENSES,
} from './combat-damage';
import {
	ABILITY_GENITIVE,
	AbilityName,
	autoFailsSave,
	hasSaveDisadvantage,
	isAbility,
	rollSave,
	saveBonusOf,
	saveDamageShare,
} from './combat-saves';
import {insertAfter, isBloodied, removeFromOrder, sameTeam, takeTimers, teamOf} from './encounter-engine';
import {monsterCombatant} from './monster-combatant';
import {publishCampaignChange} from './sheet-events';
import {isIncapacitated, monsterPassive, monsterPassives} from './monster-passives';
import {monsterHitPoints, rollFormula} from './monster-stats';
import {hasDeathPreventer, regrowLimbs, runTurnRules, TurnTools} from './combat-turns';
import {syncAuraEffects, syncPassiveZones} from './combat-passive-zones';

export const MASTER_NAME = 'Мастер';

/** Уклонение: атаки по участнику с помехой до начала его следующего хода; метка живёт только в сцене */
export const DODGING = 'Dodging';

/** метки, которые ведёт сцена, а не бланк: снимок бланка их не стирает */
export const SERVER_MARKS = [DODGING];

export const combatantTitle = (combatant: EncounterCombatant) =>
	combatant.number ? `${combatant.name} ${combatant.number}` : combatant.name;

/** ожидающие испытания Концентрации по порядку; у старого снимка очередь собирается из concentrationCheck */
export function concentrationQueue(target: EncounterCombatant): ConcentrationCheck[] {
	const queued = target.concentrationChecks || [];
	const first = target.concentrationCheck;
	if (!first) return queued;
	return [first, ...queued.filter((check) => check.id !== first.id)];
}

/** очередь испытаний и старое поле её первым элементом: старые бланки продолжают видеть проверку */
export function setConcentrationQueue(target: EncounterCombatant, checks: ConcentrationCheck[]) {
	const unique = checks.filter((check, index) => checks.findIndex((other) => other.id === check.id) === index);
	target.concentrationChecks = unique.length ? unique : undefined;
	target.concentrationCheck = unique[0];
}

/** ещё одно ожидающее испытание Концентрации: каждый урон бросается отдельно */
export function addConcentrationCheck(target: EncounterCombatant, spell: string, dc: number) {
	setConcentrationQueue(target, [...concentrationQueue(target), {id: randomUUID(), spell, dc}]);
}

/** откуда урон и как его считать */
export type DamageContext = {
	title: string;
	sourceName: string;
	sourceKey?: string;
	crit: boolean;
	/** урон от атаки: на него можно ответить Невероятным уклонением */
	fromAttack: boolean;
	ignoreDefenses: boolean;
	/** состояния цели вместе с уроном: при попадании или при проваленном испытании — Испуган, Захвачен */
	conditions?: string[];
	/** когда кончаются эти состояния: по тексту черты */
	conditionTimers?: ConditionTimerInput[];
	/** эффекты на цель вместе с состояниями: Скорость 0, помеха к атакам */
	effects?: EffectInput[];
};

/** испытание цели против урона: Огненный шар, дыхание дракона */
export type SaveContext = DamageContext & {
	ability: AbilityName;
	dc: number;
	parts: DamagePart[];
	/** при успехе половина урона; иначе — ничего */
	halfOnSuccess: boolean;
	/** урон при любом исходе: испытание только от состояний и эффектов */
	fullOnSuccess?: boolean;
	/** повтор испытания против эффекта: успех снимает этот таймер */
	timerId?: string;
	/** пачка целей одного испытания: итоги видны мастеру в окне черты */
	batchId?: string;
	/** цель испытания: по ней после отложенного урона обновляется итог пачки */
	targetKey?: string;
	/** испытание против заклинания: у Устойчивости к магии преимущество */
	magic?: boolean;
	/** помеха к испытанию и его повторам: Непреодолимое заклинание */
	disadvantage?: boolean;
};

const SAVE_RESULTS_KEPT = 40;

/** итог испытания цели в пачке: новая строка или обновление ждущей */
export function recordSave(
	encounter: Encounter,
	save: SaveContext,
	target: EncounterCombatant,
	patch: Pick<SaveResult, 'status'> & Partial<SaveResult>,
) {
	if (!save.batchId) return;
	const list = encounter.saveResults || [];
	const found = list.find((row) => row.batchId === save.batchId && row.targetKey === target.key);
	if (found) Object.assign(found, patch);
	else {
		list.push({
			batchId: save.batchId,
			targetKey: target.key,
			name: combatantTitle(target),
			sourceKey: save.sourceKey,
			...patch,
		});
	}
	encounter.saveResults = list.slice(-SAVE_RESULTS_KEPT);
}

/** урон отложенного или сразу применённого испытания в уже записанный итог пачки */
export function recordSaveDamage(encounter: Encounter, save: SaveContext, applied: AppliedDamage) {
	if (!save.batchId || !save.targetKey) return;
	const types = [...new Set(applied.parts.map((part) => part.type).filter(Boolean))];
	let found = false;
	const list = (encounter.saveResults || []).map((row) => {
		if (row.batchId !== save.batchId || row.targetKey !== save.targetKey) return row;
		found = true;
		return {...row, damage: applied.total, damageType: types.length === 1 ? types[0] : undefined};
	});
	if (found) encounter.saveResults = list;
}

export async function log(encounter: Encounter, text: string) {
	await CombatLog.create({encounterId: encounter.id, round: encounter.round, text: text.slice(0, 2000)}).save();
}

export async function snapshotOf(combatant: EncounterCombatant): Promise<CombatSnapshot | null> {
	if (!combatant.sheetId) return null;
	const sheet = await CharacterSheet.findOne({
		where: {id: combatant.sheetId},
		select: {id: true, combatSnapshot: true},
	});
	return sheet?.combatSnapshot || null;
}

/** атакующий персонаж не встречает Устойчивость к этим видам урона: Стихийный адепт, Отравитель */
async function withoutIgnoredResistance(encounter: Encounter, defenses: Defenses, sourceKey?: string) {
	const source = sourceKey ? encounter.combatants.find((combatant) => combatant.key === sourceKey) : undefined;
	if (source?.kind !== 'character') return defenses;
	const ignored = (await snapshotOf(source))?.ignoreResistance;
	if (!ignored?.length) return defenses;
	return {...defenses, resistances: defenses.resistances.filter((type) => !ignored.includes(type))};
}

/** защиты чудовищ из справочника: блок параметров за бой не меняется */
const monsterDefenseCache = new Map<string, Defenses>();

export async function defensesOf(combatant: EncounterCombatant): Promise<Defenses> {
	return withEffectDefenses(await baseDefensesOf(combatant), combatant);
}

/** устойчивости и уязвимости от эффектов на время: Плащ лунного света, Аура жизни */
function withEffectDefenses(defenses: Defenses, combatant: EncounterCombatant): Defenses {
	const byKind = (kind: string) =>
		(combatant.effects || [])
			.filter((effect) => effect.kind === kind)
			.flatMap((effect) => effect.damageTypes || []);
	const resistances = byKind('resistance');
	const vulnerabilities = byKind('vulnerability');
	const immunities = byKind('immunity');
	if (!resistances.length && !vulnerabilities.length && !immunities.length) return defenses;
	return {
		...defenses,
		resistances: [...new Set([...defenses.resistances, ...resistances])],
		vulnerabilities: [...new Set([...defenses.vulnerabilities, ...vulnerabilities])],
		immunities: [...new Set([...defenses.immunities, ...immunities])],
	};
}

async function baseDefensesOf(combatant: EncounterCombatant): Promise<Defenses> {
	if (combatant.kind === 'character') {
		const snapshot = await snapshotOf(combatant);
		return snapshot
			? {
					resistances: snapshot.resistances,
					immunities: snapshot.immunities,
					vulnerabilities: snapshot.vulnerabilities,
					conditional: [],
				}
			: NO_DEFENSES;
	}
	if (!combatant.monsterId) return NO_DEFENSES;
	const cached = monsterDefenseCache.get(combatant.monsterId);
	if (cached) return cached;
	const monster = await Monster.createQueryBuilder('monster')
		.select(['monster.id', 'monster.resist', 'monster.immune', 'monster.vulnerable'])
		.where('monster.id = :id', {id: combatant.monsterId})
		.getOne();
	const defenses = monster ? monsterDefenses(monster) : NO_DEFENSES;
	monsterDefenseCache.set(combatant.monsterId, defenses);
	return defenses;
}

export async function createRequest(
	encounter: Encounter,
	campaign: Campaign,
	kind: CombatRequestKind,
	targetKey: string,
	payload: object,
) {
	const request = await CombatRequest.create({encounterId: encounter.id, kind, targetKey, payload}).save();
	publishCampaignChange([campaign.masterId], campaign.id);
	return request;
}

/**
 * вопрос «реагировать ли» первому владельцу из очереди: все его существа, которые могут ответить, одним окном
 * (groups — по существу с вариантами); остальные владельцы ждут в queue, пока событие не решено
 */
export async function askGroups(encounter: Encounter, campaign: Campaign, groups: Responder[][], payload: object) {
	const [group, ...rest] = groups.filter((candidate) => candidate?.length);
	if (!group) return undefined;
	return createRequest(encounter, campaign, 'reaction', group[0].key, {
		...payload,
		options: undefined,
		groups: group.map((responder) => {
			const combatant = encounter.combatants.find((candidate) => candidate.key === responder.key);
			return {...responder, name: combatant ? combatantTitle(combatant) : responder.key};
		}),
		queue: rest,
	});
}

/** вопрос всем, кто может ответить на событие: по владельцам, сначала тот, кому принадлежит цель */
export const askReactions = (encounter: Encounter, campaign: Campaign, responders: Responder[], payload: object) =>
	askGroups(encounter, campaign, groupByController(encounter, responders), payload);

/** урон вдвое меньше: Невероятное уклонение — до защит, округление вниз по сумме */
export function halveParts(parts: DamagePart[]): DamagePart[] {
	let left = Math.floor(parts.reduce((sum, part) => sum + part.amount, 0) / 2);
	return parts.map((part) => {
		const amount = Math.min(part.amount, Math.ceil(part.amount / 2), left);
		left -= amount;
		return {...part, amount};
	});
}

/** урон меньше на число: Отражение атак — снимается с первых частей */
export function reduceParts(parts: DamagePart[], by: number): DamagePart[] {
	let left = Math.max(0, by);
	return parts.map((part) => {
		const cut = Math.min(part.amount, left);
		left -= cut;
		return {...part, amount: part.amount - cut};
	});
}

export const scaleParts = (parts: DamagePart[], share: number): DamagePart[] =>
	share === 1 ? parts : parts.map((part) => ({...part, amount: Math.floor(part.amount * share)}));

/**
 * реакции персонажа на урон: attackDamage — только от атаки, anyDamage — от любого;
 * подходят ли по виду урона
 */
const damageReactions = (snapshot: CombatSnapshot | null, parts: DamagePart[], fromAttack: boolean): ReactionOption[] =>
	(snapshot?.reactions || []).filter(
		(option) =>
			(option.on === 'anyDamage' || (fromAttack && option.on === 'attackDamage')) &&
			(!option.damageTypes?.length || parts.some((part) => part.type && option.damageTypes!.includes(part.type))),
	);

/** чем закончилась отправка урона: ждёт ответа или уже применён */
export type DamageDelivery = {
	/** создан вопрос о реакциях, урон и контекст применятся после него */
	pending: boolean;
	/** урон применён сразу: итог после защит */
	applied?: AppliedDamage;
};

type DamageDeliveryHooks = {
	/** контекст вопроса: чему нужно ждать ответа вместе с уроном */
	contextForQuestion?: (context: DamageContext) => DamageContext;
	/** что выполнить перед немедленным уроном, если вопроса не будет */
	beforeImmediate?: () => Promise<void>;
};

/**
 * урон цели: с подходящими ответными действиями сначала уходит вопрос, без них сразу;
 * спутнику внутри бланка — всегда сразу
 */
export async function deliverDamage(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	parts: DamagePart[],
	context: DamageContext,
	hooks: DamageDeliveryHooks = {},
	note = '',
): Promise<DamageDelivery> {
	if (!target.sheetCompanionKey && parts.some((part) => part.amount > 0)) {
		const options =
			target.kind === 'monster'
				? damageReactionsOf(await monsterReactions(target), parts, context.fromAttack)
				: target.kind === 'character'
					? damageReactions(await snapshotOf(target), parts, context.fromAttack)
					: [];
		/** сначала сама цель (Невероятное уклонение), потом союзники рядом (Перехват, Верный телохранитель) */
		const responders = [
			...(options.length ? [{key: target.key, options}] : []),
			...(await respondersFor(encounter, 'damage', target, snapshotOf, context.fromAttack)),
		];
		if (responders.length) {
			const questionContext = hooks.contextForQuestion?.(context) || context;
			const request = await askReactions(encounter, campaign, responders as Responder[], {
				stage: 'damage',
				title: context.title,
				attackerName: context.sourceName,
				total: parts.reduce((sum, part) => sum + part.amount, 0),
				parts,
				context: questionContext,
				notes: note,
				protectedKey: target.key,
				protectedName: combatantTitle(target),
			});
			if (request) {
				await log(
					encounter,
					`${context.sourceName} → ${combatantTitle(target)}: ${context.title}${note} — ждём ответов`,
				);
				return {pending: true};
			}
		}
	}
	await hooks.beforeImmediate?.();
	const applied = await applyDamageNow(encounter, campaign, target, parts, context, note);
	return {pending: false, applied};
}

/** снижение урона от особенностей: Мастер тяжёлых доспехов, Кольцо теплоты — до устойчивостей */
async function withDamageReduction(target: EncounterCombatant, parts: DamagePart[]) {
	const rules: {title: string; amount: string | number; damageTypes?: string[]}[] =
		target.kind === 'character'
			? (await snapshotOf(target))?.damageReduction || []
			: (await monsterPassives(target)).flatMap((trait) =>
					(Array.isArray(trait.props.damageReduction) ? trait.props.damageReduction : [])
						.filter(
							(rule: {if?: unknown}) => !rule.if || (rule.if === 'selfBloodied' && isBloodied(target)),
						)
						.map((rule: {amount: string | number; damageTypes?: string[]}) => ({
							...rule,
							title: trait.title,
						})),
				);
	const notes: string[] = [];
	let result = parts;
	for (const rule of rules) {
		const fits = (part: DamagePart) =>
			!rule.damageTypes?.length || (!!part.type && rule.damageTypes.includes(part.type));
		const total = result.filter(fits).reduce((sum, part) => sum + part.amount, 0);
		if (!total) continue;
		const amount =
			rule.amount === '{damage}'
				? total
				: typeof rule.amount === 'number'
					? rule.amount
					: /^\d+$/.test(String(rule.amount).trim())
						? Number(rule.amount)
						: (rollFormula(String(rule.amount)) ?? 0);
		if (amount <= 0) continue;
		let left = amount;
		result = result.map((part) => {
			if (!fits(part) || left <= 0) return part;
			const cut = Math.min(part.amount, left);
			left -= cut;
			return {...part, amount: part.amount - cut};
		});
		notes.push(`${rule.title}: −${amount - left}`);
	}
	return {parts: result, notes};
}

export async function applyDamageNow(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	parts: DamagePart[],
	context: DamageContext,
	note = '',
) {
	const applied = await applyDamageCore(encounter, campaign, target, parts, context, note);
	const drain = context.effects?.find((effect) => effect.kind === 'drain');
	if (drain && applied.total > 0) await drainLife(encounter, campaign, target, applied.total, drain, context);
	if (applied.total > 0) await monsterDealtDamage(encounter, campaign, target, parts, context);
	return applied;
}

/** эффект из разметки черты (`ends: {at, turns}`) в эффект боя: граница и число ходов */
function effectOfRaw({ends, ...effect}: any): EffectInput {
	const rounds = ends?.duration
		? Number(ends.duration.amount || 1) *
			(ends.duration.unit === 'minute' ? 10 : ends.duration.unit === 'hour' ? 600 : 1)
		: undefined;
	return {
		...effect,
		boundary: ends?.at || (rounds ? 'sourceTurnStart' : undefined),
		turns: ends?.at ? Math.max(1, Number(ends.turns) || 1) : rounds,
	};
}

/**
 * черты чудовища «по событию» после нанесённого им урона: Неотступность — эффекты на себя или на цель ставит бой,
 * остальное мастеру строкой
 */
async function monsterDealtDamage(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	parts: DamagePart[],
	context: DamageContext,
) {
	const source = context.sourceKey
		? encounter.combatants.find((combatant) => combatant.key === context.sourceKey)
		: undefined;
	if (!source || source.kind !== 'monster' || source.key === target.key) return;
	const types = parts.flatMap((part) => (part.type ? [part.type] : []));
	for (const trait of await monsterPassives(source)) {
		const rules: any[] = Array.isArray(trait.props.on) ? trait.props.on : [];
		const title = trait.title.replace(/\s*\(.*\)$/, '');
		for (const rule of rules) {
			const fits =
				rule.event === 'dealDamage' ||
				(context.fromAttack && rule.event === 'hit') ||
				(context.fromAttack && context.crit && rule.event === 'crit');
			if (!fits || (rule.attackKind && !context.fromAttack)) continue;
			if (rule.damageTypes?.length && !types.some((type) => rule.damageTypes.includes(type))) continue;
			const direct = rule.props?.direct;
			const who = direct?.to === 'self' ? source : direct?.to === 'target' ? target : undefined;
			if (who && direct.effects?.length) {
				await applyContextEffects(encounter, campaign, who, {
					title,
					sourceName: combatantTitle(source),
					sourceKey: source.key,
					crit: false,
					fromAttack: false,
					ignoreDefenses: true,
					effects: direct.effects.map(effectOfRaw),
				});
			}
			const manual = [rule.props?.manual, direct?.manual, trait.props.manual].filter(Boolean).join('; ');
			if (manual) await log(encounter, `${combatantTitle(source)}: ${title} — ${manual}`);
		}
	}
}

/**
 * высасывание жизни после урона: нанёсший восстанавливает ПЗ (все или долю — amount), максимум ПЗ цели снижается
 * (set = 1); у персонажа максимум снижает бланк — до Долгого отдыха
 */
async function drainLife(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	total: number,
	drain: EffectInput,
	context: DamageContext,
) {
	const share = Number(drain.amount) || 0;
	const source = encounter.combatants.find((combatant) => combatant.key === context.sourceKey);
	if (share > 0 && source && !source.defeated) {
		const amount = Math.floor(total * share);
		if (amount > 0 && (await applyHealing(campaign, source, amount, context.title, context.sourceName))) {
			await log(encounter, `${combatantTitle(source)}: ${context.title} — восстанавливает ${amount} ПЗ`);
		}
	}
	if (drain.set && target.kind === 'monster' && target.hpMax != null) {
		target.hpMax = Math.max(0, target.hpMax - total);
		target.hp = Math.min(target.hp ?? 0, target.hpMax);
		await log(encounter, `${combatantTitle(target)}: максимум ПЗ снижен на ${total}`);
		if (target.hpMax === 0 && !target.defeated) {
			target.defeated = true;
			removeFromOrder(encounter, target.key, campaign.surpriseRule === 'skipTurn');
			await log(encounter, `${combatantTitle(target)} умирает: максимум ПЗ 0`);
		}
	}
}

async function applyDamageCore(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	parts: DamagePart[],
	context: DamageContext,
	note: string,
) {
	const defenses = context.ignoreDefenses
		? NO_DEFENSES
		: await withoutIgnoredResistance(encounter, await defensesOf(target), context.sourceKey);
	const reduced = await withDamageReduction(target, parts);
	const applied = applyDefenses(reduced.parts, defenses);
	const conditional = defenses.conditional.length ? `; проверьте: ${defenses.conditional.join('; ')}` : '';
	await log(
		encounter,
		`${context.sourceName} → ${combatantTitle(target)}: ${context.title}${note} — ${describeDamage(applied)}${
			context.ignoreDefenses ? ', без учёта устойчивостей' : ''
		}${reduced.notes.length ? `; ${reduced.notes.join('; ')}` : ''}${conditional}`,
	);
	if (applied.total > 0) {
		const broken = takeTimers(encounter, (timer) => timer.targetKey === target.key && !!timer.endOnDamage);
		for (const timer of broken) await endTimer(encounter, campaign, timer, 'урон');
		if (context.sourceKey) await endOnAction(encounter, campaign, context.sourceKey, 'dealDamage');
	}
	if (context.conditions?.length) await applyConditions(encounter, campaign, target, context);
	if (context.effects?.length) await applyContextEffects(encounter, campaign, target, context);
	if (target.sheetCompanionKey) {
		await changeSheetCompanionHp(encounter, campaign, target, applied, context);
		return applied;
	}
	if (target.kind === 'companion') {
		await changeCompanionHp(campaign, target, -applied.total);
		await dropCompanionAtZero(encounter, campaign, target);
		return applied;
	}
	if (target.kind === 'monster') {
		const wasBloodied = isBloodied(target);
		target.hp = Math.max(0, (target.hp ?? 0) - applied.total);
		const hurt = applied.parts.filter((part) => part.amount > 0 && part.type).map((part) => part.type!);
		if (hurt.length) target.damagedBy = [...new Set([...(target.damagedBy || []), ...hurt])];
		for (const part of applied.parts) {
			if (part.amount <= 0 || !part.type) continue;
			const taken = (target.turnDamage ||= {});
			taken[part.type] = (taken[part.type] || 0) + part.amount;
		}
		const preventer = target.hp === 0 && !target.defeated ? await hasDeathPreventer(target) : undefined;
		if (preventer) {
			await log(encounter, `${combatantTitle(target)}: 0 ПЗ — ${preventer} может поднять его в начале хода`);
		} else if (target.hp === 0 && !target.deathSaves && !target.defeated) {
			target.defeated = true;
			removeFromOrder(encounter, target.key, campaign.surpriseRule === 'skipTurn');
			await log(encounter, `${combatantTitle(target)} выбывает`);
		}
		await checkMonsterConcentration(encounter, campaign, target, applied.total);
		if (applied.total > 0) {
			await offerReactions(encounter, campaign, target, context.sourceKey, {
				on: 'damaged',
				bloodied: !wasBloodied && isBloodied(target),
				parts: applied.parts,
			});
			if (context.fromAttack) {
				await offerReactions(encounter, campaign, target, context.sourceKey, {on: 'hit', parts: applied.parts});
			}
		}
		return applied;
	}
	const snapshot = await snapshotOf(target);
	if (snapshot?.concentration && applied.total > 0) {
		addConcentrationCheck(target, snapshot.concentration, concentrationDc(applied.total));
	}
	await sendToSheet(campaign, target, context.sourceName, 'damage', {
		title: context.title,
		total: applied.total,
		parts: applied.parts.map(({amount, type}) => ({amount, type})),
		crit: context.crit,
		sourceKey: context.sourceKey,
		...(context.effects?.some((effect) => effect.kind === 'drain' && effect.set) && applied.total > 0
			? {maxHpReduce: applied.total}
			: null),
		...(snapshot?.concentration && applied.total > 0
			? {concentration: snapshot.concentration, concentrationDc: concentrationDc(applied.total)}
			: null),
	});
	return applied;
}

/** что не даёт участнику восстанавливать ПЗ: эффект от яда, Луча бессилия; нет — undefined */
export const healingBlockOf = (target: EncounterCombatant) =>
	target.effects?.find((effect) => effect.kind === 'noHealing');

/** исцеление участника; false — не прошло: цель не может восстанавливать ПЗ */
export async function applyHealing(
	campaign: Campaign,
	target: EncounterCombatant,
	amount: number,
	title: string,
	fromName: string,
): Promise<boolean> {
	if (healingBlockOf(target)) return false;
	if (target.sheetCompanionKey) {
		target.hp = Math.min(target.hpMax ?? Infinity, (target.hp ?? 0) + amount);
		await sendToSheet(campaign, target, fromName, 'healing', {
			title,
			total: amount,
			companionKey: target.sheetCompanionKey,
			companionHp: target.hp,
			companionHpMax: target.hpMax,
		});
		return true;
	}
	if (target.kind === 'companion') {
		await changeCompanionHp(campaign, target, amount);
		return true;
	}
	if (target.kind === 'monster') {
		target.hp = Math.min(target.hpMax ?? Infinity, (target.hp ?? 0) + amount);
		if (amount > 0) regrowLimbs(target);
		return true;
	}
	await sendToSheet(campaign, target, fromName, 'healing', {title, total: amount});
	return true;
}

/** состояния и эффекты без урона и испытания: прямое действие заклинания или особенности на выбранные цели */
export async function applyDirect(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	context: DamageContext,
) {
	if (context.conditions?.length) await applyConditions(encounter, campaign, target, context);
	if (context.effects?.length) await applyContextEffects(encounter, campaign, target, context);
}

/** эффекты из урона или проваленного испытания: на цель, с таймерами и строкой в журнале */
async function applyContextEffects(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	context: DamageContext,
) {
	const save = 'ability' in context ? (context as SaveContext) : undefined;
	const all = context.effects || [];
	for (const effect of all.filter((candidate) => ONE_OFF_EFFECTS.includes(candidate.kind))) {
		if (effect.kind === 'removeConditions') {
			await removeConditions(encounter, campaign, target, effect.conditions || [], context.title);
		}
		if (effect.kind === 'instantDeath')
			await instantDeath(encounter, campaign, target, Number(effect.amount) || 0, context);
		if (effect.kind === 'push' || effect.kind === 'pull') {
			await log(
				encounter,
				`${combatantTitle(target)}: ${context.title} — ${effect.kind === 'push' ? 'толчок' : 'подтягивание'} на ${
					effect.amount ?? '?'
				} футов; передвиньте вручную`,
			);
		}
	}
	const texts = applyEffects(
		encounter,
		target,
		all.filter((effect) => !ONE_OFF_EFFECTS.includes(effect.kind)),
		{
			title: context.title,
			sourceKey: context.sourceKey,
			saveAbility: save?.ability,
			saveDc: save?.dc,
			saveDisadvantage: save?.disadvantage,
		},
	);
	if (texts.length) await log(encounter, `${combatantTitle(target)}: ${context.title} — ${texts.join(', ')}`);
}

/** разовые действия среди эффектов: снять состояния, мгновенная смерть — на цель не вешаются */
const ONE_OFF_EFFECTS = ['removeConditions', 'instantDeath', 'drain', 'push', 'pull'];

/** снять состояния с цели: Низшее восстановление, Мастер побега; у персонажа снимает бланк */
async function removeConditions(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	conditions: string[],
	title: string,
) {
	const timed = new Set(
		(encounter.timers || [])
			.filter((timer) => timer.targetKey === target.key)
			.flatMap((timer) => timer.conditions || [])
			.map((condition) => condition.toLowerCase()),
	);
	const held = conditions.filter(
		(condition) =>
			target.conditions.some((own) => own.toLowerCase() === condition.toLowerCase()) ||
			timed.has(condition.toLowerCase()),
	);
	if (!held.length) {
		await log(encounter, `${combatantTitle(target)}: ${title} — снимать нечего`);
		return;
	}
	const lower = held.map((condition) => condition.toLowerCase());
	if (target.kind !== 'character') {
		target.conditions = target.conditions.filter((condition) => !lower.includes(condition.toLowerCase()));
	} else {
		await sendToSheet(campaign, target, MASTER_NAME, 'effectEnd', {title, conditions: held});
	}
	if (held.some(isGrappled)) {
		target.grapplePending = undefined;
		syncGrappledBy(target);
	}
	const ended: EncounterTimer[] = [];
	encounter.timers = (encounter.timers || [])
		.map((timer) => {
			if (timer.targetKey !== target.key || !timer.conditions?.length) return timer;
			const conditions = timer.conditions.filter((condition) => !lower.includes(condition.toLowerCase()));
			if (conditions.length) return {...timer, conditions};
			removeEffects(target, timer.effectIds);
			const next = {...timer, conditions, effectIds: undefined};
			if (next.onEnd) ended.push(next);
			return next;
		})
		.filter((timer) => timer.conditions?.length !== 0 || timer.effectIds?.length || timer.sheetKey);
	await log(encounter, `${combatantTitle(target)}: ${title} — снято: ${held.map(conditionTitle).join(', ')}`);
	for (const timer of ended) await applyTimerOnEnd(encounter, campaign, timer, target);
}

/** цель умирает, если ПЗ не больше maxHp: Слово силы: смерть; персонажу — урон, больший максимума ПЗ */
async function instantDeath(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	maxHp: number,
	context: DamageContext,
) {
	const snapshot = target.kind === 'character' ? await snapshotOf(target) : null;
	const hp = snapshot ? snapshot.hp : target.hp;
	const companion =
		target.kind === 'companion' && target.companionId
			? await CampaignCompanion.findOne({where: {id: target.companionId}})
			: null;
	const temporaryHp = snapshot ? snapshot.temporaryHp || 0 : companion?.tempHp || 0;
	if (hp == null || hp > maxHp) {
		await log(encounter, `${combatantTitle(target)}: ${context.title} — ПЗ больше ${maxHp}, не умирает`);
		return;
	}
	await log(encounter, `${combatantTitle(target)}: ${context.title} — ПЗ ${hp} ≤ ${maxHp}, умирает`);
	if (target.kind === 'monster') {
		target.hp = 0;
		if (!target.defeated) {
			target.defeated = true;
			removeFromOrder(encounter, target.key, campaign.surpriseRule === 'skipTurn');
			await log(encounter, `${combatantTitle(target)} выбывает`);
		}
		return;
	}
	const lethal = hp + temporaryHp + (snapshot?.hpMax ?? target.hpMax ?? 0);
	await applyDamageNow(
		encounter,
		campaign,
		target,
		[{amount: lethal, type: undefined}],
		{...context, conditions: undefined, effects: undefined, ignoreDefenses: true},
		': мгновенная смерть',
	);
}

/** урон спутнику бланка: ПЗ в сцене сразу, в бланк — передачей; на 0 ПЗ призванный исчезает, в сцене он выбывает */
async function changeSheetCompanionHp(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	applied: {total: number; parts: DamagePart[]},
	context: DamageContext,
) {
	target.hp = Math.max(0, (target.hp ?? 0) - applied.total);
	await sendToSheet(campaign, target, context.sourceName, 'damage', {
		title: context.title,
		total: applied.total,
		parts: applied.parts.map(({amount, type}) => ({amount, type})),
		crit: context.crit,
		companionKey: target.sheetCompanionKey,
		companionHp: target.hp,
		companionHpMax: target.hpMax,
	});
	if (target.hp === 0 && !target.defeated) {
		target.defeated = true;
		removeFromOrder(encounter, target.key, campaign.surpriseRule === 'skipTurn');
		await log(encounter, `${combatantTitle(target)} выбывает`);
	}
}

/** спутник компании на 0 ПЗ выбывает, как чудовище, если мастер не включил ему испытания против смерти */
export async function dropCompanionAtZero(encounter: Encounter, campaign: Campaign, target: EncounterCombatant) {
	if (target.kind !== 'companion' || target.hp !== 0 || target.deathSaves || target.defeated) return;
	target.defeated = true;
	removeFromOrder(encounter, target.key, campaign.surpriseRule === 'skipTurn');
	await log(encounter, `${combatantTitle(target)} выбывает`);
}

/**
 * ПЗ спутника: урон сначала снимает Временные ПЗ, лечение их не трогает; пишется и в сцену, и в спутника,
 * чтобы игрок видел их в бланке
 */
export async function changeCompanionHp(campaign: Campaign, target: EncounterCombatant, delta: number) {
	const companion = target.companionId ? await CampaignCompanion.findOne({where: {id: target.companionId}}) : null;
	let hp = target.hp ?? companion?.hp ?? 0;
	let tempHp = companion?.tempHp ?? 0;
	if (delta < 0) {
		const absorbed = Math.min(tempHp, -delta);
		tempHp -= absorbed;
		hp = Math.max(0, hp + delta + absorbed);
	} else hp = Math.min(target.hpMax ?? companion?.hpMax ?? hp + delta, hp + delta);
	target.hp = hp;
	if (companion) {
		companion.hp = hp;
		companion.tempHp = tempHp;
		await companion.save();
		await notifyCompanion(campaign);
	}
}

/** спутник изменился: бланки компании и мастер перечитывают его */
export async function notifyCompanion(campaign: Campaign) {
	const sheets = await CharacterSheet.find({where: {campaignId: campaign.id}, select: {id: true, userId: true}});
	publishCampaignChange([campaign.masterId, ...sheets.map((sheet) => sheet.userId)], campaign.id);
}

/** событие боя бланку: он применяет его сам, без вопроса, и показывает пуш */
async function sendToSheet(
	campaign: Campaign,
	target: EncounterCombatant,
	fromName: string,
	kind: 'damage' | 'healing' | 'condition' | 'effectEnd',
	payload: object,
) {
	const sheetId = target.sheetId || target.ownerSheetId;
	if (!sheetId) return;
	const sheet = await CharacterSheet.findOne({where: {id: sheetId}, select: {id: true, userId: true}});
	if (!sheet) return;
	await CampaignTransfer.create({
		campaignId: campaign.id,
		fromName,
		toSheetId: sheet.id,
		kind,
		payload,
		status: 'pending',
	}).save();
	publishCampaignChange([sheet.userId, campaign.masterId], campaign.id);
}

const saveTitle = (save: SaveContext) => `испытание ${ABILITY_GENITIVE[save.ability]}, СЛ ${save.dc}`;

/** испытание: чудовище бросает за кадром, персонажу уходит окно; урон по итогу */
export async function resolveSave(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	save: SaveContext,
) {
	const isCompanion = target.kind === 'companion' && !!target.ownerSheetId;
	if (target.kind === 'character' || isCompanion) {
		recordSave(encounter, save, target, {status: 'pending'});
		await createRequest(encounter, campaign, 'save', target.key, {
			title: save.title,
			sourceName: save.sourceName,
			ability: save.ability,
			dc: save.dc,
			save,
			...(isCompanion
				? {
						companionName: combatantTitle(target),
						bonus: saveBonusOf(target, save.ability),
						autoFail: autoFailsSave(save.ability, target.conditions),
						disadvantage: hasSaveDisadvantage(save.ability, target.conditions),
					}
				: null),
		});
		return;
	}
	const bonus = saveBonusOf(target, save.ability);
	const autoFail = autoFailsSave(save.ability, target.conditions);
	const effects = saveEffects(target, save.ability);
	const advantages = target.saveAdvantages || [];
	const resists =
		(!!save.magic && advantages.includes('magic')) ||
		(save.conditions || []).some((condition) => advantages.includes(condition));
	const hasDisadvantage =
		hasSaveDisadvantage(save.ability, target.conditions) || effects.disadvantage || !!save.disadvantage;
	const hasAdvantage = effects.advantage || resists;
	const rolledSave = rollSave(bonus, hasDisadvantage, hasAdvantage);
	const roll = {...rolledSave, total: rolledSave.total - effects.penalty + effects.bonus};
	const rollMode = hasDisadvantage === hasAdvantage ? '' : hasDisadvantage ? ', с помехой' : ', с преимуществом';
	const rolled = autoFail
		? 'автоматический провал'
		: `${roll.total} (на кости ${roll.natural}${rollMode}${effects.penalty ? `, −${effects.penalty} от эффекта` : ''}${
				effects.bonus ? `, +${effects.bonus} от эффекта` : ''
			})`;
	await settleSaveRoll(encounter, campaign, target, save, roll.total, rolled, autoFail);
}

/**
 * итог испытания цели известен; проваленное — сначала ответы цели и союзников (Полезное предчувствие, Всплеск
 * изобретательности), затем Легендарная устойчивость существа, затем урон и состояния. askResponders = false — ответы
 * уже собраны
 */
export async function settleSaveRoll(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	save: SaveContext,
	total: number,
	rolled: string,
	autoFail: boolean,
	askResponders = true,
) {
	const success = !autoFail && total >= save.dc;
	if (!success && !autoFail && askResponders) {
		const responders = await respondersFor(encounter, 'save', target, snapshotOf);
		if (responders.length) {
			recordSave(encounter, save, target, {status: 'pending', rolled});
			await askReactions(encounter, campaign, responders, {
				stage: 'save',
				title: save.title,
				attackerName: save.sourceName,
				protectedKey: target.key,
				protectedName: combatantTitle(target),
				total,
				rolled,
				dc: save.dc,
				save,
			});
			await log(encounter, `${combatantTitle(target)}: ${saveTitle(save)} — ${rolled}, провал; ждём ответов`);
			return;
		}
	}
	if (!success && !autoFail && target.kind === 'monster') {
		const reroll = await rerollOf(target);
		if (reroll) {
			const again = rollSave(saveBonusOf(target, save.ability), false);
			spendTrait(target, reroll);
			await log(
				encounter,
				`${combatantTitle(target)}: ${saveTitle(save)} — ${rolled}, провал; ${reroll.title}: переброс — ${again.total}`,
			);
			return settleSaveRoll(
				encounter,
				campaign,
				target,
				save,
				again.total,
				`${again.total} (переброс, на кости ${again.natural})`,
				false,
				false,
			);
		}
	}
	if (!success && target.kind === 'monster' && (target.legendaryResistanceLeft || 0) > 0) {
		recordSave(encounter, save, target, {status: 'pending', rolled: `${rolled}, Легендарная устойчивость?`});
		await createRequest(encounter, campaign, 'legendaryResistance', target.key, {
			title: save.title,
			monsterName: combatantTitle(target),
			ability: save.ability,
			dc: save.dc,
			rolled,
			left: target.legendaryResistanceLeft,
			save,
		});
		await log(
			encounter,
			`${combatantTitle(target)}: ${saveTitle(save)} — ${rolled}, провал; Легендарная устойчивость?`,
		);
		return;
	}
	await finishSave(encounter, campaign, target, save, success, rolled);
}

export async function finishSave(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	save: SaveContext,
	success: boolean,
	rolled: string,
) {
	const evasion =
		save.ability === 'Dexterity' &&
		(target.kind === 'character'
			? !!(await snapshotOf(target))?.evasion
			: !!(await monsterPassive(target, 'evasion')));
	const share = saveDamageShare(success, save.halfOnSuccess, evasion, save.fullOnSuccess);
	const parts = scaleParts(save.parts, share);
	const note = `: ${saveTitle(save)} — ${rolled}, ${success ? 'успех' : 'провал'}${evasion ? ', Изворотливость' : ''}`;
	const context: SaveContext = success
		? {...save, targetKey: target.key, conditions: undefined, effects: undefined}
		: {...save, targetKey: target.key, effects: undefined};
	if (save.timerId) {
		const secondFail = success
			? undefined
			: encounter.timers?.find((candidate) => candidate.id === save.timerId)?.secondFail;
		await log(
			encounter,
			`${combatantTitle(target)}: ${save.title}${note}${success ? ' — эффект снят' : secondFail ? ' — второй провал' : ''}`,
		);
		if (success || secondFail) {
			for (const timer of takeTimers(encounter, (candidate) => candidate.id === save.timerId)) {
				await endTimer(encounter, campaign, timer, secondFail ? 'второй провал' : '');
			}
		}
		if (secondFail?.conditions.length) {
			await applyConditions(encounter, campaign, target, {
				...save,
				timerId: undefined,
				conditions: secondFail.conditions,
				conditionTimers: secondFail.conditionTimers,
			} as SaveContext);
		}
		return;
	}
	const status = success ? 'success' : 'fail';
	if (parts.every((part) => part.amount === 0)) {
		if (!success && save.effects?.length) await applyContextEffects(encounter, campaign, target, save);
		recordSave(encounter, save, target, {status, rolled, damage: 0});
		await log(encounter, `${save.sourceName} → ${combatantTitle(target)}: ${save.title}${note} — урона нет`);
		if (context.conditions?.length) await applyConditions(encounter, campaign, target, context);
		return;
	}
	recordSave(encounter, save, target, {status, rolled});
	const delivery = await deliverDamage(
		encounter,
		campaign,
		target,
		parts,
		context,
		{
			contextForQuestion: (current) =>
				!success && save.effects?.length ? {...current, effects: save.effects} : current,
			beforeImmediate: async () => {
				if (!success && save.effects?.length) await applyContextEffects(encounter, campaign, target, save);
			},
		},
		note,
	);
	if (!delivery.pending && delivery.applied) recordSaveDamage(encounter, context, delivery.applied);
}

/** невосприимчивость к состояниям на время: Умиротворение, Аура верности; магический сон — Наследие фей, Транс */
async function conditionImmunities(target: EncounterCombatant, context: DamageContext) {
	const immune = new Set(
		(target.effects || [])
			.filter((effect) => effect.kind === 'immuneConditions')
			.flatMap((effect) => effect.conditions || []),
	);
	const magic = 'magic' in context && !!(context as SaveContext).magic;
	if (magic && (context.conditions || []).includes('Unconscious')) {
		const sleepless =
			target.kind === 'character'
				? !!(await snapshotOf(target))?.immuneMagicSleep
				: !!(await monsterPassive(target, 'immuneMagicSleep'));
		if (sleepless) immune.add('Unconscious');
	}
	return immune;
}

/** Неукротимость существа, если ещё есть использования: проваленное испытание перебрасывается */
async function rerollOf(target: EncounterCombatant) {
	const trait = await monsterPassive(target, 'rerollFailedSave');
	if (!trait) return undefined;
	const perDay = Number(trait.props.perDay) || 1;
	const used = target.spentTraits?.find((spent) => spent.id === trait.id)?.used || 0;
	return used < perDay ? {id: trait.id, title: trait.title.replace(/\s*\(.*\)$/, ''), perDay} : undefined;
}

/** черта потрачена: «N в день» */
function spendTrait(target: EncounterCombatant, trait: {id: string; title: string; perDay: number}) {
	const spent = target.spentTraits || [];
	const current = spent.find((candidate) => candidate.id === trait.id);
	target.spentTraits = current
		? spent.map((candidate) => (candidate.id === trait.id ? {...candidate, used: candidate.used + 1} : candidate))
		: [...spent, {id: trait.id, title: trait.title, perDay: trait.perDay, used: 1}];
}

/**
 * ход закончился: существо с отрубаемыми конечностями (Безобразные конечности тролля), если Окровавлено и получило за ход
 * достаточно урона нужного вида, теряет конечность — +1 Утомление, а конечность встаёт в бой сразу после него
 */
export async function severLimbs(encounter: Encounter, campaign: Campaign) {
	for (const combatant of [...encounter.combatants]) {
		const taken = combatant.turnDamage;
		combatant.turnDamage = undefined;
		if (!taken || combatant.kind !== 'monster' || combatant.defeated || combatant.outOfCombat) continue;
		if (!isBloodied(combatant)) continue;
		const trait = await monsterPassive(combatant, 'severLimb');
		const rule = trait?.props.severLimb;
		if (!trait || (taken[rule.damageType] || 0) < (Number(rule.threshold) || 0)) continue;
		const perDay = Number(trait.props.perDay) || 0;
		const used = combatant.spentTraits?.find((spent) => spent.id === trait.id)?.used || 0;
		if (perDay && used >= perDay) continue;
		if (perDay) spendTrait(combatant, {id: trait.id, title: trait.title, perDay});
		combatant.exhaustion = (combatant.exhaustion || 0) + 1;
		combatant.limbsLost = (combatant.limbsLost || 0) + 1;
		const limb = rule.monster ? await addLimb(encounter, campaign, combatant, String(rule.monster)) : undefined;
		await log(
			encounter,
			`${combatantTitle(combatant)}: ${trait.title.replace(/\s*\(.*\)$/, '')} — конечность отрублена, Утомление ${
				combatant.exhaustion
			}${limb ? `; ${combatantTitle(limb)} действует сразу после него` : ''}`,
		);
	}
}

/** отрубленная конечность — отдельное существо на стороне хозяина, в порядке сразу за ним */
async function addLimb(encounter: Encounter, campaign: Campaign, owner: EncounterCombatant, monsterId: string) {
	const monster = await Monster.findOne({where: {id: monsterId}, relations: {token: true}});
	if (!monster) return undefined;
	const already = encounter.combatants.filter((combatant) => combatant.monsterId === monster.id).length;
	const limb = monsterCombatant(monster, {
		groupKey: randomUUID(),
		name: monster.title,
		number: already + 1,
		hidden: owner.hidden,
		attitude: owner.attitude,
		team: teamOf(owner),
		initiative: owner.initiative,
		initiativeBonus: owner.initiativeBonus,
		hp: monsterHitPoints(monster.hp, campaign.rollMonsterHp),
	});
	encounter.combatants = [...encounter.combatants, limb];
	if (encounter.status === 'active') insertAfter(encounter, limb.key, owner.key);
	return limb;
}

/** названия состояний как на сайте */
const CONDITION_TITLES: Record<string, string> = {
	Blinded: 'Слепота',
	Charmed: 'Обворожение',
	Deafened: 'Глухота',
	Frightened: 'Испуг',
	Grappled: 'Захват',
	Incapacitated: 'Выход из строя',
	Invisible: 'Невидимость',
	Paralyzed: 'Паралич',
	Petrified: 'Окаменение',
	Poisoned: 'Отравление',
	Prone: 'Распластанность',
	Restrained: 'Обездвиженность',
	Stunned: 'Шок',
	Unconscious: 'Без сознания',
};

/** своё состояние вне справочника приходит своим названием: «Горит», «Удушье» */
const isCustomCondition = (condition: string) => /^[А-ЯЁ][А-ЯЁа-яё ,()-]{1,39}$/.test(condition);

const conditionTitle = (condition: string) => CONDITION_TITLES[condition] || condition;

const isGrappled = (condition: string) => condition.toLowerCase() === 'grappled';

/** цель захватили с известным источником: запоминаем держащего — атаки по нему захваченный совершает без помехи */
function holdGrapple(target: EncounterCombatant, sourceKey: string | undefined) {
	if (!sourceKey || sourceKey === target.key) return;
	target.grappledBy = [...new Set([...(target.grappledBy || []), sourceKey])];
}

/** Захвата на цели больше нет: держащие забываются */
export function syncGrappledBy(combatant: EncounterCombatant) {
	if (!combatant.grappledBy?.length) return;
	if (combatant.grapplePending) return;
	if (combatant.conditions.some(isGrappled)) return;
	combatant.grappledBy = undefined;
}

/** состояния на цель: у существа мастера — сразу, персонажу — событием, бланк применяет его сам */
export async function applyConditions(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	context: DamageContext,
) {
	const immune = await conditionImmunities(target, context);
	const offered = (context.conditions || []).filter(
		(condition) => CONDITION_TITLES[condition] || isCustomCondition(condition),
	);
	const conditions = offered.filter((condition) => !immune.has(condition));
	const resisted = offered.filter((condition) => immune.has(condition));
	if (resisted.length) {
		await log(
			encounter,
			`${combatantTitle(target)}: невосприимчивость — ${resisted.map(conditionTitle).join(', ')} (${context.title})`,
		);
	}
	if (!conditions.length) return;
	if (target.kind !== 'character') target.conditions = [...new Set([...target.conditions, ...conditions])];
	else await sendToSheet(campaign, target, context.sourceName, 'condition', {title: context.title, conditions});
	if (conditions.some(isGrappled)) {
		if (target.kind === 'character') target.grapplePending = true;
		holdGrapple(target, context.sourceKey);
	}
	const switched = addConditionTimers(encounter, target, context, conditions);
	await log(encounter, `${combatantTitle(target)}: ${conditions.map(conditionTitle).join(', ')} (${context.title})`);
	for (const text of switched) await log(encounter, text);
}

/** таймеры состояний от черты: одинаково кончающиеся состояния — одним таймером, чтобы испытание повторялось один раз */
function addConditionTimers(
	encounter: Encounter,
	target: EncounterCombatant,
	context: DamageContext,
	conditions: string[],
) {
	const save = 'ability' in context ? (context as SaveContext) : undefined;
	const switched: string[] = [];
	const groups = new Map<string, ConditionTimerInput[]>();
	const inputs = (context.conditionTimers || []).map((input) => ({...input, onEnd: cleanOnEnd(input.onEnd)}));
	for (const input of inputs) {
		if (!conditions.includes(input.condition) || input.turns < 1) continue;
		const isSourceBound = input.boundary.startsWith('source');
		if (isSourceBound && !context.sourceKey) continue;
		const key = [
			input.boundary,
			input.turns,
			!!input.repeatSave,
			!!input.endOnDamage,
			input.endOnAction?.join(),
			input.sheetKey,
			!!input.whileGrappled,
			!!input.noHealing,
			!!input.switchTeam,
			input.secondFail ? JSON.stringify(input.secondFail) : '',
			input.escape ? JSON.stringify(input.escape) : '',
			input.onEnd ? JSON.stringify(input.onEnd) : '',
		].join(':');
		groups.set(key, [...(groups.get(key) || []), input]);
	}
	const added: EncounterTimer[] = [...groups.values()].map((inputs) => {
		const [first] = inputs;
		const titles = inputs.map((input) => conditionTitle(input.condition)).join(', ');
		const healingBlock = first.noHealing
			? {id: randomUUID(), kind: 'noHealing', title: context.title, sourceKey: context.sourceKey}
			: undefined;
		if (healingBlock) target.effects = [...(target.effects || []), healingBlock];
		const source = first.switchTeam
			? encounter.combatants.find((combatant) => combatant.key === context.sourceKey)
			: undefined;
		const teamSwitch = source
			? {id: randomUUID(), kind: 'team', set: teamOf(source), title: context.title, sourceKey: context.sourceKey}
			: undefined;
		if (teamSwitch) {
			target.effects = [...(target.effects || []), teamSwitch];
			switched.push(`${combatantTitle(target)} переходит в команду ${teamSwitch.set} (${context.title})`);
		}
		const effectIds: string[] = [healingBlock?.id, teamSwitch?.id].flatMap((id) => (id ? [id] : []));
		return {
			id: randomUUID(),
			targetKey: target.key,
			sourceKey: context.sourceKey,
			title: `${titles} (${context.title})`,
			boundary: first.boundary,
			turns: Math.min(100, Math.round(first.turns)),
			conditions: inputs.map((input) => input.condition),
			repeatSave: !!(first.repeatSave && save),
			endOnDamage: !!first.endOnDamage,
			endOnAction: actionsOf(first.endOnAction),
			saveAbility: first.repeatSave ? save?.ability : undefined,
			saveDc: first.repeatSave ? save?.dc : undefined,
			saveDisadvantage: (first.repeatSave && save?.disadvantage) || undefined,
			sheetKey: first.sheetKey?.slice(0, 255) || undefined,
			whileGrappled: first.whileGrappled || undefined,
			escape: escapeOf(first.escape, save),
			secondFail: first.secondFail
				? {
						conditions: first.secondFail.conditions.slice(0, 10),
						conditionTimers: first.secondFail.conditionTimers?.slice(0, 10),
					}
				: undefined,
			effectIds: effectIds.length ? effectIds : undefined,
			onEnd: first.onEnd ? {...first.onEnd, title: context.title} : undefined,
		};
	});
	if (added.length) encounter.timers = [...(encounter.timers || []), ...added];
	return switched;
}

/** освобождение для таймера: СЛ 0 — СЛ испытания, наложившего состояние; без СЛ — освобождения нет */
function escapeOf(escape: TimerEscape | undefined, save: SaveContext | undefined): TimerEscape | undefined {
	if (!escape || !isAbility(escape.ability)) return undefined;
	const dc = escape.dc > 0 ? escape.dc : save?.dc;
	if (!dc) return undefined;
	const small = (value: number | undefined) =>
		typeof value === 'number' && value > 0 ? Math.min(100, Math.round(value)) : undefined;
	return {
		ability: escape.ability,
		skill: escape.skill?.slice(0, 32) || undefined,
		dc: Math.min(40, dc),
		breakAc: small(escape.breakAc),
		breakHp: small(escape.breakHp),
	};
}

/** действия, от которых кончается эффект на самом действующем */
export type TimerAction = 'attack' | 'castSpell' | 'dealDamage';

const TIMER_ACTIONS: TimerAction[] = ['attack', 'castSpell', 'dealDamage'];

const ACTION_REASONS: Record<TimerAction, string> = {
	attack: 'атаковал',
	castSpell: 'сотворил заклинание',
	dealDamage: 'нанёс урон',
};

const actionsOf = (raw: unknown) => {
	const actions = (Array.isArray(raw) ? raw : []).filter((action): action is TimerAction =>
		TIMER_ACTIONS.includes(action),
	);
	return actions.length ? actions : undefined;
};

/** участник атаковал, сотворил заклинание или нанёс урон: кончаются эффекты, которые от этого слетают — Невидимость */
export async function endOnAction(encounter: Encounter, campaign: Campaign, key: string, action: TimerAction) {
	const ended = takeTimers(encounter, (timer) => timer.targetKey === key && !!timer.endOnAction?.includes(action));
	for (const timer of ended) {
		await endTimer(encounter, campaign, timer, ACTION_REASONS[action]);
		if (timer.sourceKey && timer.sheetKey) await endSpell(encounter, campaign, timer.sourceKey, timer.sheetKey);
	}
}

/**
 * заклинание кончилось раньше срока (Невидимость слетела): у заклинателя кончается Концентрация, на остальных целях —
 * эффекты этого заклинания, зоны убираются; персонажу-заклинателю бланк снимает заклинание сам
 */
async function endSpell(encounter: Encounter, campaign: Campaign, casterKey: string, sheetKey: string) {
	const caster = encounter.combatants.find((combatant) => combatant.key === casterKey);
	const own = takeTimers(
		encounter,
		(timer) => timer.targetKey === casterKey && !timer.sourceKey && timer.sheetKey === sheetKey,
	);
	for (const timer of own) await endTimer(encounter, campaign, timer, 'заклинание кончилось');
	const caused = takeTimers(encounter, (timer) => timer.sourceKey === casterKey && timer.sheetKey === sheetKey);
	for (const timer of caused) await endTimer(encounter, campaign, timer, 'заклинание кончилось');
	removeZones(encounter, (zone) => zone.sourceKey === casterKey && zone.sheetKey === sheetKey);
	syncAuraEffects(encounter);
	if (caster?.kind === 'character' && !own.length) {
		await sendToSheet(campaign, caster, MASTER_NAME, 'effectEnd', {title: 'Заклинание кончилось', sheetKey});
	}
}

const CONCENTRATION_PREFIX = 'Концентрация: ';

/** Концентрация существа мастера: таймер на нём самом с ключом заклинания, его ставит бланк чудовища */
const isConcentration = (timer: EncounterTimer, key: string) =>
	timer.targetKey === key &&
	!timer.sourceKey &&
	!!timer.sheetKey?.startsWith('spell:') &&
	timer.title.startsWith(CONCENTRATION_PREFIX);

/**
 * урон по существу с Концентрацией: выбыло — заклинание кончается вместе с эффектами на целях и зонами; иначе мастеру в
 * журнал — испытание Выносливости и его СЛ
 */
async function checkMonsterConcentration(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	damage: number,
) {
	if (damage <= 0) return;
	const held = (encounter.timers || []).filter((timer) => isConcentration(timer, target.key));
	if (!held.length) return;
	if (!target.defeated) {
		const title = held[0].title.slice(CONCENTRATION_PREFIX.length);
		const dc = concentrationDc(damage);
		const roll = rollSave(saveBonusOf(target, 'Constitution'), false);
		const kept = roll.total >= dc;
		await log(
			encounter,
			`${combatantTitle(target)}: Концентрация (${title}), испытание Выносливости СЛ ${dc} — ${roll.total} (на кости ${
				roll.natural
			}), ${kept ? 'сохраняет' : 'теряет'}`,
		);
		if (kept) return;
	}
	for (const timer of held) {
		takeTimers(encounter, (other) => other.id === timer.id);
		const caused = takeTimers(
			encounter,
			(other) => other.sourceKey === target.key && other.sheetKey === timer.sheetKey,
		);
		for (const other of caused) await endTimer(encounter, campaign, other, 'Концентрация прервана');
		removeZones(encounter, (zone) => zone.sourceKey === target.key && zone.sheetKey === timer.sheetKey);
		syncAuraEffects(encounter);
		await log(encounter, `${combatantTitle(target)}: ${timer.title} — прервана`);
	}
}

/** чьих испытаний Концентрации ждём: пока они не брошены, ход не передаётся */
export function assertNoPendingChecks(encounter: Encounter) {
	const waiting = encounter.combatants.filter((combatant) => concentrationQueue(combatant).length);
	if (!waiting.length) return;
	throw new GraphQLError(`Ждём испытания Концентрации: ${waiting.map(combatantTitle).join(', ')}`);
}

/** эффект кончился: у существа мастера состояния снимаются сразу, бланку уходит событие */
export async function endTimer(
	encounter: Encounter,
	campaign: Campaign,
	timer: EncounterTimer,
	reason = '',
	skipSheetEvent = false,
) {
	const target = encounter.combatants.find((combatant) => combatant.key === timer.targetKey);
	if (!target) return;
	const stillHeld = new Set(
		(encounter.timers || [])
			.filter((other) => other.targetKey === target.key)
			.flatMap((other) => other.conditions || []),
	);
	const conditions = (timer.conditions || []).filter((condition) => !stillHeld.has(condition));
	target.conditions = target.conditions.filter((condition) => !conditions.includes(condition));
	if (conditions.some(isGrappled)) {
		target.grapplePending = undefined;
		syncGrappledBy(target);
	}
	removeEffects(target, timer.effectIds);
	const sheetConditions = conditions.filter((condition) => !SERVER_MARKS.includes(condition));
	const ownSheetKey = timer.sourceKey ? undefined : timer.sheetKey;
	if (!skipSheetEvent && target.kind === 'character' && (sheetConditions.length || ownSheetKey)) {
		await sendToSheet(campaign, target, MASTER_NAME, 'effectEnd', {
			title: timer.title,
			conditions: sheetConditions,
			sheetKey: ownSheetKey,
		});
	}
	await log(encounter, `${combatantTitle(target)}: ${timer.title} — закончилось${reason ? ` (${reason})` : ''}`);
	if (timer.sheetKey && !timer.sourceKey) {
		removeZones(encounter, (zone) => zone.sourceKey === target.key && zone.sheetKey === timer.sheetKey);
		syncAuraEffects(encounter);
	}
	await applyTimerOnEnd(encounter, campaign, timer, target);
}

/** значение правила со стабильным порядком ключей: одинаковый JSON из разных источников получает один ключ */
const canonicalValue = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(canonicalValue);
	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value)
				.filter(([, item]) => item !== undefined)
				.sort(([first], [second]) => first.localeCompare(second))
				.map(([key, item]) => [key, canonicalValue(item)]),
		);
	}
	return value;
};

/** ключ одного эффекта на одной цели: у него бывают таймер бланка, таймер состояний и таймер эффектов */
function timerOnEndKey(timer: EncounterTimer) {
	const onEnd = timer.onEnd;
	if (!onEnd) return undefined;
	return JSON.stringify(
		canonicalValue([
			timer.targetKey,
			timer.sheetKey || '',
			onEnd.title || timer.title,
			onEnd.conditions || [],
			onEnd.effects || [],
		]),
	);
}

/** незакончившаяся часть того же эффекта на цели: последствия накладываются, когда кончается последняя */
function hasOnEndPart(encounter: Encounter, timer: EncounterTimer, onceKey: string) {
	return (encounter.timers || []).some(
		(candidate) =>
			candidate.id !== timer.id &&
			(!!candidate.conditions?.length || !!candidate.effectIds?.length) &&
			timerOnEndKey(candidate) === onceKey,
	);
}

/** последствия окончания эффекта: состояния и эффекты на цель до конца её следующего хода */
async function applyTimerOnEnd(
	encounter: Encounter,
	campaign: Campaign,
	timer: EncounterTimer,
	target: EncounterCombatant,
) {
	const onEnd = timer.onEnd;
	if (!onEnd) return;
	const conditions = (onEnd.conditions || []).slice(0, 10);
	const endTurns = encounter.active.includes(target.key) ? 2 : 1;
	const effects = (onEnd.effects || []).slice(0, 10).map((effect) => ({
		...effect,
		boundary: 'targetTurnEnd' as const,
		turns: endTurns,
	}));
	if (!conditions.length && !effects.length) return;
	const onceKey = timerOnEndKey(timer);
	if (!onceKey) return;
	if (encounter.onEndFired.includes(onceKey) || encounter.timers?.some((candidate) => candidate.onEndOf === onceKey))
		return;
	if (hasOnEndPart(encounter, timer, onceKey)) return;
	encounter.onEndFired = [...encounter.onEndFired, onceKey];
	const source = timer.sourceKey
		? encounter.combatants.find((combatant) => combatant.key === timer.sourceKey)
		: undefined;
	const before = new Set((encounter.timers || []).map((candidate) => candidate.id));
	await applyDirect(encounter, campaign, target, {
		title: onEnd.title || timer.title,
		sourceName: source ? combatantTitle(source) : MASTER_NAME,
		sourceKey: timer.sourceKey,
		crit: false,
		fromAttack: false,
		ignoreDefenses: true,
		conditions: conditions.length ? conditions : undefined,
		conditionTimers: conditions.map((condition) => ({
			condition,
			boundary: 'targetTurnEnd' as const,
			turns: endTurns,
		})),
		effects: effects.length ? effects : undefined,
	});
	for (const added of encounter.timers || []) {
		if (!before.has(added.id) && added.targetKey === target.key) added.onEndOf = onceKey;
	}
}

/**
 * зона сработала на участнике: урон бросается заново; с испытанием — как у заклинания, без — урон, состояния
 * и эффекты сразу; правило без полей — строкой в журнал
 */
export async function runZone(encounter: Encounter, campaign: Campaign, zone: EncounterZone, targetKey: string) {
	const target = encounter.combatants.find((combatant) => combatant.key === targetKey);
	if (!target || target.defeated || target.outOfCombat) return;
	if (zone.excludeSelf && target.key === zone.sourceKey) return;
	const source = encounter.combatants.find((combatant) => combatant.key === zone.sourceKey);
	const parts = (zone.damage || [])
		.map((part) => ({amount: rollZoneDamage(part.formula), type: part.type}))
		.filter((part) => part.amount > 0);
	const context: DamageContext = {
		title: zone.title,
		sourceName: source ? combatantTitle(source) : MASTER_NAME,
		sourceKey: zone.sourceKey,
		crit: false,
		fromAttack: false,
		ignoreDefenses: false,
		conditions: zone.conditions,
		conditionTimers: zone.conditionTimers,
		effects: zone.effects,
	};
	if (zone.manual) await log(encounter, `${combatantTitle(target)}: ${zone.title} — ${zone.manual}`);
	if (zone.save) {
		await resolveSave(encounter, campaign, target, {
			...context,
			ability: zone.save.ability,
			dc: zone.save.dc,
			parts,
			halfOnSuccess: zone.save.halfOnSuccess,
			magic: !zone.notMagic,
		});
	} else if (parts.length) {
		await deliverDamage(encounter, campaign, target, parts, context);
	} else {
		await applyDirect(encounter, campaign, target, context);
	}
}

/** захвативший выбыл, выведен из строя или покинул бой: его захваты кончаются; цель, которую больше никто не держит, освобождается */
async function endDefeatedGrapples(encounter: Encounter, campaign: Campaign) {
	for (const target of encounter.combatants) {
		for (const key of target.grappledBy || []) {
			const holder = encounter.combatants.find((combatant) => combatant.key === key);
			const reason = !holder
				? 'державшего нет в сцене'
				: holder.outOfCombat
					? `${combatantTitle(holder)} не в бою`
					: holder.defeated
						? `${combatantTitle(holder)} выбывает`
						: isIncapacitated(holder.conditions)
							? `${combatantTitle(holder)}: Выход из строя`
							: '';
			if (!reason) continue;
			const rest = (target.grappledBy || []).filter((other) => other !== key);
			target.grappledBy = rest.length ? rest : undefined;
			if (rest.length) continue;
			target.grapplePending = undefined;
			target.conditions = target.conditions.filter((condition) => !isGrappled(condition));
			if (target.kind === 'character') {
				await sendToSheet(campaign, target, MASTER_NAME, 'effectEnd', {
					title: 'Захват',
					conditions: ['Grappled'],
				});
			}
			await log(encounter, `${combatantTitle(target)}: Захват — закончился (${reason})`);
		}
	}
}

/**
 * после изменения сцены: истёкшие таймеры снимают эффекты, повторы испытаний уходят целям;
 * снятие может само сдвинуть ход (выбывший), поэтому по кругу, пока есть сработавшие
 */
/** захват кончился: состояния «пока Захвачена» снимаются вместе с ним */
export async function endReleasedGrapples(encounter: Encounter, campaign: Campaign) {
	const held = (encounter.timers || []).filter((timer) => timer.whileGrappled);
	for (const timer of held) {
		const target = encounter.combatants.find((combatant) => combatant.key === timer.targetKey);
		if (!target) continue;
		if (target.conditions.some(isGrappled) || target.grapplePending || target.grappledBy?.length) continue;
		for (const ended of takeTimers(encounter, (candidate) => candidate.id === timer.id)) {
			await endTimer(encounter, campaign, ended, 'захват кончился');
		}
	}
}

const TURN_TOOLS: TurnTools = {
	log,
	title: combatantTitle,
	giveTempHp: (campaign, target, amount, title) =>
		sendToSheet(campaign, target, MASTER_NAME, 'healing', {title, total: amount, tempHp: true}),
};

/** существо погибло (0 ПЗ и выбыло): мастеру — предложение применить черту «при смерти», Предсмертный взрыв */
async function offerDeathTraits(encounter: Encounter, campaign: Campaign) {
	for (const combatant of encounter.combatants) {
		if (combatant.kind !== 'monster' || !combatant.defeated || combatant.deathOffered || (combatant.hp ?? 0) > 0) {
			continue;
		}
		combatant.deathOffered = true;
		for (const trait of (await monsterPassives(combatant)).filter((one) => one.props.onDeath)) {
			await createRequest(encounter, campaign, 'reactionOffer', combatant.key, {
				traitId: trait.id,
				title: trait.title,
				monsterName: combatantTitle(combatant),
				toTrigger: false,
				onDeath: true,
				turn: `${encounter.round}:${encounter.turnIndex}`,
			});
			await log(encounter, `${combatantTitle(combatant)}: ${trait.title} — при смерти`);
		}
	}
}

/** правила хода тех, чьи ходы начались или кончились; выбывший от них может сам сдвинуть ход — по кругу */
async function runTurns(encounter: Encounter, campaign: Campaign) {
	for (let guard = 0; encounter.turnFired?.length && guard < 10; guard++) {
		const turns = encounter.turnFired;
		encounter.turnFired = [];
		for (const {key, edge} of turns) {
			await runTurnRules(encounter, campaign, key, edge, TURN_TOOLS);
			await offerTurnReactions(encounter, campaign, key, edge);
		}
	}
}

/** ответы чудовищ на начало или конец чужого хода: Тревожащий взгляд, Преследование — мастер проверяет условие сам */
async function offerTurnReactions(encounter: Encounter, campaign: Campaign, key: string, edge: 'Start' | 'End') {
	const mover = encounter.combatants.find((combatant) => combatant.key === key);
	if (!mover || mover.defeated || mover.outOfCombat) return;
	for (const monster of encounter.combatants) {
		if (monster.kind !== 'monster' || monster.key === key || monster.outOfCombat) continue;
		if (sameTeam(monster, mover)) continue;
		await offerReactions(encounter, campaign, monster, key, {on: edge === 'Start' ? 'turnStart' : 'turnEnd'});
	}
}

export async function settleTimers(encounter: Encounter, campaign: Campaign) {
	await runTurns(encounter, campaign);
	await offerDeathTraits(encounter, campaign);
	for (const combatant of encounter.combatants) {
		if (combatant.kind !== 'character') syncGrappledBy(combatant);
	}
	await endDefeatedGrapples(encounter, campaign);
	await endReleasedGrapples(encounter, campaign);
	await syncPassiveZones(encounter, snapshotOf);
	syncAuraEffects(encounter);
	for (let guard = 0; encounter.zoneFired?.length && guard < 10; guard++) {
		const fired = encounter.zoneFired;
		encounter.zoneFired = [];
		for (const {zoneId, targetKey} of fired) {
			const zone = encounter.zones?.find((candidate) => candidate.id === zoneId);
			if (zone) await runZone(encounter, campaign, zone, targetKey);
		}
	}
	for (let guard = 0; encounter.fired?.length && guard < 10; guard++) {
		const fired = encounter.fired;
		encounter.fired = [];
		for (const {timer, kind} of fired) {
			if (kind === 'expire') {
				await endTimer(encounter, campaign, timer);
				continue;
			}
			const target = encounter.combatants.find((combatant) => combatant.key === timer.targetKey);
			if (!target || target.defeated || !timer.saveAbility || !timer.saveDc) continue;
			const source = encounter.combatants.find((combatant) => combatant.key === timer.sourceKey);
			await resolveSave(encounter, campaign, target, {
				title: timer.title,
				sourceName: source ? combatantTitle(source) : MASTER_NAME,
				sourceKey: timer.sourceKey,
				crit: false,
				fromAttack: false,
				ignoreDefenses: false,
				ability: timer.saveAbility as AbilityName,
				dc: timer.saveDc,
				disadvantage: timer.saveDisadvantage,
				parts: [],
				halfOnSuccess: false,
				timerId: timer.id,
			});
		}
	}
	await endDefeatedGrapples(encounter, campaign);
	await endReleasedGrapples(encounter, campaign);
	await runTurns(encounter, campaign);
	syncAuraEffects(encounter);
}

/** чудовище может ответить на удар: мастеру уходит предложение, бой не ждёт */
export async function offerReactions(
	encounter: Encounter,
	campaign: Campaign,
	target: EncounterCombatant,
	triggerKey: string | undefined,
	event: ReactionEvent,
) {
	if (!triggerKey || triggerKey === target.key) return;
	const trigger = encounter.combatants.find((combatant) => combatant.key === triggerKey);
	for (const offer of await monsterReactionOffers(target, event)) {
		await createRequest(encounter, campaign, 'reactionOffer', target.key, {
			...offer,
			monsterName: combatantTitle(target),
			triggerKey,
			triggerName: trigger ? combatantTitle(trigger) : undefined,
			turn: `${encounter.round}:${encounter.turnIndex}`,
		});
	}
}
