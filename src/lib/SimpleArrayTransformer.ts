import {ValueTransformer} from 'typeorm';

export const SimpleArrayTransformer: ValueTransformer = {
	to(value?: string[]) {
		if (!Array.isArray(value)) return value;
		return value.map((v) => v.trim());
	},
	from(value?: string[]) {
		if (!Array.isArray(value)) return value;
		return value.map((v) => v.trim());
	},
};
