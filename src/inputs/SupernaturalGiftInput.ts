import {Field, InputType} from 'type-graphql';
import SourceInput from './SourceInput';

@InputType()
export class SupernaturalGiftInput {
	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	kind!: string;

	@Field(() => String, {nullable: true})
	bastionId?: string | null;

	@Field({nullable: true})
	description!: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];
}
