import {Field, InputType} from 'type-graphql';
import SourceInput from './SourceInput';

@InputType()
export class OriginInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	description!: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	proficiencies: string;

	@Field({nullable: true})
	feat: string;

	@Field({nullable: true})
	instruments: string;

	@Field({nullable: true})
	equipment: string;

	@Field({nullable: true})
	skills: string;
}
