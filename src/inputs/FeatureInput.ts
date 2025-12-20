import {Field, InputType} from 'type-graphql';
import {Feature} from '../entity/Feature';
import {Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class FeatureInput implements Partial<Feature> {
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

	@Field(() => [String], {nullable: true})
	levels: string[];

	@Field(() => [String], {nullable: true})
	levelTitles: string[];

	@Field({nullable: true})
	classId!: string;

	@Field({nullable: true})
	subClassId: string;

	@Field({nullable: true})
	specieId: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	order: number;
}
