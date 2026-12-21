import {GraphQLError} from 'graphql';
import {randomInt} from 'crypto';
import {freshEconomy} from '../entity/campaign/Encounter';
import {fireZones, resetZoneHits} from './combat-zones';
import type {Encounter, EncounterCombatant, EncounterSnapshot, EncounterTimer} from '../entity/campaign/Encounter';

const HISTORY_LIMIT = 20;
const LEGENDARY_BLOCKING = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];

/** Выход из строя, Шок, Паралич, Окаменение, Без сознания: ни действий, ни легендарных, ни ответных */
export const isIncapacitatedCombatant = (combatant: {conditions: string[]}) =>
	combatant.conditions.some((condition) => LEGENDARY_BLOCKING.includes(condition.toLowerCase()));

export const rollD20 = () => randomInt(1, 21);

/** бросок Инициативы: помеха у застигнутого врасплох по правилам 2024 */
export function rollInitiative(bonus: number, disadvantage: boolean) {
	const first = rollD20();
	const roll = disadvantage ? Math.min(first, rollD20()) : first;
	return roll + bonus;
}

const byKey = (encounter: Encounter) => new Map(encounter.combatants.map((combatant) => [combatant.key, combatant]));

/** участника ведёт игрок: персонаж и спутник с бланком владельца; существа и спутники без владельца ведёт мастер */
export const isPlayerSide = (combatant: EncounterCombatant) =>
	combatant.kind === 'character' || (combatant.kind === 'companion' && !!combatant.ownerSheetId);

export const PLAYERS_TEAM = 1;
export const ENEMIES_TEAM = 2;
/** враждебные ко всем: призванное существо, которое не слушается призвавшего */
export const WILD_TEAM = 3;
export const MAX_TEAM = 10;

export const cleanTeam = (value: unknown): number | undefined => {
	const team = Math.round(Number(value));
	return Number.isFinite(team) && team >= 1 && team <= MAX_TEAM ? team : undefined;
};

/**
 * команда участника: на время Подчинения — команда подчинившего (эффект team), иначе своя; у старых сцен без команды —
 * игроки и их спутники в 1, существа мастера по отношению: дружелюбные в 1, остальные во 2
 */
export function teamOf(combatant: EncounterCombatant): number {
	const switched = [...(combatant.effects || [])].reverse().find((effect) => effect.kind === 'team');
	const forced = cleanTeam(switched?.set);
	if (forced) return forced;
	if (combatant.team) return combatant.team;
	return isPlayerSide(combatant) || combatant.attitude === 'friendly' ? PLAYERS_TEAM : ENEMIES_TEAM;
}

export const sameTeam = (first: EncounterCombatant, second: EncounterCombatant) => teamOf(first) === teamOf(second);

/** порядок Инициативы: больше — раньше; при равенстве — больший бонус, потом персонажи, потом порядок добавления */
export function sortOrder(encounter: Encounter): string[] {
	const indexes = new Map(encounter.combatants.map((combatant, index) => [combatant.key, index]));
	return encounter.combatants
		.filter((combatant) => !combatant.defeated && !combatant.outOfCombat && combatant.initiative != null)
		.sort(
			(a, b) =>
				b.initiative! - a.initiative! ||
				b.initiativeBonus - a.initiativeBonus ||
				Number(isPlayerSide(b)) - Number(isPlayerSide(a)) ||
				(a.groupKey === b.groupKey ? (a.number || 0) - (b.number || 0) : 0) ||
				indexes.get(a.key)! - indexes.get(b.key)!,
		)
		.map(({key}) => key);
}

/** вставить участника, получившего Инициативу посреди боя, на его место по порядку */
export function insertIntoOrder(encounter: Encounter, key: string) {
	if (encounter.order.includes(key)) return;
	const sorted = sortOrder(encounter);
	const next = sorted.slice(sorted.indexOf(key) + 1).find((candidate) => encounter.order.includes(candidate));
	const position = next ? encounter.order.indexOf(next) : encounter.order.length;
	encounter.order.splice(position, 0, key);
	if (
		encounter.status === 'active' &&
		(position < encounter.turnIndex || (position === encounter.turnIndex && encounter.active.length > 0))
	) {
		encounter.turnIndex += 1;
	}
}

/** участник ходит сразу после другого: отрубленная конечность тролля; того нет в порядке — по Инициативе */
export function insertAfter(encounter: Encounter, key: string, afterKey: string) {
	if (encounter.order.includes(key)) return;
	const anchor = encounter.order.indexOf(afterKey);
	if (anchor < 0) return insertIntoOrder(encounter, key);
	const position = anchor + 1;
	encounter.order.splice(position, 0, key);
	if (position < encounter.turnIndex || (position === encounter.turnIndex && encounter.active.length > 0)) {
		encounter.turnIndex += 1;
	}
}

