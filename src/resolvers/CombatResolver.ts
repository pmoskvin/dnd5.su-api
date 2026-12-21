import {rollD20} from '../lib/encounter-engine';
import {cleanResponders, Responder, ResponderOption, respondersFor} from '../lib/combat-reactions';
import {assertSameTurn, checkRequestId, receiptAnswer, saveWithReceipt} from '../lib/combat-receipts';
import {rollZoneDamage} from '../lib/combat-zones';
import {hitReactions, MonsterReactionOption, monsterReactions, spendMonsterReaction} from '../lib/monster-reactions';
import type {DamagePart} from '../lib/combat-damage';
import {randomUUID} from 'crypto';
import {cleanSheetCompanions, syncSheetCompanions} from '../lib/sheet-companions';
import {acWithEffects, cleanEffects} from '../lib/combat-effects';
import {addZone, claimZoneHit, cleanZone, removeZones} from '../lib/combat-zones';
import {GraphQLError} from 'graphql';
import {Arg, Authorized, Ctx, Field, InputType, Int, Mutation, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {In} from 'typeorm';
import {Any} from '../Any';
import {Campaign} from '../entity/campaign/Campaign';
import {CombatLog} from '../entity/campaign/CombatLog';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {
	CombatEconomy,
	ConditionTimerInput,
	Encounter,
	EncounterCombatant,
	freshEconomy,
} from '../entity/campaign/Encounter';
import {addedSpend, applyEconomy, applySpends, CombatSpendInput} from '../lib/combat-economy';
import {CharacterSheet, CombatSnapshot} from '../entity/character/CharacterSheet';
import {
	applyDamageNow,
	applyDirect,
	applyHealing,
	healingBlockOf,
	combatantTitle,
	askGroups,
	askReactions,
	createRequest,
	deliverDamage,
	endOnAction,
	finishSave,
	settleSaveRoll,
	settleTimers,
	halveParts,
	log,
	MASTER_NAME,
	SERVER_MARKS,
	reduceParts,
	recordSaveDamage,
	resolveSave,
	runZone,
	SaveContext,
	snapshotOf,
	offerReactions,
	endReleasedGrapples,
	endTimer,
	syncGrappledBy,
} from '../lib/combat-pipeline';
import {syncAuraEffects, syncPassiveZones} from '../lib/combat-passive-zones';
import {
	ABILITY_GENITIVE,
	AbilityName,
	autoFailsSave,
	hasSaveDisadvantage,
	isAbility,
	monsterAbilityModifier,
	rollSave,
	saveBonusOf,
} from '../lib/combat-saves';
import {takeTimers} from '../lib/encounter-engine';
import {
	addPendingAttack,
	dropPendingAttack,
	isRestorable,
	pendingOwner,
	settlePendingAttack,
} from '../lib/pending-attacks';
import {Monster} from '../entity/monster/Monster';
import {Context} from '../lib/context.interface';
import {
	assertEncounterNotFinished,
	findCombatant,
	loadEncounter,
	notifyEncounter,
	serialized,
} from '../lib/encounter-access';

const LOG_LIMIT = 200;
const MAX_TARGETS = 30;

type CounterspellAttempt = {
	/** участник сцены, который пытается отменить заклинание */
	key: string;
	/** выбранное Контрзаклинание */
	option: ResponderOption;
};

@InputType()
class DamagePartInput {
	@Field(() => Int)
	amount: number;

	/** вид урона: slashing, fire…; без него защиты не действуют */
	@Field({nullable: true})
	type?: string;
}

/** итог атаки для атакующего: КБ цели игроку не раскрывается */
@ObjectType()
class AttackOutcome {
	/** null — КБ цели неизвестен или цель ещё решает, ответить ли: тогда есть pendingId */
	@Field(() => Boolean, {nullable: true})
	hit: boolean | null;

	@Field()
	crit: boolean;

	/** цель может ответить до попадания (Щит): итог придёт в ответе на этот запрос */
	@Field({nullable: true})
	pendingId?: string;

	/** атака ждёт урона на сервере: урон с этим id её снимает */
	@Field({nullable: true})
	attackId?: string;
}

const cleanParts = (parts: DamagePartInput[]) =>
	parts.slice(0, 20).map((part) => ({amount: Math.max(0, Math.round(part.amount)), type: part.type || undefined}));

/** СЛ Контрзаклинания, если у отвечающего нет своей: 8 + 3 (модификатор) + 2 (бонус умения) */
const COUNTERSPELL_DC = 13;

@Resolver()
@Service()
export class CombatResolver {
	/** бланк присылает, что бою нужно знать о персонаже: КБ, ПЗ, защиты, испытания, ответные действия */
	@Authorized()
	@Mutation(() => Boolean)
	async setCombatSnapshot(
		@Arg('sheetId') sheetId: string,
		@Arg('snapshot', () => Any) snapshot: CombatSnapshot,
		@Ctx() {user}: Context,
	) {
		const sheet = await CharacterSheet.findOne({
			where: {id: sheetId, userId: user!.id},
			select: {id: true, campaignId: true},
		});
		if (!sheet) throw new GraphQLError('Лист персонажа не найден');
		const strings = (value: unknown) => (Array.isArray(value) ? value.map(String).slice(0, 50) : []);
		const number = (value: unknown) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);
		const saves = Object.fromEntries(
			Object.entries(snapshot?.saves || {})
				.filter(([ability]) => isAbility(ability))
				.map(([ability, bonus]) => [ability, number(bonus)]),
		);
		const reactions = (Array.isArray(snapshot?.reactions) ? snapshot.reactions : []).slice(0, 10).map((option) => ({
			key: String(option.key).slice(0, 255),
			title: String(option.title).slice(0, 255),
			on:
				option.on === 'hit'
					? ('hit' as const)
					: option.on === 'anyDamage'
						? ('anyDamage' as const)
						: ('attackDamage' as const),
			acBonus: option.acBonus != null ? number(option.acBonus) : undefined,
			halveDamage: option.halveDamage || undefined,
			reduceDamage: option.reduceDamage ? String(option.reduceDamage).slice(0, 64) : undefined,
			damageTypes: option.damageTypes?.length ? strings(option.damageTypes) : undefined,
		}));
		await CharacterSheet.update(
			{id: sheetId},
			{
				combatSnapshot: {
					ac: number(snapshot?.ac),
					hp: number(snapshot?.hp),
					hpMax: number(snapshot?.hpMax),
					temporaryHp: number(snapshot?.temporaryHp),
					resistances: strings(snapshot?.resistances),
					immunities: strings(snapshot?.immunities),
					vulnerabilities: strings(snapshot?.vulnerabilities),
					conditions: strings(snapshot?.conditions),
					concentration: snapshot?.concentration ? String(snapshot.concentration).slice(0, 255) : undefined,
					saves,
					evasion: !!snapshot?.evasion,
					immuneMagicSleep: !!snapshot?.immuneMagicSleep || undefined,
					damageReduction: cleanDamageReduction(snapshot?.damageReduction),
					defense: snapshot?.defense
						? {
								critImmune: !!snapshot.defense.critImmune || undefined,
								acBonusMelee: number(snapshot.defense.acBonusMelee) || undefined,
								acBonusRanged: number(snapshot.defense.acBonusRanged) || undefined,
							}
						: undefined,
					responders: cleanResponders(snapshot?.responders),
					ignoreResistance: snapshot?.ignoreResistance?.length
						? strings(snapshot.ignoreResistance)
						: undefined,
					reactions,
					auras: cleanAuras(snapshot?.auras),
					passiveEffects: Array.isArray(snapshot?.passiveEffects)
						? snapshot.passiveEffects
								.filter((effect) =>
									['attackedWithDisadvantage', 'noAdvantageAgainst'].includes(effect?.kind),
								)
								.slice(0, 10)
								.map((effect) => ({kind: effect.kind, title: String(effect.title || '').slice(0, 255)}))
						: undefined,
				},
			},
		);
		if (sheet.campaignId) await syncSnapshotConditions(sheet.campaignId, sheetId, snapshot?.conditions);
		if (sheet.campaignId) {
			const companions = cleanSheetCompanions((snapshot as {companions?: unknown})?.companions);
			await syncSheetCompanions(sheet.campaignId, sheetId, companions);
		}
		return true;
	}

	@Authorized()
	@Query(() => [CombatLog])
	async encounterLog(@Arg('encounterId') encounterId: string, @Ctx() {user}: Context) {
		await loadEncounter(encounterId, user!.id, 'master');
		return CombatLog.find({where: {encounterId}, order: {createdAt: 'DESC'}, take: LOG_LIMIT});
	}

	/** вопросы боя: мастеру — все ждущие ответа, игроку — к его персонажу */
	@Authorized()
	@Query(() => [CombatRequest])
	async combatRequests(@Arg('encounterId') encounterId: string, @Ctx() {user}: Context) {
		const encounter = await Encounter.findOne({where: {id: encounterId}});
		if (!encounter) return [];
		const campaign = await Campaign.findOne({where: {id: encounter.campaignId}});
		if (!campaign) return [];
		const pending = await CombatRequest.find({where: {encounterId, status: 'pending'}, order: {createdAt: 'ASC'}});
		if (campaign.masterId === user!.id) {
			const turn = `${encounter.round}:${encounter.turnIndex}`;
			const present = new Set(encounter.combatants.map(({key}) => key));
			/** устаревшие: предложение ответа с прошлого хода; вопрос к участнику, которого в сцене уже нет */
			const stale = pending.filter(
				(request) =>
					(request.kind === 'reactionOffer' && request.payload?.turn !== turn) ||
					!present.has(request.targetKey),
			);
			if (stale.length)
				await CombatRequest.update(
					stale.map((request) => request.id),
					{status: 'skipped'},
				);
			return pending.filter((request) => !stale.includes(request));
		}
		const sheets = await CharacterSheet.find({
			where: {userId: user!.id, campaignId: campaign.id},
			select: {id: true},
		});
		const sheetIds = new Set(sheets.map(({id}) => id));
		const own = new Set(
			encounter.combatants
				.filter(
					(combatant) =>
						(combatant.sheetId && sheetIds.has(combatant.sheetId)) ||
						(combatant.ownerSheetId && sheetIds.has(combatant.ownerSheetId)),
				)
				.map(({key}) => key),
		);
		return pending.filter((request) => own.has(request.targetKey) && request.kind !== 'legendaryResistance');
	}

	/** ответ на запрос, которого ждёт атакующий: попала ли атака после Щита */
	@Authorized()
	@Query(() => CombatRequest, {nullable: true})
	async combatRequest(@Arg('id') id: string, @Ctx() {user}: Context) {
		const request = await CombatRequest.findOne({where: {id}});
		if (!request) return null;
		const encounter = await Encounter.findOne({where: {id: request.encounterId}});
		if (!encounter) return null;
		const campaign = await Campaign.findOne({where: {id: encounter.campaignId}});
		if (!campaign) return null;
		if (campaign.masterId === user!.id) return request;
		const sheetIds = encounter.combatants.flatMap(
			(combatant) => [combatant.sheetId, combatant.ownerSheetId].filter(Boolean) as string[],
		);
		if (!sheetIds.length) return null;
		const own = await CharacterSheet.findOne({
			where: {id: In(sheetIds), userId: user!.id},
			select: {id: true},
		});
		return own ? request : null;
	}

	/** бросок атаки по цели: 20 на кости — всегда попадание и крит, 1 — всегда промах; цель может ответить Щитом */
	@Authorized()
	@Mutation(() => AttackOutcome)
	async combatAttack(
		@Arg('encounterId') encounterId: string,
		@Arg('attackerKey') attackerKey: string,
		@Arg('targetKey') targetKey: string,
		@Arg('total', () => Int) total: number,
		@Arg('natural', () => Int) natural: number,
		@Arg('title') title: string,
		@Arg('autoCrit', {nullable: true}) autoCrit: boolean,
		@Arg('melee', {nullable: true}) melee: boolean,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Arg('restore', () => Any, {nullable: true}) restore: unknown,
		/** траты хода на атаку: тем же запросом, чтобы Действие не ушло без броска */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	): Promise<AttackOutcome> {
		const requestId = checkRequestId(rawRequestId);
		return serialized(encounterId, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, attackerKey);
			assertEncounterNotFinished(encounter);
			const done = await receiptAnswer<AttackOutcome>(encounterId, requestId);
			if (done) return done;
			assertSameTurn(encounter, turn, attackerKey);
			const attacker = findCombatant(encounter, attackerKey);
			const target = findCombatant(encounter, targetKey);
			if (!isInCombat(encounter, target)) throw new GraphQLError('Этой цели нет в бою');
			assertPlayerTarget(encounter, target, isMaster);
			await applySpends(encounter, spends, user!.id, isMaster);
			await endOnAction(encounter, campaign, attacker.key, 'attack');
			const snapshot = target.kind === 'character' ? await snapshotOf(target) : null;
			const defense = snapshot?.defense;
			const kindBonus = (melee ? defense?.acBonusMelee : defense?.acBonusRanged) || 0;
			const baseAc = acWithEffects(target, target.kind === 'character' ? snapshot?.ac : target.ac);
			const ac = baseAc == null ? baseAc : baseAc + kindBonus;
			const hit = natural === 20 ? true : natural === 1 ? false : ac == null ? null : total >= ac;
			/** критическое попадание по невосприимчивому — обычное: Адамантиновый доспех */
			const crit = !!hit && (natural === 20 || !!autoCrit) && !defense?.critImmune;
			const prefix = `${combatantTitle(attacker)} → ${combatantTitle(target)}: ${title}, ${total}${
				natural === 20 || natural === 1 ? ` (на кости ${natural})` : ''
			} против КБ ${ac ?? '?'}`;

			const options =
				target.kind === 'monster'
					? hit && ac != null
						? hitReactions(await monsterReactions(target), {total, ac, natural, melee: !!melee})
						: []
					: (snapshot?.reactions || []).filter(
							(option) =>
								option.on === 'hit' &&
								ac != null &&
								natural !== 20 &&
								total < ac + (option.acBonus || 0),
						);
			let outcome: AttackOutcome;
			const attackId = hit !== false && isRestorable(restore) ? randomUUID() : undefined;
			/** сначала сама цель (Щит, Парирование), потом союзники рядом (Псионический щит, Охрана) */
			const responders = hit
				? [
						...(options.length ? [{key: target.key, options}] : []),
						...(natural === 20 ? [] : await respondersFor(encounter, 'hit', target, snapshotOf)),
					]
				: [];
			const request = await askReactions(encounter, campaign, responders as Responder[], {
				stage: 'hit',
				title,
				attackerName: combatantTitle(attacker),
				total,
				natural,
				ac,
				crit,
				melee: !!melee,
				protectedKey: target.key,
				protectedName: combatantTitle(target),
				attackId,
			});
			if (request) {
				await log(encounter, `${prefix} — попадание; ждём ответов`);
				outcome = {hit: null, crit: false, pendingId: request.id, attackId};
			} else {
				const verdict =
					hit == null
						? 'КБ неизвестен — решите сами'
						: hit
							? crit
								? 'критический удар'
								: 'попадание'
							: 'промах';
				await log(encounter, `${prefix} — ${verdict}`);
				outcome = {hit, crit, attackId};
				if (hit === false && target.kind === 'monster') {
					await offerReactions(encounter, campaign, target, attacker.key, {on: 'missed', melee: !!melee});
				}
			}
			if (attackId) {
				addPendingAttack(attacker, {
					id: attackId,
					title,
					targetKey: target.key,
					hit: outcome.hit,
					crit: outcome.crit,
					restore,
				});
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, requestId, outcome);
			await notifyEncounter(campaign, encounter.id);
			return outcome;
		});
	}

	/**
	 * урон или исцеление цели: у существа мастера меняются ПЗ, персонажу уходит событие, которое бланк применяет сам;
	 * на урон от атаки персонаж может ответить (Невероятное уклонение)
	 */
	@Authorized()
	@Mutation(() => Boolean)
	async combatDamage(
		@Arg('encounterId') encounterId: string,
		@Arg('targetKey') targetKey: string,
		@Arg('parts', () => [DamagePartInput]) parts: DamagePartInput[],
		@Arg('title') title: string,
		@Arg('sourceKey', () => String, {nullable: true}) sourceKey: string | null,
		@Arg('healing', {nullable: true}) healing: boolean,
		@Arg('ignoreDefenses', {nullable: true}) ignoreDefenses: boolean,
		@Arg('crit', {nullable: true}) crit: boolean,
		@Arg('fromAttack', {nullable: true}) fromAttack: boolean,
		@Arg('conditions', () => [String], {nullable: true}) conditions: string[] | null,
		@Arg('conditionTimers', () => [ConditionTimerInput], {nullable: true})
		conditionTimers: ConditionTimerInput[] | null,
		@Arg('effects', () => Any, {nullable: true}) effects: unknown,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Arg('attackId', () => String, {nullable: true}) attackId: string | null,
		/** траты хода на урон без атаки: Бонусное действие кары, действие особенности */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		const requestId = checkRequestId(rawRequestId);
		return serialized(encounterId, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, sourceKey || 'master');
			assertEncounterNotFinished(encounter);
			if (await receiptAnswer<boolean>(encounterId, requestId)) return true;
			assertSameTurn(encounter, turn, sourceKey);
			if (ignoreDefenses && !isMaster) throw new GraphQLError('Защиты отключает только мастер');
			const target = findCombatant(encounter, targetKey);
			assertPlayerTarget(encounter, target, isMaster);
			await applySpends(encounter, spends, user!.id, isMaster);
			const source = sourceKey ? findCombatant(encounter, sourceKey) : undefined;
			const sourceName = source ? combatantTitle(source) : MASTER_NAME;
			const cleanTitle = title.trim().slice(0, 255) || (healing ? 'Исцеление' : 'Урон');
			const clean = cleanParts(parts);
			if (healing) {
				const amount = clean.reduce((sum, part) => sum + part.amount, 0);
				const healed = await applyHealing(campaign, target, amount, cleanTitle, sourceName);
				const block = healed ? undefined : healingBlockOf(target);
				await log(
					encounter,
					`${sourceName} → ${combatantTitle(target)}: ${cleanTitle} — ${
						block ? `не может восстанавливать ПЗ (${block.title})` : `исцеление ${amount}`
					}`,
				);
			} else {
				await deliverDamage(encounter, campaign, target, clean, {
					title: cleanTitle,
					sourceName,
					sourceKey: sourceKey || undefined,
					crit: !!crit,
					fromAttack: !!fromAttack,
					conditions: conditions?.slice(0, 10),
					conditionTimers: conditionTimers?.slice(0, 10),
					effects: cleanEffects(effects),
					ignoreDefenses: !!ignoreDefenses,
				});
			}
			if (attackId) dropPendingAttack(encounter, attackId);
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, requestId, true);
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	/** игрок закрыл атаку без урона: «Без урона» у отложенного окна */
	@Authorized()
	@Mutation(() => Boolean)
	async dropPendingAttack(
		@Arg('encounterId') encounterId: string,
		@Arg('attackId') attackId: string,
		@Ctx() {user}: Context,
	) {
		return serialized(encounterId, async () => {
			const found = await Encounter.findOne({where: {id: encounterId}});
			if (found) assertEncounterNotFinished(found);
			const owner = found && pendingOwner(found, attackId);
			if (!owner) return false;
			const {encounter, campaign} = await loadEncounter(encounterId, user!.id, owner.key);
			assertEncounterNotFinished(encounter);
			if (!dropPendingAttack(encounter, attackId)) return false;
			encounter.version += 1;
			await encounter.save();
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	/** зона заклинания: кто внутри сейчас; при появлении срабатывает на них */
	@Authorized()
	@Mutation(() => Boolean)
	async createZone(
		@Arg('encounterId') encounterId: string,
		@Arg('sourceKey') sourceKey: string,
		@Arg('zone', () => Any) raw: unknown,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		const requestId = checkRequestId(rawRequestId);
		return serialized(encounterId, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, sourceKey);
			assertEncounterNotFinished(encounter);
			if (await receiptAnswer<boolean>(encounterId, requestId)) return true;
			assertSameTurn(encounter, turn, sourceKey);
			const zone = cleanZone(raw, sourceKey);
			await applySpends(encounter, spends, user!.id, isMaster);
			zone.insideKeys = zone.insideKeys.filter((key) =>
				encounter.combatants.some((combatant) => combatant.key === key),
			);
			addZone(encounter, zone);
			await log(encounter, `${zone.title}: зона${zone.notes?.length ? ` — ${zone.notes.join(', ')}` : ''}`);
			if (zone.triggers.includes('created')) {
				for (const key of zone.insideKeys) {
					if (claimZoneHit(zone, key, 'created')) await runZone(encounter, campaign, zone, key);
				}
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, requestId, true);
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	/** кто в зоне: новые — вошли, на них срабатывает вход; распоряжается заклинатель или мастер */
	@Authorized()
	@Mutation(() => Boolean)
	async setZoneInside(
		@Arg('encounterId') encounterId: string,
		@Arg('zoneId') zoneId: string,
		@Arg('keys', () => [String]) keys: string[],
		@Ctx() {user}: Context,
	) {
		return serialized(encounterId, async () => {
			const found = await Encounter.findOne({
				where: {id: encounterId},
				select: {id: true, status: true, zones: true},
			});
			if (found) assertEncounterNotFinished(found);
			const owner = found?.zones?.find((zone) => zone.id === zoneId)?.sourceKey;
			const {encounter, campaign} = await loadEncounter(encounterId, user!.id, owner || 'master').catch(() =>
				loadEncounter(encounterId, user!.id, 'master'),
			);
			assertEncounterNotFinished(encounter);
			const zone = encounter.zones?.find((candidate) => candidate.id === zoneId);
			if (!zone) throw new GraphQLError('Зоны уже нет');
			const valid = [...new Set(keys)].filter((key) =>
				encounter.combatants.some((combatant) => combatant.key === key),
			);
			const entered = valid.filter((key) => !zone.insideKeys.includes(key));
			zone.insideKeys = valid;
			if (zone.triggers.includes('enter')) {
				for (const key of entered) {
					if (claimZoneHit(zone, key, 'enter')) await runZone(encounter, campaign, zone, key);
				}
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await encounter.save();
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	@Authorized()
	@Mutation(() => Boolean)
	async removeZone(@Arg('encounterId') encounterId: string, @Arg('zoneId') zoneId: string, @Ctx() {user}: Context) {
		return serialized(encounterId, async () => {
			const found = await Encounter.findOne({
				where: {id: encounterId},
				select: {id: true, status: true, zones: true},
			});
			if (found) assertEncounterNotFinished(found);
			const owner = found?.zones?.find((zone) => zone.id === zoneId)?.sourceKey;
			const {encounter, campaign} = await loadEncounter(encounterId, user!.id, owner || 'master').catch(() =>
				loadEncounter(encounterId, user!.id, 'master'),
			);
			assertEncounterNotFinished(encounter);
			const zone = encounter.zones?.find((candidate) => candidate.id === zoneId);
			removeZones(encounter, (candidate) => candidate.id === zoneId);
			syncAuraEffects(encounter);
			if (zone) await log(encounter, `${zone.title}: зона исчезла`);
			encounter.version += 1;
			await encounter.save();
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	/**
	 * освободиться действием: проверка против СЛ таймера — Сеть, Паутина, Захват; игрок присылает итог броска, существу
	 * мастера бросает сервер с модификатором характеристики. Успех снимает состояния таймера
	 */
	@Authorized()
	@Mutation(() => Boolean)
	async combatEscape(
		@Arg('encounterId') encounterId: string,
		@Arg('timerId') timerId: string,
		@Arg('total', () => Int, {nullable: true}) total: number | null,
		/** потраченное Действие: тем же запросом, что и проверка */
		@Arg('economy', () => CombatEconomy, {nullable: true}) economy: CombatEconomy | null,
		/** траты хода и способностей чудовища тем же запросом */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
		/** из Захвата — Сила (Атлетика) или Ловкость (Акробатика) на выбор */
		@Arg('ability', () => String, {nullable: true}) chosenAbility?: string | null,
	) {
		return serialized(encounterId, async () => {
			const found = await Encounter.findOne({
				where: {id: encounterId},
				select: {id: true, status: true, timers: true},
			});
			if (found) assertEncounterNotFinished(found);
			const targetKey = found?.timers?.find((timer) => timer.id === timerId)?.targetKey;
			if (!targetKey) throw new GraphQLError('Эффект уже кончился');
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, targetKey);
			assertEncounterNotFinished(encounter);
			const timer = encounter.timers?.find((candidate) => candidate.id === timerId);
			const target = findCombatant(encounter, targetKey);
			await applySpends(encounter, spends, user!.id, isMaster);
			if (economy)
				applyEconomy(encounter, target, addedSpend(target.economy || freshEconomy(), economy), isMaster);
			if (!timer?.escape || !isAbility(timer.escape.ability))
				throw new GraphQLError('Отсюда не освободиться проверкой');
			const isGrapple = !!timer.conditions?.some((condition) => condition.toLowerCase() === 'grappled');
			const grappleAbilities: AbilityName[] = ['Strength', 'Dexterity'];
			const escapeAbility: AbilityName = timer.escape.ability;
			let ability =
				isGrapple && chosenAbility && grappleAbilities.some((candidate) => candidate === chosenAbility)
					? (chosenAbility as AbilityName)
					: escapeAbility;
			let result = total;
			let rolled = '';
			if (result == null) {
				if (target.kind !== 'monster' || !target.monsterId) throw new GraphQLError('Нужен итог проверки');
				const monster = await Monster.findOne({where: {id: target.monsterId}});
				if (isGrapple && monster && !chosenAbility) {
					ability = grappleAbilities.reduce((best, candidate) =>
						monsterAbilityModifier(monster, candidate) > monsterAbilityModifier(monster, best)
							? candidate
							: best,
					);
				}
				const natural = rollD20();
				result = natural + (monster ? monsterAbilityModifier(monster, ability) : 0);
				rolled = ` (на кости ${natural})`;
			}
			const success = result >= timer.escape.dc;
			await log(
				encounter,
				`${combatantTitle(target)}: освободиться от «${timer.title}» — проверка ${ABILITY_GENITIVE[ability]}, СЛ ${
					timer.escape.dc
				}: ${result}${rolled}, ${success ? 'успех' : 'провал'}`,
			);
			if (success) {
				for (const ended of takeTimers(encounter, (candidate) => candidate.id === timerId)) {
					await endTimer(encounter, campaign, ended, 'освободился');
				}
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, undefined, undefined);
			await notifyEncounter(campaign, encounter.id);
			return success;
		});
	}

	/**
	 * траты без броска одним запросом: окно закрыто без запроса боя, Рывок, Отход, вариант черты без броска;
	 * повтор с тем же requestId ничего не тратит второй раз
	 */
	@Authorized()
	@Mutation(() => Boolean)
	async combatSpend(
		@Arg('encounterId') encounterId: string,
		@Arg('spends', () => [CombatSpendInput]) spends: CombatSpendInput[],
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Ctx() {user}: Context,
	) {
		const requestId = checkRequestId(rawRequestId);
		if (!spends.length) return true;
		return serialized(encounterId, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, spends[0].key);
			assertEncounterNotFinished(encounter);
			if (await receiptAnswer<boolean>(encounterId, requestId)) return true;
			if (encounter.status !== 'active') throw new GraphQLError('Бой ещё не начался');
			assertSameTurn(encounter, turn, spends[0].key);
			await applySpends(encounter, spends, user!.id, isMaster);
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, requestId, true);
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	/** состояния и эффекты на цели без броска: Жужжащая пчела, ауры, Ослепляющая кара по тому, по кому попали */
	@Authorized()
	@Mutation(() => Boolean)
	async combatApplyEffects(
		@Arg('encounterId') encounterId: string,
		@Arg('targetKeys', () => [String]) targetKeys: string[],
		@Arg('title') title: string,
		@Arg('sourceKey', () => String, {nullable: true}) sourceKey: string | null,
		@Arg('conditions', () => [String], {nullable: true}) conditions: string[] | null,
		@Arg('conditionTimers', () => [ConditionTimerInput], {nullable: true})
		conditionTimers: ConditionTimerInput[] | null,
		@Arg('effects', () => Any, {nullable: true}) effects: unknown,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		const requestId = checkRequestId(rawRequestId);
		return serialized(encounterId, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, sourceKey || 'master');
			assertEncounterNotFinished(encounter);
			if (await receiptAnswer<boolean>(encounterId, requestId)) return true;
			assertSameTurn(encounter, turn, sourceKey);
			const source = sourceKey ? findCombatant(encounter, sourceKey) : undefined;
			await applySpends(encounter, spends, user!.id, isMaster);
			const context = {
				title: title.trim().slice(0, 255) || 'Эффект',
				sourceName: source ? combatantTitle(source) : MASTER_NAME,
				sourceKey: sourceKey || undefined,
				crit: false,
				fromAttack: false,
				ignoreDefenses: false,
				conditions: conditions?.slice(0, 10),
				conditionTimers: conditionTimers?.slice(0, 10),
				effects: cleanEffects(effects),
			};
			for (const key of [...new Set(targetKeys)].slice(0, MAX_TARGETS)) {
				const target = encounter.combatants.find((combatant) => combatant.key === key);
				if (target && isInCombat(encounter, target) && (isMaster || !target.hidden)) {
					await applyDirect(encounter, campaign, target, context);
				}
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, requestId, true);
			await notifyEncounter(campaign, encounter.id);
			return true;
		});
	}

	/** испытание целей против урона: чудовища бросают за кадром, персонажам — окно; урон по итогу каждого; ответ — id пачки */
	@Authorized()
	@Mutation(() => String)
	async combatSave(
		@Arg('encounterId') encounterId: string,
		@Arg('targetKeys', () => [String]) targetKeys: string[],
		@Arg('ability') ability: string,
		@Arg('dc', () => Int) dc: number,
		@Arg('parts', () => [DamagePartInput]) parts: DamagePartInput[],
		@Arg('title') title: string,
		@Arg('halfOnSuccess') halfOnSuccess: boolean,
		@Arg('sourceKey', () => String, {nullable: true}) sourceKey: string | null,
		@Arg('conditions', () => [String], {nullable: true}) conditions: string[] | null,
		@Arg('conditionTimers', () => [ConditionTimerInput], {nullable: true})
		conditionTimers: ConditionTimerInput[] | null,
		@Arg('effects', () => Any, {nullable: true}) effects: unknown,
		@Arg('magic', {nullable: true}) magic: boolean,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Arg('protectedKeys', () => [String], {nullable: true}) protectedKeys: string[] | null,
		@Arg('disadvantageKeys', () => [String], {nullable: true}) disadvantageKeys: string[] | null,
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Arg('fullOnSuccess', () => Boolean, {nullable: true}) fullOnSuccess: boolean | null,
		@Ctx() {user}: Context,
	) {
		if (!isAbility(ability)) throw new GraphQLError('Неизвестная характеристика');
		const requestId = checkRequestId(rawRequestId);
		return serialized(encounterId, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(encounterId, user!.id, sourceKey || 'master');
			assertEncounterNotFinished(encounter);
			const done = await receiptAnswer<string>(encounterId, requestId);
			if (done) return done;
			assertSameTurn(encounter, turn, sourceKey);
			await applySpends(encounter, spends, user!.id, isMaster);
			const source = sourceKey ? findCombatant(encounter, sourceKey) : undefined;
			const save: SaveContext = {
				title: title.trim().slice(0, 255) || 'Испытание',
				sourceName: source ? combatantTitle(source) : MASTER_NAME,
				sourceKey: sourceKey || undefined,
				crit: false,
				fromAttack: false,
				ignoreDefenses: false,
				ability,
				dc: Math.max(1, Math.min(40, Math.round(dc))),
				parts: cleanParts(parts),
				halfOnSuccess,
				fullOnSuccess: !!fullOnSuccess || undefined,
				conditions: conditions?.slice(0, 10),
				conditionTimers: conditionTimers?.slice(0, 10),
				effects: cleanEffects(effects),
				batchId: randomUUID(),
				magic: !!magic,
			};
			for (const key of [...new Set(targetKeys)].slice(0, MAX_TARGETS)) {
				const target = encounter.combatants.find((combatant) => combatant.key === key);
				if (!target || !isInCombat(encounter, target) || (!isMaster && target.hidden)) continue;
				if (protectedKeys?.includes(key)) {
					await finishSave(
						encounter,
						campaign,
						target,
						{...save, halfOnSuccess: false},
						true,
						'Осторожное заклинание',
					);
				} else {
					await resolveSave(encounter, campaign, target, {
						...save,
						disadvantage: disadvantageKeys?.includes(key) || undefined,
					});
				}
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, requestId, save.batchId);
			await notifyEncounter(campaign, encounter.id);
			return save.batchId;
		});
	}

	/**
	 * ответ на вопрос боя: итог испытания, ответное действие или Легендарная устойчивость;
	 * skip — мастер решает за участника: испытание бросается по снимку, ответа нет, устойчивость не тратится
	 */
	@Authorized()
	@Mutation(() => CombatRequest)
	async answerCombatRequest(
		@Arg('id') id: string,
		@Arg('answer', () => Any, {nullable: true}) answer: any,
		@Arg('skip', {nullable: true}) skip: boolean,
		/** траты за ответ: Ответное действие */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		const found = await CombatRequest.findOne({where: {id}});
		if (!found) throw new GraphQLError('Вопрос не найден');
		return serialized(found.encounterId, async () => {
			const request = await CombatRequest.findOne({where: {id}});
			if (!request) throw new GraphQLError('На вопрос уже ответили');
			const who = skip || request.kind === 'legendaryResistance' ? 'master' : request.targetKey;
			const {encounter, campaign, isMaster} = await loadEncounter(request.encounterId, user!.id, who);
			assertEncounterNotFinished(encounter);
			if (request.status !== 'pending') throw new GraphQLError('На вопрос уже ответили');
			if (!encounter.combatants.some(({key}) => key === request.targetKey)) {
				request.status = 'skipped';
				await request.save();
				return request;
			}
			await applySpends(encounter, spends, user!.id, isMaster);
			const target = findCombatant(encounter, request.targetKey);
			const payload = request.payload;
			request.status = skip ? 'skipped' : 'answered';

			if (request.kind === 'save') {
				const save = payload.save as SaveContext;
				let total = Number(answer?.total);
				let rolled = `${total}`;
				if (skip || !Number.isFinite(total)) {
					const bonus =
						payload.counterspell && typeof payload.bonus !== 'number'
							? ((await snapshotOf(target))?.saves?.Constitution ?? 0)
							: undefined;
					const fallback =
						typeof payload.bonus === 'number'
							? payload.bonus
							: ((await snapshotOf(target))?.saves?.[save?.ability] ?? 0);
					const roll = rollSave(bonus ?? fallback, !!payload.disadvantage);
					total = roll.total;
					rolled = `${roll.total} (бросок за игрока, на кости ${roll.natural})`;
				}
				request.answer = {total};
				if (payload.autoFail) rolled = 'автоматический провал';
				if (payload.counterspell) {
					request.answer = await this.counterspellSave(encounter, campaign, target, payload, total, rolled);
				} else {
					await settleSaveRoll(encounter, campaign, target, save, total, rolled, !!payload.autoFail);
				}
			} else if (request.kind === 'legendaryResistance') {
				const use = !skip && !!answer?.use && (target.legendaryResistanceLeft || 0) > 0;
				if (use) target.legendaryResistanceLeft = (target.legendaryResistanceLeft || 1) - 1;
				request.answer = {use};
				await finishSave(
					encounter,
					campaign,
					target,
					payload.save,
					use,
					use ? `${payload.rolled}, Легендарная устойчивость` : payload.rolled,
				);
			} else if (request.kind === 'reactionOffer') {
				request.answer = {used: !skip && !!answer?.used};
			} else {
				request.answer = await this.answerReaction(encounter, campaign, request, target, answer, skip);
			}
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, undefined, undefined, [request]);
			await notifyEncounter(campaign, encounter.id);
			return request;
		});
	}

	/**
	 * заклинание сотворяется: противники с ответом на сотворение (Контрзаклинание) получают вопрос до того, как оно
	 * подействует; id вопроса — заклинатель ждёт итога (countered), null — ждать некого
	 */
	@Authorized()
	@Mutation(() => String, {nullable: true})
	async combatAnnounceSpell(
		@Arg('encounterId') encounterId: string,
		@Arg('casterKey') casterKey: string,
		@Arg('title') title: string,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Arg('turn', () => String, {nullable: true}) turn: string | null,
		@Ctx() {user}: Context,
	) {
		const requestId = checkRequestId(rawRequestId);
		return serialized(encounterId, async () => {
			const {encounter, campaign} = await loadEncounter(encounterId, user!.id, casterKey);
			assertEncounterNotFinished(encounter);
			const done = await receiptAnswer<string | null>(encounterId, requestId);
			if (done !== undefined) return done;
			assertSameTurn(encounter, turn, casterKey);
			if (encounter.status !== 'active') return null;
			const caster = findCombatant(encounter, casterKey);
			const spell = title.trim().slice(0, 255) || 'Заклинание';
			const request = await askReactions(
				encounter,
				campaign,
				await respondersFor(encounter, 'spellCast', caster, snapshotOf),
				{stage: 'spellCast', title: spell, casterName: combatantTitle(caster), protectedKey: caster.key},
			);
			if (request) await log(encounter, `${combatantTitle(caster)}: сотворяет «${spell}» — ждём ответов`);
			encounter.version += 1;
			const result = request?.id || null;
			await saveWithReceipt(encounter, requestId, result);
			await notifyEncounter(campaign, encounter.id);
			return result;
		});
	}

	private spendReaction(responder: EncounterCombatant, option: ResponderOption) {
		if (responder.kind === 'monster') spendMonsterReaction(responder, option as MonsterReactionOption);
		else responder.economy = {...(responder.economy || freshEconomy()), reactionUsed: true};
	}

	private async continueCounterspells(
		encounter: Encounter,
		campaign: Campaign,
		caster: EncounterCombatant,
		payload: any,
		queue: Responder[][],
		attempts: CounterspellAttempt[],
	): Promise<{next?: string; countered?: boolean}> {
		const [current, ...rest] = attempts;
		if (!current) {
			const nextRequest = await askGroups(encounter, campaign, queue, payload);
			return nextRequest ? {next: nextRequest.id} : {countered: false};
		}
		const responder = encounter.combatants.find((candidate) => candidate.key === current.key);
		if (!responder) return this.continueCounterspells(encounter, campaign, caster, payload, queue, rest);
		this.spendReaction(responder, current.option);
		const dc = Number(current.option.dc) || COUNTERSPELL_DC;
		const isPlayer = caster.kind === 'character' || (caster.kind === 'companion' && !!caster.ownerSheetId);
		if (isPlayer) {
			await log(
				encounter,
				`${combatantTitle(responder)}: ${current.option.title} — ${payload.casterName}, ${payload.title}: испытание Выносливости, СЛ ${dc}`,
			);
			const save = await createRequest(encounter, campaign, 'save', caster.key, {
				title: `Контрзаклинание против «${payload.title}»`,
				sourceName: combatantTitle(responder),
				ability: 'Constitution',
				dc,
				counterspell: {cast: payload, queue, rest},
				...(caster.kind === 'companion'
					? {
							companionName: combatantTitle(caster),
							bonus: saveBonusOf(caster, 'Constitution'),
							autoFail: autoFailsSave('Constitution', caster.conditions),
							disadvantage: hasSaveDisadvantage('Constitution', caster.conditions),
						}
					: null),
			});
			return {next: save.id};
		}
		const roll = rollSave(
			saveBonusOf(caster, 'Constitution'),
			hasSaveDisadvantage('Constitution', caster.conditions),
		);
		const countered = autoFailsSave('Constitution', caster.conditions) || roll.total < dc;
		await log(
			encounter,
			`${combatantTitle(responder)}: ${current.option.title} — ${payload.casterName}, ${payload.title}: испытание Выносливости СЛ ${dc} — ${
				roll.total
			} (на кости ${roll.natural}), ${countered ? 'провал, заклинание отменено' : 'успех'}`,
		);
		if (countered) return {countered: true};
		return this.continueCounterspells(encounter, campaign, caster, payload, queue, rest);
	}

	/**
	 * итог испытания Выносливости против Контрзаклинания: провал — заклинание отменено и заклинатель узнаёт это в ответе;
	 * успех — вопрос уходит следующему, кто может ответить на сотворение
	 */
	private async counterspellSave(
		encounter: Encounter,
		campaign: Campaign,
		caster: EncounterCombatant,
		payload: any,
		total: number,
		rolled: string,
	) {
		const countered = !!payload.autoFail || total < payload.dc;
		const {cast, queue, rest} = payload.counterspell as {
			cast: any;
			queue: Responder[][];
			rest?: CounterspellAttempt[];
		};
		await log(
			encounter,
			`${combatantTitle(caster)}: испытание Выносливости против Контрзаклинания (${payload.sourceName}), СЛ ${
				payload.dc
			} — ${rolled}, ${countered ? 'провал, заклинание отменено' : 'успех'}`,
		);
		if (countered) return {total, countered: true};
		const outcome = await this.continueCounterspells(encounter, campaign, caster, cast, queue || [], rest || []);
		return outcome.next ? {total, next: outcome.next} : {total, countered: !!outcome.countered};
	}

	/**
	 * ответ владельца на событие: по каждому своему существу — вариант или ничего (choices: ключ существа → ключ
	 * варианта). Выбранные применяются по порядку — КБ, урон, итог испытания, Контрзаклинание; ответные действия
	 * тратятся. Если событие ещё не решено и есть другие владельцы — вопрос уходит следующему (answer.next)
	 */
	private async answerReaction(
		encounter: Encounter,
		campaign: Campaign,
		request: CombatRequest,
		_target: EncounterCombatant,
		answer: any,
		skip: boolean,
	) {
		const payload = request.payload;
		const groups: Responder[] = payload.groups || [{key: request.targetKey, options: payload.options || []}];
		const chosen = skip
			? []
			: groups.flatMap((group) => {
					const key =
						answer?.choices?.[group.key] ?? (group.key === request.targetKey ? answer?.useKey : undefined);
					const option = group.options.find((candidate) => candidate.key === key);
					const responder = encounter.combatants.find((candidate) => candidate.key === group.key);
					return option && responder ? [{responder, option}] : [];
				});
		if (payload.stage !== 'spellCast') {
			for (const {responder, option} of chosen) this.spendReaction(responder, option);
		}
		const choices = Object.fromEntries(chosen.map(({responder, option}) => [responder.key, option.key]));
		const subject = findCombatant(encounter, payload.protectedKey || request.targetKey);
		const queue = (payload.queue || []) as Responder[][];
		const hasNext = queue.some((group) => group?.length);
		const passOn = async (patch: object) =>
			(await askGroups(encounter, campaign, queue, {...payload, ...patch}))!.id;
		/** чего движок не считает — мастеру в журнал: делается по описанию */
		const manualOf = (option: ResponderOption) =>
			option.note &&
			!(
				option.acBonus ||
				option.forceMiss ||
				option.imposeDisadvantage ||
				option.halveDamage ||
				option.negateDamage ||
				option.reduceDamage ||
				option.redirect ||
				option.addRoll ||
				option.counterspell
			)
				? ` (по описанию: ${option.note})`
				: '';
		const forWhom = (responder: EncounterCombatant) =>
			responder.key === subject.key ? '' : ` за ${combatantTitle(subject)}`;
		const named = (key: string) => {
			const found = encounter.combatants.find((candidate) => candidate.key === key);
			return found ? combatantTitle(found) : key;
		};
		const who = chosen.length
			? chosen
					.map(
						({responder, option}) =>
							`${combatantTitle(responder)}${forWhom(responder)}: ${option.title}${manualOf(option)}`,
					)
					.join('; ')
			: `${groups.map((group) => named(group.key)).join(', ')}: не реагирует`;
		/** кости ответа: игрок мог бросить их сам — по существу в reduceBy/addBy, иначе бросает сервер */
		const rolledFor = (field: 'reduceBy' | 'addBy', key: string, dice: string) => {
			const given = answer?.[field];
			const value = typeof given === 'object' && given ? given[key] : chosen.length === 1 ? given : undefined;
			return value != null ? Number(value) || 0 : rollZoneDamage(dice);
		};

		if (payload.stage === 'hit') {
			const ac = payload.ac + chosen.reduce((sum, {option}) => sum + (option.acBonus || 0), 0);
			const forceMiss = !!payload.forceMiss || chosen.some(({option}) => option.forceMiss);
			let {total, natural} = payload as {total: number; natural?: number};
			if (chosen.some(({option}) => option.imposeDisadvantage) && natural != null) {
				const again = Math.min(natural, rollD20());
				total = total - natural + again;
				natural = again;
			}
			const hit = !forceMiss && natural !== 1 && (natural === 20 || total >= ac);
			await log(
				encounter,
				`${who} — ${payload.attackerName}, ${payload.title}: ${total} против КБ ${ac}, ${hit ? 'попадание' : 'промах'}`,
			);
			if (hit && hasNext) return {choices, next: await passOn({ac, forceMiss, total, natural})};
			/** критический удар от 20 на кости пропадает, если Помеха оставила другой d20; от Паралича цели — остаётся */
			const crit = hit && payload.crit && !(payload.natural === 20 && natural !== 20);
			if (payload.attackId) settlePendingAttack(encounter, payload.attackId, hit, crit);
			return {choices, hit, crit};
		}

		if (payload.stage === 'damage') {
			let parts: DamagePart[] = payload.parts;
			let victimKey = subject.key;
			const notes: string[] = [];
			for (const {responder, option} of chosen) {
				if (option.negateDamage) parts = parts.map((part) => ({...part, amount: 0}));
				if (option.halveDamage) parts = halveParts(parts);
				const reduceBy = option.reduceDamage ? rolledFor('reduceBy', responder.key, option.reduceDamage) : 0;
				if (reduceBy) parts = reduceParts(parts, reduceBy);
				/** принял удар на себя: урон дальше идёт отвечающему */
				if (option.redirect) victimKey = responder.key;
				notes.push(` (${combatantTitle(responder)}: ${option.title}${reduceBy ? ` −${reduceBy}` : ''})`);
				if (manualOf(option))
					await log(encounter, `${combatantTitle(responder)}: ${option.title}${manualOf(option)}`);
			}
			const total = parts.reduce((sum, part) => sum + part.amount, 0);
			const allNotes = `${payload.notes || ''}${notes.join('')}`;
			if (total > 0 && hasNext) {
				return {choices, next: await passOn({parts, total, protectedKey: victimKey, notes: allNotes})};
			}
			const applied = await applyDamageNow(
				encounter,
				campaign,
				findCombatant(encounter, victimKey),
				parts,
				payload.context,
				allNotes,
			);
			if (payload.context?.ability) {
				const saveDamage =
					payload.context.targetKey && victimKey !== payload.context.targetKey
						? {parts: [], total: 0}
						: applied;
				recordSaveDamage(encounter, payload.context as SaveContext, saveDamage);
			}
			return {choices};
		}

		if (payload.stage === 'save') {
			let add = 0;
			for (const {responder, option} of chosen) {
				if (option.addRoll) add += rolledFor('addBy', responder.key, option.addRoll);
			}
			const total = payload.total + add;
			const titles = chosen.filter(({option}) => option.addRoll).map(({option}) => option.title);
			const rolled = add ? `${payload.rolled} + ${add} (${titles.join(', ')}) = ${total}` : payload.rolled;
			await log(encounter, `${who} — ${payload.title}: ${rolled}, ${total >= payload.dc ? 'успех' : 'провал'}`);
			if (total < payload.dc && hasNext) return {choices, next: await passOn({total, rolled})};
			await settleSaveRoll(encounter, campaign, subject, payload.save, total, rolled, false, false);
			return {choices};
		}

		if (payload.stage === 'spellCast') {
			const attempts = chosen
				.filter(({option}) => option.counterspell)
				.map(({responder, option}) => ({key: responder.key, option}));
			if (attempts.length) {
				const cast = {...payload, groups: undefined, queue: undefined};
				const outcome = await this.continueCounterspells(encounter, campaign, subject, cast, queue, attempts);
				return outcome.next ? {choices, next: outcome.next} : {choices, countered: !!outcome.countered};
			}
			await log(encounter, `${who} — ${payload.casterName}, ${payload.title}`);
			if (hasNext) return {choices, next: await passOn({})};
			return {choices, countered: false};
		}
		return {choices};
	}
}

/** цель в бою: не выбыла и стоит в порядке Инициативы, пока идёт бой */
function isInCombat(encounter: Encounter, target: EncounterCombatant) {
	return (
		!target.defeated &&
		!target.outOfCombat &&
		(encounter.status !== 'active' || encounter.order.includes(target.key))
	);
}

/** игрок не может целить в того, кого нет в бою или кто от него скрыт */
function assertPlayerTarget(encounter: Encounter, target: EncounterCombatant, isMaster: boolean) {
	if (isMaster) return;
	if (target.hidden || !isInCombat(encounter, target)) throw new GraphQLError('Этой цели нет в бою');
}

/** состояния персонажа из бланка — в Инициативу идущего боя, чтобы их видели мастер и атакующие */
/** снижение урона из снимка бланка: название, число или кость, виды урона */
function cleanDamageReduction(raw: unknown): CombatSnapshot['damageReduction'] {
	if (!Array.isArray(raw)) return undefined;
	const rules = raw.slice(0, 10).flatMap((rule) => {
		const amount =
			typeof rule?.amount === 'number'
				? Math.max(0, Math.round(rule.amount))
				: typeof rule?.amount === 'string' && /^(\{damage\}|[\dd+\s]{1,16})$/.test(rule.amount)
					? rule.amount
					: undefined;
		if (amount == null) return [];
		return [
			{
				title: String(rule.title || '').slice(0, 255),
				amount,
				damageTypes: Array.isArray(rule.damageTypes) ? rule.damageTypes.map(String).slice(0, 13) : undefined,
			},
		];
	});
	return rules.length ? rules : undefined;
}

async function syncSnapshotConditions(campaignId: string, sheetId: string, raw: unknown) {
	const conditions = Array.isArray(raw) ? raw.map(String).slice(0, 20) : [];
	const found = await Encounter.findOne({where: {campaignId, status: In(['initiative', 'active'])}});
	if (!found?.combatants.some((combatant) => combatant.sheetId === sheetId)) return;
	await serialized(found.id, async () => {
		const encounter = await Encounter.findOne({where: {id: found.id}});
		const combatant = encounter?.combatants.find((candidate) => candidate.sheetId === sheetId);
		if (!encounter || !combatant) return;
		const conditionsBefore = [...combatant.conditions];
		const next = [...conditions, ...combatant.conditions.filter((condition) => SERVER_MARKS.includes(condition))];
		const before = JSON.stringify([encounter.zones, encounter.combatants.map((one) => one.effects)]);
		combatant.conditions = next;
		if (next.some((condition) => condition.toLowerCase() === 'grappled')) combatant.grapplePending = undefined;
		syncGrappledBy(combatant);
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (campaign) await endReleasedGrapples(encounter, campaign);
		await syncPassiveZones(encounter, snapshotOf);
		syncAuraEffects(encounter);
		const after = JSON.stringify([encounter.zones, encounter.combatants.map((one) => one.effects)]);
		if (next.join() === conditionsBefore.join() && before === after && !encounter.fired?.length) return;
		encounter.version += 1;
		if (campaign) await settleTimers(encounter, campaign);
		await encounter.save();
		if (campaign) await notifyEncounter(campaign, encounter.id);
	});
}

/** ауры из снимка бланка: название, размер, кому, эффекты — только известные виды */
function cleanAuras(raw: unknown): CombatSnapshot['auras'] {
	if (!Array.isArray(raw)) return undefined;
	const auras = raw.slice(0, 5).map((aura) => ({
		title: String(aura?.title || 'Аура').slice(0, 255),
		size: Math.max(0, Math.min(300, Math.round(Number(aura?.size) || 0))),
		to: aura?.to === 'enemies' || aura?.to === 'all' ? aura.to : ('allies' as const),
		self: !!aura?.self || undefined,
		effects: cleanEffects(aura?.effects),
	}));
	return auras.length ? auras : undefined;
}
