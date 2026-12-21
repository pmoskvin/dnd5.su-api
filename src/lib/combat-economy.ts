import {GraphQLError} from 'graphql';
import {Field, InputType, Int} from 'type-graphql';

import {CombatEconomy, Encounter, EncounterCombatant, freshEconomy} from '../entity/campaign/Encounter';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {findCombatant} from './encounter-access';
import {startLegendary} from './encounter-engine';
import {queueSheetOps} from './combat-receipts';
import {checkSheetOps} from './sheet-ops';
import {Any} from '../Any';

/** траты хода, присланные бланком: Действие, Бонусное и атаки тратятся только в свой ход, мастер — в любой */
export function applyEconomy(
	encounter: Encounter,
	combatant: EncounterCombatant,
	economy: CombatEconomy,
	isMaster: boolean,
) {
	const previous = combatant.economy || freshEconomy();
	const isActing = encounter.active.includes(combatant.key) || encounter.reopened.includes(combatant.key);
	const spendsTurn =
		economy.actionsUsed > previous.actionsUsed ||
		economy.extraActions > previous.extraActions ||
		(economy.bonusUsed && !previous.bonusUsed) ||
		economy.attacksLeft < previous.attacksLeft ||
		(economy.openAttackMade || 0) > (previous.openAttackMade || 0) ||
		(!!economy.nickAttackUsed && !previous.nickAttackUsed) ||
		(economy.weaponChangeAttacks || []).some((attack) => !previous.weaponChangeAttacks?.includes(attack)) ||
		(!!economy.objectInteractionUsed && !previous.objectInteractionUsed);
	if (spendsTurn && !isActing && !isMaster) {
		throw new GraphQLError('Сейчас не ваш ход', {extensions: {code: 'NOT_YOUR_TURN'}});
	}
	const grantsAction = economy.extraActions > previous.extraActions;
	if (grantsAction && (previous.grantedActionUsed || previous.extraActions > 0 || economy.extraActions > 1)) {
		throw new GraphQLError('Порыв к действию уже использован в этот ход');
	}
	const counter = (value: number | undefined, max: number) =>
		value == null ? undefined : Math.max(0, Math.min(max, Math.round(value)));
	const attacksMade = counter(economy.attacksMade, MAX_TURN_ATTACKS);
	const changeAttacks = weaponChangeAttacks(economy.weaponChangeAttacks, attacksMade || 0);
	if (changeAttacks.length < new Set(economy.weaponChangeAttacks).size) {
		throw new GraphQLError('Достать или убрать оружие можно один раз за атаку');
	}
	combatant.economy = {
		actionsUsed: Math.max(0, Math.min(10, Math.round(economy.actionsUsed))),
		extraActions: Math.max(0, Math.min(5, Math.round(economy.extraActions))),
		bonusUsed: !!economy.bonusUsed,
		reactionUsed: !!economy.reactionUsed,
		attacksLeft: Math.max(0, Math.min(20, Math.round(economy.attacksLeft))),
		slotSpellCast: !!economy.slotSpellCast,
		leveledSpellCast: !!economy.leveledSpellCast,
		quickenedCast: !!economy.quickenedCast,
		magicActionsUsed: counter(economy.magicActionsUsed, 10),
		quickActionsUsed: counter(economy.quickActionsUsed, 10),
		attackActionsUsed: counter(economy.attackActionsUsed, 10),
		heavyAttackActionsUsed: counter(economy.heavyAttackActionsUsed, 10),
		openAttackMade: counter(economy.openAttackMade, 20),
		attackActionUsed: !!economy.attackActionUsed,
		nickAttackUsed: !!economy.nickAttackUsed,
		grantedActionUsed:
			!!previous.grantedActionUsed ||
			previous.extraActions > 0 ||
			!!economy.grantedActionUsed ||
			economy.extraActions > 0,
		lightAttackKeys: economy.lightAttackKeys?.length
			? [...new Set(economy.lightAttackKeys.map(String).slice(0, 20))]
			: undefined,
		lightExtraAttackUsed: !!economy.lightExtraAttackUsed,
		attacksMade,
		weaponChangeAttacks: changeAttacks.length ? changeAttacks : undefined,
		objectInteractionUsed: !!economy.objectInteractionUsed,
	};
}