/** ход с позиции index: подряд идущие персонажи ходят вместе, существа мастера — по одному */
function unitAt(encounter: Encounter, index: number): string[] {
	const combatants = byKey(encounter);
	const first = combatants.get(encounter.order[index]);
	if (!first) return [];
	if (!isPlayerSide(first)) return [first.key];
	const keys: string[] = [];
	for (let i = index; i < encounter.order.length; i++) {
		const combatant = combatants.get(encounter.order[i]);
		if (!combatant || !isPlayerSide(combatant)) break;
		keys.push(combatant.key);
	}
	return keys;
}

function snapshot(encounter: Encounter): EncounterSnapshot {
	return JSON.parse(
		JSON.stringify({
			round: encounter.round,
			order: encounter.order,
			turnIndex: encounter.turnIndex,
			active: encounter.active,
			reopened: encounter.reopened,
			pause: encounter.pause,
			combatants: encounter.combatants,
			units: encounter.units,
			timers: encounter.timers,
		}),
	);
}

function beginUnit(encounter: Encounter, index: number, skipRule: boolean, guard = 0) {
	resetZoneHits(encounter);
	if (!encounter.order.length) {
		encounter.active = [];
		return;
	}
	if (index >= encounter.order.length) {
		encounter.round += 1;
		index = 0;
	}
	encounter.turnIndex = index;
	encounter.pause = null;
	const keys = unitAt(encounter, index);
	const combatants = byKey(encounter);
	encounter.active = keys;
	encounter.reopened = encounter.reopened.filter((key) => !keys.includes(key));
	for (const key of keys) {
		const combatant = combatants.get(key)!;
		combatant.turnEnded = skipRule && encounter.round === 1 && combatant.surprised;
		if (combatant.legendaryMax) combatant.legendaryLeft = combatant.legendaryMax;
		combatant.economy = freshEconomy();
		combatant.pendingAttacks = undefined;
		rollRecharges(combatant);
	}
	for (const key of keys) {
		passTimers(encounter, key, 'Start');
		fireZones(encounter, key, 'Start');
		(encounter.turnFired ||= []).push({key, edge: 'Start'});
	}
	encounter.history = [...encounter.history, snapshot(encounter)].slice(-HISTORY_LIMIT);
	if (keys.every((key) => combatants.get(key)!.turnEnded) && guard < encounter.order.length * 2) {
		finishUnit(encounter, skipRule, guard + 1);
	}
}

function finishUnit(encounter: Encounter, skipRule: boolean, guard = 0) {
	const combatants = byKey(encounter);
	const keys = encounter.active;
	for (const key of keys) {
		passTimers(encounter, key, 'End');
		fireZones(encounter, key, 'End');
		(encounter.turnFired ||= []).push({key, edge: 'End'});
	}
	resetZoneHits(encounter);
	const side: 'players' | 'master' = keys.some((key) => combatants.get(key) && isPlayerSide(combatants.get(key)!))
		? 'players'
		: 'master';
	encounter.units = [...encounter.units, {round: encounter.round, keys, side}].slice(-HISTORY_LIMIT);
	const next = encounter.turnIndex + keys.filter((key) => encounter.order.includes(key)).length;
	encounter.active = [];
	const candidateKeys = encounter.order.filter((key) => {
		const combatant = combatants.get(key)!;
		return (
			!keys.includes(key) &&
			(combatant.legendaryLeft || 0) > 0 &&
			!combatant.conditions.some((condition) => LEGENDARY_BLOCKING.includes(condition.toLowerCase()))
		);
	});
	if (candidateKeys.length && guard === 0) {
		encounter.pause = {kind: 'legendary', afterKeys: keys, candidateKeys};
		encounter.turnIndex = next;
		return;
	}
	beginUnit(encounter, next, skipRule, guard);
}

export function startCombat(encounter: Encounter, skipRule: boolean) {
	encounter.status = 'active';
	encounter.round = 1;
	encounter.order = sortOrder(encounter);
	encounter.units = [];
	encounter.history = [];
	encounter.reopened = [];
	for (const combatant of encounter.combatants) {
		combatant.turnEnded = false;
		combatant.economy = freshEconomy();
	}
	beginUnit(encounter, 0, skipRule);
}

