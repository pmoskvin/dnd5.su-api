import {Field, InputType} from 'type-graphql';
import {JsonScalar} from '../JsonScalar';
import {FeatureInput} from './FeatureInput';
import {Size, Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class SpecieInput {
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
	featuresDescription!: string;

	@Field({nullable: true})
	speed: number;

	@Field(() => [FeatureInput], {nullable: true})
	features: FeatureInput[];
}
