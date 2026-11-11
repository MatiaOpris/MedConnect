import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@medconnect/shared';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '../decorators/roles.decorator';

function buildContext(user: unknown): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class TestController {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  const requireRoles = (roles: UserRole[] | undefined) =>
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      expect(key).toBe(ROLES_KEY);
      return roles;
    });

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('permite accesul când endpointul nu cere niciun rol', () => {
    requireRoles(undefined);

    expect(guard.canActivate(buildContext({ role: UserRole.PATIENT }))).toBe(true);
  });

  it('permite accesul când lista de roluri cerute este goală', () => {
    requireRoles([]);

    expect(guard.canActivate(buildContext({ role: UserRole.PATIENT }))).toBe(true);
  });

  it('permite accesul utilizatorului cu rolul cerut', () => {
    requireRoles([UserRole.ADMIN]);

    expect(guard.canActivate(buildContext({ role: UserRole.ADMIN }))).toBe(true);
  });

  it('permite accesul dacă utilizatorul are unul dintre mai multe roluri acceptate', () => {
    requireRoles([UserRole.DOCTOR, UserRole.ADMIN]);

    expect(guard.canActivate(buildContext({ role: UserRole.DOCTOR }))).toBe(true);
  });

  it('aruncă ForbiddenException (403) când pacientul accesează un endpoint de admin', () => {
    requireRoles([UserRole.ADMIN]);

    expect(() => guard.canActivate(buildContext({ role: UserRole.PATIENT }))).toThrow(
      ForbiddenException,
    );
  });

  it('aruncă ForbiddenException când pacientul accesează un endpoint de medic', () => {
    requireRoles([UserRole.DOCTOR]);

    expect(() => guard.canActivate(buildContext({ role: UserRole.PATIENT }))).toThrow(
      ForbiddenException,
    );
  });

  it('aruncă ForbiddenException când medicul accesează un endpoint de admin', () => {
    requireRoles([UserRole.ADMIN]);

    expect(() => guard.canActivate(buildContext({ role: UserRole.DOCTOR }))).toThrow(
      ForbiddenException,
    );
  });

  it('aruncă ForbiddenException când nu există utilizator pe request', () => {
    requireRoles([UserRole.ADMIN]);

    expect(() => guard.canActivate(buildContext(undefined))).toThrow(ForbiddenException);
  });

  it('aruncă ForbiddenException când utilizatorul nu are rol', () => {
    requireRoles([UserRole.ADMIN]);

    expect(() => guard.canActivate(buildContext({ id: 'uuid-1' }))).toThrow(ForbiddenException);
  });

  it('mesajul de eroare numește rolurile necesare', () => {
    requireRoles([UserRole.DOCTOR, UserRole.ADMIN]);

    expect(() => guard.canActivate(buildContext({ role: UserRole.PATIENT }))).toThrow(
      /DOCTOR sau ADMIN/,
    );
  });
});
