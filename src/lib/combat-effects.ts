import {randomUUID} from 'crypto';
import type {Encounter, EncounterCombatant, EncounterTimer, TimerBoundary} from '../entity/campaign/Encounter';
import type {AbilityName} from './combat-saves';
import {rollFormula} from './monster-stats';

/**
 * эффект на участнике сцены: не состояние из справочника, а правило на время — Скорость 0, помеха к атакам,
 * −2 к КБ, нет ответных действий; note — заклинание без правила, только отметка «действует» (Магический доспех).
 * Поля как TargetEffect в dnd2 pages/sheets/character/model/combat-props.ts
 */
export type CombatantEffect = {
	id: string;
	kind: string;
	/** откуда: название заклинания или черты */
	title: string;
	sourceKey?: string;
	mode?: 'advantage' | 'disadvantage';
	rolls?: string[];
	ability?: string;
	skill?: string;
	die?: string;
	add?: number;
	set?: number;
	multiply?: number;
	once?: boolean;
	amount?: string | number;
	conditions?: string[];
	damageTypes?: string[];
};

/** правило эффекта без привязки к участнику и источнику */
export type EffectRule = Omit<CombatantEffect, 'id' | 'title' | 'sourceKey'>;

/** что цель получает, когда эффект кончается: состояния и эффекты до конца её следующего хода */
export type EffectOnEnd = {
	/** название исходного эффекта для журнала */
	title?: string;
	conditions?: string[];
	effects?: EffectRule[];
};

/** эффект от бланка или мастера: правило и когда оно кончится */
export type EffectInput = EffectRule & {
	boundary?: TimerBoundary;
	turns?: number;
	repeatSave?: boolean;
	endOnDamage?: boolean;
	sheetKey?: string;
	/** что цель получает, когда эффект кончается по любой причине */
	onEnd?: EffectOnEnd;
};

const KINDS = new Set([
	'speed',
	'noReactions',
	'noHealing',
	'ac',
	'rollMode',
	'rollPenalty',
	'actionLimit',
	'noVerbalSpells',
	'noInvisibility',
	'revealed',
	'weaponStuck',
	'attackedWithAdvantage',
	'attackedWithDisadvantage',
	'noOpportunityAttacks',
	'damagePenalty',
	'damageBonus',
	'resistance',
	'vulnerability',
	'noSpellcasting',
	'immuneConditions',
	'rollBonus',
	'tempHpEachTurn',
	'evasion',
	'deathWard',
	'noDamageOnSuccess',
	'immunity',
	'removeConditions',
	'instantDeath',
	'noAdvantageAgainst',
	'drain',
	'push',
	'pull',
	'note',
	'team',
	'extraAction',
]);
const BOUNDARIES = new Set(['targetTurnStart', 'targetTurnEnd', 'sourceTurnStart', 'sourceTurnEnd']);
const MAX_EFFECTS = 10;

const text = (value: unknown, length = 64) => (value == null ? undefined : String(value).slice(0, length));
const number = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : undefined);
const strings = (value: unknown) =>
	Array.isArray(value) ? value.map((item) => String(item).slice(0, 64)).slice(0, 10) : undefined;

/** эффекты из запроса: только известные виды и поля */
export function cleanEffects(raw: unknown): EffectInput[] {
	return (Array.isArray(raw) ? raw : [])
		.filter((item) => item && KINDS.has(item.kind))
		.slice(0, MAX_EFFECTS)
		.map((item) => ({
			kind: String(item.kind),
			mode: item.mode === 'advantage' || item.mode === 'disadvantage' ? item.mode : undefined,
			rolls: strings(item.rolls),
			ability: text(item.ability),
			skill: text(item.skill),
			die: text(item.die, 16),
			add: number(item.add),
			set: number(item.set),
			multiply: number(item.multiply),
			once: item.once ? true : undefined,
			amount: typeof item.amount === 'number' ? item.amount : text(item.amount, 16),
			conditions: strings(item.conditions),
			damageTypes: strings(item.damageTypes),
			boundary: BOUNDARIES.has(item.boundary) ? item.boundary : undefined,
			turns: number(item.turns),
			repeatSave: item.repeatSave ? true : undefined,
			endOnDamage: item.endOnDamage ? true : undefined,
			sheetKey: text(item.sheetKey, 255),
			onEnd: cleanOnEnd(item.onEnd),
		}));
}

