import {randomInt, randomUUID} from 'crypto';
import {GraphQLError} from 'graphql';
import {FindManyOptions, In, Not} from 'typeorm';
import {Arg, Authorized, Ctx, Field, InputType, Int, Mutation, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Any} from '../Any';
import {Campaign} from '../entity/campaign/Campaign';
import {CombatLog} from '../entity/campaign/CombatLog';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {Attitude, CombatEconomy, Encounter, EncounterCombatant, freshEconomy} from '../entity/campaign/Encounter';
import {saveWithReceipt} from '../lib/combat-receipts';
import {addedSpend, applyEconomy, applySpends, CombatSpendInput, spendMonsterTrait} from '../lib/combat-economy';
import {cleanOnEnd} from '../lib/combat-effects';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {Monster} from '../entity/monster/Monster';
import {Context} from '../lib/context.interface';
import {
	canReopen,
	endsUnit,
	endTurn,
	cleanTeam,
	ENEMIES_TEAM,
	insertIntoOrder,
	PLAYERS_TEAM,
	isBloodied,
	moveInOrder,
	removeFromOrder,
	reopenTurn,
	resolvePause,
	rollback,
	rollInitiative,
	skipUnit,
	startCombat,
	startLegendary,
	undoEndTurn,
	takeTimers,
	teamOf,
} from '../lib/encounter-engine';
import {
	assertNoPendingChecks,
	combatantTitle,
	concentrationQueue,
	DODGING,
	endOnAction,
	endTimer,
	log,
	notifyCompanion,
	setConcentrationQueue,
	settleTimers,
	severLimbs,
	syncGrappledBy,
} from '../lib/combat-pipeline';
import {placeSheetCompanions} from '../lib/sheet-companions';
import {removeZones} from '../lib/combat-zones';
import {syncAuraEffects} from '../lib/combat-passive-zones';
import {CampaignCompanion} from '../entity/campaign/CampaignCompanion';
import {
	assertEncounterNotFinished,
	findCombatant,
	loadEncounter,
	notifyEncounter,
	serialized,
} from '../lib/encounter-access';
import {monsterCombatant} from '../lib/monster-combatant';
import {regrowLimbs} from '../lib/combat-turns';
import {monsterHitPoints, monsterInitiativeBonus} from '../lib/monster-stats';
import {syncRoster} from '../lib/encounter-roster';
import {stemLikeTerms} from '../search/text';

const ATTITUDES: Attitude[] = ['hostile', 'neutral', 'friendly'];
const MAX_BATCH = 30;
const MONSTER_SEARCH_LIMIT = 30;
const FINISHED_SHOWN = 5;

@ObjectType()
class EncounterMonsterOption {
	@Field()
	id: string;

	@Field()
	title: string;

	@Field({nullable: true})
	cr?: string;

	@Field({nullable: true})
	tokenPath?: string;
}

@InputType()
class CombatantPatch {
	@Field({nullable: true})
	name?: string;

	@Field({nullable: true})
	hidden?: boolean;

	@Field({nullable: true})
	outOfCombat?: boolean;

	@Field({nullable: true})
	attitude?: string;

	/** команда от 1 до 10 */
	@Field(() => Int, {nullable: true})
	team?: number;

	@Field({nullable: true})
	surprised?: boolean;

	@Field(() => Int, {nullable: true})
	initiative?: number;

	@Field(() => Int, {nullable: true})
	hp?: number;

	@Field(() => Int, {nullable: true})
	hpMax?: number;

	@Field(() => Int, {nullable: true})
	ac?: number;

	@Field(() => [String], {nullable: true})
	conditions?: string[];

	@Field({nullable: true})
	deathSaves?: boolean;

	@Field({nullable: true})
	inLair?: boolean;

	@Field({nullable: true})
	defeated?: boolean;

	/** форма после Перевоплощения; пустая строка — истинная */
	@Field({nullable: true})
	form?: string;

	/** что написать в журнал о смене формы: «Змея», «Морская форма, восстанавливает 9 ПЗ» */
	@Field({nullable: true})
	formNote?: string;
}

/**
 * сцены по порядку: сначала сортируются одни id, потом грузятся строки — иначе MySQL сортирует их вместе с большими
 * JSON-колонками и упирается в sort buffer
 */
