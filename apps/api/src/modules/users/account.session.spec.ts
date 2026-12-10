import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { PrismaService } from '../../database/prisma.service';

/** După ștergerea contului, un token emis anterior nu mai deschide nicio sesiune. */
describe('JwtStrategy.validate (conturi șterse)', () => {
  const findUnique = jest.fn();
  const strategy = new JwtStrategy({ user: { findUnique } } as unknown as PrismaService);
  const payload = { sub: 'user-1', email: 'ion@example.com', role: 'PATIENT' };

  beforeEach(() => findUnique.mockReset());

  it('caută doar utilizatori neșterși (deletedAt null)', async () => {
    findUnique.mockResolvedValue({ id: 'user-1' });

    await expect(strategy.validate(payload)).resolves.toEqual({ id: 'user-1' });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1', deletedAt: null } }),
    );
    expect(findUnique.mock.calls[0][0].select.passwordHash).toBeUndefined();
  });

  it('întoarce null (→ 401) pentru un cont șters', async () => {
    findUnique.mockResolvedValue(null);
    await expect(strategy.validate(payload)).resolves.toBeNull();
  });
});
