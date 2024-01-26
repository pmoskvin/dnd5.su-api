import {Field, InputType} from 'type-graphql';
import {FeatureInput} from './FeatureInput';
import SourceInput from './SourceInput';

@InputType()
export class SubRaceInput {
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
	order: number;

	@Field(() => [FeatureInput], {nullable: true})
	features: FeatureInput[];
}