async function sortedEncounters(options: FindManyOptions<Encounter>) {
	const ids = (await Encounter.find({...options, select: {id: true}})).map(({id}) => id);
	if (!ids.length) return [];
	const rows = await Encounter.find({where: {id: In(ids)}});
	return ids.flatMap((id) => rows.filter((row) => row.id === id));
}

@Resolver()
@Service()
export class EncounterResolver {
	@Authorized()
	@Query(() => [Encounter])
	async campaignEncounters(@Arg('campaignId') campaignId: string, @Ctx() {user}: Context) {
		await this.findMastered(campaignId, user!.id);
		const open = await sortedEncounters({
			where: {campaignId, status: Not('finished')},
			order: {createdAt: 'ASC'},
		});
		const finished = await sortedEncounters({
			where: {campaignId, status: 'finished'},
			order: {updatedAt: 'DESC'},
			take: FINISHED_SHOWN,
		});
		return [...open, ...finished].map((encounter) => this.forMaster(encounter));
	}

	/** бой глазами игрока: без скрытых и выбывших, без ПЗ и КБ существ мастера */
	@Authorized()
	@Query(() => Encounter, {nullable: true})
	async sheetEncounter(@Arg('sheetId') sheetId: string, @Ctx() {user}: Context) {
		const sheet = await CharacterSheet.findOne({where: {id: sheetId, userId: user!.id}});
		if (!sheet?.campaignId) return null;
		const [encounter] = await sortedEncounters({
			where: {campaignId: sheet.campaignId, status: In(['initiative', 'active'])},
			order: {updatedAt: 'DESC'},
			take: 1,
		});
		return encounter ? this.forPlayers(encounter, sheetId) : null;
	}

	@Authorized()
	@Query(() => [EncounterMonsterOption])
	async encounterMonsters(@Arg('text') text: string) {
		const terms = stemLikeTerms(text);
		if (!terms.length) return [];
		let query = Monster.createQueryBuilder('monster')
			.leftJoin('monster.token', 'token')
			.select(['monster.id', 'monster.title', 'monster.cr', 'token.id', 'token.path'])
			.orderBy('monster.title', 'ASC')
			.take(MONSTER_SEARCH_LIMIT);
		for (const [i, stem] of terms.entries()) {
			query = query.andWhere(`(monster.title LIKE :s${i} OR monster.originalTitle LIKE :s${i})`, {
				[`s${i}`]: `%${stem}%`,
			});
		}
		const monsters = await query.getMany();
		return monsters.map((monster) => ({
			id: monster.id,
			title: monster.title,
			cr: monster.cr,
			tokenPath: monster.token?.path,
		}));
	}

	@Authorized()
	@Mutation(() => Encounter)
	async createEncounter(@Arg('campaignId') campaignId: string, @Arg('title') title: string, @Ctx() {user}: Context) {
		const campaign = await this.findMastered(campaignId, user!.id);
		const encounter = await Encounter.create({
			campaignId,
			title: this.cleanTitle(title),
			status: 'draft',
			combatants: [],
			order: [],
			active: [],
			reopened: [],
			pause: null,
			units: [],
			history: [],
		}).save();
		await this.notify(campaign, encounter);
		return encounter;
	}

