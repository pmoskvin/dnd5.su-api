import {EncounterCombatant, freshEconomy} from '../entity/campaign/Encounter';
import type {ReactionOption} from '../entity/character/CharacterSheet';
import {MonsterTrait} from '../entity/monster/MonsterTrait';
import type {DamagePart} from './combat-damage';

/** ответное действие чудовища, которое меняет исход удара: Парирование, Невероятное уклонение, Неудержимый */
export type MonsterReactionOption = ReactionOption & {
	traitId: string;
	/** по нему не попали: Защитное обворожение, Иллюзорный двойник */
	forceMiss?: boolean;
	/** урона нет совсем: Неудержимый */
	negateDamage?: boolean;
	/** только против рукопашной или дальнобойной атаки */
	attackKind?: 'melee' | 'ranged';
	perDay?: number;
	recharge?: number;
	rechargeRest?: boolean;
	/** что ещё сказать мастеру: правило, которое движок не считает */
	note?: string;
};

/** состояния, при которых ответного действия нет */
const NO_REACTION = ['Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious'];

export type RawReaction = {
	on?: string | string[];
	timing?: string;
	acBonus?: number;
	forceMiss?: boolean;
	halveDamage?: boolean;
	negateDamage?: boolean;
	reduceDamage?: string;
	damageTypes?: string[];
	attackKind?: 'melee' | 'ranged';
	ally?: boolean;
	text?: string;
	target?: string;
};

export type TraitRow = {id: string; title: string; props: any};

const cache = new Map<string, {at: number; traits: TraitRow[]}>();
const CACHE_MS = 60_000;

export async function reactionTraits(monsterId: string): Promise<TraitRow[]> {
	const cached = cache.get(monsterId);
	if (cached && Date.now() - cached.at < CACHE_MS) return cached.traits;
	const traits = (await MonsterTrait.createQueryBuilder('trait')
		.select(['trait.id', 'trait.title', 'trait.props'])
		.where('trait.monsterId = :monsterId', {monsterId})
		.andWhere('trait.type = :type', {type: 'Reaction'})
		.andWhere('trait.props IS NOT NULL')
		.getMany()) as TraitRow[];
	cache.set(monsterId, {at: Date.now(), traits});
	return traits;
}

const dcCache = new Map<string, {at: number; dc?: number}>();

/** СЛ заклинаний чудовища: из разметки колдовства его черт; против неё испытание Контрзаклинания */
export async function monsterSpellDc(monsterId: string): Promise<number | undefined> {
	const cached = dcCache.get(monsterId);
	if (cached && Date.now() - cached.at < CACHE_MS) return cached.dc;
	const traits = (await MonsterTrait.createQueryBuilder('trait')
		.select(['trait.id', 'trait.props'])
		.where('trait.monsterId = :monsterId', {monsterId})
		.andWhere('trait.props IS NOT NULL')
		.getMany()) as TraitRow[];
	const dcs = traits
		.map((trait) => Number(trait.props?.spellcasting?.dc))
		.filter((dc) => Number.isFinite(dc) && dc > 0);
	const dc = dcs.length ? Math.max(...dcs) : undefined;
	dcCache.set(monsterId, {at: Date.now(), dc});
	return dc;
}

const onList = (reaction: RawReaction) => (Array.isArray(reaction.on) ? reaction.on : [reaction.on || '']);

/** повод реакции на урон: атака в поводах делает его только атакой, один damaged — любым уроном */
export function damageReactionCause(on: string | string[] | undefined): 'attackDamage' | 'anyDamage' {
	const list = Array.isArray(on) ? on : [on || ''];
	return list.includes('damaged') &&
		!list.includes('hit') &&
		!list.includes('attacked') &&
		!list.includes('allyAttacked')
		? 'anyDamage'
		: 'attackDamage';
}

/** во что превращается разметка реакции: стадия попадания, стадия урона или ничего (решает мастер сам) */
function optionOf(key: string, title: string, trait: TraitRow, props: any): MonsterReactionOption | undefined {
	const reaction: RawReaction | undefined = props?.reaction;
	if (!reaction || reaction.ally) return undefined;
	const on = onList(reaction);
	const byAttack = on.includes('hit') || on.includes('attacked');
	const limits = {
		traitId: trait.id,
		perDay: Number(trait.props?.perDay) || undefined,
		recharge: Number(trait.props?.recharge) || undefined,
		rechargeRest: !!trait.props?.rechargeRest || undefined,
		attackKind: reaction.attackKind,
		note: props?.manual,
	};
	if (byAttack && (reaction.acBonus || reaction.forceMiss)) {
		return {
			key,
			title,
			on: 'hit',
			acBonus: reaction.acBonus,
			forceMiss: reaction.forceMiss || undefined,
			...limits,
		};
	}
	if (
		(byAttack || on.includes('damaged')) &&
		(reaction.halveDamage || reaction.negateDamage || reaction.reduceDamage)
	) {
		return {
			key,
			title,
			on: byAttack ? 'attackDamage' : 'anyDamage',
			halveDamage: reaction.halveDamage || undefined,
			negateDamage: reaction.negateDamage || undefined,
			reduceDamage: reaction.reduceDamage,
			damageTypes: reaction.damageTypes?.length ? reaction.damageTypes : undefined,
			...limits,
		};
	}
	return undefined;
}

/** не потрачено ли: реакция в этот раунд, «N в день», перезарядка */
export function isReady(combatant: EncounterCombatant, option: MonsterReactionOption) {
	const spent = combatant.spentTraits?.find((trait) => trait.id === option.traitId);
	if (!spent) return true;
	if (option.perDay) return spent.used < option.perDay;
	return !(option.recharge || option.rechargeRest);
}

