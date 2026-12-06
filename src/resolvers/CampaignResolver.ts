import {randomInt} from 'crypto';
import {GraphQLError} from 'graphql';
import {In} from 'typeorm';
import {Arg, Authorized, Ctx, Field, Mutation, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Any} from '../Any';
import {Campaign} from '../entity/campaign/Campaign';
import {CampaignTransfer, TRANSFER_KINDS, TransferKind} from '../entity/campaign/CampaignTransfer';
import {CombatLog} from '../entity/campaign/CombatLog';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {Encounter} from '../entity/campaign/Encounter';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {User} from '../entity/User';
import {Context} from '../lib/context.interface';
import {refreshRunningEncounter} from '../lib/encounter-roster';
import {publishCampaignChange} from '../lib/sheet-events';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MASTER_NAME = 'Мастер';
const RECENT_TRANSFERS = 50;

@ObjectType()
class CampaignMember {
	@Field()
	sheetId: string;

	/** имя персонажа */
	@Field()
	name: string;

	/** ник игрока: только мастеру */
	@Field({nullable: true})
	playerName?: string;

	/** виды костей, которые у персонажа уже есть или ждут ответа: второй такой ему не дать */
	@Field(() => [String])
	heldDice: string[];
}

@ObjectType()
class CampaignInfo {
	@Field()
	id: string;

	@Field()
	title: string;

	@Field({nullable: true})
	description?: string;

	@Field()
	masterName: string;

	@Field()
	critRule: string;

	@Field()
	surpriseRule: string;
}

/** компания глазами игрока: участники без подробностей и передачи его бланка */
@ObjectType()
class SheetCampaign {
	@Field(() => CampaignInfo)
	campaign: CampaignInfo;

	@Field(() => [CampaignMember])
	members: CampaignMember[];

	/** ждут ответа этого бланка */
	@Field(() => [CampaignTransfer])
	incoming: CampaignTransfer[];

	/** отправленные этим бланком и ещё не закрытые: ждут ответа или отклонены и ждут возврата */
	@Field(() => [CampaignTransfer])
	outgoing: CampaignTransfer[];
}

/** компания глазами мастера: бланки целиком для сводки и последние передачи */
@ObjectType()
class MasterCampaign {
	@Field(() => Campaign)
	campaign: Campaign;

	@Field(() => [CampaignMember])
	members: CampaignMember[];

	@Field(() => [CharacterSheet])
	sheets: CharacterSheet[];

	@Field(() => [CampaignTransfer])
	transfers: CampaignTransfer[];
}

const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];

/** у отправителя есть то, что он передаёт: монеты на себе и во вместилищах, предметы во всех записях */
function checkStock(data: any, kind: string, payload: any) {
	if (kind === 'coins') {
		const places = [data?.coins || {}, ...Object.values(data?.containerCoins || {})] as Record<string, number>[];
		for (const coin of COINS) {
			const wanted = Number(payload?.coins?.[coin]) || 0;
			if (wanted < 0) throw new GraphQLError('Неверное количество монет');
			const owned = places.reduce((total, place) => total + (Number(place?.[coin]) || 0), 0);
			if (wanted > owned) throw new GraphQLError('Столько монет у персонажа нет');
		}
	}
	if (kind === 'item') {
		const wanted = Number(payload?.quantity) || 0;
		const owned = ((data?.equipment || []) as {itemId: string; quantity: number}[])
			.filter((entry) => entry.itemId === payload?.itemId)
			.reduce((total, entry) => total + (Number(entry.quantity) || 0), 0);
		if (wanted < 1 || wanted > owned) throw new GraphQLError('Столько таких предметов у персонажа нет');
	}
}

const heldDice = (sheet: CharacterSheet, pending: CampaignTransfer[]) => [
	...new Set([
		...((sheet.data?.grantedDice || []) as {kind: string}[]).map(({kind}) => kind),
		...pending
			.filter((transfer) => transfer.toSheetId === sheet.id && transfer.kind === 'die')
			.map((transfer) => String(transfer.payload?.kind)),
	]),
];

@Resolver()
@Service()
export class CampaignResolver {
	@Authorized()
	@Query(() => [Campaign])
	async myCampaigns(@Ctx() {user}: Context) {
		return Campaign.find({where: {masterId: user!.id}, order: {updatedAt: 'DESC'}});
	}

