import { prisma } from '../../config/prisma';
import { Errors } from '../../middleware/errorHandler';
import { writeAuditLog } from '../../utils/auditLog';

// Serializes BigInt/Decimal fields for JSON output.
export function serializeEmployee(e: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(e)) {
    if (typeof v === 'bigint') out[k] = String(v);
    else out[k] = v;
  }
  return out;
}

/**
 * Transfers an employee to a new branch/department/designation/employee-type,
 * effective on a given date. Per DB spec §17 rule 5/8: this writes a history
 * row (employee_branch_history) AND updates the "current" denormalized
 * fields on the employee record for fast reads — the history row remains
 * authoritative for anything calculated for dates before the transfer.
 */
export async function transferEmployee(
  employeeId: bigint,
  input: {
    toBranchId: bigint;
    toDepartmentId?: bigint;
    toDesignationId?: bigint;
    toEmployeeTypeId?: bigint;
    effectiveFrom: Date;
    reason?: string;
    approvedBy?: bigint;
  }
) {
  const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw Errors.notFound('Employee not found');

  return prisma.$transaction(async (tx) => {
    const history = await tx.employeeBranchHistory.create({
      data: {
        employeeId,
        fromBranchId: employee.currentBranchId,
        toBranchId: input.toBranchId,
        fromDepartmentId: employee.currentDepartmentId,
        toDepartmentId: input.toDepartmentId,
        fromDesignationId: employee.currentDesignationId,
        toDesignationId: input.toDesignationId,
        fromEmployeeTypeId: employee.currentEmployeeTypeId,
        toEmployeeTypeId: input.toEmployeeTypeId,
        effectiveFrom: input.effectiveFrom,
        reason: input.reason,
        approvedBy: input.approvedBy,
        approvedAt: input.approvedBy ? new Date() : undefined,
      },
    });

    const updated = await tx.employee.update({
      where: { id: employeeId },
      data: {
        currentBranchId: input.toBranchId,
        currentDepartmentId: input.toDepartmentId ?? employee.currentDepartmentId,
        currentDesignationId: input.toDesignationId ?? employee.currentDesignationId,
        currentEmployeeTypeId: input.toEmployeeTypeId ?? employee.currentEmployeeTypeId,
      },
    });

    return { employee: updated, history };
  }).then(async (result) => {
    await writeAuditLog({
      userId: input.approvedBy,
      moduleCode: 'employees',
      actionCode: 'transfer',
      entityType: 'employee',
      entityId: employeeId,
      oldValues: { branchId: employee.currentBranchId, departmentId: employee.currentDepartmentId },
      newValues: { branchId: input.toBranchId, departmentId: input.toDepartmentId, reason: input.reason },
    });
    return result;
  });
}

/**
 * Records a status change (e.g. ACTIVE -> RESIGNED) with an effective date,
 * closing out the previous open-ended status_history row. This is the
 * pattern every effective-dated table in this system follows — see
 * PHASES.md notes on querying effective-dated rows.
 */
export async function changeEmployeeStatus(
  employeeId: bigint,
  input: { status: string; effectiveFrom: Date; reason?: string; lastWorkingDate?: Date; changedBy?: bigint }
) {
  const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!employee) throw Errors.notFound('Employee not found');

  return prisma.$transaction(async (tx) => {
    // Close the currently-open status history row, if any.
    const openRow = await tx.employeeStatusHistory.findFirst({
      where: { employeeId, effectiveTo: null },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (openRow) {
      await tx.employeeStatusHistory.update({
        where: { id: openRow.id },
        data: { effectiveTo: input.effectiveFrom },
      });
    }

    const newRow = await tx.employeeStatusHistory.create({
      data: {
        employeeId,
        status: input.status as any,
        effectiveFrom: input.effectiveFrom,
        reason: input.reason,
        changedBy: input.changedBy,
      },
    });

    const isExitStatus = ['RESIGNED', 'TERMINATED', 'RETIRED'].includes(input.status);
    const updated = await tx.employee.update({
      where: { id: employeeId },
      data: {
        employmentStatus: input.status as any,
        lastWorkingDate: input.lastWorkingDate,
        exitDate: isExitStatus ? input.effectiveFrom : undefined,
        exitReason: isExitStatus ? input.reason : undefined,
      },
    });

    return { employee: updated, statusHistory: newRow };
  }).then(async (result) => {
    await writeAuditLog({
      userId: input.changedBy,
      moduleCode: 'employees',
      actionCode: 'status_change',
      entityType: 'employee',
      entityId: employeeId,
      oldValues: { status: employee.employmentStatus },
      newValues: { status: input.status, reason: input.reason },
    });
    return result;
  });
}

export async function getEmployeeHistory(employeeId: bigint) {
  const [branchHistory, statusHistory] = await Promise.all([
    prisma.employeeBranchHistory.findMany({ where: { employeeId }, orderBy: { effectiveFrom: 'desc' } }),
    prisma.employeeStatusHistory.findMany({ where: { employeeId }, orderBy: { effectiveFrom: 'desc' } }),
  ]);
  return {
    branchHistory: branchHistory.map(serializeEmployee),
    statusHistory: statusHistory.map(serializeEmployee),
  };
}
