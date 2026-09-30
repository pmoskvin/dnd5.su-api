import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Feat} from '../entity/feat/Feat';
import {stemLikeTerms} from '../search/text';
import {FeatInput} from '../inputs/FeatInput';
import {FeatFilterInput} from '../inputs/FeatFilterInput';

@Resolver(() => Feat)
@Service()
export class FeatResolver {
	@Query(() => [Feat])
	async feats(@Arg('filters', () => FeatFilterInput, {nullable: true}) filters?: FeatFilterInput) {
		const query = Feat.createQueryBuilder('feat').addOrderBy('feat.title', 'ASC');

		if (filters?.categories?.length) {
			query.andWhere('feat.category IN (:...categories)', {categories: filters.categories});
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `feat.source LIKE :source${index}`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, `%${source}%`])),
			);
		}

		return query.getMany();
	}

	@Query(() => Feat)
	async feat(@Arg('id') id: string) {
		return Feat.createQueryBuilder('feat')
			.leftJoinAndSelect('feat.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.leftJoinAndSelect('feat.features', 'features')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.addOrderBy('features.order', 'ASC')
			.where('feat.id = :id', {id})
			.getOne();
	}

	@Query((returns) => [Feat])
	@Authorized('admin')
	async findFeat(@Arg('text') text: string) {
		let qb = Feat.createQueryBuilder('feat').addOrderBy('feat.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`feat.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@Mutation((returns) => Feat)
	async updateFeat(@Arg('id') id: string, @Arg('feat') featInput: FeatInput) {
		let feat = await Feat.createQueryBuilder('feat').where('feat.id = :id', {id}).getOne();
		Object.assign(feat, featInput);
		feat.id = id;
		await feat.save();

		return Feat.createQueryBuilder('feat').where('feat.id = :id', {id}).getOne();
	}
}