	@Authorized()
	@Query(() => MasterCampaign)
	async campaign(@Arg('id') id: string, @Ctx() {user}: Context): Promise<MasterCampaign> {
		const campaign = await this.findMastered(id, user!.id);
		const sheets = await CharacterSheet.find({where: {campaignId: id}, order: {name: 'ASC'}});
		const transfers = await CampaignTransfer.find({
			where: {campaignId: id},
			order: {createdAt: 'DESC'},
			take: RECENT_TRANSFERS,
		});
		return {campaign, sheets, members: await this.members(sheets, true), transfers};
	}

	@Authorized()
	@Query(() => SheetCampaign, {nullable: true})
	async sheetCampaign(@Arg('sheetId') sheetId: string, @Ctx() {user}: Context): Promise<SheetCampaign | null> {
		const sheet = await this.findOwnSheet(sheetId, user!.id);
		if (!sheet.campaignId) return null;
		const campaign = await Campaign.findOne({where: {id: sheet.campaignId}});
		if (!campaign) return null;
		const master = await User.findOne({where: {id: campaign.masterId}});
		const sheets = await CharacterSheet.find({where: {campaignId: campaign.id}, order: {name: 'ASC'}});
		const incoming = await CampaignTransfer.find({
			where: {toSheetId: sheetId, status: 'pending'},
			order: {createdAt: 'ASC'},
		});
		const outgoing = await CampaignTransfer.find({
			where: {fromSheetId: sheetId, status: In(['pending', 'declined'])},
			order: {createdAt: 'ASC'},
		});
		return {
			campaign: {
				id: campaign.id,
				title: campaign.title,
				description: campaign.description,
				masterName: master?.nickname || MASTER_NAME,
				critRule: campaign.critRule,
				surpriseRule: campaign.surpriseRule,
			},
			members: await this.members(sheets, false),
			incoming,
			outgoing,
		};
	}

	@Authorized()
	@Mutation(() => Campaign)
	async createCampaign(
		@Arg('title') title: string,
		@Arg('description', () => String, {nullable: true}) description: string | null,
		@Ctx() {user}: Context,
	) {
		const campaign = Campaign.create({
			masterId: user!.id,
			title: this.cleanTitle(title),
			description: description?.trim() || undefined,
			code: await this.uniqueCode(),
		});
		return campaign.save();
	}

	@Authorized()
	@Mutation(() => Campaign)
	async updateCampaign(
		@Arg('id') id: string,
		@Arg('title') title: string,
		@Arg('description', () => String, {nullable: true}) description: string | null,
		@Arg('critRule', () => String, {nullable: true}) critRule: string | null,
		@Arg('surpriseRule', () => String, {nullable: true}) surpriseRule: string | null,
		@Arg('rollMonsterHp', () => Boolean, {nullable: true}) rollMonsterHp: boolean | null,
		@Arg('groupInitiative', () => Boolean, {nullable: true}) groupInitiative: boolean | null,
		@Ctx() {user}: Context,
	) {
		const campaign = await this.findMastered(id, user!.id);
		campaign.title = this.cleanTitle(title);
		campaign.description = description?.trim() || undefined;
		if (critRule) campaign.critRule = critRule === 'max' ? 'max' : 'double';
		if (surpriseRule) campaign.surpriseRule = surpriseRule === 'skipTurn' ? 'skipTurn' : 'disadvantage';
		if (rollMonsterHp != null) campaign.rollMonsterHp = rollMonsterHp;
		if (groupInitiative != null) campaign.groupInitiative = groupInitiative;
		await campaign.save();
		await this.notify(campaign);
		return campaign;
	}

