import {GraphQLError} from 'graphql';
import {Arg, Authorized, Ctx, Int, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Any} from '../Any';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {Context} from '../lib/context.interface';
import {Campaign} from '../entity/campaign/Campaign';
import {closeSheetTransfers} from '../lib/campaign-transfers';
import {refreshRunningEncounter} from '../lib/encounter-roster';
import {publishCampaignChange, publishSheetChange} from '../lib/sheet-events';
import {UsersDataSource} from '../users-data-source';

export const SHEET_CONFLICT = 'SHEET_CONFLICT';

const nameOf = (data: any) => (typeof data?.name === 'string' ? data.name.slice(0, 255) : '');

const dieKinds = (data: any) =>
	((data?.grantedDice || []) as {kind: string}[])
		.map(({kind}) => kind)
		.sort()
		.join();

@Resolver(() => CharacterSheet)
@Service()
export class CharacterSheetResolver {
	@Authorized()
	@Query(() => [CharacterSheet])
	async characterSheets(@Ctx() {user}: Context) {
		return CharacterSheet.find({where: {userId: user!.id}, order: {updatedAt: 'DESC'}});
	}

	@Authorized()
	@Query(() => CharacterSheet)
	async characterSheet(@Arg('id') id: string, @Ctx() {user}: Context) {
		return this.findOwn(id, user!.id);
	}

	@Authorized()
	@Mutation(() => CharacterSheet)
	async createCharacterSheet(@Arg('data', () => Any) data: any, @Ctx() {user}: Context) {
		const sheet = CharacterSheet.create({userId: user!.id, name: nameOf(data), data});
		const {id} = await sheet.save();
		return this.findOwn(id, user!.id);
	}

	@Authorized()
	@Mutation(() => CharacterSheet)
	async updateCharacterSheet(
		@Arg('id') id: string,
		@Arg('data', () => Any) data: any,
		@Arg('baseVersion', () => Int, {nullable: true}) baseVersion: number | null,
		@Arg('clientId', () => String, {nullable: true}) clientId: string | null,
		@Ctx() {user}: Context,
	) {
		const sheet = await this.findOwn(id, user!.id);
		const query = CharacterSheet.createQueryBuilder()
			.update()
			.set({data, name: nameOf(data), version: () => 'version + 1'})
			.where('id = :id AND userId = :userId', {id, userId: sheet.userId});
		if (baseVersion != null) query.andWhere('version = :baseVersion', {baseVersion});
		const {affected} = await query.execute();
		if (!affected) {
			throw new GraphQLError('Бланк изменён на другом устройстве', {extensions: {code: SHEET_CONFLICT}});
		}

		const saved = await this.findOwn(id, user!.id);
		publishSheetChange([saved.userId], {id, version: saved.version, clientId});
		if (saved.campaignId) {
			const campaign = await Campaign.findOne({where: {id: saved.campaignId}});
			if (campaign) {
				const diceChanged = dieKinds(sheet.data) !== dieKinds(saved.data);
				const players = diceChanged
					? await CharacterSheet.find({where: {campaignId: campaign.id}, select: {userId: true}})
					: [];
				publishCampaignChange([campaign.masterId, ...players.map(({userId}) => userId)], campaign.id);
			}
		}
		return saved;
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deleteCharacterSheet(@Arg('id') id: string, @Ctx() {user}: Context) {
		const sheet = await this.findOwn(id, user!.id);
		const campaignId = sheet.campaignId;
		const campaign = campaignId ? await Campaign.findOne({where: {id: campaignId}}) : null;
		if (campaignId) {
			await UsersDataSource.transaction(async (manager) => {
				await closeSheetTransfers(manager, id, campaignId, false);
				await manager.remove(sheet);
			});
		} else {
			await sheet.remove();
		}
		if (campaignId && campaign) {
			await refreshRunningEncounter(campaignId);
			const members = await CharacterSheet.find({where: {campaignId}, select: {userId: true}});
			publishCampaignChange(
				[campaign.masterId, sheet.userId, ...members.map((member) => member.userId)],
				campaignId,
			);
		}
		return true;
	}

	private async findOwn(id: string, userId: string) {
		const sheet = await CharacterSheet.findOne({where: {id, userId}});
		if (!sheet) throw new Error('Лист персонажа не найден');
		return sheet;
	}
}
