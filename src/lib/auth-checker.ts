import {Context} from './context.interface';
import {AuthChecker} from 'type-graphql';

export const authChecker: AuthChecker<Context> = ({context: {user}}, permissionsNames) => {
	if (permissionsNames.length === 0) {
		return user !== undefined;
	}

	if (!user) {
		return false;
	}

	return user.isAdmin && permissionsNames.includes('admin');
};