	@Authorized()
	@Mutation(() => Encounter)
	async renameEncounter(@Arg('id') id: string, @Arg('title') title: string, @Ctx() {user}: Context) {
		return this.change(id, user!.id, 'master', async (encounter) => {
			encounter.title = this.cleanTitle(title);
		});
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deleteEncounter(@Arg('id') id: string, @Ctx() {user}: Context) {
		const encounter = await Encounter.findOne({where: {id}});
		if (!encounter) throw new GraphQLError('Сцена не найдена');
		const campaign = await this.findMastered(encounter.campaignId, user!.id);
		await CombatLog.delete({encounterId: id});
		await CombatRequest.delete({encounterId: id});
		await encounter.remove();
		await this.notify(campaign, {id});
		return true;
	}

	/** пачка существ одного вида: общая Инициатива, ПЗ у каждого свои */
	@Authorized()
	@Mutation(() => Encounter)
	async addMonsters(
		@Arg('encounterId') encounterId: string,
		@Arg('monsterId') monsterId: string,
		@Arg('count', () => Int) count: number,
		@Arg('name', () => String, {nullable: true}) name: string | null,
		@Arg('attitude', () => String, {nullable: true}) attitude: string | null,
		@Arg('team', () => Int, {nullable: true}) team: number | null,
		@Arg('hidden', {nullable: true}) hidden: boolean,
		@Arg('outOfCombat', {nullable: true}) outOfCombat: boolean,
		@Arg('surprised', {nullable: true}) surprised: boolean,
		@Ctx() {user}: Context,
	) {
		const monster = await Monster.findOne({where: {id: monsterId}, relations: {token: true}});
		if (!monster) throw new GraphQLError('Чудовище не найдено');
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) => {
			const amount = Math.max(1, Math.min(MAX_BATCH, Math.floor(count) || 1));
			const title = name?.trim().slice(0, 255) || monster.title;
			const already = encounter.combatants.filter(
				(combatant) => combatant.monsterId === monsterId && combatant.name === title,
			).length;
			const hitPoints = Array.from({length: amount}, () => monsterHitPoints(monster.hp, campaign.rollMonsterHp));
			const initiativeBonus = monsterInitiativeBonus(monster);
			const groupKey = randomUUID();
			const isSurprised = !!surprised;
			const rollOne = () =>
				encounter.status === 'draft'
					? null
					: rollInitiative(initiativeBonus, isSurprised && campaign.surpriseRule === 'disadvantage');
			const initiative = rollOne();
			const added = Array.from({length: amount}, (_, index) =>
				monsterCombatant(monster, {
					groupKey: campaign.groupInitiative ? groupKey : randomUUID(),
					name: title,
					number: amount > 1 || already ? already + index + 1 : undefined,
					hidden,
					outOfCombat,
					attitude: ATTITUDES.includes(attitude as Attitude) ? (attitude as Attitude) : 'hostile',
					team: cleanTeam(team) ?? (attitude === 'friendly' ? PLAYERS_TEAM : ENEMIES_TEAM),
					surprised: isSurprised,
					initiative: campaign.groupInitiative ? initiative : rollOne(),
					initiativeBonus,
					hp: hitPoints[index],
				}),
			);
			encounter.combatants = [...encounter.combatants, ...added];
			if (encounter.status === 'active' && !outOfCombat)
				added.forEach(({key}) => insertIntoOrder(encounter, key));
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async updateCombatant(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('patch', () => CombatantPatch) patch: CombatantPatch,
		/** траты хода на правку тем же запросом: смена облика действием */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			if (encounter.status === 'active') await applySpends(encounter, spends, user!.id, true);
			const combatant = this.combatant(encounter, key);
			if (patch.name != null && patch.name.trim()) combatant.name = patch.name.trim().slice(0, 255);
			if (patch.hidden != null) combatant.hidden = patch.hidden;
			if (patch.outOfCombat != null && !!combatant.outOfCombat !== patch.outOfCombat) {
				combatant.outOfCombat = patch.outOfCombat || undefined;
				if (patch.outOfCombat) removeFromOrder(encounter, key, campaign.surpriseRule === 'skipTurn');
				else if (encounter.status !== 'draft') {
					combatant.initiative ??= rollInitiative(combatant.initiativeBonus, false);
					if (encounter.status === 'active' && !combatant.defeated) insertIntoOrder(encounter, key);
				}
			}
			if (patch.attitude != null && ATTITUDES.includes(patch.attitude as Attitude)) {
				combatant.attitude = patch.attitude as Attitude;
			}
			const team = cleanTeam(patch.team);
			if (team && team !== teamOf(combatant)) {
				combatant.team = team;
				combatant.effects = combatant.effects?.filter((effect) => effect.kind !== 'team');
				if (encounter.status !== 'draft')
					await log(encounter, `${combatantTitle(combatant)} теперь в команде ${team}`);
			}
			if (patch.surprised != null) combatant.surprised = patch.surprised;
			if (patch.hpMax != null) combatant.hpMax = Math.max(1, patch.hpMax);
			if (patch.hp != null) {
				const before = combatant.hp ?? 0;
				combatant.hp = Math.max(0, Math.min(patch.hp, combatant.hpMax ?? patch.hp));
				if (combatant.hp > before) regrowLimbs(combatant);
			}
			if (patch.ac != null) combatant.ac = patch.ac;
			if (patch.conditions) {
				combatant.conditions = [...new Set(patch.conditions)];
				combatant.grapplePending = undefined;
				syncGrappledBy(combatant);
			}
			if (patch.deathSaves != null) combatant.deathSaves = patch.deathSaves;
			if (patch.form != null) {
				combatant.form = patch.form || undefined;
				if (patch.formNote)
					await log(encounter, `${combatantTitle(combatant)} перевоплощается: ${patch.formNote}`);
			}
			if (patch.inLair != null && combatant.legendaryLair) {
				combatant.inLair = patch.inLair || undefined;
				const max = patch.inLair
					? combatant.legendaryLair
					: combatant.legendaryBase || combatant.legendaryMax || 0;
				combatant.legendaryLeft = Math.max(
					0,
					(combatant.legendaryLeft ?? max) + max - (combatant.legendaryMax ?? max),
				);
				combatant.legendaryMax = max;
			}
			if (patch.initiative != null) this.setInitiativeValue(encounter, combatant, patch.initiative);
			const skipRule = campaign.surpriseRule === 'skipTurn';
			const dropsOut =
				(combatant.kind === 'monster' || combatant.kind === 'companion') &&
				combatant.hp === 0 &&
				!combatant.deathSaves;
			if ((patch.defeated || (patch.hp != null && dropsOut)) && !combatant.defeated) {
				combatant.defeated = true;
				removeFromOrder(encounter, key, skipRule);
			} else if (patch.defeated === false && combatant.defeated) {
				combatant.defeated = false;
				if (combatant.hp === 0) combatant.hp = 1;
				if (encounter.status === 'active' && combatant.initiative != null) insertIntoOrder(encounter, key);
			}
			if (combatant.companionId) {
				await CampaignCompanion.update(combatant.companionId, {
					name: combatant.name,
					hp: combatant.hp ?? 0,
					hpMax: combatant.hpMax ?? 1,
					conditions: combatant.conditions,
				});
				await notifyCompanion(campaign);
			}
		});
	}

