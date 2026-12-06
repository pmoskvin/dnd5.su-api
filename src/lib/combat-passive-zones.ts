import type {ConditionTimerInput, Encounter, EncounterCombatant, TimerBoundary} from '../entity/campaign/Encounter';
import type {CombatSnapshot} from '../entity/character/CharacterSheet';
import {CombatantEffect, cleanEffects, EffectInput} from './combat-effects';
import {EncounterZone} from './combat-zones';
import {isAbility} from './combat-saves';
import {isPlayerSide} from './encounter-engine';
import {monsterPassives} from './monster-passives';
import {randomUUID} from 'crypto';

/** аура персонажа из снимка бланка: формулы уже посчитаны, условия проверены */
export type SnapshotAura = {
	title: string;
	size: number;
	to: 'allies' | 'enemies' | 'all';
	self?: boolean;
	effects: EffectInput[];
};

/** состояние из разметки черты (ConditionApply в dnd2) в таймер сервера: границы хода, длительность, повтор испытания */
function timerOfApply(apply: any): ConditionTimerInput | undefined {
	const ends = apply?.ends;
	if (!ends) return undefined;
	const rounds = ends.duration
		? Number(ends.duration.amount || 1) *
			(ends.duration.unit === 'minute' ? 10 : ends.duration.unit === 'hour' ? 600 : 1)
		: 10;
	const repeatAt = ends.repeatSave?.at;
	const repeat = repeatAt === 'targetTurnEnd' || repeatAt === 'targetTurnStart';
	const base: {boundary: TimerBoundary; turns: number} | undefined = ends.at
		? {boundary: ends.at, turns: Math.max(1, Number(ends.turns) || 1)}
		: repeat
			? {boundary: repeatAt, turns: Math.min(100, rounds)}
			: ends.duration
				? {boundary: 'sourceTurnStart', turns: Math.min(100, rounds)}
				: undefined;
	if (!base) return undefined;
	return {
		condition: String(apply.condition),
		...base,
		repeatSave: repeat || undefined,
		endOnDamage: ends.onDamage || undefined,
	};
}

type ZoneSpec = Omit<EncounterZone, 'id' | 'insideKeys'> & {passiveKey: string; defaultInside: string[]};

/**
 * черты существа, срабатывающие на тех, кто рядом в начале их хода: Смрад, Мерзкая внешность — постоянная зона вокруг
 * существа; кто внутри, отмечает мастер
 */
async function monsterZoneSpecs(combatant: EncounterCombatant): Promise<ZoneSpec[]> {
	const specs: ZoneSpec[] = [];
	for (const trait of await monsterPassives(combatant)) {
		const turns: any[] = Array.isArray(trait.props.turn) ? trait.props.turn : [];
		turns.forEach((rule, index) => {
			const save = rule.save;
			if (rule.whose !== 'otherInArea' || !save || !isAbility(save.ability) || typeof save.dc !== 'number')
				return;
			const applies: any[] = save.fail?.conditions || [];
			const conditions = applies.filter((apply) => !apply.if).map((apply) => String(apply.condition));
			specs.push({
				passiveKey: `${combatant.key}:${trait.id}:turn:${index}`,
				title: trait.title.replace(/\s*\(.*\)$/, ''),
				sourceKey: combatant.key,
				triggers: [rule.at === 'turnEnd' ? 'turnEnd' : 'turnStart'],
				excludeSelf: true,
				save: {ability: save.ability, dc: save.dc, halfOnSuccess: !!save.success?.half},
				notMagic: true,
				damage: (save.fail?.damage || [])
					.filter((part: any) => !part.if && typeof part.type === 'string')
					.map((part: any) => ({formula: String(part.formula), type: part.type})),
				conditions: conditions.length ? conditions : undefined,
				conditionTimers: applies.flatMap((apply) => {
					const timer = timerOfApply(apply);
					return timer ? [timer] : [];
				}),
				manual: save.fail?.manual || save.success?.manual,
				notes: [],
				defaultInside: [],
			});
		});
	}
	return specs;
}

/** ауры персонажа из снимка: Аура защиты, Аура верности — кто внутри, отмечает игрок, носитель внутри сам */
function characterZoneSpecs(combatant: EncounterCombatant, snapshot: CombatSnapshot | null): ZoneSpec[] {
	return (snapshot?.auras || []).map((aura, index) => ({
		passiveKey: `${combatant.key}:aura:${index}:${aura.title}`,
		title: aura.title,
		sourceKey: combatant.key,
		triggers: [],
		notes: [aura.size ? `${aura.size} футов` : 'только носитель'],
		aura: {to: aura.to, self: !!aura.self, effects: aura.effects},
		defaultInside: aura.self ? [combatant.key] : [],
	}));
}

