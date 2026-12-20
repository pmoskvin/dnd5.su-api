import {Arg, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {RandomTable} from '../entity/RandomTable';
import {RandomTableFilterInput} from '../inputs/RandomTableFilterInput';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';
import {filterRandomTables} from './random-table-filter';

@Resolver(() => RandomTable)
@Service()
export class RandomTableResolver {
	@Query(() => [RandomTable], {description: 'Таблицы раздела целиком: генераторам нужны все строки сразу'})
	async randomTables(
		@Arg('category') category: string,
		@Arg('filters', () => RandomTableFilterInput, {nullable: true}) filters?: RandomTableFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const tables = await RandomTable.find({where: {category}, order: {sortOrder: 'ASC', title: 'ASC', id: 'ASC'}});
		return sliceWindow(filterRandomTables(tables, category, filters), window);
	}

	@Query(() => RandomTable)
	async randomTable(@Arg('id') id: string) {
		return RandomTable.findOne({where: {id}});
	}
}
