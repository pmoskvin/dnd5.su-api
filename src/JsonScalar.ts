import {GraphQLScalarType} from 'graphql';

export const JsonScalar = new GraphQLScalarType({
	name: 'JSON',
	description: 'JSON',

	serialize(value): string {
		// check the type of received value
		//return JSON.parse(value);
		return JSON.stringify(value);
	},
	parseValue(value: any) {
		// check the type of received value
		console.log('parse', typeof value, value);
		//return JSON.parse(value);
		return value;
		//return JSON.stringify(value);
	},
});
