import {Arg, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {RandomTable} from '../entity/RandomTable';

@Resolver(() => RandomTable)
@Service()
export class RandomTableResolver {
	@Query(() => [RandomTable], {description: 'Таблицы раздела целиком: генераторам нужны все строки сразу'})
	async randomTables(@Arg('category') category: string) {
		return RandomTable.find({where: {category}, order: {sortOrder: 'ASC', title: 'ASC'}});
	}

	@Query(() => RandomTable)
	async randomTable(@Arg('id') id: string) {
		return RandomTable.findOne({where: {id}});
	}
}
