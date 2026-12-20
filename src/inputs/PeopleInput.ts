import {Field, InputType} from 'type-graphql';

@InputType()
export class PeopleInput {
	@Field({nullable: true})
	title?: string;

	@Field(() => String, {nullable: true})
	description?: string | null;

	@Field(() => String, {nullable: true})
	loreId?: string | null;
}
