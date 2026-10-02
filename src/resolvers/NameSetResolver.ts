import {Arg, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {NameSet} from '../entity/name/NameSet';

@Resolver(() => NameSet)
@Service()
export class NameSetResolver {
	@Query(() => [NameSet])
	async nameSets() {
		return NameSet.createQueryBuilder('nameSet').orderBy('nameSet.order', 'ASC').addOrderBy('nameSet.title', 'ASC').getMany();
	}

	@Query(() => NameSet, {nullable: true})
	async nameSet(@Arg('id') id: string) {
		return NameSet.findOne({where: {id}});
	}
}
