import {randomInt, randomUUID} from 'crypto';
import type {ConditionTimerInput, Encounter} from '../entity/campaign/Encounter';
import {cleanEffects, EffectInput} from './combat-effects';
import {AbilityName, isAbility} from './combat-saves';

/**
 * зона заклинания в сцене: Духовные стражи, Лунный луч, Паутина. Карты нет — кто внутри, отмечают игрок и мастер;
 * сервер сам срабатывает при появлении, при входе и на границах ходов тех, кто внутри
 */
export type EncounterZone = {
	id: string;
	title: string;
	/** чья зона: заклинатель; его конец заклинания убирает зону */
	sourceKey?: string;
	/** заклинание заклинателя: `spell:<id>` */
	sheetKey?: string;
	triggers: ZoneTrigger[];
	insideKeys: string[];
	/** срабатывает на существе один раз за ход: any — при любом поводе, enter — ограничен только повторный вход */
	oncePerTurn?: 'any' | 'enter';
	/** на ком зона с oncePerTurn уже сработала в этом ходу; сбрасывается на границе хода */
	hitKeys?: string[];
	/** заклинатель внутри своей зоны не страдает: Духовные стражи */
	excludeSelf?: boolean;
	save?: {ability: AbilityName; dc: number; halfOnSuccess: boolean};
	/** урон бросается заново при каждом срабатывании */
	damage?: {formula: string; type?: string}[];
	conditions?: string[];
	conditionTimers?: ConditionTimerInput[];
	effects?: EffectInput[];
	/** что зона делает с местностью и что решают люди: «Труднопроходимая местность», «Сильно заслонена» */
	notes?: string[];
	/** правило, которое движок не считает: пишется в журнал при срабатывании */
	manual?: string;
	/** постоянная зона участника — аура или черта «в начале хода рядом»: создаёт и убирает сам бой */
	passiveKey?: string;
	/** аура: эффекты действуют на тех, кто внутри, пока они там */
	aura?: {to: 'allies' | 'enemies' | 'all'; self: boolean; effects: EffectInput[]};
	/** испытание зоны не против магии: Смрад — Устойчивость к магии не помогает */
	notMagic?: boolean;
	/** зона сама сдвигается в начале или конце хода заклинателя: бой напоминает в журнале */
	drift?: {distance: number; at: 'turnStart' | 'turnEnd'};
};

export type ZoneTrigger = 'created' | 'enter' | 'turnStart' | 'turnEnd';

const TRIGGERS: ZoneTrigger[] = ['created', 'enter', 'turnStart', 'turnEnd'];
const MAX_ZONES = 40;

const text = (value: unknown, length = 255) => (value == null ? undefined : String(value).slice(0, length));
const strings = (value: unknown, length = 64) =>
	Array.isArray(value) ? value.map((item) => String(item).slice(0, length)).slice(0, 20) : undefined;

/** зона из запроса: только известные поля */
export function cleanZone(raw: any, sourceKey?: string): EncounterZone {
	const save = raw?.save && isAbility(raw.save.ability) ? raw.save : undefined;
	return {
		id: randomUUID(),
		title: text(raw?.title) || 'Зона',
		sourceKey,
		sheetKey: text(raw?.sheetKey),
		triggers: (strings(raw?.triggers) || []).filter((trigger): trigger is ZoneTrigger =>
			TRIGGERS.includes(trigger as ZoneTrigger),
		),
		insideKeys: strings(raw?.insideKeys, 255) || [],
		excludeSelf: raw?.excludeSelf ? true : undefined,
		oncePerTurn: raw?.oncePerTurn === 'any' || raw?.oncePerTurn === 'enter' ? raw.oncePerTurn : undefined,
		save: save
			? {
					ability: save.ability,
					dc: Math.max(1, Math.min(40, Math.round(Number(save.dc) || 10))),
					halfOnSuccess: !!save.halfOnSuccess,
				}
			: undefined,
		damage: Array.isArray(raw?.damage)
			? raw.damage
					.slice(0, 5)
					.map((part: any) => ({formula: String(part.formula).slice(0, 32), type: text(part.type, 32)}))
			: undefined,
		conditions: strings(raw?.conditions),
		conditionTimers: Array.isArray(raw?.conditionTimers) ? raw.conditionTimers.slice(0, 10) : undefined,
		effects: cleanEffects(raw?.effects),
		notes: strings(raw?.notes, 255),
		manual: text(raw?.manual, 1000),
		drift:
			raw?.drift && (raw.drift.at === 'turnStart' || raw.drift.at === 'turnEnd')
				? {distance: Math.max(0, Math.min(300, Number(raw.drift.distance) || 0)), at: raw.drift.at}
				: undefined,
	};
}

/** бросок формулы урона зоны: «3d8», «2d4 + 1d6 + 3» */
export function rollZoneDamage(formula: string): number {
	let total = 0;
	for (const term of formula
		.replace(/\s+/g, '')
		.replace(/[−–]/g, '-')
		.match(/[+-]?[^+-]+/g) || []) {
		const sign = term.startsWith('-') ? -1 : 1;
		const body = term.replace(/^[+-]/, '');
		const dice = body.match(/^(\d*)d(\d+)$/i);
		if (dice) {
			for (let i = 0; i < Number(dice[1] || 1); i++) total += sign * randomInt(1, Number(dice[2]) + 1);
		} else if (/^\d+$/.test(body)) total += sign * Number(body);
	}
	return Math.max(0, total);
}

export function addZone(encounter: Encounter, zone: EncounterZone) {
	encounter.zones = [...(encounter.zones || []), zone].slice(-MAX_ZONES);
}

export function removeZones(encounter: Encounter, match: (zone: EncounterZone) => boolean) {
	if (!encounter.zones?.length) return;
	const kept = encounter.zones.filter((zone) => !match(zone));
	encounter.zones = kept.length ? kept : null;
}

/** сработает ли зона на существе сейчас: у зоны «один раз за ход» повод засчитывается, второй в том же ходу — нет */
export function claimZoneHit(zone: EncounterZone, key: string, trigger: ZoneTrigger): boolean {
	if (!zone.oncePerTurn || (zone.oncePerTurn === 'enter' && trigger !== 'enter')) return true;
	if (zone.hitKeys?.includes(key)) return false;
	zone.hitKeys = [...(zone.hitKeys || []), key];
	return true;
}

/** ход сменился: зоны «один раз за ход» снова срабатывают на всех */
export function resetZoneHits(encounter: Encounter) {
	for (const zone of encounter.zones || []) zone.hitKeys = undefined;
}

/** граница хода участника: зоны с ним внутри и таким поводом срабатывают после изменения сцены */
export function fireZones(encounter: Encounter, key: string, edge: 'Start' | 'End') {
	const trigger: ZoneTrigger = edge === 'Start' ? 'turnStart' : 'turnEnd';
	for (const zone of encounter.zones || []) {
		if (zone.triggers.includes(trigger) && zone.insideKeys.includes(key) && claimZoneHit(zone, key, trigger)) {
			(encounter.zoneFired ||= []).push({zoneId: zone.id, targetKey: key});
		}
	}
}
