export type OAuthProvider = 'yandex';

export type OAuthProfile = {
	id: string;
	email?: string;
	nickname: string;
};

const siteUrl = () => process.env.SITE_URL || 'http://localhost:3000';
const redirectUri = (provider: OAuthProvider) => `${siteUrl()}/auth/callback/${provider}`;

export const isOAuthProvider = (value: string): value is OAuthProvider => value === 'yandex';

export function isConfigured(provider: OAuthProvider) {
	return provider === 'yandex' && !!(process.env.YANDEX_CLIENT_ID && process.env.YANDEX_CLIENT_SECRET);
}

/** Адрес входа у провайдера */
export function buildAuthUrl(provider: OAuthProvider, state: string) {
	const url = new URL('https://oauth.yandex.ru/authorize');
	url.search = new URLSearchParams({
		response_type: 'code',
		client_id: process.env.YANDEX_CLIENT_ID!,
		redirect_uri: redirectUri(provider),
		state,
	}).toString();
	return url.toString();
}

/** Меняет код на токен и читает профиль */
export async function fetchProfile(provider: OAuthProvider, code: string): Promise<OAuthProfile> {
	const tokenResponse = await fetch('https://oauth.yandex.ru/token', {
		method: 'POST',
		headers: {'Content-Type': 'application/x-www-form-urlencoded'},
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			client_id: process.env.YANDEX_CLIENT_ID!,
			client_secret: process.env.YANDEX_CLIENT_SECRET!,
		}).toString(),
		signal: AbortSignal.timeout(10000),
	});
	const token: any = await tokenResponse.json().catch(() => ({}));
	if (!tokenResponse.ok || !token.access_token) {
		throw new Error(`OAuth: ${tokenResponse.status} ${token.error_description || token.error || ''}`);
	}

	const response = await fetch('https://login.yandex.ru/info?format=json', {
		headers: {Authorization: `OAuth ${token.access_token}`},
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) throw new Error(`OAuth: профиль Яндекса ${response.status}`);
	const info: any = await response.json();
	return {
		id: String(info.id),
		email: info.default_email || undefined,
		nickname: info.display_name || info.login || '',
	};
}
