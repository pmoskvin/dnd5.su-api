import {Arg, Int, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {SearchIndex} from '../search/search-index';
import {SearchGroup, SearchSection} from '../search/search-types';

const MAX_LIMIT = 200;

@Resolver()
@Service()
export class SearchResolver {
	constructor(private readonly searchIndex: SearchIndex) {}

	@Query(() => [SearchGroup], {
		description: 'Поиск по всем разделам. Группы по разделам в порядке релевантности, в группе — лучшие limit записей',
	})
	search(
		@Arg('query') query: string,
		@Arg('limit', () => Int, {defaultValue: 5}) limit: number,
		@Arg('section', () => SearchSection, {nullable: true}) section?: SearchSection,
	) {
		return this.searchIndex.search(query, Math.min(Math.max(limit, 1), MAX_LIMIT), section);
	}
}
