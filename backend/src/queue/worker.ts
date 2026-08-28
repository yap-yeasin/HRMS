// Standalone worker process. Run with `npm run worker`, separately from the
// API server (`npm run dev`/`npm start`), same pattern you'd use to scale
// workers independently in production.
import './workers/employeeImport.worker';
import './workers/attendanceProcessing.worker';
import './workers/payrollRun.worker';
import './workers/reportExport.worker';

console.log('HRMS workers started: employee-import, attendance-processing, payroll-run, report-export');
