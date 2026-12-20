import {GraphQLError} from 'graphql';
import {Campaign} from '../entity/campaign/Campaign';
import {Encounter, EncounterCombatant} from '../entity/campaign/Encounter';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {publishEncounterChange} from './sheet-events';

/** изменения боя идут по очереди: одновременные удары по одному существу не теряются */
const queues = new Map<string, Promise<unknown>>();

export function serialized<T>(id: string, task: () => Promise<T>): Promise<T> {
	const previous = queues.get(id) || Promise.resolve();
	const next = previous.catch(() => undefined).then(task);
	queues.set(id, next);
	next.finally(() => queues.get(id) === next && queues.delete(id)).catch(() => undefined);
	return next;
}

export function findCombatant(encounter: Encounter, key: string): EncounterCombatant {
	const combatant = encounter.combatants.find((candidate) => candidate.key === key);
	if (!combatant) throw new GraphQLError('Участника нет в сцене');
	return combatant;
}

/** боевые изменения после конца сцены запрещены: повтор старого запроса не должен попасть по участникам */
export function assertEncounterNotFinished(encounter: Encounter) {
	if (encounter.status === 'finished') throw new GraphQLError('Сцена закончена');
}

/**
 * сцена с компанией и проверкой прав: who — 'master' или ключ участника, за которого действует игрок;
 * мастер может действовать за любого
 */
export async function loadEncounter(id: string, userId: string, who: string) {
	const encounter = await Encounter.findOne({where: {id}});
	if (!encounter) throw new GraphQLError('Сцена не найдена');
	const campaign = await Campaign.findOne({where: {id: encounter.campaignId}});
	if (!campaign) throw new GraphQLError('Компания не найдена');
	const isMaster = campaign.masterId === userId;
	if (!isMaster) {
		if (who === 'master') throw new GraphQLError('Это может только мастер');
		const combatant = findCombatant(encounter, who);
		const sheetId = combatant.sheetId || combatant.ownerSheetId;
		const sheet = sheetId ? await CharacterSheet.findOne({where: {id: sheetId, userId}}) : null;
		if (!sheet) throw new GraphQLError('Это не ваш персонаж');
	}
	return {encounter, campaign, isMaster};
}

export async function notifyEncounter(campaign: Campaign, encounterId: string) {
	const sheets = await CharacterSheet.find({where: {campaignId: campaign.id}, select: {userId: true}});
	publishEncounterChange([campaign.masterId, ...sheets.map((sheet) => sheet.userId)], campaign.id, encounterId);
}