/** последствия окончания из запроса: только состояния и известные эффекты; срок им задаёт сервер */
export function cleanOnEnd(raw: unknown): EffectOnEnd | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const input = raw as {title?: unknown; conditions?: unknown; effects?: unknown};
	const conditions = strings(input.conditions);
	const effects = cleanEffects(input.effects).map(
		({boundary, turns, repeatSave, endOnDamage, sheetKey, onEnd, ...rule}) => rule,
	);
	if (!conditions?.length && !effects.length) return undefined;
	return {
		title: text(input.title, 255),
		...(conditions?.length ? {conditions} : null),
		...(effects.length ? {effects} : null),
	};
}

const ROLLS: Record<string, string> = {
	attack: 'атаки',
	save: 'испытания',
	check: 'проверки',
	concentration: 'Концентрация',
	initiative: 'Инициатива',
};

/** эффект словами для журнала и подсказки: «Скорость 0», «помеха: атаки, испытания» */
export function describeEffect(
	effect: Pick<CombatantEffect, 'kind' | 'mode' | 'rolls' | 'die' | 'add' | 'set' | 'multiply' | 'amount'>,
) {
	const rolls = effect.rolls?.map((roll) => ROLLS[roll] || roll).join(', ');
	switch (effect.kind) {
		case 'speed':
			return effect.set != null
				? `Скорость ${effect.set}`
				: effect.multiply
					? effect.multiply > 1
						? `Скорость ×${effect.multiply}`
						: 'Скорость вдвое меньше'
					: `Скорость ${effect.add && effect.add > 0 ? '+' : ''}${effect.add ?? ''}`;
		case 'rollMode':
			return `${effect.mode === 'advantage' ? 'преимущество' : 'помеха'}${rolls ? `: ${rolls}` : ''}`;
		case 'rollPenalty':
			return `−${effect.die || Math.abs(effect.add || 0)}${rolls ? ` к броскам: ${rolls}` : ''}`;
		case 'ac':
			return `КБ ${effect.add && effect.add > 0 ? '+' : '−'}${Math.abs(effect.add || 0)}`;
		case 'noReactions':
			return 'нет ответных действий';
		case 'actionLimit':
			return 'только Действие или Бонусное действие';
		case 'attackedWithAdvantage':
			return 'атаки по нему с преимуществом';
		case 'attackedWithDisadvantage':
			return 'атаки по нему с помехой';
		case 'noHealing':
			return 'не восстанавливает ПЗ';
		case 'noSpellcasting':
			return 'не может творить заклинания';
		case 'noVerbalSpells':
			return 'нет заклинаний со Словесным компонентом';
		case 'noInvisibility':
			return 'Невидимость не помогает';
		case 'revealed':
			return 'местонахождение известно';
		case 'damagePenalty':
			return `урон −${effect.amount ?? ''}`;
		case 'damageBonus':
			return `урон +${effect.amount ?? ''}`;
		case 'immuneConditions':
			return 'невосприимчивость к состояниям';
		case 'tempHpEachTurn':
			return `${effect.amount ?? ''} Временных ПЗ в начале хода`;
		case 'rollBonus':
			return `+${effect.amount ?? ''}${rolls ? ` к броскам: ${rolls}` : ''}`;
		case 'evasion':
			return 'Изворотливость';
		case 'deathWard':
			return 'Защита от смерти';
		case 'noDamageOnSuccess':
			return 'нет урона при успешном испытании';
		case 'immunity':
			return 'невосприимчивость к урону';
		case 'removeConditions':
			return 'снимает состояния';
		case 'drain':
			return 'высасывание жизни';
		case 'push':
			return `толкает на ${effect.amount ?? ''} футов`;
		case 'pull':
			return `подтягивает на ${effect.amount ?? ''} футов`;
		case 'instantDeath':
			return `мгновенная смерть при ${effect.amount ?? ''} ПЗ и меньше`;
		case 'note':
			return 'действует';
		case 'team':
			return `команда ${effect.set ?? ''}`;
		case 'extraAction':
			return 'дополнительное Действие в ходу';
		default:
			return effect.kind;
	}
}

/**
 * эффекты на цель: правила вешаются на участника, их окончание — таймерами по тем же правилам, что у состояний;
 * без таймера эффект снимает мастер
 */