/** ответные действия чудовища, которые сейчас можно применить: состояние и экономика это позволяют */
export async function monsterReactions(combatant: EncounterCombatant): Promise<MonsterReactionOption[]> {
	if (combatant.kind !== 'monster' || !combatant.monsterId || combatant.defeated) return [];
	if (combatant.economy?.reactionUsed) return [];
	if (combatant.conditions.some((condition) => NO_REACTION.includes(condition))) return [];
	const options: MonsterReactionOption[] = [];
	for (const trait of await reactionTraits(combatant.monsterId)) {
		const own = optionOf(trait.id, trait.title, trait, trait.props);
		if (own) options.push(own);
		for (const variant of Array.isArray(trait.props?.options) ? trait.props.options : []) {
			const option = optionOf(
				`${trait.id}:${variant.key}`,
				`${trait.title}: ${variant.title}`,
				trait,
				variant.props,
			);
			if (option) options.push(option);
		}
	}
	return options.filter((option) => isReady(combatant, option));
}

/** реакции, которые превращают это попадание в промах */
export const hitReactions = (
	options: MonsterReactionOption[],
	attack: {total: number; ac: number; natural: number; melee: boolean},
) =>
	options.filter(
		(option) =>
			option.on === 'hit' &&
			(!option.attackKind || (option.attackKind === 'melee') === attack.melee) &&
			(option.forceMiss || (attack.natural !== 20 && attack.total < attack.ac + (option.acBonus || 0))),
	);

/** реакции на урон: attackDamage — только от атаки, anyDamage — от любого; подходят ли по виду урона */
export const damageReactionsOf = (options: MonsterReactionOption[], parts: DamagePart[], fromAttack: boolean) =>
	options.filter(
		(option) =>
			(option.on === 'anyDamage' || (fromAttack && option.on === 'attackDamage')) &&
			(!option.damageTypes?.length || parts.some((part) => part.type && option.damageTypes!.includes(part.type))),
	);

/** чудовище ответило: реакция до начала его хода и «N в день» / перезарядка */
export function spendMonsterReaction(combatant: EncounterCombatant, option: MonsterReactionOption) {
	combatant.economy = {...(combatant.economy || freshEconomy()), reactionUsed: true};
	if (!option.perDay && !option.recharge && !option.rechargeRest) return;
	const spent = combatant.spentTraits || [];
	const current = spent.find((trait) => trait.id === option.traitId);
	combatant.spentTraits = current
		? spent.map((trait) => (trait.id === option.traitId ? {...trait, used: trait.used + 1} : trait))
		: [
				...spent,
				{
					id: option.traitId,
					title: option.title.split(':')[0],
					recharge: option.recharge,
					perDay: option.perDay,
					used: 1,
				},
			];
}

/** повод для ответного удара: урон, попадание, промах по чудовищу */
export type ReactionEvent = {
	on: 'damaged' | 'hit' | 'missed' | 'turnStart' | 'turnEnd';
	/** стало Окровавленным этим уроном */
	bloodied?: boolean;
	parts?: DamagePart[];
	melee?: boolean;
};

/** ответ, который мастер может применить сам: Адское возмездие, Жестокое возмездие, Контратака */
export type ReactionOffer = {
	traitId: string;
	title: string;
	toTrigger: boolean;
	/** условие ответа из черты: «существо начинает ход в пределах 30 футов» — проверяет мастер */
	condition?: string;
};

/** какие ответные удары чудовища подходят к поводу: защитные (КБ, половина урона) сюда не входят */
export async function monsterReactionOffers(
	combatant: EncounterCombatant,
	event: ReactionEvent,
): Promise<ReactionOffer[]> {
	if (combatant.kind !== 'monster' || !combatant.monsterId || combatant.defeated) return [];
	if (combatant.economy?.reactionUsed) return [];
	if (combatant.conditions.some((condition) => NO_REACTION.includes(condition))) return [];
	const offers: ReactionOffer[] = [];
	for (const trait of await reactionTraits(combatant.monsterId)) {
		const reaction: RawReaction | undefined = trait.props?.reaction;
		if (!reaction || reaction.ally) continue;
		if (reaction.acBonus || reaction.forceMiss || reaction.halveDamage || reaction.negateDamage) continue;
		if (reaction.reduceDamage) continue;
		const on = onList(reaction);
		const fits =
			(event.on === 'damaged' && (on.includes('damaged') || (event.bloodied && on.includes('bloodied')))) ||
			(event.on === 'hit' && on.includes('hit')) ||
			(event.on === 'missed' && on.includes('missed')) ||
			(event.on === 'turnStart' && on.includes('turnStart')) ||
			(event.on === 'turnEnd' && on.includes('turnEnd'));
		if (!fits) continue;
		if (reaction.attackKind && event.melee != null && (reaction.attackKind === 'melee') !== event.melee) continue;
		if (
			reaction.damageTypes?.length &&
			!(event.parts || []).some(
				(part) => part.amount > 0 && part.type && reaction.damageTypes!.includes(part.type),
			)
		)
			continue;
		const limits = {
			traitId: trait.id,
			perDay: Number(trait.props?.perDay) || undefined,
			recharge: Number(trait.props?.recharge) || undefined,
			rechargeRest: !!trait.props?.rechargeRest || undefined,
		} as MonsterReactionOption;
		if (!isReady(combatant, limits)) continue;
		offers.push({
			traitId: trait.id,
			title: trait.title,
			toTrigger: reaction.target === 'trigger',
			condition: typeof reaction.text === 'string' ? reaction.text.slice(0, 300) : undefined,
		});
	}
	return offers;
}
