import {Arg, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Feat} from '../entity/Feat';
import {FeatInput} from '../inputs/FeatInput';

@Resolver(() => Feat)
@Service()
export class FeatResolver {
	@Query(() => [Feat])
	async feats() {
		return Feat.find({order: {title: 'ASC'}});
	}

	@Query(() => Feat)
	async feat(@Arg('id') id: string) {
		return Feat.createQueryBuilder('feat').where('feat.id = :id', {id}).getOne();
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
