import {Field, InputType} from 'type-graphql';
import SourceInput from './SourceInput';
import {Any} from '../Any';

@InputType()
export class WikiArticleInput {
	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field(() => [String], {nullable: true})
	types: string[];

	@Field(() => [String], {nullable: true})
	tags: string[];

	@Field(() => String, {nullable: true})
	parentId?: string | null;

	@Field(() => Any, {nullable: true})
	infobox?: unknown;

	@Field({nullable: true})
	description!: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];
}
