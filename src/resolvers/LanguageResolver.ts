import {Class} from '../entity/class/Class';
import {Arg, Args, FieldResolver, Int, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {ClassInput} from '../inputs/ClassInput';
import {Feature} from '../entity/feature/Feature';
import {SubClass} from '../entity/class/SubClass';
import {Spell} from '../entity/spell/Spell';
import {In} from 'typeorm';
import {Language} from '../entity/Language';

@Resolver(() => Language)
@Service()
export class LanguageResolver {
	@Query((returns) => [Language])
	async languages(
		@Arg('standard', {nullable: true}) standard?: boolean,
		@Arg('exotic', {nullable: true}) exotic?: boolean,
		@Arg('title', {nullable: true}) title?: string,
		@Arg('parent', {nullable: true}) parent?: string,
	): Promise<Language[]> {
		const query = Language.createQueryBuilder('language').orderBy('language.title', 'ASC');
		if (standard != null) {
			query.andWhere('language.standard = :standard', {standard});
		}
		if (exotic != null) {
			query.andWhere('language.exotic = :exotic', {exotic});
		}
		if (title) {
			query.andWhere('language.title LIKE :title', {title: `%${title}%`});
		}

		if (parent) {
			query.andWhere('language.parent = :parent', {parent});
		}

		return query.getMany();
	}
}
