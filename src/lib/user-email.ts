import {User} from '../entity/User';

/** почта без пробелов по краям и в нижнем регистре: так она хранится и так сравнивается */
export const normalizeEmail = (email: string | undefined) => (email || '').trim().toLowerCase();

/**
 * Пользователь по почте. Старые записи могли сохраниться с пробелами и заглавными буквами, а сравнение в базе
 * учитывает хвостовые пробелы — поэтому почта в базе тоже нормализуется при сравнении.
 */
export const userByEmail = (email: string) =>
	User.createQueryBuilder('user').where('LOWER(TRIM(user.email)) = :email', {email: normalizeEmail(email)});
