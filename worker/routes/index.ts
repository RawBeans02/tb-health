// Every route of the API with its access rule (MY-CARE-PLAN 5.3, 5.5). The router refuses to
// start if a route here has no rule. Phase B: health, accounts (/auth), the account's own
// routes, the health worker's status and admin. Phase C: the patient's own record. Phase D:
// sharing and the health worker's view. Paths are under /api/v1.
import { json } from '../http.ts';
import type { Route } from '../router.ts';
import { postAdminSetup, postCode, postLogin, postLogout, postLogoutAll, postResetPin, postSignup } from './auth.ts';
import {
  deleteDose,
  getCare,
  getMonth,
  getRecords,
  postConsultation,
  postConsultationRetract,
  postFeeling,
  postMedicine,
  postMedicineEnd,
  postMissedReason,
  postQuestion,
  postQuestionRetract,
  postResult,
  postResultRetract,
  postStage,
  postWeight,
  putDose,
  putHousehold,
  putNextVisit,
} from './care.ts';
import { createInvitation, getInvitations, getWorkers, postAllowlistAdd, postAllowlistRemove, postEraseAccount, postRevokeInvitation, postSuspendWorker, postVerifyWorker } from './admin.ts';
import { getMe, patchMe } from './me.ts';
import { postDelete, postExport } from './privacy.ts';
import {
  deletePatient,
  getPatient,
  getPatients,
  postAnswer,
  postCheckIn,
  postNote,
  postNoteRetract,
  postPatient,
  postWorkerMedicine,
  postWorkerMedicineEnd,
  postWorkerStage,
} from './patients.ts';
import { deleteShare, postPatientCode, postShare, postSharePreview } from './sharing.ts';
import { getWorker, postShareCode } from './worker.ts';

