import {GraphQLScalarType} from 'graphql';

export const Any = new GraphQLScalarType({
	name: 'Any',
	description: 'Any',

	// значение отдаётся и принимается как есть: в graphql 16 аргументы скаляров типизированы unknown
	serialize(value: unknown) {
		return value;
	},
	parseValue(value: unknown) {
		return value;
	},
});
