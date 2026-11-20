import {GraphQLError} from 'graphql';
import {Arg, Authorized, Ctx, Int, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Any} from '../Any';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {Context} from '../lib/context.interface';
import {Campaign} from '../entity/campaign/Campaign';
import {publishCampaignChange, publishSheetChange} from '../lib/sheet-events';

export const SHEET_CONFLICT = 'SHEET_CONFLICT';

const nameOf = (data: any) => (typeof data?.name === 'string' ? data.name.slice(0, 255) : '');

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
			if (campaign) publishCampaignChange([campaign.masterId], campaign.id);
		}
		return saved;
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deleteCharacterSheet(@Arg('id') id: string, @Ctx() {user}: Context) {
		const sheet = await this.findOwn(id, user!.id);
		await sheet.remove();
		return true;
	}

	private async findOwn(id: string, userId: string) {
		const sheet = await CharacterSheet.findOne({where: {id, userId}});
		if (!sheet) throw new Error('Лист персонажа не найден');
		return sheet;
	}
}
