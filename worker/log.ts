// The only place the Worker writes to the log (MY-CARE-PLAN T10): one line per error, with the
// route's id, the status, our error code and the request's id. Never a body, a header, a phone
// number or a record value: this function takes nothing else, anything that doesn't look like
// one of our codes is replaced, and a test checks that no other file in worker/ uses console.
const NAME = /^[a-z][a-z0-9_]{0,39}$/;
const REQUEST_ID = /^[0-9a-f-]{36}$/;

export function logError(route: string, status: number, code: string, requestId: string): void {
  console.error(
    JSON.stringify({
      route: NAME.test(route) ? route : 'unknown',
      status: Number.isInteger(status) ? status : 0,
      code: NAME.test(code) ? code : 'internal',
      request_id: REQUEST_ID.test(requestId) ? requestId : 'unknown',
    }),
  );
}
