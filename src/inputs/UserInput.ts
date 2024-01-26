import {Field, InputType} from 'type-graphql';
import {JsonScalar} from '../JsonScalar';
import {FeatureInput} from './FeatureInput';
import {SubRaceInput} from './SubRaceInput';
import {Size, Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class UserInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	email!: string;

	@Field({nullable: true})
	password!: string;

	@Field({nullable: true})
	lastName!: string;

	@Field({nullable: true})
	firstName!: string;
}
