-- CreateTable
CREATE TABLE `companies` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `legal_name` VARCHAR(255) NULL,
    `tax_id` VARCHAR(100) NULL,
    `registration_no` VARCHAR(100) NULL,
    `phone` VARCHAR(50) NULL,
    `email` VARCHAR(255) NULL,
    `address` TEXT NULL,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka',
    `currency_code` VARCHAR(10) NOT NULL DEFAULT 'BDT',
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `companies_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `branches` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `branch_type` VARCHAR(50) NULL,
    `branch_head_employee_id` BIGINT NULL,
    `hr_employee_id` BIGINT NULL,
    `payroll_employee_id` BIGINT NULL,
    `address` TEXT NULL,
    `city` VARCHAR(100) NULL,
    `state_province` VARCHAR(100) NULL,
    `country` VARCHAR(100) NULL,
    `postal_code` VARCHAR(20) NULL,
    `phone` VARCHAR(50) NULL,
    `email` VARCHAR(255) NULL,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka',
    `opening_date` DATE NULL,
    `closing_date` DATE NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `branches_company_id_idx`(`company_id`),
    UNIQUE INDEX `branches_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `departments` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `parent_department_id` BIGINT NULL,
    `branch_id` BIGINT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `departments_branch_id_idx`(`branch_id`),
    UNIQUE INDEX `departments_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sections` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `branch_id` BIGINT NOT NULL,
    `department_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `sections_branch_id_department_id_code_key`(`branch_id`, `department_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `designations` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `level_no` INTEGER NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `designations_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cost_centers` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `branch_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `cost_centers_branch_id_code_key`(`branch_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_types` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `employee_types_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NULL,
    `username` VARCHAR(100) NOT NULL,
    `email` VARCHAR(255) NULL,
    `mobile` VARCHAR(30) NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `mfa_enabled` BOOLEAN NOT NULL DEFAULT false,
    `last_login_at` DATETIME(3) NULL,
    `password_changed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_employee_id_key`(`employee_id`),
    UNIQUE INDEX `users_username_key`(`username`),
    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refresh_tokens` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `token_hash` VARCHAR(255) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `refresh_tokens_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `roles` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `is_system_role` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `roles_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permissions` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `module_code` VARCHAR(50) NOT NULL,
    `action_code` VARCHAR(50) NOT NULL,
    `code` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,

    UNIQUE INDEX `permissions_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_permissions` (
    `role_id` BIGINT NOT NULL,
    `permission_id` BIGINT NOT NULL,

    PRIMARY KEY (`role_id`, `permission_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_roles` (
    `user_id` BIGINT NOT NULL,
    `role_id` BIGINT NOT NULL,

    PRIMARY KEY (`user_id`, `role_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_branch_access` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `branch_id` BIGINT NOT NULL,
    `access_level` ENUM('VIEW', 'MANAGE', 'FULL') NOT NULL DEFAULT 'VIEW',
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `effective_to` DATE NULL,

    INDEX `user_branch_access_user_id_idx`(`user_id`),
    INDEX `user_branch_access_branch_id_idx`(`branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_department_access` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `department_id` BIGINT NOT NULL,
    `access_level` ENUM('VIEW', 'MANAGE', 'FULL') NOT NULL DEFAULT 'VIEW',
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `effective_to` DATE NULL,

    INDEX `user_department_access_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_data_scopes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `scope_type` ENUM('ALL_COMPANY', 'SELECTED_BRANCHES', 'OWN_BRANCH', 'SELECTED_DEPARTMENTS', 'OWN_DEPARTMENT', 'OWN_TEAM', 'SELF_ONLY') NOT NULL,
    `branch_id` BIGINT NULL,
    `department_id` BIGINT NULL,
    `team_employee_id` BIGINT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_data_scopes_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NULL,
    `branch_id` BIGINT NULL,
    `module_code` VARCHAR(50) NOT NULL,
    `action_code` VARCHAR(50) NOT NULL,
    `entity_type` VARCHAR(100) NOT NULL,
    `entity_id` BIGINT NULL,
    `old_values` JSON NULL,
    `new_values` JSON NULL,
    `ip_address` VARCHAR(64) NULL,
    `user_agent` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_user_id_created_at_idx`(`user_id`, `created_at`),
    INDEX `audit_logs_entity_type_entity_id_idx`(`entity_type`, `entity_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employees` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `employee_no` VARCHAR(50) NOT NULL,
    `employee_code` VARCHAR(50) NULL,
    `first_name` VARCHAR(100) NOT NULL,
    `middle_name` VARCHAR(100) NULL,
    `last_name` VARCHAR(100) NOT NULL,
    `full_name` VARCHAR(255) NOT NULL,
    `local_name` VARCHAR(255) NULL,
    `photo_path` VARCHAR(500) NULL,
    `signature_path` VARCHAR(500) NULL,
    `dob` DATE NULL,
    `gender` VARCHAR(20) NULL,
    `marital_status` VARCHAR(20) NULL,
    `blood_group` VARCHAR(10) NULL,
    `nationality` VARCHAR(100) NULL,
    `national_id` VARCHAR(100) NULL,
    `passport_no` VARCHAR(100) NULL,
    `birth_certificate_no` VARCHAR(100) NULL,
    `mobile` VARCHAR(30) NULL,
    `alternative_mobile` VARCHAR(30) NULL,
    `personal_email` VARCHAR(255) NULL,
    `present_address` TEXT NULL,
    `permanent_address` TEXT NULL,
    `emergency_contact_name` VARCHAR(255) NULL,
    `emergency_contact_relation` VARCHAR(100) NULL,
    `emergency_contact_mobile` VARCHAR(30) NULL,
    `emergency_contact_address` TEXT NULL,
    `joining_date` DATE NOT NULL,
    `confirmation_date` DATE NULL,
    `probation_end_date` DATE NULL,
    `current_branch_id` BIGINT NULL,
    `current_department_id` BIGINT NULL,
    `current_section_id` BIGINT NULL,
    `current_designation_id` BIGINT NULL,
    `current_employee_type_id` BIGINT NULL,
    `current_reporting_manager_id` BIGINT NULL,
    `current_supervisor_id` BIGINT NULL,
    `employment_status` ENUM('ACTIVE', 'ON_PROBATION', 'SUSPENDED', 'ON_LEAVE', 'RESIGNED', 'TERMINATED', 'RETIRED') NOT NULL DEFAULT 'ACTIVE',
    `cost_center_id` BIGINT NULL,
    `payroll_group_id` BIGINT NULL,
    `leave_policy_group_id` BIGINT NULL,
    `attendance_policy_group_id` BIGINT NULL,
    `default_holiday_calendar_id` BIGINT NULL,
    `last_working_date` DATE NULL,
    `exit_date` DATE NULL,
    `exit_reason` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `employees_current_branch_id_employment_status_idx`(`current_branch_id`, `employment_status`),
    INDEX `employees_current_department_id_idx`(`current_department_id`),
    UNIQUE INDEX `employees_company_id_employee_no_key`(`company_id`, `employee_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_documents` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `document_type` VARCHAR(100) NOT NULL,
    `document_name` VARCHAR(255) NOT NULL,
    `storage_key` VARCHAR(500) NOT NULL,
    `mime_type` VARCHAR(120) NULL,
    `file_size` INTEGER NULL,
    `file_hash` VARCHAR(128) NULL,
    `issue_date` DATE NULL,
    `expiry_date` DATE NULL,
    `verification_status` ENUM('PENDING', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `verified_by` BIGINT NULL,
    `verified_at` DATETIME(3) NULL,
    `remarks` TEXT NULL,
    `uploaded_by` BIGINT NULL,
    `uploaded_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employee_documents_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_bank_accounts` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `bank_name` VARCHAR(255) NULL,
    `branch_name` VARCHAR(255) NULL,
    `account_name` VARCHAR(255) NULL,
    `account_number` VARCHAR(100) NULL,
    `routing_number` VARCHAR(50) NULL,
    `swift_code` VARCHAR(20) NULL,
    `mobile_banking_provider` VARCHAR(50) NULL,
    `mobile_banking_number` VARCHAR(30) NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `effective_to` DATE NULL,

    INDEX `employee_bank_accounts_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_dependents` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `relationship` VARCHAR(50) NOT NULL,
    `dob` DATE NULL,
    `gender` VARCHAR(20) NULL,
    `nid` VARCHAR(100) NULL,
    `mobile` VARCHAR(30) NULL,
    `address` TEXT NULL,
    `is_emergency_contact` BOOLEAN NOT NULL DEFAULT false,
    `is_beneficiary` BOOLEAN NOT NULL DEFAULT false,

    INDEX `employee_dependents_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_education` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `qualification` VARCHAR(255) NOT NULL,
    `institution` VARCHAR(255) NULL,
    `subject` VARCHAR(255) NULL,
    `board_university` VARCHAR(255) NULL,
    `passing_year` INTEGER NULL,
    `result` VARCHAR(50) NULL,
    `certificate_no` VARCHAR(100) NULL,
    `document_id` BIGINT NULL,

    INDEX `employee_education_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_employment_history` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `employer_name` VARCHAR(255) NOT NULL,
    `designation` VARCHAR(255) NULL,
    `start_date` DATE NULL,
    `end_date` DATE NULL,
    `last_salary` DECIMAL(14, 2) NULL,
    `reason_for_leaving` TEXT NULL,
    `document_id` BIGINT NULL,

    INDEX `employee_employment_history_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_branch_history` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `from_branch_id` BIGINT NULL,
    `to_branch_id` BIGINT NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `from_department_id` BIGINT NULL,
    `to_department_id` BIGINT NULL,
    `from_designation_id` BIGINT NULL,
    `to_designation_id` BIGINT NULL,
    `from_employee_type_id` BIGINT NULL,
    `to_employee_type_id` BIGINT NULL,
    `from_shift_group_id` BIGINT NULL,
    `to_shift_group_id` BIGINT NULL,
    `reason` TEXT NULL,
    `approved_by` BIGINT NULL,
    `approved_at` DATETIME(3) NULL,

    INDEX `employee_branch_history_employee_id_effective_from_idx`(`employee_id`, `effective_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_status_history` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `status` ENUM('ACTIVE', 'ON_PROBATION', 'SUSPENDED', 'ON_LEAVE', 'RESIGNED', 'TERMINATED', 'RETIRED') NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `reason` TEXT NULL,
    `changed_by` BIGINT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employee_status_history_employee_id_effective_from_idx`(`employee_id`, `effective_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_assets` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `asset_type` VARCHAR(100) NOT NULL,
    `asset_no` VARCHAR(100) NULL,
    `serial_no` VARCHAR(100) NULL,
    `assigned_date` DATE NULL,
    `return_date` DATE NULL,
    `condition_on_issue` VARCHAR(100) NULL,
    `condition_on_return` VARCHAR(100) NULL,
    `remarks` TEXT NULL,

    INDEX `employee_assets_employee_id_idx`(`employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `async_jobs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `job_type` VARCHAR(100) NOT NULL,
    `status` ENUM('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `requested_by` BIGINT NULL,
    `branch_id` BIGINT NULL,
    `params_json` JSON NULL,
    `result_json` JSON NULL,
    `error_message` TEXT NULL,
    `started_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `async_jobs_job_type_status_idx`(`job_type`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shifts` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `shift_type` VARCHAR(50) NULL,
    `start_time` TIME NOT NULL,
    `end_time` TIME NOT NULL,
    `break_start_time` TIME NULL,
    `break_end_time` TIME NULL,
    `break_minutes` INTEGER NOT NULL DEFAULT 0,
    `grace_minutes` INTEGER NOT NULL DEFAULT 0,
    `early_out_grace_minutes` INTEGER NOT NULL DEFAULT 0,
    `minimum_working_minutes` INTEGER NOT NULL DEFAULT 0,
    `half_day_minutes` INTEGER NOT NULL DEFAULT 0,
    `absent_minutes` INTEGER NOT NULL DEFAULT 0,
    `ot_threshold_minutes` INTEGER NOT NULL DEFAULT 0,
    `max_ot_minutes` INTEGER NOT NULL DEFAULT 0,
    `cross_day` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `shifts_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shift_groups` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shift_group_items` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `shift_group_id` BIGINT NOT NULL,
    `day_of_week` INTEGER NOT NULL,
    `shift_id` BIGINT NOT NULL,
    `sequence_no` INTEGER NOT NULL DEFAULT 1,
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `effective_to` DATE NULL,

    INDEX `shift_group_items_shift_group_id_day_of_week_idx`(`shift_group_id`, `day_of_week`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `shift_assignments` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `shift_id` BIGINT NULL,
    `shift_group_id` BIGINT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `source` VARCHAR(50) NULL,

    INDEX `shift_assignments_employee_id_effective_from_effective_to_idx`(`employee_id`, `effective_from`, `effective_to`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `holiday_calendars` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `holidays` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `holiday_calendar_id` BIGINT NOT NULL,
    `holiday_date` DATE NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `holiday_type` VARCHAR(50) NULL,
    `paid` BOOLEAN NOT NULL DEFAULT true,
    `optional_flag` BOOLEAN NOT NULL DEFAULT false,
    `applicable_employee_type_id` BIGINT NULL,
    `remarks` TEXT NULL,

    INDEX `holidays_holiday_calendar_id_holiday_date_idx`(`holiday_calendar_id`, `holiday_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `weekly_off_policies` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `off_days_json` JSON NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance_policies` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `grace_minutes` INTEGER NOT NULL DEFAULT 0,
    `early_out_grace_minutes` INTEGER NOT NULL DEFAULT 0,
    `minimum_working_minutes` INTEGER NOT NULL DEFAULT 0,
    `half_day_minutes` INTEGER NOT NULL DEFAULT 0,
    `absent_minutes` INTEGER NOT NULL DEFAULT 0,
    `ot_threshold_minutes` INTEGER NOT NULL DEFAULT 0,
    `max_ot_minutes` INTEGER NOT NULL DEFAULT 0,
    `late_deduction_enabled` BOOLEAN NOT NULL DEFAULT false,
    `ot_enabled` BOOLEAN NOT NULL DEFAULT true,
    `multiple_punches_allowed` BOOLEAN NOT NULL DEFAULT true,
    `missing_punch_requires_approval` BOOLEAN NOT NULL DEFAULT true,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `policy_version` INTEGER NOT NULL DEFAULT 1,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `devices` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `branch_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `manufacturer` VARCHAR(100) NULL,
    `model` VARCHAR(100) NULL,
    `serial_number` VARCHAR(100) NULL,
    `ip_address` VARCHAR(64) NULL,
    `port` INTEGER NULL,
    `connection_type` VARCHAR(50) NULL,
    `api_endpoint` VARCHAR(500) NULL,
    `physical_location` VARCHAR(255) NULL,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka',
    `capabilities_json` JSON NULL,
    `device_secret_hash` VARCHAR(255) NULL,
    `last_sync_at` DATETIME(3) NULL,
    `last_heartbeat_at` DATETIME(3) NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `devices_branch_id_code_key`(`branch_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_device_info` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `device_id` BIGINT NOT NULL,
    `device_user_id` VARCHAR(100) NOT NULL,
    `fingerprint_id` VARCHAR(100) NULL,
    `face_id` VARCHAR(100) NULL,
    `card_no` VARCHAR(100) NULL,
    `rfid_uid` VARCHAR(100) NULL,
    `enrollment_date` DATE NULL,
    `sync_status` VARCHAR(50) NULL,
    `last_synced_at` DATETIME(3) NULL,

    UNIQUE INDEX `employee_device_info_device_id_device_user_id_key`(`device_id`, `device_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance_raw_logs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `branch_id` BIGINT NOT NULL,
    `device_id` BIGINT NOT NULL,
    `employee_id` BIGINT NULL,
    `device_user_id` VARCHAR(100) NOT NULL,
    `punch_datetime` DATETIME(3) NOT NULL,
    `punch_type` VARCHAR(20) NULL,
    `verification_type` VARCHAR(50) NULL,
    `source` VARCHAR(50) NOT NULL DEFAULT 'DEVICE',
    `duplicate_hash` VARCHAR(128) NOT NULL,
    `raw_payload` JSON NULL,
    `import_batch_id` BIGINT NULL,
    `processing_status` ENUM('UNPROCESSED', 'PROCESSED', 'ERROR') NOT NULL DEFAULT 'UNPROCESSED',
    `error_message` TEXT NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `attendance_raw_logs_device_id_punch_datetime_idx`(`device_id`, `punch_datetime`),
    INDEX `attendance_raw_logs_employee_id_punch_datetime_idx`(`employee_id`, `punch_datetime`),
    UNIQUE INDEX `attendance_raw_logs_device_id_duplicate_hash_key`(`device_id`, `duplicate_hash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `device_sync_batches` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `device_id` BIGINT NOT NULL,
    `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completed_at` DATETIME(3) NULL,
    `records_received` INTEGER NOT NULL DEFAULT 0,
    `records_inserted` INTEGER NOT NULL DEFAULT 0,
    `duplicates` INTEGER NOT NULL DEFAULT 0,
    `errors` INTEGER NOT NULL DEFAULT 0,
    `status` VARCHAR(30) NOT NULL DEFAULT 'RUNNING',
    `error_summary` TEXT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance_daily` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `attendance_date` DATE NOT NULL,
    `employee_id` BIGINT NOT NULL,
    `branch_id` BIGINT NOT NULL,
    `shift_id` BIGINT NULL,
    `first_in` DATETIME(3) NULL,
    `last_out` DATETIME(3) NULL,
    `gross_minutes` INTEGER NOT NULL DEFAULT 0,
    `break_minutes` INTEGER NOT NULL DEFAULT 0,
    `net_working_minutes` INTEGER NOT NULL DEFAULT 0,
    `late_minutes` INTEGER NOT NULL DEFAULT 0,
    `early_out_minutes` INTEGER NOT NULL DEFAULT 0,
    `overtime_minutes` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('PRESENT', 'ABSENT', 'HALF_DAY', 'LATE', 'ON_LEAVE', 'HOLIDAY', 'WEEKLY_OFF') NOT NULL DEFAULT 'ABSENT',
    `exception_status` ENUM('NONE', 'MISSING_PUNCH', 'LATE', 'EARLY_OUT', 'OVERTIME_UNAPPROVED') NOT NULL DEFAULT 'NONE',
    `source` VARCHAR(50) NOT NULL DEFAULT 'DEVICE',
    `calculation_version` INTEGER NOT NULL DEFAULT 1,
    `finalized` BOOLEAN NOT NULL DEFAULT false,
    `finalized_at` DATETIME(3) NULL,
    `locked` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `attendance_daily_attendance_date_branch_id_idx`(`attendance_date`, `branch_id`),
    UNIQUE INDEX `attendance_daily_employee_id_attendance_date_key`(`employee_id`, `attendance_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance_exceptions` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `attendance_daily_id` BIGINT NOT NULL,
    `type` VARCHAR(50) NOT NULL,
    `severity` VARCHAR(20) NOT NULL DEFAULT 'INFO',
    `description` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolved_at` DATETIME(3) NULL,
    `resolved_by` BIGINT NULL,

    INDEX `attendance_exceptions_attendance_daily_id_idx`(`attendance_daily_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance_adjustments` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `attendance_daily_id` BIGINT NOT NULL,
    `requested_by` BIGINT NULL,
    `requested_in` DATETIME(3) NULL,
    `requested_out` DATETIME(3) NULL,
    `reason` TEXT NULL,
    `attachment_path` VARCHAR(500) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `approved_by` BIGINT NULL,
    `approved_at` DATETIME(3) NULL,
    `applied_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `attendance_adjustments_attendance_daily_id_idx`(`attendance_daily_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leave_types` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `paid_leave` BOOLEAN NOT NULL DEFAULT true,
    `allow_half_day` BOOLEAN NOT NULL DEFAULT true,
    `carry_forward` BOOLEAN NOT NULL DEFAULT false,
    `encashment_allowed` BOOLEAN NOT NULL DEFAULT false,
    `attachment_required` BOOLEAN NOT NULL DEFAULT false,
    `negative_balance_allowed` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `leave_types_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leave_policies` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `employee_type_id` BIGINT NULL,
    `leave_type_id` BIGINT NOT NULL,
    `annual_entitlement` DECIMAL(8, 2) NOT NULL,
    `accrual_method` VARCHAR(50) NULL,
    `accrual_frequency` VARCHAR(50) NULL,
    `carry_forward_limit` DECIMAL(8, 2) NULL,
    `max_consecutive_days` INTEGER NULL,
    `min_notice_days` INTEGER NULL,
    `probation_allowed` BOOLEAN NOT NULL DEFAULT false,
    `count_holidays` BOOLEAN NOT NULL DEFAULT false,
    `count_weekly_off` BOOLEAN NOT NULL DEFAULT false,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `policy_version` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    INDEX `leave_policies_company_id_leave_type_id_effective_from_idx`(`company_id`, `leave_type_id`, `effective_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leave_balances` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `leave_type_id` BIGINT NOT NULL,
    `leave_year` INTEGER NOT NULL,
    `opening_balance` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `earned` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `used` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `pending` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `adjusted` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `encashed` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `expired` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `closing_balance` DECIMAL(8, 2) NOT NULL DEFAULT 0,

    UNIQUE INDEX `leave_balances_employee_id_leave_type_id_leave_year_key`(`employee_id`, `leave_type_id`, `leave_year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leave_balance_transactions` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `leave_balance_id` BIGINT NOT NULL,
    `transaction_type` VARCHAR(30) NOT NULL,
    `quantity` DECIMAL(8, 2) NOT NULL,
    `reference_type` VARCHAR(50) NULL,
    `reference_id` BIGINT NULL,
    `transaction_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `remarks` TEXT NULL,

    INDEX `leave_balance_transactions_leave_balance_id_idx`(`leave_balance_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leave_applications` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `branch_id` BIGINT NOT NULL,
    `leave_type_id` BIGINT NOT NULL,
    `start_date` DATE NOT NULL,
    `end_date` DATE NOT NULL,
    `start_portion` ENUM('FULL', 'FIRST_HALF', 'SECOND_HALF') NOT NULL DEFAULT 'FULL',
    `end_portion` ENUM('FULL', 'FIRST_HALF', 'SECOND_HALF') NOT NULL DEFAULT 'FULL',
    `total_days` DECIMAL(8, 2) NOT NULL,
    `reason` TEXT NULL,
    `attachment_path` VARCHAR(500) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `approved_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,

    INDEX `leave_applications_employee_id_start_date_end_date_idx`(`employee_id`, `start_date`, `end_date`),
    INDEX `leave_applications_branch_id_status_idx`(`branch_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leave_approvals` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `leave_application_id` BIGINT NOT NULL,
    `workflow_step` INTEGER NOT NULL DEFAULT 1,
    `approver_user_id` BIGINT NULL,
    `action` VARCHAR(20) NOT NULL,
    `comments` TEXT NULL,
    `acted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `leave_approvals_leave_application_id_idx`(`leave_application_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `overtime_policies` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `employee_type_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `eligible` BOOLEAN NOT NULL DEFAULT true,
    `rate_type` ENUM('MULTIPLIER', 'FIXED') NOT NULL DEFAULT 'MULTIPLIER',
    `multiplier` DECIMAL(5, 2) NOT NULL DEFAULT 1.5,
    `fixed_hourly_rate` DECIMAL(14, 2) NULL,
    `base_component_code` VARCHAR(50) NULL,
    `weekend_multiplier` DECIMAL(5, 2) NOT NULL DEFAULT 2.0,
    `holiday_multiplier` DECIMAL(5, 2) NOT NULL DEFAULT 2.0,
    `night_multiplier` DECIMAL(5, 2) NOT NULL DEFAULT 1.5,
    `night_start_time` TIME NULL,
    `night_end_time` TIME NULL,
    `rounding_minutes` INTEGER NOT NULL DEFAULT 0,
    `max_daily_minutes` INTEGER NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `policy_version` INTEGER NOT NULL DEFAULT 1,

    INDEX `overtime_policies_company_id_branch_id_employee_type_id_effe_idx`(`company_id`, `branch_id`, `employee_type_id`, `effective_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `overtime_requests` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `branch_id` BIGINT NOT NULL,
    `ot_date` DATE NOT NULL,
    `start_datetime` DATETIME(3) NOT NULL,
    `end_datetime` DATETIME(3) NOT NULL,
    `requested_minutes` INTEGER NOT NULL,
    `reason` TEXT NULL,
    `source` VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `policy_id` BIGINT NULL,
    `submitted_by` BIGINT NULL,
    `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `overtime_requests_employee_id_ot_date_idx`(`employee_id`, `ot_date`),
    INDEX `overtime_requests_branch_id_status_idx`(`branch_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `overtime_approvals` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `overtime_request_id` BIGINT NOT NULL,
    `workflow_step` INTEGER NOT NULL DEFAULT 1,
    `approver_user_id` BIGINT NULL,
    `action` VARCHAR(20) NOT NULL,
    `comments` TEXT NULL,
    `acted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `overtime_approvals_overtime_request_id_idx`(`overtime_request_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `overtime_calculations` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `attendance_daily_id` BIGINT NULL,
    `overtime_request_id` BIGINT NULL,
    `ot_date` DATE NOT NULL,
    `eligible_minutes` INTEGER NOT NULL,
    `approved_minutes` INTEGER NOT NULL,
    `day_type` VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    `multiplier_applied` DECIMAL(5, 2) NOT NULL DEFAULT 1,
    `calculated_amount` DECIMAL(14, 2) NULL,
    `policy_id` BIGINT NULL,
    `calculation_version` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('PENDING', 'CALCULATED', 'PAID') NOT NULL DEFAULT 'PENDING',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `overtime_calculations_overtime_request_id_key`(`overtime_request_id`),
    INDEX `overtime_calculations_employee_id_ot_date_idx`(`employee_id`, `ot_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_groups` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `frequency` VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    `cutoff_day` INTEGER NULL,
    `pay_date_rule` VARCHAR(50) NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `payroll_groups_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salary_components` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `component_type` ENUM('EARNING', 'DEDUCTION') NOT NULL,
    `calculation_type` ENUM('FIXED', 'PERCENTAGE', 'FORMULA') NOT NULL DEFAULT 'FIXED',
    `taxable` BOOLEAN NOT NULL DEFAULT true,
    `pf_applicable` BOOLEAN NOT NULL DEFAULT false,
    `ot_base` BOOLEAN NOT NULL DEFAULT false,
    `attendance_affected` BOOLEAN NOT NULL DEFAULT false,
    `proration_allowed` BOOLEAN NOT NULL DEFAULT true,
    `formula` TEXT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `salary_components_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salary_structures` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `currency_code` VARCHAR(10) NOT NULL DEFAULT 'BDT',
    `gross_salary` DECIMAL(14, 2) NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `version_no` INTEGER NOT NULL DEFAULT 1,

    INDEX `salary_structures_employee_id_effective_from_effective_to_idx`(`employee_id`, `effective_from`, `effective_to`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salary_structure_details` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `salary_structure_id` BIGINT NOT NULL,
    `salary_component_id` BIGINT NOT NULL,
    `amount` DECIMAL(14, 2) NULL,
    `percentage` DECIMAL(6, 3) NULL,
    `formula_override` TEXT NULL,

    INDEX `salary_structure_details_salary_structure_id_idx`(`salary_structure_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_periods` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `payroll_group_id` BIGINT NOT NULL,
    `period_start` DATE NOT NULL,
    `period_end` DATE NOT NULL,
    `pay_date` DATE NULL,
    `status` ENUM('OPEN', 'PROCESSING', 'CLOSED', 'LOCKED') NOT NULL DEFAULT 'OPEN',
    `locked_at` DATETIME(3) NULL,
    `locked_by` BIGINT NULL,

    INDEX `payroll_periods_payroll_group_id_period_start_idx`(`payroll_group_id`, `period_start`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_policies` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `branch_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `salary_proration_method` VARCHAR(30) NULL,
    `unpaid_leave_proration_method` VARCHAR(30) NULL,
    `late_deduction_method` VARCHAR(30) NULL,
    `late_deduction_per_minute` DECIMAL(10, 4) NULL,
    `ot_calculation_method` VARCHAR(30) NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    INDEX `payroll_policies_company_id_branch_id_idx`(`company_id`, `branch_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_runs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `payroll_period_id` BIGINT NOT NULL,
    `run_no` INTEGER NOT NULL DEFAULT 1,
    `branch_id` BIGINT NULL,
    `started_at` DATETIME(3) NULL,
    `completed_at` DATETIME(3) NULL,
    `status` ENUM('DRAFT', 'VALIDATED', 'APPROVED', 'LOCKED') NOT NULL DEFAULT 'DRAFT',
    `calculation_version` INTEGER NOT NULL DEFAULT 1,
    `approved_by` BIGINT NULL,
    `approved_at` DATETIME(3) NULL,
    `locked_at` DATETIME(3) NULL,
    `locked_by` BIGINT NULL,

    INDEX `payroll_runs_payroll_period_id_idx`(`payroll_period_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_employee_results` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `payroll_run_id` BIGINT NOT NULL,
    `employee_id` BIGINT NOT NULL,
    `branch_id` BIGINT NOT NULL,
    `present_days` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    `paid_leave_days` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    `unpaid_leave_days` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    `absent_days` DECIMAL(6, 2) NOT NULL DEFAULT 0,
    `ot_hours` DECIMAL(8, 2) NOT NULL DEFAULT 0,
    `gross_earnings` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_allowance` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_ot` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_bonus` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_deduction` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `unpaid_leave_deduction` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `late_deduction` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `loan_deduction` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `advance_deduction` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `tax_deduction` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `net_salary` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'CALCULATED',

    INDEX `payroll_employee_results_payroll_run_id_employee_id_idx`(`payroll_run_id`, `employee_id`),
    UNIQUE INDEX `payroll_employee_results_payroll_run_id_employee_id_key`(`payroll_run_id`, `employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_component_results` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `payroll_employee_result_id` BIGINT NOT NULL,
    `salary_component_id` BIGINT NOT NULL,
    `calculation_base` DECIMAL(14, 2) NULL,
    `quantity` DECIMAL(10, 2) NULL,
    `rate` DECIMAL(14, 2) NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `source_type` VARCHAR(50) NULL,
    `source_id` BIGINT NULL,

    INDEX `payroll_component_results_payroll_employee_result_id_idx`(`payroll_employee_result_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_adjustments` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `payroll_period_id` BIGINT NOT NULL,
    `component_id` BIGINT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `reason` TEXT NULL,
    `approval_status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `created_by` BIGINT NULL,
    `approved_by` BIGINT NULL,

    INDEX `payroll_adjustments_employee_id_payroll_period_id_idx`(`employee_id`, `payroll_period_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payslips` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `payroll_employee_result_id` BIGINT NOT NULL,
    `payslip_no` VARCHAR(50) NOT NULL,
    `storage_key` VARCHAR(500) NOT NULL,
    `generated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `downloaded_at` DATETIME(3) NULL,

    UNIQUE INDEX `payslips_payroll_employee_result_id_key`(`payroll_employee_result_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `loan_types` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `company_id` BIGINT NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `interest_method` VARCHAR(30) NULL,
    `default_interest_rate` DECIMAL(6, 3) NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `loan_types_company_id_code_key`(`company_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_loans` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `loan_type_id` BIGINT NOT NULL,
    `principal_amount` DECIMAL(14, 2) NOT NULL,
    `interest_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `total_amount` DECIMAL(14, 2) NOT NULL,
    `installment_amount` DECIMAL(14, 2) NOT NULL,
    `start_period` BIGINT NULL,
    `end_period` BIGINT NULL,
    `outstanding_amount` DECIMAL(14, 2) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'ACTIVE', 'CLOSED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `approved_by` BIGINT NULL,

    INDEX `employee_loans_employee_id_status_idx`(`employee_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `loan_installments` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_loan_id` BIGINT NOT NULL,
    `payroll_period_id` BIGINT NULL,
    `due_amount` DECIMAL(14, 2) NOT NULL,
    `paid_amount` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `status` VARCHAR(20) NOT NULL DEFAULT 'DUE',

    INDEX `loan_installments_employee_loan_id_idx`(`employee_loan_id`),
    INDEX `loan_installments_payroll_period_id_idx`(`payroll_period_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `salary_advances` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `recovery_month` DATE NOT NULL,
    `reason` TEXT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `approved_by` BIGINT NULL,

    INDEX `salary_advances_employee_id_status_idx`(`employee_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bonuses` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `branch_id` BIGINT NULL,
    `name` VARCHAR(255) NOT NULL,
    `bonus_type` VARCHAR(50) NULL,
    `calculation_method` VARCHAR(50) NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_bonuses` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `employee_id` BIGINT NOT NULL,
    `bonus_id` BIGINT NOT NULL,
    `payroll_period_id` BIGINT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',

    INDEX `employee_bonuses_employee_id_payroll_period_id_idx`(`employee_id`, `payroll_period_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `type` VARCHAR(50) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `message` TEXT NOT NULL,
    `reference_type` VARCHAR(50) NULL,
    `reference_id` BIGINT NULL,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notifications_user_id_read_at_idx`(`user_id`, `read_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_templates` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(100) NOT NULL,
    `channel` VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
    `subject` VARCHAR(255) NULL,
    `body` TEXT NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',

    UNIQUE INDEX `notification_templates_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_logs` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `notification_id` BIGINT NOT NULL,
    `channel` VARCHAR(30) NOT NULL,
    `delivery_status` VARCHAR(20) NOT NULL DEFAULT 'SENT',
    `provider_message_id` VARCHAR(255) NULL,
    `sent_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `error_message` TEXT NULL,

    INDEX `notification_logs_notification_id_idx`(`notification_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `branches` ADD CONSTRAINT `branches_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `departments` ADD CONSTRAINT `departments_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `departments` ADD CONSTRAINT `departments_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sections` ADD CONSTRAINT `sections_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sections` ADD CONSTRAINT `sections_department_id_fkey` FOREIGN KEY (`department_id`) REFERENCES `departments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `designations` ADD CONSTRAINT `designations_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `designations` ADD CONSTRAINT `designations_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cost_centers` ADD CONSTRAINT `cost_centers_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_types` ADD CONSTRAINT `employee_types_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refresh_tokens` ADD CONSTRAINT `refresh_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `roles` ADD CONSTRAINT `roles_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_fkey` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_fkey` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_branch_access` ADD CONSTRAINT `user_branch_access_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_branch_access` ADD CONSTRAINT `user_branch_access_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_department_access` ADD CONSTRAINT `user_department_access_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_data_scopes` ADD CONSTRAINT `user_data_scopes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_current_branch_id_fkey` FOREIGN KEY (`current_branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employees` ADD CONSTRAINT `employees_current_employee_type_id_fkey` FOREIGN KEY (`current_employee_type_id`) REFERENCES `employee_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_documents` ADD CONSTRAINT `employee_documents_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_bank_accounts` ADD CONSTRAINT `employee_bank_accounts_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_dependents` ADD CONSTRAINT `employee_dependents_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_education` ADD CONSTRAINT `employee_education_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_employment_history` ADD CONSTRAINT `employee_employment_history_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_branch_history` ADD CONSTRAINT `employee_branch_history_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_status_history` ADD CONSTRAINT `employee_status_history_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_assets` ADD CONSTRAINT `employee_assets_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_group_items` ADD CONSTRAINT `shift_group_items_shift_group_id_fkey` FOREIGN KEY (`shift_group_id`) REFERENCES `shift_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_group_items` ADD CONSTRAINT `shift_group_items_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `shifts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_assignments` ADD CONSTRAINT `shift_assignments_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_assignments` ADD CONSTRAINT `shift_assignments_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `shifts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shift_assignments` ADD CONSTRAINT `shift_assignments_shift_group_id_fkey` FOREIGN KEY (`shift_group_id`) REFERENCES `shift_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `holidays` ADD CONSTRAINT `holidays_holiday_calendar_id_fkey` FOREIGN KEY (`holiday_calendar_id`) REFERENCES `holiday_calendars`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_device_info` ADD CONSTRAINT `employee_device_info_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_device_info` ADD CONSTRAINT `employee_device_info_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_raw_logs` ADD CONSTRAINT `attendance_raw_logs_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_raw_logs` ADD CONSTRAINT `attendance_raw_logs_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `device_sync_batches` ADD CONSTRAINT `device_sync_batches_device_id_fkey` FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_daily` ADD CONSTRAINT `attendance_daily_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_daily` ADD CONSTRAINT `attendance_daily_shift_id_fkey` FOREIGN KEY (`shift_id`) REFERENCES `shifts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_exceptions` ADD CONSTRAINT `attendance_exceptions_attendance_daily_id_fkey` FOREIGN KEY (`attendance_daily_id`) REFERENCES `attendance_daily`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance_adjustments` ADD CONSTRAINT `attendance_adjustments_attendance_daily_id_fkey` FOREIGN KEY (`attendance_daily_id`) REFERENCES `attendance_daily`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_policies` ADD CONSTRAINT `leave_policies_leave_type_id_fkey` FOREIGN KEY (`leave_type_id`) REFERENCES `leave_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_balances` ADD CONSTRAINT `leave_balances_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_balances` ADD CONSTRAINT `leave_balances_leave_type_id_fkey` FOREIGN KEY (`leave_type_id`) REFERENCES `leave_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_balance_transactions` ADD CONSTRAINT `leave_balance_transactions_leave_balance_id_fkey` FOREIGN KEY (`leave_balance_id`) REFERENCES `leave_balances`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_applications` ADD CONSTRAINT `leave_applications_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_applications` ADD CONSTRAINT `leave_applications_leave_type_id_fkey` FOREIGN KEY (`leave_type_id`) REFERENCES `leave_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leave_approvals` ADD CONSTRAINT `leave_approvals_leave_application_id_fkey` FOREIGN KEY (`leave_application_id`) REFERENCES `leave_applications`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `overtime_requests` ADD CONSTRAINT `overtime_requests_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `overtime_requests` ADD CONSTRAINT `overtime_requests_policy_id_fkey` FOREIGN KEY (`policy_id`) REFERENCES `overtime_policies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `overtime_approvals` ADD CONSTRAINT `overtime_approvals_overtime_request_id_fkey` FOREIGN KEY (`overtime_request_id`) REFERENCES `overtime_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `overtime_calculations` ADD CONSTRAINT `overtime_calculations_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `overtime_calculations` ADD CONSTRAINT `overtime_calculations_overtime_request_id_fkey` FOREIGN KEY (`overtime_request_id`) REFERENCES `overtime_requests`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `overtime_calculations` ADD CONSTRAINT `overtime_calculations_policy_id_fkey` FOREIGN KEY (`policy_id`) REFERENCES `overtime_policies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salary_structures` ADD CONSTRAINT `salary_structures_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salary_structure_details` ADD CONSTRAINT `salary_structure_details_salary_structure_id_fkey` FOREIGN KEY (`salary_structure_id`) REFERENCES `salary_structures`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salary_structure_details` ADD CONSTRAINT `salary_structure_details_salary_component_id_fkey` FOREIGN KEY (`salary_component_id`) REFERENCES `salary_components`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_periods` ADD CONSTRAINT `payroll_periods_payroll_group_id_fkey` FOREIGN KEY (`payroll_group_id`) REFERENCES `payroll_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_payroll_period_id_fkey` FOREIGN KEY (`payroll_period_id`) REFERENCES `payroll_periods`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_employee_results` ADD CONSTRAINT `payroll_employee_results_payroll_run_id_fkey` FOREIGN KEY (`payroll_run_id`) REFERENCES `payroll_runs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_employee_results` ADD CONSTRAINT `payroll_employee_results_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_component_results` ADD CONSTRAINT `payroll_component_results_payroll_employee_result_id_fkey` FOREIGN KEY (`payroll_employee_result_id`) REFERENCES `payroll_employee_results`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_component_results` ADD CONSTRAINT `payroll_component_results_salary_component_id_fkey` FOREIGN KEY (`salary_component_id`) REFERENCES `salary_components`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payslips` ADD CONSTRAINT `payslips_payroll_employee_result_id_fkey` FOREIGN KEY (`payroll_employee_result_id`) REFERENCES `payroll_employee_results`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_loans` ADD CONSTRAINT `employee_loans_loan_type_id_fkey` FOREIGN KEY (`loan_type_id`) REFERENCES `loan_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_loans` ADD CONSTRAINT `employee_loans_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loan_installments` ADD CONSTRAINT `loan_installments_employee_loan_id_fkey` FOREIGN KEY (`employee_loan_id`) REFERENCES `employee_loans`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `salary_advances` ADD CONSTRAINT `salary_advances_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_bonuses` ADD CONSTRAINT `employee_bonuses_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_bonuses` ADD CONSTRAINT `employee_bonuses_bonus_id_fkey` FOREIGN KEY (`bonus_id`) REFERENCES `bonuses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
