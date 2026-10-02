import {Field, InputType} from 'type-graphql';
import {FeatureInput} from './FeatureInput';
import {Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class SubClassInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	caption: string;

	@Field({nullable: true})
	shortDescription: string;

	@Field({nullable: true})
	description!: string;

	@Field({nullable: true})
	classId!: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	order: number;

	@Field(() => [FeatureInput], {nullable: true})
	features: FeatureInput[];
}
