import { HttpException, HttpStatus } from '@nestjs/common';
import { DailyVideoProvider } from './daily-video.provider';

describe('DailyVideoProvider', () => {
  let provider: DailyVideoProvider;
  let fetchSpy: jest.SpyInstance;
  const originalApiKey = process.env.DAILY_API_KEY;
  const originalDomain = process.env.DAILY_DOMAIN;

  beforeEach(() => {
    process.env.DAILY_API_KEY = 'daily-test-key';
    process.env.DAILY_DOMAIN = 'medconnect.daily.co';
    fetchSpy = jest.spyOn(global, 'fetch');
    provider = new DailyVideoProvider();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalApiKey === undefined) delete process.env.DAILY_API_KEY;
    else process.env.DAILY_API_KEY = originalApiKey;
    if (originalDomain === undefined) delete process.env.DAILY_DOMAIN;
    else process.env.DAILY_DOMAIN = originalDomain;
  });

  it('creates a private two-person room and returns its expiry', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ name: 'mc-room', url: 'https://medconnect.daily.co/mc-room' }), { status: 200 }));

    const result = await provider.createRoom();
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { name: string; privacy: string; properties: Record<string, unknown> };

    expect(url).toBe('https://api.daily.co/v1/rooms');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer daily-test-key');
    expect(body.name).toMatch(/^mc-[A-Za-z0-9_-]+$/);
    expect(body.privacy).toBe('private');
    expect(body.properties).toMatchObject({ max_participants: 2, enable_prejoin_ui: true });
    expect(typeof body.properties.exp).toBe('number');
    expect(result).toEqual({
      roomName: 'mc-room',
      roomUrl: 'https://medconnect.daily.co/mc-room',
      expiresAt: expect.any(Date),
    });
  });

  it('returns room details when Daily finds the room', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ name: 'mc-room', url: 'https://medconnect.daily.co/mc-room' }), { status: 200 }));

    await expect(provider.getRoom('mc-room')).resolves.toEqual({
      roomName: 'mc-room',
      roomUrl: 'https://medconnect.daily.co/mc-room',
    });
    expect(fetchSpy).toHaveBeenCalledWith('https://api.daily.co/v1/rooms/mc-room', expect.any(Object));
  });

  it('returns null when Daily reports that a room does not exist', async () => {
    fetchSpy.mockResolvedValue(new Response('{}', { status: HttpStatus.NOT_FOUND }));

    await expect(provider.getRoom('missing-room')).resolves.toBeNull();
  });

  it('issues a short-lived join token for the requested room and participant', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ token: 'meeting-token' }), { status: 200 }));

    await expect(provider.createJoinToken({ roomName: 'mc-room', userName: 'Ana Popescu' })).resolves.toEqual({ token: 'meeting-token' });
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { properties: Record<string, unknown> };

    expect(url).toBe('https://api.daily.co/v1/meeting-tokens');
    expect(body.properties).toMatchObject({ room_name: 'mc-room', user_name: 'Ana Popescu', is_owner: false });
    expect(typeof body.properties.exp).toBe('number');
  });

  it('maps Daily server failures to a 502 without exposing provider details', async () => {
    fetchSpy.mockResolvedValue(new Response('{"error":"internal details"}', { status: HttpStatus.INTERNAL_SERVER_ERROR }));

    try {
      await provider.createRoom();
      throw new Error('Expected room creation to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.BAD_GATEWAY);
      expect((error as HttpException).message).toBe('Nu s-a putut comunica cu serviciul video. Încercați din nou.');
    }
  });

  it('does not block API startup when Daily credentials are missing, but rejects video calls with 503', async () => {
    delete process.env.DAILY_API_KEY;
    delete process.env.DAILY_DOMAIN;

    let unconfigured: DailyVideoProvider | undefined;
    expect(() => {
      unconfigured = new DailyVideoProvider();
    }).not.toThrow();

    const error = await unconfigured!.createRoom().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect((error as HttpException).message).toContain('setați DAILY_API_KEY și DAILY_DOMAIN');
    await expect(unconfigured!.getRoom('mc-room')).rejects.toMatchObject({ status: HttpStatus.SERVICE_UNAVAILABLE });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
