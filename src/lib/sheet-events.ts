import type {Request, Response} from 'express';

const HEARTBEAT_INTERVAL = 25000;
const RECONNECT_DELAY = 5000;
const MAX_STREAMS_PER_USER = 10;

export type SheetEvent = {
	id: string;
	version: number;
	/** вкладка, которая сохранила изменение: она своё событие пропускает */
	clientId?: string | null;
};

const streams = new Map<string, Set<Response>>();
let heartbeat: ReturnType<typeof setInterval> | undefined;

function forEachStream(callback: (stream: Response) => void) {
	streams.forEach((userStreams) => userStreams.forEach(callback));
}

function updateHeartbeat() {
	if (streams.size && !heartbeat) {
		heartbeat = setInterval(
			() => forEachStream((stream) => stream.write('event: ping\ndata: {}\n\n')),
			HEARTBEAT_INTERVAL,
		);
	} else if (!streams.size && heartbeat) {
		clearInterval(heartbeat);
		heartbeat = undefined;
	}
}

function removeStream(userId: string, stream: Response) {
	const userStreams = streams.get(userId);
	if (!userStreams) return;
	userStreams.delete(stream);
	if (!userStreams.size) streams.delete(userId);
	updateHeartbeat();
}

export function publishSheetChange(userIds: string[], event: SheetEvent) {
	const message = `event: sheet\ndata: ${JSON.stringify(event)}\n\n`;
	new Set(userIds).forEach((userId) => streams.get(userId)?.forEach((stream) => stream.write(message)));
}

/** в компании что-то изменилось: передача, состав, бланк участника; клиент перечитывает компанию */
export function publishCampaignChange(userIds: string[], campaignId: string) {
	const message = `event: campaign\ndata: ${JSON.stringify({campaignId})}\n\n`;
	new Set(userIds).forEach((userId) => streams.get(userId)?.forEach((stream) => stream.write(message)));
}

/** бой компании изменился: клиент перечитывает сцену */
export function publishEncounterChange(userIds: string[], campaignId: string, encounterId: string) {
	const message = `event: encounter\ndata: ${JSON.stringify({campaignId, encounterId})}\n\n`;
	new Set(userIds).forEach((userId) => streams.get(userId)?.forEach((stream) => stream.write(message)));
}

export function sheetEventsHandler(req: Request, res: Response) {
	const userId: string | undefined = (req as any).session?.userId;
	if (!userId) {
		res.status(401).end();
		return;
	}

	res.writeHead(200, {
		'Content-Type': 'text/event-stream; charset=utf-8',
		'Cache-Control': 'no-cache, no-transform',
		'X-Accel-Buffering': 'no',
	});
	res.write(`retry: ${RECONNECT_DELAY}\n\n`);

	const userStreams = streams.get(userId) || new Set<Response>();
	if (userStreams.size >= MAX_STREAMS_PER_USER) {
		const oldest = userStreams.values().next().value as Response;
		userStreams.delete(oldest);
		oldest.end();
	}
	userStreams.add(res);
	streams.set(userId, userStreams);
	updateHeartbeat();

	req.on('close', () => removeStream(userId, res));
}