export const ROUTES: readonly Route[] = [
  // For post-deploy-check (2.6): answers with the API's own headers.
  { id: 'health', method: 'GET', path: '/health', rules: ['PUBLIC'], handler: async () => json(200, { ok: true }) },

  { id: 'auth_code', method: 'POST', path: '/auth/code', rules: ['PUBLIC'], handler: postCode },
  { id: 'auth_signup', method: 'POST', path: '/auth/signup', rules: ['PUBLIC'], handler: postSignup },
  { id: 'auth_login', method: 'POST', path: '/auth/login', rules: ['PUBLIC'], handler: postLogin },
  { id: 'auth_reset_pin', method: 'POST', path: '/auth/reset-pin', rules: ['PUBLIC'], handler: postResetPin },
  // A seeded admin's first PIN, with the seed's one-time setup secret (review TB-R3).
  { id: 'auth_admin_setup', method: 'POST', path: '/auth/admin-setup', rules: ['PUBLIC'], handler: postAdminSetup },
  // The one route that answers with the kill switch on (RUNBOOK section 7).
  { id: 'auth_logout', method: 'POST', path: '/auth/logout', rules: ['SELF'], duringPause: true, endsSession: true, handler: postLogout },
  { id: 'auth_logout_all', method: 'POST', path: '/auth/logout-all', rules: ['SELF'], endsSession: true, handler: postLogoutAll },

  { id: 'me_get', method: 'GET', path: '/me', rules: ['SELF'], handler: getMe },
  { id: 'me_patch', method: 'PATCH', path: '/me', rules: ['SELF'], handler: patchMe },
  // The PIN again, as for a deletion (review TB-R17).
  { id: 'me_export', method: 'POST', path: '/me/export', rules: ['SELF'], handler: postExport },
  { id: 'me_delete', method: 'POST', path: '/me/delete', rules: ['SELF'], endsSession: true, handler: postDelete },

  // The patient's own record (5.3, phase C). The reminder waits (N5); sharing is phase D's.
  { id: 'care_get', method: 'GET', path: '/care', rules: ['PATIENT'], handler: getCare },
  { id: 'care_month', method: 'GET', path: '/care/month', rules: ['PATIENT'], handler: getMonth },
  { id: 'care_records', method: 'GET', path: '/care/records', rules: ['PATIENT'], handler: getRecords },
  { id: 'care_dose_take', method: 'PUT', path: '/care/doses/{timeId}', rules: ['PATIENT'], handler: putDose },
  { id: 'care_dose_undo', method: 'DELETE', path: '/care/doses/{timeId}', rules: ['PATIENT'], handler: deleteDose },
  { id: 'care_medicine_add', method: 'POST', path: '/care/medicines', rules: ['PATIENT'], handler: postMedicine },
  { id: 'care_medicine_end', method: 'POST', path: '/care/medicines/{id}/end', rules: ['PATIENT'], handler: postMedicineEnd },
  { id: 'care_stage', method: 'POST', path: '/care/stage', rules: ['PATIENT'], handler: postStage },
  { id: 'care_consultation_add', method: 'POST', path: '/care/consultations', rules: ['PATIENT'], handler: postConsultation },
  { id: 'care_result_add', method: 'POST', path: '/care/results', rules: ['PATIENT'], handler: postResult },
  { id: 'care_consultation_retract', method: 'POST', path: '/care/consultations/{id}/retract', rules: ['PATIENT'], handler: postConsultationRetract },
  { id: 'care_result_retract', method: 'POST', path: '/care/results/{id}/retract', rules: ['PATIENT'], handler: postResultRetract },
  { id: 'care_question_retract', method: 'POST', path: '/care/questions/{id}/retract', rules: ['PATIENT'], handler: postQuestionRetract },
  { id: 'care_next_visit', method: 'PUT', path: '/care/next-visit', rules: ['PATIENT'], handler: putNextVisit },
  { id: 'care_feeling_add', method: 'POST', path: '/care/feelings', rules: ['PATIENT'], handler: postFeeling },
  { id: 'care_missed_reason', method: 'POST', path: '/care/missed-reasons', rules: ['PATIENT'], handler: postMissedReason },
  { id: 'care_weight_add', method: 'POST', path: '/care/weights', rules: ['PATIENT'], handler: postWeight },
  { id: 'care_question_add', method: 'POST', path: '/care/questions', rules: ['PATIENT'], handler: postQuestion },
  { id: 'care_household', method: 'PUT', path: '/care/household', rules: ['PATIENT'], handler: putHousehold },
  // The patient's sharing (5.3, phase D).
  { id: 'care_share_preview', method: 'POST', path: '/care/shares/preview', rules: ['PATIENT'], handler: postSharePreview },
  { id: 'care_share_add', method: 'POST', path: '/care/shares', rules: ['PATIENT'], handler: postShare },
  { id: 'care_share_stop', method: 'DELETE', path: '/care/shares/{shareId}', rules: ['PATIENT'], handler: deleteShare },
  { id: 'care_patient_code', method: 'POST', path: '/care/patient-code', rules: ['PATIENT'], handler: postPatientCode },

  { id: 'worker_get', method: 'GET', path: '/worker', rules: ['WORKER', 'WORKER_NEW'], handler: getWorker },
  // The health worker's view (5.3, phase D): the list and redeeming a patient's code, then each shared record.
  { id: 'worker_patients', method: 'GET', path: '/worker/patients', rules: ['WORKER'], handler: getPatients },
  { id: 'worker_patient_add', method: 'POST', path: '/worker/patients', rules: ['WORKER'], handler: postPatient },
  { id: 'worker_patient', method: 'GET', path: '/worker/patients/{pid}', rules: ['SHARED'], handler: getPatient },
  { id: 'worker_note', method: 'POST', path: '/worker/patients/{pid}/notes', rules: ['SHARED'], handler: postNote },
  { id: 'worker_note_retract', method: 'POST', path: '/worker/patients/{pid}/notes/{id}/retract', rules: ['SHARED'], handler: postNoteRetract },
  { id: 'worker_stage', method: 'POST', path: '/worker/patients/{pid}/stage', rules: ['SHARED'], handler: postWorkerStage },
  { id: 'worker_checkin', method: 'POST', path: '/worker/patients/{pid}/check-ins', rules: ['SHARED'], handler: postCheckIn },
  { id: 'worker_answer', method: 'POST', path: '/worker/patients/{pid}/questions/{qid}/answer', rules: ['SHARED'], handler: postAnswer },
  // API only this week (DB21): no control in the design yet (W55 to W57).
  { id: 'worker_medicine_add', method: 'POST', path: '/worker/patients/{pid}/medicines', rules: ['SHARED'], handler: postWorkerMedicine },
  { id: 'worker_medicine_end', method: 'POST', path: '/worker/patients/{pid}/medicines/{mid}/end', rules: ['SHARED'], handler: postWorkerMedicineEnd },
  { id: 'worker_patient_stop', method: 'DELETE', path: '/worker/patients/{pid}', rules: ['SHARED'], handler: deletePatient },
  { id: 'worker_share_code', method: 'POST', path: '/worker/share-code', rules: ['WORKER'], handler: postShareCode },

  { id: 'admin_invite', method: 'POST', path: '/admin/invitations', rules: ['ADMIN'], handler: createInvitation },
  { id: 'admin_invites', method: 'GET', path: '/admin/invitations', rules: ['ADMIN'], handler: getInvitations },
  { id: 'admin_invite_revoke', method: 'POST', path: '/admin/invitations/{id}/revoke', rules: ['ADMIN'], handler: postRevokeInvitation },
  { id: 'admin_workers', method: 'GET', path: '/admin/workers', rules: ['ADMIN'], handler: getWorkers },
  { id: 'admin_worker_verify', method: 'POST', path: '/admin/workers/{uid}/verify', rules: ['ADMIN'], handler: postVerifyWorker },
  { id: 'admin_worker_suspend', method: 'POST', path: '/admin/workers/{uid}/suspend', rules: ['ADMIN'], handler: postSuspendWorker },
  { id: 'admin_allowlist_add', method: 'POST', path: '/admin/allowlist', rules: ['ADMIN'], alphaOnly: true, handler: postAllowlistAdd },
  { id: 'admin_allowlist_remove', method: 'POST', path: '/admin/allowlist/remove', rules: ['ADMIN'], alphaOnly: true, handler: postAllowlistRemove },
  // A tester's account, deleted by an admin as its own deletion would delete it (review TB-R14).
  // Production's waits for the DPO (decision 5).
  { id: 'admin_account_erase', method: 'POST', path: '/admin/accounts/erase', rules: ['ADMIN'], alphaOnly: true, handler: postEraseAccount },
];
