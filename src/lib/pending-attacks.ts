import {Encounter, EncounterCombatant, PendingAttack} from '../entity/campaign/Encounter';

const MAX_PENDING = 10;
/** данные для окна бланка: бросок и выбор оружия, не больше */
const MAX_RESTORE_LENGTH = 8000;

export const isRestorable = (restore: unknown) =>
	restore != null && typeof restore === 'object' && JSON.stringify(restore).length <= MAX_RESTORE_LENGTH;

export function addPendingAttack(attacker: EncounterCombatant, attack: PendingAttack) {
	attacker.pendingAttacks = [...(attacker.pendingAttacks || []), attack].slice(-MAX_PENDING);
}

/** итог попадания после ответа цели: промах снимает атаку */
export function settlePendingAttack(encounter: Encounter, attackId: string, hit: boolean, crit: boolean) {
	for (const combatant of encounter.combatants) {
		const found = combatant.pendingAttacks?.find((attack) => attack.id === attackId);
		if (!found) continue;
		if (hit) Object.assign(found, {hit, crit});
		else dropFrom(combatant, attackId);
	}
}

/** урон нанесён или игрок отказался: атаки больше нет */
export function dropPendingAttack(encounter: Encounter, attackId: string) {
	let isFound = false;
	for (const combatant of encounter.combatants) {
		if (combatant.pendingAttacks?.some((attack) => attack.id === attackId)) {
			dropFrom(combatant, attackId);
			isFound = true;
		}
	}
	return isFound;
}

export const pendingOwner = (encounter: Encounter, attackId: string) =>
	encounter.combatants.find((combatant) => combatant.pendingAttacks?.some((attack) => attack.id === attackId));

function dropFrom(combatant: EncounterCombatant, attackId: string) {
	const rest = (combatant.pendingAttacks || []).filter((attack) => attack.id !== attackId);
	combatant.pendingAttacks = rest.length ? rest : undefined;
}