const MAX_TURN_ATTACKS = 50;

/** смены оружия по атакам: только у совершённых атак хода и заранее — у одной следующей */
const weaponChangeAttacks = (attacks: number[] | undefined, attacksMade: number) =>
	[...new Set(attacks || [])].filter((attack) => attack >= 1 && attack <= attacksMade + 1);

/** способность чудовища с перезарядкой, «N в день» или «до следующего хода»; ячейка и «в день» заклинания */
@InputType()
export class MonsterTraitSpendInput {
	@Field()
	id: string;

	@Field()
	title: string;

	@Field(() => Int, {nullable: true})
	recharge?: number;

	@Field(() => Int, {nullable: true})
	perDay?: number;

	@Field({nullable: true})
	untilTurn?: boolean;
}

/** ресурсы бланка, потраченные тем же действием: ячейки, использования, боеприпасы — правками поверх бланка */
@InputType()
export class SheetSpendInput {
	@Field()
	sheetId: string;

	/** правки SheetOp: число прибавляется, остальное ставится или убирается по месту */
	@Field(() => Any)
	ops: unknown;
}

/** траты хода участника, присланные вместе с запросом боя: атака, урон, испытание, эффект, ответ */
@InputType()
export class CombatSpendInput {
	@Field()
	key: string;

	@Field(() => CombatEconomy, {nullable: true})
	economy?: CombatEconomy;

	/** способности чудовища, которые тратит действие: только мастер */
	@Field(() => [MonsterTraitSpendInput], {nullable: true})
	traits?: MonsterTraitSpendInput[];

	/** легендарное действие в паузе после чужого хода: столько зарядов; только мастер */
	@Field(() => Int, {nullable: true})
	legendaryCost?: number;

	/** ресурсы бланка того же действия: только хозяин бланка */
	@Field(() => SheetSpendInput, {nullable: true})
	sheet?: SheetSpendInput;
}

/** способность чудовища потрачена: до перезарядки или исчерпания её не применить */
export function spendMonsterTrait(combatant: EncounterCombatant, trait: MonsterTraitSpendInput) {
	const spent = combatant.spentTraits || [];
	const current = spent.find(({id}) => id === trait.id);
	if (current && trait.recharge) throw new GraphQLError(`${trait.title}: ещё не перезарядилось`);
	if (current && trait.untilTurn) throw new GraphQLError(`${trait.title}: снова — только со следующего хода`);
	if (current && trait.perDay && current.used >= trait.perDay) {
		throw new GraphQLError(`${trait.title}: на сегодня всё`);
	}
	combatant.spentTraits = current
		? spent.map((item) => (item.id === trait.id ? {...item, used: item.used + 1, note: undefined} : item))
		: [
				...spent,
				{
					id: trait.id,
					title: trait.title,
					recharge: trait.recharge || undefined,
					perDay: trait.perDay || undefined,
					untilTurn: trait.untilTurn || undefined,
					used: 1,
				},
			];
}

/** траты своих участников тем же запросом: игрок — только за своего персонажа и его спутников */
export async function applySpends(
	encounter: Encounter,
	spends: CombatSpendInput[] | null | undefined,
	userId: string,
	isMaster: boolean,
) {
	for (const spend of spends || []) {
		const combatant = findCombatant(encounter, spend.key);
		if (!isMaster) {
			if (spend.traits?.length || spend.legendaryCost) throw new GraphQLError('Это тратит только мастер');
			const sheetId = combatant.sheetId || combatant.ownerSheetId;
			const sheet = sheetId
				? await CharacterSheet.findOne({where: {id: sheetId, userId}, select: {id: true}})
				: null;
			if (!sheet) throw new GraphQLError('Это не ваш персонаж');
		}
		if (spend.legendaryCost && !startLegendary(encounter, combatant.key, spend.legendaryCost)) {
			throw new GraphQLError('Сейчас это легендарное действие не совершить');
		}
		for (const trait of spend.traits || []) spendMonsterTrait(combatant, trait);
		if (spend.sheet) {
			const {sheetId} = spend.sheet;
			if (sheetId !== combatant.sheetId && sheetId !== combatant.ownerSheetId) {
				throw new GraphQLError('Это не бланк этого участника');
			}
			const sheet = await CharacterSheet.findOne({where: {id: sheetId, userId}, select: {id: true}});
			if (!sheet) throw new GraphQLError('Это не ваш бланк');
			queueSheetOps(encounter, sheetId, userId, checkSheetOps(spend.sheet.ops));
		}
		if (spend.economy) {
			applyEconomy(
				encounter,
				combatant,
				addedSpend(combatant.economy || freshEconomy(), spend.economy),
				isMaster,
			);
		}
	}
}

