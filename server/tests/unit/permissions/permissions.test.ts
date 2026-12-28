import {
  ALL_PERMISSIONS,
  ONLY_SUPERADMIN_PERMISSIONS,
  PERMISSIONS,
} from '../../../src/permissions/main.perm';
import { ADMIN_PERMISSIONS } from '../../../src/permissions/builtInRolePerm/admin.perm';
import { MANAGER_PERMISSIONS } from '../../../src/permissions/builtInRolePerm/manager.perm';

describe('Permissions configuration', () => {
  it('contains all unique permission strings in ALL_PERMISSIONS', () => {
    const unique = new Set(ALL_PERMISSIONS);
    expect(unique.size).toBe(ALL_PERMISSIONS.length);
  });

  it('includes every group defined in PERMISSIONS', () => {
    for (const group of Object.values(PERMISSIONS)) {
      for (const perm of Object.values(group)) {
        expect(ALL_PERMISSIONS).toContain(perm);
      }
    }
  });

  it('reserves SHOP.DELETE exclusively for SuperAdmin', () => {
    expect(ONLY_SUPERADMIN_PERMISSIONS).toContain(PERMISSIONS.SHOP.DELETE);
  });

  it('never grants SuperAdmin-only permissions to ADMIN_PERMISSIONS or MANAGER_PERMISSIONS', () => {
    for (const restricted of ONLY_SUPERADMIN_PERMISSIONS) {
      expect(ADMIN_PERMISSIONS).not.toContain(restricted);
      expect(MANAGER_PERMISSIONS).not.toContain(restricted);
    }
  });

  it('only assigns known permissions to built-in roles', () => {
    for (const perm of ADMIN_PERMISSIONS) {
      expect(ALL_PERMISSIONS).toContain(perm);
    }
    for (const perm of MANAGER_PERMISSIONS) {
      expect(ALL_PERMISSIONS).toContain(perm);
    }
  });
});
