import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Feat} from '../entity/feat/Feat';
import {FeatInput} from '../inputs/FeatInput';
import {FeatCategory, SourceBook} from '../enums';
import {Any} from '../Any';

type FilterValues = {
	categories?: FeatCategory[];
	sources?: SourceBook[];
};

@Resolver(() => Feat)
@Service()
export class FeatResolver {
	@Query(() => [Feat])
	async feats(@Arg('filters', () => Any, {nullable: true}) filters?: FilterValues) {
		const query = Feat.createQueryBuilder('feat').addOrderBy('feat.title', 'ASC');

		if (filters?.categories?.length) {
			query.andWhere('feat.category IN (:...categories)', {
				categories: filters.categories.map((c) => FeatCategory[c]),
			});
		}

		if (filters?.sources?.length) {
			query.andWhere(`(${filters.sources.map((s) => `feat.source LIKE '%${s}%'`).join(' OR ')})`);
		}

		return query.getMany();
	}
	f;

	@Query(() => Feat)
	async feat(@Arg('id') id: string) {
		return Feat.createQueryBuilder('feat')
			.leftJoinAndSelect('feat.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.where('feat.id = :id', {id})
			.getOne();
	}

	@Query((returns) => [Feat])
	@Authorized('admin')
	async findFeat(@Arg('text') text: string) {
		return Feat.createQueryBuilder('feat')
			.addOrderBy('feat.title', 'ASC')
			.where('feat.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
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