/** участник закончил ход; когда закончили все, кто ходит сейчас, ход переходит дальше */
export function endTurn(encounter: Encounter, key: string, skipRule: boolean) {
	const combatant = byKey(encounter).get(key);
	if (!combatant) return;
	if (encounter.reopened.includes(key)) {
		combatant.turnEnded = true;
		encounter.reopened = encounter.reopened.filter((candidate) => candidate !== key);
		return;
	}
	if (!encounter.active.includes(key) || encounter.pause) return;
	combatant.turnEnded = true;
	const combatants = byKey(encounter);
	if (encounter.active.every((candidate) => combatants.get(candidate)!.turnEnded)) finishUnit(encounter, skipRule);
}

/** этот участник закончит ход последним из тех, кто ходит сейчас: ход перейдёт дальше */
export function endsUnit(encounter: Encounter, key: string) {
	if (encounter.pause || encounter.reopened.includes(key) || !encounter.active.includes(key)) return false;
	const combatants = byKey(encounter);
	return encounter.active.every((candidate) => candidate === key || combatants.get(candidate)!.turnEnded);
}

/** игрок передумал заканчивать ход, пока его ход ещё идёт */
export function undoEndTurn(encounter: Encounter, key: string) {
	const combatant = byKey(encounter).get(key);
	if (!combatant || !encounter.active.includes(key)) return false;
	combatant.turnEnded = false;
	return true;
}

/** вернуть ход игроку можно, пока после его хода ходили только существа мастера */
export function canReopen(encounter: Encounter, key: string) {
	const combatant = byKey(encounter).get(key);
	if (!combatant || !isPlayerSide(combatant) || encounter.active.includes(key) || encounter.reopened.includes(key)) {
		return false;
	}
	const lastOwn = encounter.units.map((unit) => unit.keys.includes(key)).lastIndexOf(true);
	if (lastOwn < 0) return false;
	const later = encounter.units.slice(lastOwn + 1);
	if (later.some((unit) => unit.side === 'players')) return false;
	const combatants = byKey(encounter);
	if (encounter.active.some((candidate) => isPlayerSide(combatants.get(candidate)!))) return false;
	return later.length > 0 || encounter.active.length > 0 || !!encounter.pause;
}

export function reopenTurn(encounter: Encounter, key: string) {
	const combatant = byKey(encounter).get(key)!;
	combatant.turnEnded = false;
	encounter.reopened = [...encounter.reopened, key];
}

/** мастер решил насчёт легендарного действия: потратить заряды или пропустить */
export function resolvePause(encounter: Encounter, skipRule: boolean, useKey?: string, cost = 1) {
	if (!encounter.pause) return;
	if (useKey && !encounter.pause.actingKey && encounter.pause.candidateKeys.includes(useKey)) {
		const combatant = byKey(encounter).get(useKey)!;
		if (isIncapacitatedCombatant(combatant)) throw new GraphQLError('Существо не может действовать');
		combatant.legendaryLeft = Math.max(0, (combatant.legendaryLeft || 0) - Math.max(1, cost));
	}
	beginUnit(encounter, encounter.turnIndex, skipRule);
}

/** чудовище начинает легендарное действие: заряды тратятся, пауза держится, пока мастер не закончит */
export function startLegendary(encounter: Encounter, key: string, cost = 1) {
	const pause = encounter.pause;
	if (!pause || !pause.candidateKeys.includes(key)) return false;
	if (pause.actingKey) return false;
	const combatant = byKey(encounter).get(key)!;
	if (isIncapacitatedCombatant(combatant)) return false;
	if ((combatant.legendaryLeft || 0) < Math.max(1, cost)) return false;
	combatant.legendaryLeft = (combatant.legendaryLeft || 0) - Math.max(1, cost);
	pause.actingKey = key;
	combatant.turnEnded = false;
	return true;
}

/** мастер сам передаёт ход дальше: игрок отошёл или существо ничего не делает */
export function skipUnit(encounter: Encounter, skipRule: boolean) {
	if (encounter.pause) return resolvePause(encounter, skipRule);
	const combatants = byKey(encounter);
	for (const key of encounter.active) combatants.get(key)!.turnEnded = true;
	finishUnit(encounter, skipRule);
}

/** выбывший убирается из порядка; если ходил он один, ход переходит дальше */
export function removeFromOrder(encounter: Encounter, key: string, skipRule: boolean) {
	const index = encounter.order.indexOf(key);
	if (index < 0) return;
	const wasActive = encounter.active.includes(key);
	encounter.order.splice(index, 1);
	dropTimers(encounter, key);
	encounter.reopened = encounter.reopened.filter((candidate) => candidate !== key);
	if (encounter.pause) {
		encounter.pause.candidateKeys = encounter.pause.candidateKeys.filter((candidate) => candidate !== key);
		if (index < encounter.turnIndex) encounter.turnIndex -= 1;
		if (!encounter.pause.candidateKeys.length) beginUnit(encounter, encounter.turnIndex, skipRule);
		return;
	}
	if (encounter.status !== 'active') return;
	if (index < encounter.turnIndex) encounter.turnIndex -= 1;
	if (!wasActive) return;
	encounter.active = encounter.active.filter((candidate) => candidate !== key);
	if (!encounter.active.length) beginUnit(encounter, encounter.turnIndex, skipRule);
	else {
		const combatants = byKey(encounter);
		if (encounter.active.every((candidate) => combatants.get(candidate)!.turnEnded))
			finishUnit(encounter, skipRule);
	}
}

