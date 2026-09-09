import {Arg, Resolver, Mutation, Query} from 'type-graphql';
import {Service} from 'typedi';
import {MonsterTraitInput} from '../inputs/MonsterTraitInput';
import {MonsterTrait} from '../entity/monster/MonsterTrait';
import {Feature} from '../entity/feature/Feature';

@Resolver(() => MonsterTrait)
@Service()
export class MonsterTraitResolver {
	@Mutation((returns) => MonsterTrait)
	async updateMonsterTrait(@Arg('id') id: string, @Arg('trait') traitInput: MonsterTraitInput) {
		let trait = await MonsterTrait.createQueryBuilder('trait').where('trait.id = :id', {id}).getOne();
		Object.assign(trait, traitInput);
		trait.id = id;
		await trait.save();

		return MonsterTrait.createQueryBuilder('trait').where('trait.id = :id', {id}).getOne();
	}

	@Query(() => MonsterTrait)
	async monsterTrait(@Arg('id') id: string) {
		return MonsterTrait.findOne({where: {id}});
	}
}
