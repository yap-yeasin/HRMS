import { z } from 'zod';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected ISO date YYYY-MM-DD');
const idStr = z.string().transform((v) => BigInt(v));

export const createEmployeeSchema = z.object({
  company_id: idStr,
  employee_no: z.string().min(1).max(50),
  employee_code: z.string().max(50).optional(),
  first_name: z.string().min(1).max(100),
  middle_name: z.string().max(100).optional(),
  last_name: z.string().min(1).max(100),
  local_name: z.string().max(255).optional(),
  dob: dateStr.optional(),
  gender: z.string().max(20).optional(),
  marital_status: z.string().max(20).optional(),
  blood_group: z.string().max(10).optional(),
  nationality: z.string().max(100).optional(),
  national_id: z.string().max(100).optional(),
  passport_no: z.string().max(100).optional(),
  mobile: z.string().max(30).optional(),
  alternative_mobile: z.string().max(30).optional(),
  personal_email: z.string().email().optional(),
  present_address: z.string().optional(),
  permanent_address: z.string().optional(),
  emergency_contact_name: z.string().max(255).optional(),
  emergency_contact_relation: z.string().max(100).optional(),
  emergency_contact_mobile: z.string().max(30).optional(),
  emergency_contact_address: z.string().optional(),
  joining_date: dateStr,
  confirmation_date: dateStr.optional(),
  probation_end_date: dateStr.optional(),
  current_branch_id: idStr.optional(),
  current_department_id: idStr.optional(),
  current_section_id: idStr.optional(),
  current_designation_id: idStr.optional(),
  current_employee_type_id: idStr.optional(),
  current_reporting_manager_id: idStr.optional(),
  current_supervisor_id: idStr.optional(),
  cost_center_id: idStr.optional(),
  payroll_group_id: idStr.optional(),
  leave_policy_group_id: idStr.optional(),
  attendance_policy_group_id: idStr.optional(),
  default_holiday_calendar_id: idStr.optional(),
});

export const updateEmployeeSchema = createEmployeeSchema.omit({ company_id: true, employee_no: true }).partial();

export const listEmployeeQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  branch_id: idStr.optional(),
  department_id: idStr.optional(),
  designation_id: idStr.optional(),
  employee_type_id: idStr.optional(),
  status: z.string().optional(),
  search: z.string().optional(),
});

export const bankAccountSchema = z.object({
  bank_name: z.string().max(255).optional(),
  branch_name: z.string().max(255).optional(),
  account_name: z.string().max(255).optional(),
  account_number: z.string().max(100).optional(),
  routing_number: z.string().max(50).optional(),
  swift_code: z.string().max(20).optional(),
  mobile_banking_provider: z.string().max(50).optional(),
  mobile_banking_number: z.string().max(30).optional(),
  is_primary: z.boolean().optional(),
});

export const dependentSchema = z.object({
  name: z.string().min(1).max(255),
  relationship: z.string().min(1).max(50),
  dob: dateStr.optional(),
  gender: z.string().max(20).optional(),
  nid: z.string().max(100).optional(),
  mobile: z.string().max(30).optional(),
  address: z.string().optional(),
  is_emergency_contact: z.boolean().optional(),
  is_beneficiary: z.boolean().optional(),
});

export const educationSchema = z.object({
  qualification: z.string().min(1).max(255),
  institution: z.string().max(255).optional(),
  subject: z.string().max(255).optional(),
  board_university: z.string().max(255).optional(),
  passing_year: z.number().int().optional(),
  result: z.string().max(50).optional(),
  certificate_no: z.string().max(100).optional(),
});

export const transferSchema = z.object({
  to_branch_id: idStr,
  to_department_id: idStr.optional(),
  to_designation_id: idStr.optional(),
  to_employee_type_id: idStr.optional(),
  effective_from: dateStr,
  reason: z.string().optional(),
});

export const statusChangeSchema = z.object({
  status: z.enum(['ACTIVE', 'ON_PROBATION', 'SUSPENDED', 'ON_LEAVE', 'RESIGNED', 'TERMINATED', 'RETIRED']),
  effective_from: dateStr,
  reason: z.string().optional(),
  last_working_date: dateStr.optional(),
});

export const documentUploadMetaSchema = z.object({
  document_type: z.string().min(1).max(100),
  document_name: z.string().min(1).max(255),
  issue_date: dateStr.optional(),
  expiry_date: dateStr.optional(),
});
