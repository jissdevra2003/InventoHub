import { Types } from 'mongoose';
import { canUpdateUser } from '../../../src/utils/userAccess';
import { IUser } from '../../../src/models/User.model';
import { ApiError } from '../../../src/utils/ApiError';

const makeTarget = (overrides: Partial<IUser> = {}): IUser =>
  ({
    isSuperAdmin: false,
    builtInRole: 'staff',
    createdBy: new Types.ObjectId('507f1f77bcf86cd799439011'),
    ...overrides,
  }) as unknown as IUser;

describe('canUpdateUser', () => {
  it('allows SuperAdmin to update any user including another SuperAdmin', () => {
    const updater = { isSuperAdmin: true, builtInRole: 'admin', userId: 'u1' };
    const target = makeTarget({ isSuperAdmin: true, builtInRole: 'admin' });

    expect(() => canUpdateUser(updater, target)).not.toThrow();
  });

  it('allows Admin to update non-SuperAdmin users', () => {
    const updater = { isSuperAdmin: false, builtInRole: 'admin', userId: 'u1' };
    const target = makeTarget({ builtInRole: 'manager' });

    expect(() => canUpdateUser(updater, target)).not.toThrow();
  });

  it('blocks Admin from updating a SuperAdmin with 403', () => {
    const updater = { isSuperAdmin: false, builtInRole: 'admin', userId: 'u1' };
    const target = makeTarget({ isSuperAdmin: true, builtInRole: 'admin' });

    expect(() => canUpdateUser(updater, target)).toThrow(
      new ApiError(403, 'Cannot update SuperAdmin')
    );
  });

  it('allows Manager to update a staff user they created', () => {
    const managerId = '507f1f77bcf86cd799439011';
    const updater = { isSuperAdmin: false, builtInRole: 'manager', userId: managerId };
    const target = makeTarget({
      builtInRole: 'staff',
      createdBy: new Types.ObjectId(managerId),
    });

    expect(() => canUpdateUser(updater, target)).not.toThrow();
  });

  it('blocks Manager from updating non-staff users with 403', () => {
    const updater = { isSuperAdmin: false, builtInRole: 'manager', userId: '507f1f77bcf86cd799439011' };
    const target = makeTarget({ builtInRole: 'manager' });

    expect(() => canUpdateUser(updater, target)).toThrow(
      new ApiError(403, 'Managers can update only staff')
    );
  });

  it('blocks Manager from updating staff created by someone else with 403', () => {
    const updater = { isSuperAdmin: false, builtInRole: 'manager', userId: '507f1f77bcf86cd799439099' };
    const target = makeTarget({
      builtInRole: 'staff',
      createdBy: new Types.ObjectId('507f1f77bcf86cd799439011'),
    });

    expect(() => canUpdateUser(updater, target)).toThrow(ApiError);
  });

  it('blocks Staff from updating any user with 403', () => {
    const updater = { isSuperAdmin: false, builtInRole: 'staff', userId: 'u1' };
    const target = makeTarget({ builtInRole: 'staff' });

    expect(() => canUpdateUser(updater, target)).toThrow(
      new ApiError(403, 'Access denied')
    );
  });
});
