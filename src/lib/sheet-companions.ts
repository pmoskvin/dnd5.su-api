import {In} from 'typeorm';
import {Campaign} from '../entity/campaign/Campaign';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {Encounter, EncounterCombatant} from '../entity/campaign/Encounter';
import {Monster} from '../entity/monster/Monster';
import {monsterSaveBonuses} from './combat-saves';
import {notifyEncounter, serialized} from './encounter-access';
import {cleanTeam, insertIntoOrder, isBloodied, removeFromOrder, teamOf} from './encounter-engine';

/** спутник из бланка: дух из заклинания, фамильяр; ПЗ и КБ считает бланк */
export type SheetCompanionInput = {
	key: string;
	name: string;
	monsterId?: string;
	hp: number;
	hpMax: number;
	ac: number;
	/** своя команда: враждебные ко всем — 3; без неё — команда владельца */
	team?: number;
};

const MAX_COMPANIONS = 10;

export function cleanSheetCompanions(raw: unknown): SheetCompanionInput[] {
	const number = (value: unknown) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);
	return (Array.isArray(raw) ? raw : [])
		.filter((item) => item && typeof item.key === 'string' && item.key)
		.slice(0, MAX_COMPANIONS)
		.map((item) => ({
			key: String(item.key).slice(0, 255),
			name: String(item.name || 'Спутник').slice(0, 255),
			monsterId: item.monsterId ? String(item.monsterId).slice(0, 255) : undefined,
			hp: Math.max(0, number(item.hp)),
			hpMax: Math.max(1, number(item.hpMax)),
			ac: number(item.ac),
			team: cleanTeam(item.team),
		}));
}

export const sheetCompanionsOf = (encounter: Encounter, sheetId: string) =>
	encounter.combatants.filter((combatant) => combatant.sheetCompanionKey && combatant.ownerSheetId === sheetId);

/**
 * спутники бланка ходят на Инициативе владельца сразу после него: по правилам 2024 у призванного духа
 * Инициатива заклинателя; пока владелец не бросил — ждут вместе с ним
 */
export function placeSheetCompanions(encounter: Encounter, owner: EncounterCombatant) {
	for (const companion of sheetCompanionsOf(encounter, owner.sheetId!)) {
		const changed = companion.initiative !== owner.initiative;
		companion.initiative = owner.initiative ?? null;
		companion.initiativeBonus = owner.initiativeBonus;
		if (encounter.status !== 'active' || companion.defeated || companion.initiative == null) continue;
		if (changed) {
			const index = encounter.order.indexOf(companion.key);
			if (index >= 0) {
				encounter.order.splice(index, 1);
				if (index < encounter.turnIndex) encounter.turnIndex -= 1;
			}
		}
		insertIntoOrder(encounter, companion.key);
		if (encounter.active.includes(owner.key) && !encounter.active.includes(companion.key)) {
			encounter.active.push(companion.key);
			companion.turnEnded = false;
		}
	}
}

/** сцена получает спутников бланка из его снимка: новые входят за владельцем, распущенные уходят */
export async function applySheetCompanions(
	encounter: Encounter,
	sheetId: string,
	list: SheetCompanionInput[],
	skipRule: boolean,
) {
	const owner = encounter.combatants.find((combatant) => combatant.sheetId === sheetId);
	if (!owner) return false;
	const keyOf = (companionKey: string) => `${sheetId}:${companionKey}`;
	const wanted = new Set(list.map(({key}) => keyOf(key)));
	let changed = false;
	const gone = sheetCompanionsOf(encounter, sheetId).filter(({key}) => !wanted.has(key));
	for (const companion of gone) {
		removeFromOrder(encounter, companion.key, skipRule);
		encounter.combatants = encounter.combatants.filter(({key}) => key !== companion.key);
		changed = true;
	}
	if (gone.length) {
		await CombatRequest.update(
			{encounterId: encounter.id, targetKey: In(gone.map(({key}) => key)), status: 'pending'},
			{status: 'skipped'},
		);
	}
	for (const item of list) {
		const key = keyOf(item.key);
		const existing = encounter.combatants.find((combatant) => combatant.key === key);
		if (existing) {
			if (!existing.saveBonuses && item.monsterId) {
				const monster = await Monster.findOne({where: {id: item.monsterId}});
				if (monster) {
					existing.saveBonuses = monsterSaveBonuses(monster);
					changed = true;
				}
			}
			if (
				existing.hp !== item.hp ||
				existing.hpMax !== item.hpMax ||
				existing.ac !== item.ac ||
				existing.name !== item.name
			) {
				Object.assign(existing, {hp: item.hp, hpMax: item.hpMax, ac: item.ac, name: item.name});
				existing.bloodied = isBloodied(existing);
				changed = true;
			}
			continue;
		}
		const monster = item.monsterId ? await Monster.findOne({where: {id: item.monsterId}}) : null;
		encounter.combatants.push({
			key,
			kind: 'companion',
			saveBonuses: monster ? monsterSaveBonuses(monster) : undefined,
			sheetCompanionKey: item.key,
			ownerSheetId: sheetId,
			monsterId: item.monsterId,
			groupKey: key,
			name: item.name,
			hidden: false,
			attitude: 'friendly',
			team: item.team ?? teamOf(owner),
			surprised: false,
			initiative: null,
			initiativeBonus: owner.initiativeBonus,
			hp: item.hp,
			hpMax: item.hpMax,
			ac: item.ac,
			bloodied: false,
			conditions: [],
			deathSaves: false,
			turnEnded: false,
			defeated: false,
		});
		changed = true;
	}
	if (changed) placeSheetCompanions(encounter, owner);
	return changed;
}

/** снимок бланка пришёл: спутники переносятся в идущий бой компании */
export async function syncSheetCompanions(campaignId: string, sheetId: string, list: SheetCompanionInput[]) {
	const running = await Encounter.findOne({where: {campaignId, status: In(['initiative', 'active'])}});
	if (!running) return;
	await serialized(running.id, async () => {
		const encounter = await Encounter.findOne({where: {id: running.id}});
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (!encounter || !campaign) return;
		if (!(await applySheetCompanions(encounter, sheetId, list, campaign.surpriseRule === 'skipTurn'))) return;
		encounter.version += 1;
		await encounter.save();
		await notifyEncounter(campaign, encounter.id);
	});
}