	/** новый код: старый перестаёт подключать бланки */
	@Authorized()
	@Mutation(() => Campaign)
	async renewCampaignCode(@Arg('id') id: string, @Ctx() {user}: Context) {
		const campaign = await this.findMastered(id, user!.id);
		campaign.code = await this.uniqueCode();
		return campaign.save();
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deleteCampaign(@Arg('id') id: string, @Ctx() {user}: Context) {
		const campaign = await this.findMastered(id, user!.id);
		const userIds = await this.memberUserIds(campaign);
		await CharacterSheet.update({campaignId: id}, {campaignId: null as any});
		await CampaignTransfer.delete({campaignId: id});
		const encounters = await Encounter.find({where: {campaignId: id}, select: {id: true}});
		const encounterIds = encounters.map((encounter) => encounter.id);
		if (encounterIds.length) {
			await CombatLog.delete({encounterId: In(encounterIds)});
			await CombatRequest.delete({encounterId: In(encounterIds)});
		}
		await Encounter.delete({campaignId: id});
		await campaign.remove();
		publishCampaignChange(userIds, id);
		return true;
	}

	@Authorized()
	@Mutation(() => CampaignInfo)
	async joinCampaign(@Arg('sheetId') sheetId: string, @Arg('code') code: string, @Ctx() {user}: Context) {
		const sheet = await this.findOwnSheet(sheetId, user!.id);
		const campaign = await Campaign.findOne({where: {code: code.trim().toUpperCase()}});
		if (!campaign) throw new GraphQLError('Компании с таким кодом нет');
		const previous = sheet.campaignId;
		await CharacterSheet.update({id: sheetId}, {campaignId: campaign.id});
		if (previous && previous !== campaign.id) await this.leave(sheetId, previous);
		await refreshRunningEncounter(campaign.id);
		await this.notify(campaign);
		const master = await User.findOne({where: {id: campaign.masterId}});
		return {
			id: campaign.id,
			title: campaign.title,
			description: campaign.description,
			masterName: master?.nickname || MASTER_NAME,
			critRule: campaign.critRule,
			surpriseRule: campaign.surpriseRule,
		};
	}

	@Authorized()
	@Mutation(() => Boolean)
	async leaveCampaign(@Arg('sheetId') sheetId: string, @Ctx() {user}: Context) {
		const sheet = await this.findOwnSheet(sheetId, user!.id);
		if (sheet.campaignId) await this.leave(sheetId, sheet.campaignId);
		return true;
	}

	@Authorized()
	@Mutation(() => Boolean)
	async removeFromCampaign(
		@Arg('campaignId') campaignId: string,
		@Arg('sheetId') sheetId: string,
		@Ctx() {user}: Context,
	) {
		await this.findMastered(campaignId, user!.id);
		const sheet = await CharacterSheet.findOne({where: {id: sheetId, campaignId}});
		if (!sheet) throw new GraphQLError('Бланка нет в компании');
		await this.leave(sheetId, campaignId);
		publishCampaignChange([sheet.userId], campaignId);
		return true;
	}

	@Authorized()
	@Mutation(() => CampaignTransfer)
	async sendTransfer(
		@Arg('campaignId') campaignId: string,
		@Arg('fromSheetId', () => String, {nullable: true}) fromSheetId: string | null,
		@Arg('toSheetId') toSheetId: string,
		@Arg('kind') kind: string,
		@Arg('payload', () => Any) payload: any,
		@Ctx() {user}: Context,
	) {
		if (!TRANSFER_KINDS.includes(kind as TransferKind)) throw new GraphQLError('Неизвестный вид передачи');
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (!campaign) throw new GraphQLError('Компания не найдена');
		let fromName = MASTER_NAME;
		if (fromSheetId) {
			const from = await this.findOwnSheet(fromSheetId, user!.id);
			if (from.campaignId !== campaignId) throw new GraphQLError('Ваш бланк не в этой компании');
			fromName = from.name || 'Персонаж без имени';
			checkStock(from.data, kind, payload);
		} else if (campaign.masterId !== user!.id) {
			throw new GraphQLError('Передавать без бланка может только мастер');
		}
		const to = await CharacterSheet.findOne({where: {id: toSheetId, campaignId}});
		if (!to) throw new GraphQLError('Получателя нет в компании');

		if (kind === 'die') {
			const pending = await CampaignTransfer.find({where: {toSheetId, kind: 'die', status: 'pending'}});
			if (heldDice(to, pending).includes(String(payload?.kind))) {
				throw new GraphQLError(`У персонажа «${to.name}» уже есть ${payload?.title || 'такая кость'}`);
			}
		}

		const transfer = await CampaignTransfer.create({
			campaignId,
			fromSheetId: fromSheetId || undefined,
			fromName,
			toSheetId,
			kind,
			payload,
			status: 'pending',
		}).save();
		await this.notify(campaign);
		return transfer;
	}

	/** ответ получателя: принять или отказаться */
	@Authorized()
	@Mutation(() => CampaignTransfer)
	async resolveTransfer(@Arg('id') id: string, @Arg('accept') accept: boolean, @Ctx() {user}: Context) {
		const transfer = await CampaignTransfer.findOne({where: {id}});
		if (!transfer) throw new GraphQLError('Передача не найдена');
		await this.findOwnSheet(transfer.toSheetId, user!.id);
		if (transfer.status !== 'pending') throw new GraphQLError('На передачу уже ответили');
		transfer.status = accept ? 'accepted' : 'declined';
		await transfer.save();
		await this.notifyById(transfer.campaignId);
		return transfer;
	}

	/** отправитель отзывает ждущую передачу или забирает отклонённую назад */
	@Authorized()
	@Mutation(() => CampaignTransfer)
	async closeTransfer(@Arg('id') id: string, @Ctx() {user}: Context) {
		const transfer = await CampaignTransfer.findOne({where: {id}});
		if (!transfer) throw new GraphQLError('Передача не найдена');
		if (transfer.fromSheetId) await this.findOwnSheet(transfer.fromSheetId, user!.id);
		else await this.findMastered(transfer.campaignId, user!.id);
		if (transfer.status === 'pending') transfer.status = 'cancelled';
		else if (transfer.status === 'declined') transfer.status = 'closed';
		else throw new GraphQLError('Передача уже закрыта');
		await transfer.save();
		await this.notifyById(transfer.campaignId);
		return transfer;
	}

	private async members(sheets: CharacterSheet[], forMaster: boolean): Promise<CampaignMember[]> {
		const pending = sheets.length
			? await CampaignTransfer.find({
					where: {toSheetId: In(sheets.map(({id}) => id)), kind: 'die', status: 'pending'},
				})
			: [];
		const players =
			forMaster && sheets.length ? await User.find({where: {id: In(sheets.map((sheet) => sheet.userId))}}) : [];
		return sheets.map((sheet) => ({
			sheetId: sheet.id,
			name: sheet.name || 'Персонаж без имени',
			playerName: players.find((player) => player.id === sheet.userId)?.nickname || undefined,
			heldDice: heldDice(sheet, pending),
		}));
	}

	private async leave(sheetId: string, campaignId: string) {
		await CharacterSheet.update({id: sheetId}, {campaignId: null as any});
		await CampaignTransfer.update({toSheetId: sheetId, campaignId, status: 'pending'}, {status: 'declined'});
		await refreshRunningEncounter(campaignId);
		await this.notifyById(campaignId);
	}

	private async memberUserIds(campaign: Campaign) {
		const sheets = await CharacterSheet.find({where: {campaignId: campaign.id}, select: {userId: true}});
		return [campaign.masterId, ...sheets.map((sheet) => sheet.userId)];
	}

	private async notify(campaign: Campaign) {
		publishCampaignChange(await this.memberUserIds(campaign), campaign.id);
	}

	private async notifyById(campaignId: string) {
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (campaign) await this.notify(campaign);
	}

	private async findMastered(id: string, userId: string) {
		const campaign = await Campaign.findOne({where: {id, masterId: userId}});
		if (!campaign) throw new GraphQLError('Компания не найдена');
		return campaign;
	}

	private async findOwnSheet(id: string, userId: string) {
		const sheet = await CharacterSheet.findOne({where: {id, userId}});
		if (!sheet) throw new GraphQLError('Лист персонажа не найден');
		return sheet;
	}

	private cleanTitle(title: string) {
		const cleaned = title.trim().slice(0, 255);
		if (!cleaned) throw new GraphQLError('Укажите название компании');
		return cleaned;
	}

	private async uniqueCode(): Promise<string> {
		for (;;) {
			const code = Array.from({length: CODE_LENGTH}, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(
				'',
			);
			if (!(await Campaign.findOne({where: {code}}))) return code;
		}
	}
}
