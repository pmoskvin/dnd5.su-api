import type {EncounterCombatant} from '../entity/campaign/Encounter';
import {MonsterTrait} from '../entity/monster/MonsterTrait';

/** черта существа с постоянным правилом боя: Изворотливость, Неукротимость, Наследие фей, Предсмертный взрыв */
export type MonsterPassive = {
	id: string;
	title: string;
	/** monster_trait.props: поля PassiveCombatProps из dnd2 pages/sheets/character/model/combat-props.ts */
	props: any;
};

/** состояния Выхода из строя: черта с notWhileIncapacitated при них не работает */
const INCAPACITATING = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];

export const isIncapacitated = (conditions: string[]) =>
	conditions.some((condition) => INCAPACITATING.includes(condition.toLowerCase()));

const PASSIVE_FIELDS = [
	'evasion',
	'rerollFailedSave',
	'immuneMagicSleep',
	'damageReduction',
	'defense',
	'onDeath',
	'turn',
	'aura',
	'notWhileIncapacitated',
	'on',
	'severLimb',
];

/** trueForm — истинная форма из Перевоплощения: черты «(только в форме …)» работают только в своих формах */
const cache = new Map<string, {at: number; traits: MonsterPassive[]; trueForm?: string}>();
const CACHE_MS = 60_000;

async function passiveTraits(monsterId: string) {
	const cached = cache.get(monsterId);
	if (cached && Date.now() - cached.at < CACHE_MS) return cached;
	const rows = (await MonsterTrait.createQueryBuilder('trait')
		.select(['trait.id', 'trait.title', 'trait.props'])
		.where('trait.monsterId = :monsterId', {monsterId})
		.andWhere('trait.props IS NOT NULL')
		.getMany()) as MonsterPassive[];
	const traits = rows.filter((trait) => PASSIVE_FIELDS.some((field) => trait.props?.[field] != null));
	const trueForm = rows.map((trait) => trait.props?.shape?.forms?.[0]?.key).find(Boolean);
	const entry = {at: Date.now(), traits, trueForm};
	cache.set(monsterId, entry);
	return entry;
}

/** действующие сейчас постоянные черты существа: при Выходе из строя — без тех, что тогда не работают */
export async function monsterPassives(combatant: EncounterCombatant): Promise<MonsterPassive[]> {
	if (combatant.kind !== 'monster' || !combatant.monsterId) return [];
	const {traits, trueForm} = await passiveTraits(combatant.monsterId);
	const down = isIncapacitated(combatant.conditions);
	const form = combatant.form || trueForm;
	return traits.filter(
		(trait) =>
			!(down && trait.props.notWhileIncapacitated) &&
			!(form && Array.isArray(trait.props.forms) && !trait.props.forms.includes(form)),
	);
}

/** первая действующая черта с этим полем */
export async function monsterPassive(combatant: EncounterCombatant, field: string) {
	return (await monsterPassives(combatant)).find((trait) => trait.props?.[field]);
}
