import {Field, InputType} from 'type-graphql';
import {FeatureInput} from './FeatureInput';
import SourceInput from './SourceInput';

@InputType()
export class BackgroundInput {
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
	specializationTitle: string;

	@Field({nullable: true})
	specialization: string;

	@Field({nullable: true})
	suggestedCharacteristics: string;

	@Field({nullable: true})
	proficiencies: string;

	@Field({nullable: true})
	order: number;

	@Field(() => FeatureInput, {nullable: true})
	feature: FeatureInput;
}
