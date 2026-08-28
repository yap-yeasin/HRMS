import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';

const createSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export default buildCrudRouter({
  model: prisma.employeeType,
  permissionModule: 'employee-types',
  createSchema,
  updateSchema: createSchema.partial(),
  branchScoped: false,
  filterFields: ['company_id'],
});
