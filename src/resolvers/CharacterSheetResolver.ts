import {Arg, Authorized, Ctx, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Any} from '../Any';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {Context} from '../lib/context.interface';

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
	async updateCharacterSheet(@Arg('id') id: string, @Arg('data', () => Any) data: any, @Ctx() {user}: Context) {
		const sheet = await this.findOwn(id, user!.id);
		sheet.data = data;
		sheet.name = nameOf(data);
		await sheet.save();
		return this.findOwn(id, user!.id);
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
