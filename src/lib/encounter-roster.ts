import {randomUUID} from 'crypto';
import {In} from 'typeorm';
import {Campaign} from '../entity/campaign/Campaign';
import {CampaignCompanion} from '../entity/campaign/CampaignCompanion';
import {Encounter, EncounterCombatant} from '../entity/campaign/Encounter';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {Monster} from '../entity/monster/Monster';
import {monsterSaveBonuses} from './combat-saves';
import {notifyEncounter, serialized} from './encounter-access';
import {insertIntoOrder, PLAYERS_TEAM, removeFromOrder, rollInitiative} from './encounter-engine';
import {monsterInitiativeBonus} from './monster-stats';

/** персонажи компании: новых добавить, ушедших из компании убрать */
export async function syncRoster(encounter: Encounter, skipRule = false) {
	const sheets = await CharacterSheet.find({where: {campaignId: encounter.campaignId}, order: {name: 'ASC'}});
	const sheetIds = new Set(sheets.map(({id}) => id));
	for (const gone of encounter.combatants.filter((c) => c.kind === 'character' && !sheetIds.has(c.sheetId!))) {
		removeFromOrder(encounter, gone.key, skipRule);
	}
	encounter.combatants = encounter.combatants.filter(
		(combatant) => combatant.kind !== 'character' || sheetIds.has(combatant.sheetId!),
	);
	for (const sheet of sheets) {
		const existing = encounter.combatants.find((combatant) => combatant.sheetId === sheet.id);
		if (existing) {
			existing.name = sheet.name || existing.name;
			continue;
		}
		encounter.combatants.push({
			key: randomUUID(),
			kind: 'character',
			sheetId: sheet.id,
			groupKey: sheet.id,
			name: sheet.name || 'Персонаж без имени',
			hidden: false,
			attitude: 'friendly',
			team: PLAYERS_TEAM,
			surprised: false,
			initiative: null,
			initiativeBonus: 0,
			bloodied: false,
			conditions: [],
			deathSaves: true,
			turnEnded: false,
			defeated: false,
		});
	}
	await syncCompanions(encounter, sheetIds, skipRule);
}

/** спутники, которых ведут игроки компании: свои ПЗ из спутника, остальное из блока параметров */
async function syncCompanions(encounter: Encounter, sheetIds: Set<string>, skipRule: boolean) {
	const companions = (await CampaignCompanion.find({where: {campaignId: encounter.campaignId}})).filter(
		(companion) => companion.ownerSheetId && sheetIds.has(companion.ownerSheetId),
	);
	const kept = new Set(companions.map(({id}) => id));
	const isKept = (combatant: EncounterCombatant) =>
		combatant.kind !== 'companion' ||
		(combatant.sheetCompanionKey ? sheetIds.has(combatant.ownerSheetId!) : kept.has(combatant.companionId!));
	for (const gone of encounter.combatants.filter((combatant) => !isKept(combatant))) {
		removeFromOrder(encounter, gone.key, skipRule);
	}
	encounter.combatants = encounter.combatants.filter((combatant) => isKept(combatant));
	for (const companion of companions) {
		const existing = encounter.combatants.find((combatant) => combatant.companionId === companion.id);
		if (existing) {
			Object.assign(existing, {
				name: companion.name,
				ownerSheetId: companion.ownerSheetId,
				hp: companion.hp,
				hpMax: companion.hpMax,
			});
			continue;
		}
		const monster = await Monster.findOne({where: {id: companion.monsterId}});
		const initiativeBonus = monster ? monsterInitiativeBonus(monster) : 0;
		const combatant: EncounterCombatant = {
			key: randomUUID(),
			kind: 'companion',
			monsterId: companion.monsterId,
			companionId: companion.id,
			ownerSheetId: companion.ownerSheetId,
			groupKey: companion.id,
			name: companion.name,
			tokenPath: companion.tokenPath,
			hidden: false,
			attitude: 'friendly',
			team: PLAYERS_TEAM,
			surprised: false,
			initiative: encounter.status === 'draft' ? null : rollInitiative(initiativeBonus, false),
			initiativeBonus,
			hp: companion.hp,
			hpMax: companion.hpMax,
			ac: companion.ac ?? monster?.ac,
			bloodied: false,
			conditions: companion.conditions || [],
			saveBonuses: monster ? monsterSaveBonuses(monster) : undefined,
			deathSaves: false,
			turnEnded: false,
			defeated: false,
		};
		encounter.combatants.push(combatant);
		if (encounter.status === 'active') insertIntoOrder(encounter, combatant.key);
	}
}

/**
 * состав идущей сцены компании поменялся: персонаж вошёл или вышел, спутника отдали другому — сцена обновляется
 * сама, мастеру ничего нажимать не нужно
 */
export async function refreshRunningEncounter(campaignId: string) {
	const running = await Encounter.findOne({where: {campaignId, status: In(['initiative', 'active'])}});
	if (!running) return;
	await serialized(running.id, async () => {
		const encounter = await Encounter.findOne({where: {id: running.id}});
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (!encounter || !campaign) return;
		await syncRoster(encounter, campaign.surpriseRule === 'skipTurn');
		encounter.version += 1;
		await encounter.save();
		await notifyEncounter(campaign, encounter.id);
	});
}