/**
 * траты только прибавляются: снимок, пришедший позже более нового (повтор из очереди после перезагрузки), не
 * возвращает уже потраченное
 */
export function addedSpend(previous: CombatEconomy, economy: CombatEconomy): CombatEconomy {
	const attacksLeft =
		economy.actionsUsed > previous.actionsUsed
			? economy.attacksLeft
			: economy.actionsUsed < previous.actionsUsed
				? previous.attacksLeft
				: Math.min(previous.attacksLeft, economy.attacksLeft);
	const counter = (first: number | undefined, second: number | undefined) =>
		first == null ? second : second == null ? first : Math.max(first, second);
	const previousAttacks = previous.attackActionsUsed || 0;
	const economyAttacks = economy.attackActionsUsed || 0;
	const openAttackMade =
		economyAttacks > previousAttacks
			? economy.openAttackMade
			: economyAttacks < previousAttacks
				? previous.openAttackMade
				: counter(previous.openAttackMade, economy.openAttackMade);
	const changeAttacks = [
		...new Set([...(previous.weaponChangeAttacks || []), ...(economy.weaponChangeAttacks || [])]),
	];
	const lightAttackKeys = [...new Set([...(previous.lightAttackKeys || []), ...(economy.lightAttackKeys || [])])];
	return {
		actionsUsed: Math.max(previous.actionsUsed, economy.actionsUsed),
		extraActions: Math.max(previous.extraActions, economy.extraActions),
		bonusUsed: previous.bonusUsed || economy.bonusUsed,
		reactionUsed: previous.reactionUsed || economy.reactionUsed,
		attacksLeft,
		slotSpellCast: previous.slotSpellCast || economy.slotSpellCast,
		leveledSpellCast: !!previous.leveledSpellCast || !!economy.leveledSpellCast,
		quickenedCast: !!previous.quickenedCast || !!economy.quickenedCast,
		magicActionsUsed: counter(previous.magicActionsUsed, economy.magicActionsUsed),
		quickActionsUsed: counter(previous.quickActionsUsed, economy.quickActionsUsed),
		attackActionsUsed: counter(previous.attackActionsUsed, economy.attackActionsUsed),
		heavyAttackActionsUsed: counter(previous.heavyAttackActionsUsed, economy.heavyAttackActionsUsed),
		openAttackMade,
		attackActionUsed: !!previous.attackActionUsed || !!economy.attackActionUsed,
		nickAttackUsed: !!previous.nickAttackUsed || !!economy.nickAttackUsed,
		grantedActionUsed:
			!!previous.grantedActionUsed ||
			!!economy.grantedActionUsed ||
			Math.max(previous.extraActions, economy.extraActions) > 0,
		lightAttackKeys: lightAttackKeys.length ? lightAttackKeys : undefined,
		lightExtraAttackUsed: !!previous.lightExtraAttackUsed || !!economy.lightExtraAttackUsed,
		attacksMade: counter(previous.attacksMade, economy.attacksMade),
		weaponChangeAttacks: changeAttacks.length ? changeAttacks : undefined,
		objectInteractionUsed: !!previous.objectInteractionUsed || !!economy.objectInteractionUsed,
	};
}
