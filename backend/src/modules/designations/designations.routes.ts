import { z } from 'zod';
import { prisma } from '../../config/prisma';
import { buildCrudRouter } from '../../utils/crudFactory';

const createSchema = z.object({
  company_id: z.string().transform((v) => BigInt(v)),
  branch_id: z.string().transform((v) => BigInt(v)).optional(),
  code: z.string().min(1).max(50),
  name: z.string().min(1).max(255),
  level_no: z.number().int().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export default buildCrudRouter({
  model: prisma.designation,
  permissionModule: 'designations',
  createSchema,
  updateSchema: createSchema.partial(),
  branchScoped: true,
  filterFields: ['company_id', 'branch_id'],
});
