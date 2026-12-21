import type {Encounter, EncounterCombatant} from '../entity/campaign/Encounter';
import type {CombatSnapshot} from '../entity/character/CharacterSheet';
import {isIncapacitatedCombatant, sameTeam} from './encounter-engine';
import {
	damageReactionCause,
	isReady,
	MonsterReactionOption,
	monsterSpellDc,
	reactionTraits,
	TraitRow,
} from './monster-reactions';

/**
 * стадии, на которых бой ждёт ответов: бросок атаки до итога, урон до нанесения, проваленное испытание, сотворение
 * заклинания до его действия
 */
export type ReactStage = 'hit' | 'damage' | 'save' | 'spellCast';

/** ответ участника на событие: что он меняет; чего движок не считает — note, мастер и игрок делают по описанию */
export type ResponderOption = {
	key: string;
	title: string;
	/** КБ цели больше: Псионический щит, Охрана */
	acBonus?: number;
	forceMiss?: boolean;
	halveDamage?: boolean;
	negateDamage?: boolean;
	/** урон меньше на бросок или число: Перехват */
	reduceDamage?: string;
	/** повод ответа на урон: только урон атаки или любой урон */
	damageOn?: 'attackDamage' | 'anyDamage';
	/** принимает удар на себя: Верный телохранитель */
	redirect?: boolean;
	/** к итогу испытания: Полезное предчувствие (+1d4), Всплеск изобретательности (+2) */
	addRoll?: string;
	/** Контрзаклинание: заклинатель проходит испытание Выносливости против dc отвечающего, провал — заклинание отменено */
	counterspell?: boolean;
	/** СЛ заклинаний отвечающего: против неё испытание Контрзаклинания */
	dc?: number;
	/** Помеха на бросок атаки: Защита — d20 бросается ещё раз, остаётся меньший */
	imposeDisadvantage?: boolean;
	note?: string;
	/** счёт ответа у существа мастера: «N в день», перезарядка */
	traitId?: string;
	perDay?: number;
	recharge?: number;
	rechargeRest?: boolean;
};

export type Responder = {key: string; options: ResponderOption[]};

type RawReaction = {
	on?: string | string[];
	timing?: string;
	ally?: boolean;
	acBonus?: number;
	forceMiss?: boolean;
	halveDamage?: boolean;
	negateDamage?: boolean;
	reduceDamage?: string;
	redirect?: string;
	text?: string;
	d20Modify?: {add?: number | string; rollAndChoose?: boolean};
	counterspell?: unknown;
	imposeDisadvantage?: boolean;
};

/** снимок бланка: ответы игрока на события вокруг — их собирает бланк из разметки особенностей и заклинаний */
export type SheetResponderOption = ResponderOption & {stage: ReactStage; ally?: boolean};

const onOf = (reaction: RawReaction) => (Array.isArray(reaction.on) ? reaction.on : [reaction.on || '']);

/** сторона участника: существа мастера защищают друг друга, персонажи и спутники — друг друга */

/**
 * подходит ли разметка ответа к стадии; self — отвечает сама цель (свои ответы на атаку и урон идут прежним путём,
 * здесь — только испытание), иначе — тот, кто рядом
 */
function fits(stage: ReactStage, reaction: RawReaction, isSelf: boolean) {
	const on = onOf(reaction);
	const forAlly = !!reaction.ally || on.includes('allyAttacked');
	switch (stage) {
		case 'hit':
			return (
				!isSelf &&
				forAlly &&
				reaction.timing !== 'beforeDamage' &&
				(on.includes('attacked') || on.includes('hit') || on.includes('allyAttacked'))
			);
		case 'damage':
			return (
				!isSelf &&
				forAlly &&
				(on.includes('damaged') || (on.includes('hit') && reaction.timing === 'beforeDamage'))
			);
		case 'save':
			return (on.includes('saveFailed') || on.includes('d20Test')) && (isSelf || forAlly || !!reaction.d20Modify);
		case 'spellCast':
			return on.includes('spellCast');
	}
}

function optionOf(key: string, title: string, reaction: RawReaction): ResponderOption {
	const add = reaction.d20Modify?.add;
	return {
		key,
		title,
		acBonus: reaction.acBonus,
		forceMiss: reaction.forceMiss || undefined,
		halveDamage: reaction.halveDamage || undefined,
		negateDamage: reaction.negateDamage || undefined,
		reduceDamage: reaction.reduceDamage,
		redirect: reaction.redirect === 'self' || undefined,
		addRoll: add == null || String(add).includes('{') ? undefined : String(add),
		counterspell: onOf(reaction).includes('spellCast') || undefined,
		imposeDisadvantage: reaction.imposeDisadvantage || undefined,
		note: reaction.text,
	};
}

