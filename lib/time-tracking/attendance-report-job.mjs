import { createAttendanceArchiveStorage } from "./attendance-archive-publication.mjs";
import { exportAttendanceSnapshot } from "./attendance-snapshot-export.mjs";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const formats = new Set(["csv","xlsx","pdf"]);

export async function runAttendanceReportJob(admin, job, deadline, now = Date.now) {
  const {organizationId,format,from,to} = job.payload ?? {};
  const {id:jobId,lease:leaseId} = job;
  if (![organizationId,jobId,leaseId].every(id => typeof id === "string" && UUID.test(id)) ||
      !formats.has(format) || ![from,to].every(date => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)))
    return {ok:false,error:"ATTENDANCE_REPORT_INVALID_SCOPE",retryable:false};

  const checkBudget = () => {
    if (now() >= deadline) throw Error("ATTENDANCE_REPORT_BUDGET_EXHAUSTED");
  };
  try {
    checkBudget();
    const capture = await admin.rpc("tt_capture_report_snapshot",{p_job:jobId,p_lease:leaseId});
    if (capture.error) {
      if (capture.error.message === "ATTENDANCE_REPORT_PERMISSION_REVOKED")
        return {ok:false,error:"ATTENDANCE_REPORT_PERMISSION_REVOKED",retryable:false};
      const invalid = capture.error.message === "ATTENDANCE_REPORT_INVALID_SCOPE" || capture.error.code === "23514";
      return {ok:false,error:invalid ? "ATTENDANCE_REPORT_INVALID_SCOPE_OR_SIZE" : "ATTENDANCE_REPORT_CAPTURE_FAILED",retryable:!invalid};
    }
    checkBudget();
    const brand = format === "pdf"
      ? await (await import("./attendance-pdf-brand.mjs")).loadAttendancePdfBrand(admin,organizationId)
      : undefined;
    checkBudget();
    const store = await createAttendanceArchiveStorage(admin,{organizationId,jobId,leaseId});
    const {manifest,manifestSha256,manifestBytes} = await exportAttendanceSnapshot({
      format,brand,expectedRows:capture.data,metadata:{from,to,generatedAt:new Date(now()).toISOString()},
      async readPage(after,limit) {
        checkBudget();
        const {data,error} = await admin.from("tt_report_snapshot_rows").select("ordinal,row_data")
          .eq("job_id",jobId).gt("ordinal",after).order("ordinal").limit(limit);
        if (error) throw Error("ATTENDANCE_REPORT_PAGE_FAILED");
        return data;
      },
      store:{
        async putVerified(...args) {
          checkBudget();
          await store.putVerified(...args);
          checkBudget();
        },
      },
    });
    return {ok:true,result:{leaseId,format,rowCount:manifest.rowCount,partCount:manifest.parts.length,manifestSha256,manifestBytes}};
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "ATTENDANCE_PDF_BRAND_UNAVAILABLE") return {ok:false,error:code,retryable:true};
    if (code === "EXPORT_PDF_UNSUPPORTED_TEXT") return {ok:false,error:code,retryable:false};
    return {ok:false,error:code === "ATTENDANCE_REPORT_BUDGET_EXHAUSTED" ? code : "ATTENDANCE_REPORT_GENERATION_FAILED",retryable:true};
  }
}