/** мастер переставил участника в порядке Инициативы */
export function moveInOrder(encounter: Encounter, key: string, toIndex: number) {
	const from = encounter.order.indexOf(key);
	if (from < 0) return;
	const current = encounter.order[encounter.turnIndex];
	encounter.order.splice(from, 1);
	encounter.order.splice(Math.max(0, Math.min(toIndex, encounter.order.length)), 0, key);
	if (current && encounter.status === 'active') encounter.turnIndex = Math.max(0, encounter.order.indexOf(current));
}

/** откат к началу прошлого хода: всё, что изменилось в бою с тех пор, возвращается */
export function rollback(encounter: Encounter) {
	if (encounter.history.length < 2) return false;
	const history = encounter.history.slice(0, -1);
	const previous = history[history.length - 1];
	Object.assign(encounter, JSON.parse(JSON.stringify(previous)));
	encounter.history = history;
	resetZoneHits(encounter);
	return true;
}

export const isBloodied = (combatant: EncounterCombatant) =>
	combatant.hp != null && combatant.hpMax != null && combatant.hp <= combatant.hpMax / 2;

/** в начале хода чудовища: на d6 перезаряжаются потраченные способности «перезарядка N–6» */
function rollRecharges(combatant: EncounterCombatant) {
	if (!combatant.spentTraits?.length) return;
	combatant.spentTraits = combatant.spentTraits.flatMap((trait) => {
		if (trait.untilTurn) return [];
		if (!trait.recharge) return [trait];
		const roll = randomInt(1, 7);
		return roll >= trait.recharge ? [] : [{...trait, note: `перезарядка: ${roll}, не готово`}];
	});
}

/**
 * граница хода участника: таймеры «до начала/конца хода» убавляются, истёкшие уходят в fired;
 * в конце хода цели — повтор испытания, если эффект его требует
 */
function passTimers(encounter: Encounter, key: string, edge: 'Start' | 'End') {
	if (!encounter.timers?.length) return;
	const fired = (encounter.fired ||= []);
	const kept: EncounterTimer[] = [];
	for (const timer of encounter.timers) {
		const isTarget = timer.targetKey === key && timer.boundary === `targetTurn${edge}`;
		const isSource = timer.sourceKey === key && timer.boundary === `sourceTurn${edge}`;
		if (!isTarget && !isSource) {
			if (edge === 'End' && timer.repeatSave && timer.targetKey === key) fired.push({timer, kind: 'save'});
			kept.push(timer);
			continue;
		}
		const next = {...timer, turns: timer.turns - 1};
		if (next.turns <= 0 && edge === 'End' && next.secondFail && timer.targetKey === key) {
			/** таймер с «Вторым провалом» не кончается сам: в конце хода цели — повторное испытание */
			fired.push({timer: next, kind: 'save'});
			kept.push(next);
		} else if (next.turns <= 0) fired.push({timer: next, kind: 'expire'});
		else {
			if (edge === 'End' && timer.repeatSave && timer.targetKey === key) fired.push({timer: next, kind: 'save'});
			kept.push(next);
		}
	}
	encounter.timers = kept.length ? kept : null;
}

/** участник выбыл: его эффекты больше не нужны, а то, что держалось до его хода, кончается */
function dropTimers(encounter: Encounter, key: string) {
	if (!encounter.timers?.length) return;
	const fired = (encounter.fired ||= []);
	encounter.timers = encounter.timers.filter((timer) => {
		if (timer.targetKey === key) return false;
		if (timer.sourceKey === key && timer.boundary.startsWith('source')) {
			fired.push({timer, kind: 'expire'});
			return false;
		}
		return true;
	});
	if (!encounter.timers.length) encounter.timers = null;
}

/** снять таймер, не дожидаясь границы хода: успех повторного испытания, урон */
export function takeTimers(encounter: Encounter, match: (timer: EncounterTimer) => boolean): EncounterTimer[] {
	const taken = (encounter.timers || []).filter(match);
	if (taken.length) {
		const left = (encounter.timers || []).filter((timer) => !match(timer));
		encounter.timers = left.length ? left : null;
	}
	return taken;
}