/**
 * постоянные зоны участников: ауры и черты «в начале хода существа рядом»; появляются сами, пока владелец в бою, и
 * исчезают, когда он выбыл. Кто внутри — сохраняется
 */
export async function syncPassiveZones(
	encounter: Encounter,
	snapshotOf: (combatant: EncounterCombatant) => Promise<CombatSnapshot | null>,
) {
	if (encounter.status !== 'active' && encounter.status !== 'initiative') return;
	const specs: ZoneSpec[] = [];
	for (const combatant of encounter.combatants) {
		if (combatant.defeated || combatant.outOfCombat) continue;
		if (combatant.kind === 'monster') specs.push(...(await monsterZoneSpecs(combatant)));
		if (combatant.kind === 'character') specs.push(...characterZoneSpecs(combatant, await snapshotOf(combatant)));
	}
	await syncPassiveEffects(encounter, snapshotOf);
	const wanted = new Map(specs.map((spec) => [spec.passiveKey, spec]));
	const zones = (encounter.zones || []).filter((zone) => !zone.passiveKey || wanted.has(zone.passiveKey));
	for (const spec of specs) {
		const {defaultInside, ...fields} = spec;
		const index = zones.findIndex((zone) => zone.passiveKey === spec.passiveKey);
		if (index >= 0) zones[index] = {...fields, id: zones[index].id, insideKeys: zones[index].insideKeys};
		else zones.push({...fields, id: randomUUID(), insideKeys: defaultInside});
	}
	encounter.zones = zones.length ? zones : null;
}

/** id постоянного эффекта из снимка бланка */
const PASSIVE_PREFIX = 'passive:';

/** постоянная защита персонажей из снимков — эффектами на участнике: её видят атакующие при выборе режима броска */
async function syncPassiveEffects(
	encounter: Encounter,
	snapshotOf: (combatant: EncounterCombatant) => Promise<CombatSnapshot | null>,
) {
	for (const combatant of encounter.combatants) {
		if (combatant.kind !== 'character') continue;
		const passive = ((await snapshotOf(combatant))?.passiveEffects || []).map((effect, index): CombatantEffect => ({
			id: `${PASSIVE_PREFIX}${index}`,
			kind: effect.kind,
			title: effect.title,
			sourceKey: combatant.key,
		}));
		const own = (combatant.effects || []).filter((effect) => !effect.id.startsWith(PASSIVE_PREFIX));
		const next = [...own, ...passive];
		if (next.length || combatant.effects?.length) combatant.effects = next.length ? next : undefined;
	}
}

/** id эффекта ауры: пересчитываются при каждом изменении сцены */
const AURA_PREFIX = 'aura:';

/**
 * зона без срабатываний и испытания, но с эффектами: Леденящий туман — Устойчивость к огню у всех внутри, пока они там
 */
function stillZoneAura(zone: EncounterZone): EncounterZone['aura'] {
	if (zone.triggers.length || zone.save || !zone.effects?.length) return undefined;
	return {to: 'all', self: !zone.excludeSelf, effects: zone.effects};
}

/** эффекты аур на тех, кто внутри: союзникам или противникам носителя, сам носитель — если аура и на него */
export function syncAuraEffects(encounter: Encounter) {
	const byKey = new Map(encounter.combatants.map((combatant) => [combatant.key, combatant]));
	const added = new Map<string, CombatantEffect[]>();
	for (const zone of encounter.zones || []) {
		const owner = zone.sourceKey ? byKey.get(zone.sourceKey) : undefined;
		const aura = zone.aura || stillZoneAura(zone);
		if (!aura || (!owner && aura.to !== 'all')) continue;
		for (const key of zone.insideKeys) {
			const target = byKey.get(key);
			if (!target || target.defeated) continue;
			if (key === owner?.key && !aura.self) continue;
			const isAlly = !!owner && isPlayerSide(target) === isPlayerSide(owner);
			if (key !== owner?.key && aura.to === 'allies' && !isAlly) continue;
			if (key !== owner?.key && aura.to === 'enemies' && isAlly) continue;
			const effects = cleanEffects(aura.effects).map(
				({boundary, turns, repeatSave, endOnDamage, sheetKey, ...rule}, index): CombatantEffect => ({
					...rule,
					id: `${AURA_PREFIX}${zone.id}:${index}`,
					title: zone.title,
					sourceKey: owner?.key || zone.sourceKey || '',
				}),
			);
			added.set(key, [...(added.get(key) || []), ...effects]);
		}
	}
	for (const combatant of encounter.combatants) {
		const own = (combatant.effects || []).filter((effect) => !effect.id.startsWith(AURA_PREFIX));
		const next = [...own, ...(added.get(combatant.key) || [])];
		if (next.length || combatant.effects?.length) combatant.effects = next.length ? next : undefined;
	}
}
