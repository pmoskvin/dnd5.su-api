import {Field, InputType, Int} from 'type-graphql';
import SourceInput from './SourceInput';

@InputType()
export class BastionInput {
	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	kind!: string;

	@Field(() => Int, {nullable: true})
	level?: number | null;

	@Field({nullable: true})
	prerequisite?: string;

	@Field({nullable: true})
	space?: string;

	@Field({nullable: true})
	hirelings?: string;

	@Field(() => [String], {nullable: true})
	orders: string[];

	@Field(() => Int, {nullable: true})
	sortOrder?: number;

	@Field({nullable: true})
	description!: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];
}
