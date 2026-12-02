import { createServer, type Server } from 'node:http';
import { test, expect } from '@playwright/test';
import { ApiHelper } from '@utils/ApiHelper';

test.describe.serial('booking lifecycle', () => {
    const booking = { id: 'classroom-booking' };
    let server: Server;
    let origin: string;
    let bookingId: string;

    test.beforeAll(async () => {
        let booked = false;
        server = createServer((request, response) => {
            if (request.method === 'POST' && request.url === '/booking') {
                booked = true;
                response.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify(booking));
                return;
            }
            if (booked && request.url === `/booking/${booking.id}`) {
                if (request.method === 'GET') {
                    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(booking));
                    return;
                }
                if (request.method === 'DELETE') {
                    booked = false;
                    response.writeHead(204).end();
                    return;
                }
            }
            response.writeHead(404).end();
        });

        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        const address = server.address();
        if (!address || typeof address === 'string') throw new Error('Booking server requires a TCP port');
        origin = `http://127.0.0.1:${address.port}`;
    });

    test.afterAll(async () => {
        if (server?.listening) {
            await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        }
    });

    test('creates a booking and saves its id', async ({ request }) => {
        const api = new ApiHelper(request);
        const response = await api.post(`${origin}/booking`);
        expect(response.status()).toBe(201);
        const created = await api.parseJsonResponse<typeof booking>(response);
        expect(created).toEqual(booking);
        bookingId = created.id;
    });

    test('reads the booking using that id', async ({ request }) => {
        const api = new ApiHelper(request);
        const response = await api.get(`${origin}/booking/${bookingId}`);
        expect(response.status()).toBe(200);
        expect(await api.parseJsonResponse(response)).toEqual(booking);
    });

    test('deletes the booking and confirms it is gone', async ({ request }) => {
        const api = new ApiHelper(request);
        const url = `${origin}/booking/${bookingId}`;
        expect((await api.delete(url)).status()).toBe(204);
        expect((await api.get(url)).status()).toBe(404);
    });
});