export function applyEffects(
	encounter: Encounter,
	target: EncounterCombatant,
	inputs: EffectInput[],
	context: {title: string; sourceKey?: string; saveAbility?: string; saveDc?: number; saveDisadvantage?: boolean},
): string[] {
	if (!inputs.length) return [];
	const groups = new Map<
		string,
		{timer?: Omit<EncounterTimer, 'id' | 'targetKey' | 'title'>; ids: string[]; texts: string[]}
	>();
	const added: CombatantEffect[] = [];
	for (const input of inputs) {
		const {boundary, turns, repeatSave, endOnDamage, sheetKey, onEnd, ...rule} = input;
		const effect: CombatantEffect = {...rule, id: randomUUID(), title: context.title, sourceKey: context.sourceKey};
		added.push(effect);
		const isSourceBound = boundary?.startsWith('source');
		const timed = boundary && turns && turns > 0 && !(isSourceBound && !context.sourceKey);
		const key = timed
			? [boundary, turns, !!repeatSave, !!endOnDamage, sheetKey, onEnd ? JSON.stringify(onEnd) : ''].join(':')
			: 'none';
		const group = groups.get(key) || {
			ids: [],
			texts: [],
			timer: timed
				? {
						sourceKey: context.sourceKey,
						boundary: boundary!,
						turns: Math.min(100, Math.round(turns!)),
						repeatSave: !!(repeatSave && context.saveAbility),
						endOnDamage: !!endOnDamage,
						saveAbility: repeatSave ? context.saveAbility : undefined,
						saveDc: repeatSave ? context.saveDc : undefined,
						saveDisadvantage: (repeatSave && context.saveDisadvantage) || undefined,
						sheetKey: sheetKey || undefined,
						onEnd: onEnd ? {...onEnd, title: context.title} : undefined,
					}
				: undefined,
		};
		group.ids.push(effect.id);
		group.texts.push(describeEffect(effect));
		groups.set(key, group);
	}
	target.effects = [...(target.effects || []), ...added];
	const timers: EncounterTimer[] = [...groups.values()]
		.filter((group) => group.timer)
		.map((group) => ({
			...group.timer!,
			id: randomUUID(),
			targetKey: target.key,
			title: `${context.title}: ${group.texts.join(', ')}`,
			effectIds: group.ids,
		}));
	if (timers.length) encounter.timers = [...(encounter.timers || []), ...timers];
	return added.map(describeEffect);
}

/** эффекты кончились: снимаются с участника */
export function removeEffects(target: EncounterCombatant, ids: string[] | undefined) {
	if (!ids?.length || !target.effects?.length) return;
	target.effects = target.effects.filter((effect) => !ids.includes(effect.id));
}

const appliesTo = (effect: CombatantEffect, roll: string, ability?: string) =>
	(!effect.rolls?.length || effect.rolls.includes(roll)) && (!effect.ability || effect.ability === ability);

/** число или кость эффекта: «+3», «1d4» */
const amountOf = (amount: string | number | undefined) =>
	typeof amount === 'number'
		? amount
		: amount && /^-?\d+$/.test(amount.trim())
			? Number(amount)
			: amount
				? (rollFormula(amount) ?? 0)
				: 0;

/** испытание участника с эффектами: преимущество, помеха и вычитаемые кости */
export function saveEffects(target: EncounterCombatant, ability: AbilityName) {
	const effects = (target.effects || []).filter((effect) => appliesTo(effect, 'save', ability));
	const advantage = effects.some((effect) => effect.kind === 'rollMode' && effect.mode === 'advantage');
	const disadvantage = effects.some((effect) => effect.kind === 'rollMode' && effect.mode === 'disadvantage');
	const penalty = effects
		.filter((effect) => effect.kind === 'rollPenalty')
		.reduce((sum, effect) => sum + (effect.die ? (rollFormula(effect.die) ?? 0) : Math.abs(effect.add || 0)), 0);
	const bonus = effects
		.filter((effect) => effect.kind === 'rollBonus')
		.reduce((sum, effect) => sum + amountOf(effect.amount), 0);
	return {advantage, disadvantage, penalty, bonus};
}

/** КБ с эффектами: Замедление — −2 */
export const acWithEffects = (target: EncounterCombatant, ac: number | null | undefined) =>
	ac == null
		? ac
		: ac +
			(target.effects || [])
				.filter((effect) => effect.kind === 'ac')
				.reduce((sum, effect) => sum + (effect.add || 0), 0);