function monsterOptions(stage: ReactStage, trait: TraitRow, isSelf: boolean): ResponderOption[] {
	const limits = {
		traitId: trait.id,
		perDay: Number(trait.props?.perDay) || undefined,
		recharge: Number(trait.props?.recharge) || undefined,
		rechargeRest: !!trait.props?.rechargeRest || undefined,
	};
	const own: RawReaction | undefined = trait.props?.reaction;
	const variants: {key: string; title: string; props: any}[] = Array.isArray(trait.props?.options)
		? trait.props.options
		: [];
	const withCause = (option: ResponderOption, reaction: RawReaction): ResponderOption =>
		stage === 'damage' ? {...option, damageOn: damageReactionCause(reaction.on)} : option;
	return [
		...(own && fits(stage, own, isSelf)
			? [{...withCause(optionOf(trait.id, trait.title, own), own), ...limits}]
			: []),
		...variants.flatMap((variant) => {
			const reaction: RawReaction | undefined = variant.props?.reaction;
			return reaction && fits(stage, reaction, isSelf)
				? [
						{
							...withCause(
								optionOf(`${trait.id}:${variant.key}`, `${trait.title}: ${variant.title}`, reaction),
								reaction,
							),
							...limits,
						},
					]
				: [];
		}),
	];
}

const canReact = (combatant: EncounterCombatant) =>
	!combatant.defeated &&
	!combatant.outOfCombat &&
	!combatant.economy?.reactionUsed &&
	!isIncapacitatedCombatant(combatant);

/**
 * кто может ответить на событие и чем: для атаки и урона — союзники цели рядом (расстояние решают сами), для испытания —
 * сама цель и союзники, для заклинания — противники заклинателя. Сначала цель, потом остальные по порядку Инициативы.
 * damageFromAttack=false отбрасывает ответы, которые работают только против урона атаки
 */
export async function respondersFor(
	encounter: Encounter,
	stage: ReactStage,
	subject: EncounterCombatant,
	snapshotOf: (combatant: EncounterCombatant) => Promise<CombatSnapshot | null | undefined>,
	damageFromAttack?: boolean,
): Promise<Responder[]> {
	const ordered = [
		subject,
		...encounter.order
			.map((key) => encounter.combatants.find((combatant) => combatant.key === key))
			.filter((combatant): combatant is EncounterCombatant => !!combatant && combatant.key !== subject.key),
	];
	const responders: Responder[] = [];
	for (const candidate of ordered) {
		const isSelf = candidate.key === subject.key;
		if (!canReact(candidate)) continue;
		const sameSide = sameTeam(candidate, subject);
		if (stage === 'spellCast' ? sameSide : !sameSide) continue;
		if (isSelf && stage !== 'save') continue;
		let options: ResponderOption[] = [];
		if (candidate.kind === 'monster' && candidate.monsterId) {
			options = (await reactionTraits(candidate.monsterId))
				.flatMap((trait) => monsterOptions(stage, trait, isSelf))
				.filter((option) => isReady(candidate, option as MonsterReactionOption));
			if (options.some((option) => option.counterspell)) {
				const dc = await monsterSpellDc(candidate.monsterId);
				options = options.map((option) => (option.counterspell && dc ? {...option, dc} : option));
			}
		} else if (candidate.kind === 'character') {
			const snapshot = await snapshotOf(candidate);
			options = ((snapshot?.responders || []) as SheetResponderOption[]).filter(
				(option) => option.stage === stage && (isSelf ? !option.ally : stage === 'spellCast' || !!option.ally),
			);
		}
		if (stage === 'damage' && damageFromAttack === false) {
			options = options.filter((option) => option.damageOn === 'anyDamage');
		}
		if (options.length) responders.push({key: candidate.key, options});
	}
	return responders;
}

/** кто отвечает за участника: существа — мастер, персонаж и его спутники — игрок бланка */
export function controllerOf(combatant: EncounterCombatant) {
	if (combatant.kind === 'character') return `sheet:${combatant.sheetId}`;
	if (combatant.kind === 'companion' && combatant.ownerSheetId) return `sheet:${combatant.ownerSheetId}`;
	return 'master';
}

/** отвечающие по владельцам: мастер — за всех своих существ одним вопросом, игрок — за персонажа и спутников */
export function groupByController(encounter: Encounter, responders: Responder[]): Responder[][] {
	const groups = new Map<string, Responder[]>();
	for (const responder of responders) {
		const combatant = encounter.combatants.find((candidate) => candidate.key === responder.key);
		const controller = combatant ? controllerOf(combatant) : responder.key;
		groups.set(controller, [...(groups.get(controller) || []), responder]);
	}
	return [...groups.values()];
}

const STAGES: ReactStage[] = ['hit', 'damage', 'save', 'spellCast'];
const text = (value: unknown, length = 255) => (value == null ? undefined : String(value).slice(0, length));
const integer = (value: unknown) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : undefined);

/** ответы из снимка бланка: только известные поля, не больше 20 */
export function cleanResponders(raw: unknown): SheetResponderOption[] | undefined {
	const list = (Array.isArray(raw) ? raw : [])
		.filter((item) => item && STAGES.includes(item.stage) && item.key && item.title)
		.slice(0, 20)
		.map((item): SheetResponderOption => ({
			stage: item.stage,
			ally: !!item.ally || undefined,
			key: text(item.key)!,
			title: text(item.title)!,
			acBonus: integer(item.acBonus),
			halveDamage: !!item.halveDamage || undefined,
			reduceDamage: text(item.reduceDamage, 32),
			damageOn: item.damageOn === 'anyDamage' ? ('anyDamage' as const) : undefined,
			redirect: !!item.redirect || undefined,
			addRoll: text(item.addRoll, 32),
			counterspell: !!item.counterspell || undefined,
			dc: integer(item.dc),
			imposeDisadvantage: !!item.imposeDisadvantage || undefined,
			note: text(item.note, 500),
		}));
	return list.length ? list : undefined;
}
