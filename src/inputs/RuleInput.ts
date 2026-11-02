import {Field, InputType} from 'type-graphql';
import {RulePropertiesInput} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class RuleInput {
	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field(() => String, {nullable: true})
	parentId?: string | null;

	@Field(() => [String], {nullable: true})
	tags: string[];

	@Field({nullable: true})
	summary!: string;

	@Field({nullable: true})
	description!: string;

	@Field({nullable: true})
	originalDescription!: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field(() => RulePropertiesInput, {nullable: true})
	properties?: RulePropertiesInput | null;
}
