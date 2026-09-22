import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {GlossaryItem} from '../entity/GlossaryItem';
import {stemLikeTerms} from '../search/text';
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
		let qb = GlossaryItem.createQueryBuilder('glossaryItem').orderBy('glossaryItem.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`glossaryItem.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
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
