import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {GlossaryItem} from '../entity/GlossaryItem';
import {GlossaryItemInput} from '../inputs/GlossaryItemInput';

@Resolver(() => GlossaryItem)
@Service()
export class GlossaryResolver {
	@Query((returns) => [GlossaryItem])
	async glossaryItems() {
		return GlossaryItem.createQueryBuilder('glossaryItem').orderBy('glossaryItem.title', 'ASC').getMany();
	}

	@Query((returns) => [GlossaryItem])
	@Authorized('admin')
	async findGlossaryItems(@Arg('text') text: string) {
		return GlossaryItem.createQueryBuilder('glossaryItem')
			.orderBy('glossaryItem.title', 'ASC')
			.where('glossaryItem.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
	}

	@Query(() => GlossaryItem)
	async glossaryItem(@Arg('id') id: string) {
		return GlossaryItem.findOne({
			where: {id},
		});
	}

	@Mutation((returns) => GlossaryItem)
	async updateGlossaryItem(@Arg('id') id: string, @Arg('glossaryItem') glossaryItemInput: GlossaryItemInput) {
		let glossaryItem = await GlossaryItem.createQueryBuilder('glossaryItem')
			.where('glossaryItem.id = :id', {id})
			.getOne();
		Object.assign(glossaryItem, glossaryItemInput);
		glossaryItem.id = id;
		await glossaryItem.save();

		return this.glossaryItem(id);
	}
}
