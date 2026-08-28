import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

// Module + action codes per API spec / SRS §6.3. Extend as new modules land.
const MODULES = [
  'companies', 'branches', 'departments', 'designations', 'employee-types',
  'users', 'roles', 'employees', 'shifts', 'devices', 'attendance', 'leave',
  'overtime', 'payroll', 'reports', 'audit', 'notifications',
];
const ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'configure', 'transfer', 'process', 'finalize', 'regularize', 'cancel', 'adjust', 'lock', 'reopen', 'validate', 'assign'];

async function main() {
  console.log('Seeding permission catalog...');
  const permissionCodes: string[] = [];
  for (const mod of MODULES) {
    for (const action of ACTIONS) {
      const code = `${mod}.${action}`;
      permissionCodes.push(code);
      await prisma.permission.upsert({
        where: { code },
        update: {},
        create: { moduleCode: mod, actionCode: action, code },
      });
    }
  }

  console.log('Seeding Super Admin role with all permissions...');
  let superAdminRole = await prisma.role.findFirst({ where: { code: 'SUPER_ADMIN', companyId: null } });
  if (!superAdminRole) {
    superAdminRole = await prisma.role.create({
      data: { code: 'SUPER_ADMIN', name: 'Super Admin', isSystemRole: true, description: 'Full system access' },
    });
  }

  const allPermissions = await prisma.permission.findMany();
  await prisma.rolePermission.deleteMany({ where: { roleId: superAdminRole.id } });
  await prisma.rolePermission.createMany({
    data: allPermissions.map((p) => ({ roleId: superAdminRole.id, permissionId: p.id })),
    skipDuplicates: true,
  });

  console.log('Seeding Employee Self-Service role (minimal permissions, meant to be paired with a SELF_ONLY data scope)...');
  let essRole = await prisma.role.findFirst({ where: { code: 'EMPLOYEE_SELF_SERVICE', companyId: null } });
  if (!essRole) {
    essRole = await prisma.role.create({
      data: { code: 'EMPLOYEE_SELF_SERVICE', name: 'Employee Self-Service', isSystemRole: true, description: 'View/manage own records only — pair with a SELF_ONLY user_data_scope row' },
    });
  }
  const essPermissionCodes = [
    'employees.view', 'leave.view', 'leave.create', 'leave.cancel',
    'overtime.view', 'overtime.create', 'payroll.view', 'attendance.view', 'attendance.regularize',
  ];
  const essPermissions = await prisma.permission.findMany({ where: { code: { in: essPermissionCodes } } });
  await prisma.rolePermission.deleteMany({ where: { roleId: essRole.id } });
  await prisma.rolePermission.createMany({
    data: essPermissions.map((p) => ({ roleId: essRole.id, permissionId: p.id })),
    skipDuplicates: true,
  });

  console.log('Seeding sample company and branch...');
  const company = await prisma.company.upsert({
    where: { code: 'DEMO' },
    update: {},
    create: { code: 'DEMO', name: 'Demo Company Ltd.', timezone: 'Asia/Dhaka', currencyCode: 'BDT' },
  });

  await prisma.branch.upsert({
    where: { companyId_code: { companyId: company.id, code: 'HQ' } },
    update: {},
    create: {
      companyId: company.id,
      code: 'HQ',
      name: 'Head Office',
      timezone: 'Asia/Dhaka',
      openingDate: new Date('2020-01-01'),
    },
  });

  console.log('Seeding Super Admin user (username: admin / password: ChangeMe123!)...');
  const passwordHash = await argon2.hash('ChangeMe123!', { type: argon2.argon2id });
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: { username: 'admin', email: 'admin@example.com', passwordHash },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: superAdminRole.id } },
    update: {},
    create: { userId: admin.id, roleId: superAdminRole.id },
  });

  await prisma.userDataScope.deleteMany({ where: { userId: admin.id } });
  await prisma.userDataScope.create({ data: { userId: admin.id, scopeType: 'ALL_COMPANY' } });

  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
