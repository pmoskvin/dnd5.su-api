import {randomUUID} from 'crypto';
import type {EncounterCombatant} from '../entity/campaign/Encounter';
import type {Monster} from '../entity/monster/Monster';
import {legendaryResistanceUses, monsterSaveAdvantages, monsterSaveBonuses} from './combat-saves';

/** чем участник отличается от остальных той же пачки: Инициатива, ПЗ, номер, видимость */
export type MonsterCombatantSeat = Pick<EncounterCombatant, 'groupKey' | 'name' | 'attitude' | 'initiativeBonus'> &
	Partial<Pick<EncounterCombatant, 'number' | 'hidden' | 'outOfCombat' | 'surprised' | 'initiative' | 'team'>> & {
		hp: number;
	};

/** участник сцены из чудовища: КБ, испытания, легендарные действия и сопротивление — из его статблока */
export function monsterCombatant(monster: Monster, seat: MonsterCombatantSeat): EncounterCombatant {
	const legendaryResistance = legendaryResistanceUses(monster.features || []);
	const saveAdvantages = monsterSaveAdvantages(monster.features || []);
	return {
		key: randomUUID(),
		kind: 'monster',
		monsterId: monster.id,
		groupKey: seat.groupKey,
		name: seat.name,
		number: seat.number,
		tokenPath: monster.token?.path,
		hidden: !!seat.hidden,
		outOfCombat: seat.outOfCombat || undefined,
		attitude: seat.attitude,
		team: seat.team,
		surprised: !!seat.surprised,
		initiative: seat.initiative ?? null,
		initiativeBonus: seat.initiativeBonus,
		hp: seat.hp,
		hpMax: seat.hp,
		ac: monster.ac,
		bloodied: false,
		conditions: [],
		legendaryMax: monster.legendaryActionsCount || undefined,
		legendaryLeft: monster.legendaryActionsCount || undefined,
		legendaryBase: monster.legendaryActionsCount || undefined,
		legendaryLair: (monster.legendaryActionsCount && monster.legendaryActionsLairCount) || undefined,
		saveBonuses: monsterSaveBonuses(monster),
		saveAdvantages: saveAdvantages.length ? saveAdvantages : undefined,
		legendaryResistanceMax: legendaryResistance,
		legendaryResistanceLeft: legendaryResistance,
		deathSaves: false,
		turnEnded: false,
		defeated: false,
	};
}