	/** убрать из сцены совсем */
	@Authorized()
	@Mutation(() => Encounter)
	async removeCombatant(@Arg('encounterId') encounterId: string, @Arg('key') key: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) => {
			removeFromOrder(encounter, key, campaign.surpriseRule === 'skipTurn');
			encounter.combatants = encounter.combatants.filter((combatant) => combatant.key !== key);
		});
	}

	/** персонажи компании, которых ещё нет в сцене */
	@Authorized()
	@Mutation(() => Encounter)
	async addCharacters(@Arg('encounterId') encounterId: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) =>
			syncRoster(encounter, campaign.surpriseRule === 'skipTurn'),
		);
	}

	/** сцена началась: игроки бросают Инициативу, у существ мастера она бросается сразу */
	@Authorized()
	@Mutation(() => Encounter)
	async activateEncounter(@Arg('id') id: string, @Ctx() {user}: Context) {
		return this.change(id, user!.id, 'master', async (encounter, campaign) => {
			if (encounter.status !== 'draft') throw new GraphQLError('Сцена уже запущена');
			const running = await Encounter.findOne({
				where: {campaignId: campaign.id, status: In(['initiative', 'active'])},
			});
			if (running) throw new GraphQLError(`Сначала закончите бой «${running.title}»`);
			await syncRoster(encounter);
			const rolled = new Map<string, number>();
			for (const combatant of encounter.combatants) {
				if (combatant.kind === 'character' || combatant.sheetCompanionKey || combatant.initiative != null)
					continue;
				if (!rolled.has(combatant.groupKey)) {
					rolled.set(
						combatant.groupKey,
						rollInitiative(
							combatant.initiativeBonus,
							combatant.surprised && campaign.surpriseRule === 'disadvantage',
						),
					);
				}
				combatant.initiative = rolled.get(combatant.groupKey);
			}
			encounter.status = 'initiative';
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async startEncounter(@Arg('id') id: string, @Ctx() {user}: Context) {
		return this.change(id, user!.id, 'master', async (encounter, campaign) => {
			if (encounter.status !== 'initiative') throw new GraphQLError('Бой уже идёт или сцена не запущена');
			startCombat(encounter, campaign.surpriseRule === 'skipTurn');
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async finishEncounter(@Arg('id') id: string, @Ctx() {user}: Context) {
		return this.change(id, user!.id, 'master', async (encounter) => {
			encounter.status = 'finished';
			await CombatRequest.update({encounterId: encounter.id, status: 'pending'}, {status: 'skipped'});
			await CombatRequest.delete({encounterId: encounter.id, kind: 'receipt' as never});
			encounter.active = [];
			encounter.reopened = [];
			encounter.pause = null;
			encounter.timers = null;
			encounter.saveResults = null;
			encounter.zones = null;
		});
	}

	/** Инициатива: игрок — за своего персонажа, мастер — за любого */
	@Authorized()
	@Mutation(() => Encounter)
	async setInitiative(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('value', () => Int) value: number,
		@Arg('bonus', () => Int, {nullable: true}) bonus: number | null,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, key, async (encounter) => {
			assertEncounterNotFinished(encounter);
			const combatant = this.combatant(encounter, key);
			if (bonus != null) combatant.initiativeBonus = bonus;
			this.setInitiativeValue(encounter, combatant, value);
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async endCombatTurn(@Arg('encounterId') encounterId: string, @Arg('key') key: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, key, async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			assertNoPendingChecks(encounter);
			if (endsUnit(encounter, key)) await severLimbs(encounter, campaign);
			endTurn(encounter, key, campaign.surpriseRule === 'skipTurn');
		});
	}

	/** траты хода: Действие, Бонусное, Ответное, атаки, заклинание с ячейкой; тратить Действие можно только в свой ход */
	@Authorized()
	@Mutation(() => Encounter)
	async setCombatEconomy(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('economy', () => CombatEconomy) economy: CombatEconomy,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, key, async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			if (encounter.status !== 'active') throw new GraphQLError('Бой ещё не начался');
			applyEconomy(encounter, this.combatant(encounter, key), economy, campaign.masterId === user!.id);
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async undoEndCombatTurn(@Arg('encounterId') encounterId: string, @Arg('key') key: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, key, async (encounter) => {
			assertEncounterNotFinished(encounter);
			if (!undoEndTurn(encounter, key)) throw new GraphQLError('Ход уже перешёл дальше');
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async reopenCombatTurn(@Arg('encounterId') encounterId: string, @Arg('key') key: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, 'master', async (encounter) => {
			assertEncounterNotFinished(encounter);
			if (!canReopen(encounter, key)) {
				throw new GraphQLError('После этого игрока уже ходил другой игрок');
			}
			reopenTurn(encounter, key);
		});
	}

	/** легендарное действие после чужого хода: key — чьё, без него — пропустить */
	@Authorized()
	@Mutation(() => Encounter)
	async resolveLegendary(
		@Arg('encounterId') encounterId: string,
		@Arg('key', () => String, {nullable: true}) key: string | null,
		@Arg('cost', () => Int, {nullable: true}) cost: number | null,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			assertNoPendingChecks(encounter);
			resolvePause(encounter, campaign.surpriseRule === 'skipTurn', key || undefined, cost || 1);
		});
	}

	/** легендарное действие начато: заряды списаны, пауза остаётся до «Готово» мастера */
	@Authorized()
	@Mutation(() => Encounter)
	async startLegendary(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('cost', () => Int, {nullable: true}) cost: number | null,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, 'master', async (encounter) => {
			assertEncounterNotFinished(encounter);
			if (!startLegendary(encounter, key, cost || 1)) {
				throw new GraphQLError('Сейчас это легендарное действие не совершить');
			}
		});
	}

	/** способность чудовища с перезарядкой или «N в день»: до перезарядки или исчерпания её не применить */
	@Authorized()
	@Mutation(() => Encounter)
	async spendMonsterTrait(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('traitId') traitId: string,
		@Arg('title') title: string,
		@Arg('recharge', () => Int, {nullable: true}) recharge: number | null,
		@Arg('perDay', () => Int, {nullable: true}) perDay: number | null,
		@Arg('untilTurn', {nullable: true}) untilTurn: boolean,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, 'master', async (encounter) => {
			assertEncounterNotFinished(encounter);
			spendMonsterTrait(this.combatant(encounter, key), {
				id: traitId,
				title,
				recharge: recharge ?? undefined,
				perDay: perDay ?? undefined,
				untilTurn,
			});
		});
	}

	/**
	 * эффект бланка в бою кончится сам: заклинание или включённый эффект с длительностью в раундах;
	 * считается по началу ходов персонажа, повторный вызов с тем же sheetKey заменяет таймер
	 */
	@Authorized()
	@Mutation(() => Encounter)
	async setSheetTimer(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('sheetKey') sheetKey: string,
		@Arg('title') title: string,
		@Arg('rounds', () => Int) rounds: number,
		@Arg('onEnd', () => Any, {nullable: true}) rawOnEnd: unknown,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, key, async (encounter) => {
			assertEncounterNotFinished(encounter);
			if (encounter.status !== 'active') return;
			const target = this.combatant(encounter, key);
			const timerTitle = title.trim().slice(0, 255) || 'Эффект';
			const onEnd = cleanOnEnd(rawOnEnd);
			takeTimers(encounter, (timer) => timer.targetKey === target.key && timer.sheetKey === sheetKey);
			encounter.timers = [
				...(encounter.timers || []),
				{
					id: randomUUID(),
					targetKey: target.key,
					title: timerTitle,
					boundary: 'targetTurnStart',
					turns: Math.max(1, Math.min(100, Math.round(rounds))),
					sheetKey: sheetKey.slice(0, 255),
					onEnd: onEnd ? {...onEnd, title: timerTitle} : undefined,
				},
			];
		});
	}

	/** бланк сам закончил эффект: таймер больше не нужен */
	@Authorized()
	@Mutation(() => Encounter)
	async endSheetTimer(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('sheetKey') sheetKey: string,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, key, async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			const own = takeTimers(encounter, (timer) => timer.targetKey === key && timer.sheetKey === sheetKey);
			for (const timer of own) await endTimer(encounter, campaign, timer, 'эффект закончился', true);
			const caused = takeTimers(encounter, (timer) => timer.sourceKey === key && timer.sheetKey === sheetKey);
			for (const timer of caused) await endTimer(encounter, campaign, timer, 'заклинание закончилось');
			removeZones(encounter, (zone) => zone.sourceKey === key && zone.sheetKey === sheetKey);
			syncAuraEffects(encounter);
		});
	}

	/**
	 * испытание Концентрации брошено: игрок присылает итог, мастер может снять ожидание без итога, если игрок отошёл;
	 * при провале Концентрацию заканчивает сам бланк; down — испытания не было: персонаж на 0 ПЗ или Концентрации уже нет
	 */
	@Authorized()
	@Mutation(() => Encounter)
	async resolveConcentrationCheck(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('total', () => Int, {nullable: true}) total: number | null,
		@Ctx() {user}: Context,
		@Arg('down', {nullable: true}) down?: boolean,
		@Arg('checkId', {nullable: true}) checkId?: string,
	) {
		return this.change(encounterId, user!.id, key, async (encounter) => {
			assertEncounterNotFinished(encounter);
			const combatant = this.combatant(encounter, key);
			const queue = concentrationQueue(combatant);
			const index = checkId ? queue.findIndex((check) => check.id === checkId) : 0;
			const check = queue[index];
			if (!check) return;
			setConcentrationQueue(
				combatant,
				queue.filter((_, other) => other !== index),
			);
			await log(
				encounter,
				down
					? `${combatantTitle(combatant)}: Концентрация (${check.spell}) прервана — испытание не нужно`
					: total == null
						? `${combatantTitle(combatant)}: испытание Концентрации (${check.spell}) — ожидание снято мастером`
						: `${combatantTitle(combatant)}: Концентрация (${check.spell}), испытание Выносливости СЛ ${
								check.dc
							} — ${total}, ${total >= check.dc ? 'сохраняет' : 'теряет'}`,
			);
		});
	}

	/**
	 * участник сотворил заклинание: кончаются эффекты, которые от этого слетают, — Невидимость; economy — траты хода
	 * на сотворение, тем же запросом
	 */
	@Authorized()
	@Mutation(() => Encounter)
	async combatCastSpell(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('economy', () => CombatEconomy, {nullable: true}) economy: CombatEconomy | null,
		/** траты хода и способностей чудовища тем же запросом */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, key, async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			if (encounter.status !== 'active') return;
			const combatant = this.combatant(encounter, key);
			await applySpends(encounter, spends, user!.id, campaign.masterId === user!.id);
			if (economy)
				applyEconomy(
					encounter,
					combatant,
					addedSpend(combatant.economy || freshEconomy(), economy),
					campaign.masterId === user!.id,
				);
			await endOnAction(encounter, campaign, key, 'castSpell');
		});
	}

	/** Уклонение: до начала своего следующего хода атаки по участнику с помехой; economy — потраченное Действие */
	@Authorized()
	@Mutation(() => Encounter)
	async combatDodge(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('economy', () => CombatEconomy, {nullable: true}) economy: CombatEconomy | null,
		/** траты хода и способностей чудовища тем же запросом */
		@Arg('spends', () => [CombatSpendInput], {nullable: true}) spends: CombatSpendInput[] | null,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, key, async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			if (encounter.status !== 'active') return;
			const combatant = this.combatant(encounter, key);
			await applySpends(encounter, spends, user!.id, campaign.masterId === user!.id);
			if (economy)
				applyEconomy(
					encounter,
					combatant,
					addedSpend(combatant.economy || freshEconomy(), economy),
					campaign.masterId === user!.id,
				);
			if (!combatant.conditions.includes(DODGING)) combatant.conditions = [...combatant.conditions, DODGING];
			takeTimers(encounter, (timer) => timer.targetKey === key && !!timer.conditions?.includes(DODGING));
			encounter.timers = [
				...(encounter.timers || []),
				{
					id: randomUUID(),
					targetKey: key,
					title: 'Уклонение',
					boundary: 'targetTurnStart',
					turns: 1,
					conditions: [DODGING],
				},
			];
		});
	}

	/** мастер передаёт ход дальше за всех, кто ходит сейчас */
	@Authorized()
	@Mutation(() => Encounter)
	async skipCombatTurn(@Arg('encounterId') encounterId: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			assertNoPendingChecks(encounter);
			if (!encounter.pause) await severLimbs(encounter, campaign);
			skipUnit(encounter, campaign.surpriseRule === 'skipTurn');
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async rollbackEncounter(@Arg('encounterId') encounterId: string, @Ctx() {user}: Context) {
		return this.change(encounterId, user!.id, 'master', async (encounter, campaign) => {
			assertEncounterNotFinished(encounter);
			if (!rollback(encounter)) throw new GraphQLError('Откатывать некуда');
			await syncRoster(encounter, campaign.surpriseRule === 'skipTurn');
		});
	}

	@Authorized()
	@Mutation(() => Encounter)
	async moveCombatant(
		@Arg('encounterId') encounterId: string,
		@Arg('key') key: string,
		@Arg('index', () => Int) index: number,
		@Ctx() {user}: Context,
	) {
		return this.change(encounterId, user!.id, 'master', async (encounter) => {
			assertEncounterNotFinished(encounter);
			moveInOrder(encounter, key, index);
		});
	}

	private setInitiativeValue(encounter: Encounter, combatant: EncounterCombatant, value: number) {
		const group =
			combatant.kind === 'monster'
				? encounter.combatants.filter((candidate) => candidate.groupKey === combatant.groupKey)
				: [combatant];
		for (const member of group) {
			member.initiative = Math.max(-10, Math.min(60, Math.round(value)));
			if (encounter.status !== 'active' || member.defeated || encounter.active.includes(member.key)) continue;
			const index = encounter.order.indexOf(member.key);
			if (index >= 0) {
				encounter.order.splice(index, 1);
				if (index < encounter.turnIndex) encounter.turnIndex -= 1;
			}
			insertIntoOrder(encounter, member.key);
		}
		if (combatant.kind === 'character') placeSheetCompanions(encounter, combatant);
	}

	/**
	 * изменение боя по очереди: who — 'master' или ключ участника, за которого действует игрок
	 * (мастер может действовать за любого)
	 */
	private async change(
		id: string,
		userId: string,
		who: string,
		mutate: (encounter: Encounter, campaign: Campaign) => Promise<unknown>,
	) {
		return serialized(id, async () => {
			const {encounter, campaign, isMaster} = await loadEncounter(id, userId, who);
			await mutate(encounter, campaign);
			await settleTimers(encounter, campaign);
			encounter.version += 1;
			await saveWithReceipt(encounter, undefined, undefined);
			await this.notify(campaign, encounter);
			return isMaster ? this.forMaster(encounter) : this.forPlayers(encounter);
		});
	}

	private combatant(encounter: Encounter, key: string) {
		return findCombatant(encounter, key);
	}

	private forMaster(encounter: Encounter) {
		for (const combatant of encounter.combatants) combatant.bloodied = isBloodied(combatant);
		encounter.reopenable =
			encounter.status === 'active'
				? encounter.combatants.filter(({key}) => canReopen(encounter, key)).map(({key}) => key)
				: [];
		return encounter;
	}

	/** sheetId — чей бланк смотрит: ему отдаются итоги испытаний, которые отправил он или его спутник */
	private forPlayers(encounter: Encounter, sheetId?: string): Encounter {
		const visible = encounter.combatants.filter((combatant) => !combatant.outOfCombat && !combatant.defeated);
		const keys = new Set(visible.map(({key}) => key));
		const copy = Encounter.create({
			...encounter,
			combatants: visible.map((combatant) => {
				const bloodied = isBloodied(combatant);
				if (combatant.kind !== 'monster') return {...combatant, bloodied};
				const anonymous = combatant.hidden
					? {
							name: '?',
							number: undefined,
							tokenPath: undefined,
							monsterId: undefined,
							groupKey: combatant.key,
						}
					: null;
				return {
					...combatant,
					...anonymous,
					bloodied,
					hp: undefined,
					hpMax: undefined,
					ac: undefined,
					legendaryMax: undefined,
					legendaryLeft: undefined,
					legendaryResistanceMax: undefined,
					legendaryResistanceLeft: undefined,
					spentTraits: undefined,
					saveBonuses: undefined,
					form: undefined,
					initiativeBonus: 0,
				};
			}),
			order: encounter.order.filter((key) => keys.has(key)),
			active: encounter.active.filter((key) => keys.has(key)),
			reopened: encounter.reopened.filter((key) => keys.has(key)),
			pause: encounter.pause ? {...encounter.pause, afterKeys: [], candidateKeys: []} : null,
			saveResults: this.ownSaveResults(encounter, sheetId),
			timers: (encounter.timers || []).filter((timer) =>
				visible.some((combatant) => combatant.key === timer.targetKey && combatant.kind !== 'monster'),
			),
			units: [],
			history: [],
			reopenable: [],
		});
		return copy;
	}

	/** итоги испытаний, отправленных этим бланком или его спутником: без бросков целей — игрок видит только свои числа */
	private ownSaveResults(encounter: Encounter, sheetId?: string) {
		if (!sheetId) return null;
		const own = new Set(
			encounter.combatants
				.filter((combatant) => combatant.sheetId === sheetId || combatant.ownerSheetId === sheetId)
				.map(({key}) => key),
		);
		const hidden = new Set(encounter.combatants.filter((combatant) => combatant.hidden).map(({key}) => key));
		const rows = (encounter.saveResults || [])
			.filter((row) => row.sourceKey && own.has(row.sourceKey))
			.map((row) => ({
				...row,
				...(hidden.has(row.targetKey) ? {name: '?'} : null),
				rolled: undefined,
			}));
		return rows.length ? rows : null;
	}

	private async notify(campaign: Campaign, encounter: {id: string}) {
		await notifyEncounter(campaign, encounter.id);
	}

	private async findMastered(id: string, userId: string) {
		const campaign = await Campaign.findOne({where: {id, masterId: userId}});
		if (!campaign) throw new GraphQLError('Компания не найдена');
		return campaign;
	}

	private cleanTitle(title: string) {
		const cleaned = title.trim().slice(0, 255);
		if (!cleaned) throw new GraphQLError('Укажите название сцены');
		return cleaned;
	}
}
